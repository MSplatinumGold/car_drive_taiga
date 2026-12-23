import { useState } from 'react';
import { Check, Fuel, PaintBucket, Wrench, X } from 'lucide-react';
import {
  REPAIR_PRICES,
  SOVIET_PAINTS,
  UPGRADE_CATALOG,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
} from '../game/constants';
import type { DamageState, SaveState, UpgradeId, VehicleId } from '../game/types';

interface BaseModalProps {
  save: SaveState;
  trailerAttached: boolean;
  onClose: () => void;
  onSwitchVehicle: (id: VehicleId) => void;
  onToggleTrailer: () => void;
  onPaint: (hex: string) => void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onRefuel: () => void;
  onBuyJerrycan: () => void;
  onRepair: (part: keyof DamageState | 'all') => void;
}

type TabId = 'garage' | 'service';

const DAMAGE_LABELS: Record<keyof DamageState, string> = {
  body: 'Кузов (вмятины и снег)',
  engine: 'Двигатель',
  suspension: 'Подвеска',
  transmission: 'Коробка передач',
  fuelTank: 'Топливный бак',
};

export function BaseModal({
  save,
  trailerAttached,
  onClose,
  onSwitchVehicle,
  onToggleTrailer,
  onPaint,
  onBuyUpgrade,
  onRefuel,
  onBuyJerrycan,
  onRepair,
}: BaseModalProps) {
  const [tab, setTab] = useState<TabId>('garage');
  const activeOwned = save.vehicles[save.activeVehicle];
  const spec = VEHICLE_SPECS[save.activeVehicle];
  const cap = spec.fuelCapacityL + (activeOwned.upgrades.extra_tank ? 20 : 0);

  const hasDamage = (Object.keys(REPAIR_PRICES) as Array<keyof DamageState>).some(
    (k) => activeOwned.damage[k] < 99.5
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b14]/72 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0e1626] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/15 px-6 py-4">
          <div>
            <h2 className="font-display text-xl font-bold text-white">
              Гараж и тюнинг
            </h2>
            <p className="text-xs text-slate-400">
              Свободная езда · Вся советская техника, тюнинг и ремонт{' '}
              <span className="font-semibold text-emerald-400">бесплатны</span>
            </p>
          </div>
          <button
            onClick={onClose}
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 border-b border-slate-400/15 bg-[#0a101d] px-6 py-2">
          <button
            onClick={() => setTab('garage')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'garage' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <PaintBucket className="h-3.5 w-3.5" />
            Техника и тюнинг
          </button>
          <button
            onClick={() => setTab('service')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
              tab === 'service' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Wrench className="h-3.5 w-3.5" />
            Ремонт и АЗС
          </button>
        </div>

        {/* Content */}
        <div className="taiga-scroll flex-1 overflow-y-auto p-6">
          {tab === 'garage' && (
            <div className="flex flex-col gap-6">
              {/* All 6 Soviet vehicles switcher */}
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {VEHICLE_ORDER.map((id) => {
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
                        <span>{v.peakTorqueNm} Нм</span>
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

              {/* All 10 Free Tuning Upgrades */}
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">
                  Тюнинг и оснащение (всё бесплатно)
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
          )}

          {tab === 'service' && (
            <div className="flex flex-col gap-5">
              {/* Fuel pump */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/20 bg-[#131d31] p-4">
                <div className="flex items-center gap-3">
                  <Fuel className="h-6 w-6 text-amber-400" />
                  <div>
                    <div className="font-semibold text-white">Заправка и канистры</div>
                    <div className="text-xs text-slate-400 tabular-nums">
                      Бак: {activeOwned.fuel.toFixed(1)} / {cap} л · Канистр с собой: {activeOwned.jerrycans}/4
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    onClick={onRefuel}
                    className="cursor-pointer rounded-lg bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
                  >
                    Заправить до полного
                  </button>
                  <button
                    onClick={onBuyJerrycan}
                    className="cursor-pointer rounded-lg border border-slate-400/30 bg-[#0e1626] px-3.5 py-2 text-xs font-semibold text-slate-100 hover:border-amber-400/60"
                  >
                    +1 канистра бесплатно
                  </button>
                </div>
              </div>

              {/* Repairs */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-300">Поузловой ремонт</span>
                  {hasDamage && (
                    <button
                      onClick={() => onRepair('all')}
                      className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-bold text-slate-950 hover:bg-emerald-400"
                    >
                      Починить всё бесплатно
                    </button>
                  )}
                </div>
                {(Object.keys(REPAIR_PRICES) as Array<keyof DamageState>).map((k) => {
                  const pct = Math.round(activeOwned.damage[k]);
                  const needFix = pct < 100;
                  return (
                    <div
                      key={k}
                      className="flex items-center justify-between gap-4 rounded-lg border border-slate-400/15 bg-[#131d31] px-4 py-2.5"
                    >
                      <div className="flex-1">
                        <div className="flex justify-between text-xs">
                          <span className="font-medium text-white">{DAMAGE_LABELS[k]}</span>
                          <span className="tabular-nums text-slate-300">{pct}%</span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                          <div
                            className="h-full"
                            style={{
                              width: `${pct}%`,
                              background: pct > 70 ? '#22c55e' : pct > 38 ? '#f59e0b' : '#ef4444',
                            }}
                          />
                        </div>
                      </div>
                      <button
                        onClick={() => onRepair(k)}
                        disabled={!needFix}
                        className={`min-w-[104px] cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold ${
                          needFix
                            ? 'border border-amber-400/40 bg-amber-500/15 text-amber-200 hover:bg-amber-500/30'
                            : 'cursor-default border border-slate-400/10 text-slate-500'
                        }`}
                      >
                        {needFix ? 'Починить' : 'Исправно'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
