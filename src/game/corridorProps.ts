import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import type { GraphicsSettings, SeasonType, TimeOfDay } from './types';
import {
  CHUNK_SIZE_M,
  chunkKey,
  computeChunkBudget,
  sampleRegionBiomeAtX,
  worldToChunkCoord,
  type BridgeSpec,
  type FloatingOriginState,
  type PoiSpec,
  type RoadClass,
} from './worldSchema';

interface RoadSectionItem {
  mesh: THREE.Mesh;
  centerWorldX: number;
  centerWorldZ: number;
}

interface PlacedWorldObject {
  group: THREE.Group;
  worldX: number;
  worldZ: number;
  baseY: number;
}

interface InstanceRec {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX?: number;
  sx: number;
  sy: number;
  sz: number;
}

interface ChunkPropSet {
  spruce: InstanceRec[];
  pine: InstanceRec[];
  birch: InstanceRec[];
  bushes: InstanceRec[];
  guardrails: InstanceRec[];
  guardrailPosts: InstanceRec[];
  powerPoles: InstanceRec[];
  wires: InstanceRec[];
  lamps: InstanceRec[];
  kmPosts: InstanceRec[];
  delineators: InstanceRec[];
}

function hash2i(a: number, b: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function createRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeRoadTexture(
  kind: 'highway_4lane' | 'highway_2lane' | 'gravel_branch' | 'forest_track',
  anisotropy: number
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  if (kind === 'highway_4lane' || kind === 'highway_2lane') {
    // Основа — тёмно-серый асфальт с лёгким зерном щебня
    ctx.fillStyle = '#343b44';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 6500; i++) {
      const gx = (i * 73) % 512;
      const gy = (i * 197 + Math.floor(i / 512) * 31) % 512;
      const v = 42 + Math.floor(hash2i(gx, gy) * 28);
      ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
      ctx.fillRect(gx, gy, 2, 2);
    }

    // Узкие грунтово-асфальтовые обочины по краям полосы
    ctx.fillStyle = '#53585f';
    ctx.fillRect(0, 0, 26, 512);
    ctx.fillRect(486, 0, 26, 512);

    // Сплошные краевые белые линии
    ctx.fillStyle = '#e5e7eb';
    ctx.fillRect(32, 0, 9, 512);
    ctx.fillRect(471, 0, 9, 512);

    if (kind === 'highway_4lane') {
      // Двойная сплошная по центру + прерывистые межполосные
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(247, 0, 6, 512);
      ctx.fillRect(259, 0, 6, 512);
      ctx.fillStyle = '#dbe3ee';
      for (let y = 16; y < 512; y += 128) {
        ctx.fillRect(142, y, 6, 62);
        ctx.fillRect(364, y, 6, 62);
      }
      // Следы шин в колеях
      ctx.fillStyle = 'rgba(20,24,28,0.22)';
      ctx.fillRect(72, 0, 28, 512);
      ctx.fillRect(178, 0, 28, 512);
      ctx.fillRect(306, 0, 28, 512);
      ctx.fillRect(410, 0, 28, 512);
    } else {
      // 2-полосная трасса: прерывистая центральная линия
      ctx.fillStyle = '#f1f5f9';
      for (let y = 24; y < 512; y += 128) {
        ctx.fillRect(252, y, 8, 66);
      }
      ctx.fillStyle = 'rgba(20,24,28,0.2)';
      ctx.fillRect(110, 0, 44, 512);
      ctx.fillRect(358, 0, 44, 512);
    }
  } else if (kind === 'gravel_branch') {
    ctx.fillStyle = '#756654';
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 4200; i++) {
      const gx = (i * 89) % 512;
      const gy = (i * 151) % 512;
      const v = 90 + Math.floor(hash2i(gx, gy) * 40);
      ctx.fillStyle = `rgb(${v},${v - 12},${v - 28})`;
      ctx.fillRect(gx, gy, 3, 3);
    }
    ctx.fillStyle = 'rgba(65,54,42,0.38)';
    ctx.fillRect(110, 0, 74, 512);
    ctx.fillRect(328, 0, 74, 512);
  } else {
    // Лесная укатанная колея
    ctx.fillStyle = '#b4c4d4';
    ctx.fillRect(0, 0, 512, 512);
    ctx.fillStyle = 'rgba(130,148,168,0.42)';
    ctx.fillRect(108, 0, 76, 512);
    ctx.fillRect(328, 0, 76, 512);
    for (let i = 0; i < 2000; i++) {
      const gx = (i * 61) % 512;
      const gy = (i * 179) % 512;
      ctx.fillStyle = 'rgba(235,243,252,0.28)';
      ctx.fillRect(gx, gy, 4, 2);
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.ClampToEdgeWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, anisotropy);
  tex.needsUpdate = true;
  return tex;
}

function makeSignTexture(text: string, bg: string, fg: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = fg;
  ctx.font = 'bold 58px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeWindowFacadeTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#d6d3cd';
  ctx.fillRect(0, 0, 256, 128);
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const lit = hash2i(col + 3, row + 7) > 0.35;
      ctx.fillStyle = lit ? '#ffd98a' : '#4a5c70';
      ctx.fillRect(18 + col * 60, 18 + row * 56, 36, 34);
      ctx.strokeStyle = '#334155';
      ctx.lineWidth = 2;
      ctx.strokeRect(18 + col * 60, 18 + row * 56, 36, 34);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

// Слияние двух простых BufferGeometry без внешних утилит (для 2-ярусных крон в 1 draw call)
function mergeSimpleGeos(geos: THREE.BufferGeometry[]): THREE.BufferGeometry {
  let totalVerts = 0;
  let totalIdx = 0;
  const normalized = geos.map((g) => (g.index ? g.toNonIndexed() : g.clone()));
  for (const g of normalized) {
    totalVerts += g.attributes.position.count;
    totalIdx += g.attributes.position.count;
  }
  const pos = new Float32Array(totalVerts * 3);
  const norm = new Float32Array(totalVerts * 3);
  let cursor = 0;
  for (const g of normalized) {
    const p = g.attributes.position as THREE.BufferAttribute;
    const n = g.attributes.normal as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      pos[(cursor + i) * 3] = p.getX(i);
      pos[(cursor + i) * 3 + 1] = p.getY(i);
      pos[(cursor + i) * 3 + 2] = p.getZ(i);
      norm[(cursor + i) * 3] = n ? n.getX(i) : 0;
      norm[(cursor + i) * 3 + 1] = n ? n.getY(i) : 1;
      norm[(cursor + i) * 3 + 2] = n ? n.getZ(i) : 0;
    }
    cursor += p.count;
    g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(norm, 3));
  void totalIdx;
  out.computeBoundingSphere();
  return out;
}

// Инфраструктура коридора (шаг 11b): полотно дорог с разметкой, мосты, придорожные POI,
// и общий пул InstancedMesh для леса по биомам, отбойников, ЛЭП, фонарей и км-столбов.
export class CorridorPropsSystem {
  public readonly group = new THREE.Group();
  private readonly world: CorridorWorld;
  private season: SeasonType;
  private forestDensity: number;
  private isLowTier: boolean;
  private propRadiusChunks: number;
  private drawDistance: number;

  private readonly roadSections: RoadSectionItem[] = [];
  private readonly bridges: PlacedWorldObject[] = [];
  private readonly pois: PlacedWorldObject[] = [];
  private readonly lampBulbMat: THREE.MeshBasicMaterial;
  private readonly windowMat: THREE.MeshStandardMaterial;

