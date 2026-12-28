import type { EmployeeRole, HiredEmployeeEntry, OwnedBusinessEntry } from './types';
import { RUSSIA_CORRIDOR_MANIFEST } from './worldSchema';

export type BusinessKind = 'cafe' | 'gas_station' | 'service' | 'hotel' | 'depot';

export interface BusinessSpec {
  id: string;
  kind: BusinessKind;
  name: string;
  cityLabel: string;
  poiId: string;
  description: string;
  priceRub: number;
  baseIncomePerMin: number;
  maxLevel: number;
  maxStaff: number;
  preferredRole: EmployeeRole;
}

export interface RoleSpec {
  role: EmployeeRole;
  label: string;
  shortDesc: string;
  hireCostRub: number;
  wagePerHour: number;
  badgeCls: string;
}

export interface EmployeeCandidate {
  key: string;
  name: string;
  role: EmployeeRole;
  hireCostRub: number;
  wagePerHour: number;
}

export interface BusinessCashflowBreakdown {
  grossPerMin: number;
  wagesPerMin: number;
  netPerMin: number;
  assignedCount: number;
  matchingRoleCount: number;
  elapsedMin: number;
  pendingNetRub: number;
  pendingGrossRub: number;
  pendingWagesRub: number;
}

export const BUSINESS_SELL_BACK_RATIO = 0.7;
export const MAX_BUSINESS_LEVEL = 5;
export const MAX_UNCOLLECTED_MINUTES = 120;
export const MAX_COMPANY_EMPLOYEES = 30;
export const LEVEL_INCOME_BONUS = 0.3;
export const PREFERRED_ROLE_BONUS = 0.35;
export const OTHER_ROLE_BONUS = 0.18;

export const BUSINESS_KIND_META: Record<
  BusinessKind,
  { label: string; badgeCls: string }
> = {
  cafe: {
    label: 'Кафе',
    badgeCls: 'border-emerald-400/40 bg-emerald-500/15 text-emerald-200',
  },
  gas_station: {
    label: 'АЗС',
    badgeCls: 'border-amber-400/40 bg-amber-500/15 text-amber-200',
  },
  service: {
    label: 'Автосервис',
    badgeCls: 'border-orange-400/40 bg-orange-500/15 text-orange-200',
  },
  hotel: {
    label: 'Мотель',
    badgeCls: 'border-sky-400/40 bg-sky-500/15 text-sky-200',
  },
  depot: {
    label: 'Логистика',
    badgeCls: 'border-violet-400/40 bg-violet-500/15 text-violet-200',
  },
};

export const EMPLOYEE_ROLES: Record<EmployeeRole, RoleSpec> = {
  courier: {
    role: 'courier',
    label: 'Курьер',
    shortDesc: 'Усиливает кафе и мотели (+35% выручки профильным точкам)',
    hireCostRub: 4_500,
    wagePerHour: 3_600,
    badgeCls: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-200',
  },
  mechanic: {
    role: 'mechanic',
    label: 'Механик',
    shortDesc: 'Усиливает АЗС и автосервисы (+35% выручки профильным точкам)',
    hireCostRub: 6_500,
    wagePerHour: 4_800,
    badgeCls: 'border-amber-400/35 bg-amber-500/12 text-amber-200',
  },
  driver: {
    role: 'driver',
    label: 'Водитель',
    shortDesc: 'Усиливает базы доставки и дальние мотели (+35% профильным)',
    hireCostRub: 8_500,
    wagePerHour: 6_000,
    badgeCls: 'border-sky-400/35 bg-sky-500/12 text-sky-200',
  },
};

export const EMPLOYEE_ROLE_ORDER: readonly EmployeeRole[] = ['courier', 'mechanic', 'driver'];

export const EMPLOYEE_CANDIDATES: readonly EmployeeCandidate[] = [
  { key: 'cand_courier_1', name: 'Илья Соколов', role: 'courier', hireCostRub: 4_500, wagePerHour: 3_600 },
  { key: 'cand_courier_2', name: 'Анна Белова', role: 'courier', hireCostRub: 4_500, wagePerHour: 3_600 },
  { key: 'cand_mech_1', name: 'Виктор Громов', role: 'mechanic', hireCostRub: 6_500, wagePerHour: 4_800 },
  { key: 'cand_mech_2', name: 'Сергей Панов', role: 'mechanic', hireCostRub: 6_500, wagePerHour: 4_800 },
  { key: 'cand_driver_1', name: 'Олег Кузнецов', role: 'driver', hireCostRub: 8_500, wagePerHour: 6_000 },
  { key: 'cand_driver_2', name: 'Дмитрий Орлов', role: 'driver', hireCostRub: 8_500, wagePerHour: 6_000 },
];

