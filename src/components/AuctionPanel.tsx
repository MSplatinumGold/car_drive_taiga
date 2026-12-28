import { useEffect, useMemo, useState } from 'react';
import { Gavel, RefreshCw, Timer } from 'lucide-react';
import {
  AUCTION_REFRESH_COST_RUB,
  AUCTION_ROUND_DURATION_SEC,
  type AuctionLot,
  getAuctionBotName,
  getAuctionLots,
  getAuctionNextRotationSec,
  getAuctionRotationSlot,
} from '../game/auction';
import {
  DIFF_MODE_OPTIONS,
  ENGINE_STAGE_OPTIONS,
  TIRE_COMPOUND_OPTIONS,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
} from '../game/constants';
import type { SaveState, UpgradeId } from '../game/types';

interface AuctionPanelProps {
  save: SaveState;
  refreshNonce: number;
  onBuyAuctionVehicle: (lot: AuctionLot, paidRub: number) => { ok: boolean; error?: string };
  onRefreshAuction: () => void;
}

interface LotRoundState {
  currentBid: number;
  leader: 'none' | 'player' | string;
  secondsLeft: number;
  botCooldown: number;
  status: 'active' | 'won_pending' | 'claimed' | 'sold_bot';
  error?: string;
}

function initRoundMap(lots: AuctionLot[], slot: number, nonce: number): Record<string, LotRoundState> {
  const map: Record<string, LotRoundState> = {};
  lots.forEach((lot, idx) => {
    map[lot.lotId] = {
      currentBid: lot.startBidRub,
      leader: 'none',
      secondsLeft: AUCTION_ROUND_DURATION_SEC,
      botCooldown: 6 + ((slot + nonce + idx * 5) % 8),
      status: 'active',
    };
  });
  return map;
}

