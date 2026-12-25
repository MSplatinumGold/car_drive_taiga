import { useEffect, useState } from 'react';
import { Bug, Check, RotateCcw, Trash2, X } from 'lucide-react';
import { BETA_ONLY_ZHIGULI, VEHICLE_ORDER, VEHICLE_SPECS } from '../game/constants';
import type { DebugSnapshot, VehicleId } from '../game/types';
import { RUSSIA_CORRIDOR_MANIFEST, type WorldModeId } from '../game/worldSchema';

const CORRIDOR_POI_IDS = new Set([
  'poi_mid1_hotel',
  'poi_mid1_village',
  'poi_mid2_hotel',
  'poi_mid2_view',
  'poi_vl_port',
]);

const CORRIDOR_QUICK_TELEPORTS: Array<{
  id: string;
  label: string;
  group: 'city' | 'bridge' | 'poi';
  x: number;
  z: number;
}> = [
  ...RUSSIA_CORRIDOR_MANIFEST.cities.map((c) => ({
    id: `city_${c.id}`,
    label: c.name,
    group: 'city' as const,
    x: c.spawnX,
    z: c.spawnZ,
  })),
  ...RUSSIA_CORRIDOR_MANIFEST.bridges.map((b) => ({
    id: `bridge_${b.id}`,
    label: b.id === 'bridge_ob' ? 'Мост через Обь' : 'Вантовый мост',
    group: 'bridge' as const,
    x: Math.round(b.x - b.lengthM * 0.5 - 30),
    z: b.z,
  })),
  ...RUSSIA_CORRIDOR_MANIFEST.pois
    .filter((p) => CORRIDOR_POI_IDS.has(p.id))
    .map((p) => ({
      id: p.id,
      label: p.name,
      group: 'poi' as const,
      x: Math.round(p.x + (p.parkingOffset?.x ?? 0)),
      z: Math.round(p.z + (p.parkingOffset?.z ?? 0)),
    })),
];

interface DebugPanelProps {
  open: boolean;
  onClose: () => void;
  getSnapshot: () => DebugSnapshot;
  onClearErrors: () => void;
  onSwitchVehicle: (id: VehicleId) => void;
  onSwitchWorldMode: (mode: WorldModeId) => void;
  onTeleportCoords: (x: number, z: number) => void;
  onResetToSawmill: () => void;
  onDebugAddMoney: (deltaRub: number) => void;
  onDebugAddVehicleXp: (deltaXp: number) => void;
  onDebugResetEconomy: () => void;
  onDebugDrainFuel: () => void;
  onDebugBreakEngine: () => void;
  onDebugLoadParcel: () => void;
  onDebugLoadCargo: () => void;
  onDebugDropCargo: () => void;
  onExportSave: () => string;
  onImportSave: (rawJson: string) => { ok: true } | { ok: false; error: string };
}

type DebugTab = 'perf' | 'world' | 'beta' | 'eco';

interface PerfMemory {
  usedJSHeapSize: number;
  totalJSHeapSize: number;
  jsHeapSizeLimit: number;
}

