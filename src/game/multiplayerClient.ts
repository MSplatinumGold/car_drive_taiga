import {
  hasStateChanged,
  MP_DEFAULT_ROOM,
  MP_MAX_PLAYERS,
  MP_WS_PATH,
  packCompactState,
  sanitizeChatText,
  sanitizeNickname,
  sanitizeRoomCode,
  unpackCompactState,
  type ClientToServerMsg,
  type MpCarState,
  type MpChatMessage,
  type MpCollisionPayload,
  type MpPlayerProfile,
  type MpRoomInfo,
  type MpServerInfoResponse,
  type MpTrafficStats,
  type ServerToClientMsg,
} from '../shared/multiplayerProtocol';
import type { WorldModeId } from './worldSchema';

export type MpStatus = 'offline' | 'connecting' | 'connected' | 'error';

export interface MpNetworkMetrics {
  status: MpStatus;
  roomCode: string | null;
  playerId: string | null;
  isHost: boolean;
  pingMs: number;
  txRateHz: number;
  rxRateHz: number;
  playerCount: number;
  maxPlayers: number;
  collisionsServer: number;
  collisionsLocal: number;
  lastError: string | null;
  collisionsEnabled: boolean;
  roomWorldMode: WorldModeId | null;
  clientBytesTx: number;
  clientBytesRx: number;
  serverTraffic: MpTrafficStats | null;
}

export interface MpUiSnapshot extends MpNetworkMetrics {
  players: MpPlayerProfile[];
  room: MpRoomInfo | null;
  rooms: MpRoomInfo[];
  lanUrls: string[];
  serverActivePlayers: number;
  chatMessages: MpChatMessage[];
}

export interface RemoteBufferedCar {
  profile: MpPlayerProfile;
  /** Последний снимок состояния (используется для коллизий и мёртвого счисления) */
  latest: MpCarState | null;
  /** Интерполированный буфер в единой монотонной шкале времени для плавного 60/120/180 FPS рендера */
  buffer: Array<{ state: MpCarState; recvTs: number; sampleTs: number }>;
  /** Сглаженное смещение часов сервера относительно local performance.now() */
  clockOffsetMs: number | null;
}

export interface MultiplayerCallbacks {
  onWelcome?: (room: MpRoomInfo) => void;
  onRoomSettingsChanged?: (room: MpRoomInfo) => void;
  onCollisionImpulse?: (col: MpCollisionPayload, myId: string) => void;
  onRemoteProfileChanged?: (profile: MpPlayerProfile) => void;
  onPlayerJoined?: (profile: MpPlayerProfile) => void;
  onPlayerLeft?: (playerId: string) => void;
  onError?: (message: string) => void;
  onUiChange?: (snap: MpUiSnapshot) => void;
}

const NICK_STORAGE_KEY = 'taiga_drive_mp_nick_v1';
const ROOM_STORAGE_KEY = 'taiga_drive_mp_room_v1';

export function loadSavedNickname(): string {
  try {
    const val = window.localStorage.getItem(NICK_STORAGE_KEY);
    if (val) return sanitizeNickname(val, 'Водитель');
  } catch {
    // ignore storage errors
  }
  return `Водитель ${Math.floor(10 + Math.random() * 89)}`;
}

export function saveNickname(nick: string): string {
  const safe = sanitizeNickname(nick, 'Водитель');
  try {
    window.localStorage.setItem(NICK_STORAGE_KEY, safe);
  } catch {
    // ignore storage errors
  }
  return safe;
}

export function loadSavedRoomCode(): string {
  try {
    const val = window.localStorage.getItem(ROOM_STORAGE_KEY);
    if (val) return sanitizeRoomCode(val);
  } catch {
    // ignore storage errors
  }
  return MP_DEFAULT_ROOM;
}

export function saveRoomCode(code: string): string {
  const safe = sanitizeRoomCode(code);
  try {
    window.localStorage.setItem(ROOM_STORAGE_KEY, safe);
  } catch {
    // ignore storage errors
  }
  return safe;
}

export class MultiplayerClient {
  private ws: WebSocket | null = null;
  private wantedConnected = false;
  private reconnectTimer: number | null = null;
  private pingTimer: number | null = null;
  private reconnectAttempt = 0;

