import express from 'express';
import http from 'http';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import {
  clampNum,
  MP_CHAT_COOLDOWN_MS,
  MP_CHAT_HISTORY_LIMIT,
  MP_COLLISION_COOLDOWN_MS,
  MP_DEFAULT_ROOM,
  MP_MAX_MSG_BYTES,
  MP_MAX_PLAYERS,
  MP_TICK_HZ,
  MP_VEHICLE_DIMS,
  MP_WS_PATH,
  packCompactState,
  resolveCarPairCollision,
  sanitizeCharacterProfile,
  sanitizeChatText,
  sanitizeColor,
  sanitizeLiveryId,
  sanitizeNickname,
  sanitizeRoomCode,
  sanitizeTuning,
  sanitizeUpgrades,
  sanitizeVehicleId,
  sanitizeWorldMode,
  unpackCompactState,
  type ClientToServerMsg,
  type MpCarState,
  type MpChatMessage,
  type MpCompactState,
  type MpPlayerProfile,
  type MpRoomInfo,
  type MpServerInfoResponse,
  type MpTrafficStats,
  type ServerToClientMsg,
} from './src/shared/multiplayerProtocol';
import type { WorldModeId } from './src/game/worldSchema';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

interface ConnectedPlayer {
  id: string;
  ws: WebSocket;
  roomCode: string | null;
  profile: MpPlayerProfile;
  state: MpCarState | null;
  stateDirty: boolean;
  lastBroadcastAt: number;
  lastStateAt: number;
  lastSeenAt: number;
  msgWindowStart: number;
  msgCount: number;
  profileCount: number;
  lastChatAt: number;
}

interface RoomState {
  code: string;
  worldMode: WorldModeId;
  collisionsEnabled: boolean;
  hostId: string | null;
  players: Map<string, ConnectedPlayer>;
  pairCooldowns: Map<string, number>;
  chatHistory: MpChatMessage[];
}

const playersById = new Map<string, ConnectedPlayer>();
const rooms = new Map<string, RoomState>();
let nextPlayerSeq = 1;
let nextChatSeq = 1;

const serverStartedAt = Date.now();
let serverWsBytesIn = 0;
let serverWsBytesOut = 0;
let serverWsMsgsIn = 0;
let serverWsMsgsOut = 0;

function getServerTraffic(): MpTrafficStats {
  return {
    uptimeSec: Math.max(0, Math.floor((Date.now() - serverStartedAt) / 1000)),
    bytesIn: serverWsBytesIn,
    bytesOut: serverWsBytesOut,
    totalBytes: serverWsBytesIn + serverWsBytesOut,
    msgsIn: serverWsMsgsIn,
    msgsOut: serverWsMsgsOut,
  };
}

function getOrCreateRoom(code: string, worldMode: WorldModeId): RoomState {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      worldMode,
      collisionsEnabled: true,
      hostId: null,
      players: new Map(),
      pairCooldowns: new Map(),
      chatHistory: [],
    };
    rooms.set(code, room);
  }
  return room;
}

function getRoomInfo(room: RoomState): MpRoomInfo {
  const host = room.hostId ? room.players.get(room.hostId) : undefined;
  return {
    code: room.code,
    worldMode: room.worldMode,
    collisionsEnabled: room.collisionsEnabled,
    playerCount: room.players.size,
    maxPlayers: MP_MAX_PLAYERS,
    hostName: host ? host.profile.name : null,
  };
}

function getLanUrls(port: number): string[] {
  const urls: string[] = [];
  try {
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      if (!iface) continue;
      for (const addr of iface) {
        if (addr.family === 'IPv4' && !addr.internal) {
          urls.push(`http://${addr.address}:${port}`);
        }
      }
    }
  } catch {
    // В изолированных контейнерах перечисление интерфейсов может быть ограничено
  }
  return urls;
}

function sendJson(ws: WebSocket, msg: ServerToClientMsg): void {
  if (ws.readyState === WebSocket.OPEN) {
    const payload = JSON.stringify(msg);
    serverWsBytesOut += Buffer.byteLength(payload, 'utf8');
    serverWsMsgsOut++;
    ws.send(payload);
  }
}

function broadcastRoom(room: RoomState, msg: ServerToClientMsg, excludeId?: string): void {
  const payload = JSON.stringify(msg);
  const byteLen = Buffer.byteLength(payload, 'utf8');
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      serverWsBytesOut += byteLen;
      serverWsMsgsOut++;
      p.ws.send(payload);
    }
  }
}