export const BUSINESS_CATALOG: readonly BusinessSpec[] = [
  {
    id: 'biz_mid1_cafe',
    kind: 'cafe',
    name: 'Кафе «У трассы»',
    cityLabel: 'Перегон · 3160 км (усл.)',
    poiId: 'poi_mid1_cafe',
    description: 'Горячее питание и кофе для дальнобойщиков. Стабильная первая точка.',
    priceRub: 95_000,
    baseIncomePerMin: 240,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 3,
    preferredRole: 'courier',
  },
  {
    id: 'biz_mid1_gas',
    kind: 'gas_station',
    name: 'АЗС «Полевая»',
    cityLabel: 'Перегон · Сибирь',
    poiId: 'poi_mid1_gas',
    description: 'Топливный комплекс на длинном перегоне между Москвой и Обью.',
    priceRub: 165_000,
    baseIncomePerMin: 400,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 3,
    preferredRole: 'mechanic',
  },
  {
    id: 'biz_msk_gas',
    kind: 'gas_station',
    name: 'АЗС на выезде из Москвы',
    cityLabel: 'Москва',
    poiId: 'poi_msk_gas',
    description: 'Высокий поток легковушек и грузовиков на восточном выезде из столицы.',
    priceRub: 190_000,
    baseIncomePerMin: 460,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 3,
    preferredRole: 'mechanic',
  },
  {
    id: 'biz_mid2_gas',
    kind: 'gas_station',
    name: 'АЗС «Перевал»',
    cityLabel: 'Перегон · Дальний Восток',
    poiId: 'poi_mid2_gas',
    description: 'Заправка перед приморскими сопками с устойчивой маржой на дизеле.',
    priceRub: 215_000,
    baseIncomePerMin: 520,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 3,
    preferredRole: 'mechanic',
  },
  {
    id: 'biz_kamen_service',
    kind: 'service',
    name: 'Автосервис «Обь-Моторс»',
    cityLabel: 'Камень-на-Оби',
    poiId: 'poi_kamen_garage',
    description: 'Посты ремонта подвески, моторов и шиномонтажа для сибирских трасс.',
    priceRub: 240_000,
    baseIncomePerMin: 580,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 4,
    preferredRole: 'mechanic',
  },
  {
    id: 'biz_mid1_hotel',
    kind: 'hotel',
    name: 'Мотель «Дубрава»',
    cityLabel: 'Перегон · Центр',
    poiId: 'poi_mid1_hotel',
    description: 'Охраняемая стоянка и номера для экипажей на середине маршрута.',
    priceRub: 285_000,
    baseIncomePerMin: 680,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 4,
    preferredRole: 'courier',
  },
  {
    id: 'biz_mid2_hotel',
    kind: 'hotel',
    name: 'Мотель «Тайга»',
    cityLabel: 'Перегон · Сибирь',
    poiId: 'poi_mid2_hotel',
    description: 'Крупная стоянка фур и ночлег на восточном плече трассы.',
    priceRub: 310_000,
    baseIncomePerMin: 740,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 4,
    preferredRole: 'driver',
  },
  {
    id: 'biz_vl_depot',
    kind: 'depot',
    name: 'База доставки «Золотой Рог»',
    cityLabel: 'Владивосток',
    poiId: 'poi_vl_port',
    description: 'Крупный логистический терминал у порта с высоким доходом и штатом до 6 человек.',
    priceRub: 460_000,
    baseIncomePerMin: 1_100,
    maxLevel: MAX_BUSINESS_LEVEL,
    maxStaff: 6,
    preferredRole: 'driver',
  },
];

export function getBusinessById(id: string): BusinessSpec | undefined {
  return BUSINESS_CATALOG.find((b) => b.id === id);
}

export function getOwnedBusiness(
  businessId: string,
  owned: readonly OwnedBusinessEntry[]
): OwnedBusinessEntry | undefined {
  return owned.find((b) => b.id === businessId);
}

export function isBusinessOwned(
  businessId: string,
  owned: readonly OwnedBusinessEntry[]
): boolean {
  return owned.some((b) => b.id === businessId);
}

export function calcBusinessSellPriceRub(spec: BusinessSpec, level = 1): number {
  const safeLevel = Math.max(1, Math.min(spec.maxLevel, Math.floor(level)));
  const invested = spec.priceRub + (safeLevel - 1) * Math.round(spec.priceRub * 0.25);
  return Math.max(0, Math.round(invested * BUSINESS_SELL_BACK_RATIO));
}

export function calcBusinessUpgradeCostRub(spec: BusinessSpec, currentLevel: number): number {
  if (currentLevel >= spec.maxLevel) return 0;
  return Math.round(spec.priceRub * 0.55 * Math.max(1, currentLevel));
}

export function getAssignedEmployees(
  businessId: string,
  employees: readonly HiredEmployeeEntry[]
): HiredEmployeeEntry[] {
  return employees.filter((e) => e.businessId === businessId);
}