  private status: MpStatus = 'offline';
  private playerId: string | null = null;
  private roomCode: string = MP_DEFAULT_ROOM;
  private worldMode: WorldModeId = 'russia_corridor';
  private myProfile: Omit<MpPlayerProfile, 'id' | 'isHost' | 'pingMs'> | null = null;

  private room: MpRoomInfo | null = null;
  private players = new Map<string, MpPlayerProfile>();
  private remotes = new Map<string, RemoteBufferedCar>();

  private pingMs = 0;
  private lastError: string | null = null;
  private collisionsServer = 0;
  private collisionsLocal = 0;
  private txCounter = 0;
  private rxCounter = 0;
  private rateWindowStart = performance.now();
  private txRateHz = 0;
  private rxRateHz = 0;
  private clientBytesTx = 0;
  private clientBytesRx = 0;
  private serverTraffic: MpTrafficStats | null = null;
  private lastSentState: Omit<MpCarState, 'id'> | null = null;
  private lastSendAt = 0;
  private lastUiEmitAt = 0;

  private lanUrls: string[] = [];
  private serverActivePlayers = 0;
  private serverRooms: MpRoomInfo[] = [];
  private chatMessages: MpChatMessage[] = [];
  private readonly cb: MultiplayerCallbacks;

  constructor(cb: MultiplayerCallbacks = {}) {
    this.cb = cb;
  }

  public isConnected(): boolean {
    return this.status === 'connected' && this.ws !== null && this.ws.readyState === WebSocket.OPEN;
  }

  public getPlayerId(): string | null {
    return this.playerId;
  }

  public getRoom(): MpRoomInfo | null {
    return this.room;
  }

  public isCollisionsEnabled(): boolean {
    return this.room ? this.room.collisionsEnabled : false;
  }

  public getRemotes(): Map<string, RemoteBufferedCar> {
    return this.remotes;
  }

  public recordLocalCollision(): void {
    this.collisionsLocal++;
  }

  public async fetchServerInfo(): Promise<MpServerInfoResponse | null> {
    try {
      const res = await fetch('/api/mp/info', { cache: 'no-store' });
      if (!res.ok) return null;
      const data = (await res.json()) as MpServerInfoResponse;
      this.lanUrls = Array.isArray(data.lanUrls) ? data.lanUrls : [];
      this.serverActivePlayers = typeof data.activePlayers === 'number' ? data.activePlayers : 0;
      this.serverRooms = Array.isArray(data.rooms) ? data.rooms : [];
      if (data.traffic) {
        this.serverTraffic = data.traffic;
      }
      this.emitUi(true);
      return data;
    } catch {
      return null;
    }
  }

  public connect(
    roomCode: string,
    worldMode: WorldModeId,
    profile: Omit<MpPlayerProfile, 'id' | 'isHost' | 'pingMs'>
  ): void {
    this.roomCode = saveRoomCode(roomCode);
    this.worldMode = worldMode;
    this.myProfile = {
      ...profile,
      name: saveNickname(profile.name),
    };
    this.wantedConnected = true;
    this.reconnectAttempt = 0;
    this.lastError = null;
    void this.fetchServerInfo();
    this.openSocket();
  }

