import {
  CARGO_SIZE_RANK,
  CARGO_TEMPLATES,
  VEHICLE_CARGO_LIMITS,
  WORLD_LOCATIONS,
  getDefaultCargoZonesForVehicle,
  getZoneLimit,
} from './constants';
import type {
  CargoKind,
  CargoMountZone,
  VehicleId,
} from './types';
import { RUSSIA_CORRIDOR_MANIFEST, type WorldModeId } from './worldSchema';

export interface JobEndpoint {
  id: string;
  name: string;
  shortName: string;
  kind: string;
  x: number;
  z: number;
  radiusM: number;
  worldMode: WorldModeId;
}

export type JobDifficulty = 'easy' | 'medium' | 'hard';

export type SpecialMissionKind =
  | 'taxi'
  | 'tow_assist'
  | 'fragile_express'
  | 'trailer_challenge';

export interface DeliveryJobOffer {
  id: string;
  title: string;
  fromId: string;
  fromName: string;
  fromX: number;
  fromZ: number;
  toId: string;
  toName: string;
  toX: number;
  toZ: number;
  distanceKm: number;
  cargoItems: CargoKind[];
  totalMassKg: number;
  requiresTrailer: boolean;
  recommendedZone: CargoMountZone;
  basePayRub: number;
  speedBonusRub: number;
  integrityBonusRub: number;
  baseXp: number;
  parTimeSec: number;
  difficulty: JobDifficulty;
  worldMode: WorldModeId;
  /** Спецмиссия (шаг 27). Если не задано — обычный грузовой заказ. */
  missionKind?: SpecialMissionKind;
  missionNote?: string;
  /** Множитель штрафа за повреждение груза (например 1.6 для хрупкой доставки). */
  integritySensitivity?: number;
  /** Бонус за езду с ливреей такси (+20%). */
  taxiLiveryBonus?: boolean;
}

export interface ActiveDeliveryJob {
  offer: DeliveryJobOffer;
  stage: 'pickup' | 'deliver';
  elapsedSec: number;
  cargoIds: number[];
  lastIntegrityPct: number;
  attachedCount: number;
  /** Число сильных ударов за время выполнения миссии (для такси и хрупких доставок). */
  hardImpacts?: number;
}

export interface JobPayoutResult {
  jobTitle: string;
  fromName: string;
  toName: string;
  basePayRub: number;
  integrityBonusRub: number;
  speedBonusRub: number;
  damagePenaltyRub: number;
  lostPenaltyRub: number;
  totalPayRub: number;
  xpEarned: number;
  deliveredCount: number;
  expectedCount: number;
  avgIntegrityPct: number;
  elapsedSec: number;
  parTimeSec: number;
  onTime: boolean;
  leveledUp: boolean;
  newLevel: number;
}

