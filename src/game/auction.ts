import {
  DIFF_MODE_PRICES,
  ENGINE_STAGE_PRICES,
  SOVIET_PAINTS,
  TIRE_COMPOUND_PRICES,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
} from './constants';
import type {
  DiffModeId,
  EngineStageId,
  TireCompoundId,
  UpgradeId,
  VehicleId,
  VehicleLiveryId,
  VehicleWearState,
} from './types';

export const AUCTION_ROTATION_SEC = 12 * 60;
export const AUCTION_REFRESH_COST_RUB = 3_500;
export const AUCTION_ROUND_DURATION_SEC = 90;

export interface AuctionLot {
  lotId: string;
  vehicleId: VehicleId;
  title: string;
  color: string;
  livery: VehicleLiveryId;
  odometerKm: number;
  wear: VehicleWearState;
  engineStage: EngineStageId;
  tireCompound: TireCompoundId;
  diffMode: DiffModeId;
  bonusUpgrades: UpgradeId[];
  marketValueRub: number;
  startBidRub: number;
  buyoutRub: number;
  minStepRub: number;
  rarityTag: 'С пробегом' | 'Заряженный' | 'Редкий лот' | 'Спецзаказ';
}

const BOT_NAMES = [
  'Сергей_НСК',
  'Димон77',
  'Волгарь_МСК',
  'Кирилл_ВЛК',
  'Олег_Дальнобой',
  'Андрей_2105',
  'Макс_Тайга',
  'Костя_Обь',
  'Виталик_99',
  'Денис_Порт',
];

function mulberry32(seed: number): () => number {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getAuctionRotationSlot(nowMs: number): number {
  return Math.floor(nowMs / (AUCTION_ROTATION_SEC * 1000));
}

export function getAuctionNextRotationSec(nowMs: number): number {
  const periodMs = AUCTION_ROTATION_SEC * 1000;
  const rem = periodMs - (nowMs % periodMs);
  return Math.max(1, Math.ceil(rem / 1000));
}

export function getAuctionBotName(seed: number): string {
  return BOT_NAMES[Math.abs(seed) % BOT_NAMES.length];
}

function roundRub(v: number): number {
  if (v < 50_000) return Math.round(v / 500) * 500;
  if (v < 250_000) return Math.round(v / 1000) * 1000;
  return Math.round(v / 5000) * 5000;
}

const AUCTION_POOL: readonly VehicleId[] = VEHICLE_ORDER.filter(
  (id) => id !== 'bicycle' && VEHICLE_CATALOG[id].priceRub > 0
);

/**
 * Генерирует 4 детерминированных лота локального аукциона с пред-установленным
 * тюнингом, редким окрасом и честной оценкой рыночной стоимости (двигатель + резина + обвес).
 */
export function getAuctionLots(slot: number, refreshNonce: number): AuctionLot[] {
  const rng = mulberry32(slot * 7919 + refreshNonce * 104729 + 31337);
  const pool = [...AUCTION_POOL];
  const picked: VehicleId[] = [];
  while (picked.length < 4 && pool.length > 0) {
    const idx = Math.floor(rng() * pool.length);
    picked.push(pool.splice(idx, 1)[0]);
  }

  const upgradeById = new Map(UPGRADE_CATALOG.map((u) => [u.id, u.price]));
  const enginePool: EngineStageId[] = ['stock', 'carb', 'injector', 'turbo_sport'];
  const tirePool: TireCompoundId[] = ['all_season', 'summer', 'winter_studs', 'semislick'];
  const diffPool: DiffModeId[] = ['open', 'lsd', 'welded'];
  const upgradePool: UpgradeId[] = ['chains', 'lightbar', 'extra_tank', 'bumper', 'roofbox', 'snorkel'];

  return picked.map((vehicleId, idx) => {
    const cat = VEHICLE_CATALOG[vehicleId];
    const roll = rng();
    const rarityTag: AuctionLot['rarityTag'] =
      roll > 0.8 ? 'Спецзаказ' : roll > 0.52 ? 'Редкий лот' : roll > 0.25 ? 'Заряженный' : 'С пробегом';

    const engineStage =
      rarityTag === 'Спецзаказ' || rarityTag === 'Редкий лот'
        ? enginePool[2 + Math.floor(rng() * 2)]
        : rarityTag === 'Заряженный'
        ? enginePool[1 + Math.floor(rng() * 2)]
        : enginePool[Math.floor(rng() * 2)];
    const tireCompound = tirePool[Math.floor(rng() * tirePool.length)];
    const diffMode = rarityTag === 'С пробегом' ? 'open' : diffPool[Math.floor(rng() * diffPool.length)];

    const bonusUpgrades: UpgradeId[] = [];
    const upCount = rarityTag === 'Спецзаказ' ? 3 : rarityTag === 'Редкий лот' ? 2 : rarityTag === 'Заряженный' ? 1 : 0;
    const upChoices = [...upgradePool];
    for (let u = 0; u < upCount && upChoices.length > 0; u++) {
      const ui = Math.floor(rng() * upChoices.length);
      bonusUpgrades.push(upChoices.splice(ui, 1)[0]);
    }

    const tuningValue =
      ENGINE_STAGE_PRICES[engineStage] +
      TIRE_COMPOUND_PRICES[tireCompound] +
      DIFF_MODE_PRICES[diffMode] +
      bonusUpgrades.reduce((s, u) => s + (upgradeById.get(u) ?? 0), 0);

    const marketValueRub = roundRub(cat.priceRub + tuningValue * 0.75);
    const startBidRub = Math.max(2_000, roundRub(marketValueRub * (0.48 + rng() * 0.14)));
    const buyoutRub = Math.max(startBidRub + 5_000, roundRub(marketValueRub * (0.86 + rng() * 0.12)));
    const minStepRub = Math.max(1_000, roundRub(marketValueRub * 0.04));

    const paint = SOVIET_PAINTS[Math.floor(rng() * SOVIET_PAINTS.length)];
    const livery: VehicleLiveryId = cat.isTaxiEligible && rng() > 0.7 ? 'taxi' : 'stock';
    const odometerKm = Math.round(120 + rng() * 4800);
    const wearMin = rarityTag === 'С пробегом' ? 0.56 : 0.76;
    const wearSpan = 0.22;
    const wear: VehicleWearState = {
      engine: Math.min(0.99, wearMin + rng() * wearSpan),
      suspension: Math.min(0.99, wearMin + rng() * wearSpan),
      brakes: Math.min(0.99, wearMin + rng() * wearSpan),
      tires: Math.min(0.99, wearMin + rng() * wearSpan),
    };

    return {
      lotId: `auc_${slot}_${refreshNonce}_${idx}_${vehicleId}`,
      vehicleId,
      title: VEHICLE_SPECS[vehicleId].name,
      color: paint.hex,
      livery,
      odometerKm,
      wear,
      engineStage,
      tireCompound,
      diffMode,
      bonusUpgrades,
      marketValueRub,
      startBidRub,
      buyoutRub,
      minStepRub,
      rarityTag,
    };
  });
}
