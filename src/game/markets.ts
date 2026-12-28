import {
  calcVehicleLevel,
  SOVIET_PAINTS,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
  VEHICLE_ORDER,
} from './constants';
import type { UpgradeId, VehicleId, VehicleOwnedState, VehicleWearState } from './types';

export type RarePartCategory =
  | 'engine'
  | 'drivetrain'
  | 'tires'
  | 'brakes'
  | 'suspension'
  | 'fuel';

export type RarePartRarity = 'rare' | 'legendary';

export interface RarePartBonuses {
  /** Множитель крутящего момента в процентах (+6 = ×1.06). */
  torquePct?: number;
  /** Добавка к красной зоне двигателя (об/мин). */
  redlineBonus?: number;
  /** Множитель сцепления шин в процентах (+5 = ×1.05). */
  gripPct?: number;
  /** Множитель тормозного усилия в процентах (+10 = ×1.10). */
  brakePct?: number;
  /** Изменение расхода топлива в процентах (-12 = ×0.88). */
  fuelBurnPct?: number;
  /** Изменение скорости износа узлов в процентах (-15 = ×0.85). */
  wearRatePct?: number;
  /** Изменение жёсткости пружин в процентах (+8 = ×1.08). */
  suspStiffPct?: number;
  /** Изменение демпфирования амортизаторов в процентах (+12 = ×1.12). */
  suspDampPct?: number;
}

export interface RarePartSpec {
  id: string;
  name: string;
  category: RarePartCategory;
  rarity: RarePartRarity;
  minLevel: number;
  priceRub: number;
  description: string;
  bonuses: RarePartBonuses;
}

export interface CombinedVehicleBonuses {
  level: number;
  effectiveMasteryLevel: number;
  torqueMult: number;
  redlineBonus: number;
  gripMult: number;
  brakeMult: number;
  fuelBurnMult: number;
  wearRateMult: number;
  suspStiffMult: number;
  suspDampMult: number;
}

export const RARE_PART_CATEGORY_LABELS: Record<RarePartCategory, string> = {
  engine: 'Двигатель',
  drivetrain: 'Трансмиссия',
  tires: 'Резина и состав',
  brakes: 'Тормоза',
  suspension: 'Подвеска',
  fuel: 'Топливная система',
};

export const RARE_PART_CATEGORY_ORDER: RarePartCategory[] = [
  'engine',
  'drivetrain',
  'tires',
  'brakes',
  'suspension',
  'fuel',
];

export const MARKET_ROTATION_MS = 15 * 60 * 1000;
export const MARKET_OFFERS_COUNT = 5;
export const MARKET_REFRESH_COST_RUB = 1_500;
export const RARE_PART_SELL_RATIO = 0.6;
/** Кап уровня мастерства, чтобы на поздних уровнях сохранялась реалистичная динамика. */
export const MAX_MASTERY_BONUS_LEVEL = 30;

export const NEUTRAL_VEHICLE_BONUSES: CombinedVehicleBonuses = {
  level: 1,
  effectiveMasteryLevel: 1,
  torqueMult: 1,
  redlineBonus: 0,
  gripMult: 1,
  brakeMult: 1,
  fuelBurnMult: 1,
  wearRateMult: 1,
  suspStiffMult: 1,
  suspDampMult: 1,
};