function sanitizeIncomingState(id: string, raw: Record<string, unknown>, prev: MpCarState | null): MpCarState | null {
  const x = clampNum(raw.x, -3000, 25000, NaN);
  const y = clampNum(raw.y, -80, 400, NaN);
  const z = clampNum(raw.z, -3500, 3500, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return prev;

  let qx = clampNum(raw.qx, -1.1, 1.1, 0);
  let qy = clampNum(raw.qy, -1.1, 1.1, 0);
  let qz = clampNum(raw.qz, -1.1, 1.1, 0);
  let qw = clampNum(raw.qw, -1.1, 1.1, 1);
  const qLen = Math.hypot(qx, qy, qz, qw);
  if (qLen < 1e-3) {
    qx = 0; qy = 0; qz = 0; qw = 1;
  } else {
    qx /= qLen; qy /= qLen; qz /= qLen; qw /= qLen;
  }

  let tqx = clampNum(raw.trailerQx, -1.1, 1.1, 0);
  let tqy = clampNum(raw.trailerQy, -1.1, 1.1, 0);
  let tqz = clampNum(raw.trailerQz, -1.1, 1.1, 0);
  let tqw = clampNum(raw.trailerQw, -1.1, 1.1, 1);
  const tqLen = Math.hypot(tqx, tqy, tqz, tqw);
  if (tqLen < 1e-3) {
    tqx = 0; tqy = 0; tqz = 0; tqw = 1;
  } else {
    tqx /= tqLen; tqy /= tqLen; tqz /= tqLen; tqw /= tqLen;
  }

  const lm = clampNum(raw.lightMode, 0, 2, 0);
  const lightMode = (lm >= 2 ? 2 : lm >= 1 ? 1 : 0) as 0 | 1 | 2;

  let wheelSprings: [number, number, number, number] | undefined;
  if (Array.isArray(raw.wheelSprings) && raw.wheelSprings.length === 4) {
    wheelSprings = [
      clampNum(raw.wheelSprings[0], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[1], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[2], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[3], 0, 1.5, 0.35),
    ];
  }

  return {
    id,
    x,
    y,
    z,
    qx,
    qy,
    qz,
    qw,
    vx: clampNum(raw.vx, -90, 90, 0),
    vy: clampNum(raw.vy, -60, 60, 0),
    vz: clampNum(raw.vz, -90, 90, 0),
    angVelY: clampNum(raw.angVelY, -10, 10, 0),
    speedKmh: clampNum(raw.speedKmh, -180, 260, 0),
    steerAngle: clampNum(raw.steerAngle, -1.1, 1.1, 0),
    rpm: clampNum(raw.rpm, 0, 10000, 900),
    gear: Math.round(clampNum(raw.gear, -1, 6, 0)),
    braking: raw.braking === true,
    reversing: raw.reversing === true,
    lightMode,
    chainsEquipped: raw.chainsEquipped === true,
    trailerAttached: raw.trailerAttached === true,
    trailerX: clampNum(raw.trailerX, -3000, 25000, x),
    trailerY: clampNum(raw.trailerY, -80, 400, y),
    trailerZ: clampNum(raw.trailerZ, -3500, 3500, z),
    trailerQx: tqx,
    trailerQy: tqy,
    trailerQz: tqz,
    trailerQw: tqw,
    ...(wheelSprings ? { wheelSprings } : {}),
    t: Date.now(),
  };
}

function removePlayerFromRoom(player: ConnectedPlayer): void {
  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  player.roomCode = null;
  if (!room) return;
  room.players.delete(player.id);

  if (room.players.size === 0) {
    if (room.code !== MP_DEFAULT_ROOM) {
      rooms.delete(room.code);
    } else {
      room.hostId = null;
      room.pairCooldowns.clear();
    }
    return;
  }

  if (room.hostId === player.id) {
    const next = room.players.values().next().value;
    room.hostId = next ? next.id : null;
    for (const p of room.players.values()) {
      p.profile.isHost = p.id === room.hostId;
    }
  }

  broadcastRoom(room, {
    type: 'player:left',
    playerId: player.id,
    hostId: room.hostId,
  });
  broadcastRoom(room, {
    type: 'room:players',
    room: getRoomInfo(room),
    players: Array.from(room.players.values()).map((p) => p.profile),
  });
}

function handleMessage(player: ConnectedPlayer, rawText: string): void {
  const now = Date.now();
  player.lastSeenAt = now;

  // Защита от спама сообщениями по сокету
  if (now - player.msgWindowStart >= 1000) {
    player.msgWindowStart = now;
    player.msgCount = 0;
    player.profileCount = 0;
  }
  player.msgCount++;
  if (player.msgCount > 60) {
    return;
  }

  let parsed: ClientToServerMsg | unknown[];
  try {
    parsed = JSON.parse(rawText) as ClientToServerMsg | unknown[];
  } catch {
    return;
  }

  // Компактный пакет позиции: ["s", MpCompactState]
  if (Array.isArray(parsed) && parsed[0] === 's' && Array.isArray(parsed[1])) {
    if (!player.roomCode) return;
    const nextState = unpackCompactState(player.id, parsed[1], now);
    if (nextState) {
      nextState.t = now;
      player.state = nextState;
      player.stateDirty = true;
      player.lastStateAt = now;
    }
    return;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || typeof parsed.type !== 'string') return;

  if (parsed.type === 'ping') {
    const clientTs = clampNum(parsed.clientTs, 0, Number.MAX_SAFE_INTEGER, now);
    sendJson(player.ws, {
      type: 'pong',
      clientTs,
      serverTs: now,
      serverTraffic: getServerTraffic(),
    });
    return;
  }

  if (parsed.type === 'join') {
    const code = sanitizeRoomCode(parsed.roomCode);
    const reqWorld = sanitizeWorldMode(parsed.worldMode);

    if (player.roomCode) {
      removePlayerFromRoom(player);
    }

    const room = getOrCreateRoom(code, reqWorld);
    if (room.players.size >= MP_MAX_PLAYERS) {
      sendJson(player.ws, {
        type: 'error',
        code: 'room_full',
        message: `Комната заполнена (максимум ${MP_MAX_PLAYERS} игроков).`,
      });
      return;
    }

    const srcProf = parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : {};
    const isHost = room.players.size === 0 || room.hostId === null;
    if (isHost) {
      room.hostId = player.id;
      room.worldMode = reqWorld;
    }

    player.roomCode = code;
    player.profile = {
      id: player.id,
      name: sanitizeNickname((srcProf as Record<string, unknown>).name, `Игрок ${player.id.slice(1)}`),
      vehicleId: sanitizeVehicleId((srcProf as Record<string, unknown>).vehicleId),
      color: sanitizeColor((srcProf as Record<string, unknown>).color),
      livery: sanitizeLiveryId((srcProf as Record<string, unknown>).livery),
      upgrades: sanitizeUpgrades((srcProf as Record<string, unknown>).upgrades),
      tuning: sanitizeTuning((srcProf as Record<string, unknown>).tuning),
      character: sanitizeCharacterProfile((srcProf as Record<string, unknown>).character),
      isHost,
      pingMs: 0,
    };
    player.state = null;
    player.stateDirty = false;
    player.lastBroadcastAt = 0;
    room.players.set(player.id, player);

    const playersList = Array.from(room.players.values()).map((p) => p.profile);
    const statesList = Array.from(room.players.values())
      .map((p) => p.state)
      .filter((s): s is MpCarState => s !== null);

    sendJson(player.ws, {
      type: 'welcome',
      playerId: player.id,
      room: getRoomInfo(room),
      players: playersList,
      states: statesList,
      chatHistory: room.chatHistory,
      serverTs: now,
    });

    broadcastRoom(room, { type: 'player:joined', player: player.profile }, player.id);
    broadcastRoom(room, {
      type: 'room:players',
      room: getRoomInfo(room),
      players: playersList,
    });
    return;
  }

  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  if (!room) return;

  if (parsed.type === 'profile') {
    player.profileCount++;
    if (player.profileCount > 12) return;
    const srcProf = parsed.profile && typeof parsed.profile === 'object' ? parsed.profile : {};
    player.profile = {
      ...player.profile,
      name: sanitizeNickname((srcProf as Record<string, unknown>).name, player.profile.name),
      vehicleId: sanitizeVehicleId((srcProf as Record<string, unknown>).vehicleId),
      color: sanitizeColor((srcProf as Record<string, unknown>).color, player.profile.color),
      livery: sanitizeLiveryId((srcProf as Record<string, unknown>).livery),
      upgrades: sanitizeUpgrades((srcProf as Record<string, unknown>).upgrades),
      tuning: sanitizeTuning((srcProf as Record<string, unknown>).tuning),
      character: sanitizeCharacterProfile((srcProf as Record<string, unknown>).character),
      isHost: room.hostId === player.id,
    };
    broadcastRoom(room, { type: 'player:profile', player: player.profile });
    return;
  }

  if (parsed.type === 'room:settings') {
    // Менять карту и коллизии комнаты может только её хост
    if (room.hostId !== player.id) return;
    if (parsed.worldMode !== undefined) {
      room.worldMode = sanitizeWorldMode(parsed.worldMode);
    }
    if (typeof parsed.collisionsEnabled === 'boolean') {
      room.collisionsEnabled = parsed.collisionsEnabled;
    }
    broadcastRoom(room, {
      type: 'room:players',
      room: getRoomInfo(room),
      players: Array.from(room.players.values()).map((p) => p.profile),
    });
    return;
  }

  if (parsed.type === 'chat') {
    if (now - player.lastChatAt < MP_CHAT_COOLDOWN_MS) return;
    const text = sanitizeChatText(parsed.text);
    if (!text) return;
    player.lastChatAt = now;
    const message: MpChatMessage = {
      id: `m${nextChatSeq++}`,
      playerId: player.id,
      name: player.profile.name,
      color: player.profile.color,
      text,
      ts: now,
    };
    room.chatHistory.push(message);
    if (room.chatHistory.length > MP_CHAT_HISTORY_LIMIT) {
      room.chatHistory.shift();
    }
    broadcastRoom(room, { type: 'chat:msg', message });
    return;
  }

  if (parsed.type === 'collision:report') {
    if (!room.collisionsEnabled || !player.state) return;
    if (typeof parsed.targetId !== 'string' || parsed.targetId === player.id) return;
    const target = room.players.get(parsed.targetId);
    if (!target || !target.state) return;

    const pairKey = player.id < target.id ? `${player.id}:${target.id}` : `${target.id}:${player.id}`;
    const lastCol = room.pairCooldowns.get(pairKey) ?? 0;
    if (now - lastCol < MP_COLLISION_COOLDOWN_MS) return;

    const dimA = MP_VEHICLE_DIMS[player.profile.vehicleId];
    const dimB = MP_VEHICLE_DIMS[target.profile.vehicleId];
    if (Math.abs(player.state.y - target.state.y) > Math.max(dimA.height, dimB.height) * 1.1 + 1.0) {
      return;
    }

    const dx = player.state.x - target.state.x;
    const dz = player.state.z - target.state.z;
    const diagA = Math.hypot(dimA.width * 0.5, dimA.length * 0.5);
    const diagB = Math.hypot(dimB.width * 0.5, dimB.length * 0.5);
    const dist = Math.hypot(dx, dz);
    // Допуск 6 м учитывает буфер интерполяции 135 мс и тикрейт 15 Гц при езде на скорости
    if (dist > diagA + diagB + 6.0) return;

    // Нормаль всегда направлена от B (жертвы) к A (инициатору), защита от подмены знака клиентом
    let nx = clampNum(parsed.nx, -1.5, 1.5, 0);
    let nz = clampNum(parsed.nz, -1.5, 1.5, 0);
    const nLen = Math.hypot(nx, nz);
    if (nLen < 1e-3) {
      if (dist < 1e-3) {
        nx = 1;
        nz = 0;
      } else {
        nx = dx / dist;
        nz = dz / dist;
      }
    } else {
      nx /= nLen;
      nz /= nLen;
    }
    if (dist > 0.05 && nx * dx + nz * dz < 0) {
      nx = -nx;
      nz = -nz;
    }

    const speedA = Math.hypot(player.state.vx, player.state.vz);
    const speedB = Math.hypot(target.state.vx, target.state.vz);
    const serverRelSpeed = Math.max(
      0,
      -((player.state.vx - target.state.vx) * nx + (player.state.vz - target.state.vz) * nz)
    );
    const reportedSpeed = clampNum(parsed.impactSpeed, 0, 30, 0);
    const impactSpeed = Math.min(28, Math.max(serverRelSpeed, reportedSpeed), speedA + speedB + 4);
    const pen = clampNum(parsed.penetration, 0, 1.2, 0.08);
    if (impactSpeed < 0.2 && pen < 0.04) return;

    const invMA = 1 / dimA.massKg;
    const invMB = 1 / dimB.massKg;
    const invMSum = invMA + invMB;
    const restitution = impactSpeed > 3.5 ? 0.36 : 0.16;
    const j = (impactSpeed > 0 ? ((1 + restitution) * impactSpeed) / invMSum : 0);
    const jClamped = Math.min(j, 240000);

    const dvAx = jClamped * invMA * nx;
    const dvAz = jClamped * invMA * nz;
    const dvBx = -jClamped * invMB * nx;
    const dvBz = -jClamped * invMB * nz;
    const pushA = Math.min(0.85, pen * (invMA / invMSum) * 1.05);
    const pushB = Math.min(0.85, pen * (invMB / invMSum) * 1.05);

    room.pairCooldowns.set(pairKey, now);
    broadcastRoom(room, {
      type: 'collision:impulse',
      collision: {
        aId: player.id,
        bId: target.id,
        nx,
        nz,
        dvAx,
        dvAz,
        dYawA: 0,
        dvBx,
        dvBz,
        dYawB: 0,
        pushA,
        pushB,
        impactSpeed,
        t: now,
        reportedBy: player.id,
      },
    });
    return;
  }

  if (parsed.type === 'state') {
    if (!parsed.state || typeof parsed.state !== 'object') return;
    const nextState = sanitizeIncomingState(player.id, parsed.state as unknown as Record<string, unknown>, player.state);
    if (nextState) {
      player.state = nextState;
      player.stateDirty = true;
      player.lastStateAt = now;
    }
  }
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/mp/health', (_req, res) => {
    res.json({
      ok: true,
      players: playersById.size,
      maxPlayers: MP_MAX_PLAYERS,
      rooms: rooms.size,
      traffic: getServerTraffic(),
    });
  });

  app.get('/api/mp/info', (_req, res) => {
    const roomList: MpRoomInfo[] = Array.from(rooms.values())
      .filter((r) => r.players.size > 0 || r.code === MP_DEFAULT_ROOM)
      .map(getRoomInfo)
      .sort((a, b) => {
        if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
        return a.code.localeCompare(b.code);
      });
    const payload: MpServerInfoResponse = {
      maxPlayers: MP_MAX_PLAYERS,
      activePlayers: playersById.size,
      rooms: roomList,
      lanUrls: getLanUrls(PORT),
      port: PORT,
      traffic: getServerTraffic(),
    };
    res.json(payload);
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: MP_WS_PATH,
    maxPayload: MP_MAX_MSG_BYTES,
  });

  wss.on('connection', (ws) => {
    // Жёсткий глобальный лимит сервера: максимум 10 игроков одновременно
    if (playersById.size >= MP_MAX_PLAYERS) {
      sendJson(ws, {
        type: 'error',
        code: 'server_full',
        message: `Сервер заполнен (максимум ${MP_MAX_PLAYERS} игроков).`,
      });
      ws.close(1013, 'server_full');
      return;
    }

    const id = `p${nextPlayerSeq++}`;
    const now = Date.now();
    const player: ConnectedPlayer = {
      id,
      ws,
      roomCode: null,
      profile: {
        id,
        name: `Игрок ${id.slice(1)}`,
        vehicleId: 'zhiguli',
        color: '#b91c1c',
        livery: 'stock',
        upgrades: sanitizeUpgrades({}),
        tuning: sanitizeTuning({}),
        character: sanitizeCharacterProfile({}),
        isHost: false,
        pingMs: 0,
      },
      state: null,
      stateDirty: false,
      lastBroadcastAt: 0,
      lastStateAt: 0,
      lastSeenAt: now,
      msgWindowStart: now,
      msgCount: 0,
      profileCount: 0,
      lastChatAt: 0,
    };
    playersById.set(id, player);

    ws.on('message', (data) => {
      const rawText = data.toString();
      serverWsBytesIn += Buffer.byteLength(rawText, 'utf8');
      serverWsMsgsIn++;
      handleMessage(player, rawText);
    });

    ws.on('close', () => {
      removePlayerFromRoom(player);
      playersById.delete(id);
    });

    ws.on('error', () => {
      removePlayerFromRoom(player);
      playersById.delete(id);
    });
  });

  // 20 Гц рассылка позиций + серверная арбитрация столкновений машин
  setInterval(() => {
    const now = Date.now();

    // Чистим «зависшие» сокеты, если клиент не подаёт признаков жизни > 25 с
    for (const p of Array.from(playersById.values())) {
      if (now - p.lastSeenAt > 25000) {
        try {
          p.ws.terminate();
        } catch {
          // ignore
        }
        removePlayerFromRoom(p);
        playersById.delete(p.id);
      }
    }

    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;
      const activePlayers = Array.from(room.players.values());

      // Собираем только изменившиеся состояния (или heartbeat раз в 3 с для стоящих машин)
      const dirtyEntries: Array<{ id: string; tuple: MpCompactState; player: ConnectedPlayer }> = [];
      for (const p of activePlayers) {
        if (!p.state) continue;
        if (p.stateDirty || now - p.lastBroadcastAt >= 3000) {
          dirtyEntries.push({
            id: p.id,
            tuple: packCompactState(p.state, now - p.state.t),
            player: p,
          });
        }
      }

      if (dirtyEntries.length > 0 && activePlayers.length >= 2) {
        // Не возвращаем игроку его собственное состояние (экономит до 100% при 2 игроках и 1/N при N игроках)
        for (const recipient of activePlayers) {
          if (recipient.ws.readyState !== WebSocket.OPEN) continue;
          const items: Array<[string, MpCompactState]> = [];
          for (const e of dirtyEntries) {
            if (e.id === recipient.id) continue;
            items.push([e.id, e.tuple]);
          }
          if (items.length === 0) continue;
          const payload = JSON.stringify(['b', now, items]);
          serverWsBytesOut += Buffer.byteLength(payload, 'utf8');
          serverWsMsgsOut++;
          recipient.ws.send(payload);
        }
        for (const e of dirtyEntries) {
          e.player.stateDirty = false;
          e.player.lastBroadcastAt = now;
        }
      } else if (dirtyEntries.length > 0) {
        for (const e of dirtyEntries) {
          e.player.stateDirty = false;
          e.player.lastBroadcastAt = now;
        }
      }

      if (room.collisionsEnabled && activePlayers.length >= 2) {
        for (let i = 0; i < activePlayers.length; i++) {
          const pa = activePlayers[i];
          if (!pa.state) continue;
          for (let j = i + 1; j < activePlayers.length; j++) {
            const pb = activePlayers[j];
            if (!pb.state) continue;
            const pairKey = pa.id < pb.id ? `${pa.id}:${pb.id}` : `${pb.id}:${pa.id}`;
            const lastCol = room.pairCooldowns.get(pairKey) ?? 0;
            if (now - lastCol < MP_COLLISION_COOLDOWN_MS) continue;

            const col = resolveCarPairCollision(
              {
                id: pa.id,
                x: pa.state.x,
                y: pa.state.y,
                z: pa.state.z,
                qx: pa.state.qx,
                qy: pa.state.qy,
                qz: pa.state.qz,
                qw: pa.state.qw,
                vx: pa.state.vx,
                vz: pa.state.vz,
                vehicleId: pa.profile.vehicleId,
              },
              {
                id: pb.id,
                x: pb.state.x,
                y: pb.state.y,
                z: pb.state.z,
                qx: pb.state.qx,
                qy: pb.state.qy,
                qz: pb.state.qz,
                qw: pb.state.qw,
                vx: pb.state.vx,
                vz: pb.state.vz,
                vehicleId: pb.profile.vehicleId,
              }
            );

            if (col && (col.impactSpeed > 0.15 || col.penetration > 0.08)) {
              room.pairCooldowns.set(pairKey, now);
              broadcastRoom(room, {
                type: 'collision:impulse',
                collision: {
                  aId: pa.id,
                  bId: pb.id,
                  nx: col.nx,
                  nz: col.nz,
                  dvAx: col.dvAx,
                  dvAz: col.dvAz,
                  dYawA: col.dYawA,
                  dvBx: col.dvBx,
                  dvBz: col.dvBz,
                  dYawB: col.dYawB,
                  pushA: col.pushA,
                  pushB: col.pushB,
                  impactSpeed: col.impactSpeed,
                  t: now,
                },
              });
            }
          }
        }
      }
    }
  }, Math.round(1000 / MP_TICK_HZ));

  // Дефолтная публичная комната создаётся заранее для быстрого входа
  getOrCreateRoom(MP_DEFAULT_ROOM, 'russia_corridor');

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      const indexFile = path.resolve(distDir, 'index.html');
      if (!indexFile.startsWith(distDir + path.sep)) {
        res.status(403).end();
        return;
      }
      res.sendFile(indexFile);
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    const lan = getLanUrls(PORT);
    console.log(`[MP] Сервер запущен на http://localhost:${PORT} (ws: ${MP_WS_PATH}, макс. ${MP_MAX_PLAYERS} игроков)`);
    if (lan.length > 0) {
      console.log(`[MP] Локальная сеть (LAN): ${lan.join(', ')}`);
    }
  });
}

startServer().catch((err) => {
  console.error('[MP] Ошибка запуска сервера:', err);
  process.exit(1);
});
