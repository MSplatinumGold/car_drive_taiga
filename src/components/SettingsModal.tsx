import { useEffect, useState } from 'react';
import { Bug, Maximize2, Minimize2, Sliders, Volume2, X } from 'lucide-react';
import { PRESET_LABELS, SEASON_LABELS } from '../game/constants';
import {
  isFullscreenActive,
  isIosSafariLike,
  toggleFullscreen,
} from '../game/fullscreen';
import type {
  AudioSettings,
  GraphicsPresetId,
  GraphicsSettings,
  HudSnapshot,
  MobileHudMode,
  PhysicsSettings,
  SaveState,
  SeasonType,
  TimeOfDay,
  TrackMode,
  WeatherType,
} from '../game/types';

interface SettingsModalProps {
  save: SaveState;
  hud: HudSnapshot;
  fps: number;
  isSoftwareGl: boolean;
  gpuName: string;
  onClose: () => void;
  onSelectPreset: (preset: Exclude<GraphicsPresetId, 'custom'>) => void;
  onChangeGraphics: (next: GraphicsSettings) => void;
  onChangePhysics: (next: PhysicsSettings) => void;
  onChangeAudio: (next: AudioSettings) => void;
  onChangeTime: (t: TimeOfDay) => void;
  onChangeWeather: (w: WeatherType) => void;
  onChangeSeason: (s: SeasonType) => void;
  onChangeDynamicTime: (v: boolean) => void;
  onChangeDynamicWeather: (v: boolean) => void;
  onChangeMobileHud: (m: MobileHudMode) => void;
  onChangeMpShowRadarNames: (v: boolean) => void;
  onAction: (action: 'low' | 'lock' | 'chains' | 'tires' | 'heater' | 'wipers') => void;
  onTow: () => void;
  onOpenDebug: () => void;
}

type Tab = 'graphics' | 'physics' | 'weather';