export const RARE_PARTS_CATALOG: RarePartSpec[] = [
  // Engine
  {
    id: 'eng_weber_twin',
    name: 'Сдвоенный карбюратор Weber',
    category: 'engine',
    rarity: 'rare',
    minLevel: 2,
    priceRub: 18_500,
    description: 'Жиклёры тонкой настройки: ровный подхват на средних и +6% момента.',
    bonuses: { torquePct: 6, redlineBonus: 200, fuelBurnPct: 3 },
  },
  {
    id: 'eng_rally_cam',
    name: 'Раллийный распредвал «Спорт»',
    category: 'engine',
    rarity: 'rare',
    minLevel: 4,
    priceRub: 32_000,
    description: 'Широкие фазы газораспределения под высокие обороты и затяжные подъёмы.',
    bonuses: { torquePct: 8, redlineBonus: 350, wearRatePct: 2 },
  },
  {
    id: 'eng_forged_group_b',
    name: 'Кованая поршневая Группы Б',
    category: 'engine',
    rarity: 'legendary',
    minLevel: 7,
    priceRub: 85_000,
    description: 'Редкий комплект заводского раллийного цеха: максимум тяги и ресурса.',
    bonuses: { torquePct: 12, redlineBonus: 500, wearRatePct: -14 },
  },

  // Drivetrain
  {
    id: 'drv_sintered_clutch',
    name: 'Керамическое сцепление',
    category: 'drivetrain',
    rarity: 'rare',
    minLevel: 2,
    priceRub: 16_000,
    description: 'Меньше проскальзывания под нагрузкой и с прицепом в гору.',
    bonuses: { torquePct: 4, wearRatePct: -8 },
  },
  {
    id: 'drv_torsen_spec',
    name: 'Винтовой дифференциал Torsen',
    category: 'drivetrain',
    rarity: 'legendary',
    minLevel: 6,
    priceRub: 68_000,
    description: 'Заводская блокировка перераспределяет тягу на загруженное колесо.',
    bonuses: { torquePct: 5, gripPct: 6, wearRatePct: -6 },
  },

  // Tires
  {
    id: 'tir_siberian_silica',
    name: 'Зимний состав «Сибирь-Силика»',
    category: 'tires',
    rarity: 'rare',
    minLevel: 2,
    priceRub: 19_000,
    description: 'Морозостойкая мягкая смесь для укатанного снега и льда.',
    bonuses: { gripPct: 5, brakePct: 3 },
  },
  {
    id: 'tir_rally_studded',
    name: 'Боевой шип (4.5 мм, редкий)',
    category: 'tires',
    rarity: 'legendary',
    minLevel: 5,
    priceRub: 58_000,
    description: 'Коллекционная раллийная резина с усиленным каркасом боковины.',
    bonuses: { gripPct: 9, brakePct: 5, wearRatePct: -8 },
  },

  // Brakes
  {
    id: 'brk_vented_discs',
    name: 'Вентилируемые диски с насечкой',
    category: 'brakes',
    rarity: 'rare',
    minLevel: 2,
    priceRub: 14_500,
    description: 'Уверенное замедление на спусках без перегрева колодок.',
    bonuses: { brakePct: 10, wearRatePct: -5 },
  },
  {
    id: 'brk_4pot_rally',
    name: '4-поршневые суппорты «Тайга-Pro»',
    category: 'brakes',
    rarity: 'legendary',
    minLevel: 6,
    priceRub: 52_000,
    description: 'Короткий тормозной путь даже с перегруженным кузовом и прицепом.',
    bonuses: { brakePct: 16, gripPct: 2, wearRatePct: -10 },
  },

  // Suspension
  {
    id: 'sus_bilstein_gravel',
    name: 'Амортизаторы гравийной серии',
    category: 'suspension',
    rarity: 'rare',
    minLevel: 3,
    priceRub: 24_000,
    description: 'Снижают пробои на гребёнке и держат кузов стабильнее в поворотах.',
    bonuses: { suspStiffPct: 6, suspDampPct: 14, wearRatePct: -10 },
  },
  {
    id: 'sus_dakar_reservoir',
    name: 'Стойки с выносным бачком',
    category: 'suspension',
    rarity: 'legendary',
    minLevel: 8,
    priceRub: 92_000,
    description: 'Трофи-комплект малого тиража: максимальная живучесть ходовой.',
    bonuses: { suspStiffPct: 10, suspDampPct: 22, gripPct: 3, wearRatePct: -18 },
  },

  // Fuel
  {
    id: 'fue_preheater_eco',
    name: 'Подогреватель и экономайзер',
    category: 'fuel',
    rarity: 'rare',
    minLevel: 1,
    priceRub: 12_000,
    description: 'Стабильная смесь в мороз и ощутимая экономия на дальних рейсах.',
    bonuses: { fuelBurnPct: -10, wearRatePct: -4 },
  },
  {
    id: 'fue_precision_inject',
    name: 'Прецизионный впрыск «Экспедиция»',
    category: 'fuel',
    rarity: 'rare',
    minLevel: 4,
    priceRub: 29_500,
    description: 'Оптимальное дозирование топлива под нагрузкой и лёгкий прирост тяги.',
    bonuses: { fuelBurnPct: -14, torquePct: 3 },
  },
  {
    id: 'fue_arctic_ecu',
    name: 'Коллекционный модуль «Арктика»',
    category: 'fuel',
    rarity: 'legendary',
    minLevel: 7,
    priceRub: 74_000,
    description: 'Редкая доработка северных экспедиций: минус к расходу и износу.',
    bonuses: { fuelBurnPct: -18, torquePct: 4, wearRatePct: -12 },
  },
];

