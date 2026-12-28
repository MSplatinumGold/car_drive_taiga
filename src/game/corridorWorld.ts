import type { RoadEventData, SeasonType, SurfaceType } from './types';
import type { StaticCollider } from './worldData';
import type { WorldRuntime } from './worldRuntime';
import {
  CHUNK_SIZE_M,
  FLOATING_ORIGIN_THRESHOLD_M,
  RUSSIA_CORRIDOR_MANIFEST,
  sampleRegionBiomeAtX,
  type CitySpec,
  type FloatingOriginState,
  type RegionBiomeId,
  type RoadClass,
  type WaterBodySpec,
  type WorldManifest,
  type WorldModeId,
} from './worldSchema';

interface Vec2 {
  x: number;
  z: number;
}

interface CorridorRoadSeg {
  roadId: string;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  dx: number;
  dz: number;
  lenSq: number;
  ay: number;
  by: number;
  width: number;
  shoulder: number;
  surface: SurfaceType;
  roadClass: RoadClass;
}

export interface CorridorWorldSample {
  surface: SurfaceType;
  snowDepth: number;
  roadDist: number;
  roadWidth: number;
  isWater: boolean;
  isBridge: boolean;
  biome: RegionBiomeId;
}

export interface CorridorOriginStats {
  originX: number;
  originZ: number;
  shiftCount: number;
  biome: RegionBiomeId;
  biomeLabel: string;
  nearestCityName: string;
  nearestCityDistM: number;
}

const BIOME_LABELS: Record<RegionBiomeId, string> = {
  central_russia: 'Центр. Россия (поля и леса)',
  siberia_taiga: 'Сибирь (тайга и Обь)',
  far_east_coast: 'Дальний Восток (сопки и бухта)',
};

function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  const c = t <= 0 ? 0 : t >= 1 ? 1 : t;
  return c * c * (3 - 2 * c);
}

function valueNoise2D(x: number, z: number): number {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = smooth(x - ix);
  const fz = smooth(z - iz);
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz;
}

function fbm(x: number, z: number, octaves: number): number {
  let value = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    value += amp * (valueNoise2D(x * freq, z * freq) * 2 - 1);
    norm += amp;
    amp *= 0.5;
    freq *= 2.02;
  }
  return value / norm;
}

