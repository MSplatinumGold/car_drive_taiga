import type {
  EngineStageId,
  DiffModeId,
  LightMode,
  TireCompoundId,
  UpgradeId,
  VehicleId,
  VehicleTuning,
} from '../game/types';
import type { WorldModeId } from '../game/worldSchema';

export const MP_MAX_PLAYERS = 10;
export const MP_DEFAULT_ROOM = 'taiga';
export const MP_TICK_HZ = 30;
export const MP_WS_PATH = '/ws';
export const MP_MAX_MSG_BYTES = 16384;
export const MP_COLLISION_COOLDOWN_MS = 110;

export const MP_VALID_VEHICLES: readonly VehicleId[] = [
  'niva',
  'zhiguli',
  'buhanka',
  'uaz469',
  'zil131',
  'kamaz4310',
];

export const MP_VALID_UPGRADES: readonly UpgradeId[] = [
  'chains',
  'turbo',
  'lift',
  'lightbar',
  'extra_tank',
  'bumper',
  'snorkel',
  'roofbox',
  'studs',
  'heater',
];

export const MP_VALID_ENGINE_STAGES: readonly EngineStageId[] = [
  'stock',
  'carb',
  'injector',
  'turbo_sport',
];

export const MP_VALID_TIRE_COMPOUNDS: readonly TireCompoundId[] = [
  'all_season',
  'summer',
  'winter_studs',
  'semislick',
];

export const MP_VALID_DIFF_MODES: readonly DiffModeId[] = [
  'open',
  'lsd',
  'welded',
];

export interface MpVehicleDims {
  length: number;
  width: number;
  height: number;
  massKg: number;
}

/**
 * Единые габариты и массы машин для расчёта столкновений и на сервере, и на клиенте.
 * Синхронизированы с VEHICLE_SPECS в src/game/constants.ts.
 */
export const MP_VEHICLE_DIMS: Record<VehicleId, MpVehicleDims> = {
  niva: { length: 3.74, width: 1.68, height: 1.64, massKg: 1210 },
  zhiguli: { length: 4.13, width: 1.62, height: 1.44, massKg: 995 },
  buhanka: { length: 4.36, width: 1.94, height: 2.06, massKg: 2150 },
  uaz469: { length: 4.02, width: 1.78, height: 2.01, massKg: 1650 },
  zil131: { length: 7.04, width: 2.48, height: 2.97, massKg: 6700 },
  kamaz4310: { length: 7.65, width: 2.5, height: 3.1, massKg: 8400 },
};

export interface MpPlayerProfile {
  id: string;
  name: string;
  vehicleId: VehicleId;
  color: string;
  upgrades: Record<UpgradeId, boolean>;
  tuning: VehicleTuning;
  isHost: boolean;
  pingMs: number;
}

export interface MpCarState {
  id: string;
  /** Мировые координаты (без смещения floating origin!) */
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  vx: number;
  vy: number;
  vz: number;
  angVelY: number;
  speedKmh: number;
  steerAngle: number;
  rpm: number;
  gear: number;
  braking: boolean;
  reversing: boolean;
  lightMode: LightMode;
  chainsEquipped: boolean;
  trailerAttached: boolean;
  trailerX: number;
  trailerY: number;
  trailerZ: number;
  trailerQx: number;
  trailerQy: number;
  trailerQz: number;
  trailerQw: number;
  /** Длины стоек подвески [FL, FR, RL, RR], м (необязательно для совместимости со старыми клиентами) */
  wheelSprings?: [number, number, number, number];
  /** Монотонная метка времени отправителя (мс) */
  t: number;
}

export interface MpRoomInfo {
  code: string;
  worldMode: WorldModeId;
  collisionsEnabled: boolean;
  playerCount: number;
  maxPlayers: number;
  hostName?: string | null;
}

export interface MpCollisionPayload {
  aId: string;
  bId: string;
  nx: number;
  nz: number;
  dvAx: number;
  dvAz: number;
  dYawA: number;
  dvBx: number;
  dvBz: number;
  dYawB: number;
  pushA: number;
  pushB: number;
  impactSpeed: number;
  t: number;
}

export interface MpTrafficStats {
  uptimeSec: number;
  bytesIn: number;
  bytesOut: number;
  totalBytes: number;
  msgsIn: number;
  msgsOut: number;
}

export interface MpServerInfoResponse {
  maxPlayers: number;
  activePlayers: number;
  rooms: MpRoomInfo[];
  lanUrls: string[];
  port: number;
  traffic?: MpTrafficStats;
}