const RARE_PARTS_BY_ID: Record<string, RarePartSpec> = {};
for (const p of RARE_PARTS_CATALOG) {
  RARE_PARTS_BY_ID[p.id] = p;
}

export function getRarePartById(id: string): RarePartSpec | null {
  return RARE_PARTS_BY_ID[id] ?? null;
}

export function calcRarePartSellPriceRub(part: RarePartSpec): number {
  return Math.max(100, Math.round(part.priceRub * RARE_PART_SELL_RATIO));
}

/** Бонус опыта самой машины (приработка и знание узлов). */
export function calcVehicleMasteryBonuses(xp: number): {
  level: number;
  effectiveMasteryLevel: number;
  torquePct: number;
  gripPct: number;
  brakePct: number;
  fuelBurnPct: number;
  wearRatePct: number;
} {
  const level = calcVehicleLevel(xp).level;
  const eff = Math.min(MAX_MASTERY_BONUS_LEVEL, level);
  const steps = Math.max(0, eff - 1);
  return {
    level,
    effectiveMasteryLevel: eff,
    torquePct: steps * 0.7,
    gripPct: steps * 0.25,
    brakePct: steps * 0.35,
    fuelBurnPct: -steps * 0.4,
    wearRatePct: -steps * 0.8,
  };
}

/** Суммарные физические множители машины от её XP-уровня и установленных редких деталей. */
export function calcCombinedVehicleBonuses(
  rarePartIds: readonly string[],
  xp: number
): CombinedVehicleBonuses {
  const mastery = calcVehicleMasteryBonuses(xp);
  let torquePct = mastery.torquePct;
  let redlineBonus = 0;
  let gripPct = mastery.gripPct;
  let brakePct = mastery.brakePct;
  let fuelBurnPct = mastery.fuelBurnPct;
  let wearRatePct = mastery.wearRatePct;
  let suspStiffPct = 0;
  let suspDampPct = 0;

  // Защита от дублей и нелегального стака двух деталей в одной категории.
  const seenCategories = new Set<RarePartCategory>();
  for (const id of rarePartIds) {
    const part = RARE_PARTS_BY_ID[id];
    if (!part || seenCategories.has(part.category)) continue;
    seenCategories.add(part.category);
    const b = part.bonuses;
    if (b.torquePct) torquePct += b.torquePct;
    if (b.redlineBonus) redlineBonus += b.redlineBonus;
    if (b.gripPct) gripPct += b.gripPct;
    if (b.brakePct) brakePct += b.brakePct;
    if (b.fuelBurnPct) fuelBurnPct += b.fuelBurnPct;
    if (b.wearRatePct) wearRatePct += b.wearRatePct;
    if (b.suspStiffPct) suspStiffPct += b.suspStiffPct;
    if (b.suspDampPct) suspDampPct += b.suspDampPct;
  }

  return {
    level: mastery.level,
    effectiveMasteryLevel: mastery.effectiveMasteryLevel,
    torqueMult: Math.max(0.85, Math.min(1.5, 1 + torquePct / 100)),
    redlineBonus: Math.max(0, Math.min(700, redlineBonus)),
    gripMult: Math.max(0.9, Math.min(1.25, 1 + gripPct / 100)),
    brakeMult: Math.max(0.9, Math.min(1.35, 1 + brakePct / 100)),
    fuelBurnMult: Math.max(0.65, Math.min(1.2, 1 + fuelBurnPct / 100)),
    wearRateMult: Math.max(0.45, Math.min(1.25, 1 + wearRatePct / 100)),
    suspStiffMult: Math.max(0.85, Math.min(1.25, 1 + suspStiffPct / 100)),
    suspDampMult: Math.max(0.85, Math.min(1.4, 1 + suspDampPct / 100)),
  };
}

