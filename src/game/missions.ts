import { CARGO_TEMPLATES, VEHICLE_CATALOG } from './constants';
import {
  calculateJobPayout,
  getJobEndpoints,
  type DeliveryJobOffer,
  type JobEndpoint,
  type JobPayoutResult,
  type SpecialMissionKind,
} from './jobs';
import type { CargoKind, VehicleId, VehicleLiveryId } from './types';
import type { WorldModeId } from './worldSchema';

export interface MissionKindMeta {
  label: string;
  badgeCls: string;
  beaconHex: number;
  shortDesc: string;
}

export const MISSION_KIND_META: Record<SpecialMissionKind, MissionKindMeta> = {
  taxi: {
    label: 'Такси',
    badgeCls: 'border-yellow-400/45 bg-yellow-500/15 text-yellow-200',
    beaconHex: 0xfacc15,
    shortDesc: 'Перевозка пассажира без груза. Аккуратная езда и ливрея такси дают +20%.',
  },
  tow_assist: {
    label: 'Техпомощь',
    badgeCls: 'border-orange-400/45 bg-orange-500/15 text-orange-200',
    beaconHex: 0xf97316,
    shortDesc: 'Срочный подвоз топлива и инструмента заглохшему водителю на трассе.',
  },
  fragile_express: {
    label: 'Хрупкое',
    badgeCls: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
    beaconHex: 0x38bdf8,
    shortDesc: 'Высокая оплата и жёсткие сроки. Удар бьёт по выплате сильнее обычного.',
  },
  trailer_challenge: {
    label: 'Прицеп',
    badgeCls: 'border-amber-400/45 bg-amber-500/15 text-amber-200',
    beaconHex: 0xf59e0b,
    shortDesc: 'Крупногабаритный рейс с обязательным прицепом (Y) и максимальным XP.',
  },
};

