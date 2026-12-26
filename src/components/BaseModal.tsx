import { Check, Fuel, PaintBucket, RotateCcw, SlidersHorizontal, Truck, User, Wrench, X } from 'lucide-react';
import {
  CHARACTER_HAT_OPTIONS,
  CHARACTER_JACKET_COLORS,
  CHARACTER_PANTS_COLORS,
} from '../game/characterBuilder';
import {
  BETA_ONLY_ZHIGULI,
  calcPartRepairCostRub,
  calcRefuelCostRub,
  DEFAULT_TUNING,
  DIFF_MODE_OPTIONS,
  ENGINE_STAGE_OPTIONS,
  REPAIR_FULL_COST_RUB,
  SOVIET_PAINTS,
  TIRE_COMPOUND_OPTIONS,
  TOW_TRUCK_COST_RUB,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  VISIBLE_VEHICLE_ORDER,
} from '../game/constants';
import type {
  CharacterAppearance,
  SaveState,
  UpgradeId,
  VehicleId,
  VehicleLiveryId,
  VehicleTuning,
} from '../game/types';

interface BaseModalProps {
  save: SaveState;
  trailerAttached: boolean;
  onClose: () => void;
  onSwitchVehicle: (id: VehicleId) => void;
  onToggleTrailer: () => void;
  onPaint: (hex: string) => void;
  onSetLivery: (livery: VehicleLiveryId) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onUpdateTuning: (patch: Partial<VehicleTuning>) => void;
  onResetTuning: () => void;
  onRefuel: () => void;
  onRepairPart: (part: keyof typeof REPAIR_FULL_COST_RUB) => void;
  onRepairAll: () => void;
  onTowPaid: () => void;
  onUpdateCharacter: (
    patch: Partial<Pick<CharacterAppearance, 'name' | 'jacketColor' | 'pantsColor' | 'hatKind'>>
  ) => void;
}