export function formatRarePartBonusChips(bonuses: RarePartBonuses): string[] {
  const chips: string[] = [];
  if (bonuses.torquePct) chips.push(`${bonuses.torquePct > 0 ? '+' : ''}${bonuses.torquePct}% момент`);
  if (bonuses.redlineBonus) chips.push(`+${bonuses.redlineBonus} об/мин`);
  if (bonuses.gripPct) chips.push(`${bonuses.gripPct > 0 ? '+' : ''}${bonuses.gripPct}% зацеп`);
  if (bonuses.brakePct) chips.push(`${bonuses.brakePct > 0 ? '+' : ''}${bonuses.brakePct}% тормоза`);
  if (bonuses.fuelBurnPct) chips.push(`${bonuses.fuelBurnPct > 0 ? '+' : ''}${bonuses.fuelBurnPct}% расход`);
  if (bonuses.wearRatePct) chips.push(`${bonuses.wearRatePct > 0 ? '+' : ''}${bonuses.wearRatePct}% износ`);
  if (bonuses.suspStiffPct) chips.push(`${bonuses.suspStiffPct > 0 ? '+' : ''}${bonuses.suspStiffPct}% пружины`);
  if (bonuses.suspDampPct) chips.push(`${bonuses.suspDampPct > 0 ? '+' : ''}${bonuses.suspDampPct}% демпфер`);
  return chips;
}

/** Простой детерминированный PRNG (Mulberry32) для воспроизводимых завозов рынка. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getMarketRotationSlot(nowMs = Date.now()): number {
  return Math.floor(nowMs / MARKET_ROTATION_MS);
}

export function getMarketNextRotationSec(nowMs = Date.now()): number {
  const remMs = MARKET_ROTATION_MS - (nowMs % MARKET_ROTATION_MS);
  return Math.max(0, Math.ceil(remMs / 1000));
}

/**
 * Возвращает ассортимент коллекционного рынка на текущий слот.
 * Гарантирует минимум 1 легендарную деталь и отсутствие повторов категорий, пока хватает пула.
 */
export function getCollectorMarketOffers(
  rotationSlot: number,
  refreshNonce = 0,
  count = MARKET_OFFERS_COUNT
): RarePartSpec[] {
  const seed = Math.imul(rotationSlot ^ 0x9e3779b9, 2654435761) + Math.imul(refreshNonce + 1, 2246822519);
  const rng = mulberry32(seed);
  const targetCount = Math.max(1, Math.min(count, RARE_PARTS_CATALOG.length));

  const pool = [...RARE_PARTS_CATALOG];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }

  const picked: RarePartSpec[] = [];
  const usedCats = new Set<RarePartCategory>();
  const usedIds = new Set<string>();

  // 1) Сначала обязательно 1 легендарный лот.
  const firstLeg = pool.find((p) => p.rarity === 'legendary');
  if (firstLeg) {
    picked.push(firstLeg);
    usedCats.add(firstLeg.category);
    usedIds.add(firstLeg.id);
  }

  // 2) Добираем по одной детали из разных категорий.
  for (const part of pool) {
    if (picked.length >= targetCount) break;
    if (usedIds.has(part.id) || usedCats.has(part.category)) continue;
    picked.push(part);
    usedCats.add(part.category);
    usedIds.add(part.id);
  }

  // 3) Если категорий меньше запрошенного количества — добиваем из оставшегося пула.
  for (const part of pool) {
    if (picked.length >= targetCount) break;
    if (usedIds.has(part.id)) continue;
    picked.push(part);
    usedIds.add(part.id);
  }

  return picked;
}

