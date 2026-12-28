import type {
  CharacterAccessoryKind,
  CharacterHatKind,
  EngineStageId,
  DiffModeId,
  LightMode,
  TireCompoundId,
  UpgradeId,
  VehicleId,
  VehicleLiveryId,
  VehicleTuning,
} from '../game/types';
import type { WorldModeId } from '../game/worldSchema';

export const MP_MAX_PLAYERS = 10;
export const MP_DEFAULT_ROOM = 'taiga';
export const MP_TICK_HZ = 15;
export const MP_WS_PATH = '/ws';
export const MP_MAX_MSG_BYTES = 16384;
export const MP_COLLISION_COOLDOWN_MS = 110;
export const MP_CHAT_MAX_LEN = 160;
export const MP_CHAT_COOLDOWN_MS = 550;
export const MP_CHAT_HISTORY_LIMIT = 25;

export const MP_VALID_VEHICLES: readonly VehicleId[] = [
  'bicycle',
  'oka',
  'zaz968m',
  'zhiguli',
  'vaz2109',
  'vaz2104',
  'vaz2110',
  'gaz3110',
  'granta',
  'vesta_sw',
  'corolla',
  'mark2',
  'niva',
  'niva_travel',
  'buhanka',
  'uaz469',
  'patriot',
  'pickup',
  'ural4320',
  'kamaz4310',
  'sobol4x4',
  'gazelle_next',
  'transit',
  'sprinter',
  'gaz66',
  'zil130',
  'gazon_next',
  'maz5440',
  'kamaz5490',
  'volvo_fh',
  'scania_r',
  'kraz255b',
  'maz537',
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

export const MP_VALID_HATS: readonly CharacterHatKind[] = [
  'none',
  'cap',
  'beanie',
  'ushanka',
];

export const MP_VALID_ACCESSORIES: readonly CharacterAccessoryKind[] = [
  'none',
  'scarf',
  'sunglasses',
  'backpack',
];

export interface MpCharacterProfile {
  jacketColor: string;
  pantsColor: string;
  bootsColor?: string;
  hatKind: CharacterHatKind;
  accessoryKind?: CharacterAccessoryKind;
}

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
  bicycle: { length: 1.76, width: 0.56, height: 1.06, massKg: 92 },
  oka: { length: 3.2, width: 1.42, height: 1.32, massKg: 635 },
  zaz968m: { length: 3.76, width: 1.54, height: 1.3, massKg: 840 },
  zhiguli: { length: 4.13, width: 1.62, height: 1.44, massKg: 995 },
  vaz2109: { length: 4.01, width: 1.65, height: 1.3, massKg: 915 },
  vaz2104: { length: 4.12, width: 1.62, height: 1.34, massKg: 1020 },
  vaz2110: { length: 4.27, width: 1.68, height: 1.32, massKg: 1040 },
  gaz3110: { length: 4.87, width: 1.8, height: 1.34, massKg: 1420 },
  granta: { length: 4.27, width: 1.7, height: 1.36, massKg: 1075 },
  vesta_sw: { length: 4.41, width: 1.76, height: 1.4, massKg: 1280 },
  corolla: { length: 4.4, width: 1.75, height: 1.34, massKg: 1215 },
  mark2: { length: 4.75, width: 1.76, height: 1.32, massKg: 1410 },
  niva: { length: 3.74, width: 1.68, height: 1.64, massKg: 1210 },
  niva_travel: { length: 4.1, width: 1.8, height: 1.62, massKg: 1485 },
  buhanka: { length: 4.36, width: 1.94, height: 2.06, massKg: 2150 },
  uaz469: { length: 4.02, width: 1.78, height: 2.01, massKg: 1650 },
  patriot: { length: 4.78, width: 1.9, height: 1.9, massKg: 2125 },
  pickup: { length: 5.26, width: 1.86, height: 1.82, massKg: 2160 },
  ural4320: { length: 7.36, width: 2.5, height: 2.87, massKg: 8050 },
  kamaz4310: { length: 7.65, width: 2.5, height: 3.1, massKg: 8400 },
  sobol4x4: { length: 4.81, width: 2.03, height: 2.24, massKg: 2180 },
  gazelle_next: { length: 5.6, width: 2.08, height: 2.48, massKg: 2420 },
  transit: { length: 5.53, width: 2.06, height: 2.49, massKg: 2290 },
  sprinter: { length: 5.93, width: 2.04, height: 2.62, massKg: 2450 },
  gaz66: { length: 5.8, width: 2.32, height: 2.49, massKg: 3440 },
  zil130: { length: 6.67, width: 2.5, height: 2.4, massKg: 4300 },
  gazon_next: { length: 6.45, width: 2.34, height: 2.52, massKg: 4150 },
  maz5440: { length: 6.1, width: 2.5, height: 3.45, massKg: 7650 },
  kamaz5490: { length: 6.15, width: 2.5, height: 3.55, massKg: 7900 },
  volvo_fh: { length: 6.2, width: 2.52, height: 3.7, massKg: 8200 },
  scania_r: { length: 6.15, width: 2.52, height: 3.65, massKg: 8100 },
  kraz255b: { length: 8.64, width: 2.75, height: 2.94, massKg: 11950 },
  maz537: { length: 8.96, width: 2.88, height: 2.88, massKg: 21600 },
};

