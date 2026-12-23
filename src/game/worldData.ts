import { WORLD_LOCATIONS } from './constants';
import type { RoadEventData, RoadEventKind, SurfaceType } from './types';
import type { WorldRuntime } from './worldRuntime';
import type { WorldModeId } from './worldSchema';

export const WORLD_SIZE = 2400;
export const WORLD_HALF = WORLD_SIZE * 0.5;
export const HEIGHT_GRID_SEGS = 256;

// Main frozen lake near Fisherman's Hut (285, -175)
export const LAKE_CENTER_X = 150;
export const LAKE_CENTER_Z = -150;
export const LAKE_RX = 128;
export const LAKE_RZ = 96;
export const LAKE_LEVEL = -1.7;

// Secondary vast frozen river ford expanse near River Ford (-640, 420)
export const POND_CENTER_X = -510;
export const POND_CENTER_Z = 385;
export const POND_RX = 118;
export const POND_RZ = 86;
export const POND_LEVEL = -1.55;

// Grounded wooden bridge with graded road approaches & creek bed beneath
export const BRIDGE_INFO = {
  x: -92,
  z: -68,
  rotY: Math.atan2(100, 74),
  length: 22,
  width: 6.6,
  deckY: 0.25,
};

const BRIDGE_COS = Math.cos(-BRIDGE_INFO.rotY);
const BRIDGE_SIN = Math.sin(-BRIDGE_INFO.rotY);

export function worldToBridgeLocal(x: number, z: number): { lx: number; lz: number } {
  const bx = x - BRIDGE_INFO.x;
  const bz = z - BRIDGE_INFO.z;
  return {
    lx: bx * BRIDGE_COS - bz * BRIDGE_SIN,
    lz: bx * BRIDGE_SIN + bz * BRIDGE_COS,
  };
}

// Тестовый прямой участок асфальтированной дороги прямо от выезда с лесопилки (+Z)
export const TEST_ASPHALT_STRIP = {
  x: 0,
  startZ: 22,
  endZ: 322,
  width: 9.0,
  deckY: 0.0,
};

export function isOnTestAsphalt(x: number, z: number, margin = 0): boolean {
  return (
    Math.abs(x - TEST_ASPHALT_STRIP.x) < TEST_ASPHALT_STRIP.width * 0.5 + margin &&
    z >= TEST_ASPHALT_STRIP.startZ - margin &&
    z <= TEST_ASPHALT_STRIP.endZ + margin
  );
}

export interface StaticCollider {
  id: number;
  x: number;
  z: number;
  radius: number;
  height: number;
  kind: 'tree' | 'rock' | 'building' | 'pole';
  canWinch: boolean;
  minDensity?: number;
}

export interface TreeInstanceData {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  archetype: 0 | 1 | 2; // 0 = Siberian Spruce, 1 = Scots Pine, 2 = Silver Birch
  tint: number;
  tierPriority: number; // 0..1
}

export interface BushInstanceData {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotY: number;
  tint: number;
  tierPriority: number;
}

export interface RockInstanceData {
  x: number;
  y: number;
  z: number;
  sx: number;
  sy: number;
  sz: number;
  rotY: number;
  rotX: number;
  tint: number;
  tierPriority: number;
}

