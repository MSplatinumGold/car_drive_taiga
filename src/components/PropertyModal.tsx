import { useState } from 'react';
import { Building2, Car, Home, MapPin, Wrench, X } from 'lucide-react';
import {
  BASE_FREE_PARKING_SLOTS,
  calcPropertySellPriceRub,
  getBestPropertyRepairDiscountPct,
  getTotalParkingSlots,
  isPropertyOwned,
  PROPERTY_CATALOG,
  PROPERTY_KIND_META,
  type PropertyKind,
} from '../game/properties';
import type { OwnedPropertyEntry } from '../game/types';
import type { WorldModeId } from '../game/worldSchema';

type PropertyFilter = 'all' | 'owned' | 'garage' | 'living';

interface PropertyModalProps {
  moneyRub: number;
  ownedProperties: OwnedPropertyEntry[];
  worldMode: WorldModeId;
  onClose: () => void;
  onBuy: (propertyId: string) => void;
  onSell: (propertyId: string) => void;
  onTeleport: (propertyId: string) => void;
}

const FILTER_TABS: ReadonlyArray<{ id: PropertyFilter; label: string }> = [
  { id: 'all', label: 'Все' },
  { id: 'owned', label: 'Мои объекты' },
  { id: 'garage', label: 'Гаражи' },
  { id: 'living', label: 'Дома и дачи' },
];

export function PropertyModal({
  moneyRub,
  ownedProperties,
  worldMode,
  onClose,
  onBuy,
  onSell,
  onTeleport,
}: PropertyModalProps) {
  const [filter, setFilter] = useState<PropertyFilter>('all');
  const totalSlots = getTotalParkingSlots(ownedProperties);
  const repairDiscountPct = getBestPropertyRepairDiscountPct(ownedProperties);
  const isCorridor = worldMode === 'russia_corridor';

  const visible = PROPERTY_CATALOG.filter((p) => {
    if (filter === 'owned') return isPropertyOwned(p.id, ownedProperties);
    if (filter === 'garage') return p.kind === 'garage';
    if (filter === 'living') return p.kind === 'house' || p.kind === 'dacha';
    return true;
  });

  const renderIcon = (kind: PropertyKind) => {
    if (kind === 'garage') return <Car className="h-4 w-4 text-amber-300" />;
    if (kind === 'dacha') return <Home className="h-4 w-4 text-emerald-300" />;
    return <Building2 className="h-4 w-4 text-sky-300" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#060a14]/88 p-2 sm:p-4">
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-400/20 bg-[#0d1526] text-slate-100 shadow-2xl">
        {/* Заголовок */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-400/15 px-4 py-3 sm:px-5">
          <div className="flex items-center gap-2.5">
            <Home className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-base font-bold sm:text-lg">Недвижимость: дома и гаражи</h2>
              <p className="text-xs text-slate-400">
                Владение хранится локально на этом устройстве · быстрый переезд и скидка на СТО
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="rounded-lg border border-emerald-400/30 bg-emerald-500/12 px-2.5 py-1 text-sm font-bold text-emerald-300">
              {moneyRub.toLocaleString('ru-RU')} ₽
            </div>
            <button
              onClick={onClose}
              className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-400/20 bg-[#111c32] text-slate-300 transition-colors hover:border-slate-300/40 hover:text-white"
              aria-label="Закрыть недвижимость"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Сводка */}
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-400/12 bg-[#0a1120] px-4 py-2.5 text-xs sm:px-5">
          <span className="text-slate-300">
            В собственности:{' '}
            <span className="font-bold text-white">
              {ownedProperties.length} / {PROPERTY_CATALOG.length}
            </span>
          </span>
          <span className="text-slate-500">·</span>
          <span className="text-slate-300">
            Парковочных мест:{' '}
            <span className="font-bold text-amber-200">{totalSlots}</span>{' '}
            <span className="text-slate-500">(база {BASE_FREE_PARKING_SLOTS})</span>
          </span>
          <span className="text-slate-500">·</span>
          <span className="inline-flex items-center gap-1 text-slate-300">
            <Wrench className="h-3.5 w-3.5 text-emerald-400" />
            Скидка на ремонт:{' '}
            <span className={repairDiscountPct > 0 ? 'font-bold text-emerald-300' : 'text-slate-400'}>
              {repairDiscountPct > 0 ? `−${repairDiscountPct}%` : 'нет'}
            </span>
          </span>
        </div>

        {/* Фильтры */}
        <div className="flex gap-1.5 overflow-x-auto border-b border-slate-400/15 bg-[#0a1120]/70 px-4 py-2 sm:px-5">
          {FILTER_TABS.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                onClick={() => setFilter(t.id)}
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

        {/* Список объектов */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          {visible.length === 0 ? (
            <div className="rounded-xl border border-slate-400/15 bg-[#111c32] p-6 text-center text-sm text-slate-400">
              В этой категории пока нет объектов.
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {visible.map((spec) => {
                const meta = PROPERTY_KIND_META[spec.kind];
                const owned = isPropertyOwned(spec.id, ownedProperties);
                const canAfford = moneyRub >= spec.priceRub;
                const sellRub = calcPropertySellPriceRub(spec);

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
                        <div className="flex items-center gap-2">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-400/20 bg-[#0b1220]">
                            {renderIcon(spec.kind)}
                          </div>
                          <div>
                            <div className="text-sm font-bold text-slate-100">{spec.name}</div>
                            <div className="inline-flex items-center gap-1 text-[11px] text-slate-400">
                              <MapPin className="h-3 w-3" />
                              {spec.cityLabel}
                            </div>
                          </div>
                        </div>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${meta.badgeCls}`}>
                          {meta.label}
                        </span>
                      </div>

                      <p className="text-xs text-slate-400">{spec.description}</p>

                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="rounded border border-slate-400/20 bg-[#0b1220] px-2 py-0.5 text-slate-300">
                          Парковка: +{spec.parkingSlots} мест
                        </span>
                        {spec.repairDiscountPct > 0 && (
                          <span className="rounded border border-emerald-400/30 bg-emerald-500/12 px-2 py-0.5 text-emerald-300">
                            СТО −{spec.repairDiscountPct}%
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 border-t border-slate-400/12 pt-2.5">
                      {owned ? (
                        <div className="flex gap-2">
                          <button
                            onClick={() => onTeleport(spec.id)}
                            disabled={!isCorridor}
                            title={
                              isCorridor
                                ? 'Переместиться к объекту'
                                : 'Переезд доступен на карте Россия'
                            }
                            className="flex-1 cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {isCorridor ? 'К объекту' : 'Карта Россия'}
                          </button>
                          <button
                            onClick={() => onSell(spec.id)}
                            className="cursor-pointer rounded-lg border border-rose-400/35 bg-rose-500/12 px-3 py-1.5 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/22"
                          >
                            Продать +{sellRub.toLocaleString('ru-RU')} ₽
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => onBuy(spec.id)}
                          disabled={!canAfford}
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
        </div>
      </div>
    </div>
  );
}
