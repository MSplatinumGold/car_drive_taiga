import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import type { GraphicsSettings, TimeOfDay } from './types';
import type { CitySpec, FloatingOriginState } from './worldSchema';

interface CityGroupBundle {
  spec: CitySpec;
  group: THREE.Group;
  beaconMesh: THREE.Mesh | null;
}

interface BuildingBox {
  wx: number;
  wz: number;
  wy: number;
  w: number;
  h: number;
  d: number;
  rotY: number;
  tint: number;
}

function createRng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash2i(a: number, b: number): number {
  let n = Math.imul(a, 374761393) + Math.imul(b, 668265263);
  n = (n ^ (n >>> 13)) | 0;
  n = Math.imul(n, 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function makeBuildingFacadeTex(
  kind: 'panel' | 'tower' | 'low_brick' | 'wood_house' | 'industrial'
): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = 256;
  ec.height = 256;
  const ectx = ec.getContext('2d')!;
  ectx.fillStyle = '#000000';
  ectx.fillRect(0, 0, 256, 256);

  if (kind === 'panel') {
    ctx.fillStyle = '#b9bcc2';
    ctx.fillRect(0, 0, 256, 256);
    // Стыки железобетонных панелей
    ctx.strokeStyle = 'rgba(70,76,86,0.38)';
    ctx.lineWidth = 2;
    for (let y = 0; y < 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let x = 0; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const h = hash2i(col + 11, row + 23);
        const lit = h > 0.56;
        const warm = h > 0.72;
        ctx.fillStyle = lit ? (warm ? '#ffdf9a' : '#dceeff') : '#384658';
        const wx = col * 32 + 8;
        const wy = row * 32 + 8;
        ctx.fillRect(wx, wy, 16, 14);
        if (lit) {
          ectx.fillStyle = warm ? '#ffcf70' : '#9ad4ff';
          ectx.fillRect(wx, wy, 16, 14);
        }
      }
    }
  } else if (kind === 'tower') {
    ctx.fillStyle = '#5c6b7c';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#475569';
    for (let x = 0; x < 256; x += 32) {
      ctx.fillRect(x, 0, 5, 256);
    }
    for (let row = 0; row < 12; row++) {
      for (let col = 0; col < 8; col++) {
        const h = hash2i(col * 3 + 5, row * 7 + 2);
        const lit = h > 0.48;
        const wx = col * 32 + 7;
        const wy = row * 21 + 4;
        ctx.fillStyle = lit ? '#ffe6a8' : '#263447';
        ctx.fillRect(wx, wy, 20, 12);
        if (lit) {
          ectx.fillStyle = h > 0.76 ? '#ffd166' : '#a8d8ff';
          ectx.fillRect(wx, wy, 20, 12);
        }
      }
    }
  } else if (kind === 'low_brick') {
    ctx.fillStyle = '#b48a72';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? 'rgba(90,56,40,0.16)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const lit = hash2i(col + 19, row + 5) > 0.45;
        const wx = col * 64 + 18;
        const wy = row * 64 + 18;
        ctx.fillStyle = lit ? '#ffd985' : '#3a4654';
        ctx.fillRect(wx, wy, 28, 28);
        ctx.strokeStyle = '#e5e7eb';
        ctx.lineWidth = 2;
        ctx.strokeRect(wx, wy, 28, 28);
        if (lit) {
          ectx.fillStyle = '#ffcf75';
          ectx.fillRect(wx, wy, 28, 28);
        }
      }
    }
  } else if (kind === 'wood_house') {
    ctx.fillStyle = '#8b6342';
    ctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 22) {
      ctx.fillStyle = 'rgba(42,26,14,0.28)';
      ctx.fillRect(0, y, 256, 3);
    }
    for (let col = 0; col < 2; col++) {
      const wx = 44 + col * 108;
      const wy = 92;
      ctx.fillStyle = '#ffe09b';
      ctx.fillRect(wx, wy, 56, 54);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 5;
      ctx.strokeRect(wx, wy, 56, 54);
      ectx.fillStyle = '#ffca66';
      ectx.fillRect(wx, wy, 56, 54);
    }
  } else {
    ctx.fillStyle = '#6f7782';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(30,36,44,0.22)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 0, 4, 256);
    }
    ctx.fillStyle = '#38414d';
    ctx.fillRect(36, 128, 84, 128);
    ctx.fillRect(146, 128, 84, 128);
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 24, 256, 14);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.needsUpdate = true;

  const emissive = new THREE.CanvasTexture(ec);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = THREE.RepeatWrapping;
  emissive.wrapT = THREE.RepeatWrapping;
  emissive.needsUpdate = true;

  return { map, emissive };
}

