import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Cog,
  Disc,
  Gauge,
  Lock,
  PaintBucket,
  RotateCcw,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import {
  DEFAULT_TUNING,
  DIFF_MODE_OPTIONS,
  DIFF_MODE_PRICES,
  ENGINE_STAGE_OPTIONS,
  ENGINE_STAGE_PRICES,
  getPaintPriceRub,
  SOVIET_PAINTS,
  TAXI_LIVERY_PRICE_RUB,
  TIRE_COMPOUND_OPTIONS,
  TIRE_COMPOUND_PRICES,
  TUNING_SETUP_FEE_RUB,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
  VEHICLE_SPECS,
} from '../game/constants';
import type {
  SaveState,
  ShowroomAnchorScreen,
  ShowroomNodeId,
  UpgradeId,
  VehicleLiveryId,
  VehicleTuning,
} from '../game/types';

interface ForzaTuningViewProps {
  save: SaveState;
  onBackToMenu: () => void;
  onCloseAll: () => void;
  onPaint: (hex: string) => boolean | void;
  onSetLivery: (livery: VehicleLiveryId) => boolean | void;
  onBuyUpgrade: (id: UpgradeId) => void;
  onUpdateTuning: (patch: Partial<VehicleTuning>) => boolean | void;
  onResetTuning: () => void;
  onSetShowroomMode: (active: boolean, shiftRight?: boolean) => void;
  onFocusShowroomNode: (node: ShowroomNodeId) => void;
  getShowroomAnchors: () => ShowroomAnchorScreen[];
}

const NODE_META: Record<
  ShowroomNodeId,
  { label: string; shortLabel: string; icon: typeof Gauge; offsetX: number; offsetY: number }
> = {
  engine: { label: 'Двигатель', shortLabel: 'ДВС', icon: Gauge, offsetX: -120, offsetY: -56 },
  tires: { label: 'Резина', shortLabel: 'Шины', icon: Disc, offsetX: 98, offsetY: -34 },
  suspension: {
    label: 'Подвеска',
    shortLabel: 'Подвеска',
    icon: SlidersHorizontal,
    offsetX: 112,
    offsetY: -78,
  },
  brakes: { label: 'Тормоза', shortLabel: 'Тормоза', icon: Disc, offsetX: -116, offsetY: 32 },
  diff: { label: 'Дифференциал', shortLabel: 'Дифф', icon: Cog, offsetX: -110, offsetY: -12 },
  body: { label: 'Кузов и обвес', shortLabel: 'Кузов', icon: PaintBucket, offsetX: -84, offsetY: -72 },
};

const CAR_NODES: ShowroomNodeId[] = ['engine', 'tires', 'suspension', 'diff', 'brakes', 'body'];
const BIKE_NODES: ShowroomNodeId[] = ['body', 'tires'];

interface SetupDraft {
  rideHeightCm: number;
  springRateMult: number;
  frontCamberDeg: number;
  rearCamberDeg: number;
  steeringLockDeg: number;
  brakeBiasFront: number;
  finalDriveMult: number;
}

function tuningToDraft(t: VehicleTuning): SetupDraft {
  return {
    rideHeightCm: t.rideHeightCm,
    springRateMult: t.springRateMult,
    frontCamberDeg: t.frontCamberDeg,
    rearCamberDeg: t.rearCamberDeg,
    steeringLockDeg: t.steeringLockDeg,
    brakeBiasFront: t.brakeBiasFront,
    finalDriveMult: t.finalDriveMult,
  };
}

function isDraftDirty(draft: SetupDraft, t: VehicleTuning): boolean {
  return (
    draft.rideHeightCm !== t.rideHeightCm ||
    Math.abs(draft.springRateMult - t.springRateMult) > 0.001 ||
    Math.abs(draft.frontCamberDeg - t.frontCamberDeg) > 0.001 ||
    Math.abs(draft.rearCamberDeg - t.rearCamberDeg) > 0.001 ||
    draft.steeringLockDeg !== t.steeringLockDeg ||
    Math.abs(draft.brakeBiasFront - t.brakeBiasFront) > 0.001 ||
    Math.abs(draft.finalDriveMult - t.finalDriveMult) > 0.001
  );
}

