import type { OwnedPropertyEntry } from './types';
import { RUSSIA_CORRIDOR_MANIFEST } from './worldSchema';

export type PropertyKind = 'garage' | 'house' | 'dacha';

export interface PropertySpec {
  id: string;
  kind: PropertyKind;
  name: string;
  cityLabel: string;
  poiId: string;
  description: string;
  priceRub: number;
  parkingSlots: number;
  repairDiscountPct: number;
}

export const PROPERTY_SELL_BACK_RATIO = 0.75;
export const BASE_FREE_PARKING_SLOTS = 2;

export const PROPERTY_KIND_META: Record<
  PropertyKind,
  { label: string; badgeCls: string }
> = {
  garage: {
    label: 'Гараж',
    badgeCls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  house: {
    label: 'Дом',
    badgeCls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  },
  dacha: {
    label: 'Дача',
    badgeCls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  },
};

export const PROPERTY_CATALOG: readonly PropertySpec[] = [
  {
    id: 'prop_village_house',
    kind: 'dacha',
    name: 'Изба в Берёзовке',
    cityLabel: 'Перегон · Берёзовка',
    poiId: 'poi_mid1_village',
    description: 'Тихий деревянный дом у трассы для отдыха и пересадки на маршруте.',
    priceRub: 120_000,
    parkingSlots: 2,
    repairDiscountPct: 5,
  },
  {
    id: 'prop_kamen_garage',
    kind: 'garage',
    name: 'Тёплый гараж на Оби',
    cityLabel: 'Камень-на-Оби',
    poiId: 'poi_kamen_garage',
    description: 'Сибирская база с ямой и верстаком: точка спавна и скидка 15% на ремонт.',
    priceRub: 145_000,
    parkingSlots: 4,
    repairDiscountPct: 15,
  },
  {
    id: 'prop_msk_garage',
    kind: 'garage',
    name: 'Гаражный бокс в Москве',
    cityLabel: 'Москва',
    poiId: 'poi_msk_garage',
    description: 'Капитальный бокс рядом с ГСК и промзоной: скидка 15% на ремонт.',
    priceRub: 185_000,
    parkingSlots: 3,
    repairDiscountPct: 15,
  },
  {
    id: 'prop_vl_garage',
    kind: 'garage',
    name: 'Гараж во Владивостоке',
    cityLabel: 'Владивосток',
    poiId: 'poi_vl_garage',
    description: 'Приморская база на выезде к порту: парковка и скидка 15% на ремонт.',
    priceRub: 210_000,
    parkingSlots: 4,
    repairDiscountPct: 15,
  },
  {
    id: 'prop_kamen_house',
    kind: 'house',
    name: 'Дом у набережной Оби',
    cityLabel: 'Камень-на-Оби',
    poiId: 'poi_kamen_hotel',
    description: 'Просторный дом в центре города рядом с выездом на мост через Обь.',
    priceRub: 240_000,
    parkingSlots: 3,
    repairDiscountPct: 0,
  },
  {
    id: 'prop_msk_house',
    kind: 'house',
    name: 'Квартира у Кольцевой',
    cityLabel: 'Москва',
    poiId: 'poi_msk_hotel',
    description: 'Удобная городская база у восточного выезда из столицы на магистраль.',
    priceRub: 420_000,
    parkingSlots: 2,
    repairDiscountPct: 0,
  },
  {
    id: 'prop_vl_house',
    kind: 'house',
    name: 'Дом с видом на бухту',
    cityLabel: 'Владивосток',
    poiId: 'poi_vl_hotel',
    description: 'Престижный дом на сопках у Золотого Рога и портового терминала.',
    priceRub: 520_000,
    parkingSlots: 3,
    repairDiscountPct: 0,
  },
];

export function getPropertyById(id: string): PropertySpec | undefined {
  return PROPERTY_CATALOG.find((p) => p.id === id);
}

export function isPropertyOwned(
  propertyId: string,
  owned: readonly OwnedPropertyEntry[]
): boolean {
  return owned.some((p) => p.id === propertyId);
}

export function calcPropertySellPriceRub(spec: PropertySpec): number {
  return Math.max(0, Math.round(spec.priceRub * PROPERTY_SELL_BACK_RATIO));
}

export function getTotalParkingSlots(owned: readonly OwnedPropertyEntry[]): number {
  let extra = 0;
  for (const entry of owned) {
    const spec = getPropertyById(entry.id);
    if (spec) extra += spec.parkingSlots;
  }
  return BASE_FREE_PARKING_SLOTS + extra;
}

export function getBestPropertyRepairDiscountPct(
  owned: readonly OwnedPropertyEntry[]
): number {
  let best = 0;
  for (const entry of owned) {
    const spec = getPropertyById(entry.id);
    if (spec && spec.repairDiscountPct > best) {
      best = spec.repairDiscountPct;
    }
  }
  return best;
}

export function applyRepairDiscount(costRub: number, discountPct: number): number {
  if (costRub <= 0 || discountPct <= 0) return costRub;
  return Math.max(0, Math.round((costRub * (100 - Math.min(50, discountPct))) / 100));
}

export function getPropertySpawnCoords(
  spec: PropertySpec
): { x: number; z: number } | null {
  const poi = RUSSIA_CORRIDOR_MANIFEST.pois.find((p) => p.id === spec.poiId);
  if (!poi) return null;
  const offX = poi.parkingOffset?.x ?? 0;
  const offZ = poi.parkingOffset?.z ?? (poi.kind === 'village' ? 14 : 12);
  return { x: poi.x + offX, z: poi.z + offZ };
}