export interface MpPlayerProfile {
  id: string;
  name: string;
  vehicleId: VehicleId;
  color: string;
  livery?: VehicleLiveryId;
  upgrades: Record<UpgradeId, boolean>;
  tuning: VehicleTuning;
  character?: MpCharacterProfile;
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
  /** Кол-во закреплённых мест груза (0..15) для отображения у других игроков */
  cargoCount?: number;
  /** Индекс основного типа груза (0=crate, 1=jerrycan, 2=barrel, 3=generator) */
  cargoKindIdx?: number;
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
  /** ID игрока, чей клиент инициировал проверку столкновения (чтобы не дублировать ему импульс) */
  reportedBy?: string;
}

export interface MpTrafficStats {
  uptimeSec: number;
  bytesIn: number;
  bytesOut: number;
  totalBytes: number;
  msgsIn: number;
  msgsOut: number;
}

export interface MpChatMessage {
  id: string;
  playerId: string;
  name: string;
  color: string;
  text: string;
  ts: number;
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
    }
  | {
      type: 'chat';
      text: string;
    }
  | {
      type: 'collision:report';
      targetId: string;
      nx: number;
      nz: number;
      impactSpeed: number;
      penetration: number;
    };

export type ServerToClientMsg =
  | {
      type: 'welcome';
      playerId: string;
      room: MpRoomInfo;
      players: MpPlayerProfile[];
      states: MpCarState[];
      chatHistory?: MpChatMessage[];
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
      type: 'chat:msg';
      message: MpChatMessage;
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

/**
 * Компактный массив состояния (в ~8 раз меньше JSON-объекта с длинными ключами и float64):
 * [0..2]: x,y,z (см)
 * [3..6]: qx,qy,qz,qw (×1000)
 * [7..9]: vx,vy,vz (×10 м/с)
 * [10]: angVelY (×100)
 * [11]: speedKmh (целое)
 * [12]: steerAngle (×100)
 * [13]: rpm (÷10, целое)
 * [14]: gear (-1..6)
 * [15]: flags (1=braking, 2=reversing, 4=chains, 8=trailer, 16|32=lightMode)
 * [16..19]: wheelSprings (мм)
 * [20]: ageMs / 0 при отправке с клиента
 * [21..27]: опционально прицеп [tx,ty,tz (см), tqx,tqy,tqz,tqw (×1000)], только при flags & 8
 */
export type MpCompactState = number[];

export function packCompactState(s: Omit<MpCarState, 'id'>, ageMs = 0): MpCompactState {
  const cargoCount = Math.max(0, Math.min(15, Math.round(s.cargoCount ?? 0)));
  const hasCargo = cargoCount > 0;
  const flags =
    (s.braking ? 1 : 0) |
    (s.reversing ? 2 : 0) |
    (s.chainsEquipped ? 4 : 0) |
    (s.trailerAttached ? 8 : 0) |
    ((s.lightMode & 3) << 4) |
    (hasCargo ? 64 : 0);
  const sp = s.wheelSprings;
  const arr: number[] = [
    Math.round(s.x * 100),
    Math.round(s.y * 100),
    Math.round(s.z * 100),
    Math.round(s.qx * 1000),
    Math.round(s.qy * 1000),
    Math.round(s.qz * 1000),
    Math.round(s.qw * 1000),
    Math.round(s.vx * 10),
    Math.round(s.vy * 10),
    Math.round(s.vz * 10),
    Math.round(s.angVelY * 100),
    Math.round(s.speedKmh),
    Math.round(s.steerAngle * 100),
    Math.round(s.rpm * 0.1),
    Math.round(s.gear),
    flags,
    sp ? Math.round(sp[0] * 1000) : 330,
    sp ? Math.round(sp[1] * 1000) : 330,
    sp ? Math.round(sp[2] * 1000) : 330,
    sp ? Math.round(sp[3] * 1000) : 330,
    Math.max(0, Math.min(5000, Math.round(ageMs))),
  ];
  if (s.trailerAttached) {
    arr.push(
      Math.round(s.trailerX * 100),
      Math.round(s.trailerY * 100),
      Math.round(s.trailerZ * 100),
      Math.round(s.trailerQx * 1000),
      Math.round(s.trailerQy * 1000),
      Math.round(s.trailerQz * 1000),
      Math.round(s.trailerQw * 1000)
    );
  }
  if (hasCargo) {
    const kindBits = Math.max(0, Math.min(7, Math.round(s.cargoKindIdx ?? 0))) << 4;
    arr.push(cargoCount | kindBits);
  }
  return arr;
}

export function unpackCompactState(
  id: string,
  arr: unknown,
  serverTs: number
): MpCarState | null {
  if (!Array.isArray(arr) || arr.length < 21) return null;
  const x = clampNum(arr[0], -300000, 2500000, NaN) * 0.01;
  const y = clampNum(arr[1], -8000, 40000, NaN) * 0.01;
  const z = clampNum(arr[2], -350000, 350000, NaN) * 0.01;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;

  let qx = clampNum(arr[3], -1100, 1100, 0) * 0.001;
  let qy = clampNum(arr[4], -1100, 1100, 0) * 0.001;
  let qz = clampNum(arr[5], -1100, 1100, 0) * 0.001;
  let qw = clampNum(arr[6], -1100, 1100, 1) * 0.001;
  const qLen = Math.hypot(qx, qy, qz, qw);
  if (qLen < 1e-3) {
    qx = 0; qy = 0; qz = 0; qw = 1;
  } else {
    qx /= qLen; qy /= qLen; qz /= qLen; qw /= qLen;
  }

  const flags = Math.round(clampNum(arr[15], 0, 127, 0));
  const braking = (flags & 1) !== 0;
  const reversing = (flags & 2) !== 0;
  const chainsEquipped = (flags & 4) !== 0;
  const trailerAttached = (flags & 8) !== 0;
  const hasCargo = (flags & 64) !== 0;
  const lmRaw = (flags >> 4) & 3;
  const lightMode = (lmRaw >= 2 ? 2 : lmRaw >= 1 ? 1 : 0) as LightMode;

  let trailerX = x;
  let trailerY = y;
  let trailerZ = z;
  let trailerQx = 0;
  let trailerQy = 0;
  let trailerQz = 0;
  let trailerQw = 1;
  let cargoIdx = 21;
  if (trailerAttached && arr.length >= 28) {
    trailerX = clampNum(arr[21], -300000, 2500000, arr[0] as number) * 0.01;
    trailerY = clampNum(arr[22], -8000, 40000, arr[1] as number) * 0.01;
    trailerZ = clampNum(arr[23], -350000, 350000, arr[2] as number) * 0.01;
    trailerQx = clampNum(arr[24], -1100, 1100, 0) * 0.001;
    trailerQy = clampNum(arr[25], -1100, 1100, 0) * 0.001;
    trailerQz = clampNum(arr[26], -1100, 1100, 0) * 0.001;
    trailerQw = clampNum(arr[27], -1100, 1100, 1) * 0.001;
    const tqLen = Math.hypot(trailerQx, trailerQy, trailerQz, trailerQw);
    if (tqLen < 1e-3) {
      trailerQx = 0; trailerQy = 0; trailerQz = 0; trailerQw = 1;
    } else {
      trailerQx /= tqLen; trailerQy /= tqLen; trailerQz /= tqLen; trailerQw /= tqLen;
    }
    cargoIdx = 28;
  }

  let cargoCount = 0;
  let cargoKindIdx = 0;
  if (hasCargo && arr.length > cargoIdx) {
    const packedCargo = Math.round(clampNum(arr[cargoIdx], 0, 127, 0));
    cargoCount = packedCargo & 15;
    cargoKindIdx = (packedCargo >> 4) & 7;
  }

  const ageMs = clampNum(arr[20], 0, 5000, 0);

  return {
    id,
    x,
    y,
    z,
    qx,
    qy,
    qz,
    qw,
    vx: clampNum(arr[7], -900, 900, 0) * 0.1,
    vy: clampNum(arr[8], -600, 600, 0) * 0.1,
    vz: clampNum(arr[9], -900, 900, 0) * 0.1,
    angVelY: clampNum(arr[10], -1000, 1000, 0) * 0.01,
    speedKmh: clampNum(arr[11], -180, 260, 0),
    steerAngle: clampNum(arr[12], -110, 110, 0) * 0.01,
    rpm: clampNum(arr[13], 0, 1000, 90) * 10,
    gear: Math.round(clampNum(arr[14], -1, 6, 0)),
    braking,
    reversing,
    lightMode,
    chainsEquipped,
    trailerAttached,
    trailerX,
    trailerY,
    trailerZ,
    trailerQx,
    trailerQy,
    trailerQz,
    trailerQw,
    wheelSprings: [
      clampNum(arr[16], 0, 1500, 330) * 0.001,
      clampNum(arr[17], 0, 1500, 330) * 0.001,
      clampNum(arr[18], 0, 1500, 330) * 0.001,
      clampNum(arr[19], 0, 1500, 330) * 0.001,
    ],
    cargoCount,
    cargoKindIdx,
    t: Math.max(0, serverTs - ageMs),
  };
}

export function hasStateChanged(a: Omit<MpCarState, 'id'>, b: Omit<MpCarState, 'id'>): boolean {
  if (Math.abs(a.x - b.x) > 0.015 || Math.abs(a.y - b.y) > 0.015 || Math.abs(a.z - b.z) > 0.015) return true;
  if (
    Math.abs(a.qx - b.qx) > 0.004 ||
    Math.abs(a.qy - b.qy) > 0.004 ||
    Math.abs(a.qz - b.qz) > 0.004 ||
    Math.abs(a.qw - b.qw) > 0.004
  ) return true;
  if (Math.abs(a.steerAngle - b.steerAngle) > 0.02) return true;
  if (a.braking !== b.braking || a.reversing !== b.reversing || a.lightMode !== b.lightMode) return true;
  if (a.chainsEquipped !== b.chainsEquipped || a.trailerAttached !== b.trailerAttached || a.gear !== b.gear) return true;
  if ((a.cargoCount ?? 0) !== (b.cargoCount ?? 0) || (a.cargoKindIdx ?? 0) !== (b.cargoKindIdx ?? 0)) return true;
  if (a.trailerAttached && (Math.abs(a.trailerX - b.trailerX) > 0.02 || Math.abs(a.trailerZ - b.trailerZ) > 0.02)) return true;
  return false;
}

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

export function sanitizeChatText(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001F\u007F<>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MP_CHAT_MAX_LEN);
}