export interface RoadPostData {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

export interface LogInstanceData {
  x: number;
  y: number;
  z: number;
  rotY: number;
  length: number;
}

export interface AnimalTrackData {
  x: number;
  y: number;
  z: number;
  rotY: number;
}

interface Vec2 {
  x: number;
  z: number;
}

interface RoadSegment {
  ax: number;
  az: number;
  bx: number;
  bz: number;
  dx: number;
  dz: number;
  lenSq: number;
  width: number;
}

function hash2(ix: number, iz: number): number {
  let n = Math.imul(ix, 374761393) + Math.imul(iz, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function smooth(t: number): number {
  const c = Math.max(0, Math.min(1, t));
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

function createRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function catmullRomPoints(control: Vec2[], samplesPerSeg: number): Vec2[] {
  const out: Vec2[] = [];
  for (let i = 0; i < control.length - 1; i++) {
    const p0 = control[Math.max(0, i - 1)];
    const p1 = control[i];
    const p2 = control[i + 1];
    const p3 = control[Math.min(control.length - 1, i + 2)];
    for (let j = 0; j < samplesPerSeg; j++) {
      const t = j / samplesPerSeg;
      const t2 = t * t;
      const t3 = t2 * t;
      const x =
        0.5 *
        (2 * p1.x +
          (-p0.x + p2.x) * t +
          (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
          (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3);
      const z =
        0.5 *
        (2 * p1.z +
          (-p0.z + p2.z) * t +
          (2 * p0.z - 5 * p1.z + 4 * p2.z - p3.z) * t2 +
          (-p0.z + 3 * p1.z - 3 * p2.z + p3.z) * t3);
      out.push({ x, z });
    }
  }
  out.push(control[control.length - 1]);
  return out;
}

export class TaigaWorldData implements WorldRuntime {
  public readonly mode: WorldModeId = 'polygon_taiga';
  public readonly isCorridor = false;
  public readonly roadPolylines: Vec2[][];
  private readonly roadSegments: RoadSegment[] = [];
  private readonly roadCellSize = 48;
  private readonly roadGrid = new Map<number, number[]>();

  public readonly trees: TreeInstanceData[] = [];
  public readonly bushes: BushInstanceData[] = [];
  public readonly rocks: RockInstanceData[] = [];
  public readonly roadPosts: RoadPostData[] = [];
  public readonly logs: LogInstanceData[] = [];
  public readonly animalTracks: AnimalTrackData[] = [];
  public readonly roadEvents: RoadEventData[] = [];
  public readonly colliders: StaticCollider[] = [];
  public treeDensityLimit = 1;
  public rockDensityLimit = 1;

  private readonly cellSize = 24;
  private readonly grid = new Map<number, StaticCollider[]>();
  private nextColliderId = 1;

  // Shared baked heightmap so visual terrain mesh & physics collision match to < 1mm!
  public readonly heightGrid: Float32Array;
  private readonly gridVerts = HEIGHT_GRID_SEGS + 1;
  private readonly gridStep = WORLD_SIZE / HEIGHT_GRID_SEGS;

  constructor() {
    // 12 winding forestry roads spanning the vast 2400×2400m taiga!
    const rCordon = catmullRomPoints(
      [
        { x: 0, z: 0 },
        { x: -42, z: -31 },
        { x: -92, z: -68 }, // Grounded wooden bridge crossing!
        { x: -145, z: -108 },
        { x: -196, z: -158 },
        { x: -245, z: -195 },
      ],
      9
    );

    const rLake = catmullRomPoints(
      [
        { x: 0, z: 0 },
        { x: 46, z: -36 },
        { x: 96, z: -84 },
        { x: 150, z: -150 }, // Across main frozen lake!
        { x: 222, z: -164 },
        { x: 285, z: -175 },
      ],
      9
    );

    const rLogging = catmullRomPoints(
      [
        { x: 0, z: 0 },
        { x: 54, z: 48 },
        { x: 122, z: 74 },
        { x: 168, z: 148 },
        { x: 226, z: 196 },
        { x: 270, z: 245 },
      ],
      9
    );

    const rWeather = catmullRomPoints(
      [
        { x: 0, z: 0 },
        { x: -34, z: 62 },
        { x: -86, z: 118 },
        { x: -48, z: 192 },
        { x: -120, z: 238 },
        { x: -156, z: 278 },
        { x: -185, z: 310 },
      ],
      10
    );

    const rOutpost = catmullRomPoints(
      [
        { x: -245, z: -195 },
        { x: -292, z: -220 },
        { x: -348, z: -232 },
        { x: -378, z: -282 },
        { x: -415, z: -320 },
      ],
      8
    );

    const rBuran = catmullRomPoints(
      [
        { x: 270, z: 245 },
        { x: 318, z: 256 },
        { x: 356, z: 298 },
        { x: 332, z: 342 },
        { x: 382, z: 358 },
        { x: 420, z: 365 },
      ],
      9
    );

    // Far SW route: Weather Station -> River Ford
    const rRiverFord = catmullRomPoints(
      [
        { x: -185, z: 310 },
        { x: -295, z: 360 },
        { x: -410, z: 345 },
        { x: -510, z: 385 }, // Across secondary frozen ford!
        { x: -585, z: 408 },
        { x: -640, z: 420 },
      ],
      10
    );

    // Far NE route: Fisherman -> Quarry "Quartz"
    const rQuarry = catmullRomPoints(
      [
        { x: 285, z: -175 },
        { x: 410, z: -215 },
        { x: 520, z: -280 },
        { x: 635, z: -350 },
        { x: 705, z: -425 },
        { x: 760, z: -480 },
      ],
      10
    );

    // Far NW mountain climb: Outpost -> Northern Radio Hub
    const rRadioHub = catmullRomPoints(
      [
        { x: -415, z: -320 },
        { x: -510, z: -395 },
        { x: -585, z: -475 },
        { x: -670, z: -535 },
        { x: -725, z: -620 },
        { x: -780, z: -690 },
      ],
      10
    );

    // Huge Outer Scenic Perimeter Loops connecting distant landmarks!
    const rWestOuter = catmullRomPoints(
      [
        { x: -780, z: -690 },
        { x: -860, z: -340 },
        { x: -820, z: 40 },
        { x: -780, z: 290 },
        { x: -640, z: 420 },
      ],
      10
    );

    const rEastOuter = catmullRomPoints(
      [
        { x: 760, z: -480 },
        { x: 840, z: -180 },
        { x: 810, z: 160 },
        { x: 660, z: 340 },
        { x: 420, z: 365 },
      ],
      10
    );

    const rNorthOuter = catmullRomPoints(
      [
        { x: -780, z: -690 },
        { x: -340, z: -830 },
        { x: 120, z: -790 },
        { x: 520, z: -690 },
        { x: 760, z: -480 },
      ],
      10
    );

    this.roadPolylines = [
      rCordon,
      rLake,
      rLogging,
      rWeather,
      rOutpost,
      rBuran,
      rRiverFord,
      rQuarry,
      rRadioHub,
      rWestOuter,
      rEastOuter,
      rNorthOuter,
    ];

    // Build road segment list + fast 2D spatial hash grid (margin = 28m)
    const margin = 28;
    this.roadPolylines.forEach((poly, idx) => {
      const width = idx < 4 ? 8.2 : idx < 9 ? 6.8 : 6.2;
      for (let i = 0; i < poly.length - 1; i++) {
        const a = poly[i];
        const b = poly[i + 1];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const lenSq = dx * dx + dz * dz;
        if (lenSq <= 0.0001) continue;
        const segIdx = this.roadSegments.length;
        this.roadSegments.push({
          ax: a.x,
          az: a.z,
          bx: b.x,
          bz: b.z,
          dx,
          dz,
          lenSq,
          width,
        });
        const minCx = Math.floor((Math.min(a.x, b.x) - margin) / this.roadCellSize);
        const maxCx = Math.floor((Math.max(a.x, b.x) + margin) / this.roadCellSize);
        const minCz = Math.floor((Math.min(a.z, b.z) - margin) / this.roadCellSize);
        const maxCz = Math.floor((Math.max(a.z, b.z) + margin) / this.roadCellSize);
        for (let cx = minCx; cx <= maxCx; cx++) {
          for (let cz = minCz; cz <= maxCz; cz++) {
            const key = this.roadGridKey(cx, cz);
            let bucket = this.roadGrid.get(key);
            if (!bucket) {
              bucket = [];
              this.roadGrid.set(key, bucket);
            }
            bucket.push(segIdx);
          }
        }
      }
    });

    this.populateStaticColliders();
    this.populateRoadEvents();

    // Bake exact heightfield grid AFTER roadEvents so snowdrifts are baked into BOTH mesh & physics!
    this.heightGrid = new Float32Array(this.gridVerts * this.gridVerts);
    for (let iz = 0; iz < this.gridVerts; iz++) {
      const z = -WORLD_HALF + iz * this.gridStep;
      const rowOffset = iz * this.gridVerts;
      for (let ix = 0; ix < this.gridVerts; ix++) {
        const x = -WORLD_HALF + ix * this.gridStep;
        this.heightGrid[rowOffset + ix] = this.computeAnalyticalHeight(x, z);
      }
    }

    this.populateEnvironment();
  }

  private roadGridKey(cx: number, cz: number): number {
    return (cx + 1024) * 2048 + (cz + 1024);
  }

  public roadDistance(x: number, z: number): { dist: number; width: number } {
    const cx = Math.floor(x / this.roadCellSize);
    const cz = Math.floor(z / this.roadCellSize);
    const bucket = this.roadGrid.get(this.roadGridKey(cx, cz));
    if (!bucket) {
      return { dist: 999, width: 6.5 };
    }
    let minD = 9999;
    let bestW = 6.5;
    for (let i = 0; i < bucket.length; i++) {
      const s = this.roadSegments[bucket[i]];
      let t = ((x - s.ax) * s.dx + (z - s.az) * s.dz) / s.lenSq;
      if (t < 0) t = 0;
      else if (t > 1) t = 1;
      const px = s.ax + s.dx * t;
      const pz = s.az + s.dz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < minD) {
        minD = d;
        bestW = s.width;
      }
    }
    return { dist: minD, width: bestW };
  }

  public lakeFactor(x: number, z: number): number {
    const dx = (x - LAKE_CENTER_X) / LAKE_RX;
    const dz = (z - LAKE_CENTER_Z) / LAKE_RZ;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= 1.25) return 0;
    if (d <= 0.86) return 1;
    return 1 - smooth((d - 0.86) / (1.25 - 0.86));
  }

  public pondFactor(x: number, z: number): number {
    const dx = (x - POND_CENTER_X) / POND_RX;
    const dz = (z - POND_CENTER_Z) / POND_RZ;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d >= 1.24) return 0;
    if (d <= 0.85) return 1;
    return 1 - smooth((d - 0.85) / (1.24 - 0.85));
  }

  public anyWaterFactor(x: number, z: number): number {
    const l = this.lakeFactor(x, z);
    const p = this.pondFactor(x, z);
    return l > p ? l : p;
  }

  public getRoadEventAt(x: number, z: number): RoadEventData | null {
    for (let i = 0; i < this.roadEvents.length; i++) {
      const ev = this.roadEvents[i];
      if (Math.hypot(x - ev.x, z - ev.z) < ev.radius) {
        return ev;
      }
    }
    return null;
  }

  private rawBaseHeight(x: number, z: number): number {
    // Broad rolling taiga hills across the huge 2400×2400m basin
    let h = fbm(x * 0.0036, z * 0.0036, 4) * 20.0;
    h += fbm(x * 0.015 + 17.3, z * 0.015 - 9.1, 2) * 2.2;

    // Weather station mountain ridge
    const dWeather = Math.hypot(x + 185, z - 310);
    if (dWeather < 200) {
      const w = 1 - dWeather / 200;
      h += w * w * 28;
    }

    // Buran alpine pass high summit
    const dBuran = Math.hypot(x - 420, z - 365);
    if (dBuran < 225) {
      const w = 1 - dBuran / 225;
      h += w * w * 35;
    }

    // Slight rise around Logging Camp
    const dLog = Math.hypot(x - 270, z - 245);
    if (dLog < 135) {
      const w = 1 - dLog / 135;
      h += w * w * 11;
    }

    // Slight rise at Abandoned Outpost
    const dOut = Math.hypot(x + 415, z + 320);
    if (dOut < 140) {
      const w = 1 - dOut / 140;
      h += w * w * 14;
    }

    // Northern Radio Hub tall snowy peak!
    const dHub = Math.hypot(x + 780, z + 690);
    if (dHub < 260) {
      const w = 1 - dHub / 260;
      h += w * w * 32;
    }

    // Quarry "Quartz" dramatic sunken bowl!
    const dQuarry = Math.hypot(x - 760, z + 480);
    if (dQuarry < 160) {
      const w = 1 - dQuarry / 160;
      h = h * (1 - w * 0.65) + -7.5 * (w * 0.65);
    }

    // Flatten sawmill base area cleanly around (0, 0)
    const dBase = Math.hypot(x, z);
    if (dBase < 66) {
      const blend = dBase < 32 ? 1 : 1 - smooth((dBase - 32) / 34);
      h = h * (1 - blend) + 0.0 * blend;
    }

    // Flatten both frozen lakes/fords
    const lf = this.lakeFactor(x, z);
    if (lf > 0) {
      h = h * (1 - lf) + LAKE_LEVEL * lf;
    }
    const pf = this.pondFactor(x, z);
    if (pf > 0) {
      h = h * (1 - pf) + POND_LEVEL * pf;
    }

    // Flatten pads at all outpost destinations
    for (let i = 1; i < WORLD_LOCATIONS.length; i++) {
      const loc = WORLD_LOCATIONS[i];
      const dl = Math.hypot(x - loc.x, z - loc.z);
      if (dl < loc.radius + 22) {
        const b =
          dl < loc.radius * 0.72
            ? 1
            : 1 - smooth((dl - loc.radius * 0.72) / (loc.radius * 0.28 + 22));
        const target =
          loc.id === 'fisherman'
            ? LAKE_LEVEL + 0.75
            : loc.id === 'river_ford'
            ? POND_LEVEL + 0.75
            : loc.id === 'weather_station'
            ? 25.0
            : loc.id === 'buran_pass'
            ? 31.0
            : loc.id === 'logging_camp'
            ? 11.0
            : loc.id === 'outpost'
            ? 13.5
            : loc.id === 'quarry'
            ? -5.5
            : loc.id === 'radio_hub'
            ? 28.0
            : 4.5;
        h = h * (1 - b * 0.88) + target * (b * 0.88);
      }
    }

    // PERFECT BRIDGE GRADING: smooth embankments meeting deckY + carved creek channel under span!
    const { lx, lz } = worldToBridgeLocal(x, z);
    const halfL = BRIDGE_INFO.length * 0.5;
    const halfW = BRIDGE_INFO.width * 0.5;
    const absLx = Math.abs(lx);
    const absLz = Math.abs(lz);

    // 1. Gently carve creek gully perpendicular to the bridge (under the center span)
    if (absLz < halfL + 10 && absLx < 46) {
      const acrossZ = 1 - smooth(Math.max(0, absLz - 2.0) / (halfL * 0.72));
      const fadeX = 1 - smooth(Math.max(0, absLx - 18) / 28);
      const creekMask = acrossZ * fadeX;
      h = h * (1 - creekMask) + (-3.1) * creekMask;
    }

    // 2. Smoothly grade both road approaches flush onto BRIDGE_INFO.deckY!
    if (absLx < halfW + 14 && absLz >= halfL - 2.5 && absLz < halfL + 30) {
      const rampT = 1 - smooth(Math.max(0, absLz - (halfL + 1.5)) / 28);
      const sideT = 1 - smooth(Math.max(0, absLx - (halfW + 1.5)) / 12.5);
      const mask = rampT * sideT;
      h = h * (1 - mask) + BRIDGE_INFO.deckY * mask;
    }

    // Выравниваем рельеф под тестовый асфальтовый участок (прямая от лесопилки z=22..322)
    {
      const halfW = TEST_ASPHALT_STRIP.width * 0.5;
      const absAx = Math.abs(x - TEST_ASPHALT_STRIP.x);
      const zOut =
        z < TEST_ASPHALT_STRIP.startZ
          ? TEST_ASPHALT_STRIP.startZ - z
          : z > TEST_ASPHALT_STRIP.endZ
          ? z - TEST_ASPHALT_STRIP.endZ
          : 0;
      if (absAx < halfW + 16 && zOut < 20) {
        const sideT = 1 - smooth(Math.max(0, absAx - (halfW + 1.8)) / 14.2);
        const endT = 1 - smooth(zOut / 20);
        const mask = sideT * endT;
        h = h * (1 - mask) + TEST_ASPHALT_STRIP.deckY * mask;
      }
    }

    // Gentle rolling outer taiga hills at the distant 2400m boundary
    const edgeDist = Math.max(Math.abs(x), Math.abs(z));
    if (edgeDist > WORLD_HALF - 210) {
      const t = Math.min(1.2, (edgeDist - (WORLD_HALF - 210)) / 210);
      const ridgeWave = 0.72 + 0.28 * Math.sin(x * 0.009 + z * 0.008);
      h += t * t * 24 * ridgeWave;
    }
    return h;
  }

  private computeAnalyticalHeight(x: number, z: number): number {
    let h = this.rawBaseHeight(x, z);
    const wf = this.anyWaterFactor(x, z);
    const { lx, lz } = worldToBridgeLocal(x, z);
    const nearBridgeMask =
      Math.abs(lx) < BRIDGE_INFO.width * 0.5 + 8 &&
      Math.abs(lz) < BRIDGE_INFO.length * 0.5 + 8
        ? smooth(
            Math.max(
              0,
              Math.hypot(
                Math.max(0, Math.abs(lx) - BRIDGE_INFO.width * 0.5),
                Math.max(0, Math.abs(lz) - BRIDGE_INFO.length * 0.5)
              ) - 1.5
            ) / 6.5
          )
        : 1;

    if (wf < 0.85 && nearBridgeMask > 0.01) {
      const road = this.roadDistance(x, z);
      const halfW = road.width * 0.5;
      if (road.dist < halfW + 4.8) {
        const normD = road.dist / halfW;
        let offset = 0;
        if (normD < 1.0) {
          const rut = Math.exp(-Math.pow((Math.abs(normD) - 0.36) * 5.2, 2)) * 0.1;
          offset = -0.14 - rut;
        } else {
          const bankT = (road.dist - halfW) / 4.8;
          offset = Math.sin(bankT * Math.PI) * 0.24;
        }
        const dBase = Math.hypot(x, z);
        const mask =
          (dBase < 28 ? 0 : Math.min(1, (dBase - 28) / 14)) *
          (1 - wf) *
          nearBridgeMask *
          (isOnTestAsphalt(x, z, 6) ? 0 : 1);
        h += offset * mask;
      }
    }

    // Subtle hump on snowdrift road events
    for (let i = 0; i < this.roadEvents.length; i++) {
      const ev = this.roadEvents[i];
      if (ev.kind === 'snowdrift') {
        const d = Math.hypot(x - ev.x, z - ev.z);
        if (d < ev.radius) {
          const f = 1 - d / ev.radius;
          h += f * f * 0.56;
        }
      }
    }
    return h;
  }

  public sampleHeight(x: number, z: number): number {
    // Exact barycentric interpolation matching Three.js PlaneGeometry triangles!
    const gx = (x + WORLD_HALF) / this.gridStep;
    const gz = (z + WORLD_HALF) / this.gridStep;
    const ix = Math.max(0, Math.min(HEIGHT_GRID_SEGS - 1, Math.floor(gx)));
    const iz = Math.max(0, Math.min(HEIGHT_GRID_SEGS - 1, Math.floor(gz)));
    const fx = Math.max(0, Math.min(1, gx - ix));
    const fz = Math.max(0, Math.min(1, gz - iz));

    const v00 = this.heightGrid[iz * this.gridVerts + ix];
    const v10 = this.heightGrid[iz * this.gridVerts + ix + 1];
    const v01 = this.heightGrid[(iz + 1) * this.gridVerts + ix];
    const v11 = this.heightGrid[(iz + 1) * this.gridVerts + ix + 1];

    const gridY =
      fx + fz <= 1
        ? v00 + (v10 - v00) * fx + (v01 - v00) * fz
        : v11 + (v01 - v11) * (1 - fx) + (v10 - v11) * (1 - fz);

    // Smoothly blend wooden bridge deck onto graded embankments (ZERO teleport step!)
    const { lx, lz } = worldToBridgeLocal(x, z);
    const halfW = BRIDGE_INFO.width * 0.5;
    const halfL = BRIDGE_INFO.length * 0.5;
    const absLx = Math.abs(lx);
    const absLz = Math.abs(lz);
    if (absLx < halfW + 0.8 && absLz < halfL + 3.2) {
      const zBlend = 1 - smooth(Math.max(0, absLz - halfL) / 3.2);
      const xBlend = 1 - smooth(Math.max(0, absLx - (halfW - 0.15)) / 0.95);
      const blend = zBlend * xBlend;
      return gridY * (1 - blend) + BRIDGE_INFO.deckY * blend;
    }

    // Идеально ровная плоскость тестового асфальта (физическая высота совпадает с мешем до 1 мм)
    {
      const halfW = TEST_ASPHALT_STRIP.width * 0.5;
      const absAx = Math.abs(x - TEST_ASPHALT_STRIP.x);
      const zOut =
        z < TEST_ASPHALT_STRIP.startZ
          ? TEST_ASPHALT_STRIP.startZ - z
          : z > TEST_ASPHALT_STRIP.endZ
          ? z - TEST_ASPHALT_STRIP.endZ
          : 0;
      if (absAx < halfW + 1.8 && zOut < 4.5) {
        const sideT = 1 - smooth(Math.max(0, absAx - (halfW + 0.2)) / 1.6);
        const endT = 1 - smooth(zOut / 4.5);
        const blend = sideT * endT;
        return gridY * (1 - blend) + TEST_ASPHALT_STRIP.deckY * blend;
      }
    }

    return gridY;
  }

  public sampleNormal(
    x: number,
    z: number,
    out: { x: number; y: number; z: number }
  ): void {
    const eps = 0.55;
    const hl = this.sampleHeight(x - eps, z);
    const hr = this.sampleHeight(x + eps, z);
    const hd = this.sampleHeight(x, z - eps);
    const hu = this.sampleHeight(x, z + eps);
    const nx = hl - hr;
    const ny = 2 * eps;
    const nz = hd - hu;
    const inv = 1 / Math.hypot(nx, ny, nz);
    out.x = nx * inv;
    out.y = ny * inv;
    out.z = nz * inv;
  }

  public sampleSurface(
    x: number,
    z: number
  ): { surface: SurfaceType; snowDepth: number; roadDist: number } {
    // Check wooden bridge deck first
    const { lx, lz } = worldToBridgeLocal(x, z);
    if (
      Math.abs(lx) < BRIDGE_INFO.width * 0.52 &&
      Math.abs(lz) < BRIDGE_INFO.length * 0.5
    ) {
      return { surface: 'gravel', snowDepth: 0.04, roadDist: 0 };
    }

    // Тестовый участок асфальтированной дороги
    if (isOnTestAsphalt(x, z)) {
      return {
        surface: 'asphalt',
        snowDepth: 0,
        roadDist: Math.abs(x - TEST_ASPHALT_STRIP.x),
      };
    }

    // Dynamic road event surface overrides
    const ev = this.getRoadEventAt(x, z);
    if (ev?.kind === 'ice_patch' || ev?.kind === 'frozen_puddle') {
      return { surface: 'ice', snowDepth: 0.04, roadDist: 0 };
    }
    if (ev?.kind === 'snowdrift') {
      return { surface: 'deep_snow', snowDepth: 0.92, roadDist: 0 };
    }

    if (this.anyWaterFactor(x, z) > 0.72) {
      return { surface: 'ice', snowDepth: 0.05, roadDist: 999 };
    }
    if (Math.hypot(x, z) < 24) {
      return { surface: 'gravel', snowDepth: 0.08, roadDist: 0 };
    }
    for (let i = 1; i < WORLD_LOCATIONS.length; i++) {
      const loc = WORLD_LOCATIONS[i];
      if (Math.hypot(x - loc.x, z - loc.z) < loc.radius * 0.55) {
        return { surface: 'gravel', snowDepth: 0.14, roadDist: 0 };
      }
    }
    const road = this.roadDistance(x, z);
    if (road.dist < road.width * 0.48) {
      const iceNoise = valueNoise2D(x * 0.036, z * 0.036);
      if (iceNoise > 0.8) {
        return { surface: 'ice', snowDepth: 0.08, roadDist: road.dist };
      }
      return { surface: 'packed_snow', snowDepth: 0.22, roadDist: road.dist };
    }
    const drift = 0.55 + 0.45 * valueNoise2D(x * 0.048 + 5, z * 0.048 - 3);
    return {
      surface: 'deep_snow',
      snowDepth: Math.min(1, drift),
      roadDist: road.dist,
    };
  }

  private gridKey(cx: number, cz: number): number {
    return (cx + 1024) * 2048 + (cz + 1024);
  }

  public setActiveForestDensity(density: number): void {
    this.treeDensityLimit = Math.min(1, density);
    this.rockDensityLimit = Math.max(0.45, density);
  }

  public clampBounds(pos: { x: number; z: number }, vel: { x: number; z: number }): void {
    const bound = WORLD_HALF - 28;
    if (Math.abs(pos.x) > bound) {
      pos.x = Math.sign(pos.x) * bound;
      vel.x *= -0.25;
    }
    if (Math.abs(pos.z) > bound) {
      pos.z = Math.sign(pos.z) * bound;
      vel.z *= -0.25;
    }
  }

  public getDefaultSpawn(): { x: number; z: number; headingRad: number } {
    return { x: 0, z: 8, headingRad: 0 };
  }

  public addCollider(
    x: number,
    z: number,
    radius: number,
    height: number,
    kind: StaticCollider['kind'],
    canWinch: boolean,
    minDensity = 0
  ): StaticCollider {
    const col: StaticCollider = {
      id: this.nextColliderId++,
      x,
      z,
      radius,
      height,
      kind,
      canWinch,
      minDensity,
    };
    this.colliders.push(col);
    const minCx = Math.floor((x - radius) / this.cellSize);
    const maxCx = Math.floor((x + radius) / this.cellSize);
    const minCz = Math.floor((z - radius) / this.cellSize);
    const maxCz = Math.floor((z + radius) / this.cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const key = this.gridKey(cx, cz);
        let bucket = this.grid.get(key);
        if (!bucket) {
          bucket = [];
          this.grid.set(key, bucket);
        }
        bucket.push(col);
      }
    }
    return col;
  }

  public queryColliders(
    x: number,
    z: number,
    queryRadius: number,
    out: StaticCollider[]
  ): StaticCollider[] {
    out.length = 0;
    const minCx = Math.floor((x - queryRadius) / this.cellSize);
    const maxCx = Math.floor((x + queryRadius) / this.cellSize);
    const minCz = Math.floor((z - queryRadius) / this.cellSize);
    const maxCz = Math.floor((z + queryRadius) / this.cellSize);
    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.grid.get(this.gridKey(cx, cz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const c = bucket[i];
          if (c.kind === 'tree' && (c.minDensity ?? 0) > this.treeDensityLimit) continue;
          if (c.kind === 'rock' && (c.minDensity ?? 0) > this.rockDensityLimit) continue;
          if (!out.includes(c)) out.push(c);
        }
      }
    }
    return out;
  }

  private populateStaticColliders(): void {
    // Sawmill base buildings
    this.addCollider(-18, -14, 5.2, 5, 'building', true);
    this.addCollider(18, -12, 3.8, 4.5, 'building', true);
    this.addCollider(-13, 14, 2.2, 3.5, 'building', true);
    this.addCollider(21, 11, 4.2, 2.5, 'building', false);

    // Outpost cabins & towers (matching all 9 remote landmarks)
    this.addCollider(-259, -205, 4.4, 5, 'building', true); // Cordon
    this.addCollider(297, -184, 3.8, 4.5, 'building', true); // Fisherman
    this.addCollider(284, 256, 5.0, 5, 'building', true); // Logging camp
    this.addCollider(-199, 323, 4.6, 8, 'building', true); // Weather station
    this.addCollider(434, 376, 4.4, 6, 'building', true); // Buran pass hut
    this.addCollider(-430, -332, 4.5, 9, 'building', false); // Outpost tower
    this.addCollider(-656, 434, 4.0, 4.5, 'building', true); // River ford cabin
    this.addCollider(776, -496, 4.8, 5, 'building', true); // Quarry shelter
    this.addCollider(-795, -706, 4.8, 9, 'building', false); // Northern radio hub tower
  }

  private populateRoadEvents(): void {
    const rng = createRng(77412);
    const labels: Record<RoadEventKind, string> = {
      ice_patch: 'Внезапный гололёд на дороге!',
      branches: 'Поваленные ветки',
      snowdrift: 'Глубокий перемёт',
      wreck: 'Авария на обочине',
      fallen_tree: 'Поваленное дерево у обочины',
      campfire: 'Костёр охотников на привале',
      moose_crossing: 'Лосиная тропа — следы на снегу!',
      frozen_puddle: 'Замёрзшая лужа — заносит!',
    };

    const kindsPool: RoadEventKind[] = [
      'ice_patch',
      'branches',
      'snowdrift',
      'wreck',
      'fallen_tree',
      'campfire',
      'moose_crossing',
      'frozen_puddle',
    ];

    let nextId = 1;
    this.roadPolylines.forEach((poly, pIdx) => {
      const eventCount = pIdx < 4 ? 3 : 4;
      for (let e = 0; e < eventCount; e++) {
        const idx = Math.floor((0.14 + (e + 0.5) * (0.72 / eventCount)) * poly.length);
        const pt = poly[Math.min(poly.length - 2, Math.max(4, idx))];
        const nxt = poly[Math.min(poly.length - 1, idx + 1)];
        if (Math.hypot(pt.x, pt.z) < 48) continue;
        if (Math.hypot(pt.x - BRIDGE_INFO.x, pt.z - BRIDGE_INFO.z) < 34) continue;
        if (this.anyWaterFactor(pt.x, pt.z) > 0.25) continue;

        const dirAngle = Math.atan2(nxt.x - pt.x, nxt.z - pt.z);
        const kind = kindsPool[Math.floor(rng() * kindsPool.length)];

        let ex = pt.x;
        let ez = pt.z;
        const side = rng() < 0.5 ? 1 : -1;
        if (kind === 'wreck') {
          ex += Math.cos(dirAngle) * side * 3.9;
          ez -= Math.sin(dirAngle) * side * 3.9;
          this.addCollider(ex, ez, 1.85, 1.6, 'rock', true);
        } else if (kind === 'campfire') {
          ex += Math.cos(dirAngle) * side * 5.1;
          ez -= Math.sin(dirAngle) * side * 5.1;
        } else if (kind === 'fallen_tree') {
          ex += Math.cos(dirAngle) * side * 2.4;
          ez -= Math.sin(dirAngle) * side * 2.4;
        }

        const radius =
          kind === 'ice_patch' || kind === 'frozen_puddle'
            ? 8.5
            : kind === 'snowdrift'
            ? 5.8
            : kind === 'moose_crossing'
            ? 10.5
            : kind === 'campfire'
            ? 12.0
            : kind === 'wreck'
            ? 11.0
            : 5.0;

        this.roadEvents.push({
          id: nextId++,
          kind,
          x: ex,
          z: ez,
          radius,
          rotY: dirAngle + (rng() - 0.5) * 0.55,
          label: labels[kind],
        });
      }
    });
  }

  private populateEnvironment(): void {
    const rng = createRng(210544);

    // 1. Vast multi-species boreal forest (Siberian Spruce, Scots Pine, Silver Birch!)
    const targetTrees = 5600;
    let attempts = 0;
    const treeBucket = new Map<number, number[]>();
    const tKey = (bx: number, bz: number) => (bx + 512) * 1024 + (bz + 512);
    while (this.trees.length < targetTrees && attempts < 48000) {
      attempts++;
      const x = (rng() * 2 - 1) * (WORLD_HALF - 28);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 28);

      if (this.anyWaterFactor(x, z) > 0.08) continue;
      if (Math.hypot(x, z) < 38) continue;
      if (Math.hypot(x - BRIDGE_INFO.x, z - BRIDGE_INFO.z) < 28) continue;
      if (isOnTestAsphalt(x, z, 7.5)) continue;

      let nearLoc = false;
      for (let i = 1; i < WORLD_LOCATIONS.length; i++) {
        const loc = WORLD_LOCATIONS[i];
        if (Math.hypot(x - loc.x, z - loc.z) < loc.radius + 9) {
          nearLoc = true;
          break;
        }
      }
      if (nearLoc) continue;

      const road = this.roadDistance(x, z);
      if (road.dist < road.width * 0.5 + 3.8) continue;

      // Noise-driven dense taiga groves & open frosty meadows!
      const groveVal = fbm(x * 0.0055 + 3.1, z * 0.0055 - 4.7, 2);
      const isDenseGrove = groveVal > -0.06;
      const isRoadWall = road.dist < 26;
      if (!isDenseGrove && !isRoadWall && rng() > 0.16) continue;

      const minDist = isDenseGrove ? 4.4 : 7.8;
      const minDistSq = minDist * minDist;
      const bX = Math.floor(x / 8);
      const bZ = Math.floor(z / 8);
      let tooClose = false;
      for (let ox = -1; ox <= 1 && !tooClose; ox++) {
        for (let oz = -1; oz <= 1 && !tooClose; oz++) {
          const list = treeBucket.get(tKey(bX + ox, bZ + oz));
          if (!list) continue;
          for (let j = 0; j < list.length; j++) {
            const t = this.trees[list[j]];
            const dx = t.x - x;
            const dz = t.z - z;
            if (dx * dx + dz * dz < minDistSq) {
              tooClose = true;
              break;
            }
          }
        }
      }
      if (tooClose) continue;

      const y = this.sampleHeight(x, z);
      const scale = isDenseGrove ? 0.85 + rng() * 0.92 : 0.78 + rng() * 0.68;

      // Regional biome flavor: birch pockets near roads/meadows, pine on ridges, dense spruce everywhere!
      const birchZone = fbm(x * 0.006 - 9.2, z * 0.006 + 4.4, 2);
      const rSp = rng();
      const archetype: 0 | 1 | 2 =
        birchZone > 0.18 && rSp < 0.48
          ? 2
          : rSp < 0.52
          ? 0
          : rSp < 0.82
          ? 1
          : 2;

      const tint = 0.76 + rng() * 0.36;
      const nearRoadBonus = road.dist < 26 ? 0.0 : isDenseGrove ? 0.12 : 0.28;
      const tierPriority = Math.min(1, rng() * 0.78 + nearRoadBonus);

      const idx = this.trees.length;
      this.trees.push({
        x,
        y,
        z,
        scale,
        rotY: rng() * Math.PI * 2,
        archetype,
        tint,
        tierPriority,
      });
      const key = tKey(bX, bZ);
      let bucket = treeBucket.get(key);
      if (!bucket) {
        bucket = [];
        treeBucket.set(key, bucket);
      }
      bucket.push(idx);

      this.addCollider(x, z, 0.38 * scale, 9.5 * scale, 'tree', true, tierPriority);
    }

    // 2. Snow-laden understory shrubs / bushes along forest edges & roads
    for (let i = 0; i < 950; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 32);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 32);
      if (this.anyWaterFactor(x, z) > 0.05) continue;
      if (Math.hypot(x, z) < 34) continue;
      if (Math.hypot(x - BRIDGE_INFO.x, z - BRIDGE_INFO.z) < 22) continue;
      if (isOnTestAsphalt(x, z, 5.5)) continue;
      const road = this.roadDistance(x, z);
      if (road.dist < road.width * 0.5 + 1.8) continue;
      if (road.dist > 28 && rng() > 0.45) continue;
      this.bushes.push({
        x,
        y: this.sampleHeight(x, z),
        z,
        scale: 0.65 + rng() * 0.9,
        rotY: rng() * Math.PI * 2,
        tint: 0.78 + rng() * 0.34,
        tierPriority: rng(),
      });
    }

    // 3. Snow-capped boulders
    for (let i = 0; i < 420; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 40);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 40);
      if (this.anyWaterFactor(x, z) > 0.14) continue;
      if (Math.hypot(x, z) < 36) continue;
      if (isOnTestAsphalt(x, z, 6.5)) continue;
      const road = this.roadDistance(x, z);
      if (road.dist < road.width * 0.5 + 3.4) continue;

      const y = this.sampleHeight(x, z);
      const base = 0.9 + rng() * 2.3;
      const tierPriority = rng();
      this.rocks.push({
        x,
        y: y - base * 0.25,
        z,
        sx: base * (0.85 + rng() * 0.65),
        sy: base * (0.55 + rng() * 0.5),
        sz: base * (0.85 + rng() * 0.65),
        rotY: rng() * Math.PI * 2,
        rotX: (rng() - 0.5) * 0.35,
        tint: 0.78 + rng() * 0.32,
        tierPriority,
      });
      this.addCollider(x, z, base * 0.75, base, 'rock', false, tierPriority);
    }

    // 4. Fallen logs near forest edges
    for (let i = 0; i < 150; i++) {
      const x = (rng() * 2 - 1) * (WORLD_HALF - 56);
      const z = (rng() * 2 - 1) * (WORLD_HALF - 56);
      if (this.anyWaterFactor(x, z) > 0.05) continue;
      if (Math.hypot(x, z) < 38) continue;
      if (isOnTestAsphalt(x, z, 6.0)) continue;
      const road = this.roadDistance(x, z);
      if (road.dist < road.width * 0.5 + 2.8 || road.dist > 44) continue;
      this.logs.push({
        x,
        y: this.sampleHeight(x, z) + 0.18,
        z,
        rotY: rng() * Math.PI * 2,
        length: 3.2 + rng() * 3.4,
      });
    }

    // 5. Animal pawprint trails (plus dense hoofprints at moose_crossing events!)
    for (let trail = 0; trail < 24; trail++) {
      const poly = this.roadPolylines[trail % this.roadPolylines.length];
      const baseIdx = Math.floor((0.15 + rng() * 0.7) * (poly.length - 2));
      const p0 = poly[baseIdx];
      const angle = rng() * Math.PI * 2;
      const dirX = Math.cos(angle);
      const dirZ = Math.sin(angle);
      for (let s = -12; s <= 12; s++) {
        const px = p0.x + dirX * s * 1.15 + Math.sin(s * 0.45) * 0.6;
        const pz = p0.z + dirZ * s * 1.15 + Math.cos(s * 0.45) * 0.6;
        if (this.anyWaterFactor(px, pz) > 0.6) continue;
        this.animalTracks.push({
          x: px,
          y: this.sampleHeight(px, pz) + 0.04,
          z: pz,
          rotY: angle + (s % 2 === 0 ? 0.1 : -0.1),
        });
      }
    }
    for (const ev of this.roadEvents) {
      if (ev.kind !== 'moose_crossing') continue;
      const perpAngle = ev.rotY + Math.PI * 0.5;
      const dirX = Math.sin(perpAngle);
      const dirZ = Math.cos(perpAngle);
      for (let lane = -1; lane <= 1; lane += 2) {
        for (let s = -9; s <= 9; s++) {
          const px = ev.x + dirX * s * 0.95 + Math.cos(perpAngle) * lane * 0.9;
          const pz = ev.z + dirZ * s * 0.95 - Math.sin(perpAngle) * lane * 0.9;
          this.animalTracks.push({
            x: px,
            y: this.sampleHeight(px, pz) + 0.045,
            z: pz,
            rotY: perpAngle,
          });
        }
      }
    }

    // 6. Road wooden reflector posts along main & outer routes
    for (let p = 0; p < this.roadPolylines.length; p++) {
      const poly = this.roadPolylines[p];
      const step = p < 4 ? 4 : 6;
      for (let i = 3; i < poly.length - 2; i += step) {
        const cur = poly[i];
        const next = poly[i + 1];
        const dx = next.x - cur.x;
        const dz = next.z - cur.z;
        const len = Math.hypot(dx, dz) || 1;
        const nx = -dz / len;
        const nz = dx / len;
        const side = i % 8 === 3 ? 1 : -1;
        const px = cur.x + nx * side * 4.6;
        const pz = cur.z + nz * side * 4.6;
        if (this.anyWaterFactor(px, pz) > 0.6) continue;
        if (Math.hypot(px, pz) < 28) continue;
        if (Math.hypot(px - BRIDGE_INFO.x, pz - BRIDGE_INFO.z) < 15) continue;
        const py = this.sampleHeight(px, pz);
        this.roadPosts.push({
          x: px,
          y: py,
          z: pz,
          rotY: Math.atan2(dx, dz),
        });
      }
    }
  }
}
