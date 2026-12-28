import { type PointerEvent as ReactPointerEvent, useEffect, useRef, useState } from 'react';
import {
  BookOpenCheck,
  Camera,
  CloudSnow,
  Compass,
  Eye,
  HelpCircle,
  Leaf,
  Lightbulb,
  Link2,
  Map as MapIcon,
  Menu,
  MessageSquare,
  Package,
  Radio,
  Send,
  Sun,
  Users,
  Volume2,
  VolumeX,
  Wrench,
  X,
} from 'lucide-react';
import {
  RADIO_LABELS,
  SEASON_LABELS,
  SURFACE_PHYSICS,
  WORLD_LOCATIONS,
} from '../game/constants';
import { CorridorMapView } from './CorridorMapView';
import { STORY_NPCS, type StoryNpcId } from '../game/story';
import type {
  CorridorMapRoad,
  HudSnapshot,
  LocationId,
  RoadEventData,
  TouchInputState,
} from '../game/types';
import {
  BRIDGE_INFO,
  LAKE_CENTER_X,
  LAKE_CENTER_Z,
  LAKE_RX,
  LAKE_RZ,
  POND_CENTER_X,
  POND_CENTER_Z,
  POND_RX,
  POND_RZ,
  WORLD_HALF,
} from '../game/worldData';
import { RUSSIA_CORRIDOR_MANIFEST } from '../game/worldSchema';

import type { MpChatMessage } from '../shared/multiplayerProtocol';

interface HudOverlayProps {
  hud: HudSnapshot;
  roads: Array<Array<{ x: number; z: number }>>;
  corridorRoads?: CorridorMapRoad[];
  storyActiveNpcId?: StoryNpcId | null;
  storyReadyNpcIds?: ReadonlySet<StoryNpcId>;
  roadEvents: RoadEventData[];
  muted: boolean;
  mpConnected: boolean;
  mpPlayerCount: number;
  mpShowRadarNames: boolean;
  mpChatMessages: MpChatMessage[];
  onSendChat: (text: string) => boolean;
  onTypingChat: (typing: boolean) => void;
  onOpenPause: () => void;
  onOpenBase: () => void;
  onOpenJobs: () => void;
  onOpenStory?: (npcId?: string) => void;
  onOpenHelp?: () => void;
  onInteractJob: () => void;
  onOpenMultiplayer: () => void;
  onCycleCamera: () => void;
  onCycleTime: () => void;
  onCycleWeather: () => void;
  onCycleSeason: () => void;
  onToggleTrailer: () => void;
  onRefuel: () => void;
  onCycleHud: () => void;
  onToggleMute: () => void;
  onTeleport: (locId: LocationId) => void;
  onTeleportCoords: (x: number, z: number) => void;
  onAction: (
    action:
      | 'engine'
      | 'low'
      | 'lock'
      | 'chains'
      | 'lights'
      | 'wipers'
      | 'can'
      | 'pickup'
      | 'tow'
      | 'heater'
      | 'tires'
      | 'radio'
  ) => void;
  onSelectLowPreset: () => void;
  onTouchChange: (partial: Partial<TouchInputState>) => void;
}

const CAMERA_LABEL: Record<HudSnapshot['cameraMode'], string> = {
  chase_far: 'Сзади',
  chase_near: 'Близко',
  hood: 'Капот',
  cockpit: 'Салон',
  orbit: 'Обзор',
};

const TIME_LABEL: Record<HudSnapshot['timeOfDay'], string> = {
  morning: 'Утро',
  day: 'День',
  sunset: 'Закат',
  blue_hour: 'Синий час',
  aurora: 'Сияние',
  night: 'Ночь',
  overcast: 'Пасмурно',
};

const WEATHER_LABEL: Record<HudSnapshot['weather'], string> = {
  clear: 'Ясно',
  snow: 'Снег',
  blizzard: 'Метель',
  fog: 'Туман',
  diamond_dust: 'Алм. пыль',
};

const SHORT_MAP_LABELS: Record<string, string> = {
  sawmill: 'База',
  cordon: 'Кордон',
  fisherman: 'Озеро',
  logging_camp: 'Лесоп.',
  weather_station: 'Метео',
  buran_pass: 'Буран',
  outpost: 'Застава',
  river_ford: 'Брод',
  quarry: 'Карьер',
  radio_hub: 'Узел',
};

function TaigaMapSvg({
  hud,
  roads,
  roadEvents,
  size,
  large = false,
  onSelectLocation,
}: {
  hud: HudSnapshot;
  roads: Array<Array<{ x: number; z: number }>>;
  roadEvents: RoadEventData[];
  size: number;
  large?: boolean;
  onSelectLocation?: (id: LocationId) => void;
}) {
  const mapCoord = (v: number) => ((v + WORLD_HALF) / (WORLD_HALF * 2)) * size;
  const cx = mapCoord(hud.x);
  const cz = mapCoord(hud.z);
  const lakeX = mapCoord(LAKE_CENTER_X);
  const lakeZ = mapCoord(LAKE_CENTER_Z);
  const lakeRx = (LAKE_RX / (WORLD_HALF * 2)) * size;
  const lakeRz = (LAKE_RZ / (WORLD_HALF * 2)) * size;
  const pondX = mapCoord(POND_CENTER_X);
  const pondZ = mapCoord(POND_CENTER_Z);
  const pondRx = (POND_RX / (WORLD_HALF * 2)) * size;
  const pondRz = (POND_RZ / (WORLD_HALF * 2)) * size;
  const bx = mapCoord(BRIDGE_INFO.x);
  const bz = mapCoord(BRIDGE_INFO.z);

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="block max-w-full">
      <rect width={size} height={size} rx={large ? 10 : 6} fill="#0e172a" />

      {/* Subtle grid */}
      {large &&
        [0.25, 0.5, 0.75].map((f) => (
          <g key={f} opacity="0.12">
            <line x1={size * f} y1={0} x2={size * f} y2={size} stroke="#94a3b8" strokeWidth="1" />
            <line x1={0} y1={size * f} x2={size} y2={size * f} stroke="#94a3b8" strokeWidth="1" />
          </g>
        ))}

      {/* Frozen lake & secondary river ford */}
      <ellipse cx={lakeX} cy={lakeZ} rx={lakeRx} ry={lakeRz} fill="#264d6b" opacity="0.92" />
      <ellipse cx={pondX} cy={pondZ} rx={pondRx} ry={pondRz} fill="#264d6b" opacity="0.88" />

      {/* Connecting forest roads */}
      {roads.map((poly, idx) => (
        <polyline
          key={idx}
          points={poly.map((p) => `${mapCoord(p.x).toFixed(1)},${mapCoord(p.z).toFixed(1)}`).join(' ')}
          fill="none"
          stroke={idx < 4 ? '#cbd5e1' : idx < 9 ? '#94a3b8' : '#64748b'}
          strokeWidth={large ? (idx < 4 ? 3.0 : idx < 9 ? 2.2 : 1.7) : idx < 4 ? 1.8 : 1.1}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={idx >= 9 ? (large ? '6 4' : '3 2') : undefined}
          opacity="0.86"
        />
      ))}

      {/* Wooden bridge marker */}
      <rect
        x={bx - (large ? 5 : 2.5)}
        y={bz - (large ? 3 : 1.5)}
        width={large ? 10 : 5}
        height={large ? 6 : 3}
        fill="#d97706"
        rx="1"
      />

      {/* Road events on full map */}
      {large &&
        roadEvents.map((ev) => {
          const ex = mapCoord(ev.x);
          const ey = mapCoord(ev.z);
          const color =
            ev.kind === 'ice_patch' || ev.kind === 'frozen_puddle'
              ? '#38bdf8'
              : ev.kind === 'wreck'
              ? '#f97316'
              : ev.kind === 'campfire'
              ? '#ef4444'
              : ev.kind === 'moose_crossing'
              ? '#facc15'
              : ev.kind === 'snowdrift'
              ? '#e2e8f0'
              : '#a16207';
          return (
            <circle
              key={ev.id}
              cx={ex}
              cy={ey}
              r={ev.kind === 'wreck' || ev.kind === 'campfire' ? 3.8 : 2.7}
              fill={color}
              opacity="0.92"
            />
          );
        })}

      {/* 10 Landmarks */}
      {WORLD_LOCATIONS.map((loc) => {
        const lx = mapCoord(loc.x);
        const lz = mapCoord(loc.z);
        const isBase = loc.id === 'sawmill';
        const labelOffset = loc.id === 'weather_station' || loc.id === 'buran_pass' ? -9 : 13;
        return (
          <g
            key={loc.id}
            onClick={large && onSelectLocation ? () => onSelectLocation(loc.id) : undefined}
            className={large ? 'cursor-pointer' : undefined}
          >
            {large && (
              <circle cx={lx} cy={lz} r={14} fill="transparent" />
            )}
            <circle
              cx={lx}
              cy={lz}
              r={large ? (isBase ? 7 : 5.6) : isBase ? 3.5 : 2.6}
              fill={isBase ? '#f59e0b' : '#38bdf8'}
              stroke="#0f172a"
              strokeWidth={large ? 2 : 1}
            />
            <text
              x={lx}
              y={lz + (large ? labelOffset * 1.15 : labelOffset * 0.72)}
              textAnchor="middle"
              fontSize={large ? 11.5 : 7}
              fontWeight="600"
              fill={isBase ? '#fbbf24' : '#e2e8f0'}
            >
              {large ? loc.shortName : SHORT_MAP_LABELS[loc.id] ?? loc.shortName}
            </text>
          </g>
        );
      })}

      {/* Player car directional arrow */}
      <g
        transform={`translate(${cx} ${cz}) rotate(${(-hud.headingRad * 180) / Math.PI + 180})`}
      >
        <polygon
          points={large ? '0,-10 7,8 0,4 -7,8' : '0,-5.5 4,4.5 0,2 -4,4.5'}
          fill="#f8fafc"
          stroke="#0b1220"
          strokeWidth="1.2"
        />
      </g>
    </svg>
  );
}