function makeRng(seed: number): () => number {
  let s = (Math.floor(seed) >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

const TAXI_TITLES = [
  'Пассажир с вокзала до мотеля',
  'Срочный трансфер к АЗС',
  'Вечерняя поездка в город',
  'Клиент опаздывает на смену',
];

const TOW_TITLES = [
  'Помощь на трассе: пустой бак',
  'Техпомощь заглохшему авто',
  'Выезд к сломанному грузовику',
];

const FRAGILE_TITLES = [
  'Хрупкая оптика и приборы',
  'Срочная аптечная поставка',
  'Стеклянные приборы для СТО',
];

const TRAILER_TITLES = [
  'Спецрейс с прицепом: генератор',
  'Снабжение базы в 2 оси',
  'Челлендж с тяжёлым прицепом',
];

function pickPoiPair(
  endpoints: JobEndpoint[],
  playerX: number,
  playerZ: number,
  preferKinds: string[],
  minDistM: number,
  maxDistM: number,
  rng: () => number
): [JobEndpoint, JobEndpoint] {
  const near = [...endpoints].sort(
    (a, b) =>
      Math.hypot(a.x - playerX, a.z - playerZ) - Math.hypot(b.x - playerX, b.z - playerZ)
  );
  const preferredNear = near.filter((e) => preferKinds.includes(e.kind)).slice(0, 4);
  const fromPool = preferredNear.length > 0 ? preferredNear : near.slice(0, Math.min(4, near.length));
  const from = fromPool[Math.floor(rng() * fromPool.length)];

  let candidates = endpoints.filter((e) => {
    if (e.id === from.id) return false;
    const d = Math.hypot(e.x - from.x, e.z - from.z);
    return d >= minDistM && d <= maxDistM;
  });
  if (candidates.length === 0) {
    candidates = endpoints.filter((e) => e.id !== from.id);
  }
  const preferredTo = candidates.filter((e) => preferKinds.includes(e.kind));
  const toPool = preferredTo.length > 0 ? preferredTo : candidates;
  const to = toPool[Math.floor(rng() * toPool.length)];
  return [from, to];
}

function makeMissionBase(
  kind: SpecialMissionKind,
  title: string,
  from: JobEndpoint,
  to: JobEndpoint,
  cargoItems: CargoKind[],
  worldMode: WorldModeId,
  idx: number,
  rng: () => number,
  opts: {
    requiresTrailer: boolean;
    basePayRub: number;
    speedBonusRub: number;
    integrityBonusRub: number;
    baseXp: number;
    parTimeSec: number;
    difficulty: DeliveryJobOffer['difficulty'];
    missionNote: string;
    integritySensitivity?: number;
    taxiLiveryBonus?: boolean;
  }
): DeliveryJobOffer {
  const distM = Math.hypot(to.x - from.x, to.z - from.z);
  const distanceKm = Math.max(0.25, Math.round((distM / 1000) * 100) / 100);
  const totalMassKg = cargoItems.reduce((s, k) => s + CARGO_TEMPLATES[k].massKg, 0);

  return {
    id: `msn_${kind}_${worldMode}_${idx}_${from.id}_${to.id}_${Math.floor(rng() * 9999)}`,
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
    requiresTrailer: opts.requiresTrailer,
    recommendedZone: opts.requiresTrailer ? 'trailer' : 'cabin_seat',
    basePayRub: opts.basePayRub,
    speedBonusRub: opts.speedBonusRub,
    integrityBonusRub: opts.integrityBonusRub,
    baseXp: opts.baseXp,
    parTimeSec: opts.parTimeSec,
    difficulty: opts.difficulty,
    worldMode,
    missionKind: kind,
    missionNote: opts.missionNote,
    integritySensitivity: opts.integritySensitivity,
    taxiLiveryBonus: opts.taxiLiveryBonus,
  };
}

/**
 * Генерирует 4 отдельные интерактивные миссии на POI (такси, техпомощь, хрупкий экспресс, челлендж с прицепом).
 * На велосипеде выдаётся облегчённый курьерский хрупкий заказ.
 */
export function generateSpecialMissions(
  worldMode: WorldModeId,
  playerX: number,
  playerZ: number,
  vehicleId: VehicleId,
  livery: VehicleLiveryId,
  seed: number
): DeliveryJobOffer[] {
  const endpoints = getJobEndpoints(worldMode);
  if (endpoints.length < 2) return [];
  const rng = makeRng(seed ^ 0x4f1bbcdc);
  const isCorridor = worldMode === 'russia_corridor';
  const out: DeliveryJobOffer[] = [];

  // 1) Хрупкая срочная доставка (доступна на всём транспорте, включая велосипед)
  {
    const [from, to] = pickPoiPair(
      endpoints,
      playerX,
      playerZ,
      ['cafe', 'hotel', 'garage', 'location'],
      isCorridor ? 450 : 50,
      isCorridor ? 4200 : 280,
      rng
    );
    const distKm = Math.max(0.25, Math.hypot(to.x - from.x, to.z - from.z) / 1000);
    const items: CargoKind[] = vehicleId === 'bicycle' ? ['parcel'] : ['parcel', 'parcel'];
    const basePay = Math.max(380, Math.round((260 + distKm * 780) / 10) * 10);
    out.push(
      makeMissionBase(
        'fragile_express',
        FRAGILE_TITLES[Math.floor(rng() * FRAGILE_TITLES.length)],
        from,
        to,
        items,
        worldMode,
        0,
        rng,
        {
          requiresTrailer: false,
          basePayRub: basePay,
          speedBonusRub: Math.round((basePay * 0.32) / 10) * 10,
          integrityBonusRub: Math.round((basePay * 0.42) / 10) * 10,
          baseXp: Math.round(70 + distKm * 45),
          parTimeSec: Math.max(50, Math.round((distKm / (54 / 3600)) * 1.08 + 20)),
          difficulty: 'medium',
          missionNote: 'Удары бьют по выплате в 1.6× сильнее. Везите мягко и быстро.',
          integritySensitivity: 1.6,
        }
      )
    );
  }

  if (vehicleId === 'bicycle') {
    return out;
  }

  // 2) Такси-вызов (без груза, бонус +20% за ливрею такси)
  {
    const [from, to] = pickPoiPair(
      endpoints,
      playerX,
      playerZ,
      ['hotel', 'station', 'cafe', 'gas_station', 'location'],
      isCorridor ? 300 : 50,
      isCorridor ? 3600 : 260,
      rng
    );
    const distKm = Math.max(0.25, Math.hypot(to.x - from.x, to.z - from.z) / 1000);
    const eligible = VEHICLE_CATALOG[vehicleId].isTaxiEligible;
    const basePay = Math.max(340, Math.round((220 + distKm * 690) / 10) * 10);
    const hasTaxiBonus = eligible && livery === 'taxi';
    out.push(
      makeMissionBase(
        'taxi',
        TAXI_TITLES[Math.floor(rng() * TAXI_TITLES.length)],
        from,
        to,
        [],
        worldMode,
        1,
        rng,
        {
          requiresTrailer: false,
          basePayRub: basePay,
          speedBonusRub: Math.round((basePay * 0.35) / 10) * 10,
          integrityBonusRub: Math.round((basePay * 0.28) / 10) * 10,
          baseXp: Math.round(55 + distKm * 38),
          parTimeSec: Math.max(45, Math.round((distKm / (58 / 3600)) * 1.12 + 18)),
          difficulty: 'easy',
          missionNote: hasTaxiBonus
            ? 'Активна ливрея такси: +20% к итоговой оплате!'
            : eligible
            ? 'Без груза: ливрея «Такси» в гараже даст +20% к выплате.'
            : 'Пассажир в салоне: избегайте жёстких ударов ради бонуса комфорта.',
          taxiLiveryBonus: true,
        }
      )
    );
  }

  // 3) Техпомощь / буксировка (топливо + инструмент)
  {
    const [from, to] = pickPoiPair(
      endpoints,
      playerX,
      playerZ,
      ['gas_station', 'garage', 'hotel', 'location'],
      isCorridor ? 900 : 90,
      isCorridor ? 8000 : 420,
      rng
    );
    const distKm = Math.max(0.4, Math.hypot(to.x - from.x, to.z - from.z) / 1000);
    const items: CargoKind[] = ['jerrycan', 'crate'];
    const basePay = Math.max(580, Math.round((380 + distKm * 860) / 10) * 10);
    out.push(
      makeMissionBase(
        'tow_assist',
        TOW_TITLES[Math.floor(rng() * TOW_TITLES.length)],
        from,
        to,
        items,
        worldMode,
        2,
        rng,
        {
          requiresTrailer: false,
          basePayRub: basePay,
          speedBonusRub: Math.round((basePay * 0.28) / 10) * 10,
          integrityBonusRub: Math.round((basePay * 0.24) / 10) * 10,
          baseXp: Math.round(95 + distKm * 52),
          parTimeSec: Math.max(70, Math.round((distKm / (56 / 3600)) * 1.18 + 25)),
          difficulty: 'medium',
          missionNote: 'Подвезите канистру и ремкомплект водителю. Повышенный XP.',
        }
      )
    );
  }

  // 4) Челлендж с прицепом (обязательно требуется прицеп Y)
  {
    const [from, to] = pickPoiPair(
      endpoints,
      playerX,
      playerZ,
      ['garage', 'gas_station', 'hotel', 'location'],
      isCorridor ? 2400 : 140,
      isCorridor ? 16000 : 620,
      rng
    );
    const distKm = Math.max(0.6, Math.hypot(to.x - from.x, to.z - from.z) / 1000);
    const items: CargoKind[] = ['generator', 'crate', 'barrel'];
    const basePay = Math.max(1250, Math.round((780 + distKm * 1120) / 10) * 10);
    out.push(
      makeMissionBase(
        'trailer_challenge',
        TRAILER_TITLES[Math.floor(rng() * TRAILER_TITLES.length)],
        from,
        to,
        items,
        worldMode,
        3,
        rng,
        {
          requiresTrailer: true,
          basePayRub: basePay,
          speedBonusRub: Math.round((basePay * 0.25) / 10) * 10,
          integrityBonusRub: Math.round((basePay * 0.3) / 10) * 10,
          baseXp: Math.round(160 + distKm * 68),
          parTimeSec: Math.max(95, Math.round((distKm / (48 / 3600)) * 1.24 + 35)),
          difficulty: 'hard',
          missionNote: 'Тяжёлый автопоезд: обязателен прицеп (Y), максимальный доход и XP.',
          integritySensitivity: 1.25,
        }
      )
    );
  }

  return out;
}

/** Расчёт выплаты с учётом спецправил миссий (пассажирское такси, комфорт, хрупкость, ливрея). */
export function calculateMissionPayout(
  offer: DeliveryJobOffer,
  deliveredIntegrities01: number[],
  elapsedSec: number,
  hardImpacts: number,
  activeLivery: VehicleLiveryId
): Omit<JobPayoutResult, 'leveledUp' | 'newLevel'> {
  if (offer.missionKind === 'taxi') {
    const safeHits = Math.max(0, Math.floor(hardImpacts));
    const comfort01 = Math.max(0.2, 1 - safeHits * 0.18);
    const onTime = elapsedSec <= offer.parTimeSec;
    const liveryMult = offer.taxiLiveryBonus && activeLivery === 'taxi' ? 1.2 : 1.0;

    const basePayRub = Math.round(offer.basePayRub * liveryMult);
    const speedBonusRub = onTime ? Math.round(offer.speedBonusRub * liveryMult) : 0;
    const integrityBonusRub =
      safeHits === 0 ? Math.round(offer.integrityBonusRub * liveryMult) : 0;
    const damagePenaltyRub =
      safeHits > 0 ? Math.round(Math.min(basePayRub * 0.45, safeHits * basePayRub * 0.1)) : 0;
    const totalPayRub = Math.max(0, basePayRub + speedBonusRub + integrityBonusRub - damagePenaltyRub);
    const xpEarned = Math.max(
      25,
      Math.round(offer.baseXp * (0.7 + 0.3 * comfort01) * (onTime ? 1.2 : 1.0) * (liveryMult > 1 ? 1.1 : 1.0))
    );

    return {
      jobTitle: offer.title,
      fromName: offer.fromName,
      toName: offer.toName,
      basePayRub,
      integrityBonusRub,
      speedBonusRub,
      damagePenaltyRub,
      lostPenaltyRub: 0,
      totalPayRub,
      xpEarned,
      deliveredCount: 1,
      expectedCount: 1,
      avgIntegrityPct: Math.round(comfort01 * 100),
      elapsedSec: Math.round(elapsedSec),
      parTimeSec: offer.parTimeSec,
      onTime,
    };
  }

  const core = calculateJobPayout(offer, deliveredIntegrities01, elapsedSec);
  const sens = offer.integritySensitivity ?? 1.0;
  if (Math.abs(sens - 1.0) < 0.01) {
    return core;
  }
  const extraDamage = Math.round(core.damagePenaltyRub * (sens - 1.0));
  const totalPayRub = Math.max(0, core.totalPayRub - extraDamage);
  return {
    ...core,
    damagePenaltyRub: core.damagePenaltyRub + extraDamage,
    totalPayRub,
  };
}
