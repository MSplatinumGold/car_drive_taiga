// server.ts
import express from "express";
import http from "http";
import os from "os";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocket, WebSocketServer } from "ws";

// src/shared/multiplayerProtocol.ts
var MP_MAX_PLAYERS = 10;
var MP_DEFAULT_ROOM = "taiga";
var MP_TICK_HZ = 15;
var MP_WS_PATH = "/ws";
var MP_MAX_MSG_BYTES = 16384;
var MP_COLLISION_COOLDOWN_MS = 110;
var MP_CHAT_MAX_LEN = 160;
var MP_CHAT_COOLDOWN_MS = 550;
var MP_CHAT_HISTORY_LIMIT = 25;
var MP_VALID_VEHICLES = [
  "bicycle",
  "oka",
  "zaz968m",
  "zhiguli",
  "vaz2109",
  "vaz2104",
  "vaz2110",
  "gaz3110",
  "granta",
  "vesta_sw",
  "corolla",
  "mark2",
  "niva",
  "niva_travel",
  "buhanka",
  "uaz469",
  "patriot",
  "pickup",
  "ural4320",
  "kamaz4310",
  "sobol4x4",
  "gazelle_next",
  "transit",
  "sprinter",
  "gaz66",
  "zil130",
  "gazon_next",
  "maz5440",
  "kamaz5490",
  "volvo_fh",
  "scania_r",
  "kraz255b",
  "maz537"
];
var MP_VALID_UPGRADES = [
  "chains",
  "turbo",
  "lift",
  "lightbar",
  "extra_tank",
  "bumper",
  "snorkel",
  "roofbox",
  "studs",
  "heater"
];
var MP_VALID_ENGINE_STAGES = [
  "stock",
  "carb",
  "injector",
  "turbo_sport"
];
var MP_VALID_TIRE_COMPOUNDS = [
  "all_season",
  "summer",
  "winter_studs",
  "semislick"
];
var MP_VALID_DIFF_MODES = [
  "open",
  "lsd",
  "welded"
];
var MP_VALID_HATS = [
  "none",
  "cap",
  "beanie",
  "ushanka"
];
var MP_VALID_ACCESSORIES = [
  "none",
  "scarf",
  "sunglasses",
  "backpack"
];
var MP_VEHICLE_DIMS = {
  bicycle: { length: 1.76, width: 0.56, height: 1.06, massKg: 92 },
  oka: { length: 3.2, width: 1.42, height: 1.32, massKg: 635 },
  zaz968m: { length: 3.76, width: 1.54, height: 1.3, massKg: 840 },
  zhiguli: { length: 4.13, width: 1.62, height: 1.44, massKg: 995 },
  vaz2109: { length: 4.01, width: 1.65, height: 1.3, massKg: 915 },
  vaz2104: { length: 4.12, width: 1.62, height: 1.34, massKg: 1020 },
  vaz2110: { length: 4.27, width: 1.68, height: 1.32, massKg: 1040 },
  gaz3110: { length: 4.87, width: 1.8, height: 1.34, massKg: 1420 },
  granta: { length: 4.27, width: 1.7, height: 1.36, massKg: 1075 },
  vesta_sw: { length: 4.41, width: 1.76, height: 1.4, massKg: 1280 },
  corolla: { length: 4.4, width: 1.75, height: 1.34, massKg: 1215 },
  mark2: { length: 4.75, width: 1.76, height: 1.32, massKg: 1410 },
  niva: { length: 3.74, width: 1.68, height: 1.64, massKg: 1210 },
  niva_travel: { length: 4.1, width: 1.8, height: 1.62, massKg: 1485 },
  buhanka: { length: 4.36, width: 1.94, height: 2.06, massKg: 2150 },
  uaz469: { length: 4.02, width: 1.78, height: 2.01, massKg: 1650 },
  patriot: { length: 4.78, width: 1.9, height: 1.9, massKg: 2125 },
  pickup: { length: 5.26, width: 1.86, height: 1.82, massKg: 2160 },
  ural4320: { length: 7.36, width: 2.5, height: 2.87, massKg: 8050 },
  kamaz4310: { length: 7.65, width: 2.5, height: 3.1, massKg: 8400 },
  sobol4x4: { length: 4.81, width: 2.03, height: 2.24, massKg: 2180 },
  gazelle_next: { length: 5.6, width: 2.08, height: 2.48, massKg: 2420 },
  transit: { length: 5.53, width: 2.06, height: 2.49, massKg: 2290 },
  sprinter: { length: 5.93, width: 2.04, height: 2.62, massKg: 2450 },
  gaz66: { length: 5.8, width: 2.32, height: 2.49, massKg: 3440 },
  zil130: { length: 6.67, width: 2.5, height: 2.4, massKg: 4300 },
  gazon_next: { length: 6.45, width: 2.34, height: 2.52, massKg: 4150 },
  maz5440: { length: 6.1, width: 2.5, height: 3.45, massKg: 7650 },
  kamaz5490: { length: 6.15, width: 2.5, height: 3.55, massKg: 7900 },
  volvo_fh: { length: 6.2, width: 2.52, height: 3.7, massKg: 8200 },
  scania_r: { length: 6.15, width: 2.52, height: 3.65, massKg: 8100 },
  kraz255b: { length: 8.64, width: 2.75, height: 2.94, massKg: 11950 },
  maz537: { length: 8.96, width: 2.88, height: 2.88, massKg: 21600 }
};
function packCompactState(s, ageMs = 0) {
  const cargoCount = Math.max(0, Math.min(15, Math.round(s.cargoCount ?? 0)));
  const hasCargo = cargoCount > 0;
  const flags = (s.braking ? 1 : 0) | (s.reversing ? 2 : 0) | (s.chainsEquipped ? 4 : 0) | (s.trailerAttached ? 8 : 0) | (s.lightMode & 3) << 4 | (hasCargo ? 64 : 0);
  const sp = s.wheelSprings;
  const arr = [
    Math.round(s.x * 100),
    Math.round(s.y * 100),
    Math.round(s.z * 100),
    Math.round(s.qx * 1e3),
    Math.round(s.qy * 1e3),
    Math.round(s.qz * 1e3),
    Math.round(s.qw * 1e3),
    Math.round(s.vx * 10),
    Math.round(s.vy * 10),
    Math.round(s.vz * 10),
    Math.round(s.angVelY * 100),
    Math.round(s.speedKmh),
    Math.round(s.steerAngle * 100),
    Math.round(s.rpm * 0.1),
    Math.round(s.gear),
    flags,
    sp ? Math.round(sp[0] * 1e3) : 330,
    sp ? Math.round(sp[1] * 1e3) : 330,
    sp ? Math.round(sp[2] * 1e3) : 330,
    sp ? Math.round(sp[3] * 1e3) : 330,
    Math.max(0, Math.min(5e3, Math.round(ageMs)))
  ];
  if (s.trailerAttached) {
    arr.push(
      Math.round(s.trailerX * 100),
      Math.round(s.trailerY * 100),
      Math.round(s.trailerZ * 100),
      Math.round(s.trailerQx * 1e3),
      Math.round(s.trailerQy * 1e3),
      Math.round(s.trailerQz * 1e3),
      Math.round(s.trailerQw * 1e3)
    );
  }
  if (hasCargo) {
    const kindBits = Math.max(0, Math.min(7, Math.round(s.cargoKindIdx ?? 0))) << 4;
    arr.push(cargoCount | kindBits);
  }
  return arr;
}
function unpackCompactState(id, arr, serverTs) {
  if (!Array.isArray(arr) || arr.length < 21) return null;
  const x = clampNum(arr[0], -3e5, 25e5, NaN) * 0.01;
  const y = clampNum(arr[1], -8e3, 4e4, NaN) * 0.01;
  const z = clampNum(arr[2], -35e4, 35e4, NaN) * 0.01;
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return null;
  let qx = clampNum(arr[3], -1100, 1100, 0) * 1e-3;
  let qy = clampNum(arr[4], -1100, 1100, 0) * 1e-3;
  let qz = clampNum(arr[5], -1100, 1100, 0) * 1e-3;
  let qw = clampNum(arr[6], -1100, 1100, 1) * 1e-3;
  const qLen = Math.hypot(qx, qy, qz, qw);
  if (qLen < 1e-3) {
    qx = 0;
    qy = 0;
    qz = 0;
    qw = 1;
  } else {
    qx /= qLen;
    qy /= qLen;
    qz /= qLen;
    qw /= qLen;
  }
  const flags = Math.round(clampNum(arr[15], 0, 127, 0));
  const braking = (flags & 1) !== 0;
  const reversing = (flags & 2) !== 0;
  const chainsEquipped = (flags & 4) !== 0;
  const trailerAttached = (flags & 8) !== 0;
  const hasCargo = (flags & 64) !== 0;
  const lmRaw = flags >> 4 & 3;
  const lightMode = lmRaw >= 2 ? 2 : lmRaw >= 1 ? 1 : 0;
  let trailerX = x;
  let trailerY = y;
  let trailerZ = z;
  let trailerQx = 0;
  let trailerQy = 0;
  let trailerQz = 0;
  let trailerQw = 1;
  let cargoIdx = 21;
  if (trailerAttached && arr.length >= 28) {
    trailerX = clampNum(arr[21], -3e5, 25e5, arr[0]) * 0.01;
    trailerY = clampNum(arr[22], -8e3, 4e4, arr[1]) * 0.01;
    trailerZ = clampNum(arr[23], -35e4, 35e4, arr[2]) * 0.01;
    trailerQx = clampNum(arr[24], -1100, 1100, 0) * 1e-3;
    trailerQy = clampNum(arr[25], -1100, 1100, 0) * 1e-3;
    trailerQz = clampNum(arr[26], -1100, 1100, 0) * 1e-3;
    trailerQw = clampNum(arr[27], -1100, 1100, 1) * 1e-3;
    const tqLen = Math.hypot(trailerQx, trailerQy, trailerQz, trailerQw);
    if (tqLen < 1e-3) {
      trailerQx = 0;
      trailerQy = 0;
      trailerQz = 0;
      trailerQw = 1;
    } else {
      trailerQx /= tqLen;
      trailerQy /= tqLen;
      trailerQz /= tqLen;
      trailerQw /= tqLen;
    }
    cargoIdx = 28;
  }
  let cargoCount = 0;
  let cargoKindIdx = 0;
  if (hasCargo && arr.length > cargoIdx) {
    const packedCargo = Math.round(clampNum(arr[cargoIdx], 0, 127, 0));
    cargoCount = packedCargo & 15;
    cargoKindIdx = packedCargo >> 4 & 7;
  }
  const ageMs = clampNum(arr[20], 0, 5e3, 0);
  return {
    id,
    x,
    y,
    z,
    qx,
    qy,
    qz,
    qw,
    vx: clampNum(arr[7], -900, 900, 0) * 0.1,
    vy: clampNum(arr[8], -600, 600, 0) * 0.1,
    vz: clampNum(arr[9], -900, 900, 0) * 0.1,
    angVelY: clampNum(arr[10], -1e3, 1e3, 0) * 0.01,
    speedKmh: clampNum(arr[11], -180, 260, 0),
    steerAngle: clampNum(arr[12], -110, 110, 0) * 0.01,
    rpm: clampNum(arr[13], 0, 1e3, 90) * 10,
    gear: Math.round(clampNum(arr[14], -1, 6, 0)),
    braking,
    reversing,
    lightMode,
    chainsEquipped,
    trailerAttached,
    trailerX,
    trailerY,
    trailerZ,
    trailerQx,
    trailerQy,
    trailerQz,
    trailerQw,
    wheelSprings: [
      clampNum(arr[16], 0, 1500, 330) * 1e-3,
      clampNum(arr[17], 0, 1500, 330) * 1e-3,
      clampNum(arr[18], 0, 1500, 330) * 1e-3,
      clampNum(arr[19], 0, 1500, 330) * 1e-3
    ],
    cargoCount,
    cargoKindIdx,
    t: Math.max(0, serverTs - ageMs)
  };
}
function clampNum(val, min, max, fallback) {
  const n = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}
