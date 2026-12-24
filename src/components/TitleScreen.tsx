import { useEffect, useState } from 'react';
import { Car, Maximize2, Minimize2, Play, Settings, Users, Wrench } from 'lucide-react';
import { BETA_ONLY_ZHIGULI, PRESET_LABELS, VEHICLE_SPECS } from '../game/constants';
import {
  isFullscreenActive,
  isIosSafariLike,
  toggleFullscreen,
} from '../game/fullscreen';
import type { GraphicsPresetId, VehicleId } from '../game/types';
import type { WorldModeId } from '../game/worldSchema';

interface TitleScreenProps {
  activeVehicle: VehicleId;
  worldMode: WorldModeId;
  currentPreset: GraphicsPresetId;
  isSoftwareGl: boolean;
  mpPlayerCount: number;
  mpConnected: boolean;
  onSelectWorldMode: (mode: WorldModeId) => void;
  onSelectPreset: (preset: Exclude<GraphicsPresetId, 'custom'>) => void;
  onStart: () => void;
  onOpenBase: () => void;
  onOpenSettings: () => void;
  onOpenMultiplayer: () => void;
}

const PRESET_LIST: Array<Exclude<GraphicsPresetId, 'custom'>> = [
  'ultra-low',
  'low',
  'medium',
  'high',
  'ultra',
];