export type ClientToServerMsg =
  | {
      type: 'join';
      roomCode: string;
      worldMode: WorldModeId;
      profile: Omit<MpPlayerProfile, 'id' | 'isHost' | 'pingMs'>;
    }
  | {
      type: 'profile';
      profile: Omit<MpPlayerProfile, 'id' | 'isHost' | 'pingMs'>;
    }
  | {
      type: 'state';
      state: Omit<MpCarState, 'id'>;
    }
  | {
      type: 'room:settings';
      worldMode?: WorldModeId;
      collisionsEnabled?: boolean;
    }
  | {
      type: 'ping';
      clientTs: number;
    };

export type ServerToClientMsg =
  | {
      type: 'welcome';
      playerId: string;
      room: MpRoomInfo;
      players: MpPlayerProfile[];
      states: MpCarState[];
      serverTs: number;
    }
  | {
      type: 'room:players';
      room: MpRoomInfo;
      players: MpPlayerProfile[];
    }
  | {
      type: 'player:joined';
      player: MpPlayerProfile;
    }
  | {
      type: 'player:left';
      playerId: string;
      hostId: string | null;
    }
  | {
      type: 'player:profile';
      player: MpPlayerProfile;
    }
  | {
      type: 'state:batch';
      states: MpCarState[];
      serverTs: number;
    }
  | {
      type: 'collision:impulse';
      collision: MpCollisionPayload;
    }
  | {
      type: 'pong';
      clientTs: number;
      serverTs: number;
      serverTraffic?: MpTrafficStats;
    }
  | {
      type: 'error';
      code: string;
      message: string;
    };

export function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const n = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

export function sanitizeRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') return MP_DEFAULT_ROOM;
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '')
    .slice(0, 16);
  return cleaned.length > 0 ? cleaned : MP_DEFAULT_ROOM;
}