function sanitizeRoomCode(raw) {
  if (typeof raw !== "string") return MP_DEFAULT_ROOM;
  const cleaned = raw.trim().toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 16);
  return cleaned.length > 0 ? cleaned : MP_DEFAULT_ROOM;
}
function sanitizeNickname(raw, fallback = "\u0412\u043E\u0434\u0438\u0442\u0435\u043B\u044C") {
  if (typeof raw !== "string") return fallback;
  const cleaned = raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 20);
  return cleaned.length > 0 ? cleaned : fallback;
}
function sanitizeChatText(raw) {
  if (typeof raw !== "string") return "";
  return raw.replace(/[\u0000-\u001F\u007F<>]/g, "").replace(/\s+/g, " ").trim().slice(0, MP_CHAT_MAX_LEN);
}
function sanitizeColor(raw, fallback = "#b91c1c") {
  if (typeof raw !== "string") return fallback;
  const c = raw.trim();
  return /^#[0-9a-fA-F]{6}$/.test(c) ? c.toLowerCase() : fallback;
}
function sanitizeHatKind(raw, fallback = "beanie") {
  if (typeof raw === "string" && MP_VALID_HATS.includes(raw)) {
    return raw;
  }
  return fallback;
}
function sanitizeAccessoryKind(raw, fallback = "none") {
  if (typeof raw === "string" && MP_VALID_ACCESSORIES.includes(raw)) {
    return raw;
  }
  return fallback;
}
function sanitizeCharacterProfile(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  return {
    jacketColor: sanitizeColor(src.jacketColor, "#2f5d8a"),
    pantsColor: sanitizeColor(src.pantsColor, "#242c38"),
    bootsColor: sanitizeColor(src.bootsColor, "#181b20"),
    hatKind: sanitizeHatKind(src.hatKind, "beanie"),
    accessoryKind: sanitizeAccessoryKind(src.accessoryKind, "none")
  };
}
function sanitizeLiveryId(raw) {
  return raw === "taxi" || raw === "delivery" || raw === "service" ? raw : "stock";
}
function sanitizeVehicleId(raw) {
  if (typeof raw === "string" && MP_VALID_VEHICLES.includes(raw)) {
    return raw;
  }
  return "zhiguli";
}
function sanitizeWorldMode(raw) {
  return raw === "russia_corridor" ? "russia_corridor" : "polygon_taiga";
}
function sanitizeUpgrades(raw) {
  const out = {};
  const src = raw && typeof raw === "object" ? raw : {};
  for (const key of MP_VALID_UPGRADES) {
    out[key] = src[key] === true;
  }
  return out;
}
function sanitizeTuning(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const engineStage = typeof src.engineStage === "string" && MP_VALID_ENGINE_STAGES.includes(src.engineStage) ? src.engineStage : "stock";
  const tireCompound = typeof src.tireCompound === "string" && MP_VALID_TIRE_COMPOUNDS.includes(src.tireCompound) ? src.tireCompound : "all_season";
  const diffMode = typeof src.diffMode === "string" && MP_VALID_DIFF_MODES.includes(src.diffMode) ? src.diffMode : "open";
  return {
    engineStage,
    tireCompound,
    diffMode,
    rideHeightCm: clampNum(src.rideHeightCm, -7, 8, 0),
    springRateMult: clampNum(src.springRateMult, 0.7, 1.6, 1),
    frontCamberDeg: clampNum(src.frontCamberDeg, -8, 0, -0.5),
    rearCamberDeg: clampNum(src.rearCamberDeg, -5, 0, -0.5),
    steeringLockDeg: clampNum(src.steeringLockDeg, 32, 50, 34),
    brakeBiasFront: clampNum(src.brakeBiasFront, 0.5, 0.78, 0.64),
    finalDriveMult: clampNum(src.finalDriveMult, 0.85, 1.2, 1)
  };
}
function quatForwardXZ(qx, qy, qz, qw) {
  const fx = 2 * (qx * qz + qw * qy);
  const fz = 1 - 2 * (qx * qx + qy * qy);
  const len = Math.hypot(fx, fz);
  if (len < 1e-4) return { fx: 0, fz: 1 };
  return { fx: fx / len, fz: fz / len };
}
function makeObb2D(car, dim) {
  const { fx, fz } = quatForwardXZ(car.qx, car.qy, car.qz, car.qw);
  const rx = fz;
  const rz = -fx;
  return {
    cx: car.x,
    cz: car.z,
    fx,
    fz,
    rx,
    rz,
    hx: dim.width * 0.5,
    hz: dim.length * 0.5
  };
}
function supportTangentRange(box, dirX, dirZ, tanX, tanZ) {
  let maxN = -Infinity;
  const cornersN = [];
  const cornersT = [];
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      const px = box.cx + box.fx * sz * box.hz + box.rx * sx * box.hx;
      const pz = box.cz + box.fz * sz * box.hz + box.rz * sx * box.hx;
      const pn = px * dirX + pz * dirZ;
      const pt = px * tanX + pz * tanZ;
      cornersN.push(pn);
      cornersT.push(pt);
      if (pn > maxN) maxN = pn;
    }
  }
  let minT = Infinity;
  let maxT = -Infinity;
  let sumN = 0;
  let sumT = 0;
  let count = 0;
  for (let i = 0; i < 4; i++) {
    if (maxN - cornersN[i] <= 0.16) {
      sumN += cornersN[i];
      sumT += cornersT[i];
      if (cornersT[i] < minT) minT = cornersT[i];
      if (cornersT[i] > maxT) maxT = cornersT[i];
      count++;
    }
  }
  return {
    avgN: count > 0 ? sumN / count : maxN,
    minT,
    maxT,
    avgT: count > 0 ? sumT / count : (cornersT[0] + cornersT[1] + cornersT[2] + cornersT[3]) * 0.25
  };
}
function resolveCarPairCollision(a, b) {
  const dimA = MP_VEHICLE_DIMS[a.vehicleId];
  const dimB = MP_VEHICLE_DIMS[b.vehicleId];
  if (Math.abs(a.y - b.y) > Math.max(dimA.height, dimB.height) * 0.95 + 0.4) {
    return null;
  }
  const diagA = Math.hypot(dimA.width * 0.5, dimA.length * 0.5);
  const diagB = Math.hypot(dimB.width * 0.5, dimB.length * 0.5);
  const cdx = a.x - b.x;
  const cdz = a.z - b.z;
  const maxBroad = diagA + diagB + 0.05;
  if (cdx * cdx + cdz * cdz > maxBroad * maxBroad) return null;
  const obbA = makeObb2D(a, dimA);
  const obbB = makeObb2D(b, dimB);
  const axesX = [obbA.fx, obbA.rx, obbB.fx, obbB.rx];
  const axesZ = [obbA.fz, obbA.rz, obbB.fz, obbB.rz];
  let minPen = Infinity;
  let bestNx = 1;
  let bestNz = 0;
  for (let i = 0; i < 4; i++) {
    const ax = axesX[i];
    const az = axesZ[i];
    const radA = obbA.hz * Math.abs(obbA.fx * ax + obbA.fz * az) + obbA.hx * Math.abs(obbA.rx * ax + obbA.rz * az);
    const radB = obbB.hz * Math.abs(obbB.fx * ax + obbB.fz * az) + obbB.hx * Math.abs(obbB.rx * ax + obbB.rz * az);
    const dist = cdx * ax + cdz * az;
    const pen = radA + radB - Math.abs(dist);
    if (pen <= 0) return null;
    if (pen < minPen) {
      minPen = pen;
      if (dist >= 0) {
        bestNx = ax;
        bestNz = az;
      } else {
        bestNx = -ax;
        bestNz = -az;
      }
    }
  }
  if (minPen <= 5e-3 || !Number.isFinite(minPen)) return null;
  const tx = -bestNz;
  const tz = bestNx;
  const supA = supportTangentRange(obbA, -bestNx, -bestNz, tx, tz);
  const supB = supportTangentRange(obbB, bestNx, bestNz, tx, tz);
  const ovMinT = Math.max(supA.minT, supB.minT);
  const ovMaxT = Math.min(supA.maxT, supB.maxT);
  const contactT = ovMaxT >= ovMinT ? (ovMinT + ovMaxT) * 0.5 : (supA.avgT + supB.avgT) * 0.5;
  const contactN = (-supA.avgN + supB.avgN) * 0.5;
  const contactX = bestNx * contactN + tx * contactT;
  const contactZ = bestNz * contactN + tz * contactT;
  const invMA = 1 / dimA.massKg;
  const invMB = 1 / dimB.massKg;
  const invMSum = invMA + invMB;
  const pushA = Math.min(0.85, minPen * (invMA / invMSum) * 1.05);
  const pushB = Math.min(0.85, minPen * (invMB / invMSum) * 1.05);
  const rvx = a.vx - b.vx;
  const rvz = a.vz - b.vz;
  const vn = rvx * bestNx + rvz * bestNz;
  let dvAx = 0;
  let dvAz = 0;
  let dYawA = 0;
  let dvBx = 0;
  let dvBz = 0;
  let dYawB = 0;
  let impactSpeed = 0;
  if (vn < 0) {
    impactSpeed = -vn;
    const restitution = impactSpeed > 3.5 ? 0.36 : 0.12;
    const j = -(1 + restitution) * vn / invMSum;
    const jClamped = Math.min(j, 24e4);
    dvAx = jClamped * invMA * bestNx;
    dvAz = jClamped * invMA * bestNz;
    dvBx = -jClamped * invMB * bestNx;
    dvBz = -jClamped * invMB * bestNz;
    const vt = rvx * tx + rvz * tz;
    const jt = -vt / invMSum * 0.18;
    dvAx += jt * invMA * tx;
    dvAz += jt * invMA * tz;
    dvBx -= jt * invMB * tx;
    dvBz -= jt * invMB * tz;
    const inertiaA = Math.max(800, dimA.massKg * (dimA.length * dimA.length + dimA.width * dimA.width) * 0.1);
    const inertiaB = Math.max(800, dimB.massKg * (dimB.length * dimB.length + dimB.width * dimB.width) * 0.1);
    const rAx = contactX - a.x;
    const rAz = contactZ - a.z;
    const rBx = contactX - b.x;
    const rBz = contactZ - b.z;
    const torqueA = rAz * (jClamped * bestNx) - rAx * (jClamped * bestNz);
    const torqueB = rBz * (-jClamped * bestNx) - rBx * (-jClamped * bestNz);
    dYawA = Math.max(-2.6, Math.min(2.6, torqueA / inertiaA * 0.45));
    dYawB = Math.max(-2.6, Math.min(2.6, torqueB / inertiaB * 0.45));
  }
  return {
    hit: true,
    nx: bestNx,
    nz: bestNz,
    dvAx,
    dvAz,
    dYawA,
    dvBx,
    dvBz,
    dYawB,
    pushA,
    pushB,
    penetration: minPen,
    impactSpeed
  };
}