export function BaseModal({
  save,
  trailerAttached,
  onClose,
  onSwitchVehicle,
  onToggleTrailer,
  onPaint,
  onSetLivery,
  onBuyUpgrade,
  onUpdateTuning,
  onResetTuning,
  onRefuel,
  onRepairPart,
  onRepairAll,
  onTowPaid,
  onUpdateCharacter,
}: BaseModalProps) {
  const activeOwned = save.vehicles[save.activeVehicle];
  const character = save.economy.character;
  const spec = VEHICLE_SPECS[save.activeVehicle];
  const tuning = activeOwned.tuning ?? DEFAULT_TUNING;
  const stageInfo =
    ENGINE_STAGE_OPTIONS.find((o) => o.id === tuning.engineStage) ?? ENGINE_STAGE_OPTIONS[0];
  const tireInfo =
    TIRE_COMPOUND_OPTIONS.find((o) => o.id === tuning.tireCompound) ?? TIRE_COMPOUND_OPTIONS[0];
  const diffInfo =
    DIFF_MODE_OPTIONS.find((o) => o.id === tuning.diffMode) ?? DIFF_MODE_OPTIONS[0];
  const fuelCapL = spec.fuelCapacityL * (activeOwned.upgrades.extra_tank ? 1.35 : 1.0);
  const fuelMissingL = Math.max(0, fuelCapL - activeOwned.fuelL);
  const refuelCost = calcRefuelCostRub(fuelMissingL, spec.isDiesel);
  const fuelPct = Math.max(0, Math.min(100, (activeOwned.fuelL / Math.max(1, fuelCapL)) * 100));
  const repairParts: Array<{ key: keyof typeof REPAIR_FULL_COST_RUB; label: string }> = [
    { key: 'engine', label: 'Двигатель' },
    { key: 'suspension', label: 'Подвеска' },
    { key: 'brakes', label: 'Тормоза' },
    { key: 'tires', label: 'Шины' },
  ];
  const totalRepairCost = repairParts.reduce(
    (sum, p) => sum + calcPartRepairCostRub(p.key, activeOwned.wear[p.key]),
    0
  );
  const moneyRub = save.economy.moneyRub;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b14]/72 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0e1626] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/15 px-6 py-4">
          <div className="flex items-center gap-3">
            <PaintBucket className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Гараж и тюнинг
              </h2>
              <p className="text-xs text-slate-400">
                Свободная езда · Вся техника, покраска и тюнинг{' '}
                <span className="font-semibold text-emerald-400">бесплатны</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content */}
        <div className="taiga-scroll flex-1 overflow-y-auto p-6">
          <div className="flex flex-col gap-6">
            {/* Vehicle switcher (in beta focused on Zhiguli 2105; others accessible via F3) */}
            {BETA_ONLY_ZHIGULI && (
              <div className="rounded-xl border border-amber-400/25 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
                В бете в гараже доступны <span className="font-semibold text-white">Велосипед «Урал»</span> и <span className="font-semibold text-white">Жигули 2105</span>. Остальные {Math.max(0, VEHICLE_ORDER.length - VISIBLE_VEHICLE_ORDER.length)} машин скрыты и доступны через панель диагностики (<span className="font-semibold">F3</span> → Бета).
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {VISIBLE_VEHICLE_ORDER.map((id) => {
                const v = VEHICLE_SPECS[id];
                const active = save.activeVehicle === id;
                return (
                  <button
                    key={id}
                    onClick={() => onSwitchVehicle(id)}
                    className={`cursor-pointer rounded-xl border p-3.5 text-left transition-colors ${
                      active
                        ? 'border-amber-400 bg-amber-500/12'
                        : 'border-slate-400/20 bg-[#131d31] hover:border-slate-400/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-base font-bold text-white">
                        {v.name}
                      </span>
                      {active && <Check className="h-4 w-4 shrink-0 text-amber-400" />}
                    </div>
                    <div className="mt-0.5 text-[11px] text-slate-300">{v.subtitle}</div>
                    <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-400 tabular-nums">
                      <span>{v.massKg} кг</span>
                      <span aria-hidden="true">·</span>
                      {id === 'bicycle' ? (
                        <span>Педали · до 30 кг</span>
                      ) : (
                        <>
                          <span>{Math.round(v.peakTorqueNm * stageInfo.torqueMult)} Нм</span>
                          <span aria-hidden="true">·</span>
                          <span>{v.isDiesel ? 'Дизель' : 'Бензин'}</span>
                        </>
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[10px] tabular-nums">
                      <span className="text-slate-500">{VEHICLE_CATALOG[id].roleLabel}</span>
                      <span className="font-semibold text-emerald-300">
                        {VEHICLE_CATALOG[id].priceRub === 0
                          ? 'Подарок'
                          : `${VEHICLE_CATALOG[id].priceRub.toLocaleString('ru-RU')} ₽`}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {save.activeVehicle === 'bicycle' ? (
              <div className="rounded-xl border border-emerald-400/25 bg-[#111b2e] px-4 py-3 text-xs text-slate-300">
                <div className="font-semibold text-emerald-300">Дорожный велосипед</div>
                <div className="mt-1">
                  Топливо и ремонт в СТО не требуются. Задний багажник вмещает до 2 мелких коробок (до 30 кг). Прицеп к велосипеду не крепится.
                </div>
              </div>
            ) : (
              <>
                {/* Free Cargo Trailer hitch toggle */}
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/20 bg-[#131d31] px-4 py-3">
                  <div>
                    <div className="text-sm font-semibold text-white">Двухосный грузовой прицеп</div>
                    <div className="text-xs text-slate-400">
                      Подходит ко всем автомобилям · Клавиша быстрого переключения: Y
                    </div>
                  </div>
                  <button
                    onClick={onToggleTrailer}
                    className={`cursor-pointer rounded-lg px-4 py-2 text-xs font-bold transition-colors ${
                      trailerAttached
                        ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                        : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    }`}
                  >
                    {trailerAttached ? 'Отцепить прицеп' : 'Прицепить бесплатно'}
                  </button>
                </div>

                {/* Service Station / Fuel & Repair (Step 17) */}
                <div className="rounded-xl border border-slate-400/20 bg-[#111b2e] p-4">
                  <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-sm font-semibold text-white">
                      <Wrench className="h-4 w-4 text-amber-400" />
                      АЗС и СТО ({spec.name})
                    </div>
                <div className="text-xs font-bold text-emerald-400 tabular-nums">
                  Баланс: {moneyRub.toLocaleString('ru-RU')} ₽
                </div>
              </div>

              {/* Fuel bar + refuel */}
              <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-400/15 bg-[#152038] px-3 py-2.5">
                <div className="min-w-[180px] flex-1">
                  <div className="mb-1 flex items-center justify-between text-xs tabular-nums">
                    <span className="flex items-center gap-1.5 font-semibold text-slate-200">
                      <Fuel className="h-3.5 w-3.5 text-amber-400" />
                      Топливо ({spec.isDiesel ? 'ДТ' : 'АИ-92'})
                    </span>
                    <span className={fuelPct < 20 ? 'font-bold text-rose-400' : 'text-slate-300'}>
                      {activeOwned.fuelL.toFixed(1)} / {fuelCapL.toFixed(0)} л ({Math.round(fuelPct)}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full"
                      style={{
                        width: `${fuelPct}%`,
                        background: fuelPct < 20 ? '#ef4444' : fuelPct < 45 ? '#f59e0b' : '#22c55e',
                      }}
                    />
                  </div>
                </div>
                <button
                  onClick={onRefuel}
                  disabled={refuelCost <= 0}
                  className="cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {refuelCost > 0 ? `Заправить (${refuelCost.toLocaleString('ru-RU')} ₽)` : 'Полный бак'}
                </button>
              </div>

              {/* Wear parts */}
              <div className="grid gap-2 sm:grid-cols-2">
                {repairParts.map(({ key, label }) => {
                  const pct = Math.round(activeOwned.wear[key] * 100);
                  const cost = calcPartRepairCostRub(key, activeOwned.wear[key]);
                  const barColor = pct <= 20 ? '#ef4444' : pct <= 55 ? '#f59e0b' : '#22c55e';
                  return (
                    <div
                      key={key}
                      className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#152038] px-3 py-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
                          <span className="font-semibold text-slate-200">{label}</span>
                          <span style={{ color: barColor }}>{pct}%</span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div className="h-full" style={{ width: `${pct}%`, background: barColor }} />
                        </div>
                      </div>
                      <button
                        onClick={() => onRepairPart(key)}
                        disabled={cost <= 0 || moneyRub < cost}
                        className="shrink-0 cursor-pointer rounded-md border border-slate-400/25 bg-[#0b1220] px-2 py-1 text-[10px] font-semibold text-slate-200 hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        {cost > 0 ? `${cost.toLocaleString('ru-RU')} ₽` : 'ОК'}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                <button
                  onClick={onRepairAll}
                  disabled={totalRepairCost <= 0 || moneyRub < totalRepairCost}
                  className="cursor-pointer rounded-lg bg-emerald-500 px-3.5 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {totalRepairCost > 0
                    ? `Починить всё (${totalRepairCost.toLocaleString('ru-RU')} ₽)`
                    : 'Ремонт не требуется'}
                </button>
                <button
                  onClick={onTowPaid}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-amber-400"
                >
                  <Truck className="h-3.5 w-3.5 text-amber-400" />
                  Эвакуатор ({save.economy.tutorialStage !== 'completed' ? 'бесплатно' : `${TOW_TRUCK_COST_RUB.toLocaleString('ru-RU')} ₽`})
                </button>
              </div>
            </div>
              </>
            )}

            {/* Paint swatches */}
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">
                Покраска кузова ({spec.name})
              </div>
              <div className="flex flex-wrap gap-2">
                {SOVIET_PAINTS.map((p) => {
                  const selected = activeOwned.color.toLowerCase() === p.hex.toLowerCase();
                  return (
                    <button
                      key={p.hex}
                      onClick={() => onPaint(p.hex)}
                      className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs transition-colors ${
                        selected
                          ? 'border-amber-400 bg-white/10 text-white'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-300 hover:border-slate-400/40'
                      }`}
                    >
                      <span
                        className="h-4 w-4 rounded-sm border border-white/25"
                        style={{ background: p.hex }}
                      />
                      {p.name}
                    </button>
                  );
                })}
              </div>
              {VEHICLE_CATALOG[save.activeVehicle].isTaxiEligible && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-300">Оформление:</span>
                  {(
                    [
                      { id: 'stock', label: 'Обычный' },
                      { id: 'taxi', label: 'Такси' },
                    ] as const
                  ).map((opt) => {
                    const active = (activeOwned.livery ?? 'stock') === opt.id;
                    return (
                      <button
                        key={opt.id}
                        onClick={() => onSetLivery(opt.id)}
                        className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                          active
                            ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                            : 'border-slate-400/20 bg-[#131d31] text-slate-300 hover:border-slate-400/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Detailed Mechanical Tuning */}
            <div className="rounded-xl border border-slate-400/20 bg-[#111b2e] p-4">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-white">
                  <SlidersHorizontal className="h-4 w-4 text-amber-400" />
                  Тонкая настройка ({spec.name})
                </div>
                <button
                  onClick={onResetTuning}
                  className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 px-2.5 py-1 text-[11px] text-slate-300 hover:border-amber-400/60 hover:text-white"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Сброс в сток
                </button>
              </div>

              <div className="flex flex-col gap-4">
                {/* Engine Stage */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">Двигатель</span>
                    <span className="text-[11px] text-amber-300">{stageInfo.desc}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {ENGINE_STAGE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => onUpdateTuning({ engineStage: opt.id })}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                          tuning.engineStage === opt.id
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-400/20 bg-[#152038] text-slate-300 hover:border-slate-400/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tire Compound */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">Резина (асфальт / лёд)</span>
                    <span className="text-[11px] text-amber-300">{tireInfo.desc}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {TIRE_COMPOUND_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => onUpdateTuning({ tireCompound: opt.id })}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                          tuning.tireCompound === opt.id
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-400/20 bg-[#152038] text-slate-300 hover:border-slate-400/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Differential */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-200">Дифференциал</span>
                    <span className="text-[11px] text-amber-300">{diffInfo.desc}</span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {DIFF_MODE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        onClick={() => onUpdateTuning({ diffMode: opt.id })}
                        className={`cursor-pointer rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
                          tuning.diffMode === opt.id
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-400/20 bg-[#152038] text-slate-300 hover:border-slate-400/40'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Sliders */}
                <div className="grid gap-3 pt-1 sm:grid-cols-2">
                  <TuningSlider
                    label="Выворот руля"
                    value={tuning.steeringLockDeg}
                    min={32}
                    max={50}
                    step={1}
                    display={`${tuning.steeringLockDeg}°`}
                    onChange={(v) => onUpdateTuning({ steeringLockDeg: v })}
                  />
                  <TuningSlider
                    label="Клиренс (посадка)"
                    value={tuning.rideHeightCm}
                    min={-7}
                    max={8}
                    step={1}
                    display={`${tuning.rideHeightCm > 0 ? '+' : ''}${tuning.rideHeightCm} см`}
                    onChange={(v) => onUpdateTuning({ rideHeightCm: v })}
                  />
                  <TuningSlider
                    label="Жёсткость пружин"
                    value={tuning.springRateMult}
                    min={0.7}
                    max={1.6}
                    step={0.05}
                    display={`${Math.round(tuning.springRateMult * 100)}%`}
                    onChange={(v) => onUpdateTuning({ springRateMult: v })}
                  />
                  <TuningSlider
                    label="Главная пара (редуктор)"
                    value={tuning.finalDriveMult}
                    min={0.85}
                    max={1.2}
                    step={0.01}
                    display={`${(spec.finalDrive * tuning.finalDriveMult).toFixed(2)}`}
                    onChange={(v) => onUpdateTuning({ finalDriveMult: v })}
                  />
                  <TuningSlider
                    label="Развал передний"
                    value={tuning.frontCamberDeg}
                    min={-8}
                    max={0}
                    step={0.5}
                    display={`${tuning.frontCamberDeg.toFixed(1)}°`}
                    onChange={(v) => onUpdateTuning({ frontCamberDeg: v })}
                  />
                  <TuningSlider
                    label="Развал задний"
                    value={tuning.rearCamberDeg}
                    min={-5}
                    max={0}
                    step={0.5}
                    display={`${tuning.rearCamberDeg.toFixed(1)}°`}
                    onChange={(v) => onUpdateTuning({ rearCamberDeg: v })}
                  />
                  <TuningSlider
                    label="Баланс тормозов (перед)"
                    value={tuning.brakeBiasFront}
                    min={0.5}
                    max={0.78}
                    step={0.01}
                    display={`${Math.round(tuning.brakeBiasFront * 100)}% / ${Math.round((1 - tuning.brakeBiasFront) * 100)}%`}
                    onChange={(v) => onUpdateTuning({ brakeBiasFront: v })}
                  />
                </div>
              </div>
            </div>

            {/* All Free Tuning Upgrades */}
            <div>
              <div className="mb-2 text-xs font-semibold text-slate-300">
                Обвес и оснащение (всё бесплатно)
              </div>
              <div className="grid gap-2.5 sm:grid-cols-2">
                {UPGRADE_CATALOG.map((up) => {
                  const owned = activeOwned.upgrades[up.id];
                  return (
                    <div
                      key={up.id}
                      className="flex flex-col justify-between gap-2 rounded-xl border border-slate-400/20 bg-[#131d31] p-3.5"
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{up.name}</span>
                          <span
                            className={`text-xs font-semibold ${
                              owned ? 'text-emerald-400' : 'text-amber-300'
                            }`}
                          >
                            {owned ? 'Установлено' : 'Бесплатно'}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-slate-400">{up.description}</p>
                      </div>
                      {!owned && (
                        <button
                          onClick={() => onBuyUpgrade(up.id)}
                          className="cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400"
                        >
                          Поставить
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-slate-400/20 bg-[#131d31] p-4">
              <div className="mb-3 flex items-center gap-2 text-xs font-semibold tracking-wider text-slate-300 uppercase">
                <User className="h-4 w-4 text-amber-400" />
                Персонаж (виден в салоне и в сети)
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex flex-col gap-1 text-xs">
                  <span className="text-slate-400">Имя / позывной</span>
                  <input
                    type="text"
                    maxLength={20}
                    value={character.name}
                    onChange={(e) => onUpdateCharacter({ name: e.target.value })}
                    className="rounded-lg border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-sm text-white outline-none focus:border-amber-400"
                    placeholder="Водитель"
                  />
                </label>

                <div className="flex flex-col gap-1 text-xs">
                  <span className="text-slate-400">Головной убор</span>
                  <div className="grid grid-cols-4 gap-1.5">
                    {CHARACTER_HAT_OPTIONS.map((hat) => {
                      const active = character.hatKind === hat.id;
                      return (
                        <button
                          key={hat.id}
                          onClick={() => onUpdateCharacter({ hatKind: hat.id })}
                          className={`cursor-pointer rounded-lg border px-1.5 py-1.5 text-[11px] font-semibold transition-colors ${
                            active
                              ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                              : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-300/40'
                          }`}
                        >
                          {hat.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 text-xs">
                  <span className="text-slate-400">Куртка</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CHARACTER_JACKET_COLORS.map((c) => {
                      const active = character.jacketColor.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.hex}
                          title={c.label}
                          onClick={() => onUpdateCharacter({ jacketColor: c.hex })}
                          className={`h-7 w-7 cursor-pointer rounded-md border-2 transition-transform ${
                            active ? 'scale-105 border-amber-400' : 'border-slate-600/60 hover:border-slate-300'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 text-xs">
                  <span className="text-slate-400">Штаны</span>
                  <div className="flex flex-wrap gap-1.5">
                    {CHARACTER_PANTS_COLORS.map((c) => {
                      const active = character.pantsColor.toLowerCase() === c.hex.toLowerCase();
                      return (
                        <button
                          key={c.hex}
                          title={c.label}
                          onClick={() => onUpdateCharacter({ pantsColor: c.hex })}
                          className={`h-7 w-7 cursor-pointer rounded-md border-2 transition-transform ${
                            active ? 'scale-105 border-amber-400' : 'border-slate-600/60 hover:border-slate-300'
                          }`}
                          style={{ backgroundColor: c.hex }}
                        />
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function TuningSlider({
  label,
  value,
  min,
  max,
  step,
  display,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  display: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex flex-col gap-1 text-xs">
      <div className="flex items-center justify-between">
        <span className="text-slate-300">{label}</span>
        <span className="font-mono font-semibold text-amber-300 tabular-nums">{display}</span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(parseFloat(e.target.value))}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-slate-700 accent-amber-400"
      />
    </label>
  );
}
