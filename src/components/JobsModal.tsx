import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Flag,
  MapPin,
  Package,
  RefreshCw,
  ShieldCheck,
  Truck,
  X,
} from 'lucide-react';
import {
  calcVehicleLevel,
  VEHICLE_CARGO_LIMITS,
  VEHICLE_SPECS,
} from '../game/constants';
import {
  formatCargoListSummary,
  type ActiveDeliveryJob,
  type DeliveryJobOffer,
  type JobPayoutResult,
} from '../game/jobs';
import { MISSION_KIND_META } from '../game/missions';
import type { SaveState } from '../game/types';

interface JobsModalProps {
  save: SaveState;
  offers: DeliveryJobOffer[];
  missions: DeliveryJobOffer[];
  activeJob: ActiveDeliveryJob | null;
  lastPayout: JobPayoutResult | null;
  trailerAttached: boolean;
  isBrokenDown: boolean;
  onClose: () => void;
  onRefresh: () => void;
  onAccept: (offerId: string) => void;
  onCancel: () => void;
  onDismissPayout: () => void;
}

const DIFFICULTY_META: Record<
  DeliveryJobOffer['difficulty'],
  { label: string; cls: string }
> = {
  easy: {
    label: 'Лёгкий',
    cls: 'border-emerald-400/35 bg-emerald-500/12 text-emerald-300',
  },
  medium: {
    label: 'Средний',
    cls: 'border-amber-400/35 bg-amber-500/12 text-amber-300',
  },
  hard: {
    label: 'Дальний',
    cls: 'border-rose-400/35 bg-rose-500/12 text-rose-300',
  },
};

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

