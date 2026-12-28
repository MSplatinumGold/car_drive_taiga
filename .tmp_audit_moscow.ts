// Minimal DOM canvas stub for headless procedural texture generation
const makeCtx = () => ({
  fillStyle: '', strokeStyle: '', lineWidth: 1, font: '', textAlign: 'left', textBaseline: 'top',
  globalAlpha: 1, shadowColor: '', shadowBlur: 0,
  fillRect() {}, clearRect() {}, strokeRect() {}, beginPath() {}, closePath() {},
  moveTo() {}, lineTo() {}, arc() {}, fill() {}, stroke() {}, save() {}, restore() {},
  translate() {}, rotate() {}, scale() {}, setLineDash() {}, roundRect() {},
  fillText() {}, strokeText() {}, measureText: (t: string) => ({ width: t.length * 8 }),
  createLinearGradient: () => ({ addColorStop() {} }),
  createRadialGradient: () => ({ addColorStop() {} }),
  drawImage() {},
});
(globalThis as any).document = {
  createElement: () => ({ width: 512, height: 512, getContext: () => makeCtx() }),
};

import * as THREE from 'three';
import { CorridorWorld } from './src/game/corridorWorld';
import { CorridorCitiesSystem } from './src/game/corridorCities';
import { CORRIDOR_WORLD_DEF } from './src/game/worldSchema';
import { PROPERTY_CATALOG } from './src/game/properties';
import { BUSINESS_CATALOG } from './src/game/company';

const t0 = performance.now();
const world = new CorridorWorld(CORRIDOR_WORLD_DEF);
const tWorld = performance.now() - t0;

const scene = new THREE.Scene();
const t1 = performance.now();
const cities = new CorridorCitiesSystem(scene, world);
const tCities = performance.now() - t1;

// Count scene stats
let meshCount = 0;
let instancedCount = 0;
let totalInstances = 0;
const badSpheres: string[] = [];
const nanMatrices: string[] = [];
const mat = new THREE.Matrix4();

scene.traverse((obj) => {
  if ((obj as THREE.Mesh).isMesh) {
    meshCount++;
    const m = obj as THREE.Mesh;
    const bs = m.geometry.boundingSphere;
    if (bs && (!Number.isFinite(bs.radius) || Number.isNaN(bs.center.x))) {
      badSpheres.push(m.name || m.type);
    }
    if ((obj as THREE.InstancedMesh).isInstancedMesh) {
      instancedCount++;
      const im = obj as THREE.InstancedMesh;
      totalInstances += im.count;
      if (!im.boundingSphere) {
        // check if geometry has it
        if (!im.geometry.boundingSphere) {
          im.computeBoundingSphere();
          if (!Number.isFinite(im.boundingSphere!.radius)) {
            badSpheres.push(`IM:${im.name || 'unnamed'}`);
          }
        }
      } else if (!Number.isFinite(im.boundingSphere.radius) || Number.isNaN(im.boundingSphere.center.x)) {
        badSpheres.push(`IM:${im.name || 'unnamed'}`);
      }
      for (let i = 0; i < im.count; i++) {
        im.getMatrixAt(i, mat);
        if (mat.elements.some((e) => !Number.isFinite(e))) {
          nanMatrices.push(`IM:${im.name || 'unnamed'}[${i}]`);
          break;
        }
      }
    }
  }
});