function makeCityWelcomeSignTex(cityName: string, subtitle: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 10;
  ctx.strokeRect(10, 10, 492, 172);
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 54px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cityName.toUpperCase(), 256, 78);
  ctx.fillStyle = '#334155';
  ctx.font = '600 26px sans-serif';
  ctx.fillText(subtitle, 256, 136);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

// Процедурная застройка 3 различающихся городов (шаг 11c):
// - Москва (крупнейший: кольцевая, проспекты, панельные кварталы, башни, высотка со шпилем)
// - Камень-на-Оби (малоэтажный центр, частный сектор из деревянных домов, набережная Оби)
// - Владивосток (застройка террасами на сопках, жилые кварталы, портовые склады и телевышка)
export class CorridorCitiesSystem {
  public readonly group = new THREE.Group();
  private readonly world: CorridorWorld;
  private readonly cityBundles: CityGroupBundle[] = [];
  private readonly ownedGeos: THREE.BufferGeometry[] = [];
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private readonly litMats: THREE.MeshStandardMaterial[] = [];
  private readonly roofMat: THREE.MeshStandardMaterial;
  private drawDistance = 900;

  private readonly _dummy = new THREE.Object3D();
  private readonly _tintColor = new THREE.Color();

  constructor(world: CorridorWorld, gfx: GraphicsSettings) {
    this.world = world;
    this.drawDistance = gfx.drawDistance;

    const panelTex = makeBuildingFacadeTex('panel');
    const towerTex = makeBuildingFacadeTex('tower');
    const lowBrickTex = makeBuildingFacadeTex('low_brick');
    const woodHouseTex = makeBuildingFacadeTex('wood_house');
    const industrialTex = makeBuildingFacadeTex('industrial');
    this.ownedTextures.push(
      panelTex.map,
      panelTex.emissive,
      towerTex.map,
      towerTex.emissive,
      lowBrickTex.map,
      lowBrickTex.emissive,
      woodHouseTex.map,
      woodHouseTex.emissive,
      industrialTex.map,
      industrialTex.emissive
    );

    const makeFacadeMat = (t: { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture }, rough: number) => {
      const m = new THREE.MeshStandardMaterial({
        map: t.map,
        emissive: new THREE.Color(0xffffff),
        emissiveMap: t.emissive,
        emissiveIntensity: 0.25,
        roughness: rough,
        metalness: 0.08,
      });
      this.ownedMaterials.push(m);
      this.litMats.push(m);
      return m;
    };

    const panelMat = makeFacadeMat(panelTex, 0.85);
    const towerMat = makeFacadeMat(towerTex, 0.45);
    const lowBrickMat = makeFacadeMat(lowBrickTex, 0.88);
    const woodHouseMat = makeFacadeMat(woodHouseTex, 0.9);
    const industrialMat = makeFacadeMat(industrialTex, 0.78);

    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0x3b4554,
      roughness: 0.82,
      metalness: 0.1,
    });
    const avenueMat = new THREE.MeshStandardMaterial({
      color: 0x343c47,
      roughness: 0.86,
      metalness: 0.02,
    });
    avenueMat.polygonOffset = true;
    avenueMat.polygonOffsetFactor = -1;
    avenueMat.polygonOffsetUnits = -1;
    const monumentMat = new THREE.MeshStandardMaterial({
      color: 0xd0c9bc,
      roughness: 0.72,
      metalness: 0.1,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const postMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    this.ownedMaterials.push(this.roofMat, avenueMat, monumentMat, beaconMat, postMat);

    const isLow = gfx.preset === 'ultra-low' || gfx.preset === 'low';
    const densityMult = isLow ? 0.62 : gfx.preset === 'medium' ? 0.82 : 1.0;

    for (const city of world.manifest.cities) {
      const bundle = this.buildCity(
        city,
        densityMult,
        panelMat,
        towerMat,
        lowBrickMat,
        woodHouseMat,
        industrialMat,
        avenueMat,
        monumentMat,
        beaconMat,
        postMat
      );
      this.group.add(bundle.group);
      this.cityBundles.push(bundle);
    }
  }

  public updateGraphics(gfx: GraphicsSettings): void {
    this.drawDistance = gfx.drawDistance;
  }

  public applyTimeOfDay(tod: TimeOfDay): void {
    const intensity =
      tod === 'night' || tod === 'aurora'
        ? 0.95
        : tod === 'blue_hour'
        ? 0.68
        : tod === 'sunset'
        ? 0.42
        : 0.08;
    for (const m of this.litMats) {
      m.emissiveIntensity = intensity;
    }
  }

  public applySeason(season: 'winter' | 'thaw' | 'autumn'): void {
    this.roofMat.color.setHex(
      season === 'winter' ? 0x9aa8b8 : season === 'thaw' ? 0x5c6672 : 0x3b4554
    );
  }

  private isAreaBlocked(city: CitySpec, wx: number, wz: number, margin: number): boolean {
    if (this.world.isInsideWaterWorld(wx, wz, 0.12)) return true;
    if (this.world.isOnBridgeWorld(wx, wz)) return true;
    const rd = this.world.getRoadDistWorld(wx, wz);
    if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + margin) return true;
    if (Math.hypot(wx - city.spawnX, wz - city.spawnZ) < 34 + margin) return true;
    for (const poi of this.world.manifest.pois) {
      if (Math.hypot(wx - poi.x, wz - poi.z) < poi.radiusM + margin + 6) return true;
    }
    return false;
  }

  private buildCity(
    city: CitySpec,
    densityMult: number,
    panelMat: THREE.Material,
    towerMat: THREE.Material,
    lowBrickMat: THREE.Material,
    woodHouseMat: THREE.Material,
    industrialMat: THREE.Material,
    avenueMat: THREE.Material,
    monumentMat: THREE.Material,
    beaconMat: THREE.Material,
    postMat: THREE.Material
  ): CityGroupBundle {
    const grp = new THREE.Group();
    const rng = createRng(city.seed);

    const panels: BuildingBox[] = [];
    const towers: BuildingBox[] = [];
    const lowBricks: BuildingBox[] = [];
    const woodHouses: BuildingBox[] = [];
    const industrials: BuildingBox[] = [];

    // 1. Внутренние проспекты/улицы (визуальная сетка, не мешающая физике)
    const addAvenueStrip = (w: number, d: number, ox: number, oz: number) => {
      const geo = new THREE.BoxGeometry(w, 0.14, d);
      this.ownedGeos.push(geo);
      const m = new THREE.Mesh(geo, avenueMat);
      const wy = this.world.sampleWorldHeight(city.centerX + ox, city.centerZ + oz);
      m.position.set(ox, wy + 0.06, oz);
      grp.add(m);
    };

    if (city.id === 'moscow') {
      // Два широких перпендикулярных проспекта внутри кольцевой дороги Москвы
      addAvenueStrip(1720, 18, 0, 0);
      addAvenueStrip(18, 1720, 0, 0);
      addAvenueStrip(1380, 12, 0, -440);
      addAvenueStrip(1380, 12, 0, 440);
    } else if (city.id === 'kamen_na_obi') {
      addAvenueStrip(680, 12, -20, 0);
      addAvenueStrip(12, 540, -60, 0);
    } else {
      addAvenueStrip(760, 14, -40, 0);
      addAvenueStrip(14, 580, -80, 20);
    }

    // 2. Генерация зданий по районам с учётом характера каждого города
    for (const dist of city.districts) {
      const dcx = city.centerX + dist.offsetX;
      const dcz = city.centerZ + dist.offsetZ;
      const cell =
        dist.kind === 'residential_low'
          ? 34
          : dist.kind === 'industrial_garage' || dist.kind === 'port'
          ? 64
          : dist.kind === 'center'
          ? 52
          : 58;

      for (let oz = -dist.radiusM; oz <= dist.radiusM; oz += cell) {
        for (let ox = -dist.radiusM; ox <= dist.radiusM; ox += cell) {
          if (Math.hypot(ox, oz) > dist.radiusM) continue;
          if (rng() > dist.density * densityMult) continue;

          const jitterX = (rng() - 0.5) * cell * 0.24;
          const jitterZ = (rng() - 0.5) * cell * 0.24;
          const wx = dcx + ox + jitterX;
          const wz = dcz + oz + jitterZ;

          // Оставляем чистыми главные проспекты города
          const relX = wx - city.centerX;
          const relZ = wz - city.centerZ;
          if (Math.abs(relZ) < 26 || Math.abs(relX) < 26) continue;
          if (city.id === 'moscow' && (Math.abs(relZ + 440) < 22 || Math.abs(relZ - 440) < 22)) continue;
          if (city.hasRingRoad && city.ringRadiusM) {
            if (Math.hypot(relX, relZ) > city.ringRadiusM - 34) continue;
          }

          if (this.isAreaBlocked(city, wx, wz, 14)) continue;

          const floors = dist.minFloors + Math.floor(rng() * (dist.maxFloors - dist.minFloors + 1));
          const wy = this.world.sampleWorldHeight(wx, wz);

          if (dist.kind === 'residential_low') {
            const w = 8 + rng() * 5;
            const d = 7 + rng() * 4;
            const h = floors * 3.1 + 1.2;
            woodHouses.push({
              wx,
              wz,
              wy,
              w,
              h,
              d,
              rotY: Math.floor(rng() * 4) * (Math.PI * 0.5),
              tint: 0.85 + rng() * 0.3,
            });
            this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.48, h, 'building', false);
          } else if (dist.kind === 'industrial_garage' || dist.kind === 'port' || dist.kind === 'riverfront') {
            const w = 22 + rng() * 18;
            const d = 14 + rng() * 12;
            const h = 6 + floors * 2.8;
            industrials.push({
              wx,
              wz,
              wy,
              w,
              h,
              d,
              rotY: rng() < 0.5 ? 0 : Math.PI * 0.5,
              tint: 0.82 + rng() * 0.3,
            });
            this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.45, h, 'building', false);
          } else if (dist.kind === 'center') {
            if (city.id === 'kamen_na_obi') {
              const w = 16 + rng() * 12;
              const d = 12 + rng() * 9;
              const h = floors * 3.4;
              lowBricks.push({
                wx,
                wz,
                wy,
                w,
                h,
                d,
                rotY: rng() < 0.5 ? 0 : Math.PI * 0.5,
                tint: 0.88 + rng() * 0.24,
              });
              this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.46, h, 'building', false);
            } else {
              const w = 18 + rng() * 14;
              const d = 16 + rng() * 12;
              const h = floors * 3.6;
              towers.push({
                wx,
                wz,
                wy,
                w,
                h,
                d,
                rotY: Math.floor(rng() * 2) * (Math.PI * 0.5),
                tint: 0.86 + rng() * 0.28,
              });
              this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.46, h, 'building', false);
            }
          } else {
            // Панельные кварталы (Москва и Владивосток)
            const w = 24 + rng() * 16;
            const d = 11 + rng() * 4;
            const h = floors * 3.2;
            panels.push({
              wx,
              wz,
              wy,
              w,
              h,
              d,
              rotY: Math.floor(rng() * 2) * (Math.PI * 0.5),
              tint: 0.84 + rng() * 0.28,
            });
            this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.45, h, 'building', false);
          }
        }
      }
    }

    // 3. Собираем здания в InstancedMesh по материалам (с фундаментом -6 м против зазоров на сопках!)
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    unitBox.translate(0, 0.5, 0);
    const roofSlab = new THREE.BoxGeometry(1.04, 1, 1.04);
    roofSlab.translate(0, 0.5, 0);
    this.ownedGeos.push(unitBox, roofSlab);

    const buildInst = (list: BuildingBox[], mat: THREE.Material, roofThick: number) => {
      if (list.length === 0) return;
      const im = new THREE.InstancedMesh(unitBox, mat, list.length);
      const roofIm = new THREE.InstancedMesh(roofSlab, this.roofMat, list.length);
      im.frustumCulled = false;
      roofIm.frustumCulled = false;

      const foundationDrop = city.hilliness > 0.5 ? 8.0 : 2.5;
      for (let i = 0; i < list.length; i++) {
        const b = list[i];
        const lx = b.wx - city.centerX;
        const lz = b.wz - city.centerZ;
        const totalH = b.h + foundationDrop;

        this._dummy.position.set(lx, b.wy - foundationDrop, lz);
        this._dummy.rotation.set(0, b.rotY, 0);
        this._dummy.scale.set(b.w, totalH, b.d);
        this._dummy.updateMatrix();
        im.setMatrixAt(i, this._dummy.matrix);
        this._tintColor.setRGB(b.tint, b.tint, b.tint);
        im.setColorAt(i, this._tintColor);

        this._dummy.position.set(lx, b.wy + b.h, lz);
        this._dummy.scale.set(b.w, roofThick, b.d);
        this._dummy.updateMatrix();
        roofIm.setMatrixAt(i, this._dummy.matrix);
      }
      im.instanceMatrix.needsUpdate = true;
      if (im.instanceColor) im.instanceColor.needsUpdate = true;
      roofIm.instanceMatrix.needsUpdate = true;
      grp.add(im, roofIm);
    };

    buildInst(panels, panelMat, 0.85);
    buildInst(towers, towerMat, 1.1);
    buildInst(lowBricks, lowBrickMat, 0.9);
    buildInst(woodHouses, woodHouseMat, 1.45);
    buildInst(industrials, industrialMat, 0.65);

    // 4. Узнаваемая доминанта каждого города (видна с трассы за километры)
    let beaconMesh: THREE.Mesh | null = null;
    if (city.id === 'moscow') {
      const lx = -65;
      const lz = -65;
      const by = this.world.sampleWorldHeight(city.centerX + lx, city.centerZ + lz);
      const mkTier = (w: number, h: number, y: number) => {
        const g = new THREE.BoxGeometry(w, h, w);
        this.ownedGeos.push(g);
        const m = new THREE.Mesh(g, monumentMat);
        m.position.set(lx, by + y + h * 0.5, lz);
        grp.add(m);
      };
      mkTier(34, 42, 0);
      mkTier(22, 40, 42);
      mkTier(12, 34, 82);
      const spireGeo = new THREE.ConeGeometry(3.2, 38, 6);
      this.ownedGeos.push(spireGeo);
      const spire = new THREE.Mesh(spireGeo, monumentMat);
      spire.position.set(lx, by + 135, lz);
      grp.add(spire);
      const bGeo = new THREE.SphereGeometry(2.2, 8, 8);
      this.ownedGeos.push(bGeo);
      beaconMesh = new THREE.Mesh(bGeo, beaconMat);
      beaconMesh.position.set(lx, by + 155, lz);
      grp.add(beaconMesh);
      this.world.addWorldCollider(city.centerX + lx, city.centerZ + lz, 19, 155, 'building', false);
    } else if (city.id === 'vladivostok') {
      // Высотная телебашня на сопке Владивостока
      const lx = -120;
      const lz = -160;
      const by = this.world.sampleWorldHeight(city.centerX + lx, city.centerZ + lz);
      const mastGeo = new THREE.CylinderGeometry(0.9, 4.2, 118, 6);
      this.ownedGeos.push(mastGeo);
      const mast = new THREE.Mesh(mastGeo, monumentMat);
      mast.position.set(lx, by + 59, lz);
      grp.add(mast);
      const bGeo = new THREE.SphereGeometry(2.0, 8, 8);
      this.ownedGeos.push(bGeo);
      beaconMesh = new THREE.Mesh(bGeo, beaconMat);
      beaconMesh.position.set(lx, by + 119, lz);
      grp.add(beaconMesh);
      this.world.addWorldCollider(city.centerX + lx, city.centerZ + lz, 5, 118, 'building', false);
    }

    // 5. Дорожный знак въезда в город со стороны трассы
    const signTex = makeCityWelcomeSignTex(
      city.name,
      city.id === 'moscow'
        ? 'ЦЕНТР · КОЛЬЦЕВАЯ'
        : city.id === 'kamen_na_obi'
        ? 'СИБИРЬ · РЕКА ОБЬ'
        : 'ДАЛЬНИЙ ВОСТОК · ПОРТ'
    );
    this.ownedTextures.push(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    this.ownedMaterials.push(signMat);

    const signOffsetX =
      city.id === 'moscow' ? 895 : city.id === 'kamen_na_obi' ? -360 : -490;
    const signOffsetZ = 18;
    const sy = this.world.sampleWorldHeight(city.centerX + signOffsetX, city.centerZ + signOffsetZ);
    const boardGeo = new THREE.BoxGeometry(0.35, 3.0, 7.6);
    const legGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.4, 5);
    this.ownedGeos.push(boardGeo, legGeo);
    const board = new THREE.Mesh(boardGeo, signMat);
    board.position.set(signOffsetX, sy + 4.4, signOffsetZ);
    grp.add(board);
    for (const dz of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(legGeo, postMat);
      leg.position.set(signOffsetX, sy + 2.2, signOffsetZ + dz);
      grp.add(leg);
    }

    return { spec: city, group: grp, beaconMesh };
  }

  public syncPositions(origin: FloatingOriginState): void {
    const ox = origin.originX;
    const oz = origin.originZ;
    for (let i = 0; i < this.cityBundles.length; i++) {
      const b = this.cityBundles[i];
      b.group.position.set(b.spec.centerX - ox, 0, b.spec.centerZ - oz);
    }
  }

  public update(localX: number, localZ: number, timeSec: number): void {
    const ox = this.world.origin.originX;
    const oz = this.world.origin.originZ;
    const wx = localX + ox;
    const wz = localZ + oz;
    const cullDist = this.drawDistance + 420;
    const blinkOn = Math.sin(timeSec * 3.8) > 0.15;

    for (let i = 0; i < this.cityBundles.length; i++) {
      const b = this.cityBundles[i];
      const d = Math.hypot(wx - b.spec.centerX, wz - b.spec.centerZ);
      b.group.visible = d <= cullDist + b.spec.radiusM;
      if (b.beaconMesh && b.group.visible) {
        (b.beaconMesh.material as THREE.MeshBasicMaterial).color.setHex(
          blinkOn ? 0xff3b30 : 0x450a0a
        );
      }
    }
  }

  public dispose(): void {
    for (const g of this.ownedGeos) g.dispose();
    for (const m of this.ownedMaterials) m.dispose();
    for (const t of this.ownedTextures) t.dispose();
    this.group.clear();
  }
}