/**
 * Procedural radial crystalline windshield frost overlay (NO backdrop-blur!).
 * Intensifies around edges in blizzard/cold when heater is off; clears cleanly when heater is on.
 */
function FrostOverlay({ level, inCabin }: { level: number; inCabin: boolean }) {
  if (level <= 0.03) return null;
  const effective = Math.min(1, level * (inCabin ? 1.0 : 0.62));
  return (
    <div
      className="pointer-events-none fixed inset-0 z-[5]"
      style={{
        opacity: effective,
        background: `radial-gradient(ellipse at 50% 48%, rgba(205,230,250,0) ${Math.max(12, 58 - effective * 36)}%, rgba(196,224,248,${0.48 * effective}) ${Math.max(46, 86 - effective * 22)}%, rgba(226,242,255,${0.86 * effective}) 100%)`,
      }}
    >
      <svg className="h-full w-full opacity-55" viewBox="0 0 100 100" preserveAspectRatio="none">
        <defs>
          <radialGradient id="frostRing" cx="50%" cy="50%" r="58%">
            <stop offset="45%" stopColor="#dbeeff" stopOpacity="0" />
            <stop offset="100%" stopColor="#e8f4ff" stopOpacity="0.85" />
          </radialGradient>
        </defs>
        <rect width="100" height="100" fill="url(#frostRing)" />
        {/* Delicate ice crystals framing corners */}
        <g stroke="#f0f9ff" strokeWidth="0.18" opacity={Math.min(0.9, effective * 1.1)}>
          <path d="M0,0 L12,9 M4,0 L8,14 M0,6 L15,11" />
          <path d="M100,0 L88,9 M96,0 L92,14 M100,6 L85,11" />
          <path d="M0,100 L14,88 M6,100 L10,83 M0,92 L16,86" />
          <path d="M100,100 L86,88 M94,100 L90,83 M100,92 L84,86" />
        </g>
      </svg>
    </div>
  );
}

/**
 * Верхний радар-компас: показывает точку активного заказа (в одиночке и сети) и других игроков в мультиплеере.
 * Без backdrop-blur для стабильного FPS поверх WebGL.
 */
