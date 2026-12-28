import type { VehicleId } from './types';

export type VehicleOrigin = 'ussr_rf' | 'import';

export type VehicleBodyTemplate =
  | 'bicycle'
  | 'hatch'
  | 'sedan'
  | 'wagon'
  | 'suv'
  | 'van'
  | 'pickup'
  | 'truck_6x6'
  | 'semi_tractor';

export interface VehicleCatalogEntry {
  id: VehicleId;
  /** Уровень прогрессии (0 = старт/подарок, 7 = сверхтяжёлый эндгейм) */
  tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  origin: VehicleOrigin;
  bodyTemplate: VehicleBodyTemplate;
  /** Ориентировочная цена новой машины в рублях (для автосалона и б/у рынка) */
  priceRub: number;
  isTaxiEligible: boolean;
  roleLabel: string;
}

/**
 * Единый расширяемый каталог метаданных автопарка (под план ~30 машин).
 * Вариант А: смесь РФ/СССР и редкого импорта.
 * Вариант Б по старым машинам: ZIL-131 заменён на Урал-4320.
 */
export const VEHICLE_CATALOG: Record<VehicleId, VehicleCatalogEntry> = {
  bicycle: {
    id: 'bicycle',
    tier: 0,
    origin: 'ussr_rf',
    bodyTemplate: 'bicycle',
    priceRub: 0,
    isTaxiEligible: false,
    roleLabel: 'Подарок · Посылки по району',
  },
  oka: {
    id: 'oka',
    tier: 1,
    origin: 'ussr_rf',
    bodyTemplate: 'hatch',
    priceRub: 85_000,
    isTaxiEligible: false,
    roleLabel: 'Микрохэтч FWD · Экономия топлива',
  },
  zaz968m: {
    id: 'zaz968m',
    tier: 1,
    origin: 'ussr_rf',
    bodyTemplate: 'sedan',
    priceRub: 110_000,
    isTaxiEligible: false,
    roleLabel: 'Заднемоторный RWD · Лёгкий просёлок',
  },
  zhiguli: {
    id: 'zhiguli',
    tier: 1,
    origin: 'ussr_rf',
    bodyTemplate: 'sedan',
    priceRub: 160_000,
    isTaxiEligible: true,
    roleLabel: 'Классика · Город и такси',
  },
  vaz2109: {
    id: 'vaz2109',
    tier: 1,
    origin: 'ussr_rf',
    bodyTemplate: 'hatch',
    priceRub: 210_000,
    isTaxiEligible: true,
    roleLabel: 'Хэтчбек FWD · Стабильный зимой',
  },
  vaz2104: {
    id: 'vaz2104',
    tier: 1,
    origin: 'ussr_rf',
    bodyTemplate: 'wagon',
    priceRub: 195_000,
    isTaxiEligible: true,
    roleLabel: 'Универсал RWD · Рабочий багажник',
  },
  vaz2110: {
    id: 'vaz2110',
    tier: 2,
    origin: 'ussr_rf',
    bodyTemplate: 'sedan',
    priceRub: 310_000,
    isTaxiEligible: true,
    roleLabel: 'Седан FWD · Надёжная трасса и такси',
  },
  gaz3110: {
    id: 'gaz3110',
    tier: 2,
    origin: 'ussr_rf',
    bodyTemplate: 'sedan',
    priceRub: 420_000,
    isTaxiEligible: true,
    roleLabel: 'Бизнес-седан RWD · Простор и тяга',
  },
  granta: {
    id: 'granta',
    tier: 2,
    origin: 'ussr_rf',
    bodyTemplate: 'sedan',
    priceRub: 520_000,
    isTaxiEligible: true,
    roleLabel: 'Седан FWD · Современное такси',
  },
  vesta_sw: {
    id: 'vesta_sw',
    tier: 2,
    origin: 'ussr_rf',
    bodyTemplate: 'wagon',
    priceRub: 890_000,
    isTaxiEligible: true,
    roleLabel: 'Универсал FWD · Комфорт и вместительность',
  },
  corolla: {
    id: 'corolla',
    tier: 2,
    origin: 'import',
    bodyTemplate: 'sedan',
    priceRub: 980_000,
    isTaxiEligible: true,
    roleLabel: 'Импорт FWD · Ресурс и управляемость',
  },
  mark2: {
    id: 'mark2',
    tier: 3,
    origin: 'import',
    bodyTemplate: 'sedan',
    priceRub: 1_180_000,
    isTaxiEligible: false,
    roleLabel: 'Японский седан RWD · Скорость и дрифт',
  },
  niva: {
    id: 'niva',
    tier: 3,
    origin: 'ussr_rf',
    bodyTemplate: 'suv',
    priceRub: 420_000,
    isTaxiEligible: false,
    roleLabel: 'Лёгкий 4×4 · Снежные дворы',
  },
  niva_travel: {
    id: 'niva_travel',
    tier: 3,
    origin: 'ussr_rf',
    bodyTemplate: 'suv',
    priceRub: 1_250_000,
    isTaxiEligible: false,
    roleLabel: 'Кроссовер 4×4 · Город и просёлок',
  },
  uaz469: {
    id: 'uaz469',
    tier: 3,
    origin: 'ussr_rf',
    bodyTemplate: 'suv',
    priceRub: 560_000,
    isTaxiEligible: false,
    roleLabel: 'Армейский 4×4 · Бездорожье',
  },
  patriot: {
    id: 'patriot',
    tier: 3,
    origin: 'ussr_rf',
    bodyTemplate: 'suv',
    priceRub: 1_590_000,
    isTaxiEligible: false,
    roleLabel: 'Тяжёлый 4×4 · Экспедиции и комфорт',
  },
  pickup: {
    id: 'pickup',
    tier: 3,
    origin: 'import',
    bodyTemplate: 'pickup',
    priceRub: 1_780_000,
    isTaxiEligible: false,
    roleLabel: 'Пикап 4×4 · Открытый кузов',
  },
  buhanka: {
    id: 'buhanka',
    tier: 4,
    origin: 'ussr_rf',
    bodyTemplate: 'van',
    priceRub: 780_000,
    isTaxiEligible: false,
    roleLabel: 'Фургон 4×4 · Экспедиции и груз',
  },
  ural4320: {
    id: 'ural4320',
    tier: 5,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 2_900_000,
    isTaxiEligible: false,
    roleLabel: 'Дизель 6×6 · Таёжный грузовик',
  },
  kamaz4310: {
    id: 'kamaz4310',
    tier: 5,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 3_850_000,
    isTaxiEligible: false,
    roleLabel: 'Дизель 6×6 · Тяжёлый борт',
  },
  sobol4x4: {
    id: 'sobol4x4',
    tier: 4,
    origin: 'ussr_rf',
    bodyTemplate: 'van',
    priceRub: 1_350_000,
    isTaxiEligible: false,
    roleLabel: 'Минивэн 4×4 · Экспедиции и груз',
  },
  gazelle_next: {
    id: 'gazelle_next',
    tier: 4,
    origin: 'ussr_rf',
    bodyTemplate: 'van',
    priceRub: 2_150_000,
    isTaxiEligible: false,
    roleLabel: 'Фургон RWD · Городская логистика',
  },
  transit: {
    id: 'transit',
    tier: 4,
    origin: 'import',
    bodyTemplate: 'van',
    priceRub: 2_650_000,
    isTaxiEligible: false,
    roleLabel: 'Фургон FWD · Быстрая доставка',
  },
  sprinter: {
    id: 'sprinter',
    tier: 4,
    origin: 'import',
    bodyTemplate: 'van',
    priceRub: 3_450_000,
    isTaxiEligible: false,
    roleLabel: 'Макси-фургон RWD · Большой объём',
  },
  gaz66: {
    id: 'gaz66',
    tier: 5,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 1_850_000,
    isTaxiEligible: false,
    roleLabel: 'Бескапотник 4×4 · Бездорожье',
  },
  zil130: {
    id: 'zil130',
    tier: 5,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 1_450_000,
    isTaxiEligible: false,
    roleLabel: 'Классический борт 4×2 · Легенда трасс',
  },
  gazon_next: {
    id: 'gazon_next',
    tier: 5,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 3_650_000,
    isTaxiEligible: false,
    roleLabel: 'Среднетоннажник 4×2 · Региональные рейсы',
  },
  maz5440: {
    id: 'maz5440',
    tier: 6,
    origin: 'ussr_rf',
    bodyTemplate: 'semi_tractor',
    priceRub: 5_400_000,
    isTaxiEligible: false,
    roleLabel: 'Тягач 4×2 · Магистральная фура',
  },
  kamaz5490: {
    id: 'kamaz5490',
    tier: 6,
    origin: 'ussr_rf',
    bodyTemplate: 'semi_tractor',
    priceRub: 6_900_000,
    isTaxiEligible: false,
    roleLabel: 'Тягач K5 4×2 · Дальний магистрал',
  },
  volvo_fh: {
    id: 'volvo_fh',
    tier: 6,
    origin: 'import',
    bodyTemplate: 'semi_tractor',
    priceRub: 9_200_000,
    isTaxiEligible: false,
    roleLabel: 'Флагман 4×2 · Мощь и комфорт',
  },
  scania_r: {
    id: 'scania_r',
    tier: 6,
    origin: 'import',
    bodyTemplate: 'semi_tractor',
    priceRub: 9_800_000,
    isTaxiEligible: false,
    roleLabel: 'V8 тягач 4×2 · Максимальная тяга',
  },
  kraz255b: {
    id: 'kraz255b',
    tier: 7,
    origin: 'ussr_rf',
    bodyTemplate: 'truck_6x6',
    priceRub: 4_900_000,
    isTaxiEligible: false,
    roleLabel: 'Лаптёжник 6×6 · Сверхтяжёлое бездорожье',
  },
  maz537: {
    id: 'maz537',
    tier: 7,
    origin: 'ussr_rf',
    bodyTemplate: 'semi_tractor',
    priceRub: 11_500_000,
    isTaxiEligible: false,
    roleLabel: 'Тягач 8×8 · Сверхтяжёлый ракетовоз',
  },
};

