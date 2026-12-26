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
  niva: {
    id: 'niva',
    tier: 3,
    origin: 'ussr_rf',
    bodyTemplate: 'suv',
    priceRub: 420_000,
    isTaxiEligible: false,
    roleLabel: 'Лёгкий 4×4 · Снежные дворы',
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
};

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
  { name: 'ВАЗ-2110 «Десятка»', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan' },
  { name: 'ГАЗ-3110 «Волга»', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan' },
  { name: 'Lada Granta / Priora', tier: 2, origin: 'ussr_rf', bodyTemplate: 'sedan' },
  { name: 'Lada Vesta SW', tier: 2, origin: 'ussr_rf', bodyTemplate: 'wagon' },
  { name: 'Toyota Corolla / Mark II', tier: 2, origin: 'import', bodyTemplate: 'sedan' },
  { name: 'Нива 4×4 (ВАЗ-2121)', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'niva' },
  { name: 'Lada Niva Travel', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv' },
  { name: 'УАЗ-469 «Козлик»', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv', implementedId: 'uaz469' },
  { name: 'УАЗ Патриот', tier: 3, origin: 'ussr_rf', bodyTemplate: 'suv' },
  { name: 'УАЗ Пикап / Toyota Hilux', tier: 3, origin: 'import', bodyTemplate: 'pickup' },
  { name: 'УАЗ «Буханка» (452)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van', implementedId: 'buhanka' },
  { name: 'Соболь 4×4 (ГАЗ-2752)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van' },
  { name: 'ГАЗель Next (фургон/борт)', tier: 4, origin: 'ussr_rf', bodyTemplate: 'van' },
  { name: 'Ford Transit / Sprinter', tier: 4, origin: 'import', bodyTemplate: 'van' },
  { name: 'ГАЗ-66 «Шишига»', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6' },
  { name: 'ЗИЛ-130 / ГАЗон Next (4×2)', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6' },
  { name: 'Урал-4320', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'ural4320' },
  { name: 'КамАЗ-4310', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6', implementedId: 'kamaz4310' },
  { name: 'КамАЗ-43118 (6×6)', tier: 5, origin: 'ussr_rf', bodyTemplate: 'truck_6x6' },
  { name: 'МАЗ-5440 (4×2)', tier: 6, origin: 'ussr_rf', bodyTemplate: 'semi_tractor' },
  { name: 'КамАЗ-5490 (K5)', tier: 6, origin: 'ussr_rf', bodyTemplate: 'semi_tractor' },
  { name: 'Volvo FH / Scania R', tier: 6, origin: 'import', bodyTemplate: 'semi_tractor' },
  { name: 'КрАЗ-255Б «Лаптёжник»', tier: 7, origin: 'ussr_rf', bodyTemplate: 'truck_6x6' },
  { name: 'МАЗ-537 (8×8)', tier: 7, origin: 'ussr_rf', bodyTemplate: 'semi_tractor' },
];