export function sanitizeNickname(raw: unknown, fallback = 'Водитель'): string {
  if (typeof raw !== 'string') return fallback;
  // Убираем управляющие символы и лишние пробелы — безопасный вывод в Canvas/React
  const cleaned = raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function sanitizeColor(raw: unknown, fallback = '#b91c1c'): string {
  if (typeof raw !== 'string') return fallback;
  const c = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
}

export function sanitizeVehicleId(raw: unknown): VehicleId {
  if (typeof raw === 'string' && (MP_VALID_VEHICLES as readonly string[]).includes(raw)) {
    return raw as VehicleId;
  }
  return 'zhiguli';
}

export function sanitizeWorldMode(raw: unknown): WorldModeId {
  return raw === 'russia_corridor' ? 'russia_corridor' : 'polygon_taiga';
}

export function sanitizeUpgrades(raw: unknown): Record<UpgradeId, boolean> {
  const out = {} as Record<UpgradeId, boolean>;
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  for (const key of MP_VALID_UPGRADES) {
    out[key] = src[key] === true;
  }
  return out;
}

export function sanitizeTuning(raw: unknown): VehicleTuning {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  const engineStage: EngineStageId =
    typeof src.engineStage === 'string' &&
    (MP_VALID_ENGINE_STAGES as readonly string[]).includes(src.engineStage)
      ? (src.engineStage as EngineStageId)
      : 'stock';
  const tireCompound: TireCompoundId =
    typeof src.tireCompound === 'string' &&
    (MP_VALID_TIRE_COMPOUNDS as readonly string[]).includes(src.tireCompound)
      ? (src.tireCompound as TireCompoundId)
      : 'all_season';
  const diffMode: DiffModeId =
    typeof src.diffMode === 'string' &&
    (MP_VALID_DIFF_MODES as readonly string[]).includes(src.diffMode)
      ? (src.diffMode as DiffModeId)
      : 'open';
  return {
    engineStage,
    tireCompound,
    diffMode,
    rideHeightCm: clampNum(src.rideHeightCm, -7, 8, 0),
    springRateMult: clampNum(src.springRateMult, 0.7, 1.6, 1),
    frontCamberDeg: clampNum(src.frontCamberDeg, -8, 0, -0.5),
    rearCamberDeg: clampNum(src.rearCamberDeg, -5, 0, -0.5),
    steeringLockDeg: clampNum(src.steeringLockDeg, 32, 50, 34),
    brakeBiasFront: clampNum(src.brakeBiasFront, 0.5, 0.78, 0.64),
    finalDriveMult: clampNum(src.finalDriveMult, 0.85, 1.2, 1),
  };
}

export function quatForwardXZ(qx: number, qy: number, qz: number, qw: number): { fx: number; fz: number } {
  // Вектор (0, 0, 1), повёрнутый кватернионом
  const fx = 2 * (qx * qz + qw * qy);
  const fz = 1 - 2 * (qx * qx + qy * qy);
  const len = Math.hypot(fx, fz);
  if (len < 1e-4) return { fx: 0, fz: 1 };
  return { fx: fx / len, fz: fz / len };
}

export interface CarPairInput {
  id: string;
  x: number;
  y: number;
  z: number;
  qx: number;
  qy: number;
  qz: number;
  qw: number;
  vx: number;
  vz: number;
  vehicleId: VehicleId;
}

export interface CarPairCollisionResult {
  hit: boolean;
  nx: number;
  nz: number;
  dvAx: number;
  dvAz: number;
  dYawA: number;
  dvBx: number;
  dvBz: number;
  dYawB: number;
  pushA: number;
  pushB: number;
  /** Полная глубина перекрытия по нормали разделения (м) */
  penetration: number;
  impactSpeed: number;
}

interface OrientedBox2D {
  cx: number;
  cz: number;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  hx: number;
  hz: number;
}

function makeObb2D(car: CarPairInput, dim: MpVehicleDims): OrientedBox2D {
  const { fx, fz } = quatForwardXZ(car.qx, car.qy, car.qz, car.qw);
  // Ортогональный вектор в плоскости XZ (для симметричного прямоугольника знак не критичен)
  const rx = fz;
  const rz = -fx;
  return {
    cx: car.x,
    cz: car.z,
    fx,
    fz,
    rx,
    rz,
    hx: dim.width * 0.5,
    hz: dim.length * 0.5,
  };
}

function supportTangentRange(
  box: OrientedBox2D,
  dirX: number,
  dirZ: number,
  tanX: number,
  tanZ: number
): { avgN: number; minT: number; maxT: number; avgT: number } {
  let maxN = -Infinity;
  const cornersN: number[] = [];
  const cornersT: number[] = [];

  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const px = box.cx + box.fx * sz * box.hz + box.rx * sx * box.hx;
      const pz = box.cz + box.fz * sz * box.hz + box.rz * sx * box.hx;
      const pn = px * dirX + pz * dirZ;
      const pt = px * tanX + pz * tanZ;
      cornersN.push(pn);
      cornersT.push(pt);
      if (pn > maxN) maxN = pn;
    }
  }

  let minT = Infinity;
  let maxT = -Infinity;
  let sumN = 0;
  let sumT = 0;
  let count = 0;
  // Допуск 0.16 м объединяет два угла одной грани при касании борт-в-борт или бампер-в-дверь
  for (let i = 0; i < 4; i++) {
    if (maxN - cornersN[i] <= 0.16) {
      sumN += cornersN[i];
      sumT += cornersT[i];
      if (cornersT[i] < minT) minT = cornersT[i];
      if (cornersT[i] > maxT) maxT = cornersT[i];
      count++;
    }
  }
  return {
    avgN: count > 0 ? sumN / count : maxN,
    minT,
    maxT,
    avgT: count > 0 ? sumT / count : (cornersT[0] + cornersT[1] + cornersT[2] + cornersT[3]) * 0.25,
  };
}

/**
 * Точная проверка столкновения 2D ориентированных прямоугольников (OBB) методом SAT
 * по реальным длине и ширине кузова. Исключает «провал» бампера в середину двери при T-ударе.
 * Нормаль (nx, nz) направлена от B к A.
 */
