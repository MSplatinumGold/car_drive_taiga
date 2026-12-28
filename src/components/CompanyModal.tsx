import { useEffect, useState } from 'react';
import {
  ArrowUpCircle,
  Briefcase,
  Coins,
  MapPin,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  BUSINESS_CATALOG,
  BUSINESS_KIND_META,
  calcBusinessCashflow,
  calcBusinessSellPriceRub,
  calcBusinessUpgradeCostRub,
  calcCompanyTotals,
  calcEmployeeImpactPerMin,
  EMPLOYEE_CANDIDATES,
  EMPLOYEE_ROLES,
  getBusinessById,
  getOwnedBusiness,
  isBusinessOwned,
  MAX_COMPANY_EMPLOYEES,
  MAX_UNCOLLECTED_MINUTES,
} from '../game/company';
import { getTotalParkingSlots } from '../game/properties';
import type {
  EmployeeRole,
  HiredEmployeeEntry,
  OwnedBusinessEntry,
  OwnedPropertyEntry,
} from '../game/types';
import type { WorldModeId } from '../game/worldSchema';

type CompanyTab = 'businesses' | 'staff' | 'fleet';

interface CompanyModalProps {
  moneyRub: number;
  ownedBusinesses: OwnedBusinessEntry[];
  employees: HiredEmployeeEntry[];
  ownedProperties: OwnedPropertyEntry[];
  ownedVehicles: ReadonlyArray<{ id: string; name: string; priceRub: number }>;
  worldMode: WorldModeId;
  onClose: () => void;
  onBuyBusiness: (businessId: string) => void;
  onUpgradeBusiness: (businessId: string) => void;
  onSellBusiness: (businessId: string) => void;
  onCollectBusiness: (businessId: string) => void;
  onCollectAll: () => void;
  onTeleportBusiness: (businessId: string) => void;
  onHireEmployee: (role: EmployeeRole, name: string) => void;
  onAssignEmployee: (employeeId: string, businessId: string | null) => void;
  onFireEmployee: (employeeId: string) => void;
}

const TABS: ReadonlyArray<{ id: CompanyTab; label: string }> = [
  { id: 'businesses', label: 'Бизнесы' },
  { id: 'staff', label: 'Персонал' },
  { id: 'fleet', label: 'Автопарк' },
];