function MpPlayerRadar({
  peers,
  activeJob,
  showNames,
  compact = false,
}: {
  peers: NonNullable<HudSnapshot['mpRadarPeers']>;
  activeJob?: HudSnapshot['activeJob'];
  showNames: boolean;
  compact?: boolean;
}) {
  if (peers.length === 0 && !activeJob) return null;
  const maxHalfRad = (105 * Math.PI) / 180;

  return (
    <div
      className={`pointer-events-none fixed left-1/2 z-10 flex -translate-x-1/2 flex-col items-center select-none ${
        compact
          ? 'top-13 w-[min(290px,calc(100vw-20px))]'
          : 'top-14 w-[min(390px,calc(100vw-24px))] xl:top-3 xl:w-[440px] 2xl:w-[500px]'
      }`}
    >
      <div
        className={`relative w-full overflow-visible rounded-lg border border-slate-300/30 bg-[#0b1220]/86 ${
          compact ? 'h-7' : 'h-8 xl:h-9'
        }`}
      >
        {/* Центральная риска направления камеры и боковые деления */}
        <div className="absolute top-0 bottom-0 left-1/2 w-0.5 -translate-x-1/2 bg-amber-400/80" />
        <div className="absolute top-1.5 bottom-1.5 left-[28%] w-px bg-slate-400/40" />
        <div className="absolute top-1.5 bottom-1.5 left-[72%] w-px bg-slate-400/40" />

        {activeJob && (() => {
          const clamped = Math.max(-maxHalfRad, Math.min(maxHalfRad, activeJob.targetScreenAngleRad));
          const isBehind = Math.abs(activeJob.targetScreenAngleRad) > maxHalfRad;
          const pct = 50 + (clamped / maxHalfRad) * 45;
          const distLabel =
            activeJob.targetDistM >= 1000
              ? `${(activeJob.targetDistM / 1000).toFixed(1)} км`
              : `${activeJob.targetDistM} м`;
          const isDeliver = activeJob.stage === 'deliver';

          return (
            <div
              className="absolute top-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pct.toFixed(1)}%` }}
            >
              <div
                className={`rotate-45 border border-white shadow ${
                  isDeliver ? 'bg-emerald-400' : 'bg-amber-400'
                }`}
                style={{
                  width: isBehind ? 10 : 12,
                  height: isBehind ? 10 : 12,
                  opacity: isBehind ? 0.8 : 1,
                }}
              />
              <div
                className={`absolute top-full left-1/2 mt-1.5 -translate-x-1/2 whitespace-nowrap rounded border bg-[#0b1220]/94 px-1.5 py-0.5 leading-none font-semibold tabular-nums ${
                  isDeliver
                    ? 'border-emerald-400/45 text-emerald-200'
                    : 'border-amber-400/45 text-amber-200'
                } ${compact ? 'text-[10px]' : 'text-[11px] xl:text-xs'}`}
              >
                <span>{isDeliver ? 'Сдача' : 'Погрузка'}: {activeJob.targetName}</span>
                <span className="ml-1 text-white">{distLabel}</span>
              </div>
            </div>
          );
        })()}

        {peers.map((peer, idx) => {
          const clamped = Math.max(-maxHalfRad, Math.min(maxHalfRad, peer.screenAngleRad));
          const isBehind = Math.abs(peer.screenAngleRad) > maxHalfRad;
          const pct = 50 + (clamped / maxHalfRad) * 45;
          const distLabel = peer.distM >= 1000 ? `${(peer.distM / 1000).toFixed(1)} км` : `${peer.distM} м`;
          const staggerDown = activeJob ? true : idx % 2 === 1;

          return (
            <div
              key={peer.id}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
              style={{ left: `${pct.toFixed(1)}%` }}
            >
              <div
                className="flex items-center justify-center rounded-full border border-white/90 shadow"
                style={{
                  width: isBehind ? 10 : 12,
                  height: isBehind ? 10 : 12,
                  backgroundColor: peer.color,
                  opacity: isBehind ? 0.78 : 1,
                }}
              />
              <div
                className={`absolute top-full left-1/2 -translate-x-1/2 whitespace-nowrap rounded bg-[#0b1220]/92 px-1.5 py-0.5 leading-none font-semibold text-slate-100 tabular-nums ${
                  compact ? 'text-[10px]' : 'text-[11px] xl:text-xs'
                } ${staggerDown ? 'mt-5.5 xl:mt-6' : 'mt-1.5'}`}
              >
                {showNames ? (
                  <>
                    <span>{peer.name}</span>
                    <span className="ml-1 font-medium text-amber-300">{distLabel}</span>
                  </>
                ) : (
                  <span className="font-medium text-amber-300">{distLabel}</span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Компактный чат комнаты мультиплеера. Открывается по Enter или кнопке; Esc закрывает и возвращает управление машине.
 */
function MpChatWidget({
  messages,
  open,
  unread,
  mobile = false,
  onToggleOpen,
  onSend,
}: {
  messages: MpChatMessage[];
  open: boolean;
  unread: number;
  mobile?: boolean;
  onToggleOpen: (next: boolean) => void;
  onSend: (text: string) => boolean;
}) {
  const [draft, setDraft] = useState('');
  const [previewVisible, setPreviewVisible] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);
  const lastMsgId = messages.length > 0 ? messages[messages.length - 1].id : null;

  useEffect(() => {
    if (open) {
      window.setTimeout(() => inputRef.current?.focus(), 0);
    } else {
      inputRef.current?.blur();
    }
  }, [open]);

  useEffect(() => {
    if (open && listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [open, messages.length]);

  useEffect(() => {
    if (!lastMsgId || open) {
      setPreviewVisible(false);
      return;
    }
    setPreviewVisible(true);
    const t = window.setTimeout(() => setPreviewVisible(false), 8500);
    return () => window.clearTimeout(t);
  }, [lastMsgId, open]);

  const submit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      onToggleOpen(false);
      return;
    }
    if (onSend(trimmed)) {
      setDraft('');
    }
    onToggleOpen(false);
  };

  const formatTime = (ts: number) => {
    const d = new Date(ts);
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  };

  const latest = messages.length > 0 ? messages[messages.length - 1] : null;

  return (
    <div
      className={`pointer-events-auto fixed z-20 flex flex-col items-start gap-1.5 ${
        mobile ? 'top-23 left-2.5' : 'bottom-14 left-3 sm:bottom-15 sm:left-4'
      }`}
    >
      {open ? (
        <div className="flex w-[min(420px,calc(100vw-24px))] flex-col overflow-hidden rounded-xl border border-slate-300/35 bg-[#0b1220]/96 text-slate-100 shadow-2xl xl:w-[460px] 2xl:w-[520px]">
          <div className="flex items-center justify-between border-b border-slate-400/20 px-3.5 py-2 text-xs font-semibold text-slate-200 sm:text-[13px] 2xl:text-sm">
            <span className="flex items-center gap-2">
              <MessageSquare className="h-4 w-4 text-sky-400" />
              Чат комнаты
            </span>
            <button
              type="button"
              onClick={() => onToggleOpen(false)}
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded text-slate-300 hover:bg-slate-800 hover:text-white"
              title="Закрыть (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div
            ref={listRef}
            className="flex max-h-56 min-h-[84px] flex-col gap-1.5 overflow-y-auto px-3.5 py-2.5 text-[13px] sm:max-h-64 sm:text-sm 2xl:max-h-76 2xl:text-[15px]"
          >
            {messages.length === 0 ? (
              <div className="text-xs text-slate-400 sm:text-[13px]">Сообщений пока нет</div>
            ) : (
              messages.map((m) => (
                <div key={m.id} className="leading-snug break-words">
                  <span className="mr-1.5 text-[11px] text-slate-400 tabular-nums sm:text-xs">
                    {formatTime(m.ts)}
                  </span>
                  <span
                    className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                    style={{ backgroundColor: m.color }}
                  />
                  <span className="mr-1.5 font-semibold text-white">{m.name}:</span>
                  <span className="text-slate-100">{m.text}</span>
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
            className="flex items-center gap-2 border-t border-slate-400/20 p-2.5"
          >
            <input
              ref={inputRef}
              type="text"
              maxLength={160}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === 'Escape') {
                  e.preventDefault();
                  onToggleOpen(false);
                }
              }}
              placeholder="Сообщение... (Enter)"
              className="h-9 min-w-0 flex-1 rounded-lg border border-slate-400/30 bg-[#131d31] px-3 text-sm text-white outline-none focus:border-amber-400/80 sm:h-10 2xl:text-[15px]"
            />
            <button
              type="submit"
              className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 sm:h-10 sm:w-10"
              title="Отправить"
            >
              <Send className="h-4 w-4" />
            </button>
          </form>
        </div>
      ) : (
        <div className="flex max-w-[min(420px,calc(100vw-24px))] flex-col items-start gap-1.5 xl:max-w-[500px]">
          {previewVisible && latest && (
            <div className="pointer-events-none rounded-lg border border-slate-300/30 bg-[#0b1220]/92 px-3 py-1.5 text-xs leading-snug text-slate-100 shadow-lg break-words sm:text-sm 2xl:text-[15px]">
              <span
                className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle"
                style={{ backgroundColor: latest.color }}
              />
              <span className="mr-1.5 font-semibold text-white">{latest.name}:</span>
              <span>{latest.text}</span>
            </div>
          )}
          <button
            type="button"
            onClick={() => onToggleOpen(true)}
            className="flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-slate-300/30 bg-[#0b1220]/88 px-3.5 text-xs font-semibold text-slate-100 shadow hover:border-sky-400/70 sm:h-10 sm:text-sm"
            title="Открыть чат (Enter)"
          >
            <MessageSquare className="h-4 w-4 text-sky-400" />
            <span>Чат (Enter)</span>
            {unread > 0 && (
              <span className="rounded bg-amber-500 px-1.5 py-0.5 text-[11px] leading-none font-bold text-slate-950 tabular-nums">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * Need for Speed-style peripheral radial speed streaks & subtle edge tunnel darkening (zero backdrop-blur!).
 */
const SPEED_LINE_ANGLES = Array.from({ length: 28 }, (_, i) => (i / 28) * Math.PI * 2 + (i % 3) * 0.04);

function SpeedLinesOverlay({ intensity }: { intensity: number }) {
  if (intensity <= 0.02) return null;
  const alpha = Math.min(0.85, intensity * 0.9);
  return (
    <div
      className="pointer-events-none fixed inset-0 z-[4]"
      style={{
        opacity: alpha,
        background: `radial-gradient(ellipse at 50% 50%, rgba(10,16,28,0) ${Math.max(42, 68 - intensity * 20)}%, rgba(6,12,22,${0.46 * intensity}) 100%)`,
      }}
    >
      <svg className="h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
        {SPEED_LINE_ANGLES.map((ang, idx) => {
          const rInner = 34 + (idx % 4) * 5 - intensity * 6;
          const rOuter = 74;
          const x1 = 50 + Math.cos(ang) * rInner;
          const y1 = 50 + Math.sin(ang) * rInner;
          const x2 = 50 + Math.cos(ang) * rOuter;
          const y2 = 50 + Math.sin(ang) * rOuter;
          return (
            <line
              key={idx}
              x1={x1.toFixed(1)}
              y1={y1.toFixed(1)}
              x2={x2.toFixed(1)}
              y2={y2.toFixed(1)}
              stroke={idx % 5 === 0 ? '#bae6fd' : '#e2e8f0'}
              strokeWidth={0.14 + (idx % 3) * 0.06}
              strokeOpacity={0.22 + (idx % 4) * 0.08}
            />
          );
        })}
      </svg>
    </div>
  );
}

export function HudOverlay({
  hud,
  roads,
  corridorRoads = [],
  storyActiveNpcId = null,
  storyReadyNpcIds,
  roadEvents,
  muted,
  mpConnected,
  mpPlayerCount,
  mpShowRadarNames,
  mpChatMessages,
  onSendChat,
  onTypingChat,
  onOpenPause,
  onOpenBase,
  onOpenJobs,
  onOpenStory,
  onOpenHelp,
  onInteractJob,
  onOpenMultiplayer,
  onCycleCamera,
  onCycleTime,
  onCycleWeather,
  onCycleSeason,
  onToggleTrailer,
  onRefuel,
  onCycleHud,
  onToggleMute,
  onTeleport,
  onTeleportCoords,
  onAction,
  onSelectLowPreset,
  onTouchChange,
}: HudOverlayProps) {
  const [mapOpen, setMapOpen] = useState(false);
  const [mapFocus, setMapFocus] = useState<{ x: number; z: number; pxPerM: number; nonce: number } | null>(null);
  const [autoIsMobile, setAutoIsMobile] = useState(false);

  // Наборы активных pointerId для каждой сенсорной кнопки (решает залипания и конфликты мультитача)
  const holdPointersRef = useRef({
    left: new Set<number>(),
    right: new Set<number>(),
    throttle: new Set<number>(),
    brake: new Set<number>(),
    handbrake: new Set<number>(),
    winch: new Set<number>(),
  });
  const onTouchChangeRef = useRef(onTouchChange);
  onTouchChangeRef.current = onTouchChange;

  const syncTouchControl = (key: keyof typeof holdPointersRef.current) => {
    const sets = holdPointersRef.current;
    if (key === 'left' || key === 'right') {
      const steer = (sets.right.size > 0 ? 1 : 0) - (sets.left.size > 0 ? 1 : 0);
      onTouchChangeRef.current({ steer });
    } else if (key === 'throttle') {
      onTouchChangeRef.current({ throttle: sets.throttle.size > 0 ? 1 : 0 });
    } else if (key === 'brake') {
      onTouchChangeRef.current({ brake: sets.brake.size > 0 ? 1 : 0 });
    } else if (key === 'handbrake') {
      onTouchChangeRef.current({ handbrake: sets.handbrake.size > 0 });
    } else if (key === 'winch') {
      onTouchChangeRef.current({ winch: sets.winch.size > 0 });
    }
  };

  const resetAllTouchControls = () => {
    const sets = holdPointersRef.current;
    sets.left.clear();
    sets.right.clear();
    sets.throttle.clear();
    sets.brake.clear();
    sets.handbrake.clear();
    sets.winch.clear();
    onTouchChangeRef.current({
      steer: 0,
      throttle: 0,
      brake: 0,
      handbrake: false,
      winch: false,
    });
  };

  const bindHold = (key: keyof typeof holdPointersRef.current) => ({
    onPointerDown: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Некоторые старые WebView не поддерживают capture
      }
      holdPointersRef.current[key].add(e.pointerId);
      syncTouchControl(key);
    },
    onPointerUp: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      holdPointersRef.current[key].delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // ignore
      }
      syncTouchControl(key);
    },
    onPointerCancel: (e: ReactPointerEvent<HTMLButtonElement>) => {
      e.stopPropagation();
      holdPointersRef.current[key].delete(e.pointerId);
      syncTouchControl(key);
    },
    onLostPointerCapture: (e: ReactPointerEvent<HTMLButtonElement>) => {
      holdPointersRef.current[key].delete(e.pointerId);
      syncTouchControl(key);
    },
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
    },
  });

  useEffect(() => {
    const onBlur = () => resetAllTouchControls();
    window.addEventListener('blur', onBlur);
    return () => {
      window.removeEventListener('blur', onBlur);
      resetAllTouchControls();
    };
  }, []);

  useEffect(() => {
    const check = () => {
      const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
      setAutoIsMobile(coarse || window.innerWidth < 820);
    };
    check();
    window.addEventListener('resize', check);
    return () => window.removeEventListener('resize', check);
  }, []);

  // Toggle full-screen Taiga Map with hotkey G & open chat with Enter!
  const [chatOpen, setChatOpen] = useState(false);
  const [seenChatCount, setSeenChatCount] = useState(0);
  const onTypingChatRef = useRef(onTypingChat);
  onTypingChatRef.current = onTypingChat;

  useEffect(() => {
    onTypingChatRef.current(chatOpen);
    if (chatOpen) {
      setSeenChatCount(mpChatMessages.length);
    }
  }, [chatOpen, mpChatMessages.length]);

  useEffect(() => {
    return () => {
      onTypingChatRef.current(false);
    };
  }, []);

  useEffect(() => {
    if (!mpConnected && chatOpen) {
      setChatOpen(false);
    }
  }, [mpConnected, chatOpen]);

  const unreadChat = chatOpen ? 0 : Math.max(0, mpChatMessages.length - seenChatCount);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable === true;
      if (e.repeat || inInput) return;
      if (e.code === 'Enter' && mpConnected && !mapOpen && !chatOpen) {
        e.preventDefault();
        setChatOpen(true);
        return;
      }
      if (e.code === 'KeyG' && !chatOpen) {
        setMapFocus(null);
        setMapOpen((prev) => !prev);
      } else if (e.code === 'Escape' && mapOpen) {
        setMapFocus(null);
        setMapOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mapOpen, chatOpen, mpConnected]);

  const useMobileHud = hud.mobileHud === 'on' || (hud.mobileHud === 'auto' && autoIsMobile);

  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const rpmPct = Math.min(100, (hud.rpm / Math.max(1, hud.redlineRpm)) * 100);
  const surfInfo = SURFACE_PHYSICS[hud.surface];
  const inCabin = hud.cameraMode === 'cockpit' || hud.cameraMode === 'hood';

  const isCorridor = hud.worldMode === 'russia_corridor';
  const mapCanvasW = autoIsMobile ? 310 : 520;
  const mapCanvasH = autoIsMobile ? 250 : 390;

  // Full-screen interactive Map Modal (Corridor 2D Canvas OR Taiga SVG)
  const mapModal = mapOpen && (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-[#060b14]/82 p-3 sm:p-4">
      <div
        className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl border border-slate-400/25 bg-[#0e1626] text-slate-100 shadow-2xl ${
          isCorridor ? 'max-w-4xl' : 'max-w-2xl'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-400/15 px-5 py-3.5">
          <div>
            <h3 className="font-display text-lg font-bold text-white">
              {isCorridor ? 'Карта коридора (Москва — Владивосток)' : 'Карта тайги (2400×2400 м)'}
            </h3>
            <p className="text-xs text-slate-400">
              {isCorridor
                ? 'Колёсико — масштаб, перетаскивание — обзор, клик по точке или 2×клик — переезд'
                : 'Нажмите на любую точку, чтобы мгновенно переместиться'}
            </p>
          </div>
          <button
            onClick={() => setMapOpen(false)}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex flex-col items-center gap-4 overflow-y-auto p-4 sm:flex-row sm:items-start sm:p-5">
          <div className="shrink-0 space-y-2">
            <div className="rounded-xl border border-slate-400/20 bg-[#0b1220] p-1.5">
              {isCorridor ? (
                <CorridorMapView
                  mode="full"
                  hud={hud}
                  roads={corridorRoads}
                  width={mapCanvasW}
                  height={mapCanvasH}
                  activeNpcId={storyActiveNpcId}
                  readyNpcIds={storyReadyNpcIds}
                  focusRequest={mapFocus}
                  onTeleportCoords={(x, z) => {
                    onTeleportCoords(x, z);
                    setMapOpen(false);
                  }}
                />
              ) : (
                <TaigaMapSvg
                  hud={hud}
                  roads={roads}
                  roadEvents={roadEvents}
                  size={360}
                  large
                  onSelectLocation={(id) => {
                    onTeleport(id);
                    setMapOpen(false);
                  }}
                />
              )}
            </div>

            {isCorridor && (
              <>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setMapFocus({ x: 9500, z: 0, pxPerM: 0.023, nonce: Date.now() })
                    }
                    className="cursor-pointer rounded border border-slate-600/70 bg-slate-900/80 px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:border-amber-400"
                  >
                    Вся трасса
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMapFocus({ x: 0, z: 0, pxPerM: 0.14, nonce: Date.now() })
                    }
                    className="cursor-pointer rounded border border-slate-600/70 bg-slate-900/80 px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:border-amber-400"
                  >
                    Москва
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMapFocus({ x: 9050, z: -420, pxPerM: 0.24, nonce: Date.now() })
                    }
                    className="cursor-pointer rounded border border-slate-600/70 bg-slate-900/80 px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:border-amber-400"
                  >
                    Камень-на-Оби
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMapFocus({ x: 19650, z: 220, pxPerM: 0.19, nonce: Date.now() })
                    }
                    className="cursor-pointer rounded border border-slate-600/70 bg-slate-900/80 px-2 py-1 text-[10.5px] font-semibold text-slate-200 hover:border-amber-400"
                  >
                    Владивосток
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setMapFocus({ x: hud.worldX, z: hud.worldZ, pxPerM: 0.24, nonce: Date.now() })
                    }
                    className="cursor-pointer rounded border border-amber-400/50 bg-amber-950/40 px-2 py-1 text-[10.5px] font-semibold text-amber-300 hover:border-amber-400"
                  >
                    К себе
                  </button>
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400">
                  <span>— <span className="text-slate-200">Трасса</span></span>
                  <span>- - <span className="text-amber-300/80">Гравий</span></span>
                  <span>● <span className="text-emerald-400">АЗС</span></span>
                  <span>■ <span className="text-amber-400">Гараж</span></span>
                  <span>● <span className="text-sky-400">Отель</span></span>
                  <span>● <span className="text-rose-400">Кафе</span></span>
                  <span>■ <span className="text-amber-500">Мост</span></span>
                  <span>◎ <span className="text-amber-200">Сюжет/НПС</span></span>
                </div>
              </>
            )}
          </div>

          <div className="flex w-full min-w-0 flex-col gap-2">
            {isCorridor ? (
              <>
                <div className="text-xs font-semibold text-slate-300">
                  Города и мосты
                </div>
                {RUSSIA_CORRIDOR_MANIFEST.cities.map((city) => {
                  const distM = Math.round(
                    Math.hypot(city.centerX - hud.worldX, city.centerZ - hud.worldZ)
                  );
                  const distLabel =
                    distM >= 1000 ? `${(distM / 1000).toFixed(1)} км` : `${distM} м`;
                  return (
                    <button
                      key={city.id}
                      onClick={() => {
                        onTeleportCoords(city.spawnX, city.spawnZ);
                        setMapOpen(false);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-left text-xs transition-colors hover:border-amber-400/60"
                    >
                      <div>
                        <div className="font-semibold text-white">{city.name}</div>
                        <div className="text-[10px] text-slate-400">{city.subtitle}</div>
                      </div>
                      <span className="ml-2 shrink-0 font-semibold text-amber-400 tabular-nums">
                        {distLabel}
                      </span>
                    </button>
                  );
                })}
                {RUSSIA_CORRIDOR_MANIFEST.bridges.map((br) => {
                  const distM = Math.round(
                    Math.hypot(br.x - hud.worldX, br.z - hud.worldZ)
                  );
                  const distLabel =
                    distM >= 1000 ? `${(distM / 1000).toFixed(1)} км` : `${distM} м`;
                  return (
                    <button
                      key={br.id}
                      onClick={() => {
                        onTeleportCoords(Math.round(br.x - br.lengthM * 0.5 - 30), br.z);
                        setMapOpen(false);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-left text-xs transition-colors hover:border-sky-400/60"
                    >
                      <div>
                        <div className="font-semibold text-white">{br.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {br.style === 'cable_stayed' ? 'Вантовый мост' : 'Речной мост'} · {br.lengthM} м
                        </div>
                      </div>
                      <span className="ml-2 shrink-0 font-semibold text-sky-400 tabular-nums">
                        {distLabel}
                      </span>
                    </button>
                  );
                })}
                <div className="mt-1 text-xs font-semibold text-slate-300">
                  Персонажи (сюжет)
                </div>
                <div className="grid grid-cols-1 gap-1.5">
                  {STORY_NPCS.map((npc) => {
                    const distM = Math.round(
                      Math.hypot(npc.corridorX - hud.worldX, npc.corridorZ - hud.worldZ)
                    );
                    const distLabel =
                      distM >= 1000 ? `${(distM / 1000).toFixed(1)} км` : `${distM} м`;
                    const isReady = storyReadyNpcIds?.has(npc.id) ?? false;
                    return (
                      <button
                        key={npc.id}
                        onClick={() => {
                          onTeleportCoords(npc.corridorX + 8, npc.corridorZ + 8);
                          setMapOpen(false);
                        }}
                        className={`flex cursor-pointer items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                          isReady
                            ? 'border-amber-400/60 bg-amber-950/25 hover:border-amber-400'
                            : 'border-slate-400/15 bg-[#131d31] hover:border-sky-400/60'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: npc.accentHex }}
                          />
                          <div className="truncate">
                            <span className="font-semibold text-white">{npc.name}</span>
                            {isReady && <span className="ml-1.5 text-amber-300">· !</span>}
                          </div>
                        </div>
                        <span className="ml-2 shrink-0 text-slate-300 tabular-nums">
                          {distLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            ) : (
              <>
                <div className="text-xs font-semibold text-slate-300">Локации</div>
                {WORLD_LOCATIONS.map((loc) => {
                  const dist = Math.round(Math.hypot(loc.x - hud.x, loc.z - hud.z));
                  return (
                    <button
                      key={loc.id}
                      onClick={() => {
                        onTeleport(loc.id);
                        setMapOpen(false);
                      }}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-400/15 bg-[#131d31] px-3 py-2 text-left text-xs transition-colors hover:border-amber-400/60"
                    >
                      <div>
                        <div className="font-semibold text-white">{loc.name}</div>
                        <div className="text-[10px] text-slate-400">{loc.description}</div>
                      </div>
                      <span className="ml-2 shrink-0 font-semibold text-amber-400 tabular-nums">
                        {dist} м
                      </span>
                    </button>
                  );
                })}

                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[10px] text-slate-400">
                  <span>● <span className="text-sky-400">Лёд/лужа</span></span>
                  <span>● <span className="text-orange-400">Авария</span></span>
                  <span>● <span className="text-red-400">Костёр</span></span>
                  <span>● <span className="text-yellow-400">Лоси</span></span>
                  <span>● <span className="text-amber-700">Ветки/дерево</span></span>
                  <span>● <span className="text-slate-200">Перемёт</span></span>
                  <span>■ <span className="text-amber-500">Мост</span></span>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );

  // Clean minimalist Mobile HUD mode (only essential free-roam driving mechanics!)
  if (useMobileHud) {
    return (
      <>
        <SpeedLinesOverlay intensity={hud.speedFxIntensity} />
        {hud.frostEnabled && <FrostOverlay level={hud.frostLevel} inCabin={inCabin} />}
        {(hud.activeJob || (mpConnected && hud.mpRadarPeers && hud.mpRadarPeers.length > 0)) && (
          <MpPlayerRadar
            peers={mpConnected && hud.mpRadarPeers ? hud.mpRadarPeers : []}
            activeJob={hud.activeJob}
            showNames={mpShowRadarNames}
            compact
          />
        )}
        {mpConnected && (
          <MpChatWidget
            messages={mpChatMessages}
            open={chatOpen}
            unread={unreadChat}
            mobile
            onToggleOpen={setChatOpen}
            onSend={onSendChat}
          />
        )}

        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 select-none">
          {/* Minimal top bar */}
          <div className="pointer-events-auto flex items-center justify-between gap-1.5">
            <div className="flex items-center gap-1.5">
              <button
                onClick={onOpenPause}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-400/25 bg-[#0b1220]/84 text-slate-100"
                title="Меню"
              >
                <Menu className="h-4 w-4" />
              </button>
              {onOpenHelp && (
                <button
                  onClick={onOpenHelp}
                  className="flex h-9 w-9 items-center justify-center rounded-lg border border-slate-400/25 bg-[#0b1220]/84 text-sky-300"
                  title="Справка (F1)"
                >
                  <HelpCircle className="h-4 w-4" />
                </button>
              )}
              <button
                onClick={onCycleCamera}
                className="flex h-9 items-center gap-1 rounded-lg border border-slate-400/25 bg-[#0b1220]/84 px-2.5 text-[11px] font-semibold text-slate-100"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                {CAMERA_LABEL[hud.cameraMode]}
              </button>
              <button
                onClick={onOpenBase}
                className="flex h-9 items-center gap-1 rounded-lg border border-amber-400/45 bg-[#0b1220]/84 px-2.5 text-[11px] font-semibold text-amber-300"
              >
                <Wrench className="h-3.5 w-3.5" />
                Гараж
              </button>
              <button
                onClick={onOpenJobs}
                className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                  hud.activeJob
                    ? 'border-emerald-400/55 bg-emerald-950/80 text-emerald-200'
                    : 'border-slate-400/25 bg-[#0b1220]/84 text-slate-100'
                }`}
              >
                <Package className="h-3.5 w-3.5 text-emerald-400" />
                {hud.activeJob ? 'В пути' : 'Заказы'}
              </button>
              {onOpenStory && (
                <button
                  onClick={() => onOpenStory(hud.nearNpc?.id)}
                  className={`flex h-9 items-center gap-1 rounded-lg border px-2.5 text-[11px] font-semibold ${
                    hud.nearNpc?.hasReadyReward
                      ? 'border-amber-400 bg-amber-950/85 text-amber-200'
                      : 'border-slate-400/25 bg-[#0b1220]/84 text-slate-100'
                  }`}
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-amber-400" />
                  Сюжет
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => onAction('lights')}
                className={`flex h-9 w-9 items-center justify-center rounded-lg border ${
                  hud.lightMode > 0
                    ? 'border-amber-300 bg-amber-500/25 text-amber-200'
                    : 'border-slate-400/25 bg-[#0b1220]/84 text-slate-300'
                }`}
              >
                <Lightbulb className="h-4 w-4" />
              </button>
              <button
                onClick={onCycleSeason}
                className="flex h-9 items-center gap-1 rounded-lg border border-slate-400/25 bg-[#0b1220]/84 px-2 text-[11px] font-semibold text-emerald-300"
              >
                <Leaf className="h-3.5 w-3.5" />
                {SEASON_LABELS[hud.season]}
              </button>
              <button
                type="button"
                {...bindHold('winch')}
                className={`flex h-9 touch-none items-center rounded-lg border px-2.5 text-[11px] font-bold select-none ${
                  hud.winchActive
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-400/25 bg-[#0b1220]/84 text-amber-300'
                }`}
              >
                F
              </button>
            </div>
          </div>

          {/* Center minimal toast & NPC prompt */}
          <div className="flex flex-col items-center gap-1.5 self-center">
            {hud.nearNpc && onOpenStory && (
              <button
                type="button"
                onClick={() => onOpenStory(hud.nearNpc?.id)}
                className={`pointer-events-auto flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-bold ${
                  hud.nearNpc.hasReadyReward
                    ? 'border-amber-400 bg-amber-950/90 text-amber-200'
                    : 'border-sky-400/55 bg-[#0b1220]/92 text-sky-200'
                }`}
              >
                <BookOpenCheck className="h-3.5 w-3.5" />
                {hud.nearNpc.name} ({hud.nearNpc.distM} м){hud.nearNpc.hasReadyReward ? ' · Награда!' : ''}
              </button>
            )}
            {hud.toast && (
              <div className="rounded-lg border border-slate-400/30 bg-[#0b1220]/90 px-3 py-1 text-xs font-medium text-white">
                {hud.toast.text}
              </div>
            )}
          </div>

          {/* Bottom touch controls + compact speed/gear readout */}
          <div className="flex items-end justify-between gap-2">
            {/* Left steer pads */}
            <div className="pointer-events-auto flex touch-none items-center gap-2">
              <button
                type="button"
                {...bindHold('left')}
                className="flex h-16 w-16 touch-none items-center justify-center rounded-xl border border-slate-400/35 bg-[#0b1220]/82 text-2xl font-bold text-white select-none active:bg-amber-500 active:text-slate-950"
              >
                ◀
              </button>
              <button
                type="button"
                {...bindHold('right')}
                className="flex h-16 w-16 touch-none items-center justify-center rounded-xl border border-slate-400/35 bg-[#0b1220]/82 text-2xl font-bold text-white select-none active:bg-amber-500 active:text-slate-950"
              >
                ▶
              </button>
            </div>

            {/* Minimal speed & gear badge */}
            <div className="flex items-baseline gap-2 rounded-xl border border-slate-400/22 bg-[#0b1220]/82 px-3 py-1.5 tabular-nums">
              <span className="font-display text-2xl font-bold leading-none text-white">
                {hud.speedKmh}
              </span>
              <span className="text-[10px] text-slate-400">км/ч</span>
              <span className="font-display text-lg font-bold leading-none text-amber-400">
                {gearLabel}
              </span>
            </div>

            {/* Right pedals */}
            <div className="pointer-events-auto flex touch-none items-end gap-1.5">
              <button
                type="button"
                {...bindHold('brake')}
                className="flex h-14 w-13 touch-none items-center justify-center rounded-xl border border-rose-400/45 bg-[#0b1220]/82 text-[11px] font-bold text-rose-300 select-none active:bg-rose-600 active:text-white"
              >
                ТОРМ
              </button>
              <button
                type="button"
                {...bindHold('handbrake')}
                className="flex h-12 w-12 touch-none items-center justify-center rounded-xl border border-sky-400/40 bg-[#0b1220]/82 text-[10px] font-bold text-sky-300 select-none active:bg-sky-500 active:text-slate-950"
              >
                РУЧ
              </button>
              <button
                type="button"
                {...bindHold('throttle')}
                className="flex h-18 w-16 touch-none items-center justify-center rounded-xl border border-amber-400/55 bg-[#0b1220]/82 text-sm font-bold text-amber-300 select-none active:bg-amber-500 active:text-slate-950"
              >
                ГАЗ
              </button>
            </div>
          </div>
        </div>
      </>
    );
  }

  // Cockpit-only HUD mode
  if (hud.hudMode === 'cockpit') {
    return (
      <>
        <SpeedLinesOverlay intensity={hud.speedFxIntensity} />
        {hud.frostEnabled && <FrostOverlay level={hud.frostLevel} inCabin={inCabin} />}
        {(hud.activeJob || (mpConnected && hud.mpRadarPeers && hud.mpRadarPeers.length > 0)) && (
          <MpPlayerRadar
            peers={mpConnected && hud.mpRadarPeers ? hud.mpRadarPeers : []}
            activeJob={hud.activeJob}
            showNames={mpShowRadarNames}
          />
        )}
        {mpConnected && (
          <MpChatWidget
            messages={mpChatMessages}
            open={chatOpen}
            unread={unreadChat}
            onToggleOpen={setChatOpen}
            onSend={onSendChat}
          />
        )}
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3">
          <div className="flex items-start justify-between">
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                onClick={onCycleHud}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md border border-slate-400/20 bg-[#0b1220]/70 px-2.5 text-[11px] font-medium text-slate-200 hover:border-amber-400/60"
              >
                <Eye className="h-3.5 w-3.5" />
                Салон (Tab)
              </button>
              <button
                onClick={() => setMapOpen(true)}
                className="flex h-8 cursor-pointer items-center gap-1 rounded-md border border-slate-400/20 bg-[#0b1220]/70 px-2 text-[11px] font-medium text-slate-200 hover:border-amber-400/60"
              >
                <MapIcon className="h-3.5 w-3.5" />
                G
              </button>
              <button
                onClick={onOpenPause}
                className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-400/20 bg-[#0b1220]/70 text-slate-200 hover:border-amber-400/60"
                title="Меню"
              >
                <Menu className="h-3.5 w-3.5" />
              </button>
              {onOpenHelp && (
                <button
                  onClick={onOpenHelp}
                  className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-slate-400/20 bg-[#0b1220]/70 text-sky-300 hover:border-amber-400/60"
                  title="Справка (F1)"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <div className="pointer-events-auto flex items-center gap-1.5">
              {onOpenStory && (
                <button
                  onClick={() => onOpenStory(hud.nearNpc?.id)}
                  className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold ${
                    hud.nearNpc?.hasReadyReward
                      ? 'border-amber-400 bg-amber-950/85 text-amber-200'
                      : 'border-slate-400/25 bg-[#0b1220]/75 text-slate-100 hover:border-amber-400/60'
                  }`}
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-amber-400" />
                  Сюжет (F2)
                </button>
              )}
              <button
                onClick={onOpenJobs}
                className={`flex h-8 cursor-pointer items-center gap-1.5 rounded-md border px-2.5 text-xs font-bold ${
                  hud.activeJob
                    ? 'border-emerald-400/60 bg-emerald-950/85 text-emerald-200'
                    : 'border-slate-400/25 bg-[#0b1220]/75 text-slate-100 hover:border-emerald-400/60'
                }`}
              >
                <Package className="h-3.5 w-3.5 text-emerald-400" />
                Заказы (Z)
              </button>
              <button
                onClick={onOpenBase}
                className="flex h-8 cursor-pointer items-center gap-1.5 rounded-md bg-amber-500 px-3 text-xs font-bold text-slate-950"
              >
                <Wrench className="h-3.5 w-3.5" />
                Гараж (B)
              </button>
            </div>
          </div>
          {hud.toast && (
            <div className="self-center rounded-md border border-slate-400/25 bg-[#0b1220]/88 px-3 py-1.5 text-xs font-medium text-white">
              {hud.toast.text}
            </div>
          )}
        </div>
        {mapModal}
      </>
    );
  }

  return (
    <>
      <SpeedLinesOverlay intensity={hud.speedFxIntensity} />
      {hud.frostEnabled && <FrostOverlay level={hud.frostLevel} inCabin={inCabin} />}
      {(hud.activeJob || (mpConnected && hud.mpRadarPeers && hud.mpRadarPeers.length > 0)) && (
        <MpPlayerRadar
          peers={mpConnected && hud.mpRadarPeers ? hud.mpRadarPeers : []}
          activeJob={hud.activeJob}
          showNames={mpShowRadarNames}
        />
      )}
      {mpConnected && (
        <MpChatWidget
          messages={mpChatMessages}
          open={chatOpen}
          unread={unreadChat}
          onToggleOpen={setChatOpen}
          onSend={onSendChat}
        />
      )}

      <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-4">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-3">
          {/* Top-left controls */}
          <div className="flex flex-col gap-2">
            <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
              <button
                onClick={onOpenPause}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-semibold text-slate-100 hover:border-amber-400/60"
                title="Пауза и настройки (Esc)"
              >
                <Menu className="h-4 w-4" />
                <span className="hidden sm:inline">Меню</span>
              </button>

              <button
                onClick={onCycleCamera}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-medium text-slate-200 hover:border-amber-400/60"
                title="Сменить камеру (C)"
              >
                <Camera className="h-3.5 w-3.5 text-sky-400" />
                {CAMERA_LABEL[hud.cameraMode]}
              </button>

              <button
                onClick={onCycleTime}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-medium text-slate-200 hover:border-amber-400/60"
                title="Время суток"
              >
                <Sun className="h-3.5 w-3.5 text-amber-400" />
                {TIME_LABEL[hud.timeOfDay]}
              </button>

              <button
                onClick={onCycleWeather}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-medium text-slate-200 hover:border-amber-400/60"
                title="Погода"
              >
                <CloudSnow className="h-3.5 w-3.5 text-sky-300" />
                {WEATHER_LABEL[hud.weather]}
              </button>

              <button
                onClick={onCycleSeason}
                className="flex h-9 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-medium text-emerald-200 hover:border-emerald-400/60"
                title="Сезон (Зима / Оттепель / Осень)"
              >
                <Leaf className="h-3.5 w-3.5 text-emerald-400" />
                {SEASON_LABELS[hud.season]}
              </button>

              <button
                onClick={onCycleHud}
                className="flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-slate-400/25 bg-[#0b1220]/82 px-2.5 text-xs font-medium text-slate-200 hover:border-amber-400/60"
                title="Режим HUD (Tab)"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>

              <button
                onClick={onToggleMute}
                className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 bg-[#0b1220]/82 text-slate-200 hover:border-amber-400/60"
                title="Звук (M)"
              >
                {muted ? <VolumeX className="h-4 w-4 text-rose-400" /> : <Volume2 className="h-4 w-4" />}
              </button>
            </div>

            {/* Quiet free-roam location readout */}
            <div className="flex w-fit items-center gap-2 rounded-lg border border-slate-400/20 bg-[#0b1220]/80 px-3 py-1.5 text-xs text-slate-200">
              <Compass className="h-3.5 w-3.5 shrink-0 text-amber-400" />
              <span>Свободная езда</span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-semibold text-sky-300 tabular-nums">
                {hud.nearestLocationName}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                onClick={onOpenBase}
                className="pointer-events-auto inline-flex w-fit cursor-pointer items-center gap-2 rounded-lg border border-amber-400/40 bg-[#0b1220]/84 px-3 py-1.5 text-xs font-semibold text-amber-300 transition-colors hover:bg-amber-500 hover:text-slate-950"
              >
                <Wrench className="h-3.5 w-3.5" />
                Гараж и тюнинг (B)
              </button>

              <button
                onClick={onOpenJobs}
                className={`pointer-events-auto inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  hud.activeJob
                    ? 'border-emerald-400/55 bg-emerald-950/80 text-emerald-200 hover:bg-emerald-900/80'
                    : 'border-slate-400/30 bg-[#0b1220]/84 text-slate-200 hover:border-emerald-400/60'
                }`}
              >
                <Package className="h-3.5 w-3.5 text-emerald-400" />
                {hud.activeJob ? 'Заказ в пути (Z)' : 'Заказы (Z)'}
              </button>

              {onOpenStory && (
                <button
                  onClick={() => onOpenStory(hud.nearNpc?.id)}
                  className={`pointer-events-auto inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    hud.nearNpc?.hasReadyReward
                      ? 'border-amber-400/80 bg-amber-950/80 text-amber-200 hover:bg-amber-900/80'
                      : 'border-slate-400/30 bg-[#0b1220]/84 text-slate-200 hover:border-amber-400/60'
                  }`}
                >
                  <BookOpenCheck className="h-3.5 w-3.5 text-amber-400" />
                  Сюжет (F2)
                </button>
              )}

              <button
                onClick={onOpenMultiplayer}
                className={`pointer-events-auto inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                  mpConnected
                    ? 'border-emerald-400/50 bg-emerald-950/80 text-emerald-200 hover:bg-emerald-900/80'
                    : 'border-slate-400/30 bg-[#0b1220]/84 text-slate-200 hover:border-sky-400/60'
                }`}
              >
                <Users className="h-3.5 w-3.5 text-sky-400" />
                {mpConnected ? `Сеть ${mpPlayerCount}/10` : 'Сеть'}
              </button>
            </div>
          </div>

          {/* Top-right: Clickable Minimap */}
          {hud.hudMode === 'full' && (
            <div className="hidden flex-col items-end gap-1.5 sm:flex">
              <button
                onClick={() => {
                  if (isCorridor) {
                    setMapFocus({ x: hud.worldX, z: hud.worldZ, pxPerM: 0.14, nonce: Date.now() });
                  }
                  setMapOpen(true);
                }}
                className="pointer-events-auto cursor-pointer rounded-lg border border-slate-400/22 bg-[#0b1220]/84 p-1.5 transition-colors hover:border-amber-400/60"
                title="Открыть большую карту (G)"
              >
                {isCorridor ? (
                  <CorridorMapView
                    mode="mini"
                    hud={hud}
                    roads={corridorRoads}
                    width={168}
                    height={156}
                    activeNpcId={storyActiveNpcId}
                    readyNpcIds={storyReadyNpcIds}
                  />
                ) : (
                  <TaigaMapSvg hud={hud} roads={roads} roadEvents={roadEvents} size={156} />
                )}
              </button>
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>{surfInfo.label}</span>
                {hud.boggedFactor > 0.35 && (
                  <span className="font-semibold text-amber-400">Вязнет</span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Lower-center contextual prompts & road events */}
        <div className="pointer-events-none fixed bottom-20 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
          {hud.suggestLowerGraphics && (
            <button
              onClick={onSelectLowPreset}
              className="pointer-events-auto cursor-pointer rounded-lg border border-sky-400/40 bg-[#0b1220]/90 px-3 py-1.5 text-xs text-sky-200 hover:bg-sky-900/60"
            >
              Низкий FPS ({hud.fps}) — нажми для режима «Низкая»
            </button>
          )}

          {hud.activeEventLabel && (
            <div className="rounded-md border border-sky-400/40 bg-[#0b1220]/88 px-3 py-1 text-[11px] font-semibold text-sky-200">
              {hud.activeEventLabel}
            </div>
          )}

          {hud.winchActive && (
            <div className="rounded-md border border-amber-400/50 bg-[#0b1220]/90 px-2.5 py-1 text-[11px] font-semibold text-amber-400 tabular-nums">
              Лебёдка тянет · {hud.winchDistance.toFixed(1)} м
            </div>
          )}

          {hud.isBrokenDown && (
            <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-rose-400/60 bg-[#0b1220]/94 px-3 py-1.5 text-xs font-bold text-rose-300">
              <span>
                {hud.breakdownReason === 'fuel'
                  ? 'Бензин кончился!'
                  : hud.breakdownReason === 'tire'
                  ? 'Лопнула шина / пробит диск!'
                  : hud.breakdownReason === 'suspension'
                  ? 'Сломана подвеска!'
                  : 'Двигатель сломан!'}
              </span>
              <button
                onClick={() => onAction('tow')}
                className="cursor-pointer rounded bg-amber-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-amber-400"
              >
                Эвакуатор (R)
              </button>
            </div>
          )}

          {!hud.isBrokenDown && hud.nearGasStationName && hud.refuelFullCostRub > 0 && (
            <button
              onClick={onRefuel}
              className="pointer-events-auto cursor-pointer rounded-lg border border-emerald-400/55 bg-[#0b1220]/92 px-3 py-1.5 text-xs font-bold text-emerald-300 hover:bg-emerald-500/20"
            >
              {hud.nearGasStationName} · Заправить (K) · {hud.refuelFullCostRub.toLocaleString('ru-RU')} ₽
            </button>
          )}

          {hud.droppedCargoCount > 0 && hud.nearestDroppedCargoDistM !== null && (
            <button
              onClick={() => onAction('pickup')}
              className="pointer-events-auto cursor-pointer rounded-lg border border-amber-400/60 bg-[#0b1220]/92 px-3 py-1.5 text-xs font-bold text-amber-300 hover:bg-amber-500/20"
            >
              Выпал груз: {hud.nearestDroppedCargoLabel ?? 'груз'} · {hud.nearestDroppedCargoDistM.toFixed(1)} м
              {hud.nearestDroppedCargoDistM <= 5.8 ? ' · Подобрать (P)' : ''}
            </button>
          )}

          {hud.nearNpc && onOpenStory && (
            <button
              type="button"
              onClick={() => onOpenStory(hud.nearNpc?.id)}
              className={`pointer-events-auto flex cursor-pointer items-center gap-2 rounded-lg border px-3.5 py-1.5 text-xs font-bold transition-colors ${
                hud.nearNpc.hasReadyReward
                  ? 'border-amber-400 bg-amber-950/92 text-amber-200 hover:bg-amber-900/90'
                  : 'border-sky-400/55 bg-[#0b1220]/92 text-sky-200 hover:bg-sky-950/90'
              }`}
            >
              <BookOpenCheck className="h-3.5 w-3.5" />
              <span>
                [F2] Поговорить: {hud.nearNpc.name} ({hud.nearNpc.role}) · {hud.nearNpc.distM} м
                {hud.nearNpc.hasReadyReward ? ' · Награда!' : ''}
              </span>
            </button>
          )}

          {hud.activeJob && (
            <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-lg border border-emerald-400/45 bg-[#0b1220]/90 px-3 py-1.5 text-xs text-slate-100">
              <Package
                className={`h-3.5 w-3.5 shrink-0 ${
                  hud.activeJob.stage === 'deliver' ? 'text-emerald-400' : 'text-amber-400'
                }`}
              />
              <span className="font-semibold">
                {hud.activeJob.stage === 'deliver' ? 'Везём' : 'Погрузка'}:{' '}
                {hud.activeJob.targetName}
              </span>
              <span className="font-mono text-sky-300 tabular-nums">
                {hud.activeJob.targetDistM >= 1000
                  ? `${(hud.activeJob.targetDistM / 1000).toFixed(1)} км`
                  : `${hud.activeJob.targetDistM} м`}
              </span>
              {hud.activeJob.stage === 'deliver' && (
                <span className="text-[11px] text-emerald-300 tabular-nums">
                  {hud.activeJob.integrityPct}% ({hud.activeJob.cargoCount}/{hud.activeJob.expectedCargoCount})
                </span>
              )}
              {hud.activeJob.nearTarget && (
                <button
                  onClick={onInteractJob}
                  className="cursor-pointer rounded bg-emerald-500 px-2 py-0.5 text-[11px] font-bold text-slate-950 hover:bg-emerald-400"
                >
                  {hud.activeJob.actionLabel}
                </button>
              )}
            </div>
          )}

          {hud.toast && (
            <div
              className={`rounded-lg border px-3.5 py-1.5 text-xs font-semibold ${
                hud.toast.tone === 'good'
                  ? 'border-emerald-400/40 bg-[#0b1220]/90 text-emerald-300'
                  : hud.toast.tone === 'bad'
                  ? 'border-rose-400/40 bg-[#0b1220]/90 text-rose-300'
                  : hud.toast.tone === 'warn'
                  ? 'border-amber-400/40 bg-[#0b1220]/90 text-amber-300'
                  : 'border-slate-400/30 bg-[#0b1220]/90 text-slate-100'
              }`}
            >
              {hud.toast.text}
            </div>
          )}
        </div>

        {/* Bottom row */}
        <div className="flex items-end justify-between gap-3">
          {/* Bottom-left minimal chill switches (off-road toggles moved to Settings) */}
          {hud.hudMode === 'full' ? (
            <div className="pointer-events-auto hidden flex-wrap items-center gap-1.5 sm:flex">
              <button
                onClick={() => onAction('lights')}
                className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold ${
                  hud.lightMode > 0
                    ? 'border-amber-300 bg-amber-500/25 text-amber-200'
                    : 'border-slate-400/20 bg-[#0b1220]/80 text-slate-300'
                }`}
                title="Фары / люстра (L)"
              >
                <Lightbulb className="h-3.5 w-3.5" />
                {hud.lightMode === 2 ? 'ДАЛ' : hud.lightMode === 1 ? 'БЛЖ' : 'ВЫКЛ'}
              </button>
              <button
                onClick={() => onAction('radio')}
                className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold ${
                  hud.radioMode !== 'off'
                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                    : 'border-slate-400/20 bg-[#0b1220]/80 text-slate-300 hover:text-white'
                }`}
                title="Автомагнитола (T)"
              >
                <Radio className="h-3.5 w-3.5" />
                {RADIO_LABELS[hud.radioMode]}
              </button>
              <button
                onClick={onToggleTrailer}
                className={`flex cursor-pointer items-center gap-1 rounded-md border px-2.5 py-1.5 text-[11px] font-bold ${
                  hud.trailerAttached
                    ? 'border-amber-400 bg-amber-500 text-slate-950'
                    : 'border-slate-400/20 bg-[#0b1220]/80 text-slate-300 hover:text-white'
                }`}
                title="Прицепить / отцепить прицеп (Y)"
              >
                <Link2 className="h-3.5 w-3.5" />
                Прицеп (Y)
              </button>
              <button
                onClick={() => setMapOpen(true)}
                className="flex cursor-pointer items-center gap-1 rounded-md border border-slate-400/20 bg-[#0b1220]/80 px-2.5 py-1.5 text-[11px] font-bold text-slate-200 hover:border-amber-400/60"
                title="Карта и телепорт (G)"
              >
                <MapIcon className="h-3.5 w-3.5" />
                G
              </button>
            </div>
          ) : (
            <div />
          )}

          {/* Mobile touch steering pads */}
          <div className="pointer-events-auto flex touch-none items-center gap-2 sm:hidden">
            <button
              type="button"
              {...bindHold('left')}
              className="flex h-12 w-12 touch-none items-center justify-center rounded-lg border border-slate-400/30 bg-[#0b1220]/82 text-lg font-bold text-white select-none active:bg-amber-500 active:text-slate-950"
            >
              ◀
            </button>
            <button
              type="button"
              {...bindHold('right')}
              className="flex h-12 w-12 touch-none items-center justify-center rounded-lg border border-slate-400/30 bg-[#0b1220]/82 text-lg font-bold text-white select-none active:bg-amber-500 active:text-slate-950"
            >
              ▶
            </button>
          </div>

          {/* Bottom-right: Instrument Cluster */}
          <div className="flex items-end gap-2">
            <div className="pointer-events-auto flex touch-none items-center gap-1.5 sm:hidden">
              <button
                type="button"
                {...bindHold('brake')}
                className="flex h-12 w-11 touch-none items-center justify-center rounded-lg border border-rose-400/40 bg-[#0b1220]/82 text-xs font-bold text-rose-300 select-none active:bg-rose-600 active:text-white"
              >
                Т
              </button>
              <button
                type="button"
                {...bindHold('throttle')}
                className="flex h-12 w-12 touch-none items-center justify-center rounded-lg border border-amber-400/50 bg-[#0b1220]/82 text-xs font-bold text-amber-300 select-none active:bg-amber-500 active:text-slate-950"
              >
                ГАЗ
              </button>
            </div>

            <div className="min-w-[152px] rounded-xl border border-slate-400/22 bg-[#0b1220]/84 px-3.5 py-2.5 sm:min-w-[196px]">
              <div className="flex items-baseline justify-between gap-3">
                <div className="font-display flex items-baseline gap-1.5 tabular-nums">
                  <span className="text-3xl font-bold leading-none text-white sm:text-4xl">
                    {hud.speedKmh}
                  </span>
                  <span className="text-[11px] font-medium text-slate-400">км/ч</span>
                </div>
                <div className="font-display flex flex-col items-end tabular-nums">
                  <span className="text-2xl font-bold leading-none text-amber-400">
                    {hud.vehicleId === 'bicycle' ? 'ВЕЛ' : gearLabel}
                  </span>
                  <span className="text-[10px] text-slate-400">
                    {hud.vehicleId === 'bicycle' ? 'Педали' : hud.gearbox === 'auto' ? 'АКПП' : 'МКПП'}
                  </span>
                </div>
              </div>

              {hud.vehicleId !== 'bicycle' && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full transition-none"
                    style={{
                      width: `${rpmPct}%`,
                      background: rpmPct > 86 ? '#ef4444' : rpmPct > 68 ? '#f59e0b' : '#38bdf8',
                    }}
                  />
                </div>
              )}

              {/* Топливо, состояние и баланс (шаг 17) */}
              {(() => {
                const isBike = hud.vehicleId === 'bicycle';
                const fuelPct = Math.max(0, Math.min(100, (hud.fuelL / Math.max(1, hud.fuelCapL)) * 100));
                const minWearPct = Math.round(
                  Math.min(hud.wear.engine, hud.wear.suspension, hud.wear.brakes, hud.wear.tires) * 100
                );
                return (
                  <div className="mt-2 flex flex-col gap-1 border-t border-slate-400/15 pt-1.5 text-[10px] tabular-nums">
                    {!isBike && (
                      <>
                        <div className="flex items-center gap-2">
                          <span className="w-8 shrink-0 text-slate-400">БАК</span>
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full"
                              style={{
                                width: `${fuelPct}%`,
                                background: fuelPct < 20 ? '#ef4444' : fuelPct < 45 ? '#f59e0b' : '#22c55e',
                              }}
                            />
                          </div>
                          <span className={`w-10 text-right ${fuelPct < 20 ? 'font-bold text-rose-400' : 'text-slate-300'}`}>
                            {hud.fuelL.toFixed(0)}л
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 shrink-0 text-slate-400">АВТО</span>
                          <div className="h-1 flex-1 overflow-hidden rounded-full bg-slate-800">
                            <div
                              className="h-full"
                              style={{
                                width: `${minWearPct}%`,
                                background: minWearPct <= 20 ? '#ef4444' : minWearPct <= 55 ? '#f59e0b' : '#38bdf8',
                              }}
                            />
                          </div>
                          <span className={`w-10 text-right ${minWearPct <= 20 ? 'font-bold text-rose-400' : 'text-slate-300'}`}>
                            {minWearPct}%
                          </span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between pt-0.5 text-[10px]">
                      <span className="text-slate-400">{hud.odometerKm.toFixed(1)} км</span>
                      <span className="font-bold text-emerald-400">
                        {hud.moneyRub.toLocaleString('ru-RU')} ₽
                      </span>
                    </div>
                    {(hud.cargoSlotsOnRack > 0 || hud.droppedCargoCount > 0) && (
                      <div className="flex items-center justify-between border-t border-slate-400/10 pt-1 text-[10px]">
                        <span className={hud.cargoOverloadRatio > 1 ? 'font-bold text-rose-400' : 'text-amber-300'}>
                          ГРУЗ: {hud.cargoSlotsOnRack} · {hud.cargoMassKg}/{hud.cargoMaxPayloadKg} кг
                          {hud.cargoOverloadRatio > 1 ? ' !' : ''}
                        </span>
                        <span
                          className={
                            hud.cargoIntegrityPct < 50
                              ? 'font-bold text-rose-400'
                              : hud.cargoIntegrityPct < 80
                              ? 'text-amber-300'
                              : 'text-emerald-300'
                          }
                        >
                          {hud.cargoIntegrityPct}%
                        </span>
                      </div>
                    )}
                  </div>
                );
              })()}

              {hud.turboBoost > 0.08 && (
                <div className="mt-1 flex items-center justify-end text-[11px] tabular-nums text-sky-400">
                  +{hud.turboBoost.toFixed(1)} бар
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {mapModal}
    </>
  );
}