// --- Б/у рынок техники (шаг 26) ---

export type UsedConditionLabel = 'Уставшая' | 'Рабочая' | 'Хорошая' | 'Отличная';

export interface UsedVehicleListing {
  listingId: string;
  vehicleId: VehicleId;
  priceRub: number;
  newPriceRub: number;
  discountPct: number;
  odometerKm: number;
  wear: VehicleWearState;
  fuelPct: number;
  color: string;
  conditionLabel: UsedConditionLabel;
  bonusUpgrades: UpgradeId[];
}

export const USED_MARKET_ROTATION_MS = 20 * 60 * 1000;
export const USED_MARKET_OFFERS_COUNT = 5;
export const USED_MARKET_REFRESH_COST_RUB = 2_000;
export const VEHICLE_SELL_BASE_RATIO = 0.68;

const UPGRADE_PRICE_BY_ID: Partial<Record<UpgradeId, number>> = {};
for (const u of UPGRADE_CATALOG) {
  UPGRADE_PRICE_BY_ID[u.id] = u.price;
}

export function getUsedMarketRotationSlot(nowMs = Date.now()): number {
  return Math.floor(nowMs / USED_MARKET_ROTATION_MS);
}

export function getUsedMarketNextRotationSec(nowMs = Date.now()): number {
  const remMs = USED_MARKET_ROTATION_MS - (nowMs % USED_MARKET_ROTATION_MS);
  return Math.max(0, Math.ceil(remMs / 1000));
}

function getConditionLabel(avgWear: number): UsedConditionLabel {
  if (avgWear >= 0.82) return 'Отличная';
  if (avgWear >= 0.68) return 'Хорошая';
  if (avgWear >= 0.54) return 'Рабочая';
  return 'Уставшая';
}

function clamp01(v: number): number {
  return Math.max(0.05, Math.min(1, v));
}

/**
 * Детерминированный завоз б/у автомобилей со случайным пробегом, износом, цветом и скидками.
 * Старается включить бюджетный, средний и полноприводный/грузовой сегменты.
 */