// Check Moscow landmarks against river and roads
const msk = CORRIDOR_WORLD_DEF.cities.find((c) => c.id === 'moscow')!;
const checkPoint = (label: string, lx: number, lz: number, rad = 0) => {
  const wx = msk.centerX + lx;
  const wz = msk.centerZ + lz;
  const surf = world.sampleWorldSurface(wx, wz);
  const wfac = world.waterFactorWorld(wx, wz);
  const rdist = world.sampleRoadDistance(wx, wz);
  const onBridge = world.isOnBridgeWorld(wx, wz);
  const pts: Array<[number, number]> = [[0, 0]];
  if (rad > 0) {
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      pts.push([Math.cos(a) * rad, Math.sin(a) * rad]);
    }
    pts.push([rad * 0.5, 0], [-rad * 0.5, 0], [0, rad * 0.5], [0, -rad * 0.5]);
  }
  let minRoadDist = rdist;
  let maxWater = wfac;
  let roadHit = false;
  let waterHit = false;
  for (const [dx, dz] of pts) {
    const rd = world.sampleRoadDistance(wx + dx, wz + dz);
    const wf = world.waterFactorWorld(wx + dx, wz + dz);
    const s = world.sampleWorldSurface(wx + dx, wz + dz);
    if (rd < minRoadDist) minRoadDist = rd;
    if (wf > maxWater) maxWater = wf;
    if (rd < 0) roadHit = true;
    if (s.isWater && !s.isBridge) waterHit = true;
  }
  if (roadHit || waterHit || maxWater > 0.3) {
    console.log(`LANDMARK_ISSUE ${label}: center(lx=${lx},lz=${lz}) surf={water:${surf.isWater},bridge:${surf.isBridge},onRoad:${surf.onRoad}} minRoadEdge=${minRoadDist.toFixed(1)} maxWater=${maxWater.toFixed(2)} roadHit=${roadHit} waterHit=${waterHit}`);
  } else {
    console.log(`LANDMARK_OK    ${label}: minRoadEdge=${minRoadDist.toFixed(1)} maxWater=${maxWater.toFixed(2)}`);
  }
};

// Check Kremlin rectangle densely
let kremlinRoadHits = 0;
let kremlinWaterHits = 0;
const kRoadSamples: string[] = [];
for (let x = -221; x <= -35; x += 8) {
  for (let z = -136; z <= -8; z += 8) {
    const rd = world.sampleRoadDistance(msk.centerX + x, msk.centerZ + z);
    const wf = world.waterFactorWorld(msk.centerX + x, msk.centerZ + z);
    if (rd < 0) {
      kremlinRoadHits++;
      if (kRoadSamples.length < 5) kRoadSamples.push(`(${x},${z})rd=${rd.toFixed(1)}`);
    }
    if (wf > 0.3) kremlinWaterHits++;
  }
}
console.log(`KREMLIN_RECT: roadHits=${kremlinRoadHits} waterHits=${kremlinWaterHits} samples=${kRoadSamples.join(',')}`);
// Red Square cobble (-22, -72, w=24, d=118 -> x:-34..-10, z:-131..-13)
let rsRoadHits = 0;
for (let x = -34; x <= -10; x += 4) {
  for (let z = -131; z <= -13; z += 8) {
    if (world.sampleRoadDistance(msk.centerX + x, msk.centerZ + z) < 0) rsRoadHits++;
  }
}
console.log(`RED_SQUARE_RECT: roadHits=${rsRoadHits}`);

checkPoint('StBasils', 46, -48, 16);
checkPoint('MoscowCity', -670, -155, 85);
checkPoint('Ostankino', 250, -1180, 22);
checkPoint('MSU', -720, 840, 62);
checkPoint('MID', -550, 95, 25);
checkPoint('Kotelnicheskaya', 315, 78, 25);
checkPoint('Luzhniki', -640, 290, 64);
checkPoint('VictoryPark', -1280, -105, 46);

// Check Moscow bridges
const bridges = CORRIDOR_WORLD_DEF.bridges.filter((b) => b.id.startsWith('bridge_msk_'));
console.log('\n=== MOSCOW BRIDGES ===');
for (const b of bridges) {
  const wf = world.waterFactorWorld(b.centerX, b.centerZ);
  const surf = world.sampleWorldSurface(b.centerX, b.centerZ);
  const onB = world.isOnBridgeWorld(b.centerX, b.centerZ);
  const rdist = world.sampleRoadDistance(b.centerX, b.centerZ);
  console.log(`${b.id}: (${b.centerX},${b.centerZ}) wf=${wf.toFixed(2)} onBridge=${onB} surf={water:${surf.isWater},bridge:${surf.isBridge},onRoad:${surf.onRoad},y:${surf.height.toFixed(2)}} rdist=${rdist.toFixed(1)}`);
}