export function SettingsModal({
  save,
  hud,
  fps,
  isSoftwareGl,
  gpuName,
  onClose,
  onSelectPreset,
  onChangeGraphics,
  onChangePhysics,
  onChangeAudio,
  onChangeTime,
  onChangeWeather,
  onChangeSeason,
  onChangeDynamicTime,
  onChangeDynamicWeather,
  onChangeMobileHud,
  onChangeMpShowRadarNames,
  onAction,
  onTow,
  onOpenDebug,
}: SettingsModalProps) {
  const [tab, setTab] = useState<Tab>('graphics');
  const [fsActive, setFsActive] = useState(false);
  const [fsHint, setFsHint] = useState<string | null>(null);
  const g = save.graphics;

  useEffect(() => {
    const sync = () => setFsActive(isFullscreenActive());
    sync();
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, []);

  const handleFullscreen = async () => {
    setFsHint(null);
    const result = await toggleFullscreen();
    if (result === 'unsupported') {
      setFsHint(
        isIosSafariLike()
          ? 'В iOS Safari: «Поделиться → На экран Домой».'
          : 'Браузер не поддерживает полный экран.'
      );
    } else if (result === 'failed') {
      setFsHint('Не удалось переключить полный экран.');
    }
  };

  const updateG = <K extends keyof GraphicsSettings>(key: K, val: GraphicsSettings[K]) => {
    onChangeGraphics({ ...g, preset: 'custom', [key]: val });
  };

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#060b14]/76 p-4">
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0e1626] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/15 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Пауза и настройки</h2>
            <p className="text-[11px] text-slate-400 tabular-nums">
              FPS: <span className="text-sky-400 font-semibold">{fps}</span> ·{' '}
              {isSoftwareGl ? 'Программный WebGL (iGPU)' : gpuName.slice(0, 38)}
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
            onClick={() => setTab('graphics')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'graphics' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Sliders className="h-3.5 w-3.5" />
            Графика
          </button>
          <button
            onClick={() => setTab('physics')}
            className={`cursor-pointer rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'physics' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            Физика и клавиши
          </button>
          <button
            onClick={() => setTab('weather')}
            className={`flex cursor-pointer items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold ${
              tab === 'weather' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:bg-white/5'
            }`}
          >
            <Volume2 className="h-3.5 w-3.5" />
            Погода и звук
          </button>
        </div>

        <div className="taiga-scroll flex-1 overflow-y-auto p-6">
          {tab === 'graphics' && (
            <div className="flex flex-col gap-5">
              {/* Presets */}
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Пресет качества</div>
                <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                  {(['ultra-low', 'low', 'medium', 'high', 'ultra'] as const).map((p) => (
                    <button
                      key={p}
                      onClick={() => onSelectPreset(p)}
                      className={`cursor-pointer rounded-lg border px-2 py-2 text-xs font-semibold transition-colors ${
                        g.preset === p
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200 hover:border-amber-400/50'
                      }`}
                    >
                      {PRESET_LABELS[p]}
                    </button>
                  ))}
                </div>
              </div>

              {/* Granular sliders */}
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Масштаб рендера</span>
                    <span className="tabular-nums text-white">{Math.round(g.renderScale * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.5}
                    max={1.0}
                    step={0.05}
                    value={g.renderScale}
                    onChange={(e) => updateG('renderScale', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Плотность леса</span>
                    <span className="tabular-nums text-white">{Math.round(g.forestDensity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.3}
                    max={1.2}
                    step={0.05}
                    value={g.forestDensity}
                    onChange={(e) => updateG('forestDensity', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Дальность видимости</span>
                    <span className="tabular-nums text-white">{g.drawDistance} м</span>
                  </div>
                  <input
                    type="range"
                    min={150}
                    max={1200}
                    step={25}
                    value={g.drawDistance}
                    onChange={(e) => updateG('drawDistance', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Снежинки в воздухе</span>
                    <span className="tabular-nums text-white">{g.snowParticles}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={4500}
                    step={150}
                    value={g.snowParticles}
                    onChange={(e) => updateG('snowParticles', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Шлейф снега из-под колёс</span>
                    <span className="tabular-nums text-white">{g.sprayParticles}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={520}
                    step={20}
                    value={g.sprayParticles}
                    onChange={(e) => updateG('sprayParticles', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Искры снега (Glint)</span>
                    <span className="tabular-nums text-white">{Math.round(g.snowSparkle * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.1}
                    value={g.snowSparkle}
                    onChange={(e) => updateG('snowSparkle', Number(e.target.value))}
                    className="taiga-range"
                  />
                </label>
              </div>

              {/* Select options */}
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-xs">
                  <span className="text-slate-300">Тени</span>
                  <select
                    value={g.shadowMapSize}
                    onChange={(e) =>
                      updateG('shadowMapSize', Number(e.target.value) as GraphicsSettings['shadowMapSize'])
                    }
                    className="rounded bg-[#0a101d] px-2 py-1 text-white"
                  >
                    <option value={0}>Выкл (только блоб)</option>
                    <option value={512}>512 px</option>
                    <option value={1024}>1024 px</option>
                    <option value={2048}>2048 px</option>
                    <option value={4096}>4096 px</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-xs">
                  <span className="text-slate-300">Следы / колеи</span>
                  <select
                    value={g.trackMode}
                    onChange={(e) => updateG('trackMode', e.target.value as TrackMode)}
                    className="rounded bg-[#0a101d] px-2 py-1 text-white"
                  >
                    <option value="off">Выкл</option>
                    <option value="decals">Полосы (быстро)</option>
                    <option value="rt512">Деформация 512</option>
                    <option value="rt1024">Деформация 1024</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-xs">
                  <span className="text-slate-300">Материалы</span>
                  <select
                    value={g.materialTier}
                    onChange={(e) =>
                      updateG('materialTier', e.target.value as GraphicsSettings['materialTier'])
                    }
                    className="rounded bg-[#0a101d] px-2 py-1 text-white"
                  >
                    <option value="lambert">Простые (iGPU)</option>
                    <option value="standard">Standard PBR</option>
                    <option value="physical">Physical + лак</option>
                  </select>
                </label>

                <label className="flex items-center justify-between gap-2 rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-xs">
                  <span className="text-slate-300">Текстуры</span>
                  <select
                    value={g.textureSize}
                    onChange={(e) =>
                      updateG('textureSize', Number(e.target.value) as GraphicsSettings['textureSize'])
                    }
                    className="rounded bg-[#0a101d] px-2 py-1 text-white"
                  >
                    <option value={256}>256 px</option>
                    <option value={512}>512 px</option>
                    <option value={1024}>1024 px</option>
                  </select>
                </label>
              </div>

              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={g.bloom}
                    onChange={(e) => updateG('bloom', e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Свечение фар (Bloom)</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={g.vignette}
                    onChange={(e) => updateG('vignette', e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Лёгкое виньетирование</span>
                </label>
              </div>

              {/* Custom FPS cap to reduce GPU load/temperature */}
              <div className="flex flex-col gap-2.5 rounded-xl border border-slate-400/15 bg-[#131d31] p-4 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-semibold text-white">Ограничение FPS</div>
                    <div className="text-[11px] text-slate-400">
                      Снижает нагрузку и нагрев видеокарты (0 = без лимита)
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={0}
                      max={240}
                      value={g.fpsLimit}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (!Number.isFinite(v)) return;
                        updateG(
                          'fpsLimit',
                          v <= 0 ? 0 : Math.max(15, Math.min(240, Math.round(v)))
                        );
                      }}
                      className="w-16 rounded border border-slate-400/25 bg-[#0a101d] px-2 py-1 text-center font-semibold text-amber-300 tabular-nums"
                    />
                    <span className="text-[11px] text-slate-400">FPS</span>
                  </div>
                </div>

                <input
                  type="range"
                  min={0}
                  max={240}
                  step={5}
                  value={g.fpsLimit}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    updateG('fpsLimit', v < 15 ? 0 : v);
                  }}
                  className="taiga-range"
                />

                <div className="flex flex-wrap gap-1.5">
                  {[
                    [0, 'Без лимита'],
                    [30, '30'],
                    [45, '45'],
                    [60, '60'],
                    [75, '75'],
                    [90, '90'],
                    [120, '120'],
                  ].map(([val, label]) => (
                    <button
                      key={String(val)}
                      onClick={() => updateG('fpsLimit', Number(val))}
                      className={`cursor-pointer rounded-md border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                        g.fpsLimit === val
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#0a101d] text-slate-300 hover:border-amber-400/50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {tab === 'physics' && (
            <div className="flex flex-col gap-5">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-400/20 bg-[#131d31] p-4">
                <div>
                  <div className="text-sm font-semibold text-white">Коробка передач</div>
                  <div className="text-xs text-slate-400">
                    Автомат переключает сам, ручная: Q/E передачи, Shift сцепление.
                  </div>
                </div>
                <div className="flex rounded-lg bg-[#0a101d] p-1">
                  {(['manual', 'auto'] as const).map((mode) => (
                    <button
                      key={mode}
                      onClick={() =>
                        onChangePhysics({ ...save.physics, gearbox: mode })
                      }
                      className={`cursor-pointer rounded-md px-3 py-1.5 text-xs font-semibold ${
                        save.physics.gearbox === mode
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-300'
                      }`}
                    >
                      {mode === 'manual' ? 'Ручная' : 'Автомат'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex cursor-pointer items-center justify-between rounded-xl border border-slate-400/20 bg-[#131d31] px-4 py-3 text-xs">
                <span className="text-slate-200">Автоматическое сцепление (помощь при трогании)</span>
                <input
                  type="checkbox"
                  checked={save.physics.autoClutchAssist}
                  onChange={(e) =>
                    onChangePhysics({ ...save.physics, autoClutchAssist: e.target.checked })
                  }
                  className="accent-amber-500"
                />
              </label>

              <label className="flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-slate-300">Чувствительность руля</span>
                  <span className="tabular-nums text-white">
                    {save.physics.steeringSensitivity.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.6}
                  max={1.5}
                  step={0.05}
                  value={save.physics.steeringSensitivity}
                  onChange={(e) =>
                    onChangePhysics({
                      ...save.physics,
                      steeringSensitivity: Number(e.target.value),
                    })
                  }
                  className="taiga-range"
                />
              </label>

              {/* Off-road & cabin toggles moved out of HUD */}
              <div className="flex flex-col gap-2.5 rounded-xl border border-slate-400/15 bg-[#131d31] p-4 text-xs">
                <div className="font-semibold text-white">Внедорожные режимы</div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <button
                    onClick={() => onAction('low')}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 font-bold transition-colors ${
                      hud.lowRange
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    LOW (H)
                  </button>
                  <button
                    onClick={() => onAction('lock')}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 font-bold transition-colors ${
                      hud.diffLock
                        ? 'border-rose-400 bg-rose-600 text-white'
                        : 'border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    LOCK (X)
                  </button>
                  <button
                    onClick={() => onAction('chains')}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 font-bold transition-colors ${
                      hud.chainsEquipped
                        ? 'border-sky-400 bg-sky-500 text-slate-950'
                        : 'border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    Цепи (V)
                  </button>
                  <button
                    onClick={() => onAction('tires')}
                    className={`cursor-pointer rounded-lg border px-2.5 py-2 font-bold tabular-nums transition-colors ${
                      hud.lowTirePressure
                        ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                        : 'border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    Шины {hud.lowTirePressure ? '1.1' : '2.2'} (O)
                  </button>
                </div>

                <div className="mt-1 flex items-center justify-between gap-2">
                  <div className="font-semibold text-white">Иней, печка и дворники</div>
                  {!hud.frostEnabled && (
                    <span className="text-[10px] text-slate-400">с графики «Высокая»</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => onAction('heater')}
                    disabled={!hud.frostEnabled}
                    className={`rounded-lg border px-2.5 py-2 font-bold transition-colors ${
                      !hud.frostEnabled
                        ? 'cursor-not-allowed border-slate-400/10 bg-[#0a101d]/50 text-slate-500'
                        : hud.heaterOn
                        ? 'cursor-pointer border-orange-400 bg-orange-500/25 text-orange-200'
                        : 'cursor-pointer border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    Печка (U): {hud.frostEnabled ? (hud.heaterOn ? 'ВКЛ' : 'ВЫКЛ') : '—'}
                  </button>
                  <button
                    onClick={() => onAction('wipers')}
                    disabled={!hud.frostEnabled}
                    className={`rounded-lg border px-2.5 py-2 font-bold transition-colors ${
                      !hud.frostEnabled
                        ? 'cursor-not-allowed border-slate-400/10 bg-[#0a101d]/50 text-slate-500'
                        : hud.wipersOn
                        ? 'cursor-pointer border-sky-400 bg-sky-500/25 text-sky-200'
                        : 'cursor-pointer border-slate-400/20 bg-[#0a101d] text-slate-300 hover:text-white'
                    }`}
                  >
                    Дворники (J): {hud.frostEnabled ? (hud.wipersOn ? 'ВКЛ' : 'ВЫКЛ') : '—'}
                  </button>
                </div>
              </div>

              <div className="rounded-xl border border-slate-400/15 bg-[#0a101d] p-4 text-xs text-slate-300">
                <div className="mb-2 font-semibold text-white">Управление</div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                  <span>WASD / стрелки — газ, тормоз, руль</span>
                  <span>Space — ручник</span>
                  <span>Q / E или 1–5 — передачи</span>
                  <span>Shift — сцепление</span>
                  <span>I — старт / стоп двигателя</span>
                  <span>F (удерж.) — лебёдка (мышью)</span>
                  <span>L — фары / люстра · T — радио</span>
                  <span>G — большая карта и телепорт</span>
                  <span>B — гараж и тюнинг (везде)</span>
                  <span>C — камера (салон с зеркалом)</span>
                  <span>Y — прицепить / отцепить прицеп</span>
                  <span>Мышь (зажать) — свободный обзор</span>
                  <span>Колёсико / щипок — приблизить камеру</span>
                  <span>Tab — режим HUD · Enter — чат (сеть)</span>
                </div>
              </div>

              <button
                onClick={() => {
                  onTow();
                  onClose();
                }}
                className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/30"
              >
                Эвакуировать машину на лесопилку (бесплатно)
              </button>
            </div>
          )}

          {tab === 'weather' && (
            <div className="flex flex-col gap-5">
              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Время суток и небо</div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                  {(
                    [
                      ['morning', 'Утро'],
                      ['day', 'День'],
                      ['sunset', 'Закат'],
                      ['blue_hour', 'Синий час'],
                      ['aurora', 'Сияние'],
                      ['night', 'Ночь'],
                      ['overcast', 'Пасмурно'],
                    ] as Array<[TimeOfDay, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onChangeTime(id)}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold ${
                        save.timeOfDay === id
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Погода</div>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                  {(
                    [
                      ['clear', 'Ясно'],
                      ['snow', 'Снегопад'],
                      ['blizzard', 'Метель'],
                      ['fog', 'Туман'],
                      ['diamond_dust', 'Алм. пыль'],
                    ] as Array<[WeatherType, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onChangeWeather(id)}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold ${
                        save.weather === id
                          ? 'border-sky-400 bg-sky-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Сезон</div>
                <div className="grid grid-cols-3 gap-2">
                  {(['winter', 'thaw', 'autumn'] as SeasonType[]).map((s) => (
                    <button
                      key={s}
                      onClick={() => onChangeSeason(s)}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold ${
                        save.season === s
                          ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200'
                      }`}
                    >
                      {SEASON_LABELS[s]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-4 rounded-xl border border-slate-400/15 bg-[#131d31] p-3.5 text-xs">
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={save.dynamicTime}
                    onChange={(e) => onChangeDynamicTime(e.target.checked)}
                    className="accent-amber-500"
                  />
                  <span>Авто-смена суток</span>
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={save.dynamicWeather}
                    onChange={(e) => onChangeDynamicWeather(e.target.checked)}
                    className="accent-sky-500"
                  />
                  <span>Динамическая погода</span>
                </label>
              </div>

              <div>
                <div className="mb-2 text-xs font-semibold text-slate-300">Интерфейс управления</div>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      ['auto', 'Авто'],
                      ['on', 'Телефон'],
                      ['off', 'ПК'],
                    ] as Array<[MobileHudMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      onClick={() => onChangeMobileHud(id)}
                      className={`cursor-pointer rounded-lg border py-2 text-xs font-semibold ${
                        save.mobileHud === id
                          ? 'border-amber-400 bg-amber-500 text-slate-950'
                          : 'border-slate-400/20 bg-[#131d31] text-slate-200'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <label className="mt-2.5 flex cursor-pointer items-center justify-between rounded-xl border border-slate-400/20 bg-[#131d31] px-4 py-3 text-xs">
                  <span className="text-slate-200">Показывать ники игроков на верхнем радаре</span>
                  <input
                    type="checkbox"
                    checked={save.mpShowRadarNames}
                    onChange={(e) => onChangeMpShowRadarNames(e.target.checked)}
                    className="accent-amber-500"
                  />
                </label>
              </div>

              <div className="flex flex-col gap-3.5 rounded-xl border border-slate-400/15 bg-[#131d31] p-4">
                <label className="flex cursor-pointer items-center justify-between text-xs">
                  <span>Выключить весь звук</span>
                  <input
                    type="checkbox"
                    checked={save.audio.muted}
                    onChange={(e) =>
                      onChangeAudio({ ...save.audio, muted: e.target.checked })
                    }
                    className="accent-amber-500"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Общая громкость</span>
                    <span className="tabular-nums">{Math.round(save.audio.masterVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={save.audio.masterVolume}
                    onChange={(e) =>
                      onChangeAudio({ ...save.audio, masterVolume: Number(e.target.value) })
                    }
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Двигатель и турбина</span>
                    <span className="tabular-nums">{Math.round(save.audio.engineVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={save.audio.engineVolume}
                    onChange={(e) =>
                      onChangeAudio({ ...save.audio, engineVolume: Number(e.target.value) })
                    }
                    className="taiga-range"
                  />
                </label>

                <label className="flex flex-col gap-1 text-xs">
                  <div className="flex justify-between">
                    <span className="text-slate-300">Снег, ветер и эффекты</span>
                    <span className="tabular-nums">{Math.round(save.audio.sfxVolume * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={save.audio.sfxVolume}
                    onChange={(e) =>
                      onChangeAudio({ ...save.audio, sfxVolume: Number(e.target.value) })
                    }
                    className="taiga-range"
                  />
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-col gap-2 border-t border-slate-400/15 bg-[#0a101d] px-6 py-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleFullscreen}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#131d31] px-3 py-2 text-xs font-semibold text-slate-200 hover:border-amber-400/60 hover:text-white"
            >
              {fsActive ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
              {fsActive ? 'Обычный экран' : 'На весь экран'}
            </button>
            <button
              onClick={onOpenDebug}
              className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#131d31] px-3 py-2 text-xs font-semibold text-amber-300 hover:border-amber-400/60"
            >
              <Bug className="h-3.5 w-3.5" />
              Диагностика (F3)
            </button>
            {fsHint && <span className="text-[11px] text-amber-200">{fsHint}</span>}
          </div>
          <button
            onClick={onClose}
            className="cursor-pointer rounded-lg bg-amber-500 px-5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            Вернуться в игру
          </button>
        </div>
      </div>
    </div>
  );
}