export function ForzaTuningView({
  save,
  onBackToMenu,
  onCloseAll,
  onPaint,
  onSetLivery,
  onBuyUpgrade,
  onUpdateTuning,
  onResetTuning,
  onSetShowroomMode,
  onFocusShowroomNode,
  getShowroomAnchors,
}: ForzaTuningViewProps) {
  const isBike = save.activeVehicle === 'bicycle';
  const availableNodes = isBike ? BIKE_NODES : CAR_NODES;
  const activeOwned = save.vehicles[save.activeVehicle];
  const spec = VEHICLE_SPECS[save.activeVehicle];
  const cat = VEHICLE_CATALOG[save.activeVehicle];
  const tuning = activeOwned.tuning ?? DEFAULT_TUNING;
  const unlocked = activeOwned.unlocked;
  const moneyRub = save.economy.moneyRub;

  const [selectedNode, setSelectedNode] = useState<ShowroomNodeId>('body');
  const [draft, setDraft] = useState<SetupDraft>(() => tuningToDraft(tuning));
  const [anchors, setAnchors] = useState<ShowroomAnchorScreen[]>([]);
  const [viewport, setViewport] = useState(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1280,
    h: typeof window !== 'undefined' ? window.innerHeight : 720,
  }));

  const anchorsRef = useRef(getShowroomAnchors);
  anchorsRef.current = getShowroomAnchors;

  const onShowroomRef = useRef(onSetShowroomMode);
  onShowroomRef.current = onSetShowroomMode;

  const onFocusRef = useRef(onFocusShowroomNode);
  onFocusRef.current = onFocusShowroomNode;

  // Синхронизируем выбранный узел при смене техники (например, пересел на велосипед)
  useEffect(() => {
    if (!availableNodes.includes(selectedNode)) {
      setSelectedNode('body');
      onFocusRef.current('body');
    }
  }, [availableNodes, selectedNode]);

  // Синхронизируем черновик слайдеров при смене машины или внешнем сбросе
  useEffect(() => {
    setDraft(tuningToDraft(tuning));
  }, [
    save.activeVehicle,
    tuning.rideHeightCm,
    tuning.springRateMult,
    tuning.frontCamberDeg,
    tuning.rearCamberDeg,
    tuning.steeringLockDeg,
    tuning.brakeBiasFront,
    tuning.finalDriveMult,
  ]);

  // Включаем режим 3D-шоурума на главной камере (без второго WebGL-контекста)
  useEffect(() => {
    onShowroomRef.current(true, true);
    onFocusRef.current('body');
    return () => {
      onShowroomRef.current(false);
    };
  }, []);

  // Опрашиваем проекции 3D-якорей с ограничением ~30 Гц для низкого оверхеда
  useEffect(() => {
    let rafId = 0;
    let lastTime = 0;
    const tick = (t: number) => {
      if (t - lastTime >= 32) {
        lastTime = t;
        setAnchors(anchorsRef.current());
      }
      rafId = window.requestAnimationFrame(tick);
    };
    rafId = window.requestAnimationFrame(tick);
    const onResize = () => setViewport({ w: window.innerWidth, h: window.innerHeight });
    window.addEventListener('resize', onResize);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('resize', onResize);
    };
  }, []);

  const handleSelectNode = (node: ShowroomNodeId) => {
    setSelectedNode(node);
    onFocusShowroomNode(node);
  };

  const dirty = useMemo(() => isDraftDirty(draft, tuning), [draft, tuning]);
  const isDesktop = viewport.w >= 900;
  // Оставляем безопасную зону под правую панель, чтобы выноски не уезжали за неё
  const maxLabelX = isDesktop ? Math.max(240, viewport.w - 490) : viewport.w - 130;

  const unlockedColors = useMemo(
    () => new Set((unlocked?.colors ?? [activeOwned.color]).map((c) => c.toLowerCase())),
    [unlocked?.colors, activeOwned.color]
  );
  const unlockedLiveries = useMemo(
    () => new Set(unlocked?.liveries ?? ['stock']),
    [unlocked?.liveries]
  );
  const unlockedEngines = useMemo(
    () => new Set(unlocked?.engineStages ?? ['stock']),
    [unlocked?.engineStages]
  );
  const unlockedTires = useMemo(
    () => new Set(unlocked?.tireCompounds ?? ['all_season']),
    [unlocked?.tireCompounds]
  );
  const unlockedDiffs = useMemo(
    () => new Set(unlocked?.diffModes ?? ['open']),
    [unlocked?.diffModes]
  );

  const stageInfo =
    ENGINE_STAGE_OPTIONS.find((o) => o.id === tuning.engineStage) ?? ENGINE_STAGE_OPTIONS[0];
  const tireInfo =
    TIRE_COMPOUND_OPTIONS.find((o) => o.id === tuning.tireCompound) ?? TIRE_COMPOUND_OPTIONS[0];
  const diffInfo =
    DIFF_MODE_OPTIONS.find((o) => o.id === tuning.diffMode) ?? DIFF_MODE_OPTIONS[0];

  const handleApplySetup = () => {
    if (!dirty || moneyRub < TUNING_SETUP_FEE_RUB) return;
    onUpdateTuning({
      rideHeightCm: draft.rideHeightCm,
      springRateMult: draft.springRateMult,
      frontCamberDeg: draft.frontCamberDeg,
      rearCamberDeg: draft.rearCamberDeg,
      steeringLockDeg: draft.steeringLockDeg,
      brakeBiasFront: draft.brakeBiasFront,
      finalDriveMult: draft.finalDriveMult,
    });
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden select-none text-slate-100">
      {/* 3D → 2D выноски в стиле Forza (поверх живого WebGL-канваса) */}
      <svg
        className="pointer-events-none absolute inset-0 h-full w-full"
        width={viewport.w}
        height={viewport.h}
      >
        {anchors.map((a) => {
          if (!a.visible || !availableNodes.includes(a.id)) return null;
          if (!isDesktop) return null;
          const meta = NODE_META[a.id];
          const isActive = selectedNode === a.id;
          const lx = Math.max(88, Math.min(maxLabelX, a.x + meta.offsetX));
          const ly = Math.max(108, Math.min(viewport.h - 76, a.y + meta.offsetY));
          const kneeX = a.x + (lx - a.x) * 0.48;
          return (
            <g key={a.id}>
              <polyline
                points={`${a.x},${a.y} ${kneeX},${ly} ${lx},${ly}`}
                fill="none"
                stroke={isActive ? '#f59e0b' : 'rgba(148,163,184,0.55)'}
                strokeWidth={isActive ? 2 : 1.25}
              />
              <circle
                cx={a.x}
                cy={a.y}
                r={isActive ? 5.5 : 4}
                fill={isActive ? '#f59e0b' : '#0b1220'}
                stroke={isActive ? '#fef3c7' : '#cbd5e1'}
                strokeWidth={2}
              />
            </g>
          );
        })}
      </svg>

      {/* Кликабельные ярлыки узлов */}
      {isDesktop &&
        anchors.map((a) => {
          if (!a.visible || !availableNodes.includes(a.id)) return null;
          const meta = NODE_META[a.id];
          const Icon = meta.icon;
          const isActive = selectedNode === a.id;
          const lx = Math.max(88, Math.min(maxLabelX, a.x + meta.offsetX));
          const ly = Math.max(108, Math.min(viewport.h - 76, a.y + meta.offsetY));
          const label = isBike && a.id === 'body' ? 'Рама и цвет' : meta.label;
          return (
            <button
              key={a.id}
              onClick={() => handleSelectNode(a.id)}
              style={{ left: lx, top: ly, transform: 'translate(-50%, -50%)' }}
              className={`pointer-events-auto absolute flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold shadow-lg transition-colors ${
                isActive
                  ? 'border-amber-400 bg-[#1a1f2e] text-amber-200'
                  : 'border-slate-400/35 bg-[#0b1220]/90 text-slate-200 hover:border-amber-400/70 hover:text-white'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${isActive ? 'text-amber-400' : 'text-slate-400'}`} />
              <span>{label}</span>
            </button>
          );
        })}

      {/* Верхняя левая панель навигации */}
      <div className="pointer-events-auto absolute top-3 left-3 flex max-w-[calc(100vw-24px)] flex-col gap-2 sm:top-4 sm:left-4">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onBackToMenu}
            className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/30 bg-[#0b1220]/94 px-3 text-xs font-semibold text-slate-100 shadow-lg hover:border-amber-400"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-amber-400" />
            В меню
          </button>
          <div className="flex h-9 items-center gap-2.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/94 px-3 shadow-lg">
            <span className="font-display text-sm font-bold text-white">{spec.name}</span>
            <span className="h-3.5 w-px bg-slate-600/60" />
            <span className="text-xs font-bold text-emerald-400 tabular-nums">
              {moneyRub.toLocaleString('ru-RU')} ₽
            </span>
          </div>
          <button
            onClick={onCloseAll}
            title="Закрыть и вернуться за руль"
            className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/30 bg-[#0b1220]/94 text-slate-200 shadow-lg hover:border-amber-400 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Быстрый выбор узлов (удобно на узких экранах и с клавиатуры) */}
        <div className="flex flex-wrap gap-1.5">
          {availableNodes.map((id) => {
            const meta = NODE_META[id];
            const Icon = meta.icon;
            const active = selectedNode === id;
            const label = isBike && id === 'body' ? 'Рама и цвет' : meta.shortLabel;
            return (
              <button
                key={id}
                onClick={() => handleSelectNode(id)}
                className={`flex cursor-pointer items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold transition-colors ${
                  active
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-slate-400/25 bg-[#0b1220]/90 text-slate-300 hover:border-slate-300/50'
                }`}
              >
                <Icon className="h-3 w-3" />
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Подсказка управления камерой */}
      {isDesktop && (
        <div className="pointer-events-none absolute bottom-4 left-4 rounded-lg border border-slate-400/20 bg-[#0b1220]/85 px-3 py-1.5 text-[11px] text-slate-300">
          Перетащите машину (ЛКМ) для осмотра · Колесо мыши — масштаб
        </div>
      )}

      {/* Правая панель настройки выбранного узла */}
      <aside className="pointer-events-auto absolute right-0 bottom-0 left-0 flex max-h-[52vh] flex-col border-t border-slate-400/25 bg-[#0b1220]/96 shadow-2xl sm:top-0 sm:left-auto sm:max-h-none sm:w-[376px] sm:border-t-0 sm:border-l">
        <div className="flex items-center justify-between border-b border-slate-400/15 px-4 py-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold text-white">
              {isBike && selectedNode === 'body' ? 'Рама и цвет' : NODE_META[selectedNode].label}
            </h3>
            <p className="text-[11px] text-slate-400">
              {isBike
                ? 'Велосипед «Урал» · только окраска рамы'
                : 'Детали открываются один раз за ₽'}
            </p>
          </div>
          {!isBike && (
            <button
              onClick={onResetTuning}
              title="Вернуться к стоковым параметрам (купленные детали сохраняются)"
              className="flex shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-slate-400/25 bg-[#131d31] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-amber-400"
            >
              <RotateCcw className="h-3 w-3 text-amber-400" />
              Сток
            </button>
          )}
        </div>

        <div className="taiga-scroll flex-1 overflow-y-auto p-4">
          {selectedNode === 'engine' && !isBike && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-[11px] text-slate-300">
                Текущий: <span className="font-semibold text-amber-300">{stageInfo.label}</span> ·{' '}
                {stageInfo.desc}
              </div>
              <div className="flex flex-col gap-2">
                {ENGINE_STAGE_OPTIONS.map((opt) => {
                  const owned = unlockedEngines.has(opt.id);
                  const active = tuning.engineStage === opt.id;
                  const price = ENGINE_STAGE_PRICES[opt.id];
                  const cantAfford = !owned && moneyRub < price;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateTuning({ engineStage: opt.id })}
                      disabled={cantAfford}
                      className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? 'border-amber-400 bg-amber-500/14'
                          : 'border-slate-400/20 bg-[#131d31] hover:border-slate-300/45'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                          {active && <Check className="h-3.5 w-3.5 text-amber-400" />}
                          {!owned && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                          {opt.label}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            owned ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {owned ? (active ? 'Активен' : 'Куплено') : `${price.toLocaleString('ru-RU')} ₽`}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selectedNode === 'tires' && (
            <div className="flex flex-col gap-3">
              {isBike ? (
                <div className="rounded-xl border border-emerald-400/25 bg-[#131d31] p-3.5 text-xs text-slate-300">
                  <div className="font-semibold text-emerald-300">Дорожные покрышки «Урал»</div>
                  <p className="mt-1 text-slate-400">
                    Замена резины, шипы, дифференциал и развал доступны только для автомобилей.
                  </p>
                </div>
              ) : (
                <>
                  <div className="rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-[11px] text-slate-300">
                    Выбрано: <span className="font-semibold text-amber-300">{tireInfo.label}</span> ·{' '}
                    {tireInfo.desc}
                  </div>
                  <div className="flex flex-col gap-2">
                    {TIRE_COMPOUND_OPTIONS.map((opt) => {
                      const owned =
                        unlockedTires.has(opt.id) ||
                        (opt.id === 'winter_studs' && activeOwned.upgrades.studs);
                      const active = tuning.tireCompound === opt.id;
                      const price = TIRE_COMPOUND_PRICES[opt.id];
                      const cantAfford = !owned && moneyRub < price;
                      return (
                        <button
                          key={opt.id}
                          onClick={() => onUpdateTuning({ tireCompound: opt.id })}
                          disabled={cantAfford}
                          className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                            active
                              ? 'border-amber-400 bg-amber-500/14'
                              : 'border-slate-400/20 bg-[#131d31] hover:border-slate-300/45'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                              {active && <Check className="h-3.5 w-3.5 text-amber-400" />}
                              {!owned && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                              {opt.label}
                            </span>
                            <span
                              className={`text-xs font-bold tabular-nums ${
                                owned ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {owned ? (active ? 'Активны' : 'Куплено') : `${price.toLocaleString('ru-RU')} ₽`}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400">{opt.desc}</span>
                          {opt.id === 'winter_studs' && (
                            <span className="text-[10px] text-sky-300">
                              Синхронизировано с позицией «Шипованная резина» в обвесе
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}

          {selectedNode === 'diff' && !isBike && (
            <div className="flex flex-col gap-3">
              <div className="rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-[11px] text-slate-300">
                Текущий: <span className="font-semibold text-amber-300">{diffInfo.label}</span> ·{' '}
                {diffInfo.desc}
              </div>
              <div className="flex flex-col gap-2">
                {DIFF_MODE_OPTIONS.map((opt) => {
                  const owned = unlockedDiffs.has(opt.id);
                  const active = tuning.diffMode === opt.id;
                  const price = DIFF_MODE_PRICES[opt.id];
                  const cantAfford = !owned && moneyRub < price;
                  return (
                    <button
                      key={opt.id}
                      onClick={() => onUpdateTuning({ diffMode: opt.id })}
                      disabled={cantAfford}
                      className={`flex cursor-pointer flex-col gap-1 rounded-xl border p-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        active
                          ? 'border-amber-400 bg-amber-500/14'
                          : 'border-slate-400/20 bg-[#131d31] hover:border-slate-300/45'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-sm font-bold text-white">
                          {active && <Check className="h-3.5 w-3.5 text-amber-400" />}
                          {!owned && <Lock className="h-3.5 w-3.5 text-slate-400" />}
                          {opt.label}
                        </span>
                        <span
                          className={`text-xs font-bold tabular-nums ${
                            owned ? 'text-emerald-400' : 'text-amber-300'
                          }`}
                        >
                          {owned ? (active ? 'Активен' : 'Куплено') : `${price.toLocaleString('ru-RU')} ₽`}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {selectedNode === 'suspension' && !isBike && (
            <div className="flex flex-col gap-4">
              <SliderRow
                label="Клиренс (посадка)"
                value={draft.rideHeightCm}
                min={-7}
                max={8}
                step={1}
                display={`${draft.rideHeightCm > 0 ? '+' : ''}${draft.rideHeightCm} см`}
                onChange={(v) => setDraft((d) => ({ ...d, rideHeightCm: v }))}
              />
              <SliderRow
                label="Жёсткость пружин"
                value={draft.springRateMult}
                min={0.7}
                max={1.6}
                step={0.05}
                display={`${Math.round(draft.springRateMult * 100)}%`}
                onChange={(v) => setDraft((d) => ({ ...d, springRateMult: v }))}
              />
              <SliderRow
                label="Выворот руля"
                value={draft.steeringLockDeg}
                min={32}
                max={50}
                step={1}
                display={`${draft.steeringLockDeg}°`}
                onChange={(v) => setDraft((d) => ({ ...d, steeringLockDeg: v }))}
              />
              <SliderRow
                label="Развал передний"
                value={draft.frontCamberDeg}
                min={-8}
                max={0}
                step={0.5}
                display={`${draft.frontCamberDeg.toFixed(1)}°`}
                onChange={(v) => setDraft((d) => ({ ...d, frontCamberDeg: v }))}
              />
              <SliderRow
                label="Развал задний"
                value={draft.rearCamberDeg}
                min={-5}
                max={0}
                step={0.5}
                display={`${draft.rearCamberDeg.toFixed(1)}°`}
                onChange={(v) => setDraft((d) => ({ ...d, rearCamberDeg: v }))}
              />
              <SetupApplyBlock
                dirty={dirty}
                moneyRub={moneyRub}
                onApply={handleApplySetup}
                onDiscard={() => setDraft(tuningToDraft(tuning))}
              />
            </div>
          )}

          {selectedNode === 'brakes' && !isBike && (
            <div className="flex flex-col gap-4">
              <SliderRow
                label="Баланс тормозов (перед / зад)"
                value={draft.brakeBiasFront}
                min={0.5}
                max={0.78}
                step={0.01}
                display={`${Math.round(draft.brakeBiasFront * 100)}% / ${Math.round((1 - draft.brakeBiasFront) * 100)}%`}
                onChange={(v) => setDraft((d) => ({ ...d, brakeBiasFront: v }))}
              />
              <SliderRow
                label="Главная пара (редуктор)"
                value={draft.finalDriveMult}
                min={0.85}
                max={1.2}
                step={0.01}
                display={(spec.finalDrive * draft.finalDriveMult).toFixed(2)}
                onChange={(v) => setDraft((d) => ({ ...d, finalDriveMult: v }))}
              />
              <SetupApplyBlock
                dirty={dirty}
                moneyRub={moneyRub}
                onApply={handleApplySetup}
                onDiscard={() => setDraft(tuningToDraft(tuning))}
              />
            </div>
          )}

          {selectedNode === 'body' && (
            <div className="flex flex-col gap-4">
              {/* Покраска */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">
                    {isBike ? 'Цвет рамы' : 'Покраска кузова'}
                  </span>
                  <span className="text-[11px] text-slate-400">Разовая покупка</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {SOVIET_PAINTS.map((p) => {
                    const owned = unlockedColors.has(p.hex.toLowerCase());
                    const active = activeOwned.color.toLowerCase() === p.hex.toLowerCase();
                    const price = getPaintPriceRub(p.hex);
                    const cantAfford = !owned && moneyRub < price;
                    return (
                      <button
                        key={p.hex}
                        onClick={() => onPaint(p.hex)}
                        disabled={cantAfford}
                        className={`flex cursor-pointer items-center gap-2 rounded-lg border px-2.5 py-2 text-left text-xs transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                          active
                            ? 'border-amber-400 bg-amber-500/15 text-white'
                            : 'border-slate-400/20 bg-[#131d31] text-slate-200 hover:border-slate-300/45'
                        }`}
                      >
                        <span
                          className="h-5 w-5 shrink-0 rounded border border-white/25"
                          style={{ backgroundColor: p.hex }}
                        />
                        <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
                        {owned ? (
                          active ? (
                            <Check className="h-3.5 w-3.5 shrink-0 text-amber-400" />
                          ) : (
                            <span className="shrink-0 text-[10px] font-semibold text-emerald-400">
                              ОК
                            </span>
                          )
                        ) : (
                          <span className="shrink-0 text-[10px] font-bold text-amber-300 tabular-nums">
                            {price.toLocaleString('ru-RU')} ₽
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Ливрея такси */}
              {!isBike && cat.isTaxiEligible && (
                <div>
                  <div className="mb-1.5 text-xs font-semibold text-slate-200">Ливрея</div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => onSetLivery('stock')}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                        activeOwned.livery !== 'taxi'
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-300 hover:border-slate-300/45'
                      }`}
                    >
                      Заводская
                    </button>
                    <button
                      onClick={() => onSetLivery('taxi')}
                      disabled={!unlockedLiveries.has('taxi') && moneyRub < TAXI_LIVERY_PRICE_RUB}
                      className={`cursor-pointer rounded-lg border px-3 py-2 text-xs font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
                        activeOwned.livery === 'taxi'
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200 hover:border-slate-300/45'
                      }`}
                    >
                      {unlockedLiveries.has('taxi')
                        ? 'Такси'
                        : `Такси (${TAXI_LIVERY_PRICE_RUB.toLocaleString('ru-RU')} ₽)`}
                    </button>
                  </div>
                </div>
              )}

              {/* Внешний обвес и оснащение */}
              {!isBike && (
                <div>
                  <div className="mb-2 text-xs font-semibold text-slate-200">
                    Обвес и оснащение
                  </div>
                  <div className="flex flex-col gap-2">
                    {UPGRADE_CATALOG.map((up) => {
                      const owned = activeOwned.upgrades[up.id];
                      const cantAfford = !owned && moneyRub < up.price;
                      return (
                        <div
                          key={up.id}
                          className="flex flex-col gap-1.5 rounded-xl border border-slate-400/20 bg-[#131d31] p-3"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-bold text-white">{up.name}</span>
                            <span
                              className={`text-[11px] font-bold tabular-nums ${
                                owned ? 'text-emerald-400' : 'text-amber-300'
                              }`}
                            >
                              {owned ? 'Установлено' : `${up.price.toLocaleString('ru-RU')} ₽`}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-400">{up.description}</p>
                          {!owned && (
                            <button
                              onClick={() => onBuyUpgrade(up.id)}
                              disabled={cantAfford}
                              className="mt-0.5 cursor-pointer rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
                            >
                              {cantAfford
                                ? 'Недостаточно ₽'
                                : `Купить (${up.price.toLocaleString('ru-RU')} ₽)`}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}

function SliderRow({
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
    <label className="flex flex-col gap-1.5 text-xs">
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

function SetupApplyBlock({
  dirty,
  moneyRub,
  onApply,
  onDiscard,
}: {
  dirty: boolean;
  moneyRub: number;
  onApply: () => void;
  onDiscard: () => void;
}) {
  const cantAfford = moneyRub < TUNING_SETUP_FEE_RUB;
  return (
    <div className="mt-1 flex flex-col gap-2 rounded-xl border border-slate-400/20 bg-[#131d31] p-3">
      <div className="flex items-center justify-between text-[11px]">
        <span className="text-slate-300">Стендовая настройка</span>
        <span className="font-bold text-amber-300 tabular-nums">
          {TUNING_SETUP_FEE_RUB.toLocaleString('ru-RU')} ₽
        </span>
      </div>
      <div className="flex gap-2">
        <button
          onClick={onApply}
          disabled={!dirty || cantAfford}
          className="flex-1 cursor-pointer rounded-lg bg-amber-500 px-3 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-700 disabled:text-slate-400"
        >
          {!dirty
            ? 'Без изменений'
            : cantAfford
            ? 'Недостаточно ₽'
            : `Применить (${TUNING_SETUP_FEE_RUB.toLocaleString('ru-RU')} ₽)`}
        </button>
        {dirty && (
          <button
            onClick={onDiscard}
            className="cursor-pointer rounded-lg border border-slate-400/25 bg-[#0b1220] px-3 py-2 text-xs font-semibold text-slate-300 hover:border-slate-300/50"
          >
            Отмена
          </button>
        )}
      </div>
    </div>
  );
}