  // Общие текстуры и материалы (явно освобождаются в dispose())
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];

  // Стриминг данных пропсов по чанкам + единый пул InstancedMesh
  private readonly chunkCache = new Map<string, ChunkPropSet>();
  private lastCenterCx = Number.NaN;
  private lastCenterCz = Number.NaN;
  private lastOriginX = Number.NaN;
  private lastOriginZ = Number.NaN;
  private readonly drivewaySegs: Array<{ x0: number; z0: number; x1: number; z1: number }> = [];

  private readonly maxTreesPerSpecies = 1800;
  private readonly maxBushes = 1800;
  private readonly maxGuardrails = 1400;
  private readonly maxGuardrailPosts = 2800;
  private readonly maxPoles = 600;
  private readonly maxWires = 600;
  private readonly maxLamps = 500;
  private readonly maxKmPosts = 500;
  private readonly maxDelineators = 1600;

  private spruceTrunkIM: THREE.InstancedMesh;
  private spruceCrownIM: THREE.InstancedMesh;
  private pineTrunkIM: THREE.InstancedMesh;
  private pineCrownIM: THREE.InstancedMesh;
  private birchTrunkIM: THREE.InstancedMesh;
  private birchCrownIM: THREE.InstancedMesh;
  private bushIM: THREE.InstancedMesh;
  private guardrailIM: THREE.InstancedMesh;
  private guardrailPostIM: THREE.InstancedMesh;
  private powerPoleIM: THREE.InstancedMesh;
  private crossarmIM: THREE.InstancedMesh;
  private wireIM: THREE.InstancedMesh;
  private lampPoleIM: THREE.InstancedMesh;
  private lampBulbIM: THREE.InstancedMesh;
  private kmPostIM: THREE.InstancedMesh;
  private kmCapIM: THREE.InstancedMesh;
  private delineatorIM: THREE.InstancedMesh;

  private spruceCrownMat: THREE.MeshLambertMaterial;
  private pineCrownMat: THREE.MeshLambertMaterial;
  private birchCrownMat: THREE.MeshLambertMaterial;
  private bushMat: THREE.MeshLambertMaterial;

  private readonly _dummy = new THREE.Object3D();

  constructor(world: CorridorWorld, gfx: GraphicsSettings, season: SeasonType) {
    this.world = world;
    this.season = season;
    this.forestDensity = gfx.forestDensity;
    this.isLowTier = gfx.preset === 'ultra-low' || gfx.preset === 'low';
    this.drawDistance = gfx.drawDistance;
    const budget = computeChunkBudget(gfx);
    this.propRadiusChunks = Math.min(budget.midRadiusChunks, this.isLowTier ? 2 : 3);

    this.lampBulbMat = new THREE.MeshBasicMaterial({ color: 0xffdf9e });
    this.ownedMaterials.push(this.lampBulbMat);

    const winTex = makeWindowFacadeTexture();
    this.ownedTextures.push(winTex);
    this.windowMat = new THREE.MeshStandardMaterial({
      map: winTex,
      roughness: 0.7,
      metalness: 0.05,
    });
    this.ownedMaterials.push(this.windowMat);

    // 1. Строим дорожные ленты (разбиты на секции ~512 м для frustum culling и float32 точности)
    this.buildRoadRibbons(gfx.anisotropy);

    // 2. Мосты через Обь и бухту Золотой Рог
    this.buildBridges();

    // 3. Придорожные объекты POI (отели, АЗС, кафе, гаражи, деревня, смотровая, порт)
    this.buildPois();

    // 4. Общие InstancedMesh-пулы для леса и придорожных объектов (~17 draw calls на весь коридор)
    const trunkDarkMat = new THREE.MeshLambertMaterial({ color: 0x4b3828 });
    const trunkBirchMat = new THREE.MeshLambertMaterial({ color: 0xd8dce0 });
    this.spruceCrownMat = new THREE.MeshLambertMaterial({ color: 0x264a38 });
    this.pineCrownMat = new THREE.MeshLambertMaterial({ color: 0x2d5434 });
    this.birchCrownMat = new THREE.MeshLambertMaterial({ color: 0x6c7c48 });
    this.bushMat = new THREE.MeshLambertMaterial({ color: 0x4a5f42 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xa6b0bc, roughness: 0.46, metalness: 0.55 });
    const railPostMat = new THREE.MeshLambertMaterial({ color: 0x5c6672 });
    const poleMat = new THREE.MeshLambertMaterial({ color: 0x5c4738 });
    const wireMat = new THREE.MeshBasicMaterial({ color: 0x1e252e });
    const lampMetalMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const kmWhiteMat = new THREE.MeshLambertMaterial({ color: 0xe5e7eb });
    const kmRedMat = new THREE.MeshLambertMaterial({ color: 0xdc2626 });
    const delineatorMat = new THREE.MeshLambertMaterial({ color: 0x8d6e4f });
    this.ownedMaterials.push(
      trunkDarkMat,
      trunkBirchMat,
      this.spruceCrownMat,
      this.pineCrownMat,
      this.birchCrownMat,
      this.bushMat,
      railMat,
      railPostMat,
      poleMat,
      wireMat,
      lampMetalMat,
      kmWhiteMat,
      kmRedMat,
      delineatorMat
    );

    const spruceTrunkGeo = new THREE.CylinderGeometry(0.14, 0.28, 3.8, 5);
    spruceTrunkGeo.translate(0, 1.9, 0);
    const sp1 = new THREE.ConeGeometry(2.4, 5.2, 6);
    sp1.translate(0, 4.8, 0);
    const sp2 = new THREE.ConeGeometry(1.75, 4.6, 6);
    sp2.translate(0, 7.6, 0);
    const sp3 = new THREE.ConeGeometry(1.05, 3.6, 5);
    sp3.translate(0, 10.1, 0);
    const spruceCrownGeo = mergeSimpleGeos([sp1, sp2, sp3]);

    const pineTrunkGeo = new THREE.CylinderGeometry(0.16, 0.26, 7.4, 5);
    pineTrunkGeo.translate(0, 3.7, 0);
    const pn1 = new THREE.DodecahedronGeometry(2.2, 0);
    pn1.scale(1.15, 0.72, 1.15);
    pn1.translate(0, 8.2, 0);
    const pn2 = new THREE.DodecahedronGeometry(1.45, 0);
    pn2.scale(1.05, 0.65, 1.05);
    pn2.translate(0.6, 9.6, 0.3);
    const pineCrownGeo = mergeSimpleGeos([pn1, pn2]);

    const birchTrunkGeo = new THREE.CylinderGeometry(0.1, 0.19, 6.8, 5);
    birchTrunkGeo.translate(0, 3.4, 0);
    const br1 = new THREE.DodecahedronGeometry(1.7, 0);
    br1.scale(1.0, 1.25, 1.0);
    br1.translate(0, 7.2, 0);
    const br2 = new THREE.DodecahedronGeometry(1.15, 0);
    br2.translate(-0.35, 8.8, 0.2);
    const birchCrownGeo = mergeSimpleGeos([br1, br2]);

    const bush1 = new THREE.DodecahedronGeometry(0.95, 0);
    bush1.scale(1.25, 0.72, 1.15);
    bush1.translate(0, 0.55, 0);
    const bush2 = new THREE.DodecahedronGeometry(0.68, 0);
    bush2.scale(1.1, 0.65, 1.0);
    bush2.translate(0.55, 0.42, 0.35);
    const bushGeo = mergeSimpleGeos([bush1, bush2]);

    // Тонкий металлический профиль отбойника W-образного сечения (длина = 1.0, масштабируется по сегменту)
    const guardrailGeo = new THREE.BoxGeometry(0.14, 0.30, 1.0);
    guardrailGeo.translate(0, 0.64, 0);
    const guardrailPostGeo = new THREE.BoxGeometry(0.09, 1.04, 0.09);
    guardrailPostGeo.translate(0, 0.24, 0);

    const powerPoleGeo = new THREE.CylinderGeometry(0.12, 0.18, 9.2, 5);
    powerPoleGeo.translate(0, 4.6, 0);
    const crossarmGeo = new THREE.BoxGeometry(2.4, 0.16, 0.18);
    crossarmGeo.translate(0, 8.4, 0);
    const wireGeo = new THREE.BoxGeometry(0.045, 0.045, 1.0);

    const lampPoleGeo = new THREE.CylinderGeometry(0.08, 0.13, 7.2, 5);
    lampPoleGeo.translate(0, 3.6, 0);
    const lampBulbGeo = new THREE.BoxGeometry(0.55, 0.18, 0.95);
    lampBulbGeo.translate(0, 7.15, 0.42);

    const kmPostGeo = new THREE.BoxGeometry(0.16, 1.05, 0.16);
    kmPostGeo.translate(0, 0.52, 0);
    const kmCapGeo = new THREE.BoxGeometry(0.18, 0.24, 0.18);
    kmCapGeo.translate(0, 0.92, 0);

    // Деревянные/сигнальные столбики вдоль лесных, грунтовых дорог и виражей
    const delineatorGeo = new THREE.BoxGeometry(0.13, 0.96, 0.13);
    delineatorGeo.translate(0, 0.36, 0);

    this.ownedGeos.push(
      spruceTrunkGeo,
      spruceCrownGeo,
      pineTrunkGeo,
      pineCrownGeo,
      birchTrunkGeo,
      birchCrownGeo,
      bushGeo,
      guardrailGeo,
      guardrailPostGeo,
      powerPoleGeo,
      crossarmGeo,
      wireGeo,
      lampPoleGeo,
      lampBulbGeo,
      kmPostGeo,
      kmCapGeo,
      delineatorGeo
    );

    const makeIM = (geo: THREE.BufferGeometry, mat: THREE.Material, max: number) => {
      const im = new THREE.InstancedMesh(geo, mat, max);
      im.count = 0;
      im.frustumCulled = false;
      im.castShadow = false;
      im.receiveShadow = false;
      this.group.add(im);
      return im;
    };

    this.spruceTrunkIM = makeIM(spruceTrunkGeo, trunkDarkMat, this.maxTreesPerSpecies);
    this.spruceCrownIM = makeIM(spruceCrownGeo, this.spruceCrownMat, this.maxTreesPerSpecies);
    this.pineTrunkIM = makeIM(pineTrunkGeo, trunkDarkMat, this.maxTreesPerSpecies);
    this.pineCrownIM = makeIM(pineCrownGeo, this.pineCrownMat, this.maxTreesPerSpecies);
    this.birchTrunkIM = makeIM(birchTrunkGeo, trunkBirchMat, this.maxTreesPerSpecies);
    this.birchCrownIM = makeIM(birchCrownGeo, this.birchCrownMat, this.maxTreesPerSpecies);
    this.bushIM = makeIM(bushGeo, this.bushMat, this.maxBushes);
    this.guardrailIM = makeIM(guardrailGeo, railMat, this.maxGuardrails);
    this.guardrailPostIM = makeIM(guardrailPostGeo, railPostMat, this.maxGuardrailPosts);
    this.powerPoleIM = makeIM(powerPoleGeo, poleMat, this.maxPoles);
    this.crossarmIM = makeIM(crossarmGeo, poleMat, this.maxPoles);
    this.wireIM = makeIM(wireGeo, wireMat, this.maxWires);
    this.lampPoleIM = makeIM(lampPoleGeo, lampMetalMat, this.maxLamps);
    this.lampBulbIM = makeIM(lampBulbGeo, this.lampBulbMat, this.maxLamps);
    this.kmPostIM = makeIM(kmPostGeo, kmWhiteMat, this.maxKmPosts);
    this.kmCapIM = makeIM(kmCapGeo, kmRedMat, this.maxKmPosts);
    this.delineatorIM = makeIM(delineatorGeo, delineatorMat, this.maxDelineators);

    this.applySeason(season);
  }

  public updateGraphics(gfx: GraphicsSettings): void {
    this.forestDensity = gfx.forestDensity;
    this.isLowTier = gfx.preset === 'ultra-low' || gfx.preset === 'low';
    this.drawDistance = gfx.drawDistance;
    const budget = computeChunkBudget(gfx);
    this.propRadiusChunks = Math.min(budget.midRadiusChunks, this.isLowTier ? 2 : 3);
    this.chunkCache.clear();
    this.lastCenterCx = Number.NaN;
  }

  public applySeason(season: SeasonType): void {
    this.season = season;
    if (season === 'winter') {
      this.spruceCrownMat.color.setHex(0x284e3f);
      this.pineCrownMat.color.setHex(0x32583d);
      this.birchCrownMat.color.setHex(0x9fb0bf);
      this.bushMat.color.setHex(0x6d7d7c);
    } else if (season === 'thaw') {
      this.spruceCrownMat.color.setHex(0x244732);
      this.pineCrownMat.color.setHex(0x2e5232);
      this.birchCrownMat.color.setHex(0x7c7456);
      this.bushMat.color.setHex(0x526142);
    } else {
      this.spruceCrownMat.color.setHex(0x20422b);
      this.pineCrownMat.color.setHex(0x2f5429);
      this.birchCrownMat.color.setHex(0xb89632);
      this.bushMat.color.setHex(0x4b6334);
    }
  }

  public applyTimeOfDay(tod: TimeOfDay): void {
    const dark = tod === 'night' || tod === 'aurora' || tod === 'blue_hour' || tod === 'sunset';
    this.lampBulbMat.color.setHex(dark ? 0xffdd8f : 0xcbd5e1);
  }

  private buildRoadRibbons(anisotropy: number): void {
    const texturesByClass: Record<string, THREE.CanvasTexture> = {
      highway_4lane: makeRoadTexture('highway_4lane', anisotropy),
      highway_2lane: makeRoadTexture('highway_2lane', anisotropy),
      gravel_branch: makeRoadTexture('gravel_branch', anisotropy),
      forest_track: makeRoadTexture('forest_track', anisotropy),
    };
    const matsByClass: Record<string, THREE.MeshStandardMaterial> = {};
    for (const [k, tex] of Object.entries(texturesByClass)) {
      this.ownedTextures.push(tex);
      const mat = new THREE.MeshStandardMaterial({
        map: tex,
        roughness: k === 'forest_track' ? 0.88 : k === 'gravel_branch' ? 0.94 : 0.82,
        metalness: 0.04,
      });
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -2;
      mat.polygonOffsetUnits = -2;
      this.ownedMaterials.push(mat);
      matsByClass[k] = mat;
    }

    const pickMat = (rc: RoadClass) => {
      if (rc === 'highway_4lane') return matsByClass.highway_4lane;
      if (rc === 'gravel_branch') return matsByClass.gravel_branch;
      if (rc === 'forest_track') return matsByClass.forest_track;
      return matsByClass.highway_2lane;
    };

    const chunkSegLen = 512;

    for (const def of this.world.roadMeshDefs) {
      const pts = def.nodes;
      if (pts.length < 2) continue;
      const mat = pickMat(def.roadClass);
      const halfW = def.widthM * 0.5 + (def.surface === 'asphalt' ? 0.45 : 0.25);

      let secStart = 0;
      let secDist = 0;
      let totalV = 0;

      const emitSection = (iStart: number, iEnd: number, startV: number) => {
        const count = iEnd - iStart + 1;
        if (count < 2) return;
        let cx = 0;
        let cz = 0;
        for (let i = iStart; i <= iEnd; i++) {
          cx += pts[i].x;
          cz += pts[i].z;
        }
        cx /= count;
        cz /= count;

        const positions = new Float32Array(count * 2 * 3);
        const uvs = new Float32Array(count * 2 * 2);
        const indices: number[] = [];

        let vCoord = startV;
        for (let k = 0; k < count; k++) {
          const i = iStart + k;
          const p = pts[i];
          const prev = pts[Math.max(0, i - 1)];
          const next = pts[Math.min(pts.length - 1, i + 1)];
          const tx = next.x - prev.x;
          const tz = next.z - prev.z;
          const len = Math.hypot(tx, tz) || 1;
          const rx = -tz / len;
          const rz = tx / len;

          if (k > 0) {
            vCoord += Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) / 14;
          }

          const lx = p.x - rx * halfW;
          const lz = p.z - rz * halfW;
          const rxPos = p.x + rx * halfW;
          const rzPos = p.z + rz * halfW;
          // Лента сидит чуть выше кромок рельефа; на мостах точно совпадает с высотой настила без скачков
          const hC = this.world.sampleWorldHeight(p.x, p.z);
          const hL = this.world.sampleWorldHeight(lx, lz);
          const hR = this.world.sampleWorldHeight(rxPos, rzPos);
          const onBr = this.world.isOnBridgeWorld(p.x, p.z);
          const lift = onBr
            ? 0.13
            : def.roadClass === 'city_avenue'
            ? 0.105
            : def.surface === 'asphalt'
            ? 0.135
            : 0.11;
          const ly = onBr ? hC + lift : Math.max(hC, (hL + hR) * 0.5) + lift;

          const vi = k * 2;
          positions[vi * 3] = lx - cx;
          positions[vi * 3 + 1] = ly;
          positions[vi * 3 + 2] = lz - cz;
          positions[(vi + 1) * 3] = rxPos - cx;
          positions[(vi + 1) * 3 + 1] = ly;
          positions[(vi + 1) * 3 + 2] = rzPos - cz;

          uvs[vi * 2] = 0;
          uvs[vi * 2 + 1] = vCoord;
          uvs[(vi + 1) * 2] = 1;
          uvs[(vi + 1) * 2 + 1] = vCoord;

          if (k < count - 1) {
            const a = vi;
            const b = vi + 1;
            const cIdx = vi + 2;
            const d = vi + 3;
            // Обход строго против часовой стрелки при взгляде сверху: нормаль +Y
            indices.push(a, b, cIdx, b, d, cIdx);
          }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        geo.computeBoundingSphere();
        this.ownedGeos.push(geo);

        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.castShadow = false;
        this.group.add(mesh);
        this.roadSections.push({ mesh, centerWorldX: cx, centerWorldZ: cz });
      };

      for (let i = 1; i < pts.length; i++) {
        const d = Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z);
        secDist += d;
        if (secDist >= chunkSegLen || i === pts.length - 1) {
          emitSection(secStart, i, totalV);
          totalV += secDist / 14;
          secStart = i;
          secDist = 0;
        }
      }
    }
  }

  private buildBridges(): void {
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ad, roughness: 0.9, metalness: 0.05 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.55, metalness: 0.55 });
    const deckAsphaltMat = new THREE.MeshStandardMaterial({ color: 0x374151, roughness: 0.85, metalness: 0.02 });
    const pylonWhiteMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.72, metalness: 0.08 });
    const cableMat = new THREE.MeshBasicMaterial({ color: 0xcbd5e1 });
    this.ownedMaterials.push(concreteMat, steelMat, deckAsphaltMat, pylonWhiteMat, cableMat);

    for (const br of this.world.manifest.bridges) {
      const grp = this.createBridgeGroup(br, concreteMat, steelMat, deckAsphaltMat, pylonWhiteMat, cableMat);
      grp.rotation.y = br.rotY;
      this.group.add(grp);
      this.bridges.push({
        group: grp,
        worldX: br.x,
        worldZ: br.z,
        baseY: br.deckY,
      });
    }
  }

  private createBridgeGroup(
    br: BridgeSpec,
    concreteMat: THREE.Material,
    steelMat: THREE.Material,
    deckMat: THREE.Material,
    pylonMat: THREE.Material,
    cableMat: THREE.Material
  ): THREE.Group {
    const g = new THREE.Group();
    const L = br.lengthM;
    const W = br.widthM;

    // Несущая плита + асфальтовый настил
    const slabGeo = new THREE.BoxGeometry(W + 1.4, 1.35, L + 6);
    const slab = new THREE.Mesh(slabGeo, concreteMat);
    slab.position.set(0, -0.68, 0);
    g.add(slab);
    this.ownedGeos.push(slabGeo);

    const deckGeo = new THREE.BoxGeometry(W, 0.14, L + 6);
    const deck = new THREE.Mesh(deckGeo, deckMat);
    deck.position.set(0, 0.04, 0);
    g.add(deck);
    this.ownedGeos.push(deckGeo);

    // Боковые барьерные ограждения
    const railGeo = new THREE.BoxGeometry(0.45, 1.15, L + 6);
    this.ownedGeos.push(railGeo);
    for (const side of [-1, 1]) {
      const rail = new THREE.Mesh(railGeo, steelMat);
      rail.position.set(side * (W * 0.5 + 0.45), 0.58, 0);
      g.add(rail);
    }

    // Бетонные опоры до дна
    const pierH = Math.max(12, br.deckY + 6);
    const pierGeo = new THREE.BoxGeometry(W * 0.85, pierH, 3.2);
    this.ownedGeos.push(pierGeo);
    const pierCount = br.style === 'cable_stayed' ? 3 : 5;
    for (let i = 0; i < pierCount; i++) {
      const z = -L * 0.42 + (i / Math.max(1, pierCount - 1)) * (L * 0.84);
      const pier = new THREE.Mesh(pierGeo, concreteMat);
      pier.position.set(0, -pierH * 0.5 - 0.8, z);
      g.add(pier);
    }

    // Устои и насыпные пандусы на обоих концах моста (сидят заподлицо под настилом, не вылезают поверх дороги)
    const abutH = Math.max(7, br.deckY * 0.85 + 2);
    const abutGeo = new THREE.BoxGeometry(W + 2.4, abutH, 18);
    this.ownedGeos.push(abutGeo);
    for (const dir of [-1, 1]) {
      const abut = new THREE.Mesh(abutGeo, concreteMat);
      abut.position.set(0, -abutH * 0.5 - 0.18, dir * (L * 0.5 + 8.5));
      abut.rotation.x = dir * 0.05;
      g.add(abut);
    }

    if (br.style === 'city_arch') {
      // Московский городской арочный мост с каменным парапетом и низкими торшерами
      const parapetGeo = new THREE.BoxGeometry(0.55, 0.9, L + 4);
      const archGeo = new THREE.TorusGeometry(L * 0.42, 0.72, 6, 20, Math.PI);
      const lampPostGeo = new THREE.CylinderGeometry(0.1, 0.12, 5.4, 6);
      this.ownedGeos.push(parapetGeo, archGeo, lampPostGeo);
      const postPositions: Array<{ x: number; z: number }> = [];
      for (const side of [-1, 1]) {
        const para = new THREE.Mesh(parapetGeo, pylonMat);
        para.position.set(side * (W * 0.5 + 0.52), 0.72, 0);
        g.add(para);
        const arch = new THREE.Mesh(archGeo, pylonMat);
        arch.rotation.y = Math.PI * 0.5;
        arch.scale.set(1.0, 0.18, 1.0);
        arch.position.set(side * (W * 0.5 + 0.35), -5.4, 0);
        g.add(arch);
        for (let z = -L * 0.44; z <= L * 0.44; z += 26) {
          postPositions.push({ x: side * (W * 0.5 + 0.55), z });
        }
      }
      if (postPositions.length > 0) {
        const lpIm = new THREE.InstancedMesh(lampPostGeo, steelMat, postPositions.length);
        for (let i = 0; i < postPositions.length; i++) {
          this._dummy.position.set(postPositions[i].x, 3.1, postPositions[i].z);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          lpIm.setMatrixAt(i, this._dummy.matrix);
        }
        lpIm.computeBoundingSphere();
        g.add(lpIm);
      }
    } else if (br.style === 'suspension') {
      // Крымский мост: парные стальные пилоны-порталы с цепными подвесами
      const pylonH = 26;
      const legGeo = new THREE.BoxGeometry(1.5, pylonH, 1.8);
      const crossGeo = new THREE.BoxGeometry(W + 3.2, 1.8, 1.6);
      const hangerGeo = new THREE.CylinderGeometry(0.1, 0.1, 1, 4);
      const chainGeo = new THREE.BoxGeometry(0.5, 0.65, 1);
      this.ownedGeos.push(legGeo, crossGeo, hangerGeo, chainGeo);

      const pOffsets = [-L * 0.3, L * 0.3];
      for (const pz of pOffsets) {
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(legGeo, steelMat);
          leg.position.set(side * (W * 0.5 + 0.9), pylonH * 0.5 - 2, pz);
          g.add(leg);
        }
        const bar = new THREE.Mesh(crossGeo, steelMat);
        bar.position.set(0, pylonH - 3.6, pz);
        g.add(bar);
      }
      // Главные провисающие цепи между пилонами и якорями + вертикальные подвесы (InstancedMesh)
      const chainSegs: THREE.Matrix4[] = [];
      const hangerSegs: THREE.Matrix4[] = [];
      const cableYAt = (z: number): number => {
        if (Math.abs(z) <= L * 0.3) {
          const t = z / (L * 0.3);
          return 7.5 + (pylonH - 11.2) * t * t;
        }
        const distOut = Math.abs(z) - L * 0.3;
        const maxOut = L * 0.2;
        return Math.max(1.2, (pylonH - 3.7) * (1 - Math.min(1, distOut / maxOut)));
      };
      const steps = 16;
      const zA = new THREE.Vector3();
      const zB = new THREE.Vector3();
      const diff = new THREE.Vector3();
      const mid = new THREE.Vector3();
      const q = new THREE.Quaternion();
      const sc = new THREE.Vector3();
      const fwd = new THREE.Vector3(0, 0, 1);
      for (const side of [-1, 1]) {
        const sx = side * (W * 0.5 + 0.9);
        for (let i = 0; i < steps; i++) {
          const z0 = -L * 0.48 + (i / steps) * (L * 0.96);
          const z1 = -L * 0.48 + ((i + 1) / steps) * (L * 0.96);
          const y0 = cableYAt(z0);
          const y1 = cableYAt(z1);
          zA.set(sx, y0, z0);
          zB.set(sx, y1, z1);
          diff.subVectors(zB, zA);
          const len = diff.length();
          if (len < 0.01) continue;
          mid.addVectors(zA, zB).multiplyScalar(0.5);
          q.setFromUnitVectors(fwd, diff.clone().normalize());
          sc.set(1, 1, len + 0.2);
          chainSegs.push(new THREE.Matrix4().compose(mid, q, sc));
          const hLen = Math.max(0.5, y0 - 0.6);
          hangerSegs.push(
            new THREE.Matrix4().compose(
              new THREE.Vector3(sx, 0.6 + hLen * 0.5, z0),
              new THREE.Quaternion(),
              new THREE.Vector3(1, hLen, 1)
            )
          );
        }
      }
      if (chainSegs.length > 0) {
        const chIm = new THREE.InstancedMesh(chainGeo, pylonMat, chainSegs.length);
        for (let i = 0; i < chainSegs.length; i++) chIm.setMatrixAt(i, chainSegs[i]);
        chIm.computeBoundingSphere();
        g.add(chIm);
      }
      if (hangerSegs.length > 0) {
        const hnIm = new THREE.InstancedMesh(hangerGeo, cableMat, hangerSegs.length);
        for (let i = 0; i < hangerSegs.length; i++) hnIm.setMatrixAt(i, hangerSegs[i]);
        hnIm.computeBoundingSphere();
        g.add(hnIm);
      }
    } else if (br.style === 'river_girder') {
      // Силовые боковые фермы балочного моста через Обь (стойки сведены в 1 InstancedMesh)
      const trussBeamGeo = new THREE.BoxGeometry(0.35, 0.45, L);
      const trussPostGeo = new THREE.BoxGeometry(0.32, 5.4, 0.32);
      this.ownedGeos.push(trussBeamGeo, trussPostGeo);
      const postPositions: Array<{ x: number; z: number }> = [];
      for (const side of [-1, 1]) {
        const top = new THREE.Mesh(trussBeamGeo, steelMat);
        top.position.set(side * (W * 0.5 + 0.5), 5.6, 0);
        g.add(top);
        for (let z = -L * 0.48; z <= L * 0.48; z += 22) {
          postPositions.push({ x: side * (W * 0.5 + 0.5), z });
        }
      }
      if (postPositions.length > 0) {
        const postsIm = new THREE.InstancedMesh(trussPostGeo, steelMat, postPositions.length);
        for (let i = 0; i < postPositions.length; i++) {
          this._dummy.position.set(postPositions[i].x, 2.9, postPositions[i].z);
          this._dummy.rotation.set(0, 0, 0);
          this._dummy.scale.set(1, 1, 1);
          this._dummy.updateMatrix();
          postsIm.setMatrixAt(i, this._dummy.matrix);
        }
        postsIm.instanceMatrix.needsUpdate = true;
        postsIm.computeBoundingSphere();
        g.add(postsIm);
      }
    } else {
      // Вантовый мост во Владивостоке: два V-пилона + веер стальных вант (1 InstancedMesh вместо 48)
      const pylonH = 68;
      const legGeo = new THREE.BoxGeometry(2.4, pylonH, 3.2);
      const crossGeo = new THREE.BoxGeometry(W + 3.2, 2.2, 2.8);
      this.ownedGeos.push(legGeo, crossGeo);
      const cableGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 4);
      this.ownedGeos.push(cableGeo);

      const cableMats: THREE.Matrix4[] = [];
      const upAxis = new THREE.Vector3(0, 1, 0);
      const topVec = new THREE.Vector3();
      const botVec = new THREE.Vector3();
      const diffVec = new THREE.Vector3();
      const midVec = new THREE.Vector3();
      const qVec = new THREE.Quaternion();
      const scaleVec = new THREE.Vector3();

      for (const pz of [-L * 0.24, L * 0.24]) {
        for (const side of [-1, 1]) {
          const leg = new THREE.Mesh(legGeo, pylonMat);
          leg.position.set(side * (W * 0.5 + 1.2), pylonH * 0.5 - 6, pz);
          leg.rotation.z = side * 0.08;
          g.add(leg);
        }
        const bar1 = new THREE.Mesh(crossGeo, pylonMat);
        bar1.position.set(0, pylonH * 0.52, pz);
        g.add(bar1);
        const bar2 = new THREE.Mesh(crossGeo, pylonMat);
        bar2.position.set(0, pylonH * 0.86, pz);
        g.add(bar2);

        // Веер вант в обе стороны от пилона
        for (const side of [-1, 1]) {
          for (let ci = 1; ci <= 6; ci++) {
            topVec.set(side * (W * 0.5 + 0.3), 26 + ci * 5.2, pz);
            for (const dir of [-1, 1]) {
              botVec.set(side * (W * 0.5 + 0.4), 0.7, pz + dir * (ci * 14));
              diffVec.subVectors(botVec, topVec);
              const len = diffVec.length();
              midVec.addVectors(topVec, botVec).multiplyScalar(0.5);
              qVec.setFromUnitVectors(upAxis, diffVec.normalize());
              scaleVec.set(1, len, 1);
              const mat4 = new THREE.Matrix4().compose(midVec, qVec, scaleVec);
              cableMats.push(mat4);
            }
          }
        }
      }

      if (cableMats.length > 0) {
        const cablesIm = new THREE.InstancedMesh(cableGeo, cableMat, cableMats.length);
        for (let i = 0; i < cableMats.length; i++) {
          cablesIm.setMatrixAt(i, cableMats[i]);
        }
        cablesIm.instanceMatrix.needsUpdate = true;
        g.add(cablesIm);
      }
    }

    return g;
  }

  private buildPois(): void {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x4b525c, roughness: 0.9, metalness: 0.02 });
    padMat.polygonOffset = true;
    padMat.polygonOffsetFactor = -1;
    padMat.polygonOffsetUnits = -1;
    const roofDarkMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75, metalness: 0.12 });
    const plasterMat = new THREE.MeshStandardMaterial({ color: 0xcbd2d9, roughness: 0.86, metalness: 0.02 });
    const warmWallMat = new THREE.MeshStandardMaterial({ color: 0xc7aa82, roughness: 0.88, metalness: 0.02 });
    const timberMat = new THREE.MeshStandardMaterial({ color: 0x7a5436, roughness: 0.9, metalness: 0.02 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xdc6b27, roughness: 0.55, metalness: 0.15 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.6, metalness: 0.1 });
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.5 });
    const blueMetalMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.55, metalness: 0.35 });
    const craneMat = new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.6, metalness: 0.4 });
    this.ownedMaterials.push(
      padMat,
      roofDarkMat,
      plasterMat,
      warmWallMat,
      timberMat,
      canopyMat,
      whiteMat,
      gateMat,
      blueMetalMat,
      craneMat
    );

    const signTexHotel = makeSignTexture('ОТЕЛЬ', '#0f172a', '#f59e0b');
    const signTexCafe = makeSignTexture('КАФЕ', '#1c1917', '#fbbf24');
    const signTexGas = makeSignTexture('АЗС 24Ч', '#1d4ed8', '#f8fafc');
    const signTexGarage = makeSignTexture('ГАРАЖ', '#1e293b', '#f59e0b');
    this.ownedTextures.push(signTexHotel, signTexCafe, signTexGas, signTexGarage);

    const signHotelMat = new THREE.MeshBasicMaterial({ map: signTexHotel });
    const signCafeMat = new THREE.MeshBasicMaterial({ map: signTexCafe });
    const signGasMat = new THREE.MeshBasicMaterial({ map: signTexGas });
    const signGarageMat = new THREE.MeshBasicMaterial({ map: signTexGarage });
    this.ownedMaterials.push(signHotelMat, signCafeMat, signGasMat, signGarageMat);

    for (const poi of this.world.manifest.pois) {
      const baseY = this.world.sampleWorldHeight(poi.x, poi.z);
      const grp = this.createPoiGroup(
        poi,
        padMat,
        roofDarkMat,
        plasterMat,
        warmWallMat,
        timberMat,
        canopyMat,
        whiteMat,
        gateMat,
        blueMetalMat,
        craneMat,
        signHotelMat,
        signCafeMat,
        signGasMat,
        signGarageMat
      );
      // Короткий подъездной асфальт от площадки POI к ближайшей трассе + регистрация проёма в отбойнике
      if (poi.hasEnterablePad) {
        const nr = this.world.getNearestRoadPointWorld(poi.x, poi.z);
        if (nr && nr.dist > 8 && nr.dist < 95) {
          this.drivewaySegs.push({ x0: poi.x, z0: poi.z, x1: nr.x, z1: nr.z });
          const dx = nr.x - poi.x;
          const dz = nr.z - poi.z;
          const dist = Math.hypot(dx, dz);
          const roadEndY = this.world.sampleWorldHeight(nr.x, nr.z);
          const slopePitch = -Math.atan2(roadEndY - baseY, Math.max(1, dist));
          const fullLen = Math.hypot(dist, roadEndY - baseY) + 3.5;
          const driveGeo = new THREE.BoxGeometry(11.0, 0.22, fullLen);
          this.ownedGeos.push(driveGeo);
          const drive = new THREE.Mesh(driveGeo, padMat);
          const cosR = Math.cos(-poi.rotY);
          const sinR = Math.sin(-poi.rotY);
          const mx = dx * 0.5;
          const mz = dz * 0.5;
          drive.position.set(
            mx * cosR - mz * sinR,
            (roadEndY - baseY) * 0.5 - 0.02,
            mx * sinR + mz * cosR
          );
          drive.rotation.order = 'YXZ';
          drive.rotation.y = Math.atan2(dx, dz) - poi.rotY;
          drive.rotation.x = slopePitch;
          grp.add(drive);
        }
      }

      grp.rotation.y = poi.rotY;
      this.group.add(grp);
      this.pois.push({
        group: grp,
        worldX: poi.x,
        worldZ: poi.z,
        baseY,
      });

      // Регистрируем коллайдеры основных зданий (стоянки остаются свободными для заезда)
      if (poi.kind === 'hotel') {
        this.world.addWorldCollider(poi.x, poi.z, 9.5, 8.5, 'building', false);
      } else if (poi.kind === 'cafe') {
        this.world.addWorldCollider(poi.x, poi.z, 6.2, 4.8, 'building', false);
      } else if (poi.kind === 'garage') {
        this.world.addWorldCollider(poi.x, poi.z, 10.0, 6.5, 'building', false);
      } else if (poi.kind === 'gas_station') {
        this.world.addWorldCollider(poi.x - 10, poi.z, 4.0, 3.8, 'building', false);
      }
    }
  }

  private createPoiGroup(
    poi: PoiSpec,
    padMat: THREE.Material,
    roofDarkMat: THREE.Material,
    plasterMat: THREE.Material,
    warmWallMat: THREE.Material,
    timberMat: THREE.Material,
    canopyMat: THREE.Material,
    whiteMat: THREE.Material,
    gateMat: THREE.Material,
    blueMetalMat: THREE.Material,
    craneMat: THREE.Material,
    signHotelMat: THREE.Material,
    signCafeMat: THREE.Material,
    signGasMat: THREE.Material,
    signGarageMat: THREE.Material
  ): THREE.Group {
    const g = new THREE.Group();

    const addBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
      const geo = new THREE.BoxGeometry(w, h, d);
      this.ownedGeos.push(geo);
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      g.add(m);
      return m;
    };

    if (poi.hasEnterablePad) {
      // Глубокий бетонный цоколь площадки исключает зависание на крутых сопках и у бухты
      const skirtH = poi.kind === 'viewpoint' || poi.kind === 'port' ? 12.0 : 4.5;
      addBox(poi.radiusM * 1.5, skirtH, poi.radiusM * 1.2, 0, -skirtH * 0.5 + 0.12, 0, padMat);
    }

    if (poi.kind === 'hotel') {
      addBox(18, 7.6, 10.5, 0, 3.8, 0, warmWallMat);
      addBox(17.8, 6.2, 10.62, 0, 4.0, 0, this.windowMat);
      addBox(19.2, 0.9, 11.8, 0, 8.05, 0, roofDarkMat);
      addBox(7.2, 0.45, 3.6, 0, 3.1, 6.8, canopyMat);
      addBox(0.35, 3.1, 0.35, -3.1, 1.55, 8.2, gateMat);
      addBox(0.35, 3.1, 0.35, 3.1, 1.55, 8.2, gateMat);
      addBox(9.2, 2.3, 0.45, 0, 9.65, 4.6, signHotelMat);
      // Разметка парковочных мест перед отелем
      for (let i = -2; i <= 2; i++) {
        addBox(0.16, 0.06, 4.8, i * 3.4, 0.15, 11.5, whiteMat);
      }
      // Фонари на парковке
      for (const lx of [-11, 11]) {
        addBox(0.24, 6.2, 0.24, lx, 3.1, 10.5, gateMat);
        addBox(1.1, 0.26, 0.6, lx, 6.2, 10.2, this.lampBulbMat);
      }
    } else if (poi.kind === 'gas_station') {
      // Навес АЗС над колонками
      addBox(14.5, 0.95, 8.8, 4.5, 5.4, 0, whiteMat);
      addBox(14.7, 0.45, 9.0, 4.5, 5.95, 0, canopyMat);
      for (const sx of [-1.2, 10.2]) {
        for (const sz of [-3.1, 3.1]) {
          addBox(0.55, 5.2, 0.55, sx, 2.6, sz, whiteMat);
        }
      }
      // Островки колонок
      addBox(1.4, 1.5, 4.6, 1.8, 0.75, 0, gateMat);
      addBox(1.4, 1.5, 4.6, 7.2, 0.75, 0, gateMat);
      // Магазин оператора
      addBox(7.4, 3.5, 6.2, -10, 1.75, 0, plasterMat);
      addBox(7.6, 2.2, 6.32, -10, 1.85, 0, this.windowMat);
      addBox(7.8, 0.5, 6.8, -10, 3.7, 0, blueMetalMat);
      // Стела
      addBox(2.8, 9.2, 0.55, 13.8, 4.6, 4.5, blueMetalMat);
      addBox(2.6, 1.2, 0.65, 13.8, 8.1, 4.5, signGasMat);
    } else if (poi.kind === 'cafe') {
      addBox(12.2, 4.4, 8.0, 0, 2.2, 0, timberMat);
      addBox(11.6, 2.6, 8.14, 0, 2.2, 0, this.windowMat);
      addBox(13.4, 0.75, 9.4, 0, 4.75, 0, roofDarkMat);
      addBox(5.5, 0.35, 2.8, 0, 2.8, 5.2, canopyMat);
      addBox(6.8, 1.7, 0.35, 0, 5.9, 3.8, signCafeMat);
      addBox(2.4, 0.85, 1.1, -3.5, 0.42, 6.0, timberMat);
      addBox(2.4, 0.85, 1.1, 3.5, 0.42, 6.0, timberMat);
    } else if (poi.kind === 'garage') {
      addBox(19.5, 6.0, 12.2, 0, 3.0, 0, plasterMat);
      addBox(20.1, 0.65, 12.8, 0, 6.3, 0, roofDarkMat);
      addBox(5.2, 4.2, 0.3, -4.4, 2.1, 6.12, gateMat);
      addBox(5.2, 4.2, 0.3, 4.4, 2.1, 6.12, gateMat);
      addBox(8.6, 2.0, 0.4, 0, 7.6, 5.8, signGarageMat);
      addBox(2.6, 2.2, 2.6, 12.2, 1.1, -2.5, canopyMat);
      addBox(0.24, 6.2, 0.24, -10.5, 3.1, 8.0, gateMat);
      addBox(1.1, 0.26, 0.6, -10.5, 6.2, 7.7, this.lampBulbMat);
    } else if (poi.kind === 'bus_stop') {
      addBox(5.2, 2.8, 0.35, 0, 1.4, -1.2, plasterMat);
      addBox(0.35, 2.8, 2.8, -2.4, 1.4, 0.1, plasterMat);
      addBox(0.35, 2.8, 2.8, 2.4, 1.4, 0.1, plasterMat);
      addBox(5.6, 0.35, 3.4, 0, 2.95, 0.15, blueMetalMat);
      addBox(3.8, 0.45, 0.6, 0, 0.45, -0.5, timberMat);
    } else if (poi.kind === 'village') {
      // Деревенские избы с двускатной крышей, окнами, печной трубой и забором — строго вне полотна дороги!
      const rng = createRng(Math.round(poi.x * 13 + poi.z * 7));
      const cosP = Math.cos(poi.rotY);
      const sinP = Math.sin(poi.rotY);
      const gableGeo = new THREE.ConeGeometry(4.8, 2.5, 4);
      gableGeo.rotateY(Math.PI * 0.25);
      gableGeo.scale(1.22, 1.0, 0.94);
      this.ownedGeos.push(gableGeo);

      let placed = 0;
      for (let attempt = 0; attempt < 42 && placed < 8; attempt++) {
        const ang = (attempt / 8) * Math.PI * 2 + rng() * 0.45;
        const dist = 22 + rng() * 34;
        const hx = Math.cos(ang) * dist;
        const hz = Math.sin(ang) * dist;
        const wx = poi.x + hx * cosP + hz * sinP;
        const wz = poi.z - hx * sinP + hz * cosP;
        const rd = this.world.getRoadDistWorld(wx, wz);
        if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + 14) continue;
        if (this.world.isInsideWaterWorld(wx, wz, 0.2)) continue;

        const baseLocalY = this.world.sampleWorldHeight(wx, wz) - this.world.sampleWorldHeight(poi.x, poi.z);
        const hut = new THREE.Group();
        hut.position.set(hx, baseLocalY, hz);
        hut.rotation.y = Math.atan2(-hx, -hz) + (rng() - 0.5) * 0.35;

        const addHutBox = (w: number, h: number, d: number, x: number, y: number, z: number, mat: THREE.Material) => {
          const geo = new THREE.BoxGeometry(w, h, d);
          this.ownedGeos.push(geo);
          const m = new THREE.Mesh(geo, mat);
          m.position.set(x, y, z);
          hut.add(m);
        };
        // Глубокий подпол против щелей на склонах
        addHutBox(7.2, 5.2, 5.6, 0, 1.0, 0, timberMat);
        // Двускатная крыша + печная труба
        const roof = new THREE.Mesh(gableGeo, roofDarkMat);
        roof.position.set(0, 4.85, 0);
        hut.add(roof);
        addHutBox(0.75, 1.9, 0.75, 1.8, 5.1, -0.8, plasterMat);
        // Светящиеся окна + наличники и крыльцо
        addHutBox(1.3, 1.1, 0.14, -1.6, 2.0, 2.84, this.lampBulbMat);
        addHutBox(1.3, 1.1, 0.14, 1.6, 2.0, 2.84, this.lampBulbMat);
        addHutBox(1.3, 1.1, 0.14, -1.6, 2.0, -2.84, this.lampBulbMat);
        addHutBox(1.3, 1.1, 0.14, 1.6, 2.0, -2.84, this.lampBulbMat);
        addHutBox(2.2, 2.2, 1.2, 0, 1.1, 3.2, gateMat);
        // Палисадник
        addHutBox(10.8, 0.9, 0.18, 0, 0.45, 5.8, timberMat);
        addHutBox(0.18, 0.9, 10.6, -5.4, 0.45, 0.5, timberMat);
        addHutBox(0.18, 0.9, 10.6, 5.4, 0.45, 0.5, timberMat);

        g.add(hut);
        this.world.addWorldCollider(wx, wz, 4.8, 5.2, 'building', false);
        placed++;
      }
    } else if (poi.kind === 'viewpoint') {
      // Деревянный настил с трёхсторонними перилами, беседкой, скамейкой и фонарём
      addBox(16.0, 0.42, 11.0, 0, 0.25, 0, timberMat);
      addBox(16.0, 1.1, 0.3, 0, 0.95, 5.35, timberMat);
      addBox(0.3, 1.1, 11.0, -7.85, 0.95, 0, timberMat);
      addBox(0.3, 1.1, 11.0, 7.85, 0.95, 0, timberMat);
      for (const px of [-7.8, -3.9, 0, 3.9, 7.8]) {
        addBox(0.32, 1.3, 0.32, px, 1.0, 5.35, gateMat);
      }
      // Навес / павильон смотровой
      addBox(5.4, 3.0, 3.8, -3.2, 1.75, -1.6, timberMat);
      addBox(4.8, 1.8, 3.92, -3.2, 1.9, -1.6, this.windowMat);
      addBox(6.4, 0.55, 4.6, -3.2, 3.45, -1.6, roofDarkMat);
      addBox(3.4, 0.55, 0.8, 3.8, 0.65, 2.2, timberMat);
      addBox(0.24, 5.8, 0.24, 6.2, 3.1, -3.5, gateMat);
      addBox(1.1, 0.26, 0.6, 6.2, 6.0, -3.2, this.lampBulbMat);
    } else if (poi.kind === 'port') {
      // Два портальных крана с раскосами (сдвинуты дальше от зоны парковки/спавна!) + контейнеры + мачты освещения
      for (const cx of [-18, 32]) {
        addBox(2.2, 26, 2.2, cx - 5, 13, -18, craneMat);
        addBox(2.2, 26, 2.2, cx + 5, 13, -18, craneMat);
        addBox(16, 2.6, 4.0, cx, 26, -18, craneMat);
        addBox(38, 1.8, 2.2, cx + 6, 27.6, -18, craneMat);
        addBox(11, 1.2, 1.4, cx, 10, -18, gateMat);
        addBox(11, 1.2, 1.4, cx, 18, -18, gateMat);
      }
      // Складской ангар
      addBox(28, 7.5, 13, -38, 3.75, -14, plasterMat);
      addBox(29, 0.6, 14, -38, 7.8, -14, blueMetalMat);
      // Штабели контейнеров
      const colors = [blueMetalMat, canopyMat, gateMat, whiteMat];
      for (let i = 0; i < 12; i++) {
        addBox(
          6.2,
          2.6,
          2.5,
          -14 + (i % 6) * 7.2,
          1.4 + Math.floor(i / 6) * 2.7,
          -2,
          colors[i % colors.length]
        );
      }
      // Портовые мачты освещения и кнехты вдоль пирса
      for (const mx of [-48, 0, 48]) {
        addBox(0.55, 18, 0.55, mx, 9, 26, gateMat);
        addBox(3.4, 0.45, 0.8, mx, 18.2, 26, this.lampBulbMat);
      }
      for (let bx = -50; bx <= 50; bx += 16) {
        addBox(0.6, 1.0, 0.6, bx, 0.6, 36, canopyMat);
      }
    }

    return g;
  }

  private generateChunkProps(cx: number, cz: number): ChunkPropSet {
    const out: ChunkPropSet = {
      spruce: [],
      pine: [],
      birch: [],
      bushes: [],
      guardrails: [],
      guardrailPosts: [],
      powerPoles: [],
      wires: [],
      lamps: [],
      kmPosts: [],
      delineators: [],
    };
    const minX = cx * CHUNK_SIZE_M;
    const minZ = cz * CHUNK_SIZE_M;
    const maxX = minX + CHUNK_SIZE_M;
    const maxZ = minZ + CHUNK_SIZE_M;
    const rng = createRng(cx * 73856093 ^ cz * 19349663 ^ 210509);
    const biome = sampleRegionBiomeAtX(minX + CHUNK_SIZE_M * 0.5);
    const density = Math.max(0.35, Math.min(1.25, this.forestDensity));

    const isNearPoi = (wx: number, wz: number, extraPad: number): boolean => {
      for (let p = 0; p < this.world.manifest.pois.length; p++) {
        const poi = this.world.manifest.pois[p];
        if (Math.hypot(wx - poi.x, wz - poi.z) < poi.radiusM + extraPad) {
          return true;
        }
      }
      // Обязательный вырез в отбойниках/столбах в створе подъезда к любому POI
      const driveClear = Math.max(12, extraPad);
      for (let d = 0; d < this.drivewaySegs.length; d++) {
        const seg = this.drivewaySegs[d];
        const dx = seg.x1 - seg.x0;
        const dz = seg.z1 - seg.z0;
        const lenSq = dx * dx + dz * dz;
        if (lenSq < 0.01) continue;
        let t = ((wx - seg.x0) * dx + (wz - seg.z0) * dz) / lenSq;
        if (t < 0) t = 0;
        else if (t > 1) t = 1;
        const px = seg.x0 + dx * t;
        const pz = seg.z0 + dz * t;
        if (Math.hypot(wx - px, wz - pz) < driveClear) return true;
      }
      return false;
    };

    const pushBiomeTree = (wx: number, wz: number, wy: number, scaleBase: number) => {
      const scale = scaleBase * (0.78 + rng() * 0.62);
      const rec: InstanceRec = {
        x: wx,
        y: wy - 0.16,
        z: wz,
        rotY: rng() * Math.PI * 2,
        sx: scale,
        sy: scale * (0.9 + rng() * 0.28),
        sz: scale,
      };
      const r = rng();
      if (biome === 'central_russia') {
        if (r < 0.44) out.birch.push(rec);
        else if (r < 0.78) out.pine.push(rec);
        else out.spruce.push(rec);
      } else if (biome === 'siberia_taiga') {
        if (r < 0.58) out.spruce.push(rec);
        else if (r < 0.86) out.pine.push(rec);
        else out.birch.push(rec);
      } else {
        if (r < 0.46) out.spruce.push(rec);
        else if (r < 0.74) out.birch.push(rec);
        else out.pine.push(rec);
      }
    };

    // 1. Фоновый биомный лес (строго вне дорог, городов, водоёмов, мостов и POI)
    const baseTrees = this.isLowTier
      ? biome === 'central_russia'
        ? 20
        : 32
      : biome === 'central_russia'
      ? 38
      : biome === 'siberia_taiga'
      ? 62
      : 48;
    const treeAttempts = Math.round(baseTrees * density);

    for (let i = 0; i < treeAttempts; i++) {
      const wx = minX + rng() * CHUNK_SIZE_M;
      const wz = minZ + rng() * CHUNK_SIZE_M;
      if (this.world.isInsideWaterWorld(wx, wz, 0.14)) continue;
      if (this.world.isNearBridgeWorld(wx, wz, 34, 20)) continue;
      if (this.world.isInsideCityWorld(wx, wz, 0.94)) continue;
      if (isNearPoi(wx, wz, 12)) continue;

      const rd = this.world.getRoadDistWorld(wx, wz);
      if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + 10.5) continue;

      const wy = this.world.sampleWorldHeight(wx, wz);
      // Поля в средней полосе чередуются с плотными перелесками
      const meadowMask = Math.sin(wx * 0.0018 + 1.3) * Math.cos(wz * 0.0022 - 0.7);
      if (biome === 'central_russia' && meadowMask < -0.25 && rng() < 0.72) {
        out.bushes.push({ x: wx, y: wy - 0.08, z: wz, rotY: rng() * Math.PI * 2, sx: 0.9 + rng() * 0.7, sy: 0.8 + rng() * 0.5, sz: 0.9 + rng() * 0.7 });
        continue;
      }
      pushBiomeTree(wx, wz, wy, 1.0);
    }

    // 2. Упорядоченная расстановка дорожных объектов по точным серединам сегментов
    for (const def of this.world.roadMeshDefs) {
      const pts = def.nodes;
      const isCityAve = def.roadClass === 'city_avenue';
      const isBranch = def.roadClass === 'gravel_branch' || def.roadClass === 'forest_track';
      let accDist = 0;
      let prevPolePos: { x: number; y: number; z: number } | null = null;

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 0.5) continue;
        accDist += segLen;

        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        const inChunk = mx >= minX && mx < maxX && mz >= minZ && mz < maxZ;
        if (!inChunk && !def.hasPowerLine) continue;

        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const rx = -(b.z - a.z) / segLen;
        const rz = (b.x - a.x) / segLen;
        const half = def.widthM * 0.5 + def.shoulderM;

        // Строгие общие маски безопасности: вода, мосты, другие дороги (перекрёстки/съезды), города и POI
        const inWater = this.world.isInsideWaterWorld(mx, mz, 0.30);
        const nearBridge = this.world.isNearBridgeWorld(mx, mz, 36, 18);
        const otherDist = this.world.getOtherRoadDistWorld(mx, mz, def.id);
        const nearJunction = otherDist < 16;
        const nearPoiDriveway = isNearPoi(mx, mz, 14);
        const inCity = this.world.isInsideCityWorld(mx, mz, 0.96);

        // 2a. Линия ЛЭП и натянутые провода вдоль правой обочины (проверяем весь ряд для связности проводов)
        if (def.hasPowerLine && i % 3 === 0) {
          const px = mx + rx * (half + 11.5);
          const pz = mz + rz * (half + 11.5);
          const poleBlocked =
            this.world.isInsideWaterWorld(px, pz, 0.25) ||
            this.world.isNearBridgeWorld(px, pz, 34, 24) ||
            this.world.getOtherRoadDistWorld(px, pz, def.id) < 14 ||
            isNearPoi(px, pz, 12);
          if (!poleBlocked) {
            const py = this.world.sampleWorldHeight(px, pz) - 0.1;
            const curTop = { x: px, y: py + 8.35, z: pz };
            if (inChunk) {
              out.powerPoles.push({ x: px, y: py, z: pz, rotY: yaw, sx: 1, sy: 1, sz: 1 });
              if (prevPolePos && Math.hypot(curTop.x - prevPolePos.x, curTop.z - prevPolePos.z) < 140) {
                const wx = curTop.x - prevPolePos.x;
                const wy = curTop.y - prevPolePos.y;
                const wz = curTop.z - prevPolePos.z;
                const hLen = Math.hypot(wx, wz) || 1;
                const fullLen = Math.hypot(hLen, wy);
                out.wires.push({
                  x: (prevPolePos.x + curTop.x) * 0.5,
                  y: (prevPolePos.y + curTop.y) * 0.5,
                  z: (prevPolePos.z + curTop.z) * 0.5,
                  rotY: Math.atan2(wx, wz),
                  rotX: -Math.atan2(wy, hLen),
                  sx: 1,
                  sy: 1,
                  sz: fullLen,
                });
              }
            }
            prevPolePos = curTop;
          } else {
            prevPolePos = null;
          }
        }

        if (!inChunk) continue;
        if (inWater) continue;

        // 2b. Сплошной отбойник с опорами и уклоном строго по сегменту (без пересечений и съездов!)
        const allowGuardrail =
          def.hasGuardrail && !def.isRing && !isCityAve && !nearBridge && !nearJunction && !nearPoiDriveway && !inCity;
        if (allowGuardrail) {
          for (const side of [-1, 1]) {
            const off = half - 0.45;
            const ax = a.x + rx * side * off;
            const az = a.z + rz * side * off;
            const bx = b.x + rx * side * off;
            const bz = b.z + rz * side * off;
            const gx = (ax + bx) * 0.5;
            const gz = (az + bz) * 0.5;
            const hyA = this.world.sampleWorldHeight(ax, az);
            const hyB = this.world.sampleWorldHeight(bx, bz);
            const hyMid = (hyA + hyB) * 0.5;
            const pitch = -Math.atan2(hyB - hyA, segLen);
            out.guardrails.push({
              x: gx,
              y: hyMid,
              z: gz,
              rotY: yaw,
              rotX: pitch,
              sx: 1,
              sy: 1,
              sz: segLen + 0.32,
            });
            // Опорные стойки каждые ~8-12 м (в начале и середине сегмента)
            out.guardrailPosts.push({ x: ax, y: hyA, z: az, rotY: yaw, sx: 1, sy: 1, sz: 1 });
            if (segLen > 14) {
              out.guardrailPosts.push({ x: gx, y: hyMid, z: gz, rotY: yaw, sx: 1, sy: 1, sz: 1 });
            }
          }
        }

        // 2c. Уличные фонари на кольцевой и проспектах — никогда в створе перекрёстков!
        if (def.hasStreetLamps && i % 2 === 0 && !nearBridge && !nearJunction && !nearPoiDriveway) {
          const side = i % 4 === 0 ? 1 : -1;
          const lx = mx + rx * side * (half + 1.25);
          const lz = mz + rz * side * (half + 1.25);
          if (this.world.getOtherRoadDistWorld(lx, lz, def.id) > 10 && !this.world.isInsideWaterWorld(lx, lz, 0.25)) {
            out.lamps.push({
              x: lx,
              y: this.world.sampleWorldHeight(lx, lz) - 0.05,
              z: lz,
              rotY: yaw + (side === 1 ? Math.PI * 0.5 : -Math.PI * 0.5),
              sx: 1,
              sy: 1,
              sz: 1,
            });
          }
        }

        // 2d. Километровые столбики вдоль загородных асфальтированных трасс
        if (
          def.surface === 'asphalt' &&
          !def.isRing &&
          !isCityAve &&
          !nearBridge &&
          !nearJunction &&
          !nearPoiDriveway &&
          !inCity &&
          accDist > 80 &&
          i % 3 === 1
        ) {
          const side = i % 6 === 1 ? 1 : -1;
          const kx = mx + rx * side * (half + 0.85);
          const kz = mz + rz * side * (half + 0.85);
          out.kmPosts.push({
            x: kx,
            y: this.world.sampleWorldHeight(kx, kz) - 0.08,
            z: kz,
            rotY: yaw,
            sx: 1,
            sy: 1,
            sz: 1,
          });
        }

        // 2e. Придорожные столбики (на лесных/грунтовых дорогах и на участках трассы без отбойника)
        const needDelineators = (isBranch || (!allowGuardrail && !isCityAve && !def.isRing && !inCity)) && !nearBridge && !nearJunction && !nearPoiDriveway;
        if (needDelineators && i % 1 === 0) {
          for (const side of [-1, 1]) {
            const dx = mx + rx * side * (half + 0.55);
            const dz = mz + rz * side * (half + 0.55);
            out.delineators.push({
              x: dx,
              y: this.world.sampleWorldHeight(dx, dz) - 0.04,
              z: dz,
              rotY: yaw,
              sx: 1,
              sy: 0.9 + (hash2i(Math.round(dx), Math.round(dz)) * 0.2),
              sz: 1,
            });
          }
        }

        // 2f. Плотное лесное обрамление дороги и кустарник (в стиле фото: стена леса / открытые холмы)
        if (!inCity && !isCityAve && !def.isRing && !nearBridge && !nearPoiDriveway) {
          const band = Math.sin(mx * 0.0018 + 1.3) * Math.cos(mz * 0.0022 - 0.7);
          const isForestWall = isBranch || biome === 'siberia_taiga' || band > -0.15;
          const edgeSteps = this.isLowTier ? 1 : isForestWall ? 2 : 1;
          for (const side of [-1, 1]) {
            for (let row = 0; row < edgeSteps; row++) {
              const lateral =
                isForestWall
                  ? half + (isBranch ? 8.2 : 13.0) + row * 12.5 + rng() * 6.5
                  : half + 11.5 + rng() * 9.0;
              const tx = mx + rx * side * lateral + (rng() - 0.5) * 6.0;
              const tz = mz + rz * side * lateral + (rng() - 0.5) * 6.0;
              if (this.world.isInsideWaterWorld(tx, tz, 0.14)) continue;
              if (this.world.isNearBridgeWorld(tx, tz, 34, 18)) continue;
              if (this.world.isInsideCityWorld(tx, tz, 0.95)) continue;
              if (isNearPoi(tx, tz, 13)) continue;
              if (this.world.getOtherRoadDistWorld(tx, tz, def.id) < 9.5) continue;
              // Не ставим высокие деревья прямо под провода ЛЭП
              if (def.hasPowerLine && side === 1 && Math.abs(lateral - (half + 11.5)) < 4.5) continue;

              const ty = this.world.sampleWorldHeight(tx, tz);
              if (isForestWall && rng() < 0.78 * Math.min(1, density)) {
                pushBiomeTree(tx, tz, ty, isBranch ? 1.08 : 1.02);
              } else if (rng() < 0.65) {
                out.bushes.push({
                  x: tx,
                  y: ty - 0.06,
                  z: tz,
                  rotY: rng() * Math.PI * 2,
                  sx: 0.85 + rng() * 0.85,
                  sy: 0.75 + rng() * 0.6,
                  sz: 0.85 + rng() * 0.85,
                });
              }
            }
          }
        }
      }
    }

    return out;
  }

  public syncPositions(origin: FloatingOriginState): void {
    const ox = origin.originX;
    const oz = origin.originZ;
    for (let i = 0; i < this.roadSections.length; i++) {
      const s = this.roadSections[i];
      s.mesh.position.set(s.centerWorldX - ox, 0, s.centerWorldZ - oz);
    }
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      b.group.position.set(b.worldX - ox, b.baseY, b.worldZ - oz);
    }
    for (let i = 0; i < this.pois.length; i++) {
      const p = this.pois[i];
      p.group.position.set(p.worldX - ox, p.baseY, p.worldZ - oz);
    }
    this.lastOriginX = Number.NaN;
  }

  public update(localX: number, localZ: number): void {
    const origin = this.world.origin;
    const wx = localX + origin.originX;
    const wz = localZ + origin.originZ;
    const { cx: centerCx, cz: centerCz } = worldToChunkCoord(wx, wz);

    if (
      centerCx === this.lastCenterCx &&
      centerCz === this.lastCenterCz &&
      origin.originX === this.lastOriginX &&
      origin.originZ === this.lastOriginZ
    ) {
      return;
    }

    this.lastCenterCx = centerCx;
    this.lastCenterCz = centerCz;
    this.lastOriginX = origin.originX;
    this.lastOriginZ = origin.originZ;

    // Отключаем рендер дальних мостов и придорожных POI за пределами дальности прорисовки
    const cullBridge = this.drawDistance + 650;
    for (let i = 0; i < this.bridges.length; i++) {
      const b = this.bridges[i];
      b.group.visible = Math.hypot(wx - b.worldX, wz - b.worldZ) <= cullBridge;
    }
    const cullPoi = this.drawDistance + 420;
    for (let i = 0; i < this.pois.length; i++) {
      const p = this.pois[i];
      p.group.visible = Math.hypot(wx - p.worldX, wz - p.worldZ) <= cullPoi;
    }

    const r = this.propRadiusChunks;
    const activeKeys = new Set<string>();
    const activeSets: ChunkPropSet[] = [];

    for (let dz = -r; dz <= r; dz++) {
      for (let dx = -r; dx <= r; dx++) {
        const cx = centerCx + dx;
        const cz = centerCz + dz;
        const key = chunkKey(cx, cz);
        activeKeys.add(key);
        let set = this.chunkCache.get(key);
        if (!set) {
          set = this.generateChunkProps(cx, cz);
          this.chunkCache.set(key, set);
        }
        activeSets.push(set);
      }
    }

    // Держим кеш ограниченным, чтобы RAM не росла за долгую поездку на 20 км
    if (this.chunkCache.size > (r * 2 + 3) * (r * 2 + 3)) {
      for (const k of this.chunkCache.keys()) {
        if (!activeKeys.has(k)) this.chunkCache.delete(k);
      }
    }

    const ox = origin.originX;
    const oz = origin.originZ;
    this._dummy.rotation.order = 'YXZ';
    const fillPair = (
      imA: THREE.InstancedMesh,
      imB: THREE.InstancedMesh | null,
      maxCount: number,
      getter: (s: ChunkPropSet) => InstanceRec[]
    ) => {
      let idx = 0;
      for (let sIdx = 0; sIdx < activeSets.length && idx < maxCount; sIdx++) {
        const arr = getter(activeSets[sIdx]);
        for (let i = 0; i < arr.length && idx < maxCount; i++) {
          const item = arr[i];
          this._dummy.position.set(item.x - ox, item.y, item.z - oz);
          this._dummy.rotation.set(item.rotX ?? 0, item.rotY, 0);
          this._dummy.scale.set(item.sx, item.sy, item.sz);
          this._dummy.updateMatrix();
          imA.setMatrixAt(idx, this._dummy.matrix);
          if (imB) imB.setMatrixAt(idx, this._dummy.matrix);
          idx++;
        }
      }
      imA.count = idx;
      imA.instanceMatrix.needsUpdate = true;
      if (imB) {
        imB.count = idx;
        imB.instanceMatrix.needsUpdate = true;
      }
    };

    fillPair(this.spruceTrunkIM, this.spruceCrownIM, this.maxTreesPerSpecies, (s) => s.spruce);
    fillPair(this.pineTrunkIM, this.pineCrownIM, this.maxTreesPerSpecies, (s) => s.pine);
    fillPair(this.birchTrunkIM, this.birchCrownIM, this.maxTreesPerSpecies, (s) => s.birch);
    fillPair(this.bushIM, null, this.maxBushes, (s) => s.bushes);
    fillPair(this.guardrailIM, null, this.maxGuardrails, (s) => s.guardrails);
    fillPair(this.guardrailPostIM, null, this.maxGuardrailPosts, (s) => s.guardrailPosts);
    fillPair(this.powerPoleIM, this.crossarmIM, this.maxPoles, (s) => s.powerPoles);
    fillPair(this.wireIM, null, this.maxWires, (s) => s.wires);
    fillPair(this.lampPoleIM, this.lampBulbIM, this.maxLamps, (s) => s.lamps);
    fillPair(this.kmPostIM, this.kmCapIM, this.maxKmPosts, (s) => s.kmPosts);
    fillPair(this.delineatorIM, null, this.maxDelineators, (s) => s.delineators);
  }

  public getTreeCount(): number {
    return this.spruceTrunkIM.count + this.pineTrunkIM.count + this.birchTrunkIM.count;
  }

  public dispose(): void {
    this.chunkCache.clear();
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.group.clear();
  }
}