// Check all POIs
console.log('\n=== ALL POIs ===');
for (const p of CORRIDOR_WORLD_DEF.pois) {
  const surf = world.sampleWorldSurface(p.x, p.z);
  const rdist = world.sampleRoadDistance(p.x, p.z);
  const flag = surf.isWater ? ' [WATER!]' : '';
  console.log(`${p.id}: (${p.x},${p.z}) water=${surf.isWater} bridge=${surf.isBridge} rdist=${rdist.toFixed(1)} h=${surf.height.toFixed(2)}${flag}`);
}

// Check city spawns
console.log('\n=== CITY SPAWNS ===');
for (const c of CORRIDOR_WORLD_DEF.cities) {
  const surf = world.sampleWorldSurface(c.spawnX, c.spawnZ);
  const rdist = world.sampleRoadDistance(c.spawnX, c.spawnZ);
  console.log(`${c.id}: spawn=(${c.spawnX},${c.spawnZ}) water=${surf.isWater} bridge=${surf.isBridge} onRoad=${surf.onRoad} rdist=${rdist.toFixed(1)}`);
}

// Check properties & businesses in Moscow
console.log('\n=== PROPERTIES & BUSINESSES ===');
for (const prop of PROPERTY_CATALOG) {
  const x = (prop as any).worldX ?? (prop as any).x;
  const z = (prop as any).worldZ ?? (prop as any).z;
  if (typeof x === 'number' && typeof z === 'number') {
    const surf = world.sampleWorldSurface(x, z);
    const rdist = world.sampleRoadDistance(x, z);
    if (surf.isWater || prop.id.includes('msk')) {
      console.log(`PROP ${prop.id}: (${x},${z}) water=${surf.isWater} rdist=${rdist.toFixed(1)}`);
    }
  }
}
for (const biz of BUSINESS_CATALOG) {
  const x = (biz as any).worldX ?? (biz as any).x;
  const z = (biz as any).worldZ ?? (biz as any).z;
  if (typeof x === 'number' && typeof z === 'number') {
    const surf = world.sampleWorldSurface(x, z);
    const rdist = world.sampleRoadDistance(x, z);
    if (surf.isWater || biz.id.includes('msk')) {
      console.log(`BIZ ${biz.id}: (${x},${z}) water=${surf.isWater} rdist=${rdist.toFixed(1)}`);
    }
  }
}

// Check road segments against river_moskva without bridge
console.log('\n=== SCENE STATS ===');
console.log(JSON.stringify({
  worldBuildMs: +tWorld.toFixed(1),
  citiesBuildMs: +tCities.toFixed(1),
  meshCount,
  instancedCount,
  totalInstances,
  badSpheresCount: badSpheres.length,
  badSpheres: badSpheres.slice(0, 10),
  nanMatricesCount: nanMatrices.length,
  nanMatrices: nanMatrices.slice(0, 10),
}));

// Check sampleRoadDistance along Moscow roads over water
console.log('\n=== UNBRIDGED WATER ON MOSCOW ROADS ===');
let unbridgedCount = 0;
const unbridgedSamples: string[] = [];
for (let x = -1950; x <= 1950; x += 20) {
  for (let z = -2000; z <= 2000; z += 20) {
    const wf = world.waterFactorWorld(x, z);
    if (wf > 0.45) {
      const s = world.sampleWorldSurface(x, z);
      if (s.onRoad && !s.isBridge) {
        unbridgedCount++;
        if (unbridgedSamples.length < 15) unbridgedSamples.push(`(${x},${z},wf=${wf.toFixed(2)})`);
      }
    }
  }
}
console.log(`unbridgedRoadCells=${unbridgedCount} samples=${unbridgedSamples.join(' ')}`);

// Verify city sign/landmark visibility distance
console.log('\n=== MOSCOW ROAD SEGMENTS NEAR (0,0) ===');
const mskSegs = (world as any).roads?.filter?.((r: any) => r.id?.includes('msk_') || r.id?.includes('moscow')) || [];
console.log('roads field present:', mskSegs.length);

cities.dispose();