// server.ts
var __filename = fileURLToPath(import.meta.url);
var __dirname = path.dirname(__filename);
var PORT = Number(process.env.PORT) || 3e3;
var IS_PROD = process.env.NODE_ENV === "production";
var playersById = /* @__PURE__ */ new Map();
var rooms = /* @__PURE__ */ new Map();
var nextPlayerSeq = 1;
var nextChatSeq = 1;
var serverStartedAt = Date.now();
var serverWsBytesIn = 0;
var serverWsBytesOut = 0;
var serverWsMsgsIn = 0;
var serverWsMsgsOut = 0;
function getServerTraffic() {
  return {
    uptimeSec: Math.max(0, Math.floor((Date.now() - serverStartedAt) / 1e3)),
    bytesIn: serverWsBytesIn,
    bytesOut: serverWsBytesOut,
    totalBytes: serverWsBytesIn + serverWsBytesOut,
    msgsIn: serverWsMsgsIn,
    msgsOut: serverWsMsgsOut
  };
}
function getOrCreateRoom(code, worldMode) {
  let room = rooms.get(code);
  if (!room) {
    room = {
      code,
      worldMode,
      collisionsEnabled: true,
      hostId: null,
      players: /* @__PURE__ */ new Map(),
      pairCooldowns: /* @__PURE__ */ new Map(),
      chatHistory: []
    };
    rooms.set(code, room);
  }
  return room;
}
function getRoomInfo(room) {
  const host = room.hostId ? room.players.get(room.hostId) : void 0;
  return {
    code: room.code,
    worldMode: room.worldMode,
    collisionsEnabled: room.collisionsEnabled,
    playerCount: room.players.size,
    maxPlayers: MP_MAX_PLAYERS,
    hostName: host ? host.profile.name : null
  };
}
function getLanUrls(port) {
  const urls = [];
  try {
    const nets = os.networkInterfaces();
    for (const iface of Object.values(nets)) {
      if (!iface) continue;
      for (const addr of iface) {
        if (addr.family === "IPv4" && !addr.internal) {
          urls.push(`http://${addr.address}:${port}`);
        }
      }
    }
  } catch {
  }
  return urls;
}
function sendJson(ws, msg) {
  if (ws.readyState === WebSocket.OPEN) {
    const payload = JSON.stringify(msg);
    serverWsBytesOut += Buffer.byteLength(payload, "utf8");
    serverWsMsgsOut++;
    ws.send(payload);
  }
}
function broadcastRoom(room, msg, excludeId) {
  const payload = JSON.stringify(msg);
  const byteLen = Buffer.byteLength(payload, "utf8");
  for (const p of room.players.values()) {
    if (excludeId && p.id === excludeId) continue;
    if (p.ws.readyState === WebSocket.OPEN) {
      serverWsBytesOut += byteLen;
      serverWsMsgsOut++;
      p.ws.send(payload);
    }
  }
}
function sanitizeIncomingState(id, raw, prev) {
  const x = clampNum(raw.x, -3e3, 25e3, NaN);
  const y = clampNum(raw.y, -80, 400, NaN);
  const z = clampNum(raw.z, -3500, 3500, NaN);
  if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) return prev;
  let qx = clampNum(raw.qx, -1.1, 1.1, 0);
  let qy = clampNum(raw.qy, -1.1, 1.1, 0);
  let qz = clampNum(raw.qz, -1.1, 1.1, 0);
  let qw = clampNum(raw.qw, -1.1, 1.1, 1);
  const qLen = Math.hypot(qx, qy, qz, qw);
  if (qLen < 1e-3) {
    qx = 0;
    qy = 0;
    qz = 0;
    qw = 1;
  } else {
    qx /= qLen;
    qy /= qLen;
    qz /= qLen;
    qw /= qLen;
  }
  let tqx = clampNum(raw.trailerQx, -1.1, 1.1, 0);
  let tqy = clampNum(raw.trailerQy, -1.1, 1.1, 0);
  let tqz = clampNum(raw.trailerQz, -1.1, 1.1, 0);
  let tqw = clampNum(raw.trailerQw, -1.1, 1.1, 1);
  const tqLen = Math.hypot(tqx, tqy, tqz, tqw);
  if (tqLen < 1e-3) {
    tqx = 0;
    tqy = 0;
    tqz = 0;
    tqw = 1;
  } else {
    tqx /= tqLen;
    tqy /= tqLen;
    tqz /= tqLen;
    tqw /= tqLen;
  }
  const lm = clampNum(raw.lightMode, 0, 2, 0);
  const lightMode = lm >= 2 ? 2 : lm >= 1 ? 1 : 0;
  let wheelSprings;
  if (Array.isArray(raw.wheelSprings) && raw.wheelSprings.length === 4) {
    wheelSprings = [
      clampNum(raw.wheelSprings[0], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[1], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[2], 0, 1.5, 0.35),
      clampNum(raw.wheelSprings[3], 0, 1.5, 0.35)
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
    rpm: clampNum(raw.rpm, 0, 1e4, 900),
    gear: Math.round(clampNum(raw.gear, -1, 6, 0)),
    braking: raw.braking === true,
    reversing: raw.reversing === true,
    lightMode,
    chainsEquipped: raw.chainsEquipped === true,
    trailerAttached: raw.trailerAttached === true,
    trailerX: clampNum(raw.trailerX, -3e3, 25e3, x),
    trailerY: clampNum(raw.trailerY, -80, 400, y),
    trailerZ: clampNum(raw.trailerZ, -3500, 3500, z),
    trailerQx: tqx,
    trailerQy: tqy,
    trailerQz: tqz,
    trailerQw: tqw,
    ...wheelSprings ? { wheelSprings } : {},
    t: Date.now()
  };
}
function removePlayerFromRoom(player) {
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
    type: "player:left",
    playerId: player.id,
    hostId: room.hostId
  });
  broadcastRoom(room, {
    type: "room:players",
    room: getRoomInfo(room),
    players: Array.from(room.players.values()).map((p) => p.profile)
  });
}
function handleMessage(player, rawText) {
  const now = Date.now();
  player.lastSeenAt = now;
  if (now - player.msgWindowStart >= 1e3) {
    player.msgWindowStart = now;
    player.msgCount = 0;
    player.profileCount = 0;
  }
  player.msgCount++;
  if (player.msgCount > 60) {
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return;
  }
  if (Array.isArray(parsed) && parsed[0] === "s" && Array.isArray(parsed[1])) {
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
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) || typeof parsed.type !== "string") return;
  if (parsed.type === "ping") {
    const clientTs = clampNum(parsed.clientTs, 0, Number.MAX_SAFE_INTEGER, now);
    sendJson(player.ws, {
      type: "pong",
      clientTs,
      serverTs: now,
      serverTraffic: getServerTraffic()
    });
    return;
  }
  if (parsed.type === "join") {
    const code = sanitizeRoomCode(parsed.roomCode);
    const reqWorld = sanitizeWorldMode(parsed.worldMode);
    if (player.roomCode) {
      removePlayerFromRoom(player);
    }
    const room2 = getOrCreateRoom(code, reqWorld);
    if (room2.players.size >= MP_MAX_PLAYERS) {
      sendJson(player.ws, {
        type: "error",
        code: "room_full",
        message: `\u041A\u043E\u043C\u043D\u0430\u0442\u0430 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D\u0430 (\u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C ${MP_MAX_PLAYERS} \u0438\u0433\u0440\u043E\u043A\u043E\u0432).`
      });
      return;
    }
    const srcProf = parsed.profile && typeof parsed.profile === "object" ? parsed.profile : {};
    const isHost = room2.players.size === 0 || room2.hostId === null;
    if (isHost) {
      room2.hostId = player.id;
      room2.worldMode = reqWorld;
    }
    player.roomCode = code;
    player.profile = {
      id: player.id,
      name: sanitizeNickname(srcProf.name, `\u0418\u0433\u0440\u043E\u043A ${player.id.slice(1)}`),
      vehicleId: sanitizeVehicleId(srcProf.vehicleId),
      color: sanitizeColor(srcProf.color),
      livery: sanitizeLiveryId(srcProf.livery),
      upgrades: sanitizeUpgrades(srcProf.upgrades),
      tuning: sanitizeTuning(srcProf.tuning),
      character: sanitizeCharacterProfile(srcProf.character),
      isHost,
      pingMs: 0
    };
    player.state = null;
    player.stateDirty = false;
    player.lastBroadcastAt = 0;
    room2.players.set(player.id, player);
    const playersList = Array.from(room2.players.values()).map((p) => p.profile);
    const statesList = Array.from(room2.players.values()).map((p) => p.state).filter((s) => s !== null);
    sendJson(player.ws, {
      type: "welcome",
      playerId: player.id,
      room: getRoomInfo(room2),
      players: playersList,
      states: statesList,
      chatHistory: room2.chatHistory,
      serverTs: now
    });
    broadcastRoom(room2, { type: "player:joined", player: player.profile }, player.id);
    broadcastRoom(room2, {
      type: "room:players",
      room: getRoomInfo(room2),
      players: playersList
    });
    return;
  }
  if (!player.roomCode) return;
  const room = rooms.get(player.roomCode);
  if (!room) return;
  if (parsed.type === "profile") {
    player.profileCount++;
    if (player.profileCount > 12) return;
    const srcProf = parsed.profile && typeof parsed.profile === "object" ? parsed.profile : {};
    player.profile = {
      ...player.profile,
      name: sanitizeNickname(srcProf.name, player.profile.name),
      vehicleId: sanitizeVehicleId(srcProf.vehicleId),
      color: sanitizeColor(srcProf.color, player.profile.color),
      livery: sanitizeLiveryId(srcProf.livery),
      upgrades: sanitizeUpgrades(srcProf.upgrades),
      tuning: sanitizeTuning(srcProf.tuning),
      character: sanitizeCharacterProfile(srcProf.character),
      isHost: room.hostId === player.id
    };
    broadcastRoom(room, { type: "player:profile", player: player.profile });
    return;
  }
  if (parsed.type === "room:settings") {
    if (room.hostId !== player.id) return;
    if (parsed.worldMode !== void 0) {
      room.worldMode = sanitizeWorldMode(parsed.worldMode);
    }
    if (typeof parsed.collisionsEnabled === "boolean") {
      room.collisionsEnabled = parsed.collisionsEnabled;
    }
    broadcastRoom(room, {
      type: "room:players",
      room: getRoomInfo(room),
      players: Array.from(room.players.values()).map((p) => p.profile)
    });
    return;
  }
  if (parsed.type === "chat") {
    if (now - player.lastChatAt < MP_CHAT_COOLDOWN_MS) return;
    const text = sanitizeChatText(parsed.text);
    if (!text) return;
    player.lastChatAt = now;
    const message = {
      id: `m${nextChatSeq++}`,
      playerId: player.id,
      name: player.profile.name,
      color: player.profile.color,
      text,
      ts: now
    };
    room.chatHistory.push(message);
    if (room.chatHistory.length > MP_CHAT_HISTORY_LIMIT) {
      room.chatHistory.shift();
    }
    broadcastRoom(room, { type: "chat:msg", message });
    return;
  }
  if (parsed.type === "collision:report") {
    if (!room.collisionsEnabled || !player.state) return;
    if (typeof parsed.targetId !== "string" || parsed.targetId === player.id) return;
    const target = room.players.get(parsed.targetId);
    if (!target || !target.state) return;
    const pairKey = player.id < target.id ? `${player.id}:${target.id}` : `${target.id}:${player.id}`;
    const lastCol = room.pairCooldowns.get(pairKey) ?? 0;
    if (now - lastCol < MP_COLLISION_COOLDOWN_MS) return;
    const dimA = MP_VEHICLE_DIMS[player.profile.vehicleId];
    const dimB = MP_VEHICLE_DIMS[target.profile.vehicleId];
    if (Math.abs(player.state.y - target.state.y) > Math.max(dimA.height, dimB.height) * 1.1 + 1) {
      return;
    }
    const dx = player.state.x - target.state.x;
    const dz = player.state.z - target.state.z;
    const diagA = Math.hypot(dimA.width * 0.5, dimA.length * 0.5);
    const diagB = Math.hypot(dimB.width * 0.5, dimB.length * 0.5);
    const dist = Math.hypot(dx, dz);
    if (dist > diagA + diagB + 6) return;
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
    const j = impactSpeed > 0 ? (1 + restitution) * impactSpeed / invMSum : 0;
    const jClamped = Math.min(j, 24e4);
    const dvAx = jClamped * invMA * nx;
    const dvAz = jClamped * invMA * nz;
    const dvBx = -jClamped * invMB * nx;
    const dvBz = -jClamped * invMB * nz;
    const pushA = Math.min(0.85, pen * (invMA / invMSum) * 1.05);
    const pushB = Math.min(0.85, pen * (invMB / invMSum) * 1.05);
    room.pairCooldowns.set(pairKey, now);
    broadcastRoom(room, {
      type: "collision:impulse",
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
        reportedBy: player.id
      }
    });
    return;
  }
  if (parsed.type === "state") {
    if (!parsed.state || typeof parsed.state !== "object") return;
    const nextState = sanitizeIncomingState(player.id, parsed.state, player.state);
    if (nextState) {
      player.state = nextState;
      player.stateDirty = true;
      player.lastStateAt = now;
    }
  }
}
async function startServer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));
  app.get("/api/mp/health", (_req, res) => {
    res.json({
      ok: true,
      players: playersById.size,
      maxPlayers: MP_MAX_PLAYERS,
      rooms: rooms.size,
      traffic: getServerTraffic()
    });
  });
  app.get("/api/mp/info", (_req, res) => {
    const roomList = Array.from(rooms.values()).filter((r) => r.players.size > 0 || r.code === MP_DEFAULT_ROOM).map(getRoomInfo).sort((a, b) => {
      if (b.playerCount !== a.playerCount) return b.playerCount - a.playerCount;
      return a.code.localeCompare(b.code);
    });
    const payload = {
      maxPlayers: MP_MAX_PLAYERS,
      activePlayers: playersById.size,
      rooms: roomList,
      lanUrls: getLanUrls(PORT),
      port: PORT,
      traffic: getServerTraffic()
    };
    res.json(payload);
  });
  const server = http.createServer(app);
  const wss = new WebSocketServer({
    server,
    path: MP_WS_PATH,
    maxPayload: MP_MAX_MSG_BYTES
  });
  wss.on("connection", (ws) => {
    if (playersById.size >= MP_MAX_PLAYERS) {
      sendJson(ws, {
        type: "error",
        code: "server_full",
        message: `\u0421\u0435\u0440\u0432\u0435\u0440 \u0437\u0430\u043F\u043E\u043B\u043D\u0435\u043D (\u043C\u0430\u043A\u0441\u0438\u043C\u0443\u043C ${MP_MAX_PLAYERS} \u0438\u0433\u0440\u043E\u043A\u043E\u0432).`
      });
      ws.close(1013, "server_full");
      return;
    }
    const id = `p${nextPlayerSeq++}`;
    const now = Date.now();
    const player = {
      id,
      ws,
      roomCode: null,
      profile: {
        id,
        name: `\u0418\u0433\u0440\u043E\u043A ${id.slice(1)}`,
        vehicleId: "zhiguli",
        color: "#b91c1c",
        livery: "stock",
        upgrades: sanitizeUpgrades({}),
        tuning: sanitizeTuning({}),
        character: sanitizeCharacterProfile({}),
        isHost: false,
        pingMs: 0
      },
      state: null,
      stateDirty: false,
      lastBroadcastAt: 0,
      lastStateAt: 0,
      lastSeenAt: now,
      msgWindowStart: now,
      msgCount: 0,
      profileCount: 0,
      lastChatAt: 0
    };
    playersById.set(id, player);
    ws.on("message", (data) => {
      const rawText = data.toString();
      serverWsBytesIn += Buffer.byteLength(rawText, "utf8");
      serverWsMsgsIn++;
      handleMessage(player, rawText);
    });
    ws.on("close", () => {
      removePlayerFromRoom(player);
      playersById.delete(id);
    });
    ws.on("error", () => {
      removePlayerFromRoom(player);
      playersById.delete(id);
    });
  });
  setInterval(() => {
    const now = Date.now();
    for (const p of Array.from(playersById.values())) {
      if (now - p.lastSeenAt > 25e3) {
        try {
          p.ws.terminate();
        } catch {
        }
        removePlayerFromRoom(p);
        playersById.delete(p.id);
      }
    }
    for (const room of rooms.values()) {
      if (room.players.size === 0) continue;
      const activePlayers = Array.from(room.players.values());
      const dirtyEntries = [];
      for (const p of activePlayers) {
        if (!p.state) continue;
        if (p.stateDirty || now - p.lastBroadcastAt >= 3e3) {
          dirtyEntries.push({
            id: p.id,
            tuple: packCompactState(p.state, now - p.state.t),
            player: p
          });
        }
      }
      if (dirtyEntries.length > 0 && activePlayers.length >= 2) {
        for (const recipient of activePlayers) {
          if (recipient.ws.readyState !== WebSocket.OPEN) continue;
          const items = [];
          for (const e of dirtyEntries) {
            if (e.id === recipient.id) continue;
            items.push([e.id, e.tuple]);
          }
          if (items.length === 0) continue;
          const payload = JSON.stringify(["b", now, items]);
          serverWsBytesOut += Buffer.byteLength(payload, "utf8");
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
                vehicleId: pa.profile.vehicleId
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
                vehicleId: pb.profile.vehicleId
              }
            );
            if (col && (col.impactSpeed > 0.15 || col.penetration > 0.08)) {
              room.pairCooldowns.set(pairKey, now);
              broadcastRoom(room, {
                type: "collision:impulse",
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
                  t: now
                }
              });
            }
          }
        }
      }
    }
  }, Math.round(1e3 / MP_TICK_HZ));
  getOrCreateRoom(MP_DEFAULT_ROOM, "russia_corridor");
  if (!IS_PROD) {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get(/^(?!\/api\/|\/ws).*/, (_req, res) => {
      const indexFile = path.resolve(distDir, "index.html");
      if (!indexFile.startsWith(distDir + path.sep)) {
        res.status(403).end();
        return;
      }
      res.sendFile(indexFile);
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    const lan = getLanUrls(PORT);
    console.log(`[MP] \u0421\u0435\u0440\u0432\u0435\u0440 \u0437\u0430\u043F\u0443\u0449\u0435\u043D \u043D\u0430 http://localhost:${PORT} (ws: ${MP_WS_PATH}, \u043C\u0430\u043A\u0441. ${MP_MAX_PLAYERS} \u0438\u0433\u0440\u043E\u043A\u043E\u0432)`);
    if (lan.length > 0) {
      console.log(`[MP] \u041B\u043E\u043A\u0430\u043B\u044C\u043D\u0430\u044F \u0441\u0435\u0442\u044C (LAN): ${lan.join(", ")}`);
    }
  });
}
startServer().catch((err) => {
  console.error("[MP] \u041E\u0448\u0438\u0431\u043A\u0430 \u0437\u0430\u043F\u0443\u0441\u043A\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0430:", err);
  process.exit(1);
});