export function JobsModal({
  save,
  offers,
  missions,
  activeJob,
  lastPayout,
  trailerAttached,
  isBrokenDown,
  onClose,
  onRefresh,
  onAccept,
  onCancel,
  onDismissPayout,
}: JobsModalProps) {
  const [tab, setTab] = useState<'cargo' | 'missions'>('cargo');
  const spec = VEHICLE_SPECS[save.activeVehicle];
  const vOwned = save.vehicles[save.activeVehicle];
  const vLimit = VEHICLE_CARGO_LIMITS[save.activeVehicle];
  const lvl = calcVehicleLevel(vOwned.xp);
  const shownList = tab === 'cargo' ? offers : missions;

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b14]/76 p-4">
      <div className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0e1626] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/15 px-6 py-4">
          <div className="flex items-center gap-3">
            <Package className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Биржа заказов
              </h2>
              <p className="text-xs text-slate-400">
                {spec.name} · ур. {lvl.level} ({vOwned.xp} XP) · лимит{' '}
                <span className="font-semibold text-slate-200">{vLimit.maxPayloadKg} кг</span>
                {trailerAttached ? ' + прицеп 750 кг' : ' (без прицепа)'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Баланс</div>
              <div className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                {save.economy.moneyRub.toLocaleString('ru-RU')} ₽
              </div>
            </div>
            <button
              onClick={onClose}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="taiga-scroll flex-1 overflow-y-auto p-6">
          <div className="flex flex-col gap-5">
            {/* Last delivery payout summary */}
            {lastPayout && (
              <div className="rounded-xl border border-emerald-400/40 bg-emerald-950/35 p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
                    <div>
                      <div className="text-sm font-bold text-emerald-200">
                        Заказ выполнен: {lastPayout.jobTitle}
                      </div>
                      <div className="text-xs text-slate-300">
                        {lastPayout.fromName} → {lastPayout.toName} · доставлено{' '}
                        {lastPayout.deliveredCount}/{lastPayout.expectedCount} · сохранность{' '}
                        {lastPayout.avgIntegrityPct}% · время {fmtTime(lastPayout.elapsedSec)}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={onDismissPayout}
                    className="cursor-pointer rounded-md border border-slate-400/25 px-2 py-1 text-[11px] text-slate-300 hover:border-emerald-400/50 hover:text-white"
                  >
                    Скрыть
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
                  <div className="rounded-lg bg-[#0b1220]/70 px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">База</div>
                    <div className="font-mono font-semibold text-white">
                      +{lastPayout.basePayRub.toLocaleString('ru-RU')} ₽
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0b1220]/70 px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Сохранность / срок</div>
                    <div className="font-mono font-semibold text-emerald-300">
                      +{(lastPayout.integrityBonusRub + lastPayout.speedBonusRub).toLocaleString('ru-RU')} ₽
                    </div>
                  </div>
                  <div className="rounded-lg bg-[#0b1220]/70 px-2.5 py-1.5">
                    <div className="text-[10px] text-slate-400">Штрафы</div>
                    <div className="font-mono font-semibold text-rose-300">
                      -{(lastPayout.damagePenaltyRub + lastPayout.lostPenaltyRub).toLocaleString('ru-RU')} ₽
                    </div>
                  </div>
                  <div className="rounded-lg bg-emerald-500/15 px-2.5 py-1.5">
                    <div className="text-[10px] text-emerald-300">Итого / опыт</div>
                    <div className="font-mono font-bold text-emerald-200">
                      +{lastPayout.totalPayRub.toLocaleString('ru-RU')} ₽ · +{lastPayout.xpEarned} XP
                    </div>
                  </div>
                </div>
                {lastPayout.leveledUp && (
                  <div className="mt-2 text-xs font-semibold text-amber-300">
                    Новый уровень машины ({spec.name}): {lastPayout.newLevel}!
                  </div>
                )}
              </div>
            )}

            {/* Active job panel */}
            {activeJob && (
              <div className="rounded-xl border border-amber-400/45 bg-amber-500/10 p-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[10px] font-bold uppercase text-slate-950">
                        {activeJob.stage === 'pickup' ? 'Забрать груз' : 'В пути'}
                      </span>
                      <span className="text-sm font-bold text-white">
                        {activeJob.offer.title}
                      </span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-slate-200">
                      <MapPin className="h-3.5 w-3.5 text-amber-400" />
                      <span>{activeJob.offer.fromName}</span>
                      <ArrowRight className="h-3 w-3 text-slate-400" />
                      <span className="font-semibold text-amber-200">{activeJob.offer.toName}</span>
                      <span className="text-slate-400">· {activeJob.offer.distanceKm.toFixed(2)} км</span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-slate-300">
                      <span>
                        {activeJob.offer.missionKind === 'taxi'
                          ? 'Пассажир в салоне'
                          : formatCargoListSummary(activeJob.offer.cargoItems)}
                      </span>
                      <span className="inline-flex items-center gap-1 tabular-nums">
                        <Clock className="h-3.5 w-3.5 text-sky-300" />
                        {fmtTime(activeJob.elapsedSec)} / {fmtTime(activeJob.offer.parTimeSec)}
                      </span>
                      {activeJob.stage === 'deliver' && (
                        <span className="inline-flex items-center gap-1 tabular-nums text-emerald-300">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {activeJob.offer.missionKind === 'taxi'
                            ? `Комфорт ${activeJob.lastIntegrityPct}%`
                            : `${activeJob.lastIntegrityPct}% (${activeJob.attachedCount}/${activeJob.offer.cargoItems.length})`}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    onClick={onCancel}
                    className="cursor-pointer rounded-lg border border-rose-400/45 bg-rose-950/50 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
                  >
                    Отменить заказ
                  </button>
                </div>
              </div>
            )}

            {/* Broken down warning */}
            {isBrokenDown && (
              <div className="flex items-center gap-2 rounded-xl border border-rose-400/40 bg-rose-950/40 px-4 py-2.5 text-xs text-rose-200">
                <AlertTriangle className="h-4 w-4 shrink-0 text-rose-400" />
                Машина неисправна или пустой бак — сначала почините или заправьтесь в гараже (B) / на АЗС.
              </div>
            )}

            {/* Tabs & refresh header */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  onClick={() => setTab('cargo')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'cargo'
                      ? 'border-amber-400 bg-amber-500/18 text-amber-200'
                      : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-400/40'
                  }`}
                >
                  <Package className="h-3.5 w-3.5" />
                  Доставка ({offers.length})
                </button>
                <button
                  onClick={() => setTab('missions')}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    tab === 'missions'
                      ? 'border-amber-400 bg-amber-500/18 text-amber-200'
                      : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-400/40'
                  }`}
                >
                  <Flag className="h-3.5 w-3.5" />
                  Спецмиссии ({missions.length})
                </button>
              </div>
              <button
                onClick={onRefresh}
                className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400/60 hover:text-white"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Обновить
              </button>
            </div>

            {/* Offer / Mission cards */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {shownList.map((offer) => {
                const diff = DIFFICULTY_META[offer.difficulty];
                const mMeta = offer.missionKind ? MISSION_KIND_META[offer.missionKind] : null;
                const needTrailer = offer.requiresTrailer && !trailerAttached;
                const disabled = Boolean(activeJob) || isBrokenDown || needTrailer;
                const disabledReason = activeJob
                  ? 'Есть активный заказ'
                  : isBrokenDown
                  ? 'Авто неисправно'
                  : needTrailer
                  ? 'Прицепите прицеп (Y)'
                  : '';

                return (
                  <div
                    key={offer.id}
                    className={`flex flex-col justify-between rounded-xl border p-3.5 transition-colors ${
                      disabled
                        ? 'border-slate-500/20 bg-[#0b1220]/55'
                        : 'border-slate-400/22 bg-[#0b1220]/90 hover:border-amber-400/55'
                    }`}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="text-sm font-bold text-white">{offer.title}</div>
                        <span
                          className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                            mMeta ? mMeta.badgeCls : diff.cls
                          }`}
                        >
                          {mMeta ? mMeta.label : diff.label}
                        </span>
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-200">
                        <span className="truncate">{offer.fromName}</span>
                        <ArrowRight className="h-3 w-3 shrink-0 text-amber-400" />
                        <span className="truncate font-semibold text-sky-300">{offer.toName}</span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] text-slate-400">
                        <span className="tabular-nums text-slate-200">{offer.distanceKm.toFixed(2)} км</span>
                        <span>·</span>
                        <span className="tabular-nums">
                          {offer.missionKind === 'taxi' ? 'Без груза' : `${offer.totalMassKg} кг`}
                        </span>
                        <span>·</span>
                        <span className="tabular-nums">норма {fmtTime(offer.parTimeSec)}</span>
                      </div>

                      <div className="mt-1 text-[11px] text-slate-300">
                        {offer.missionKind === 'taxi'
                          ? 'Поездка с пассажиром до точки назначения'
                          : formatCargoListSummary(offer.cargoItems)}
                      </div>

                      {offer.missionNote && (
                        <div className="mt-1.5 rounded border border-slate-400/15 bg-[#131d31] px-2 py-1 text-[10px] text-slate-300">
                          {offer.missionNote}
                        </div>
                      )}

                      {offer.requiresTrailer && (
                        <div className="mt-1.5 inline-flex items-center gap-1 rounded border border-amber-400/35 bg-amber-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
                          <Truck className="h-3 w-3" />
                          Нужен прицеп (Y)
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex items-end justify-between gap-2 border-t border-slate-400/12 pt-2.5">
                      <div>
                        <div className="font-mono text-sm font-bold text-emerald-300 tabular-nums">
                          {offer.basePayRub.toLocaleString('ru-RU')} ₽
                        </div>
                        <div className="text-[10px] text-slate-400 tabular-nums">
                          +до {(offer.speedBonusRub + offer.integrityBonusRub).toLocaleString('ru-RU')} ₽ бонус · +{offer.baseXp} XP
                        </div>
                      </div>
                      <button
                        disabled={disabled}
                        onClick={() => onAccept(offer.id)}
                        title={disabledReason}
                        className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                          disabled
                            ? 'cursor-not-allowed bg-slate-700/60 text-slate-400'
                            : 'cursor-pointer bg-amber-500 text-slate-950 hover:bg-amber-400'
                        }`}
                      >
                        {disabledReason ? disabledReason : offer.missionKind ? 'Взять миссию' : 'Взять заказ'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
