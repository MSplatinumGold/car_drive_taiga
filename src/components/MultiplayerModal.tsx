import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  LogOut,
  MapPin,
  RefreshCw,
  Search,
  Shield,
  Users,
  Wifi,
  X,
} from 'lucide-react';
import { VEHICLE_SPECS } from '../game/constants';
import { MP_DEFAULT_ROOM } from '../shared/multiplayerProtocol';
import {
  loadSavedNickname,
  loadSavedRoomCode,
  type MpUiSnapshot,
} from '../game/multiplayerClient';
import type { WorldModeId } from '../game/worldSchema';

interface MultiplayerModalProps {
  open: boolean;
  mp: MpUiSnapshot | null;
  onClose: () => void;
  onConnect: (nickname: string, roomCode: string) => void;
  onDisconnect: () => void;
  onRefreshInfo: () => void;
  onSetRoomSettings: (patch: { worldMode?: WorldModeId; collisionsEnabled?: boolean }) => void;
  onTeleportToPlayer: (playerId: string) => void;
}

export function MultiplayerModal({
  open,
  mp,
  onClose,
  onConnect,
  onDisconnect,
  onRefreshInfo,
  onSetRoomSettings,
  onTeleportToPlayer,
}: MultiplayerModalProps) {
  const [nickname, setNickname] = useState(() => loadSavedNickname());
  const [roomCode, setRoomCode] = useState(() => loadSavedRoomCode());
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);
  const refreshRef = useRef(onRefreshInfo);
  refreshRef.current = onRefreshInfo;

  const isConnected = mp?.status === 'connected';
  const isConnecting = mp?.status === 'connecting';

  useEffect(() => {
    if (!open) return;
    refreshRef.current();
    if (isConnected) return;
    // Автообновление списка комнат каждые 3 с, только пока окно открыто и игрок не в комнате
    const id = window.setInterval(() => {
      refreshRef.current();
    }, 3000);
    return () => window.clearInterval(id);
  }, [open, isConnected]);

  if (!open) return null;

  const lanUrls = mp?.lanUrls ?? [];
  const rooms = mp?.rooms ?? [];
  const currentHostUrl = `${window.location.protocol}//${window.location.host}`;

  const handleAutoJoin = () => {
    // Выбираем неполную комнату с наибольшим числом игроков; если пусто — общую комнату taiga
    const candidate = rooms.find((r) => r.playerCount < r.maxPlayers);
    const targetCode = candidate ? candidate.code : MP_DEFAULT_ROOM;
    setRoomCode(targetCode);
    onConnect(nickname, targetCode);
  };

  const handleCopy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopiedUrl(url);
      window.setTimeout(() => setCopiedUrl((prev) => (prev === url ? null : prev)), 1800);
    } catch {
      // В http-контекстах без https буфер обмена может быть ограничен
    }
  };

  const statusText =
    mp?.status === 'connected'
      ? `В сети · комната «${mp.roomCode}» (${mp.playerCount}/${mp.maxPlayers})`
      : mp?.status === 'connecting'
      ? 'Подключение...'
      : mp?.status === 'error'
      ? mp.lastError || 'Ошибка подключения'
      : 'Не подключён';

  const statusClass =
    mp?.status === 'connected'
      ? 'text-emerald-400'
      : mp?.status === 'connecting'
      ? 'text-amber-400'
      : mp?.status === 'error'
      ? 'text-rose-400'
      : 'text-slate-400';

  return (
    <div className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
      <div className="flex max-h-[calc(100vh-32px)] w-full max-w-lg flex-col overflow-hidden rounded-xl border border-slate-400/25 bg-[#0a101d] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-400/20 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <Users className="h-4.5 w-4.5 text-amber-400" />
            <div>
              <div className="font-display text-sm font-bold tracking-wide text-white uppercase">
                Мультиплеер
              </div>
              <div className={`text-[11px] font-medium ${statusClass}`}>{statusText}</div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-slate-400/25 text-slate-300 hover:border-amber-400/60 hover:text-white"
            title="Закрыть"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="taiga-scroll flex flex-1 flex-col gap-3 overflow-y-auto p-4 text-xs">
          {/* Подключение */}
          {!isConnected ? (
            <div className="flex flex-col gap-2.5 rounded-lg border border-slate-400/15 bg-[#121c30] p-3">
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Никнейм</span>
                  <input
                    type="text"
                    maxLength={20}
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    placeholder="Водитель"
                    className="rounded-md border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] text-slate-400">Код комнаты (латиница/цифры)</span>
                  <input
                    type="text"
                    maxLength={16}
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    placeholder="taiga"
                    className="rounded-md border border-slate-400/25 bg-[#0b1220] px-2.5 py-1.5 text-xs text-white focus:border-amber-400 focus:outline-none"
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-[11px] text-slate-400 tabular-nums">
                  На сервере сейчас: {mp?.serverActivePlayers ?? 0}/{mp?.maxPlayers ?? 10}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleAutoJoin}
                    disabled={isConnecting || (mp?.serverActivePlayers ?? 0) >= (mp?.maxPlayers ?? 10)}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 transition-colors hover:bg-sky-500/25 disabled:opacity-50"
                    title="Автоматически зайти в лучшую доступную комнату"
                  >
                    <Search className="h-3.5 w-3.5" />
                    Автоподбор
                  </button>
                  <button
                    onClick={() => onConnect(nickname, roomCode)}
                    disabled={isConnecting}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-amber-500 px-4 py-1.5 text-xs font-bold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-60"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    {isConnecting ? 'Подключение...' : 'Войти'}
                  </button>
                </div>
              </div>

              {/* Автопоиск доступных комнат на текущем сервере */}
              <div className="mt-1 border-t border-slate-400/15 pt-2.5">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-[10px] font-semibold text-slate-400 uppercase">
                    Доступные комнаты (автопоиск · {rooms.length})
                  </span>
                  <button
                    onClick={onRefreshInfo}
                    className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-slate-400 hover:text-white"
                  >
                    <RefreshCw className="h-3 w-3" />
                    Обновить
                  </button>
                </div>
                {rooms.length === 0 ? (
                  <div className="rounded border border-slate-400/15 bg-[#0b1220] px-2.5 py-2 text-[11px] text-slate-400">
                    Активных комнат пока нет — нажмите «Автоподбор» или «Войти», чтобы создать.
                  </div>
                ) : (
                  <div className="flex max-h-40 flex-col gap-1.5 overflow-y-auto">
                    {rooms.map((r) => {
                      const isFull = r.playerCount >= r.maxPlayers;
                      return (
                        <div
                          key={r.code}
                          className="flex items-center justify-between gap-2 rounded-md border border-slate-400/20 bg-[#0b1220] px-2.5 py-1.5"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 font-semibold text-white">
                              <span className="truncate">{r.code}</span>
                              <span
                                className={`text-[10px] tabular-nums ${
                                  isFull ? 'text-rose-400' : r.playerCount > 0 ? 'text-emerald-400' : 'text-slate-400'
                                }`}
                              >
                                {r.playerCount}/{r.maxPlayers}
                              </span>
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              {r.worldMode === 'russia_corridor' ? 'Москва — Владивосток' : 'Полигон Тайга'}
                              {' · '}коллизии: {r.collisionsEnabled ? 'вкл' : 'выкл'}
                              {r.hostName ? ` · хост: ${r.hostName}` : ''}
                            </div>
                          </div>
                          <button
                            onClick={() => {
                              setRoomCode(r.code);
                              onConnect(nickname, r.code);
                            }}
                            disabled={isConnecting || isFull}
                            className="shrink-0 cursor-pointer rounded border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-500 hover:text-slate-950 disabled:cursor-not-allowed disabled:opacity-45"
                          >
                            {isFull ? 'Мест нет' : 'Войти'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-2.5">
              {/* Сводка комнаты + настройки хоста */}
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-500/30 bg-[#121c30] p-3">
                <div className="flex flex-col gap-0.5 tabular-nums">
                  <div className="flex items-center gap-2 font-semibold text-white">
                    <span>Комната: {mp.roomCode}</span>
                    {mp.isHost && (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] text-amber-300">
                        <Crown className="h-3 w-3" /> Хост
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    Пинг: {mp.pingMs} мс · TX/RX: {mp.txRateHz}/{mp.rxRateHz} Гц · Столкновения:{' '}
                    {mp.collisionsEnabled ? 'вкл' : 'выкл'}
                  </div>
                </div>
                <button
                  onClick={onDisconnect}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/50"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Выйти
                </button>
              </div>

              {mp.isHost && (
                <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-400/25 bg-[#121c30] p-2.5">
                  <button
                    onClick={() => onSetRoomSettings({ collisionsEnabled: !mp.collisionsEnabled })}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-[11px] font-semibold ${
                      mp.collisionsEnabled
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-200'
                        : 'border-slate-400/25 bg-[#0b1220] text-slate-300'
                    }`}
                  >
                    <Shield className="h-3.5 w-3.5" />
                    Коллизии: {mp.collisionsEnabled ? 'Вкл' : 'Выкл'}
                  </button>
                  <button
                    onClick={() =>
                      onSetRoomSettings({
                        worldMode:
                          mp.roomWorldMode === 'russia_corridor'
                            ? 'polygon_taiga'
                            : 'russia_corridor',
                      })
                    }
                    className="cursor-pointer rounded-md border border-slate-400/25 bg-[#0b1220] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-amber-400/60"
                  >
                    Карта:{' '}
                    {mp.roomWorldMode === 'russia_corridor'
                      ? 'Москва — Владивосток'
                      : 'Полигон (Тайга)'}
                  </button>
                </div>
              )}

              {/* Список игроков */}
              <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-2.5">
                <div className="mb-2 flex items-center justify-between text-[10px] font-semibold text-slate-400 uppercase">
                  <span>
                    Игроки ({mp.playerCount}/{mp.maxPlayers})
                  </span>
                </div>
                <div className="flex flex-col gap-1.5">
                  {mp.players.map((p) => {
                    const isMe = p.id === mp.playerId;
                    const spec = VEHICLE_SPECS[p.vehicleId];
                    return (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 rounded-md border border-slate-400/15 bg-[#0b1220] px-2.5 py-1.5"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className="h-3 w-3 shrink-0 rounded-sm border border-white/30"
                            style={{ backgroundColor: p.color }}
                          />
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 truncate font-semibold text-white">
                              <span className="truncate">{p.name}</span>
                              {isMe && <span className="text-[10px] text-sky-400">(вы)</span>}
                              {p.isHost && <Crown className="h-3 w-3 shrink-0 text-amber-400" />}
                            </div>
                            <div className="truncate text-[10px] text-slate-400">
                              {spec.name} · {p.tuning.engineStage} · {p.tuning.tireCompound}
                            </div>
                          </div>
                        </div>
                        {!isMe && (
                          <button
                            onClick={() => {
                              onTeleportToPlayer(p.id);
                              onClose();
                            }}
                            className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-sky-400/40 bg-sky-500/10 px-2 py-1 text-[10px] font-semibold text-sky-200 hover:bg-sky-500/20"
                          >
                            <MapPin className="h-3 w-3" />
                            К игроку
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* Подключение по хосту и локальной сети (LAN) */}
          <div className="rounded-lg border border-slate-400/15 bg-[#121c30] p-3">
            <div className="mb-1.5 flex items-center justify-between">
              <span className="text-[10px] font-semibold text-slate-400 uppercase">
                Адрес для друзей (хост / LAN)
              </span>
              <button
                onClick={onRefreshInfo}
                className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-slate-400 hover:text-white"
              >
                <RefreshCw className="h-3 w-3" />
                Обновить
              </button>
            </div>
            <div className="flex flex-col gap-1.5">
              {[currentHostUrl, ...lanUrls.filter((u) => u !== currentHostUrl)].map((url) => (
                <div
                  key={url}
                  className="flex items-center justify-between gap-2 rounded border border-slate-400/20 bg-[#0b1220] px-2.5 py-1.5"
                >
                  <span className="truncate font-mono text-[11px] text-sky-300">{url}</span>
                  <button
                    onClick={() => handleCopy(url)}
                    className="inline-flex shrink-0 cursor-pointer items-center gap-1 rounded border border-slate-400/25 px-2 py-0.5 text-[10px] text-slate-200 hover:border-amber-400/60"
                  >
                    {copiedUrl === url ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-400" /> Скоп.
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Копир.
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
            <div className="mt-2 text-[10px] leading-relaxed text-slate-400">
              Если играете с одного сервера/хоста — отправьте первую ссылку. Для локальной сети
              (один Wi-Fi) запустите сервер на ПК хоста и откройте LAN-адрес на других устройствах.
              Лимит сервера: 10 игроков.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