export function isSemiTractorId(id: VehicleId): boolean {
  return VEHICLE_CATALOG[id].bodyTemplate === 'semi_tractor';
}

export interface PlannedVehicleSlot {
  name: string;
  tier: 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
  origin: VehicleOrigin;
  bodyTemplate: VehicleBodyTemplate;
  implementedId?: VehicleId;
}

/**
 * Утверждённая дорожная карта на 30 единиц транспорта (от слабых к сильным).
 * Используется для планирования и будущего автосалона без дублирования ТТХ.
 */
export const PLANNED_VEHICLE_ROSTER: readonly PlannedVehicleSlot[] = [
  { name: 'Велосипед «Урал»', tier: 0, origin: 'ussr_rf', bodyTemplate: 'bicycle', implementedId: 'bicycle' },
  { name: 'ВАЗ-1111 «Ока»', tier: 1, origin: 'ussr_rf', bodyTemplate: 'hatch', implementedId: 'oka' },
  { name: 'ЗАЗ-968М «Запорожец»', tier: 1, origin: 'ussr_rf', bodyTemplate: 'sedan', implementedId: 'zaz968m' },
  { name: 'ВАЗ-2105 «Жигули»', tier: 1, origin: 'ussr_rf', bodyTemplate: 'sedan', implementedId: 'zhiguli' },
  { name: 'ВАЗ-2109 «Девятка»', tier: 1, origin: 'ussr_rf', bodyTemplate: 'hatch', implementedId: 'vaz2109' },
  { name: 'ВАЗ-2104 (универсал)', tier: 1, origin: 'ussr_rf', bodyTemplate: 'wagon', implementedId: 'vaz2104' },
  { name: 'ВАЗ-2110 «Десятка»', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan', implementedId: 'vaz2110' },
  { name: 'ГАЗ-3110 «Волга»', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan', implementedId: 'gaz3110' },
  { name: 'Lada Granta / Priora', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan', implementedId: 'granta' },
  { name: 'Lada Vesta SW', tier: 2, origin: 'ussr_rf', bodyTemplate: 'wagon', implementedId: 'vesta_sw' },
  { name: 'Toyota Corolla / Mark II', tier: 2, origin: 'import', bodyTemplate: 'sedan', implementedId: 'mark2' },
  { name: 'Нива 4×4 (ВАЗ-2121)', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'niva' },
  { name: 'Lada Niva Travel', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'niva_travel' },
  { name: 'УАЗ-469 «Козлик»', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'uaz469' },
  { name: 'УАЗ Патриот', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'patriot' },
  { name: 'УАЗ Пикап / Toyota Hilux', tier: 3, origin: 'import', bodyTemplate: 'pickup', implementedId: 'pickup' },
  { name: 'УАЗ «Буханка» (452)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van', implementedId: 'buhanka' },
  { name: 'Соболь 4×4 (ГАЗ-2752)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van', implementedId: 'sobol4x4' },
  { name: 'ГАЗель Next (фургон/борт)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van', implementedId: 'gazelle_next' },
  { name: 'Ford Transit', tier: 4, origin: 'import', bodyTemplate: 'van', implementedId: 'transit' },
  { name: 'Mercedes Sprinter', tier: 4, origin: 'import', bodyTemplate: 'van', implementedId: 'sprinter' },
  { name: 'ГАЗ-66 «Шишига»', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'gaz66' },
  { name: 'ЗИЛ-130 (4×2)', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'zil130' },
  { name: 'ГАЗон Next (4×2)', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'gazon_next' },
  { name: 'Урал-4320', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'ural4320' },
  { name: 'КамАЗ-4310', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'kamaz4310' },
  { name: 'МАЗ-5440 (4×2)', tier: 6, origin: 'ussr_rf', bodyTemplate: 'semi_tractor', implementedId: 'maz5440' },
  { name: 'КамАЗ-5490 (K5)', tier: 6, origin: 'ussr_rf', bodyTemplate: 'semi_tractor', implementedId: 'kamaz5490' },
  { name: 'Volvo FH', tier: 6, origin: 'import', bodyTemplate: 'semi_tractor', implementedId: 'volvo_fh' },
  { name: 'Scania R', tier: 6, origin: 'import', bodyTemplate: 'semi_tractor', implementedId: 'scania_r' },
  { name: 'КрАЗ-255Б «Лаптёжник»', tier: 7, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'kraz255b' },
  { name: 'МАЗ-537 (8×8)', tier: 7, origin: 'ussr_rf', bodyTemplate: 'semi_tractor', implementedId: 'maz537' },
];