export function resolveCarPairCollision(a: CarPairInput, b: CarPairInput): CarPairCollisionResult | null {
  const dimA = MP_VEHICLE_DIMS[a.vehicleId];
  const dimB = MP_VEHICLE_DIMS[b.vehicleId];

  // Проверка по высоте, чтобы машины на мосту и под мостом не сталкивались
  if (Math.abs(a.y - b.y) > Math.max(dimA.height, dimB.height) * 0.95 + 0.4) {
    return null;
  }

  // Быстрый предфильтр по диагоналям
  const diagA = Math.hypot(dimA.width * 0.5, dimA.length * 0.5);
  const diagB = Math.hypot(dimB.width * 0.5, dimB.length * 0.5);
  const cdx = a.x - b.x;
  const cdz = a.z - b.z;
  const maxBroad = diagA + diagB + 0.05;
  if (cdx * cdx + cdz * cdz > maxBroad * maxBroad) return null;

  const obbA = makeObb2D(a, dimA);
  const obbB = makeObb2D(b, dimB);

  const axesX = [obbA.fx, obbA.rx, obbB.fx, obbB.rx];
  const axesZ = [obbA.fz, obbA.rz, obbB.fz, obbB.rz];

  let minPen = Infinity;
  let bestNx = 1;
  let bestNz = 0;

  for (let i = 0; i < 4; i++) {
    const ax = axesX[i];
    const az = axesZ[i];
    const radA =
      obbA.hz * Math.abs(obbA.fx * ax + obbA.fz * az) +
      obbA.hx * Math.abs(obbA.rx * ax + obbA.rz * az);
    const radB =
      obbB.hz * Math.abs(obbB.fx * ax + obbB.fz * az) +
      obbB.hx * Math.abs(obbB.rx * ax + obbB.rz * az);
    const dist = cdx * ax + cdz * az;
    const pen = radA + radB - Math.abs(dist);
    if (pen <= 0) return null;
    if (pen < minPen) {
      minPen = pen;
      if (dist >= 0) {
        bestNx = ax;
        bestNz = az;
      } else {
        bestNx = -ax;
        bestNz = -az;
      }
    }
  }

  if (minPen <= 0.005 || !Number.isFinite(minPen)) return null;

  // Касательный вектор для определения точки контакта на пересекающейся грани
  const tx = -bestNz;
  const tz = bestNx;
  const supA = supportTangentRange(obbA, -bestNx, -bestNz, tx, tz);
  const supB = supportTangentRange(obbB, bestNx, bestNz, tx, tz);

  // Точка контакта берётся в центре пересечения граней (корректный момент разворота при T-ударе)
  const ovMinT = Math.max(supA.minT, supB.minT);
  const ovMaxT = Math.min(supA.maxT, supB.maxT);
  const contactT = ovMaxT >= ovMinT ? (ovMinT + ovMaxT) * 0.5 : (supA.avgT + supB.avgT) * 0.5;
  const contactN = (-(supA.avgN) + supB.avgN) * 0.5;
  const contactX = bestNx * contactN + tx * contactT;
  const contactZ = bestNz * contactN + tz * contactT;

  const invMA = 1 / dimA.massKg;
  const invMB = 1 / dimB.massKg;
  const invMSum = invMA + invMB;

  const pushA = Math.min(0.85, minPen * (invMA / invMSum) * 1.05);
  const pushB = Math.min(0.85, minPen * (invMB / invMSum) * 1.05);

  const rvx = a.vx - b.vx;
  const rvz = a.vz - b.vz;
  const vn = rvx * bestNx + rvz * bestNz;

  let dvAx = 0;
  let dvAz = 0;
  let dYawA = 0;
  let dvBx = 0;
  let dvBz = 0;
  let dYawB = 0;
  let impactSpeed = 0;

  if (vn < 0) {
    impactSpeed = -vn;
    const restitution = impactSpeed > 3.5 ? 0.36 : 0.12;
    const j = (-(1 + restitution) * vn) / invMSum;
    const jClamped = Math.min(j, 240000);

    dvAx = jClamped * invMA * bestNx;
    dvAz = jClamped * invMA * bestNz;
    dvBx = -jClamped * invMB * bestNx;
    dvBz = -jClamped * invMB * bestNz;

    // Трение при скользящем контакте бортов
    const vt = rvx * tx + rvz * tz;
    const jt = (-vt / invMSum) * 0.18;
    dvAx += jt * invMA * tx;
    dvAz += jt * invMA * tz;
    dvBx -= jt * invMB * tx;
    dvBz -= jt * invMB * tz;

    // Вращательный момент (r x J) вокруг оси Y в зависимости от плеча удара
    const inertiaA = Math.max(800, dimA.massKg * (dimA.length * dimA.length + dimA.width * dimA.width) * 0.1);
    const inertiaB = Math.max(800, dimB.massKg * (dimB.length * dimB.length + dimB.width * dimB.width) * 0.1);
    const rAx = contactX - a.x;
    const rAz = contactZ - a.z;
    const rBx = contactX - b.x;
    const rBz = contactZ - b.z;
    const torqueA = rAz * (jClamped * bestNx) - rAx * (jClamped * bestNz);
    const torqueB = rBz * (-jClamped * bestNx) - rBx * (-jClamped * bestNz);
    dYawA = Math.max(-2.6, Math.min(2.6, (torqueA / inertiaA) * 0.45));
    dYawB = Math.max(-2.6, Math.min(2.6, (torqueB / inertiaB) * 0.45));
  }

  return {
    hit: true,
    nx: bestNx,
    nz: bestNz,
    dvAx,
    dvAz,
    dYawA,
    dvBx,
    dvBz,
    dYawB,
    pushA,
    pushB,
    penetration: minPen,
    impactSpeed,
  };
}