export function sanitizeColor(raw: unknown, fallback = '#b91c1c'): string {
  if (typeof raw !== 'string') return fallback;
  const c = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
}

export function sanitizeHatKind(
  raw: unknown,
  fallback: CharacterHatKind = 'beanie'
): CharacterHatKind {
  if (typeof raw === 'string' && (MP_VALID_HATS as readonly string[]).includes(raw)) {
    return raw as CharacterHatKind;
  }
  return fallback;
}

export function sanitizeAccessoryKind(
  raw: unknown,
  fallback: CharacterAccessoryKind = 'none'
): CharacterAccessoryKind {
  if (typeof raw === 'string' && (MP_VALID_ACCESSORIES as readonly string[]).includes(raw)) {
    return raw as CharacterAccessoryKind;
  }
  return fallback;
}

export function sanitizeCharacterProfile(raw: unknown): MpCharacterProfile {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  return {
    jacketColor: sanitizeColor(src.jacketColor, '#2f5d8a'),
    pantsColor: sanitizeColor(src.pantsColor, '#242c38'),
    bootsColor: sanitizeColor(src.bootsColor, '#181b20'),
    hatKind: sanitizeHatKind(src.hatKind, 'beanie'),
    accessoryKind: sanitizeAccessoryKind(src.accessoryKind, 'none'),
  };
}

export function sanitizeLiveryId(raw: unknown): VehicleLiveryId {
  return raw === 'taxi' || raw === 'delivery' || raw === 'service' ? raw : 'stock';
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