export function calcEmployeeImpactPerMin(
  spec: BusinessSpec,
  level: number,
  role: EmployeeRole
): { grossBonusPerMin: number; wagePerMin: number; netDeltaPerMin: number; isPreferred: boolean } {
  const safeLevel = Math.max(1, Math.min(spec.maxLevel, Math.floor(level)));
  const levelBase = spec.baseIncomePerMin * (1 + (safeLevel - 1) * LEVEL_INCOME_BONUS);
  const isPreferred = role === spec.preferredRole;
  const grossBonusPerMin = levelBase * (isPreferred ? PREFERRED_ROLE_BONUS : OTHER_ROLE_BONUS);
  const wagePerMin = EMPLOYEE_ROLES[role].wagePerHour / 60;
  return {
    grossBonusPerMin: Math.round(grossBonusPerMin),
    wagePerMin: Math.round(wagePerMin),
    netDeltaPerMin: Math.round(grossBonusPerMin - wagePerMin),
    isPreferred,
  };
}

export function calcBusinessCashflow(
  spec: BusinessSpec,
  entry: OwnedBusinessEntry,
  employees: readonly HiredEmployeeEntry[],
  nowMs: number
): BusinessCashflowBreakdown {
  const safeLevel = Math.max(1, Math.min(spec.maxLevel, Math.floor(entry.level)));
  const levelBase = spec.baseIncomePerMin * (1 + (safeLevel - 1) * LEVEL_INCOME_BONUS);
  const assigned = getAssignedEmployees(spec.id, employees);

  let staffBonusMult = 0;
  let wagesPerHour = 0;
  let matchingRoleCount = 0;
  for (const emp of assigned) {
    if (emp.role === spec.preferredRole) {
      staffBonusMult += PREFERRED_ROLE_BONUS;
      matchingRoleCount += 1;
    } else {
      staffBonusMult += OTHER_ROLE_BONUS;
    }
    wagesPerHour += emp.wagePerHour;
  }

  const grossPerMin = Math.round(levelBase * (1 + staffBonusMult));
  const wagesPerMin = Math.round(wagesPerHour / 60);
  const netPerMin = grossPerMin - wagesPerMin;

  // Ограничиваем накопление 120 минутами реального времени, чтобы долгая пауза не ломала экономику
  const rawElapsedMin = Math.max(0, (nowMs - entry.lastCollectedAt) / 60_000);
  const elapsedMin = Math.min(MAX_UNCOLLECTED_MINUTES, rawElapsedMin);

  const pendingGrossRub = Math.round(grossPerMin * elapsedMin);
  const pendingWagesRub = Math.round(wagesPerMin * elapsedMin);
  const pendingNetRub = Math.max(0, pendingGrossRub - pendingWagesRub);

  return {
    grossPerMin,
    wagesPerMin,
    netPerMin,
    assignedCount: assigned.length,
    matchingRoleCount,
    elapsedMin,
    pendingNetRub,
    pendingGrossRub,
    pendingWagesRub,
  };
}

export function calcCompanyTotals(
  ownedBusinesses: readonly OwnedBusinessEntry[],
  employees: readonly HiredEmployeeEntry[],
  nowMs: number
): {
  grossPerMin: number;
  wagesPerMin: number;
  netPerMin: number;
  pendingNetRub: number;
  idleStaffCount: number;
} {
  let grossPerMin = 0;
  let wagesPerMin = 0;
  let pendingNetRub = 0;

  for (const entry of ownedBusinesses) {
    const spec = getBusinessById(entry.id);
    if (!spec) continue;
    const cf = calcBusinessCashflow(spec, entry, employees, nowMs);
    grossPerMin += cf.grossPerMin;
    wagesPerMin += cf.wagesPerMin;
    pendingNetRub += cf.pendingNetRub;
  }

  // Свободные сотрудники также числятся в фонде зарплат, чтобы найм не был бесплатным
  let idleStaffCount = 0;
  for (const emp of employees) {
    const assignedExists =
      emp.businessId !== null && ownedBusinesses.some((b) => b.id === emp.businessId);
    if (!assignedExists) {
      idleStaffCount += 1;
      wagesPerMin += Math.round(emp.wagePerHour / 60);
    }
  }

  return {
    grossPerMin,
    wagesPerMin,
    netPerMin: grossPerMin - wagesPerMin,
    pendingNetRub,
    idleStaffCount,
  };
}

export function getBusinessSpawnCoords(
  spec: BusinessSpec
): { x: number; z: number } | null {
  const poi = RUSSIA_CORRIDOR_MANIFEST.pois.find((p) => p.id === spec.poiId);
  if (!poi) return null;
  const offX = poi.parkingOffset?.x ?? 0;
  const offZ = poi.parkingOffset?.z ?? 14;
  return { x: poi.x + offX, z: poi.z + offZ };
}