/** Детерминированный LCG для предсказуемых тестов и генерации списка заказов. */
function makeRng(seed: number): () => number {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function shortenPoiName(name: string): string {
  return name
    .replace('Придорожный мотель ', 'Мотель ')
    .replace('Автовокзал ', 'Вокзал ')
    .replace(' (Гараж)', '')
    .replace(' на выезде из Москвы', ' (Москва)')
    .replace('«', '')
    .replace('»', '');
}

export function getJobEndpoints(worldMode: WorldModeId): JobEndpoint[] {
  if (worldMode === 'russia_corridor') {
    return RUSSIA_CORRIDOR_MANIFEST.pois.map((poi) => {
      // Используем смещение парковки, чтобы точка погрузки/выгрузки лежала на проезжей площадке.
      const ox = poi.parkingOffset?.x ?? 0;
      const oz = poi.parkingOffset?.z ?? 0;
      return {
        id: poi.id,
        name: poi.name,
        shortName: shortenPoiName(poi.name),
        kind: poi.kind,
        x: poi.x + ox,
        z: poi.z + oz,
        radiusM: Math.max(22, Math.min(48, poi.radiusM * 0.85)),
        worldMode: 'russia_corridor',
      };
    });
  }

  return WORLD_LOCATIONS.map((loc) => ({
    id: loc.id,
    name: loc.name,
    shortName: loc.shortName,
    kind: loc.id === 'sawmill' ? 'garage' : 'location',
    x: loc.x,
    z: loc.z,
    radiusM: Math.max(20, loc.radius * 0.9),
    worldMode: 'polygon_taiga',
  }));
}

export function getJobEndpointById(
  worldMode: WorldModeId,
  id: string
): JobEndpoint | null {
  const list = getJobEndpoints(worldMode);
  return list.find((e) => e.id === id) ?? null;
}

export function formatCargoListSummary(items: CargoKind[]): string {
  const counts = new Map<CargoKind, number>();
  for (const k of items) {
    counts.set(k, (counts.get(k) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([kind, cnt]) => {
      const label = CARGO_TEMPLATES[kind].label;
      return cnt > 1 ? `${cnt}× ${label}` : label;
    })
    .join(', ');
}

/**
 * Проверяет, поместится ли набор грузов в выбранную машину (с учётом прицепа при наличии).
 */
export function canVehicleFitCargoSet(
  vehicleId: VehicleId,
  items: CargoKind[],
  trailerAttached: boolean
): boolean {
  const vLimit = VEHICLE_CARGO_LIMITS[vehicleId];
  const zones = getDefaultCargoZonesForVehicle(vehicleId, trailerAttached);
  const slotLeft = new Map<CargoMountZone, number>();
  const massLeft = new Map<CargoMountZone, number>();
  const maxSizeMap = new Map<CargoMountZone, number>();

  for (const z of zones) {
    const zLim = getZoneLimit(vehicleId, z);
    if (!zLim) continue;
    slotLeft.set(z, zLim.maxSlots);
    massLeft.set(z, zLim.maxWeightKg);
    maxSizeMap.set(z, CARGO_SIZE_RANK[zLim.maxSize]);
  }

  let vehiclePayloadLeft = vLimit.maxPayloadKg;
  // Сначала размещаем самые крупные и тяжёлые предметы.
  const sorted = [...items].sort((a, b) => {
    const sa = CARGO_SIZE_RANK[CARGO_TEMPLATES[a].size];
    const sb = CARGO_SIZE_RANK[CARGO_TEMPLATES[b].size];
    if (sb !== sa) return sb - sa;
    return CARGO_TEMPLATES[b].massKg - CARGO_TEMPLATES[a].massKg;
  });

  for (const kind of sorted) {
    const tpl = CARGO_TEMPLATES[kind];
    const sizeRank = CARGO_SIZE_RANK[tpl.size];
    let placed = false;
    for (const z of zones) {
      const slots = slotLeft.get(z) ?? 0;
      const mass = massLeft.get(z) ?? 0;
      const maxS = maxSizeMap.get(z) ?? -1;
      if (slots <= 0 || sizeRank > maxS || mass < tpl.massKg) continue;
      if (z !== 'trailer' && vehiclePayloadLeft < tpl.massKg) continue;
      slotLeft.set(z, slots - 1);
      massLeft.set(z, mass - tpl.massKg);
      if (z !== 'trailer') vehiclePayloadLeft -= tpl.massKg;
      placed = true;
      break;
    }
    if (!placed) return false;
  }
  return true;
}

const JOB_TITLES: Record<CargoKind, string[]> = {
  parcel: ['Срочная посылка', 'Заказ интернет-магазина', 'Коробки с инструментом', 'Почта и документы'],
  jerrycan: ['Запас топлива', 'Канистры с маслом', 'Снабжение ГСМ'],
  crate: ['Ящики запчастей', 'Ремкомплект для СТО', 'Хозтовары со склада'],
  barrel: ['Бочка солярки', 'Смазочные материалы', 'Бочка антифриза'],
  generator: ['Доставка генератора', 'Оборудование для объекта', 'Электростанция'],
};

function buildJobOffer(
  from: JobEndpoint,
  to: JobEndpoint,
  cargoItems: CargoKind[],
  vehicleId: VehicleId,
  worldMode: WorldModeId,
  rng: () => number,
  idx: number
): DeliveryJobOffer {
  const distM = Math.hypot(to.x - from.x, to.z - from.z);
  const distanceKm = Math.max(0.25, Math.round((distM / 1000) * 100) / 100);
  const totalMassKg = cargoItems.reduce((s, k) => s + CARGO_TEMPLATES[k].massKg, 0);
  const fitsWithoutTrailer = canVehicleFitCargoSet(vehicleId, cargoItems, false);
  const requiresTrailer = !fitsWithoutTrailer;
  const primaryKind = cargoItems[0];
  const titles = JOB_TITLES[primaryKind];
  const title = titles[Math.floor(rng() * titles.length)];

  const recommendedZone: CargoMountZone = requiresTrailer
    ? 'trailer'
    : getDefaultCargoZonesForVehicle(vehicleId, false)[0] ?? 'trunk';

  const difficulty: JobDifficulty =
    requiresTrailer || distanceKm >= 8 || totalMassKg >= 120
      ? 'hard'
      : distanceKm >= 2.2 || totalMassKg >= 55
      ? 'medium'
      : 'easy';

  // Приближённые к реальным рублёвые расценки за доставку (с учётом дистанции, массы и сложности).
  const perKmRate = difficulty === 'hard' ? 880 : difficulty === 'medium' ? 680 : 540;
  const massFactor = totalMassKg * 4.5;
  const basePayRub = Math.max(
    180,
    Math.round((140 + distanceKm * perKmRate + massFactor + (requiresTrailer ? 450 : 0)) / 10) * 10
  );
  const speedBonusRub = Math.max(50, Math.round((basePayRub * 0.22) / 10) * 10);
  const integrityBonusRub = Math.max(50, Math.round((basePayRub * 0.25) / 10) * 10);

  // Оценка эталонного времени: средняя ~48 км/ч на коротких/средних и ~68 км/ч на дальних + запас.
  const avgSpeedKmh = distanceKm > 4 ? 66 : distanceKm > 1.2 ? 48 : 34;
  const parTimeSec = Math.max(
    55,
    Math.round((distanceKm / (avgSpeedKmh / 3600)) * 1.18 + 25)
  );

  const baseXp = Math.max(
    45,
    Math.round(35 + distanceKm * 32 + totalMassKg * 0.65 + (requiresTrailer ? 40 : 0))
  );

  return {
    id: `job_${worldMode}_${idx}_${from.id}_${to.id}_${Math.floor(rng() * 9999)}`,
    title,
    fromId: from.id,
    fromName: from.shortName,
    fromX: from.x,
    fromZ: from.z,
    toId: to.id,
    toName: to.shortName,
    toX: to.x,
    toZ: to.z,
    distanceKm,
    cargoItems,
    totalMassKg,
    requiresTrailer,
    recommendedZone,
    basePayRub,
    speedBonusRub,
    integrityBonusRub,
    baseXp,
    parTimeSec,
    difficulty,
    worldMode,
  };
}

/**
 * Генерирует 6 сбалансированных заказов вокруг текущего положения игрока:
 * - 2 коротких (легко начать на Жигули без прицепа)
 * - 2 средних (коробки/канистры/ящики)
 * - 2 дальних/тяжёлых (часть требует прицеп Y за повышенную оплату)
 */
export function generateJobOffers(
  worldMode: WorldModeId,
  playerX: number,
  playerZ: number,
  vehicleId: VehicleId,
  trailerAttached: boolean,
  seed: number
): DeliveryJobOffer[] {
  const endpoints = getJobEndpoints(worldMode);
  if (endpoints.length < 2) return [];
  const rng = makeRng(seed);

  const byDistToPlayer = [...endpoints].sort(
    (a, b) =>
      Math.hypot(a.x - playerX, a.z - playerZ) - Math.hypot(b.x - playerX, b.z - playerZ)
  );
  // Ближайшие 3 точки — удобная стартовая погрузка.
  const nearbyPool = byDistToPlayer.slice(0, Math.min(3, byDistToPlayer.length));

  const pickPair = (
    maxDistM: number,
    minDistM: number,
    preferNearOrigin: boolean
  ): [JobEndpoint, JobEndpoint] => {
    const from = preferNearOrigin
      ? nearbyPool[Math.floor(rng() * nearbyPool.length)]
      : endpoints[Math.floor(rng() * endpoints.length)];
    const candidates = endpoints.filter((e) => {
      if (e.id === from.id) return false;
      const d = Math.hypot(e.x - from.x, e.z - from.z);
      return d >= minDistM && d <= maxDistM;
    });
    if (candidates.length > 0) {
      return [from, candidates[Math.floor(rng() * candidates.length)]];
    }
    const others = endpoints.filter((e) => e.id !== from.id);
    others.sort(
      (a, b) =>
        Math.hypot(a.x - from.x, a.z - from.z) - Math.hypot(b.x - from.x, b.z - from.z)
    );
    const pickIdx = maxDistM < 5000 ? 0 : others.length - 1;
    return [from, others[Math.max(0, Math.min(others.length - 1, pickIdx))]];
  };

  const isCorridor = worldMode === 'russia_corridor';
  const offers: DeliveryJobOffer[] = [];

  // 2 коротких заказа (мелкий груз, всегда влезает без прицепа)
  const easyPairs: Array<[JobEndpoint, JobEndpoint]> = [
    pickPair(isCorridor ? 2600 : 180, isCorridor ? 180 : 40, true),
    pickPair(isCorridor ? 3400 : 280, isCorridor ? 250 : 60, true),
  ];
  const easyCargos: CargoKind[][] =
    vehicleId === 'bicycle'
      ? [['parcel'], ['parcel', 'parcel']]
      : [['parcel', 'parcel'], ['parcel', 'jerrycan']];
  for (let i = 0; i < 2; i++) {
    offers.push(
      buildJobOffer(easyPairs[i][0], easyPairs[i][1], easyCargos[i], vehicleId, worldMode, rng, i)
    );
  }

  // 2 средних заказа
  const medPairs: Array<[JobEndpoint, JobEndpoint]> = [
    pickPair(isCorridor ? 7200 : 450, isCorridor ? 1500 : 100, true),
    pickPair(isCorridor ? 9500 : 520, isCorridor ? 2000 : 120, false),
  ];
  const medCargos: CargoKind[][] = [
    ['crate', 'parcel'],
    ['crate', 'jerrycan', 'parcel'],
  ];
  for (let i = 0; i < 2; i++) {
    const items: CargoKind[] = canVehicleFitCargoSet(vehicleId, medCargos[i], trailerAttached)
      ? medCargos[i]
      : ['crate'];
    offers.push(
      buildJobOffer(medPairs[i][0], medPairs[i][1], items, vehicleId, worldMode, rng, i + 2)
    );
  }

  // 2 дальних / тяжёлых заказа (второй часто требует прицеп на легковых)
  const hardPairs: Array<[JobEndpoint, JobEndpoint]> = [
    pickPair(isCorridor ? 22000 : 700, isCorridor ? 5000 : 160, true),
    pickPair(isCorridor ? 25000 : 700, isCorridor ? 7500 : 180, false),
  ];
  const hardCargos: CargoKind[][] = [
    ['crate', 'crate', 'jerrycan'],
    ['generator', 'barrel'],
  ];
  for (let i = 0; i < 2; i++) {
    offers.push(
      buildJobOffer(hardPairs[i][0], hardPairs[i][1], hardCargos[i], vehicleId, worldMode, rng, i + 4)
    );
  }

  return offers;
}

export function calculateJobPayout(
  offer: DeliveryJobOffer,
  deliveredIntegrities01: number[],
  elapsedSec: number
): Omit<JobPayoutResult, 'leveledUp' | 'newLevel'> {
  const expectedCount = Math.max(1, offer.cargoItems.length);
  const deliveredCount = Math.min(expectedCount, deliveredIntegrities01.length);
  const missingCount = expectedCount - deliveredCount;
  const deliveryRatio = deliveredCount / expectedCount;

  const avgIntegrity01 =
    deliveredCount > 0
      ? deliveredIntegrities01.reduce((s, v) => s + Math.max(0, Math.min(1, v)), 0) /
        deliveredCount
      : 0;
  const avgIntegrityPct = Math.round(avgIntegrity01 * 100);

  const scaledBase = Math.round(offer.basePayRub * deliveryRatio);
  const lostPenaltyRub = Math.round(missingCount * (offer.basePayRub / expectedCount) * 0.35);

  const onTime = deliveredCount > 0 && elapsedSec <= offer.parTimeSec;
  const speedBonusRub = onTime ? Math.round(offer.speedBonusRub * deliveryRatio) : 0;

  let integrityBonusRub = 0;
  if (deliveredCount > 0 && avgIntegrity01 >= 0.72) {
    const t = Math.min(1, (avgIntegrity01 - 0.72) / 0.26);
    integrityBonusRub = Math.round(offer.integrityBonusRub * t * deliveryRatio);
  }

  const damagePenaltyRub =
    deliveredCount > 0 && avgIntegrity01 < 0.85
      ? Math.round(offer.basePayRub * (0.85 - avgIntegrity01) * 0.65 * deliveryRatio)
      : 0;

  const totalPayRub = Math.max(
    0,
    scaledBase + speedBonusRub + integrityBonusRub - damagePenaltyRub - lostPenaltyRub
  );

  const xpEarned = Math.max(
    deliveredCount > 0 ? 15 : 0,
    Math.round(
      offer.baseXp *
        deliveryRatio *
        (0.65 + 0.35 * avgIntegrity01) *
        (onTime ? 1.2 : 1.0)
    )
  );

  return {
    jobTitle: offer.title,
    fromName: offer.fromName,
    toName: offer.toName,
    basePayRub: scaledBase,
    integrityBonusRub,
    speedBonusRub,
    damagePenaltyRub,
    lostPenaltyRub,
    totalPayRub,
    xpEarned,
    deliveredCount,
    expectedCount,
    avgIntegrityPct,
    elapsedSec: Math.round(elapsedSec),
    parTimeSec: offer.parTimeSec,
    onTime,
  };
}
