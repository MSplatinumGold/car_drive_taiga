import * as THREE from 'three';
import type { GraphicsSettings, SeasonType } from './types';
import type { CorridorWorld } from './corridorWorld';
import {
  CHUNK_SIZE_M,
  chunkKey,
  computeChunkBudget,
  worldToChunkCoord,
  type ChunkBudgetConfig,
  type ChunkLoadTier,
  type FloatingOriginState,
} from './worldSchema';

interface LoadedChunk {
  key: string;
  cx: number;
  cz: number;
  tier: Exclude<ChunkLoadTier, 'unloaded'>;
  mesh: THREE.Mesh;
  dirty: boolean;
}

export interface ChunkStreamerStats {
  loadedChunks: number;
  activeChunks: number;
  midChunks: number;
  farChunks: number;
  queuedBuilds: number;
}

// Цветовая раскладка вершин террейна в зависимости от типа покрытия, биома и сезона
function pickVertexColor(
  wx: number,
  wz: number,
  wy: number,
  surface: string,
  biome: string,
  isWater: boolean,
  isBridge: boolean,
  season: SeasonType,
  out: THREE.Color
): void {
  if (isBridge) {
    out.setHex(0x4b5563);
    return;
  }
  if (isWater) {
    out.setHex(season === 'winter' ? 0x7da6c9 : 0x204d70);
    return;
  }
  if (surface === 'asphalt') {
    out.setHex(0x3a424d);
    return;
  }
  if (surface === 'gravel') {
    out.setHex(season === 'winter' ? 0x8f8a82 : 0x7f6f58);
    return;
  }
  if (surface === 'packed_snow') {
    out.setHex(season === 'autumn' ? 0x756a52 : 0xb8c8d8);
    return;
  }

  // Бездорожье: лёгкий детерминированный шум оттенка для читаемости скорости и рельефа
  const patch = Math.sin(wx * 0.017) * Math.cos(wz * 0.017) * 0.5 + 0.5;
  if (season === 'winter') {
    if (biome === 'central_russia') {
      out.setHex(patch > 0.52 ? 0xcad6e3 : 0xb8c7d6);
    } else if (biome === 'siberia_taiga') {
      out.setHex(patch > 0.5 ? 0xd2dfeb : 0xc0d0e0);
    } else {
      // Дальневосточные сопки: тёмный камень на крутых/высоких отметках
      out.setHex(wy > 26 ? 0x9aa8b8 : 0xc6d5e3);
    }
  } else if (season === 'thaw') {
    if (biome === 'central_russia') {
      out.setHex(patch > 0.55 ? 0x828c74 : 0x6f6853);
    } else if (biome === 'siberia_taiga') {
      out.setHex(patch > 0.45 ? 0xb4c2cf : 0x5f6b56);
    } else {
      out.setHex(wy > 26 ? 0x6f7378 : 0x596952);
    }
  } else {
    // Осень: поля средней полосы, хвойная Сибирь, сопки Приморья
    if (biome === 'central_russia') {
      out.setHex(patch > 0.52 ? 0x8a7d44 : 0x616e40);
    } else if (biome === 'siberia_taiga') {
      out.setHex(patch > 0.5 ? 0x4b5c3e : 0x6b603c);
    } else {
      out.setHex(wy > 26 ? 0x6d6a64 : 0x56643f);
    }
  }
}

export class ChunkStreamer {
  public readonly group = new THREE.Group();
  private readonly world: CorridorWorld;
  private readonly chunks = new Map<string, LoadedChunk>();
  private readonly material: THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;
  private budget: ChunkBudgetConfig;
  private season: SeasonType;
  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;
  private queuedBuilds = 0;

  private readonly _tmpColor = new THREE.Color();