  public disconnect(): void {
    this.wantedConnected = false;
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close(1000, 'user_leave');
      } catch {
        // ignore
      }
      this.ws = null;
    }
    this.status = 'offline';
    this.playerId = null;
    this.room = null;
    this.players.clear();
    this.remotes.clear();
    this.pingMs = 0;
    this.txRateHz = 0;
    this.rxRateHz = 0;
    this.clientBytesTx = 0;
    this.clientBytesRx = 0;
    this.lastSentState = null;
    this.chatMessages = [];
    this.emitUi(true);
  }

  public sendProfile(profile: Omit<MpPlayerProfile, 'id' | 'isHost' | 'pingMs'>): void {
    this.myProfile = {
      ...profile,
      name: sanitizeNickname(profile.name, 'Водитель'),
    };
    if (!this.isConnected()) return;
    this.send({ type: 'profile', profile: this.myProfile });
  }

  public sendRoomSettings(patch: { worldMode?: WorldModeId; collisionsEnabled?: boolean }): void {
    if (!this.isConnected()) return;
    this.send({ type: 'room:settings', ...patch });
  }

  public sendChat(rawText: string): boolean {
    if (!this.isConnected()) return false;
    const text = sanitizeChatText(rawText);
    if (!text) return false;
    this.send({ type: 'chat', text });
    return true;
  }

  public sendCollisionReport(
    targetId: string,
    nx: number,
    nz: number,
    impactSpeed: number,
    penetration: number
  ): void {
    if (!this.isConnected()) return;
    this.send({
      type: 'collision:report',
      targetId,
      nx,
      nz,
      impactSpeed,
      penetration,
    });
  }

  public maybeSendState(state: Omit<MpCarState, 'id'>, isMoving: boolean, force = false): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    const changed = !this.lastSentState || hasStateChanged(state, this.lastSentState);
    // После столкновения отправляем позицию почти сразу (не реже 35 мс); в норме ~15 Гц в движении / 2 с на стоянке
    const minInterval = force ? 35 : isMoving ? 65 : changed ? 180 : 2000;
    if (now - this.lastSendAt < minInterval) return;
    if (!force && !isMoving && !changed && now - this.lastSendAt < 2000) return;
    this.lastSendAt = now;
    this.lastSentState = state;
    this.sendRaw(['s', packCompactState(state, 0)]);
  }

  public getMetrics(): MpNetworkMetrics {
    const me = this.playerId ? this.players.get(this.playerId) : undefined;
    return {
      status: this.status,
      roomCode: this.room ? this.room.code : this.wantedConnected ? this.roomCode : null,
      playerId: this.playerId,
      isHost: me ? me.isHost : false,
      pingMs: this.pingMs,
      txRateHz: this.txRateHz,
      rxRateHz: this.rxRateHz,
      playerCount: this.players.size,
      maxPlayers: this.room ? this.room.maxPlayers : MP_MAX_PLAYERS,
      collisionsServer: this.collisionsServer,
      collisionsLocal: this.collisionsLocal,
      lastError: this.lastError,
      collisionsEnabled: this.room ? this.room.collisionsEnabled : true,
      roomWorldMode: this.room ? this.room.worldMode : null,
      clientBytesTx: this.clientBytesTx,
      clientBytesRx: this.clientBytesRx,
      serverTraffic: this.serverTraffic,
    };
  }

  public getUiSnapshot(): MpUiSnapshot {
    return {
      ...this.getMetrics(),
      players: Array.from(this.players.values()),
      room: this.room,
      rooms: this.serverRooms,
      lanUrls: this.lanUrls,
      serverActivePlayers: this.serverActivePlayers,
      chatMessages: this.chatMessages,
    };
  }

  public dispose(): void {
    this.disconnect();
  }

  private openSocket(): void {
    this.clearTimers();
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }

    this.status = 'connecting';
    this.emitUi(true);

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${proto}//${window.location.host}${MP_WS_PATH}`;
    let ws: WebSocket;
    try {
      ws = new WebSocket(url);
    } catch {
      this.status = 'error';
      this.lastError = 'Не удалось открыть WebSocket-соединение.';
      this.scheduleReconnect();
      this.emitUi(true);
      return;
    }
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.reconnectAttempt = 0;
      this.lastError = null;
      if (this.myProfile) {
        this.send({
          type: 'join',
          roomCode: this.roomCode,
          worldMode: this.worldMode,
          profile: this.myProfile,
        });
      }
      this.startPingLoop();
    };

    ws.onmessage = (ev) => {
      if (this.ws !== ws) return;
      const raw = String(ev.data);
      this.clientBytesRx += raw.length;
      this.tickRateCounters(false);
      let msg: ServerToClientMsg | unknown[];
      try {
        msg = JSON.parse(raw) as ServerToClientMsg | unknown[];
      } catch {
        return;
      }
      if (Array.isArray(msg) && msg[0] === 'b' && Array.isArray(msg[2])) {
        const serverTs = typeof msg[1] === 'number' ? msg[1] : Date.now();
        const nowPerf = performance.now();
        for (const item of msg[2]) {
          if (!Array.isArray(item) || item.length < 2 || typeof item[0] !== 'string') continue;
          if (item[0] === this.playerId) continue;
          const entry = this.remotes.get(item[0]);
          if (!entry) continue;
          const st = unpackCompactState(item[0], item[1], serverTs);
          if (st) this.pushBufferedState(entry, st, nowPerf);
        }
        this.emitUi(false);
        return;
      }
      if (!Array.isArray(msg)) {
        this.handleMessage(msg);
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      this.clearPingTimer();
      this.playerId = null;
      this.remotes.clear();
      this.players.clear();
      if (this.wantedConnected) {
        this.status = 'connecting';
        this.scheduleReconnect();
      } else {
        this.status = 'offline';
      }
      this.emitUi(true);
    };

    ws.onerror = () => {
      if (this.ws !== ws) return;
      this.lastError = 'Нет связи с сервером мультиплеера (проверь, запущен ли server.ts).';
      if (this.status !== 'connected') {
        this.status = 'error';
      }
      this.emitUi(true);
    };
  }

  private handleMessage(msg: ServerToClientMsg): void {
    const nowPerf = performance.now();

    if (msg.type === 'pong') {
      const rtt = Math.max(0, Date.now() - msg.clientTs);
      this.pingMs = this.pingMs === 0 ? rtt : Math.round(this.pingMs * 0.65 + rtt * 0.35);
      if (msg.serverTraffic) {
        this.serverTraffic = msg.serverTraffic;
      }
      return;
    }

    if (msg.type === 'error') {
      this.lastError = msg.message;
      if (msg.code === 'server_full' || msg.code === 'room_full') {
        this.wantedConnected = false;
        this.status = 'error';
      }
      this.cb.onError?.(msg.message);
      this.emitUi(true);
      return;
    }

    if (msg.type === 'welcome') {
      this.status = 'connected';
      this.playerId = msg.playerId;
      this.room = msg.room;
      this.players.clear();
      this.remotes.clear();
      for (const p of msg.players) {
        this.players.set(p.id, p);
        if (p.id !== this.playerId) {
          this.remotes.set(p.id, { profile: p, latest: null, buffer: [], clockOffsetMs: null });
        }
      }
      for (const s of msg.states) {
        if (s.id === this.playerId) continue;
        const entry = this.remotes.get(s.id);
        if (entry) {
          this.pushBufferedState(entry, s, nowPerf);
        }
      }
      this.chatMessages = Array.isArray(msg.chatHistory) ? msg.chatHistory.slice(-50) : [];
      this.cb.onWelcome?.(msg.room);
      this.emitUi(true);
      return;
    }

    if (msg.type === 'room:players') {
      const prevWorld = this.room?.worldMode;
      const prevCols = this.room?.collisionsEnabled;
      this.room = msg.room;
      this.players.clear();
      for (const p of msg.players) {
        this.players.set(p.id, p);
        if (p.id !== this.playerId) {
          const ex = this.remotes.get(p.id);
          if (ex) {
            ex.profile = p;
          } else {
            this.remotes.set(p.id, { profile: p, latest: null, buffer: [], clockOffsetMs: null });
          }
        }
      }
      for (const id of Array.from(this.remotes.keys())) {
        if (!this.players.has(id)) {
          this.remotes.delete(id);
        }
      }
      if (prevWorld !== msg.room.worldMode || prevCols !== msg.room.collisionsEnabled) {
        this.cb.onRoomSettingsChanged?.(msg.room);
      }
      this.emitUi(true);
      return;
    }

    if (msg.type === 'player:joined') {
      this.players.set(msg.player.id, msg.player);
      if (msg.player.id !== this.playerId && !this.remotes.has(msg.player.id)) {
        this.remotes.set(msg.player.id, { profile: msg.player, latest: null, buffer: [], clockOffsetMs: null });
      }
      this.cb.onPlayerJoined?.(msg.player);
      this.emitUi(true);
      return;
    }

    if (msg.type === 'player:left') {
      this.players.delete(msg.playerId);
      this.remotes.delete(msg.playerId);
      this.cb.onPlayerLeft?.(msg.playerId);
      this.emitUi(true);
      return;
    }

    if (msg.type === 'player:profile') {
      this.players.set(msg.player.id, msg.player);
      const ex = this.remotes.get(msg.player.id);
      if (ex) {
        ex.profile = msg.player;
        this.cb.onRemoteProfileChanged?.(msg.player);
      }
      this.emitUi(true);
      return;
    }

    if (msg.type === 'state:batch') {
      for (const s of msg.states) {
        if (s.id === this.playerId) continue;
        const entry = this.remotes.get(s.id);
        if (!entry) continue;
        this.pushBufferedState(entry, s, nowPerf);
      }
      this.emitUi(false);
      return;
    }

    if (msg.type === 'chat:msg') {
      this.chatMessages = [...this.chatMessages.slice(-49), msg.message];
      this.emitUi(true);
      return;
    }

    if (msg.type === 'collision:impulse') {
      if (!this.playerId) return;
      if (msg.collision.aId === this.playerId || msg.collision.bId === this.playerId) {
        this.collisionsServer++;
        this.cb.onCollisionImpulse?.(msg.collision, this.playerId);
      }
    }
  }

  private pushBufferedState(entry: RemoteBufferedCar, state: MpCarState, nowPerf: number): void {
    const last = entry.buffer.length > 0 ? entry.buffer[entry.buffer.length - 1] : null;
    // Пропускаем повторную рассылку одного и того же снимка (исключает паузы и рывки при биении частот)
    if (last && last.state.t === state.t) {
      return;
    }
    entry.latest = state;

    const rawOffset = nowPerf - state.t;
    if (entry.clockOffsetMs === null || Math.abs(rawOffset - entry.clockOffsetMs) > 600) {
      entry.clockOffsetMs = rawOffset;
    } else if (rawOffset < entry.clockOffsetMs) {
      // Пакет пришёл быстрее среднего — подтягиваем базовое смещение, убирая лишнюю задержку
      entry.clockOffsetMs = entry.clockOffsetMs * 0.75 + rawOffset * 0.25;
    } else {
      entry.clockOffsetMs = entry.clockOffsetMs * 0.96 + rawOffset * 0.04;
    }

    let sampleTs = state.t + entry.clockOffsetMs;
    // Гарантируем строгую монотонность меток времени в буфере
    if (last && sampleTs <= last.sampleTs) {
      sampleTs = last.sampleTs + 4;
    }

    entry.buffer.push({ state, recvTs: nowPerf, sampleTs });
    if (entry.buffer.length > 16) {
      entry.buffer.shift();
    }
  }

  private sendRaw(payload: unknown): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const raw = JSON.stringify(payload);
    this.clientBytesTx += raw.length;
    this.ws.send(raw);
    this.tickRateCounters(true);
  }

  private send(msg: ClientToServerMsg): void {
    this.sendRaw(msg);
  }

  private tickRateCounters(isTx: boolean): void {
    const now = performance.now();
    if (isTx) this.txCounter++;
    else this.rxCounter++;
    const elapsed = now - this.rateWindowStart;
    if (elapsed >= 1000) {
      this.txRateHz = Math.round((this.txCounter * 1000) / elapsed);
      this.rxRateHz = Math.round((this.rxCounter * 1000) / elapsed);
      this.txCounter = 0;
      this.rxCounter = 0;
      this.rateWindowStart = now;
    }
  }

  private startPingLoop(): void {
    this.clearPingTimer();
    this.send({ type: 'ping', clientTs: Date.now() });
    this.pingTimer = window.setInterval(() => {
      this.send({ type: 'ping', clientTs: Date.now() });
    }, 4000);
  }

  private clearPingTimer(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private scheduleReconnect(): void {
    if (!this.wantedConnected || this.reconnectTimer !== null) return;
    const delay = Math.min(6000, 1000 * Math.pow(1.6, this.reconnectAttempt));
    this.reconnectAttempt++;
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      if (this.wantedConnected) this.openSocket();
    }, delay);
  }

  private clearTimers(): void {
    this.clearPingTimer();
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private emitUi(force: boolean): void {
    const now = performance.now();
    if (!force && now - this.lastUiEmitAt < 400) return;
    this.lastUiEmitAt = now;
    this.cb.onUiChange?.(this.getUiSnapshot());
  }
}