export function AuctionPanel({
  save,
  refreshNonce,
  onBuyAuctionVehicle,
  onRefreshAuction,
}: AuctionPanelProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const slot = getAuctionRotationSlot(nowMs);
  const nextRotSec = getAuctionNextRotationSec(nowMs);
  const nextRotMin = Math.floor(nextRotSec / 60);
  const nextRotS = nextRotSec % 60;
  const lots = useMemo(() => getAuctionLots(slot, refreshNonce), [slot, refreshNonce]);
  const [rounds, setRounds] = useState<Record<string, LotRoundState>>(() =>
    initRoundMap(lots, slot, refreshNonce)
  );
  const moneyRub = save.economy.moneyRub;

  const engineLabel = useMemo(
    () => new Map(ENGINE_STAGE_OPTIONS.map((o) => [o.id, o.label])),
    []
  );
  const tireLabel = useMemo(
    () => new Map(TIRE_COMPOUND_OPTIONS.map((o) => [o.id, o.label])),
    []
  );
  const diffLabel = useMemo(
    () => new Map(DIFF_MODE_OPTIONS.map((o) => [o.id, o.label])),
    []
  );
  const upgradeLabel = useMemo(
    () => new Map<UpgradeId, string>(UPGRADE_CATALOG.map((u) => [u.id, u.name])),
    []
  );

  // Пересоздаём локальные торги при смене набора лотов
  const lotsSignature = useMemo(() => lots.map((l) => l.lotId).join('|'), [lots]);
  useEffect(() => {
    setRounds(initRoundMap(lots, slot, refreshNonce));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lotsSignature]);

  // Ежесекундный тик таймера и ответных ставок ботов-участников
  useEffect(() => {
    const timer = window.setInterval(() => {
      const tNow = Date.now();
      setNowMs(tNow);
      setRounds((prev) => {
        let changed = false;
        const next: Record<string, LotRoundState> = { ...prev };
        for (const lot of lots) {
          const r = prev[lot.lotId];
          if (!r || r.status !== 'active') continue;
          changed = true;
          const secondsLeft = Math.max(0, r.secondsLeft - 1);
          if (secondsLeft === 0) {
            next[lot.lotId] = {
              ...r,
              secondsLeft: 0,
              status: r.leader === 'player' ? 'won_pending' : 'sold_bot',
            };
            continue;
          }

          let currentBid = r.currentBid;
          let leader = r.leader;
          let botCooldown = r.botCooldown - 1;
          const maxBotBid = Math.floor(lot.buyoutRub * 0.88);
          if (botCooldown <= 0 && secondsLeft > 4) {
            const candidateBid = currentBid + lot.minStepRub;
            const willBid =
              candidateBid < maxBotBid &&
              (leader === 'player' ? Math.random() < 0.62 : Math.random() < 0.42);
            if (willBid) {
              currentBid = candidateBid;
              leader = getAuctionBotName(
                slot * 17 + refreshNonce * 13 + secondsLeft + candidateBid
              );
            }
            botCooldown = 7 + Math.floor(Math.random() * 9);
          }

          next[lot.lotId] = {
            ...r,
            secondsLeft,
            currentBid,
            leader,
            botCooldown,
          };
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lots, slot, refreshNonce]);

  const handlePlaceBid = (lot: AuctionLot) => {
    setRounds((prev) => {
      const r = prev[lot.lotId];
      if (!r || r.status !== 'active') return prev;
      const nextBid = r.leader === 'none' ? lot.startBidRub : r.currentBid + lot.minStepRub;
      if (moneyRub < nextBid || save.vehicles[lot.vehicleId].owned) return prev;
      return {
        ...prev,
        [lot.lotId]: {
          ...r,
          currentBid: nextBid,
          leader: 'player',
          // Продлеваем торги на 10 сек при ставке на последних секундах
          secondsLeft: r.secondsLeft < 10 ? 10 : r.secondsLeft,
          botCooldown: 5 + Math.floor(Math.random() * 7),
          error: undefined,
        },
      };
    });
  };

  const handleBuyNow = (lot: AuctionLot, paidRub: number) => {
    const res = onBuyAuctionVehicle(lot, paidRub);
    setRounds((prev) => {
      const r = prev[lot.lotId];
      if (!r) return prev;
      return {
        ...prev,
        [lot.lotId]: {
          ...r,
          status: res.ok ? 'claimed' : r.status,
          error: res.ok ? undefined : res.error ?? 'Не удалось оформить покупку',
        },
      };
    });
  };

  return (
    <div className="rounded-xl border border-slate-400/20 bg-[#111b2e] p-4">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Gavel className="h-4 w-4 text-amber-400" />
            Аукцион редкой и заряженной техники
          </div>
          <p className="mt-0.5 text-[11px] text-slate-400">
            Локальный аукцион с ботами-участниками. Ставки списываются при победе или выкупе.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 text-xs tabular-nums">
          <span className="text-slate-400">
            Смена лотов через {nextRotMin}:{String(nextRotS).padStart(2, '0')}
          </span>
          <span className="font-bold text-emerald-400">
            {moneyRub.toLocaleString('ru-RU')} ₽
          </span>
          <button
            onClick={onRefreshAuction}
            disabled={moneyRub < AUCTION_REFRESH_COST_RUB}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <RefreshCw className="h-3 w-3 text-amber-400" />
            Обновить ({AUCTION_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽)
          </button>
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {lots.map((lot) => {
          const r = rounds[lot.lotId] ?? {
            currentBid: lot.startBidRub,
            leader: 'none' as const,
            secondsLeft: AUCTION_ROUND_DURATION_SEC,
            botCooldown: 8,
            status: 'active' as const,
          };
          const alreadyOwned = save.vehicles[lot.vehicleId].owned;
          const nextBid =
            r.leader === 'none' ? lot.startBidRub : r.currentBid + lot.minStepRub;
          const cantBid = alreadyOwned || r.status !== 'active' || r.leader === 'player' || moneyRub < nextBid;
          const cantBuyout = alreadyOwned || r.status !== 'active' || moneyRub < lot.buyoutRub;
          const avgWearPct = Math.round(
            ((lot.wear.engine + lot.wear.suspension + lot.wear.brakes + lot.wear.tires) / 4) * 100
          );
          const tagCls =
            lot.rarityTag === 'Спецзаказ'
              ? 'bg-amber-500/20 text-amber-300 border-amber-400/35'
              : lot.rarityTag === 'Редкий лот'
              ? 'bg-sky-500/20 text-sky-300 border-sky-400/35'
              : lot.rarityTag === 'Заряженный'
              ? 'bg-rose-500/18 text-rose-200 border-rose-400/30'
              : 'bg-slate-500/20 text-slate-300 border-slate-400/25';

          return (
            <div
              key={lot.lotId}
              className="flex flex-col justify-between gap-2.5 rounded-xl border border-slate-400/20 bg-[#131d31] p-3.5"
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-4 w-4 shrink-0 rounded-sm border border-white/25"
                      style={{ backgroundColor: lot.color }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold text-white">{lot.title}</div>
                      <div className="text-[10px] text-slate-400">
                        {VEHICLE_CATALOG[lot.vehicleId].roleLabel}
                        {lot.livery === 'taxi' ? ' · Такси' : ''}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-bold ${tagCls}`}
                  >
                    {lot.rarityTag}
                  </span>
                </div>

                {/* Характеристики лота */}
                <div className="mt-2 flex flex-wrap gap-1 text-[10px] tabular-nums">
                  <span className="rounded border border-slate-400/15 bg-[#0b1220] px-1.5 py-0.5 text-slate-200">
                    {lot.odometerKm.toLocaleString('ru-RU')} км
                  </span>
                  <span className="rounded border border-slate-400/15 bg-[#0b1220] px-1.5 py-0.5 text-emerald-300">
                    Сост. {avgWearPct}%
                  </span>
                  {lot.engineStage !== 'stock' && (
                    <span className="rounded border border-amber-400/25 bg-amber-500/10 px-1.5 py-0.5 text-amber-200">
                      {engineLabel.get(lot.engineStage) ?? lot.engineStage}
                    </span>
                  )}
                  {lot.tireCompound !== 'all_season' && (
                    <span className="rounded border border-sky-400/25 bg-sky-500/10 px-1.5 py-0.5 text-sky-200">
                      {tireLabel.get(lot.tireCompound) ?? lot.tireCompound}
                    </span>
                  )}
                  {lot.diffMode !== 'open' && (
                    <span className="rounded border border-slate-400/25 bg-[#0b1220] px-1.5 py-0.5 text-slate-200">
                      {diffLabel.get(lot.diffMode) ?? lot.diffMode}
                    </span>
                  )}
                  {lot.bonusUpgrades.map((upId) => (
                    <span
                      key={upId}
                      className="rounded border border-emerald-400/25 bg-emerald-500/10 px-1.5 py-0.5 text-emerald-200"
                    >
                      +{upgradeLabel.get(upId) ?? upId}
                    </span>
                  ))}
                </div>

                {/* Текущая ставка и таймер */}
                <div className="mt-2.5 flex items-center justify-between rounded-lg border border-slate-400/15 bg-[#0b1220] px-2.5 py-2 text-[11px] tabular-nums">
                  <div>
                    <div className="text-[10px] text-slate-400">
                      Оценка рынка: {lot.marketValueRub.toLocaleString('ru-RU')} ₽
                    </div>
                    <div className="font-bold text-amber-300">
                      Ставка: {r.currentBid.toLocaleString('ru-RU')} ₽
                    </div>
                    <div className="text-[10px] text-slate-300">
                      Лидер:{' '}
                      <span
                        className={
                          r.leader === 'player'
                            ? 'font-bold text-emerald-400'
                            : r.leader === 'none'
                            ? 'text-slate-400'
                            : 'text-sky-300'
                        }
                      >
                        {r.leader === 'player'
                          ? 'Вы'
                          : r.leader === 'none'
                          ? 'нет ставок'
                          : r.leader}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-col items-end">
                    <span
                      className={`flex items-center gap-1 font-mono text-xs font-bold ${
                        r.status !== 'active'
                          ? 'text-slate-400'
                          : r.secondsLeft <= 15
                          ? 'text-rose-400'
                          : 'text-slate-100'
                      }`}
                    >
                      <Timer className="h-3.5 w-3.5" />
                      {r.status === 'active'
                        ? `${Math.floor(r.secondsLeft / 60)}:${String(r.secondsLeft % 60).padStart(2, '0')}`
                        : '0:00'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      шаг +{lot.minStepRub.toLocaleString('ru-RU')} ₽
                    </span>
                  </div>
                </div>

                {r.error && (
                  <div className="mt-1.5 text-[11px] font-semibold text-rose-400">{r.error}</div>
                )}
              </div>

              {/* Действия */}
              {r.status === 'claimed' ? (
                <div className="rounded-lg border border-emerald-400/35 bg-emerald-500/12 py-1.5 text-center text-xs font-bold text-emerald-300">
                  Лот выкуплен и добавлен в гараж
                </div>
              ) : r.status === 'sold_bot' ? (
                <div className="rounded-lg border border-slate-500/30 bg-[#0b1220] py-1.5 text-center text-xs text-slate-400">
                  Торги завершены · забрал {r.leader}
                </div>
              ) : r.status === 'won_pending' ? (
                <button
                  onClick={() => handleBuyNow(lot, r.currentBid)}
                  disabled={alreadyOwned || moneyRub < r.currentBid}
                  className="cursor-pointer rounded-lg bg-emerald-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                >
                  {alreadyOwned
                    ? 'Уже в гараже'
                    : moneyRub < r.currentBid
                    ? `Не хватает ₽ (${r.currentBid.toLocaleString('ru-RU')} ₽)`
                    : `Вы победили! Забрать (${r.currentBid.toLocaleString('ru-RU')} ₽)`}
                </button>
              ) : alreadyOwned ? (
                <div className="rounded-lg border border-slate-500/30 bg-[#0b1220] py-1.5 text-center text-xs text-slate-400">
                  Уже есть в гараже
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => handlePlaceBid(lot)}
                    disabled={cantBid}
                    className="cursor-pointer rounded-lg border border-amber-400/50 bg-amber-500/15 px-2 py-1.5 text-[11px] font-bold text-amber-200 hover:bg-amber-500/25 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    {r.leader === 'player'
                      ? 'Ваша ставка лидирует'
                      : `Ставка ${nextBid.toLocaleString('ru-RU')} ₽`}
                  </button>
                  <button
                    onClick={() => handleBuyNow(lot, lot.buyoutRub)}
                    disabled={cantBuyout}
                    className="cursor-pointer rounded-lg bg-amber-500 px-2 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                  >
                    Выкупить {lot.buyoutRub.toLocaleString('ru-RU')} ₽
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
