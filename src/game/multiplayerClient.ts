import {
  MP_DEFAULT_ROOM,
  MP_MAX_PLAYERS,
  MP_WS_PATH,
  sanitizeNickname,
  sanitizeRoomCode,
  type ClientToServerMsg,
  type MpCarState,
  type MpCollisionPayload,
  type MpPlayerProfile,
  type MpRoomInfo,
  type MpServerInfoResponse,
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
}

export interface MpUiSnapshot extends MpNetworkMetrics {
  players: MpPlayerProfile[];
  room: MpRoomInfo | null;
  rooms: MpRoomInfo[];
  lanUrls: string[];
  serverActivePlayers: number;
}

export interface RemoteBufferedCar {
  profile: MpPlayerProfile;
  /** Последний снимок состояния (используется для коллизий и мёртвого счисления) */
  latest: MpCarState | null;
  /** Интерполированный буфер для плавного 60/120/180 FPS рендера */
  buffer: Array<{ state: MpCarState; recvTs: number }>;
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
  private lastSendAt = 0;
  private lastUiEmitAt = 0;

  private lanUrls: string[] = [];
  private serverActivePlayers = 0;
  private serverRooms: MpRoomInfo[] = [];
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

  public maybeSendState(state: Omit<MpCarState, 'id'>, isMoving: boolean): void {
    if (!this.isConnected()) return;
    const now = performance.now();
    // В движении 20 Гц, на стоянке 4 Гц (экономит трафик и батарею на телефоне)
    const minInterval = isMoving ? 48 : 240;
    if (now - this.lastSendAt < minInterval) return;
    this.lastSendAt = now;
    this.send({ type: 'state', state });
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
      this.tickRateCounters(false);
      let msg: ServerToClientMsg;
      try {
        msg = JSON.parse(String(ev.data)) as ServerToClientMsg;
      } catch {
        return;
      }
      this.handleMessage(msg);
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
          this.remotes.set(p.id, { profile: p, latest: null, buffer: [] });
        }
      }
      for (const s of msg.states) {
        if (s.id === this.playerId) continue;
        const entry = this.remotes.get(s.id);
        if (entry) {
          entry.latest = s;
          entry.buffer.push({ state: s, recvTs: nowPerf });
        }
      }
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
            this.remotes.set(p.id, { profile: p, latest: null, buffer: [] });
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
        this.remotes.set(msg.player.id, { profile: msg.player, latest: null, buffer: [] });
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
        entry.latest = s;
        entry.buffer.push({ state: s, recvTs: nowPerf });
        if (entry.buffer.length > 8) {
          entry.buffer.shift();
        }
      }
      this.emitUi(false);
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

  private send(msg: ClientToServerMsg): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    this.ws.send(JSON.stringify(msg));
    this.tickRateCounters(true);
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
    }, 2000);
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