// Центрипетальный Catmull-Rom (alpha=0.5): не образует петель и перехлёстов при неравномерном шаге узлов
function catmullRomPoints(control: Vec2[], samplesPerSeg: number): Vec2[] {
  const out: Vec2[] = [];
  const tj = (ti: number, pi: Vec2, pj: Vec2) => {
    const dx = pj.x - pi.x;
    const dz = pj.z - pi.z;
    const d = Math.sqrt(Math.hypot(dx, dz));
    return ti + Math.max(0.001, d);
  };
  const lerpPt = (a: Vec2, b: Vec2, t: number): Vec2 => ({
    x: a.x + (b.x - a.x) * t,
    z: a.z + (b.z - a.z) * t,
  });
  for (let i = 0; i < control.length - 1; i++) {
    const p1 = control[i];
    const p2 = control[i + 1];
    const p0 = i > 0 ? control[i - 1] : { x: p1.x * 2 - p2.x, z: p1.z * 2 - p2.z };
    const p3 = i + 2 < control.length ? control[i + 2] : { x: p2.x * 2 - p1.x, z: p2.z * 2 - p1.z };

    const t0 = 0;
    const t1 = tj(t0, p0, p1);
    const t2 = tj(t1, p1, p2);
    const t3 = tj(t2, p2, p3);

    for (let j = 0; j < samplesPerSeg; j++) {
      const t = t1 + (j / samplesPerSeg) * (t2 - t1);
      const a1 = lerpPt(p0, p1, (t - t0) / (t1 - t0));
      const a2 = lerpPt(p1, p2, (t - t1) / (t2 - t1));
      const a3 = lerpPt(p2, p3, (t - t2) / (t3 - t2));
      const b1 = lerpPt(a1, a2, (t - t0) / (t2 - t0));
      const b2 = lerpPt(a2, a3, (t - t1) / (t3 - t1));
      out.push(lerpPt(b1, b2, (t - t1) / (t2 - t1)));
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

// Процедурный мир-коридор (Москва -> Камень-на-Оби -> Владивосток, ~20.4 км).
// Все публичные методы WorldRuntime принимают ЛОКАЛЬНЫЕ координаты относительно origin.
// Внутренние расчёты ведутся в МИРОВЫХ координатах (world = local + origin).
export class CorridorWorld implements WorldRuntime {
  public readonly mode: WorldModeId = 'russia_corridor';
  public readonly isCorridor = true;
  public readonly manifest: WorldManifest;

  public readonly origin: FloatingOriginState = {
    originX: 0,
    originZ: 0,
    shiftCount: 0,
    thresholdM: FLOATING_ORIGIN_THRESHOLD_M,
  };

  public readonly roadPolylinesWorld: Vec2[][] = [];
  public readonly roadPolylines: Vec2[][] = [];
  public readonly roadMeshDefs: Array<{
    id: string;
    roadClass: RoadClass;
    surface: SurfaceType;
    widthM: number;
    shoulderM: number;
    hasGuardrail: boolean;
    hasStreetLamps: boolean;
    hasPowerLine: boolean;
    isRing: boolean;
    nodes: Vec2[];
  }> = [];
  public readonly roadEvents: RoadEventData[] = [];
  public readonly trees = { length: 0 };
  public readonly rocks = { length: 0 };
  public readonly colliders: StaticCollider[] = [];
  public treeDensityLimit = 1;
  public rockDensityLimit = 1;

  public season: SeasonType = 'winter';

  private readonly roadSegments: CorridorRoadSeg[] = [];
  private readonly roadCellSize = 64;
  private readonly roadGrid = new Map<string, number[]>();
  private readonly colliderCellSize = 32;
  private readonly colliderGrid = new Map<string, StaticCollider[]>();
  private nextColliderId = 1;

  // Предвычисленные sin/cos для водоёмов и мостов (убираем тригонометрию из горячего цикла)
  private readonly waterMeta: Array<{
    spec: WaterBodySpec;
    cos: number;
    sin: number;
    segs?: Array<{ ax: number; az: number; dx: number; dz: number; lenSq: number }>;
    halfWidthM?: number;
    minX: number;
    maxX: number;
    minZ: number;
    maxZ: number;
  }> = [];
  private readonly bridgeMeta: Array<{
    id: string;
    x: number;
    z: number;
    cos: number;
    sin: number;
    halfL: number;
    halfW: number;
    deckY: number;
    rampLenM: number;
    surface: SurfaceType;
  }> = [];

  private readonly _minX: number;
  private readonly _maxX: number;
  private readonly _halfZ: number;

  constructor(manifest: WorldManifest = RUSSIA_CORRIDOR_MANIFEST) {
    this.manifest = manifest;
    this._minX = -2600;
    this._maxX = 21400;
    this._halfZ = manifest.corridorHalfWidthM + 600;

    for (const wb of manifest.waterBodies) {
      if (wb.polyline && wb.polyline.length >= 2) {
        const pts = catmullRomPoints(wb.polyline, 18);
        const halfW = wb.halfWidthM ?? 50;
        const pad = halfW * 1.45;
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        const segs: Array<{ ax: number; az: number; dx: number; dz: number; lenSq: number }> = [];
        for (let i = 0; i < pts.length - 1; i++) {
          const a = pts[i];
          const b = pts[i + 1];
          const dx = b.x - a.x;
          const dz = b.z - a.z;
          const lenSq = dx * dx + dz * dz;
          if (lenSq < 0.01) continue;
          segs.push({ ax: a.x, az: a.z, dx, dz, lenSq });
          minX = Math.min(minX, a.x, b.x);
          maxX = Math.max(maxX, a.x, b.x);
          minZ = Math.min(minZ, a.z, b.z);
          maxZ = Math.max(maxZ, a.z, b.z);
        }
        this.waterMeta.push({
          spec: wb,
          cos: 1,
          sin: 0,
          segs,
          halfWidthM: halfW,
          minX: minX - pad,
          maxX: maxX + pad,
          minZ: minZ - pad,
          maxZ: maxZ + pad,
        });
      } else {
        const r = Math.max(wb.radiusX, wb.radiusZ) * 1.4;
        this.waterMeta.push({
          spec: wb,
          cos: Math.cos(-wb.rotY),
          sin: Math.sin(-wb.rotY),
          minX: wb.centerX - r,
          maxX: wb.centerX + r,
          minZ: wb.centerZ - r,
          maxZ: wb.centerZ + r,
        });
      }
    }

    for (const br of manifest.bridges) {
      // В worldSchema rotY = PI/2 означает ось моста вдоль +X (длина по локальной оси Z)
      this.bridgeMeta.push({
        id: br.id,
        x: br.x,
        z: br.z,
        cos: Math.cos(-br.rotY),
        sin: Math.sin(-br.rotY),
        halfL: br.lengthM * 0.5,
        halfW: br.widthM * 0.5,
        deckY: br.deckY,
        rampLenM: br.rampLenM ?? 160,
        surface: br.surface,
      });
    }

    // 1. Формируем сплайны основных трасс, съездов, кольцевой и городских проспектов
    for (const road of manifest.roads) {
      const pts = this.snapPointsToBridges(catmullRomPoints(road.nodes, 14));
      this.roadPolylinesWorld.push(pts);
      this.roadMeshDefs.push({
        id: road.id,
        roadClass: road.roadClass,
        surface: road.surface,
        widthM: road.widthM,
        shoulderM: road.shoulderM,
        hasGuardrail: road.hasGuardrail,
        hasStreetLamps: road.hasStreetLamps,
        hasPowerLine: road.hasPowerLine,
        isRing: false,
        nodes: pts,
      });
      this.registerRoadPolyline(road.id, pts, road.widthM, road.shoulderM, road.surface, road.roadClass);
    }

    const addLinearRoad = (
      id: string,
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      widthM: number,
      shoulderM: number,
      hasStreetLamps: boolean
    ) => {
      const len = Math.hypot(x1 - x0, z1 - z0);
      const steps = Math.max(4, Math.ceil(len / 28));
      const pts: Vec2[] = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        pts.push({ x: x0 + (x1 - x0) * t, z: z0 + (z1 - z0) * t });
      }
      const snapped = this.snapPointsToBridges(pts);
      this.roadPolylinesWorld.push(snapped);
      this.roadMeshDefs.push({
        id,
        roadClass: 'city_avenue',
        surface: 'asphalt',
        widthM,
        shoulderM,
        hasGuardrail: false,
        hasStreetLamps,
        hasPowerLine: false,
        isRing: false,
        nodes: snapped,
      });
      this.registerRoadPolyline(id, snapped, widthM, shoulderM, 'asphalt', 'city_avenue');
    };

    const addEllipseRing = (
      id: string,
      cx: number,
      cz: number,
      rx: number,
      rz: number,
      roadClass: RoadClass,
      widthM: number,
      shoulderM: number,
      steps = 88
    ) => {
      const ringPts: Vec2[] = [];
      for (let i = 0; i <= steps; i++) {
        const a = (i / steps) * Math.PI * 2;
        ringPts.push({
          x: cx + Math.cos(a) * rx,
          z: cz + Math.sin(a) * rz,
        });
      }
      const snapped = this.snapPointsToBridges(ringPts);
      this.roadPolylinesWorld.push(snapped);
      this.roadMeshDefs.push({
        id,
        roadClass,
        surface: 'asphalt',
        widthM,
        shoulderM,
        hasGuardrail: false,
        hasStreetLamps: true,
        hasPowerLine: false,
        isRing: true,
        nodes: snapped,
      });
      this.registerRoadPolyline(id, snapped, widthM, shoulderM, 'asphalt', roadClass);
    };

    for (const city of manifest.cities) {
      // Городские проспекты и кольца регистрируются как реальные дороги (ровный рельеф, асфальт, защита от зданий/деревьев)
      if (city.id === 'moscow') {
        // Три концентрических кольца Москвы (форма приближена к реальной МКАД)
        addEllipseRing('moscow_ring', city.centerX, city.centerZ, 1760, 1900, 'highway_4lane', 18.0, 2.5, 96);
        addEllipseRing('msk_ttk', city.centerX, city.centerZ, 1020, 980, 'highway_4lane', 16.0, 2.0, 80);
        addEllipseRing('msk_sadovoe', city.centerX, city.centerZ, 480, 460, 'city_avenue', 14.0, 1.8, 64);

        // 8 реальных вылетных магистралей от центра/Садового кольца до МКАД
        addLinearRoad('msk_shosse_entuziastov', city.centerX, city.centerZ, city.centerX + 1760, city.centerZ, 16.0, 2.0, true);
        addLinearRoad('msk_kutuzovsky', city.centerX, city.centerZ, city.centerX - 1760, city.centerZ, 16.0, 2.0, true);
        addLinearRoad('msk_varshavskoe', city.centerX, city.centerZ, city.centerX, city.centerZ + 1900, 15.0, 1.8, true);
        // Начало вынесено на СЗ дугу Садового кольца, чтобы луч не резал стены Кремля
        addLinearRoad('msk_tverskaya_leningradka', city.centerX - 310, city.centerZ - 350, city.centerX - 1220, city.centerZ - 1380, 15.0, 1.8, true);
        addLinearRoad('msk_yaroslavskoe', city.centerX, city.centerZ, city.centerX + 760, city.centerZ - 1720, 14.0, 1.8, true);
        addLinearRoad('msk_dmitrovskoe', city.centerX, city.centerZ, city.centerX - 140, city.centerZ - 1900, 13.5, 1.6, true);
        // Ленинский и Волгоградский начинаются за рекой от Садового кольца (без косых двойных пересечений русла)
        addLinearRoad('msk_leninsky', city.centerX - 245, city.centerZ + 448, city.centerX - 1200, city.centerZ + 1380, 14.5, 1.8, true);
        addLinearRoad('msk_volgogradsky', city.centerX + 470, city.centerZ + 140, city.centerX + 1620, city.centerZ + 720, 14.5, 1.8, true);
      } else if (city.hasRingRoad && city.ringRadiusM) {
        addEllipseRing(`${city.id}_ring`, city.centerX, city.centerZ, city.ringRadiusM, city.ringRadiusM, 'highway_4lane', 14.0, 2.2, 64);
      }

      if (city.id === 'kamen_na_obi') {
        // Главный въезд с трассы М-7 к мосту через Обь (x=-420 .. +195)
        addLinearRoad('kamen_ave_ew', city.centerX - 420, city.centerZ, city.centerX + 195, city.centerZ, 11.5, 1.4, true);
        // Три параллельные Оби улицы (город вытянут с севера на юг вдоль левого берега)
        addLinearRoad('kamen_embankment', city.centerX + 165, city.centerZ - 490, city.centerX + 165, city.centerZ + 480, 9.5, 1.2, true);
        addLinearRoad('kamen_main_ns', city.centerX + 35, city.centerZ - 500, city.centerX + 35, city.centerZ + 480, 11.5, 1.4, true);
        addLinearRoad('kamen_west_ns', city.centerX - 220, city.centerZ - 450, city.centerX - 220, city.centerZ + 440, 9.5, 1.2, true);
        // Поперечные связки для закольцованных городских маршрутов (север у элеватора и юг)
        addLinearRoad('kamen_cross_n', city.centerX - 220, city.centerZ - 260, city.centerX + 165, city.centerZ - 260, 9.0, 1.1, true);
        addLinearRoad('kamen_cross_s', city.centerX - 220, city.centerZ + 250, city.centerX + 165, city.centerZ + 250, 9.0, 1.1, true);
      } else if (city.id === 'vladivostok') {
        const cx = city.centerX;
        const cz = city.centerZ;
        // Главный спуск к вантовому мосту и вертикальная террасная улица
        addLinearRoad('vl_ave_ew', cx - 540, cz, cx + 95, cz, 12.5, 1.5, true);
        addLinearRoad('vl_ave_ns', cx - 80, cz - 380, cx - 80, cz + 410, 11.5, 1.4, true);
        // Подъезд в контейнерный порт (севернее вантового моста)
        addLinearRoad('vl_port_road', cx + 42, cz, cx + 42, cz - 280, 10.5, 1.3, true);
        // Вспомогательная дуга по северной сопке (серпантин к видовой «Орлиное Гнездо»)
        const serpN = catmullRomPoints([
          { x: cx - 440, z: cz },
          { x: cx - 390, z: cz - 190 },
          { x: cx - 250, z: cz - 340 },
          { x: cx - 80, z: cz - 320 },
          { x: cx + 42, z: cz - 280 },
        ], 10);
        this.roadPolylinesWorld.push(serpN);
        this.roadMeshDefs.push({
          id: 'vl_serpentine_n',
          roadClass: 'city_avenue',
          surface: 'asphalt',
          widthM: 10.0,
          shoulderM: 1.2,
          hasGuardrail: true,
          hasStreetLamps: true,
          hasPowerLine: false,
          isRing: false,
          nodes: serpN,
        });
        this.registerRoadPolyline('vl_serpentine_n', serpN, 10.0, 1.2, 'asphalt', 'city_avenue');
        // Южная террасная дорога вокруг сопки к маяку
        const serpS = catmullRomPoints([
          { x: cx - 440, z: cz },
          { x: cx - 380, z: cz + 210 },
          { x: cx - 220, z: cz + 360 },
          { x: cx - 80, z: cz + 370 },
          { x: cx + 45, z: cz + 310 },
        ], 10);
        this.roadPolylinesWorld.push(serpS);
        this.roadMeshDefs.push({
          id: 'vl_serpentine_s',
          roadClass: 'city_avenue',
          surface: 'asphalt',
          widthM: 10.0,
          shoulderM: 1.2,
          hasGuardrail: true,
          hasStreetLamps: true,
          hasPowerLine: false,
          isRing: false,
          nodes: serpS,
        });
        this.registerRoadPolyline('vl_serpentine_s', serpS, 10.0, 1.2, 'asphalt', 'city_avenue');
      }
    }

    // Локальные копии полилиний для совместимости со старой миникартой до шага 12
    for (const poly of this.roadPolylinesWorld) {
      this.roadPolylines.push(poly.map((p) => ({ x: p.x, z: p.z })));
    }
  }

  // Жёстко центрируем сплайн дороги по оси любого моста и его подходов (исключает уход трассы мимо моста!)
  private snapPointsToBridges(pts: Vec2[]): Vec2[] {
    if (this.bridgeMeta.length === 0) return pts;
    return pts.map((p) => {
      let wx = p.x;
      let wz = p.z;
      for (let i = 0; i < this.bridgeMeta.length; i++) {
        const br = this.bridgeMeta[i];
        const dx = wx - br.x;
        const dz = wz - br.z;
        const lx = dx * br.cos - dz * br.sin;
        const lz = dx * br.sin + dz * br.cos;
        const absLx = Math.abs(lx);
        const absLz = Math.abs(lz);
        const snapRangeZ = br.halfL + 95;
        if (absLz < snapRangeZ && absLx < 52) {
          const blend = absLz <= br.halfL + 20 ? 1 : 1 - smooth((absLz - (br.halfL + 20)) / 75);
          const targetLx = lx * (1 - blend);
          const invCos = br.cos;
          const invSin = -br.sin;
          wx = br.x + targetLx * invCos - lz * invSin;
          wz = br.z + targetLx * invSin + lz * invCos;
        }
      }
      return { x: wx, z: wz };
    });
  }

  private registerRoadPolyline(
    roadId: string,
    poly: Vec2[],
    width: number,
    shoulder: number,
    surface: SurfaceType,
    roadClass: RoadClass
  ): void {
    const margin = width * 0.5 + shoulder + 34;
    for (let i = 0; i < poly.length - 1; i++) {
      const a = poly[i];
      const b = poly[i + 1];
      const dx = b.x - a.x;
      const dz = b.z - a.z;
      const lenSq = dx * dx + dz * dz;
      if (lenSq < 0.001) continue;
      const ay = this.sampleRoadCenterElevation(a.x, a.z);
      const by = this.sampleRoadCenterElevation(b.x, b.z);
      const segIdx = this.roadSegments.length;
      this.roadSegments.push({
        roadId,
        ax: a.x,
        az: a.z,
        bx: b.x,
        bz: b.z,
        dx,
        dz,
        lenSq,
        ay,
        by,
        width,
        shoulder,
        surface,
        roadClass,
      });

      const minCx = Math.floor((Math.min(a.x, b.x) - margin) / this.roadCellSize);
      const maxCx = Math.floor((Math.max(a.x, b.x) + margin) / this.roadCellSize);
      const minCz = Math.floor((Math.min(a.z, b.z) - margin) / this.roadCellSize);
      const maxCz = Math.floor((Math.max(a.z, b.z) + margin) / this.roadCellSize);
      for (let cx = minCx; cx <= maxCx; cx++) {
        for (let cz = minCz; cz <= maxCz; cz++) {
          const key = `${cx}:${cz}`;
          let bucket = this.roadGrid.get(key);
          if (!bucket) {
            bucket = [];
            this.roadGrid.set(key, bucket);
          }
          bucket.push(segIdx);
        }
      }
    }
  }

  public setSeason(season: SeasonType): void {
    this.season = season;
  }

  public setActiveForestDensity(density: number): void {
    this.treeDensityLimit = Math.min(1, density);
    this.rockDensityLimit = Math.max(0.45, density);
  }

  public getBiomeLabel(biome: RegionBiomeId): string {
    return BIOME_LABELS[biome];
  }

  public applyOriginShift(shiftX: number, shiftZ: number): void {
    this.origin.originX += shiftX;
    this.origin.originZ += shiftZ;
    this.origin.shiftCount += 1;
    this.syncLocalRoadPolylines();
  }

  public resetOriginForWorldPos(worldX: number, worldZ: number): { localX: number; localZ: number } {
    const ox = Math.floor(worldX / CHUNK_SIZE_M) * CHUNK_SIZE_M;
    const oz = Math.floor(worldZ / CHUNK_SIZE_M) * CHUNK_SIZE_M;
    this.origin.originX = ox;
    this.origin.originZ = oz;
    this.syncLocalRoadPolylines();
    return { localX: worldX - ox, localZ: worldZ - oz };
  }

  private syncLocalRoadPolylines(): void {
    const ox = this.origin.originX;
    const oz = this.origin.originZ;
    for (let p = 0; p < this.roadPolylinesWorld.length; p++) {
      const src = this.roadPolylinesWorld[p];
      const dst = this.roadPolylines[p];
      for (let i = 0; i < src.length; i++) {
        dst[i].x = src[i].x - ox;
        dst[i].z = src[i].z - oz;
      }
    }
  }

  public getDefaultSpawn(): { x: number; z: number; headingRad: number } {
    // Выезд из Москвы по 4-полосной трассе М-Запад — Сибирь строго на восток (+X)
    return {
      x: 920 - this.origin.originX,
      z: 0 - this.origin.originZ,
      headingRad: Math.PI * 0.5,
    };
  }

  public clampBounds(pos: { x: number; z: number }, vel: { x: number; z: number }): void {
    const wx = pos.x + this.origin.originX;
    const wz = pos.z + this.origin.originZ;
    if (wx < this._minX) {
      pos.x = this._minX - this.origin.originX;
      if (vel.x < 0) vel.x *= -0.25;
    } else if (wx > this._maxX) {
      pos.x = this._maxX - this.origin.originX;
      if (vel.x > 0) vel.x *= -0.25;
    }
    if (Math.abs(wz) > this._halfZ) {
      pos.z = Math.sign(wz) * this._halfZ - this.origin.originZ;
      vel.z *= -0.25;
    }
  }

  // Вычисление макро-рельефа без мелкого шума, чтобы полотно трассы шло плавно без кочек
  private sampleMacroElevation(wx: number, wz: number): number {
    const blend1 = smooth((wx - 4500) / 1400);
    const blend2 = smooth((wx - 14000) / 1600);

    const central = fbm(wx * 0.00075, wz * 0.00075, 2) * 8.5 + 3.5;
    const siberia = fbm(wx * 0.0009 + 11.4, wz * 0.0009 - 4.2, 3) * 18.0 + 7.5;
    const farEast = fbm(wx * 0.0012 - 7.1, wz * 0.0012 + 3.8, 3) * 34.0 + 16.0;

    let h = central * (1 - blend1) + siberia * blend1;
    h = h * (1 - blend2) + farEast * blend2;

    // Выравниваем площадки городов в макро-рельефе
    for (let i = 0; i < this.manifest.cities.length; i++) {
      const city = this.manifest.cities[i];
      const d = Math.hypot(wx - city.centerX, wz - city.centerZ);
      const outer = city.radiusM + 420;
      if (d < outer) {
        const t = d < city.radiusM * 0.72 ? 1 : 1 - smooth((d - city.radiusM * 0.72) / (outer - city.radiusM * 0.72));
        h = h * (1 - t * 0.92) + city.baseElevationY * (t * 0.92);
      }
    }
    return h;
  }

  private sampleRoadCenterElevation(wx: number, wz: number): number {
    let h = this.sampleMacroElevation(wx, wz);

    // Подтягиваем профиль дороги к отметке настила мостов на подходах
    for (let i = 0; i < this.bridgeMeta.length; i++) {
      const br = this.bridgeMeta[i];
      const dx = wx - br.x;
      const dz = wz - br.z;
      const lx = dx * br.cos - dz * br.sin;
      const lz = dx * br.sin + dz * br.cos;
      const absLx = Math.abs(lx);
      const absLz = Math.abs(lz);
      const ramp = br.rampLenM;
      if (absLx < br.halfW + Math.min(90, ramp * 0.55) && absLz < br.halfL + ramp) {
        const tLen = 1 - smooth(Math.max(0, absLz - br.halfL) / ramp);
        const sidePad = Math.min(76, ramp * 0.45);
        const tSide = 1 - smooth(Math.max(0, absLx - (br.halfW + 14)) / Math.max(12, sidePad));
        const m = tLen * tSide;
        h = h * (1 - m) + br.deckY * m;
      }
    }
    return h;
  }

  private queryNearestRoad(wx: number, wz: number): {
    dist: number;
    roadY: number;
    width: number;
    shoulder: number;
    surface: SurfaceType;
    roadClass: RoadClass;
  } | null {
    const cx = Math.floor(wx / this.roadCellSize);
    const cz = Math.floor(wz / this.roadCellSize);
    const bucket = this.roadGrid.get(`${cx}:${cz}`);
    if (!bucket) return null;

    let bestDist = Infinity;
    let bestSeg: CorridorRoadSeg | null = null;
    let bestT = 0;

    for (let i = 0; i < bucket.length; i++) {
      const s = this.roadSegments[bucket[i]];
      let t = ((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = s.ax + s.dx * t;
      const pz = s.az + s.dz * t;
      const d = Math.hypot(wx - px, wz - pz);
      if (d < bestDist) {
        bestDist = d;
        bestSeg = s;
        bestT = t;
      }
    }

    if (!bestSeg) return null;
    return {
      dist: bestDist,
      roadY: bestSeg.ay + (bestSeg.by - bestSeg.ay) * bestT,
      width: bestSeg.width,
      shoulder: bestSeg.shoulder,
      surface: bestSeg.surface,
      roadClass: bestSeg.roadClass,
    };
  }

  private waterFactorWorld(wx: number, wz: number): { factor: number; levelY: number } {
    let best = 0;
    let levelY = 0;
    for (let i = 0; i < this.waterMeta.length; i++) {
      const wm = this.waterMeta[i];
      if (wx < wm.minX || wx > wm.maxX || wz < wm.minZ || wz > wm.maxZ) continue;
      const sp = wm.spec;
      let f = 0;
      if (wm.segs && wm.halfWidthM) {
        let minDistSq = Infinity;
        for (let s = 0; s < wm.segs.length; s++) {
          const seg = wm.segs[s];
          let t = ((wx - seg.ax) * seg.dx + (wz - seg.az) * seg.dz) / seg.lenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const px = seg.ax + seg.dx * t;
          const pz = seg.az + seg.dz * t;
          const dSq = (wx - px) * (wx - px) + (wz - pz) * (wz - pz);
          if (dSq < minDistSq) minDistSq = dSq;
        }
        const d = Math.sqrt(minDistSq) / wm.halfWidthM;
        if (d < 1.32) {
          f = d <= 0.86 ? 1 : 1 - smooth((d - 0.86) / 0.46);
        }
      } else {
        const dx = wx - sp.centerX;
        const dz = wz - sp.centerZ;
        const lx = (dx * wm.cos - dz * wm.sin) / sp.radiusX;
        const lz = (dx * wm.sin + dz * wm.cos) / sp.radiusZ;
        const d = Math.sqrt(lx * lx + lz * lz);
        if (d < 1.32) {
          f = d <= 0.86 ? 1 : 1 - smooth((d - 0.86) / 0.46);
        }
      }
      if (f > best) {
        best = f;
        levelY = sp.levelY;
      }
    }
    return { factor: best, levelY };
  }

  private findBridgeAtWorld(wx: number, wz: number): {
    deckY: number;
    blend: number;
    surface: SurfaceType;
    onDeck: boolean;
  } | null {
    for (let i = 0; i < this.bridgeMeta.length; i++) {
      const br = this.bridgeMeta[i];
      const dx = wx - br.x;
      const dz = wz - br.z;
      const lx = dx * br.cos - dz * br.sin;
      const lz = dx * br.sin + dz * br.cos;
      const absLx = Math.abs(lx);
      const absLz = Math.abs(lz);
      const ramp = br.rampLenM;
      if (absLx < br.halfW + 14 && absLz < br.halfL + ramp) {
        const zBlend = absLz <= br.halfL + 3 ? 1 : 1 - smooth((absLz - (br.halfL + 3)) / Math.max(8, ramp - 3));
        const xBlend = 1 - smooth(Math.max(0, absLx - (br.halfW + 1.2)) / 12.8);
        const onDeck = absLx <= br.halfW + 0.5 && absLz <= br.halfL + 2.0;
        return {
          deckY: br.deckY,
          blend: zBlend * xBlend,
          surface: br.surface,
          onDeck,
        };
      }
    }
    return null;
  }

  public sampleWorldHeight(wx: number, wz: number): number {
    let h = this.sampleMacroElevation(wx, wz);

    // Детализация рельефа по биомам (поля сглажены, сопки Владивостока более выражены)
    const blend1 = smooth((wx - 4500) / 1400);
    const blend2 = smooth((wx - 14000) / 1600);
    const detailAmp = 1.6 * (1 - blend1) + 4.4 * blend1 * (1 - blend2) + 8.5 * blend2;
    h += fbm(wx * 0.0048 + 3.7, wz * 0.0048 - 2.1, 2) * detailAmp;
    h += fbm(wx * 0.022 - 1.3, wz * 0.022 + 6.4, 2) * 0.35;

    // Выравнивание городов (плоский центр, лёгкие сопки во Владивостоке)
    for (let i = 0; i < this.manifest.cities.length; i++) {
      const city = this.manifest.cities[i];
      const d = Math.hypot(wx - city.centerX, wz - city.centerZ);
      if (d < city.radiusM + 180) {
        const mask =
          d < city.radiusM * 0.78
            ? 1
            : 1 - smooth((d - city.radiusM * 0.78) / (city.radiusM * 0.22 + 180));
        const cityRelief =
          city.hilliness > 0.5 ? fbm(wx * 0.004, wz * 0.004, 2) * 6.5 * city.hilliness : 0;
        const target = city.baseElevationY + cityRelief;
        h = h * (1 - mask * 0.88) + target * (mask * 0.88);
      }
    }

    // Выравнивание площадок придорожных POI (отели, АЗС, гаражи)
    for (let i = 0; i < this.manifest.pois.length; i++) {
      const poi = this.manifest.pois[i];
      if (!poi.hasEnterablePad) continue;
      const d = Math.hypot(wx - poi.x, wz - poi.z);
      if (d < poi.radiusM + 26) {
        const t = d < poi.radiusM ? 1 : 1 - smooth((d - poi.radiusM) / 26);
        const padY = this.sampleRoadCenterElevation(poi.x, poi.z);
        h = h * (1 - t * 0.92) + padY * (t * 0.92);
      }
    }

    // Русла реки Обь и бухты Золотой Рог
    const water = this.waterFactorWorld(wx, wz);
    if (water.factor > 0) {
      // Зимой по льду можно ехать по ровной поверхности levelY; в тёплые сезоны — мелкий брод
      const targetWaterY = this.season === 'winter' ? water.levelY : water.levelY - 1.25;
      h = h * (1 - water.factor) + targetWaterY * water.factor;
    }

    // Плавная врезка земляного полотна трассы (в створе мостов и их подходов вода НЕ размывает насыпь!)
    const inBridgeCorridor = this.isNearBridgeWorld(wx, wz, 165, 22);
    const road = this.queryNearestRoad(wx, wz);
    if (road) {
      const half = road.width * 0.5 + road.shoulder;
      const fadeOuter = half + 22;
      if (road.dist < fadeOuter) {
        const t = road.dist <= half ? 1 : 1 - smooth((road.dist - half) / 22);
        const mask = inBridgeCorridor || water.factor <= 0.5 ? t : t * (1 - water.factor);
        h = h * (1 - mask) + road.roadY * mask;
      }
    }

    // Жёсткая фиксация плоскости настила самого моста (подходы плавно ведёт sampleRoadCenterElevation без ступенек)
    const bridge = this.findBridgeAtWorld(wx, wz);
    if (bridge) {
      const deckBlend = bridge.onDeck ? 1 : bridge.blend;
      h = h * (1 - deckBlend) + bridge.deckY * deckBlend;
    }

    return h;
  }

  public sampleWorldSurface(wx: number, wz: number): CorridorWorldSample {
    const biome = sampleRegionBiomeAtX(wx);

    const bridge = this.findBridgeAtWorld(wx, wz);
    if (bridge && bridge.onDeck) {
      return {
        surface: bridge.surface,
        snowDepth: this.season === 'winter' ? 0.03 : 0,
        roadDist: 0,
        roadWidth: 14,
        isWater: false,
        isBridge: true,
        biome,
      };
    }

    const road = this.queryNearestRoad(wx, wz);
    if (road && road.dist <= road.width * 0.5 + 0.6) {
      const winterSnowOnAsphalt =
        road.surface === 'asphalt' && this.season === 'winter' ? 0.02 : 0;
      return {
        surface: road.surface,
        snowDepth:
          road.surface === 'packed_snow'
            ? 0.2
            : road.surface === 'gravel'
            ? 0.06
            : winterSnowOnAsphalt,
        roadDist: road.dist,
        roadWidth: road.width,
        isWater: false,
        isBridge: false,
        biome,
      };
    }

    if (road && road.dist <= road.width * 0.5 + road.shoulder) {
      return {
        surface: 'gravel',
        snowDepth: this.season === 'winter' ? 0.14 : 0.02,
        roadDist: road.dist,
        roadWidth: road.width,
        isWater: false,
        isBridge: false,
        biome,
      };
    }

    // Площадки POI
    for (let i = 0; i < this.manifest.pois.length; i++) {
      const poi = this.manifest.pois[i];
      if (!poi.hasEnterablePad) continue;
      if (Math.hypot(wx - poi.x, wz - poi.z) < poi.radiusM) {
        return {
          surface: poi.kind === 'garage' || poi.kind === 'gas_station' ? 'asphalt' : 'gravel',
          snowDepth: this.season === 'winter' ? 0.05 : 0,
          roadDist: 0,
          roadWidth: poi.radiusM * 2,
          isWater: false,
          isBridge: false,
          biome,
        };
      }
    }

    // Реки/бухты
    const water = this.waterFactorWorld(wx, wz);
    if (water.factor > 0.66) {
      return {
        surface: this.season === 'winter' ? 'ice' : 'gravel',
        snowDepth: this.season === 'winter' ? 0.05 : 0,
        roadDist: 999,
        roadWidth: 0,
        isWater: true,
        isBridge: false,
        biome,
      };
    }

    // Бездорожье зависит от биома и выбранного сезона
    if (this.season === 'autumn') {
      return {
        surface: 'gravel',
        snowDepth: 0,
        roadDist: road ? road.dist : 999,
        roadWidth: road ? road.width : 0,
        isWater: false,
        isBridge: false,
        biome,
      };
    }

    if (this.season === 'thaw') {
      const snowPatch = biome === 'siberia_taiga' && valueNoise2D(wx * 0.015, wz * 0.015) > 0.45;
      return {
        surface: snowPatch ? 'packed_snow' : 'gravel',
        snowDepth: snowPatch ? 0.25 : 0.06,
        roadDist: road ? road.dist : 999,
        roadWidth: road ? road.width : 0,
        isWater: false,
        isBridge: false,
        biome,
      };
    }

    const drift =
      biome === 'siberia_taiga'
        ? 0.6 + 0.4 * valueNoise2D(wx * 0.03, wz * 0.03)
        : 0.4 + 0.4 * valueNoise2D(wx * 0.03 + 7, wz * 0.03 - 4);
    return {
      surface: 'deep_snow',
      snowDepth: Math.min(1, drift),
      roadDist: road ? road.dist : 999,
      roadWidth: road ? road.width : 0,
      isWater: false,
      isBridge: false,
      biome,
    };
  }

  /**
   * Подъём визуального полотна дороги/моста над базовым рельефом (синхронно с corridorProps.ts).
   * Вне кромки полотна плавно сходит к 0 на 0.8 м, чтобы не было ступеньки при съезде на обочину.
   */
  public getRoadSurfaceLiftWorld(wx: number, wz: number): number {
    const br = this.findBridgeAtWorld(wx, wz);
    if (br && br.onDeck) return 0.13;

    const road = this.queryNearestRoad(wx, wz);
    if (!road) return 0;

    // Визуальная лента в corridorProps.ts шире widthM на 0.45 м (асфальт) или 0.25 м (прочие) с каждого края
    const visualHalfW = road.width * 0.5 + (road.surface === 'asphalt' ? 0.45 : 0.25);
    if (road.dist > visualHalfW + 0.8) return 0;

    const baseLift =
      road.roadClass === 'city_avenue'
        ? 0.105
        : road.surface === 'asphalt'
        ? 0.135
        : 0.11;

    if (road.dist <= visualHalfW) return baseLift;
    return baseLift * (1 - smooth((road.dist - visualHalfW) / 0.8));
  }

  public sampleHeight(localX: number, localZ: number): number {
    const wx = localX + this.origin.originX;
    const wz = localZ + this.origin.originZ;
    return this.sampleWorldHeight(wx, wz) + this.getRoadSurfaceLiftWorld(wx, wz);
  }

  public sampleNormal(
    localX: number,
    localZ: number,
    out: { x: number; y: number; z: number }
  ): void {
    const wx = localX + this.origin.originX;
    const wz = localZ + this.origin.originZ;
    const eps = 0.6;
    const hl = this.sampleWorldHeight(wx - eps, wz);
    const hr = this.sampleWorldHeight(wx + eps, wz);
    const hd = this.sampleWorldHeight(wx, wz - eps);
    const hu = this.sampleWorldHeight(wx, wz + eps);
    const nx = hl - hr;
    const ny = 2 * eps;
    const nz = hd - hu;
    const inv = 1 / Math.hypot(nx, ny, nz);
    out.x = nx * inv;
    out.y = ny * inv;
    out.z = nz * inv;
  }

  public sampleSurface(
    localX: number,
    localZ: number
  ): { surface: SurfaceType; snowDepth: number; roadDist: number } {
    const s = this.sampleWorldSurface(localX + this.origin.originX, localZ + this.origin.originZ);
    return {
      surface: s.surface,
      snowDepth: s.snowDepth,
      roadDist: s.roadDist,
    };
  }

  public addWorldCollider(
    worldX: number,
    worldZ: number,
    radius: number,
    height: number,
    kind: StaticCollider['kind'],
    canWinch = false
  ): void {
    const col: StaticCollider = {
      id: this.nextColliderId++,
      x: worldX,
      z: worldZ,
      radius,
      height,
      kind,
      canWinch,
    };
    this.colliders.push(col);
    const minCx = Math.floor((worldX - radius) / this.colliderCellSize);
    const maxCx = Math.floor((worldX + radius) / this.colliderCellSize);
    const minCz = Math.floor((worldZ - radius) / this.colliderCellSize);
    const maxCz = Math.floor((worldZ + radius) / this.colliderCellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = `${cx}:${cz}`;
        let bucket = this.colliderGrid.get(key);
        if (!bucket) {
          bucket = [];
          this.colliderGrid.set(key, bucket);
        }
        bucket.push(col);
      }
    }
  }

  public queryColliders(
    localX: number,
    localZ: number,
    queryRadius: number,
    out: StaticCollider[]
  ): StaticCollider[] {
    out.length = 0;
    if (this.colliders.length === 0) return out;
    const ox = this.origin.originX;
    const oz = this.origin.originZ;
    const wx = localX + ox;
    const wz = localZ + oz;
    const minCx = Math.floor((wx - queryRadius) / this.colliderCellSize);
    const maxCx = Math.floor((wx + queryRadius) / this.colliderCellSize);
    const minCz = Math.floor((wz - queryRadius) / this.colliderCellSize);
    const maxCz = Math.floor((wz + queryRadius) / this.colliderCellSize);
    const seen = new Set<number>();
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.colliderGrid.get(`${cx}:${cz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (seen.has(c.id)) continue;
          seen.add(c.id);
          // Возвращаем копию в локальных координатах относительно origin
          out.push({
            id: c.id,
            x: c.x - ox,
            z: c.z - oz,
            radius: c.radius,
            height: c.height,
            kind: c.kind,
            canWinch: c.canWinch,
          });
        }
      }
    }
    return out;
  }

  public getRoadDistWorld(wx: number, wz: number): { dist: number; width: number; shoulder: number } | null {
    const r = this.queryNearestRoad(wx, wz);
    if (!r) return null;
    return { dist: r.dist, width: r.width, shoulder: r.shoulder };
  }

  // Возвращает ближайшую точку на ЛЮБОЙ другой дороге (исключая текущую) — защита перекрёстков и съездов
  public getOtherRoadDistWorld(wx: number, wz: number, excludeRoadId: string): number {
    const cx = Math.floor(wx / this.roadCellSize);
    const cz = Math.floor(wz / this.roadCellSize);
    let best = Infinity;
    for (let oz = -1; oz <= 1; oz++) {
      for (let ox = -1; ox <= 1; ox++) {
        const bucket = this.roadGrid.get(`${cx + ox}:${cz + oz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = this.roadSegments[bucket[i]];
          if (s.roadId === excludeRoadId) continue;
          let t = ((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.lenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const d = Math.hypot(wx - (s.ax + s.dx * t), wz - (s.az + s.dz * t)) - (s.width * 0.5 + s.shoulder);
          if (d < best) best = d;
        }
      }
    }
    return best;
  }

  public getNearestRoadPointWorld(wx: number, wz: number): { x: number; z: number; dist: number; width: number; shoulder: number } | null {
    const cx = Math.floor(wx / this.roadCellSize);
    const cz = Math.floor(wz / this.roadCellSize);
    let bestDist = Infinity;
    let bestX = wx;
    let bestZ = wz;
    let bestW = 0;
    let bestS = 0;
    for (let oz = -2; oz <= 2; oz++) {
      for (let ox = -2; ox <= 2; ox++) {
        const bucket = this.roadGrid.get(`${cx + ox}:${cz + oz}`);
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const s = this.roadSegments[bucket[i]];
          let t = ((wx - s.ax) * s.dx + (wz - s.az) * s.dz) / s.lenSq;
          if (t < 0) t = 0;
          else if (t > 1) t = 1;
          const px = s.ax + s.dx * t;
          const pz = s.az + s.dz * t;
          const d = Math.hypot(wx - px, wz - pz);
          if (d < bestDist) {
            bestDist = d;
            bestX = px;
            bestZ = pz;
            bestW = s.width;
            bestS = s.shoulder;
          }
        }
      }
    }
    if (!Number.isFinite(bestDist)) return null;
    return { x: bestX, z: bestZ, dist: bestDist, width: bestW, shoulder: bestS };
  }

  public isInsideWaterWorld(wx: number, wz: number, margin = 0.25): boolean {
    return this.waterFactorWorld(wx, wz).factor > margin;
  }

  public isOnBridgeWorld(wx: number, wz: number): boolean {
    const br = this.findBridgeAtWorld(wx, wz);
    return br !== null && br.onDeck;
  }

  public isNearBridgeWorld(wx: number, wz: number, padLenM = 36, padWidthM = 16): boolean {
    for (let i = 0; i < this.bridgeMeta.length; i++) {
      const br = this.bridgeMeta[i];
      const dx = wx - br.x;
      const dz = wz - br.z;
      const lx = dx * br.cos - dz * br.sin;
      const lz = dx * br.sin + dz * br.cos;
      if (Math.abs(lx) < br.halfW + padWidthM && Math.abs(lz) < br.halfL + padLenM) {
        return true;
      }
    }
    return false;
  }

  public isInsideCityWorld(wx: number, wz: number, radiusScale = 0.92): boolean {
    for (let i = 0; i < this.manifest.cities.length; i++) {
      const c = this.manifest.cities[i];
      if (Math.hypot(wx - c.centerX, wz - c.centerZ) < c.radiusM * radiusScale) {
        return true;
      }
    }
    return false;
  }

  public getRoadEventAt(_localX: number, _localZ: number): RoadEventData | null {
    return null;
  }

  public getNearestCity(worldX: number, worldZ: number): { city: CitySpec; distM: number } {
    let best = this.manifest.cities[0];
    let bestD = Infinity;
    for (let i = 0; i < this.manifest.cities.length; i++) {
      const c = this.manifest.cities[i];
      const d = Math.hypot(worldX - c.centerX, worldZ - c.centerZ);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    }
    return { city: best, distM: bestD };
  }

  public getOriginStats(localX: number, localZ: number): CorridorOriginStats {
    const wx = localX + this.origin.originX;
    const wz = localZ + this.origin.originZ;
    const biome = sampleRegionBiomeAtX(wx);
    const nearest = this.getNearestCity(wx, wz);
    return {
      originX: this.origin.originX,
      originZ: this.origin.originZ,
      shiftCount: this.origin.shiftCount,
      biome,
      biomeLabel: BIOME_LABELS[biome],
      nearestCityName: nearest.city.name,
      nearestCityDistM: Math.round(nearest.distM),
    };
  }
}