export function CompanyModal({
  moneyRub,
  ownedBusinesses,
  employees,
  ownedProperties,
  ownedVehicles,
  worldMode,
  onClose,
  onBuyBusiness,
  onUpgradeBusiness,
  onSellBusiness,
  onCollectBusiness,
  onCollectAll,
  onTeleportBusiness,
  onHireEmployee,
  onAssignEmployee,
  onFireEmployee,
}: CompanyModalProps) {
  const [tab, setTab] = useState<CompanyTab>('businesses');
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 5000);
    return () => window.clearInterval(timer);
  }, []);

  const isCorridor = worldMode === 'russia_corridor';
  const totals = calcCompanyTotals(ownedBusinesses, employees, nowMs);
  const parkingSlots = getTotalParkingSlots(ownedProperties);
  const totalFleetValueRub = ownedVehicles.reduce((sum, v) => sum + v.priceRub, 0);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14]/88 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#0d1526] text-slate-100 shadow-2xl">
        {/* Заголовок */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Briefcase className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold sm:text-lg">Моя компания и бизнесы</h2>
              <p className="text-xs text-slate-400">
                Локальные данные в <span className="font-mono text-slate-300">localStorage</span> · накопление до {MAX_UNCOLLECTED_MINUTES} мин реального времени
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 text-sm font-bold text-emerald-300 tabular-nums">
              {moneyRub.toLocaleString('ru-RU')} ₽
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-400/20 bg-[#111c32] text-slate-300 transition-colors hover:border-slate-300/40 hover:text-white"
              aria-label="Закрыть компанию"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Сводка */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-400/12 bg-[#0a1120] px-4 py-2.5 text-xs sm:px-5">
          <div className="flex flex-wrap items-center gap-3 tabular-nums">
            <span className="text-slate-300">
              Точек:{' '}
              <span className="font-bold text-white">
                {ownedBusinesses.length} / {BUSINESS_CATALOG.length}
              </span>
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">
              Штат:{' '}
              <span className="font-bold text-white">
                {employees.length} / {MAX_COMPANY_EMPLOYEES}
              </span>
              {totals.idleStaffCount > 0 && (
                <span className="ml-1 text-amber-300">({totals.idleStaffCount} без точки)</span>
              )}
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-300">
              Поток:{' '}
              <span
                className={
                  totals.netPerMin >= 0 ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'
                }
              >
                {totals.netPerMin >= 0 ? '+' : ''}
                {totals.netPerMin.toLocaleString('ru-RU')} ₽/мин
              </span>
              {totals.wagesPerMin > 0 && (
                <span className="ml-1 text-slate-400">
                  (ФОТ −{totals.wagesPerMin.toLocaleString('ru-RU')})
                </span>
              )}
            </span>
          </div>
          <button
            onClick={onCollectAll}
            disabled={totals.pendingNetRub <= 0}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
          >
            <Coins className="h-3.5 w-3.5" />
            Собрать всё ({totals.pendingNetRub.toLocaleString('ru-RU')} ₽)
          </button>
        </div>

        {/* Вкладки */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-400/15 bg-[#0a1120]/70 px-4 py-2 sm:px-5">
          {TABS.map((t) => {
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`shrink-0 cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-400/20 bg-[#111c32] text-slate-300 hover:border-slate-300/40'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        {/* Контент */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {tab === 'businesses' && (
            <div className="grid gap-3 sm:grid-cols-2">
              {BUSINESS_CATALOG.map((spec) => {
                const meta = BUSINESS_KIND_META[spec.kind];
                const roleMeta = EMPLOYEE_ROLES[spec.preferredRole];
                const entry = getOwnedBusiness(spec.id, ownedBusinesses);
                const owned = Boolean(entry);
                const cf = entry ? calcBusinessCashflow(spec, entry, employees, nowMs) : null;
                const upgCost = entry ? calcBusinessUpgradeCostRub(spec, entry.level) : 0;
                const sellRub = calcBusinessSellPriceRub(spec, entry?.level ?? 1);
                const canAffordBuy = moneyRub >= spec.priceRub;

                return (
                  <div
                    key={spec.id}
                    className={`flex flex-col justify-between gap-3 rounded-xl border p-4 ${
                      owned
                        ? 'border-emerald-400/40 bg-emerald-500/8'
                        : 'border-slate-400/20 bg-[#111c32]'
                    }`}
                  >
                    <div className="flex flex-col gap-2">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-100">{spec.name}</div>
                          <div className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                            <MapPin className="h-3 w-3" />
                            {spec.cityLabel}
                          </div>
                        </div>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}
                        >
                          {meta.label}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400">{spec.description}</p>

                      <div className="flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                        <span className="rounded border border-slate-400/20 bg-[#0b1220] px-2 py-0.5 text-slate-300">
                          База: {spec.baseIncomePerMin.toLocaleString('ru-RU')} ₽/мин
                        </span>
                        <span className={`rounded border px-2 py-0.5 ${roleMeta.badgeCls}`}>
                          Профиль: {roleMeta.label}
                        </span>
                        <span className="rounded border border-slate-400/20 bg-[#0b1220] px-2 py-0.5 text-slate-300">
                          Мест в штате: {cf ? `${cf.assignedCount} / ${spec.maxStaff}` : spec.maxStaff}
                        </span>
                      </div>

                      {entry && cf && (
                        <div className="rounded-lg border border-slate-400/15 bg-[#0b1220] px-3 py-2 text-[11px] tabular-nums">
                          <div className="flex items-center justify-between text-slate-300">
                            <span>Уровень {entry.level} / {spec.maxLevel}</span>
                            <span
                              className={
                                cf.netPerMin >= 0 ? 'font-bold text-emerald-300' : 'font-bold text-rose-300'
                              }
                            >
                              {cf.netPerMin >= 0 ? '+' : ''}
                              {cf.netPerMin.toLocaleString('ru-RU')} ₽/мин
                            </span>
                          </div>
                          <div className="mt-0.5 flex items-center justify-between text-slate-400">
                            <span>
                              Выручка {cf.grossPerMin} · ФОТ −{cf.wagesPerMin}
                            </span>
                            <span>
                              Накоплено ({Math.floor(cf.elapsedMin)} мин):{' '}
                              <span className="font-bold text-amber-200">
                                {cf.pendingNetRub.toLocaleString('ru-RU')} ₽
                              </span>
                            </span>
                          </div>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 border-t border-slate-400/12 pt-2.5">
                      {entry && cf ? (
                        <>
                          <div className="flex gap-2">
                            <button
                              onClick={() => onCollectBusiness(spec.id)}
                              disabled={cf.pendingNetRub <= 0}
                              className="flex-1 cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                            >
                              Собрать {cf.pendingNetRub.toLocaleString('ru-RU')} ₽
                            </button>
                            <button
                              onClick={() => onUpgradeBusiness(spec.id)}
                              disabled={upgCost <= 0 || moneyRub < upgCost}
                              className="flex cursor-pointer items-center gap-1 rounded-lg border border-amber-400/35 bg-amber-500/12 px-2.5 py-1.5 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/22 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              <ArrowUpCircle className="h-3.5 w-3.5" />
                              {upgCost > 0 ? `${upgCost.toLocaleString('ru-RU')} ₽` : 'МАКС'}
                            </button>
                          </div>
                          <div className="flex gap-2">
                            <button
                              onClick={() => onTeleportBusiness(spec.id)}
                              disabled={!isCorridor}
                              className="flex-1 cursor-pointer rounded-lg border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                            >
                              {isCorridor ? 'К точке' : 'Карта Россия'}
                            </button>
                            <button
                              onClick={() => onSellBusiness(spec.id)}
                              className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/12 px-2.5 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/22"
                            >
                              Продать +{sellRub.toLocaleString('ru-RU')} ₽
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          onClick={() => onBuyBusiness(spec.id)}
                          disabled={!canAffordBuy}
                          className="w-full cursor-pointer rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Купить за {spec.priceRub.toLocaleString('ru-RU')} ₽
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {tab === 'staff' && (
            <div className="flex flex-col gap-5">
              {/* Найм */}
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                  <UserPlus className="h-4 w-4 text-amber-400" />
                  Найм сотрудников
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                  {EMPLOYEE_CANDIDATES.map((cand) => {
                    const r = EMPLOYEE_ROLES[cand.role];
                    const canHire =
                      moneyRub >= cand.hireCostRub && employees.length < MAX_COMPANY_EMPLOYEES;
                    return (
                      <div
                        key={cand.key}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-slate-400/20 bg-[#111c32] p-3"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-slate-100">{cand.name}</span>
                            <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${r.badgeCls}`}>
                              {r.label}
                            </span>
                          </div>
                          <p className="mt-1 text-[11px] text-slate-400">{r.shortDesc}</p>
                          <div className="mt-2 text-[11px] text-slate-300 tabular-nums">
                            Зарплата: {cand.wagePerHour.toLocaleString('ru-RU')} ₽/ч ({Math.round(cand.wagePerHour / 60)} ₽/мин)
                          </div>
                        </div>
                        <button
                          onClick={() => onHireEmployee(cand.role, cand.name)}
                          disabled={!canHire}
                          className="w-full cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                        >
                          Нанять ({cand.hireCostRub.toLocaleString('ru-RU')} ₽)
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Текущий штат */}
              <div>
                <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                  <Users className="h-4 w-4 text-emerald-400" />
                  Действующий штат ({employees.length})
                </div>
                {employees.length === 0 ? (
                  <div className="rounded-xl border border-slate-400/15 bg-[#111c32] p-5 text-center text-xs text-slate-400">
                    Сотрудников пока нет. Наймите курьера, механика или водителя выше и назначьте на купленный бизнес.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {employees.map((emp) => {
                      const r = EMPLOYEE_ROLES[emp.role];
                      const currentBiz = emp.businessId ? getBusinessById(emp.businessId) : undefined;
                      const currentOwned =
                        emp.businessId ? getOwnedBusiness(emp.businessId, ownedBusinesses) : undefined;
                      const impact =
                        currentBiz && currentOwned
                          ? calcEmployeeImpactPerMin(currentBiz, currentOwned.level, emp.role)
                          : null;

                      return (
                        <div
                          key={emp.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-400/20 bg-[#111c32] px-3.5 py-2.5"
                        >
                          <div className="min-w-[160px]">
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-bold text-slate-100">{emp.name}</span>
                              <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold ${r.badgeCls}`}>
                                {r.label}
                              </span>
                            </div>
                            <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                              ФОТ: −{Math.round(emp.wagePerHour / 60)} ₽/мин
                              {impact && (
                                <span
                                  className={
                                    impact.netDeltaPerMin >= 0
                                      ? 'ml-2 font-semibold text-emerald-300'
                                      : 'ml-2 font-semibold text-rose-300'
                                  }
                                >
                                  вклад {impact.netDeltaPerMin >= 0 ? '+' : ''}
                                  {impact.netDeltaPerMin} ₽/мин
                                  {impact.isPreferred ? ' (профиль)' : ' (непрофиль)'}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <select
                              value={emp.businessId ?? ''}
                              onChange={(e) =>
                                onAssignEmployee(emp.id, e.target.value ? e.target.value : null)
                              }
                              className="cursor-pointer rounded-lg border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-xs text-slate-200 focus:border-amber-400 focus:outline-none"
                            >
                              <option value="">Без назначения</option>
                              {BUSINESS_CATALOG.filter((b) =>
                                isBusinessOwned(b.id, ownedBusinesses)
                              ).map((b) => {
                                const assignedHere = employees.filter(
                                  (x) => x.businessId === b.id && x.id !== emp.id
                                ).length;
                                const full = assignedHere >= b.maxStaff;
                                const isMatch = b.preferredRole === emp.role;
                                return (
                                  <option key={b.id} value={b.id} disabled={full}>
                                    {b.name} {isMatch ? '★' : ''} ({assignedHere}/{b.maxStaff})
                                  </option>
                                );
                              })}
                            </select>
                            <button
                              onClick={() => onFireEmployee(emp.id)}
                              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-rose-400/30 bg-rose-500/12 text-rose-200 hover:bg-rose-500/22"
                              title="Уволить"
                              aria-label={`Уволить ${emp.name}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'fleet' && (
            <div className="flex flex-col gap-4">
              <div className="grid gap-3 sm:grid-cols-3">
                <div className="rounded-xl border border-slate-400/20 bg-[#111c32] p-3.5">
                  <div className="text-[11px] text-slate-400">Моторная техника в гараже</div>
                  <div className="mt-1 text-xl font-bold text-white tabular-nums">
                    {ownedVehicles.length} шт.
                  </div>
                </div>
                <div className="rounded-xl border border-slate-400/20 bg-[#111c32] p-3.5">
                  <div className="text-[11px] text-slate-400">Парковочная ёмкость</div>
                  <div className="mt-1 text-xl font-bold text-amber-200 tabular-nums">
                    {parkingSlots} мест
                  </div>
                </div>
                <div className="rounded-xl border border-slate-400/20 bg-[#111c32] p-3.5">
                  <div className="text-[11px] text-slate-400">Оценка автопарка</div>
                  <div className="mt-1 text-xl font-bold text-emerald-300 tabular-nums">
                    {totalFleetValueRub.toLocaleString('ru-RU')} ₽
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-slate-400/15 bg-[#111c32] p-4">
                <div className="mb-2.5 flex items-center gap-2 text-sm font-bold text-white">
                  <Truck className="h-4 w-4 text-amber-400" />
                  Состав автопарка компании
                </div>
                <div className="grid gap-2 sm:grid-cols-2">
                  {ownedVehicles.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between rounded-lg border border-slate-400/15 bg-[#0b1220] px-3 py-2 text-xs tabular-nums"
                    >
                      <span className="font-semibold text-slate-200">{v.name}</span>
                      <span className="text-slate-400">
                        {v.priceRub.toLocaleString('ru-RU')} ₽
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-3 text-[11px] text-slate-400">
                  Расширять автопарк можно на б/у авторынке в гараже, а парковочные места — покупкой домов и гаражей в разделе «Недвижимость».
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