export function TitleScreen({
  activeVehicle,
  worldMode,
  currentPreset,
  isSoftwareGl,
  mpPlayerCount,
  mpConnected,
  onSelectWorldMode,
  onSelectPreset,
  onStart,
  onOpenBase,
  onOpenSettings,
  onOpenMultiplayer,
}: TitleScreenProps) {
  const spec = VEHICLE_SPECS[activeVehicle];
  const [fsActive, setFsActive] = useState(false);
  const [fsHint, setFsHint] = useState<string | null>(null);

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
          ? 'В iOS Safari используйте «Поделиться → На экран Домой».'
          : 'Браузер не поддерживает полноэкранный режим.'
      );
    } else if (result === 'failed') {
      setFsHint('Не удалось переключить полный экран.');
    }
  };

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-6 md:p-10">
      {/* Subtle dark corner vignette scrim for legibility without blurring 3D scene */}
      <div
        className="pointer-events-none fixed inset-0"
        style={{
          background:
            'linear-gradient(100deg, rgba(7,12,22,0.82) 0%, rgba(7,12,22,0.34) 46%, rgba(7,12,22,0.08) 100%)',
        }}
      />

      {/* Top row */}
      <div className="relative z-10 flex items-start justify-between gap-3">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs tracking-wide text-slate-300">
          <span>Свободные покатушки без поломок</span>
          <span aria-hidden="true">·</span>
          <span>
            {BETA_ONLY_ZHIGULI
              ? 'Бета · Жигули 2105 + прицеп'
              : '6 советских машин + прицеп'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-emerald-400">Всё бесплатно</span>
        </div>

        <div className="pointer-events-auto flex flex-col items-end gap-1.5">
          <div className="flex items-center gap-2">
            <button
              onClick={handleFullscreen}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/85 px-2.5 text-xs font-semibold text-slate-200 transition-colors hover:border-amber-400/60 hover:text-white"
              title={fsActive ? 'Выйти из полного экрана' : 'На весь экран'}
            >
              {fsActive ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
              <span className="hidden sm:inline">
                {fsActive ? 'Обычный' : 'На весь экран'}
              </span>
            </button>
            <button
              onClick={onOpenSettings}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 bg-[#0b1220]/85 text-slate-200 transition-colors hover:border-amber-400/60 hover:text-white"
              title="Настройки графики и физики"
            >
              <Settings className="h-4 w-4" />
            </button>
          </div>
          {fsHint && (
            <div className="max-w-xs rounded-md border border-amber-400/35 bg-[#0b1220]/95 px-2.5 py-1 text-right text-[11px] text-amber-200">
              {fsHint}
            </div>
          )}
        </div>
      </div>

      {/* Left-aligned clean Title lockup & actions leaving right/center 3D world open */}
      <div className="relative z-10 flex max-w-lg flex-col gap-6">
        <div>
          <svg
            viewBox="0 0 380 86"
            className="mb-2 h-auto w-72 sm:w-88"
            aria-label="Тайга Драйв"
          >
            <g fill="none" stroke="#f59e0b" strokeWidth="2.5" strokeLinejoin="round">
              <path d="M12 62 L28 24 L44 62 Z" />
              <path d="M28 24 L28 62" strokeWidth="1.8" />
              <path d="M36 62 L54 32 L72 62 Z" stroke="#38bdf8" />
              <line x1="6" y1="62" x2="78" y2="62" stroke="#f1f5f9" strokeWidth="2" />
            </g>
            <text
              x="92"
              y="43"
              fill="#f8fafc"
              fontFamily="Oxanium, sans-serif"
              fontSize="36"
              fontWeight="700"
              letterSpacing="1.5"
            >
              ТАЙГА
            </text>
            <text
              x="92"
              y="72"
              fill="#f59e0b"
              fontFamily="Oxanium, sans-serif"
              fontSize="26"
              fontWeight="600"
              letterSpacing="6"
            >
              ДРАЙВ
            </text>
          </svg>

          <p className="mt-1 max-w-md text-sm leading-relaxed text-slate-300">
            Большой живой мир тайги для чилловых покатушек:{' '}
            {BETA_ONLY_ZHIGULI ? 'Жигули 2105 и прицеп' : '6 советских машин и прицеп'}, дрифт по льду и снегу, смена сезонов и погоды, северное сияние, ретро-магнитола и живое зеркало в салоне.
          </p>
        </div>

        <div className="pointer-events-auto flex flex-wrap items-center gap-3">
          <button
            onClick={onStart}
            className="flex cursor-pointer items-center gap-2.5 rounded-lg bg-amber-500 px-6 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-400"
          >
            <Play className="h-4 w-4 fill-current" />
            Выехать в лес
          </button>

          <button
            onClick={onOpenBase}
            className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-400/30 bg-[#0b1220]/85 px-4 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-amber-400/60"
          >
            <Wrench className="h-4 w-4 text-amber-400" />
            Гараж и тюнинг
          </button>

          <button
            onClick={onOpenMultiplayer}
            className={`flex cursor-pointer items-center gap-2 rounded-lg border px-4 py-3 text-sm font-semibold transition-colors ${
              mpConnected
                ? 'border-emerald-400/55 bg-emerald-950/75 text-emerald-200 hover:bg-emerald-900/75'
                : 'border-slate-400/30 bg-[#0b1220]/85 text-slate-100 hover:border-sky-400/60'
            }`}
          >
            <Users className="h-4 w-4 text-sky-400" />
            {mpConnected ? `Сеть (${mpPlayerCount}/10)` : 'Мультиплеер'}
          </button>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-300">
          <Car className="h-3.5 w-3.5 text-sky-400" />
          <span className="font-semibold text-white">{spec.name}</span>
          <span aria-hidden="true">·</span>
          <span>{spec.subtitle}</span>
        </div>

        {/* World mode selector */}
        <div className="pointer-events-auto flex flex-col gap-1.5">
          <div className="text-[11px] font-medium text-slate-400">Карта</div>
          <div className="inline-flex w-fit flex-wrap gap-1 rounded-lg border border-slate-400/20 bg-[#0b1220]/82 p-1">
            <button
              onClick={() => onSelectWorldMode('polygon_taiga')}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                worldMode === 'polygon_taiga'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              Полигон (Тайга)
            </button>
            <button
              onClick={() => onSelectWorldMode('russia_corridor')}
              className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                worldMode === 'russia_corridor'
                  ? 'bg-amber-500 text-slate-950'
                  : 'text-slate-300 hover:bg-white/10 hover:text-white'
              }`}
            >
              Россия · Москва — Владивосток (бета)
            </button>
          </div>
        </div>

        {/* Quick Graphics Preset selector */}
        <div className="pointer-events-auto flex flex-col gap-2">
          <div className="flex items-center gap-2 text-[11px] font-medium text-slate-400">
            <span>Качество графики</span>
            {isSoftwareGl && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-sky-400">Встроенный / программный WebGL</span>
              </>
            )}
          </div>
          <div className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-400/20 bg-[#0b1220]/82 p-1">
            {PRESET_LIST.map((p) => {
              const active = currentPreset === p;
              return (
                <button
                  key={p}
                  onClick={() => onSelectPreset(p)}
                  className={`cursor-pointer rounded-md px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {PRESET_LABELS[p]}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom flat control hint line */}
      <div className="relative z-10 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
        <span>WASD — руль и газ</span>
        <span aria-hidden="true">·</span>
        <span>Space — ручник</span>
        <span aria-hidden="true">·</span>
        <span>G — карта</span>
        <span aria-hidden="true">·</span>
        <span>T — радио</span>
        <span aria-hidden="true">·</span>
        <span>Y — прицеп</span>
        <span aria-hidden="true">·</span>
        <span>C — салон</span>
        <span aria-hidden="true">·</span>
        <span>B — гараж</span>
      </div>
    </div>
  );
}