  constructor(world: CorridorWorld, gfx: GraphicsSettings, season: SeasonType) {
    this.world = world;
    this.budget = computeChunkBudget(gfx);
    this.season = season;
    this.world.setSeason(season);

    // Один общий материал для всех чанков — минимум draw calls и ноль перекомпиляций шейдеров
    if (gfx.materialTier === 'lambert') {
      this.material = new THREE.MeshLambertMaterial({
        vertexColors: true,
        side: THREE.FrontSide,
      });
    } else {
      this.material = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.92,
        metalness: 0.0,
        side: THREE.FrontSide,
      });
    }
  }

  public updateGraphics(gfx: GraphicsSettings): void {
    this.budget = computeChunkBudget(gfx);
    this.lastCenterCx = Number.NaN;
    this.lastCenterCz = Number.NaN;
  }

  public setSeason(season: SeasonType): void {
    if (this.season === season) return;
    this.season = season;
    this.world.setSeason(season);
    for (const chunk of this.chunks.values()) {
      chunk.dirty = true;
    }
    this.lastCenterCx = Number.NaN;
    this.lastCenterCz = Number.NaN;
  }

  private segsForTier(tier: Exclude<ChunkLoadTier, 'unloaded'>): number {
    if (tier === 'active') return this.budget.activeTerrainSegs;
    if (tier === 'mid') return this.budget.midTerrainSegs;
    return this.budget.farTerrainSegs;
  }

  private buildChunkGeometry(
    cx: number,
    cz: number,
    tier: Exclude<ChunkLoadTier, 'unloaded'>
  ): THREE.BufferGeometry {
    const segs = this.segsForTier(tier);
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE_M, CHUNK_SIZE_M, segs, segs);
    geo.rotateX(-Math.PI * 0.5);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const count = posAttr.count;
    const colors = new Float32Array(count * 3);

    const originWorldX = cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;
    const originWorldZ = cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;

    for (let i = 0; i < count; i++) {
      const lx = posAttr.getX(i);
      const lz = posAttr.getZ(i);
      const wx = originWorldX + lx;
      const wz = originWorldZ + lz;
      const wy = this.world.sampleWorldHeight(wx, wz);
      posAttr.setY(i, wy);

      const sample = this.world.sampleWorldSurface(wx, wz);
      pickVertexColor(
        wx,
        wz,
        wy,
        sample.surface,
        sample.biome,
        sample.isWater,
        sample.isBridge,
        this.season,
        this._tmpColor
      );
      colors[i * 3] = this._tmpColor.r;
      colors[i * 3 + 1] = this._tmpColor.g;
      colors[i * 3 + 2] = this._tmpColor.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    geo.computeBoundingSphere();
    return geo;
  }

  private positionChunkMesh(chunk: LoadedChunk, origin: FloatingOriginState): void {
    const centerWorldX = chunk.cx * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;
    const centerWorldZ = chunk.cz * CHUNK_SIZE_M + CHUNK_SIZE_M * 0.5;
    chunk.mesh.position.set(centerWorldX - origin.originX, 0, centerWorldZ - origin.originZ);
  }

  public syncPositions(origin: FloatingOriginState): void {
    for (const chunk of this.chunks.values()) {
      this.positionChunkMesh(chunk, origin);
    }
  }

  public primeAround(localX: number, localZ: number): void {
    this.update(localX, localZ, 12);
  }

  // Вызывается в tick(); лимит maxBuildsPerCall исключает фризы при быстрой езде
  public update(localX: number, localZ: number, maxBuildsPerCall = 2): void {
    const origin = this.world.origin;
    const worldX = localX + origin.originX;
    const worldZ = localZ + origin.originZ;
    const { cx: centerCx, cz: centerCz } = worldToChunkCoord(worldX, worldZ);

    // Если игрок не перешёл в другой чанк и очередь сборки пуста — пропускаем пересборку списка и Set
    if (
      centerCx === this.lastCenterCx &&
      centerCz === this.lastCenterCz &&
      this.queuedBuilds === 0
    ) {
      return;
    }

    const maxR = this.budget.farRadiusChunks;
    const midR = this.budget.midRadiusChunks;
    const activeR = this.budget.activeRadiusChunks;

    const needed: Array<{
      cx: number;
      cz: number;
      key: string;
      tier: Exclude<ChunkLoadTier, 'unloaded'>;
      distCheb: number;
    }> = [];

    const neededKeys = new Set<string>();
    for (let dz = -maxR; dz <= maxR; dz++) {
      for (let dx = -maxR; dx <= maxR; dx++) {
        const distCheb = Math.max(Math.abs(dx), Math.abs(dz));
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = chunkKey(cx, cz);
        const tier: Exclude<ChunkLoadTier, 'unloaded'> =
          distCheb <= activeR ? 'active' : distCheb <= midR ? 'mid' : 'far';
        needed.push({ cx, cz, key, tier, distCheb });
        neededKeys.add(key);
      }
    }

    // Удаляем вышедшие из радиуса чанки и явно освобождаем VRAM
    for (const [key, chunk] of this.chunks) {
      if (!neededKeys.has(key)) {
        this.group.remove(chunk.mesh);
        chunk.mesh.geometry.dispose();
        this.chunks.delete(key);
      }
    }

    // Сначала грузим/перестраиваем ближайшие активные чанки
    needed.sort((a, b) => a.distCheb - b.distCheb);

    let builds = 0;
    let remaining = 0;

    for (let i = 0; i < needed.length; i++) {
      const req = needed[i];
      const existing = this.chunks.get(req.key);
      if (!existing) {
        if (builds < maxBuildsPerCall) {
          const geo = this.buildChunkGeometry(req.cx, req.cz, req.tier);
          const mesh = new THREE.Mesh(geo, this.material);
          mesh.receiveShadow = true;
          mesh.castShadow = false;
          mesh.frustumCulled = true;
          const chunk: LoadedChunk = {
            key: req.key,
            cx: req.cx,
            cz: req.cz,
            tier: req.tier,
            mesh,
            dirty: false,
          };
          this.positionChunkMesh(chunk, origin);
          this.group.add(mesh);
          this.chunks.set(req.key, chunk);
          builds++;
        } else {
          remaining++;
        }
      } else if (existing.tier !== req.tier || existing.dirty) {
        if (builds < maxBuildsPerCall) {
          const oldGeo = existing.mesh.geometry;
          existing.mesh.geometry = this.buildChunkGeometry(req.cx, req.cz, req.tier);
          oldGeo.dispose();
          existing.tier = req.tier;
          existing.dirty = false;
          builds++;
        } else {
          remaining++;
        }
      }
    }

    this.queuedBuilds = remaining;
    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;
  }

  public getStats(): ChunkStreamerStats {
    let activeChunks = 0;
    let midChunks = 0;
    let farChunks = 0;
    for (const chunk of this.chunks.values()) {
      if (chunk.tier === 'active') activeChunks++;
      else if (chunk.tier === 'mid') midChunks++;
      else farChunks++;
    }
    return {
      loadedChunks: this.chunks.size,
      activeChunks,
      midChunks,
      farChunks,
      queuedBuilds: this.queuedBuilds,
    };
  }

  public getCenterChunk(): { cx: number; cz: number } {
    return {
      cx: Number.isFinite(this.lastCenterCx) ? this.lastCenterCx : 0,
      cz: Number.isFinite(this.lastCenterCz) ? this.lastCenterCz : 0,
    };
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      this.group.remove(chunk.mesh);
      chunk.mesh.geometry.dispose();
    }
    this.chunks.clear();
    this.material.dispose();
  }
}
