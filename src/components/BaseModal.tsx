import { Check, PaintBucket, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import {
  BETA_ONLY_ZHIGULI,
  DEFAULT_TUNING,
  DIFF_MODE_OPTIONS,
  ENGINE_STAGE_OPTIONS,
  SOVIET_PAINTS,
  TIRE_COMPOUND_OPTIONS,
  UPGRADE_CATALOG,
  VEHICLE_SPECS,
  VISIBLE_VEHICLE_ORDER,
} from '../game/constants';
import type { SaveState, UpgradeId, VehicleId, VehicleTuning } from '../game/types';

interface BaseModalProps {
  save: SaveState;
  trailerAttached: boolean;
  onClose: () => void;
  onSwitchVehicle: (id: VehicleId) => void;
  onToggleTrailer: () => void;
  onPaint: (hex: string) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onUpdateTuning: (patch: Partial<VehicleTuning>) => void;
  onResetTuning: () => void;
}

export function BaseModal({
  save,
  trailerAttached,
  onClose,
  onSwitchVehicle,
  onToggleTrailer,
  onPaint,
  onBuyUpgrade,
  onUpdateTuning,
  onResetTuning,
}: BaseModalProps) {
  const activeOwned = save.vehicles[save.activeVehicle];
  const spec = VEHICLE_SPECS[save.activeVehicle];
  const tuning = activeOwned.tuning ?? DEFAULT_TUNING;
  const stageInfo =
    ENGINE_STAGE_OPTIONS.find((o) => o.id === tuning.engineStage) ?? ENGINE_STAGE_OPTIONS[0];
  const tireInfo =
    TIRE_COMPOUND_OPTIONS.find((o) => o.id === tuning.tireCompound) ?? TIRE_COMPOUND_OPTIONS[0];
  const diffInfo =
    DIFF_MODE_OPTIONS.find((o) => o.id === tuning.diffMode) ?? DIFF_MODE_OPTIONS[0];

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
                В бете фокус на <span className="font-semibold text-white">Жигули 2105</span>. Остальные 5 машин скрыты из гаража, но доступны для езды через панель диагностики (<span className="font-semibold">F3</span> → Бета).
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
                      <span>{Math.round(v.peakTorqueNm * stageInfo.torqueMult)} Нм</span>
                      <span aria-hidden="true">·</span>
                      <span>{v.isDiesel ? 'Дизель' : 'Бензин'}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Free Cargo Trailer hitch toggle */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/20 bg-[#131d31] px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-white">Двухосный грузовой прицеп</div>
                <div className="text-xs text-slate-400">
                  Подходит ко всей технике · Клавиша быстрого переключения: Y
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