export function getUsedVehicleListings(
  rotationSlot: number,
  refreshNonce = 0,
  count = USED_MARKET_OFFERS_COUNT
): UsedVehicleListing[] {
  const seed = Math.imul(rotationSlot ^ 0x517cc1b7, 1597334677) + Math.imul(refreshNonce + 7, 3812015801);
  const rng = mulberry32(seed);

  const allMotorized = VEHICLE_ORDER.filter(
    (id) => id !== 'bicycle' && VEHICLE_CATALOG[id].priceRub > 0
  );
  const shuffle = <T,>(arr: T[]): T[] => {
    const out = [...arr];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  };

  const budget = shuffle(allMotorized.filter((id) => VEHICLE_CATALOG[id].priceRub <= 250_000));
  const mid = shuffle(
    allMotorized.filter(
      (id) => VEHICLE_CATALOG[id].priceRub > 250_000 && VEHICLE_CATALOG[id].priceRub <= 1_400_000
    )
  );
  const heavy = shuffle(allMotorized.filter((id) => VEHICLE_CATALOG[id].priceRub > 1_400_000));
  const rest = shuffle(allMotorized);

  const pickedIds: VehicleId[] = [];
  const pushUnique = (id?: VehicleId) => {
    if (!id || pickedIds.includes(id) || pickedIds.length >= count) return;
    pickedIds.push(id);
  };

  pushUnique(budget[0]);
  pushUnique(mid[0]);
  pushUnique(mid[1]);
  pushUnique(heavy[0]);
  pushUnique(budget[1]);
  for (const id of rest) {
    if (pickedIds.length >= count) break;
    pushUnique(id);
  }

  return pickedIds.map((vehicleId, idx) => {
    const newPriceRub = VEHICLE_CATALOG[vehicleId].priceRub;
    const baseWear = 0.42 + rng() * 0.46; // 0.42..0.88
    const jitter = () => (rng() - 0.5) * 0.22;
    const wear: VehicleWearState = {
      engine: Math.round(clamp01(baseWear + jitter()) * 100) / 100,
      suspension: Math.round(clamp01(baseWear + jitter()) * 100) / 100,
      brakes: Math.round(clamp01(baseWear + jitter()) * 100) / 100,
      tires: Math.round(clamp01(baseWear + jitter()) * 100) / 100,
    };
    const avgWear = (wear.engine + wear.suspension + wear.brakes + wear.tires) / 4;

    // Пробег обратно пропорционален состоянию + разброс
    const odometerKm = Math.round((1 - avgWear) * 240_000 + 8_000 + rng() * 95_000);
    const wearFactor = 0.48 + 0.52 * avgWear;
    const mileageFactor = Math.max(0.68, 1 - odometerKm / 650_000);
    const bargainFactor = 0.88 + rng() * 0.16;
    const rawPrice = newPriceRub * wearFactor * mileageFactor * bargainFactor;
    const clampedPrice = Math.max(
      newPriceRub * 0.32,
      Math.min(newPriceRub * 0.86, rawPrice)
    );
    const priceRub = Math.max(15_000, Math.round(clampedPrice / 1_000) * 1_000);
    const discountPct = Math.max(5, Math.min(72, Math.round((1 - priceRub / newPriceRub) * 100)));

    const fuelPct = Math.round((0.18 + rng() * 0.67) * 100) / 100;
    const color = SOVIET_PAINTS[Math.floor(rng() * SOVIET_PAINTS.length)]?.hex ?? '#475569';

    // Шанс на 1–2 уже установленных обвеса от прошлого владельца
    const bonusUpgrades: UpgradeId[] = [];
    const bonusRoll = rng();
    if (bonusRoll > 0.55) {
      const upPool = shuffle(UPGRADE_CATALOG.map((u) => u.id));
      bonusUpgrades.push(upPool[0]);
      if (bonusRoll > 0.84 && upPool[1]) bonusUpgrades.push(upPool[1]);
    }

    return {
      listingId: `u_${rotationSlot}_${refreshNonce}_${idx}_${vehicleId}`,
      vehicleId,
      priceRub,
      newPriceRub,
      discountPct,
      odometerKm,
      wear,
      fuelPct,
      color,
      conditionLabel: getConditionLabel(avgWear),
      bonusUpgrades,
    };
  });
}

/** Оценочная цена выкупа машины в гараже (учитывает износ, пробег, платные обвесы и редкие детали). */
export function calcVehicleSellPriceRub(id: VehicleId, owned: VehicleOwnedState): number {
  if (id === 'bicycle') return 0;
  const newPrice = VEHICLE_CATALOG[id].priceRub;
  if (newPrice <= 0) return 0;

  const avgWear =
    (owned.wear.engine + owned.wear.suspension + owned.wear.brakes + owned.wear.tires) / 4;
  const wearFactor = 0.45 + 0.55 * avgWear;
  const mileageFactor = Math.max(0.65, 1 - owned.odometerKm / 650_000);
  const chassisValue = newPrice * VEHICLE_SELL_BASE_RATIO * wearFactor * mileageFactor;

  let upgradesValue = 0;
  for (const [upId, installed] of Object.entries(owned.upgrades) as Array<[UpgradeId, boolean]>) {
    if (!installed) continue;
    upgradesValue += (UPGRADE_PRICE_BY_ID[upId] ?? 0) * 0.45;
  }

  let rarePartsValue = 0;
  for (const pid of owned.rareParts ?? []) {
    const spec = RARE_PARTS_BY_ID[pid];
    if (spec) rarePartsValue += calcRarePartSellPriceRub(spec);
  }

  return Math.max(5_000, Math.round((chassisValue + upgradesValue + rarePartsValue) / 500) * 500);
}