function getJsHeapMb(): { used: string; total: string; limit: string } | null {
  const perf = performance as Performance & { memory?: PerfMemory };
  if (!perf.memory) return null;
  const mb = 1024 * 1024;
  return {
    used: (perf.memory.usedJSHeapSize / mb).toFixed(1),
    total: (perf.memory.totalJSHeapSize / mb).toFixed(1),
    limit: (perf.memory.jsHeapSizeLimit / mb).toFixed(0),
  };
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 Б';
  if (bytes < 1024) return `${Math.round(bytes)} Б`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} КБ`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} МБ`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} ГБ`;
}

function formatUptime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return `${h}ч ${m}м`;
  if (m > 0) return `${m}м ${rem}с`;
  return `${rem}с`;
}

export function DebugPanel({
  open,
  onClose,
  getSnapshot,
  onClearErrors,
  onSwitchVehicle,
  onSwitchWorldMode,
  onTeleportCoords,
  onResetToSawmill,
  onDebugAddMoney,
  onDebugAddVehicleXp,
  onDebugResetEconomy,
  onDebugDrainFuel,
  onDebugBreakEngine,
  onDebugLoadParcel,
  onDebugLoadCargo,
  onDebugDropCargo,
  onExportSave,
  onImportSave,
}: DebugPanelProps) {
  const [tab, setTab] = useState<DebugTab>('perf');
  const [snap, setSnap] = useState<DebugSnapshot | null>(null);
  const [longTasks, setLongTasks] = useState<{ supported: boolean; count: number; maxMs: number }>({
    supported: false,
    count: 0,
    maxMs: 0,
  });
  const [tpX, setTpX] = useState('0');
  const [tpZ, setTpZ] = useState('7');
  const [saveJsonText, setSaveJsonText] = useState('');
  const [saveStatus, setSaveStatus] = useState<{ text: string; ok: boolean } | null>(null);
  const [polledTraffic, setPolledTraffic] = useState<{
    uptimeSec: number;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    msgsIn: number;
    msgsOut: number;
  } | null>(null);

  // Опрос общего трафика сервера пока открыта панель (работает даже если клиент офлайн).
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const poll = async () => {
      try {
        const res = await fetch('/api/mp/info', { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (alive && data && data.traffic) {
          setPolledTraffic(data.traffic);
        }
      } catch {
        // Если сервер недоступен, остаётся последнее известное значение из pong
      }
    };
    void poll();
    const tid = window.setInterval(() => {
      void poll();
    }, 3000);
    return () => {
      alive = false;
      window.clearInterval(tid);
    };
  }, [open]);

  // Сбор телеметрии и PerformanceObserver включаются ТОЛЬКО пока панель открыта (низкий оверхед).
  useEffect(() => {
    if (!open) return;
    setSnap(getSnapshot());
    const id = window.setInterval(() => {
      setSnap(getSnapshot());
    }, 350);

    let observer: PerformanceObserver | null = null;
    try {
      const supported =
        typeof PerformanceObserver !== 'undefined' &&
        Array.isArray(PerformanceObserver.supportedEntryTypes) &&
        PerformanceObserver.supportedEntryTypes.includes('longtask');
      if (supported) {
        setLongTasks({ supported: true, count: 0, maxMs: 0 });
        observer = new PerformanceObserver((list) => {
          const entries = list.getEntries();
          if (entries.length === 0) return;
          setLongTasks((prev) => {
            let maxMs = prev.maxMs;
            for (const entry of entries) {
              if (entry.duration > maxMs) maxMs = entry.duration;
            }
            return {
              supported: true,
              count: prev.count + entries.length,
              maxMs,
            };
          });
        });
        observer.observe({ type: 'longtask', buffered: false });
      } else {
        setLongTasks({ supported: false, count: 0, maxMs: 0 });
      }
    } catch {
      setLongTasks({ supported: false, count: 0, maxMs: 0 });
    }

    return () => {
      window.clearInterval(id);
      observer?.disconnect();
    };
  }, [open, getSnapshot]);

  if (!open || !snap) return null;

  const heap = getJsHeapMb();
  const activeSpec = VEHICLE_SPECS[snap.vehicleId];
  const gearText = snap.gear === -1 ? 'R' : snap.gear === 0 ? 'N' : String(snap.gear);

  const handleTeleport = () => {
    const x = Number(tpX);
    const z = Number(tpZ);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return;
    if (snap.worldMode === 'russia_corridor') {
      onTeleportCoords(Math.max(-1400, Math.min(21400, x)), Math.max(-1800, Math.min(1800, z)));
    } else {
      onTeleportCoords(Math.max(-1150, Math.min(1150, x)), Math.max(-1150, Math.min(1150, z)));
    }
    setSnap(getSnapshot());
  };

  const handleQuickTeleport = (x: number, z: number) => {
    if (snap.worldMode !== 'russia_corridor') {
      onSwitchWorldMode('russia_corridor');
    }
    setTpX(String(x));
    setTpZ(String(z));
    onTeleportCoords(x, z);
    setSnap(getSnapshot());
  };

  return (
    <div className="pointer-events-auto fixed top-3 right-3 z-50 flex max-h-[calc(100vh-24px)] w-[min(390px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border border-amber-400/45 bg-[#0a101d]/95 text-slate-100 shadow-2xl sm:top-[152px] sm:right-auto sm:left-3 sm:max-h-[calc(100vh-170px)]">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-slate-400/20 px-3.5 py-2.5">
        <div className="flex items-center gap-2">
          <Bug className="h-4 w-4 text-amber-400" />
          <span className="font-display text-xs font-bold tracking-wide text-white uppercase">
            Диагностика (F3)
          </span>
          <span className="text-[11px] font-semibold text-sky-400 tabular-nums">
            {snap.fps} FPS
          </span>
        </div>
        <button
          onClick={onClose}
          className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
          title="Закрыть панель (F3)"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Tabs */}
      <div className="flex gap-1 border-b border-slate-400/15 bg-[#070c16] px-2.5 py-1.5 text-[11px]">
        <button
          onClick={() => setTab('perf')}
          className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
            tab === 'perf' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Нагрузка
        </button>
        <button
          onClick={() => setTab('world')}
          className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
            tab === 'world' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Мир и авто
        </button>
        <button
          onClick={() => setTab('beta')}
          className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
            tab === 'beta' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Бета{snap.errors.length > 0 ? ` (${snap.errors.length})` : ''}
        </button>
        <button
          onClick={() => setTab('eco')}
          className={`cursor-pointer rounded-md px-2.5 py-1 font-semibold ${
            tab === 'eco' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
          }`}
        >
          Сейв
        </button>
      </div>

      <div className="taiga-scroll flex-1 overflow-y-auto p-3 text-[11px]">
        {tab === 'perf' && (
          <div className="flex flex-col gap-2.5">
            <div className="grid grid-cols-3 gap-1.5 tabular-nums">
              <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2">
                <div className="text-[10px] text-slate-400">FPS</div>
                <div className="font-display text-base font-bold text-white">{snap.fps}</div>
              </div>
              <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2">
                <div className="text-[10px] text-slate-400">Кадр ср.</div>
                <div className="font-display text-base font-bold text-sky-400">
                  {snap.frameMsAvg.toFixed(1)} мс
                </div>
              </div>
              <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2">
                <div className="text-[10px] text-slate-400">Кадр макс.</div>
                <div
                  className={`font-display text-base font-bold ${
                    snap.frameMsMax > 50 ? 'text-rose-400' : 'text-emerald-400'
                  }`}
                >
                  {snap.frameMsMax.toFixed(1)} мс
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Three.js (renderer.info)
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Draw calls</span>
                  <span className="font-semibold text-white">{snap.drawCalls}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Треугольники</span>
                  <span className="font-semibold text-white">
                    {snap.triangles.toLocaleString('ru-RU')}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Геометрии</span>
                  <span className="text-slate-200">{snap.geometries}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Текстуры</span>
                  <span className="text-slate-200">{snap.textures}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Шейдеры</span>
                  <span className="text-slate-200">{snap.programs}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">DPR</span>
                  <span className="text-slate-200">{snap.pixelRatio.toFixed(2)}</span>
                </div>
                <div className="col-span-2 flex justify-between">
                  <span className="text-slate-400">Буфер рендера</span>
                  <span className="text-slate-200">
                    {snap.canvasWidth}×{snap.canvasHeight}
                    {snap.isSoftwareGl ? ' (прогр. WebGL)' : ''}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5 tabular-nums">
              <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">
                Память JS Heap
              </div>
              {heap ? (
                <div className="flex justify-between text-slate-200">
                  <span>Занято: {heap.used} МБ</span>
                  <span className="text-slate-400">
                    Выд: {heap.total} / лимит {heap.limit} МБ
                  </span>
                </div>
              ) : (
                <div className="text-slate-400">
                  Недоступно в этом браузере (только Chromium).
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5 tabular-nums">
              <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">
                Long Tasks (&gt; 50 мс)
              </div>
              {longTasks.supported ? (
                <div className="flex justify-between text-slate-200">
                  <span>Событий: {longTasks.count}</span>
                  <span className="text-slate-400">Макс: {longTasks.maxMs.toFixed(0)} мс</span>
                </div>
              ) : (
                <div className="text-slate-400">
                  PerformanceObserver longtask не поддерживается этим браузером.
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'world' && (
          <div className="flex flex-col gap-2.5 tabular-nums">
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Мир и плотность
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">Дальность</span>
                  <span className="text-white">{snap.drawDistance} м</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">forestDensity</span>
                  <span className="text-white">{snap.forestDensity.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Лимит дер./кам.</span>
                  <span className="text-slate-200">
                    {snap.treeDensityLimit.toFixed(2)} / {snap.rockDensityLimit.toFixed(2)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Коллизии</span>
                  <span className="text-slate-200">{snap.collidersTotal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Деревья (всего)</span>
                  <span className="text-slate-200">{snap.treesTotal}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Камни (всего)</span>
                  <span className="text-slate-200">{snap.rocksTotal}</span>
                </div>
                <div className="col-span-2 flex justify-between border-t border-slate-400/15 pt-1 mt-1">
                  <span className="text-slate-400">Режим / биом</span>
                  <span className="text-right text-amber-300">
                    {snap.worldMode === 'russia_corridor' ? snap.biomeLabel : 'Тайга (полигон)'}
                  </span>
                </div>
                {snap.worldMode === 'russia_corridor' && (
                  <>
                    <div className="col-span-2 flex justify-between">
                      <span className="text-slate-400">Ближайший город</span>
                      <span className="text-slate-200">{snap.nearestCity}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Чанки (акт/ср/дал)</span>
                      <span className="text-sky-300">
                        {snap.loadedChunks} ({snap.activeChunks}/{snap.midChunks}/{snap.farChunks})
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Очередь чанков</span>
                      <span className="text-slate-200">{snap.queuedChunks}</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Origin X/Z</span>
                      <span className="text-slate-200">
                        {Math.round(snap.originX)} / {Math.round(snap.originZ)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-400">Сдвиги origin</span>
                      <span className="text-emerald-300">{snap.originShifts}</span>
                    </div>
                    <div className="col-span-2 flex justify-between">
                      <span className="text-slate-400">Мировые X / Z</span>
                      <span className="text-white">
                        {snap.worldX.toFixed(1)} / {snap.worldZ.toFixed(1)}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Автомобиль: {activeSpec.name}
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-400">X / Z</span>
                  <span className="text-white">
                    {snap.x.toFixed(1)} / {snap.z.toFixed(1)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Высота / курс</span>
                  <span className="text-white">
                    {snap.y.toFixed(1)} м / {snap.headingDeg}°
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Скорость / пер.</span>
                  <span className="text-amber-400 font-semibold">
                    {snap.speedKmh} км/ч · {gearText}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">RPM / буст</span>
                  <span className="text-slate-200">
                    {snap.rpm} · {snap.turboBoost.toFixed(2)}
                  </span>
                </div>
                <div className="col-span-2 flex justify-between">
                  <span className="text-slate-400">Увязание (bogged)</span>
                  <span className="text-slate-200">{(snap.boggedFactor * 100).toFixed(0)}%</span>
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2">
              <div className="mb-1 text-[10px] font-semibold text-slate-400 uppercase">
                Колёса (нагрузка / снос / снег)
              </div>
              <div className="grid grid-cols-4 gap-1 text-[10px] text-slate-400">
                <span>Кол.</span>
                <span>Н</span>
                <span>Slip</span>
                <span>Покр.</span>
              </div>
              {snap.wheels.map((w) => (
                <div
                  key={w.id}
                  className={`grid grid-cols-4 gap-1 py-0.5 text-[10px] ${
                    w.grounded ? 'text-slate-200' : 'text-slate-500'
                  }`}
                >
                  <span className="font-semibold">{w.label}</span>
                  <span>{w.grounded ? Math.round(w.loadN) : 'air'}</span>
                  <span>{w.slipMag.toFixed(2)}</span>
                  <span className="truncate">{w.surface === 'asphalt' ? 'асф.' : w.surface === 'packed_snow' ? 'накат' : w.surface === 'deep_snow' ? `снег ${(w.snowDepth * 100).toFixed(0)}см` : w.surface === 'ice' ? 'лёд' : 'грав.'}</span>
                </div>
              ))}
            </div>

            {snap.mp && (
              <div className="rounded-lg border border-sky-400/25 bg-[#121c30] p-2.5">
                <div className="mb-1.5 text-[10px] font-semibold text-sky-300 uppercase">
                  Сеть / Мультиплеер (WS)
                </div>
                <div className="grid grid-cols-2 gap-x-3 gap-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-400">Статус</span>
                    <span
                      className={
                        snap.mp.status === 'connected'
                          ? 'text-emerald-400'
                          : snap.mp.status === 'error'
                          ? 'text-rose-400'
                          : 'text-slate-200'
                      }
                    >
                      {snap.mp.status === 'connected'
                        ? 'В сети'
                        : snap.mp.status === 'connecting'
                        ? 'Подкл...'
                        : snap.mp.status === 'error'
                        ? 'Ошибка'
                        : 'Офлайн'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Игроки</span>
                    <span className="text-white">
                      {snap.mp.playerCount}/{snap.mp.maxPlayers}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Комната</span>
                    <span className="truncate text-slate-200">
                      {snap.mp.roomCode ?? '—'}
                      {snap.mp.isHost ? ' (хост)' : ''}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">RTT / пинг</span>
                    <span className="text-amber-300">{snap.mp.pingMs} мс</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">TX / RX</span>
                    <span className="text-slate-200">
                      {snap.mp.txRateHz} / {snap.mp.rxRateHz} Гц
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-400">Удар (лок/серв)</span>
                    <span className="text-slate-200">
                      {snap.mp.collisionsLocal} / {snap.mp.collisionsServer}
                    </span>
                  </div>
                  <div className="col-span-2 mt-0.5 flex justify-between border-t border-slate-400/15 pt-1 tabular-nums">
                    <span className="text-slate-400">Клиент (TX / RX)</span>
                    <span className="text-slate-200">
                      {formatBytes(snap.mp.clientBytesTx)} / {formatBytes(snap.mp.clientBytesRx)}
                    </span>
                  </div>
                  {(() => {
                    const st = polledTraffic ?? snap.mp.serverTraffic;
                    if (!st) return null;
                    return (
                      <>
                        <div className="col-span-2 flex justify-between tabular-nums">
                          <span className="text-slate-400">
                            Сервер всего ({formatUptime(st.uptimeSec)})
                          </span>
                          <span className="font-semibold text-amber-300">
                            {formatBytes(st.totalBytes)}
                          </span>
                        </div>
                        <div className="col-span-2 flex justify-between text-[10px] tabular-nums">
                          <span className="text-slate-400">Сервер Вх / Исх</span>
                          <span className="text-slate-300">
                            {formatBytes(st.bytesIn)} / {formatBytes(st.bytesOut)} ·{' '}
                            {formatBytes(st.totalBytes / Math.max(1, st.uptimeSec))}/с
                          </span>
                        </div>
                      </>
                    );
                  })()}
                  {snap.mp.lastError && (
                    <div className="col-span-2 truncate text-[10px] text-rose-300">
                      {snap.mp.lastError}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {tab === 'beta' && (
          <div className="flex flex-col gap-3">
            {/* Скрытые в обычном гараже машины остаются полностью рабочими здесь */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  Выбор любой машины (6/6)
                </span>
                {BETA_ONLY_ZHIGULI && (
                  <span className="text-[10px] text-amber-400">В гараже скрыты 5</span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {VEHICLE_ORDER.map((id) => {
                  const v = VEHICLE_SPECS[id];
                  const active = snap.vehicleId === id;
                  return (
                    <button
                      key={id}
                      onClick={() => {
                        onSwitchVehicle(id);
                        setSnap(getSnapshot());
                      }}
                      className={`flex cursor-pointer items-center justify-between rounded-md border px-2 py-1.5 text-left text-[11px] transition-colors ${
                        active
                          ? 'border-amber-400 bg-amber-500/15 font-semibold text-white'
                          : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-400/45'
                      }`}
                    >
                      <span className="truncate">{v.name}</span>
                      {active && <Check className="h-3 w-3 shrink-0 text-amber-400" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Переключение режима карты */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Режим карты
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    onSwitchWorldMode('polygon_taiga');
                    setSnap(getSnapshot());
                  }}
                  className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] transition-colors ${
                    snap.worldMode === 'polygon_taiga'
                      ? 'border-amber-400 bg-amber-500/15 font-semibold text-white'
                      : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-400/45'
                  }`}
                >
                  Полигон (Тайга)
                </button>
                <button
                  onClick={() => {
                    onSwitchWorldMode('russia_corridor');
                    setSnap(getSnapshot());
                  }}
                  className={`cursor-pointer rounded-md border px-2 py-1.5 text-[11px] transition-colors ${
                    snap.worldMode === 'russia_corridor'
                      ? 'border-amber-400 bg-amber-500/15 font-semibold text-white'
                      : 'border-slate-400/20 bg-[#0b1220] text-slate-300 hover:border-slate-400/45'
                  }`}
                >
                  Россия (бета)
                </button>
              </div>
            </div>

            {/* Быстрый телепорт по городам, мостам и POI коридора */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  Города и точки (Россия)
                </span>
                {snap.worldMode !== 'russia_corridor' && (
                  <span className="text-[10px] text-amber-400">включит коридор</span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5 mb-1.5">
                {CORRIDOR_QUICK_TELEPORTS.filter((t) => t.group === 'city').map((t) => (
                  <button
                    key={t.id}
                    onClick={() => handleQuickTeleport(t.x, t.z)}
                    className="cursor-pointer rounded-md border border-amber-400/35 bg-amber-500/10 px-1.5 py-1.5 text-[10px] font-semibold text-amber-100 hover:border-amber-400 hover:bg-amber-500/20 truncate"
                    title={`${t.label} (${t.x}, ${t.z})`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {CORRIDOR_QUICK_TELEPORTS.filter((t) => t.group !== 'city').map((t) => (
                  <button
                    key={t.id}
                    onClick={() => handleQuickTeleport(t.x, t.z)}
                    className="cursor-pointer rounded-md border border-slate-400/20 bg-[#0b1220] px-2 py-1 text-left text-[10px] text-slate-200 hover:border-sky-400/60 truncate"
                    title={`${t.label} (${t.x}, ${t.z})`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Телепорт по координатам */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                {snap.worldMode === 'russia_corridor' ? 'Телепорт — мировые X / Z' : 'Телепорт (X / Z)'}
              </div>
              <div className="flex items-center gap-1.5">
                <input
                  type="number"
                  value={tpX}
                  onChange={(e) => setTpX(e.target.value)}
                  placeholder="X"
                  className="w-20 rounded-md border border-slate-400/25 bg-[#0b1220] px-2 py-1 text-[11px] text-white tabular-nums"
                />
                <input
                  type="number"
                  value={tpZ}
                  onChange={(e) => setTpZ(e.target.value)}
                  placeholder="Z"
                  className="w-20 rounded-md border border-slate-400/25 bg-[#0b1220] px-2 py-1 text-[11px] text-white tabular-nums"
                />
                <button
                  onClick={handleTeleport}
                  className="cursor-pointer rounded-md bg-amber-500 px-2.5 py-1 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
                >
                  Тп
                </button>
                <button
                  onClick={() => {
                    onResetToSawmill();
                    setSnap(getSnapshot());
                  }}
                  className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-400/25 bg-[#0b1220] px-2 py-1 text-[11px] text-slate-200 hover:border-amber-400/60"
                  title="Сброс на лесопилку"
                >
                  <RotateCcw className="h-3 w-3" />
                  База
                </button>
              </div>
            </div>

            {/* Журнал ошибок */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-[10px] font-semibold text-slate-400 uppercase">
                  Журнал ошибок ({snap.errors.length})
                </span>
                {snap.errors.length > 0 && (
                  <button
                    onClick={() => {
                      onClearErrors();
                      setSnap(getSnapshot());
                    }}
                    className="flex cursor-pointer items-center gap-1 text-[10px] text-slate-400 hover:text-white"
                  >
                    <Trash2 className="h-3 w-3" />
                    Очистить
                  </button>
                )}
              </div>
              {snap.errors.length === 0 ? (
                <div className="text-slate-400">Ошибок JS не зафиксировано.</div>
              ) : (
                <div className="flex max-h-40 flex-col gap-1 overflow-y-auto">
                  {snap.errors.map((err) => (
                    <div
                      key={err.id}
                      className="rounded border border-rose-500/30 bg-rose-950/35 px-2 py-1 text-[10px] break-words text-rose-200"
                    >
                      <span className="mr-1 text-rose-400 tabular-nums">[{err.time}]</span>
                      {err.kind === 'rejection' ? 'Promise: ' : ''}
                      {err.message}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {tab === 'eco' && snap.economy && (
          <div className="flex flex-col gap-2.5">
            {/* Состояние схемы сохранения */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold text-slate-400 uppercase">
                  Экономика · схема v{snap.economy.schemaVersion}
                </span>
                <span className="text-slate-400 tabular-nums">
                  {formatBytes(snap.economy.saveBytes)}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Баланс</span>
                  <span className="font-semibold text-emerald-400">
                    {snap.economy.moneyRub.toLocaleString('ru-RU')} ₽
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Заказов</span>
                  <span className="text-white">{snap.economy.completedJobs}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Заработано</span>
                  <span className="text-slate-200">
                    {snap.economy.totalEarnedRub.toLocaleString('ru-RU')} ₽
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Потрачено</span>
                  <span className="text-slate-200">
                    {snap.economy.totalSpentRub.toLocaleString('ru-RU')} ₽
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Тутор</span>
                  <span className="text-amber-300">{snap.economy.tutorialStage}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Подарен вел</span>
                  <span className="text-slate-200">
                    {snap.economy.giftedBikeReceived ? 'да' : 'нет'}
                  </span>
                </div>
              </div>
            </div>

            {/* Прогресс текущей машины */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold text-slate-400 uppercase">
                  {activeSpec.name}
                </span>
                <span className={snap.economy.activeVehicleOwned ? 'text-emerald-400' : 'text-amber-300'}>
                  {snap.economy.activeVehicleOwned ? 'в гараже' : 'не куплена'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                <div className="flex justify-between">
                  <span className="text-slate-400">Уровень</span>
                  <span className="font-semibold text-sky-400">
                    {snap.economy.activeVehicleLevel}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">XP</span>
                  <span className="text-slate-200">
                    {snap.economy.activeVehicleXpInLevel} / {snap.economy.activeVehicleXpForNext}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Бак</span>
                  <span className="text-slate-200">
                    {snap.economy.activeVehicleFuelL.toFixed(1)} / {snap.economy.activeVehicleFuelCapL} л
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Пробег</span>
                  <span className="text-slate-200">
                    {snap.economy.activeVehicleOdometerKm.toFixed(1)} км
                  </span>
                </div>
                <div className="col-span-2 flex justify-between text-[10px]">
                  <span className="text-slate-400">Износ (дв / подв / торм / шины)</span>
                  <span className="text-slate-200">
                    {Math.round(snap.economy.activeVehicleWear.engine * 100)}% /{' '}
                    {Math.round(snap.economy.activeVehicleWear.suspension * 100)}% /{' '}
                    {Math.round(snap.economy.activeVehicleWear.brakes * 100)}% /{' '}
                    {Math.round(snap.economy.activeVehicleWear.tires * 100)}%
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">Стиль</span>
                  <span className="text-slate-200">{snap.economy.activeVehicleLivery}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-400">В гараже</span>
                  <span className="text-slate-200">{snap.economy.ownedVehiclesCount}/6</span>
                </div>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-1.5 border-t border-slate-400/15 pt-1.5 text-center text-[10px] tabular-nums">
                <div>
                  <div className="text-slate-400">Дома</div>
                  <div className="font-semibold text-white">{snap.economy.propertiesCount}</div>
                </div>
                <div>
                  <div className="text-slate-400">Бизнесы</div>
                  <div className="font-semibold text-white">{snap.economy.businessesCount}</div>
                </div>
                <div>
                  <div className="text-slate-400">Работники</div>
                  <div className="font-semibold text-white">{snap.economy.employeesCount}</div>
                </div>
              </div>
            </div>

            {/* Тестовые кнопки проверки сохранения */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Тест экономики
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    onDebugAddMoney(1000);
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  +1 000 ₽
                </button>
                <button
                  onClick={() => {
                    onDebugAddMoney(50000);
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-emerald-400/35 bg-emerald-500/10 px-2 py-1.5 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/20"
                >
                  +50 000 ₽
                </button>
                <button
                  onClick={() => {
                    onDebugAddVehicleXp(250);
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-sky-400/35 bg-sky-500/10 px-2 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
                >
                  +250 XP авто
                </button>
                <button
                  onClick={() => {
                    onDebugAddVehicleXp(2000);
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-sky-400/35 bg-sky-500/10 px-2 py-1.5 text-[11px] font-semibold text-sky-200 hover:bg-sky-500/20"
                >
                  +2 000 XP авто
                </button>
                <button
                  onClick={() => {
                    onDebugDrainFuel();
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                >
                  Слить бак
                </button>
                <button
                  onClick={() => {
                    onDebugBreakEngine();
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-rose-400/35 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  Сломать мотор
                </button>
                <button
                  onClick={() => {
                    onDebugLoadParcel();
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                >
                  Погрузить коробку
                </button>
                <button
                  onClick={() => {
                    onDebugLoadCargo();
                    setSnap(getSnapshot());
                  }}
                  className="cursor-pointer rounded-md border border-amber-400/35 bg-amber-500/10 px-2 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                >
                  Разный груз
                </button>
                <button
                  onClick={() => {
                    onDebugDropCargo();
                    setSnap(getSnapshot());
                  }}
                  className="col-span-2 cursor-pointer rounded-md border border-slate-400/35 bg-slate-500/10 px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:bg-slate-500/20"
                >
                  Сбросить груз
                </button>
                <button
                  onClick={() => {
                    onDebugResetEconomy();
                    setSaveStatus({ text: 'Экономика сброшена до 500 ₽', ok: true });
                    setSnap(getSnapshot());
                  }}
                  className="col-span-2 cursor-pointer rounded-md border border-rose-400/35 bg-rose-500/10 px-2 py-1.5 text-[11px] font-semibold text-rose-200 hover:bg-rose-500/20"
                >
                  Сброс экономики (500 ₽, XP 0)
                </button>
              </div>
            </div>

            {/* Экспорт / Импорт JSON */}
            <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
              <div className="mb-1.5 text-[10px] font-semibold text-slate-400 uppercase">
                Бэкап сохранения (JSON)
              </div>
              <div className="mb-1.5 grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    const json = onExportSave();
                    setSaveJsonText(json);
                    try {
                      const blob = new Blob([json], { type: 'application/json' });
                      const url = URL.createObjectURL(blob);
                      const a = document.createElement('a');
                      a.href = url;
                      a.download = 'taiga_drive_save.json';
                      a.click();
                      URL.revokeObjectURL(url);
                      setSaveStatus({ text: 'Файл выгружен и показан ниже', ok: true });
                    } catch {
                      setSaveStatus({ text: 'JSON показан ниже (скачивание недоступно)', ok: true });
                    }
                  }}
                  className="cursor-pointer rounded-md border border-amber-400/40 bg-amber-500/15 px-2 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/25"
                >
                  Экспорт JSON
                </button>
                <button
                  onClick={() => {
                    const res = onImportSave(saveJsonText);
                    if (res.ok) {
                      setSaveStatus({ text: 'Сохранение успешно применено', ok: true });
                      setSnap(getSnapshot());
                    } else {
                      setSaveStatus({ text: res.error, ok: false });
                    }
                  }}
                  className="cursor-pointer rounded-md border border-slate-400/30 bg-[#0b1220] px-2 py-1.5 text-[11px] font-semibold text-slate-200 hover:border-amber-400/60"
                >
                  Импорт JSON
                </button>
              </div>
              <textarea
                value={saveJsonText}
                onChange={(e) => setSaveJsonText(e.target.value)}
                placeholder="Вставьте JSON сохранения сюда для импорта..."
                rows={4}
                className="w-full rounded-md border border-slate-400/25 bg-[#0b1220] p-2 font-mono text-[10px] text-slate-200 placeholder:text-slate-500"
              />
              {saveStatus && (
                <div
                  className={`mt-1 text-[10px] ${
                    saveStatus.ok ? 'text-emerald-300' : 'text-rose-300'
                  }`}
                >
                  {saveStatus.text}
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
