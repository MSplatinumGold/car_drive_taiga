import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import { buildKamenLandmarks } from './kamenLandmarks';
import { buildMoscowLandmarks } from './moscowLandmarks';
import { buildVladivostokLandmarks } from './vladivostokLandmarks';
import type { GraphicsSettings, TimeOfDay } from './types';
import type { CitySpec, FloatingOriginState } from './worldSchema';

interface CityGroupBundle {
  spec: CitySpec;
  group: THREE.Group;
  beaconMesh: THREE.Mesh | null;
  midDetailObjects: THREE.Object3D[];
  highDetailObjects: THREE.Object3D[];
  lastMidVis: boolean | null;
  lastHighVis: boolean | null;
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
  hasCanopy?: boolean;
  canopyDir?: 1 | -1;
  hasBalconies?: boolean;
  hasShopSign?: boolean;
  plazaW?: number;
  plazaD?: number;
}

interface PlacedProp {
  x: number;
  y: number;
  z: number;
  rotY: number;
  sx?: number;
  sy?: number;
  sz?: number;
  color?: number;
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
    ctx.fillStyle = '#b6bac1';
    ctx.fillRect(0, 0, 256, 256);
    // Стыки железобетонных плит и межэтажные пояса
    ctx.fillStyle = 'rgba(65,72,82,0.16)';
    for (let y = 0; y < 256; y += 32) {
      ctx.fillRect(0, y, 256, 3);
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      ctx.fillRect(0, y + 3, 256, 2);
      ctx.fillStyle = 'rgba(65,72,82,0.16)';
    }
    ctx.strokeStyle = 'rgba(60,66,76,0.34)';
    ctx.lineWidth = 2;
    for (let x = 0; x < 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    for (let row = 0; row < 8; row++) {
      for (let col = 0; col < 8; col++) {
        const isBalcony = col === 2 || col === 6;
        const h = hash2i(col * 3 + 11, row * 5 + 23);
        const lit = h > 0.56;
        const warm = h > 0.72;
        const wx = col * 32 + 6;
        const wy = row * 32 + 7;
        // Ниша/подоконник
        ctx.fillStyle = '#535d6b';
        ctx.fillRect(wx - 1, wy - 1, 20, 17);
        ctx.fillStyle = lit ? (warm ? '#ffdf9a' : '#dceeff') : '#344254';
        ctx.fillRect(wx, wy, 18, 15);
        // Переплёт рамы
        ctx.fillStyle = '#9aa3af';
        ctx.fillRect(wx + 8, wy, 2, 15);
        if (isBalcony) {
          ctx.fillStyle = '#737d8c';
          ctx.fillRect(wx - 3, wy + 12, 24, 9);
          ctx.fillStyle = '#c8cdd4';
          ctx.fillRect(wx - 3, wy + 11, 24, 2);
        }
        if (lit) {
          ectx.fillStyle = warm ? '#ffcf70' : '#9ad4ff';
          ectx.fillRect(wx, wy, 18, isBalcony ? 11 : 15);
        }
      }
    }
  } else if (kind === 'tower') {
    ctx.fillStyle = '#4c5c6e';
    ctx.fillRect(0, 0, 256, 256);
    // Стеклянный витражный фасад со стальными пилонами
    for (let x = 0; x < 256; x += 32) {
      ctx.fillStyle = x % 64 === 0 ? '#374556' : '#58697d';
      ctx.fillRect(x, 0, 5, 256);
      ctx.fillStyle = 'rgba(200,224,255,0.08)';
      ctx.fillRect(x + 6, 0, 8, 256);
    }
    for (let row = 0; row < 12; row++) {
      const bandLit = row % 4 === 1;
      for (let col = 0; col < 8; col++) {
        const h = hash2i(col * 3 + 5, row * 7 + 2);
        const lit = bandLit ? h > 0.35 : h > 0.54;
        const wx = col * 32 + 6;
        const wy = row * 21 + 3;
        ctx.fillStyle = lit ? (h > 0.78 ? '#ffe29c' : '#d2ecff') : '#223144';
        ctx.fillRect(wx, wy, 22, 14);
        ctx.fillStyle = '#334155';
        ctx.fillRect(wx, wy + 14, 22, 4);
        if (lit) {
          ectx.fillStyle = h > 0.76 ? '#ffd166' : '#a8d8ff';
          ectx.fillRect(wx, wy, 22, 14);
        }
      }
    }
  } else if (kind === 'low_brick') {
    ctx.fillStyle = '#b48369';
    ctx.fillRect(0, 0, 256, 256);
    // Кладка и межэтажные карнизы
    for (let y = 0; y < 256; y += 12) {
      ctx.fillStyle = y % 24 === 0 ? 'rgba(84,48,32,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.fillRect(0, y, 256, 2);
    }
    for (let y = 0; y < 256; y += 64) {
      ctx.fillStyle = '#dcd6cd';
      ctx.fillRect(0, y + 60, 256, 4);
    }
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const lit = hash2i(col + 19, row + 5) > 0.45;
        const wx = col * 64 + 16;
        const wy = row * 64 + 14;
        ctx.fillStyle = lit ? '#ffd985' : '#313d4d';
        ctx.fillRect(wx, wy, 32, 32);
        ctx.strokeStyle = '#eceff3';
        ctx.lineWidth = 3;
        ctx.strokeRect(wx, wy, 32, 32);
        ctx.fillStyle = '#eceff3';
        ctx.fillRect(wx + 15, wy, 2, 32);
        ctx.fillRect(wx, wy + 12, 32, 2);
        // Подоконник и сандрик
        ctx.fillStyle = '#d6d1c7';
        ctx.fillRect(wx - 4, wy - 5, 40, 4);
        ctx.fillRect(wx - 3, wy + 33, 38, 4);
        if (lit) {
          ectx.fillStyle = '#ffcf75';
          ectx.fillRect(wx + 2, wy + 2, 28, 28);
        }
      }
    }
  } else if (kind === 'wood_house') {
    ctx.fillStyle = '#8e623f';
    ctx.fillRect(0, 0, 256, 256);
    // Горизонтальный сруб и каменный цоколь внизу
    for (let y = 0; y < 208; y += 18) {
      ctx.fillStyle = 'rgba(42,24,10,0.3)';
      ctx.fillRect(0, y, 256, 3);
      ctx.fillStyle = 'rgba(255,215,175,0.08)';
      ctx.fillRect(0, y + 3, 256, 2);
    }
    ctx.fillStyle = '#6c7075';
    ctx.fillRect(0, 208, 256, 48);
    ctx.fillStyle = '#4e5257';
    ctx.fillRect(0, 206, 256, 4);
    for (let col = 0; col < 2; col++) {
      const wx = 38 + col * 116;
      const wy = 78;
      // Резные белые наличники со ставнями
      ctx.fillStyle = '#4c768f';
      ctx.fillRect(wx - 14, wy, 14, 62);
      ctx.fillRect(wx + 60, wy, 14, 62);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(wx - 6, wy - 8, 72, 10);
      ctx.fillRect(wx - 4, wy + 60, 68, 8);
      ctx.fillStyle = '#ffe09b';
      ctx.fillRect(wx, wy, 60, 60);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 4;
      ctx.strokeRect(wx, wy, 60, 60);
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(wx + 28, wy, 4, 60);
      ctx.fillRect(wx, wy + 22, 60, 4);
      ectx.fillStyle = '#ffca66';
      ectx.fillRect(wx + 2, wy + 2, 56, 56);
    }
  } else {
    ctx.fillStyle = '#6d7682';
    ctx.fillRect(0, 0, 256, 256);
    for (let x = 0; x < 256; x += 16) {
      ctx.fillStyle = x % 32 === 0 ? 'rgba(28,34,42,0.24)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(x, 0, 4, 256);
    }
    // Верхний ленточный фонарь остекления цеха
    ctx.fillStyle = '#2d3b4d';
    ctx.fillRect(16, 46, 224, 34);
    ctx.fillStyle = '#9aa8b8';
    for (let x = 48; x < 240; x += 32) {
      ctx.fillRect(x, 46, 3, 34);
    }
    // Полоса безопасности и двое грузовых ворот
    ctx.fillStyle = '#d97706';
    ctx.fillRect(0, 20, 256, 12);
    for (const gx of [32, 144]) {
      ctx.fillStyle = '#313a46';
      ctx.fillRect(gx, 124, 80, 132);
      ctx.strokeStyle = '#1f2630';
      ctx.lineWidth = 3;
      for (let gy = 140; gy < 252; gy += 16) {
        ctx.beginPath();
        ctx.moveTo(gx, gy);
        ctx.lineTo(gx + 80, gy);
        ctx.stroke();
      }
    }
    ectx.fillStyle = '#7bb0d8';
    ectx.fillRect(20, 50, 216, 26);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissive = new THREE.CanvasTexture(ec);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.wrapS = THREE.RepeatWrapping;
  emissive.wrapT = THREE.RepeatWrapping;
  emissive.anisotropy = 4;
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
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Единый атлас 2×2 дорожных знаков РФ (использует прозрачные углы + alphaTest для чётких контуров без проблем сортировки)
function makeRoadSignAtlasTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);

  // (0,0) Пешеходный переход (5.19.1) — верхний левый квадрант
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(10, 10, 236, 236);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 10;
  ctx.strokeRect(18, 18, 220, 220);
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(128, 42);
  ctx.lineTo(216, 206);
  ctx.lineTo(40, 206);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  // Полосы зебры
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(70 + i * 32, 180, 18, 16);
  }
  // Силуэт пешехода
  ctx.beginPath();
  ctx.arc(128, 92, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillRect(118, 106, 20, 38);
  ctx.save();
  ctx.lineWidth = 11;
  ctx.strokeStyle = '#0f172a';
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(122, 140);
  ctx.lineTo(104, 174);
  ctx.moveTo(134, 140);
  ctx.lineTo(154, 172);
  ctx.moveTo(120, 114);
  ctx.lineTo(98, 134);
  ctx.moveTo(136, 114);
  ctx.lineTo(156, 134);
  ctx.stroke();
  ctx.restore();

  // Хелпер: круглый знак ограничения скорости (3.24)
  const drawSpeedSign = (cx: number, cy: number, label: string) => {
    ctx.beginPath();
    ctx.arc(cx, cy, 112, 0, Math.PI * 2);
    ctx.fillStyle = '#dc2626';
    ctx.fill();
    ctx.beginPath();
    ctx.arc(cx, cy, 86, 0, Math.PI * 2);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 92px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, cx, cy + 5);
  };
  drawSpeedSign(384, 128, '40');
  drawSpeedSign(128, 384, '60');

  // (1,1) Главная дорога (2.1) — нижний правый квадрант
  ctx.save();
  ctx.translate(384, 384);
  ctx.beginPath();
  ctx.moveTo(0, -116);
  ctx.lineTo(116, 0);
  ctx.lineTo(0, 116);
  ctx.lineTo(-116, 0);
  ctx.closePath();
  ctx.fillStyle = '#f8fafc';
  ctx.fill();
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(0, -78);
  ctx.lineTo(78, 0);
  ctx.lineTo(0, 78);
  ctx.lineTo(-78, 0);
  ctx.closePath();
  ctx.fillStyle = '#facc15';
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

// Единый атлас 4 горизонтальных вывесок с ночной подсветкой (1 draw call на вид вывески)
function makeShopSignAtlasTex(): { map: THREE.CanvasTexture; emissive: THREE.CanvasTexture } {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  const ec = document.createElement('canvas');
  ec.width = 512;
  ec.height = 512;
  const ectx = ec.getContext('2d')!;

  const strips: Array<{
    text: string;
    bg: string;
    border: string;
    fg: string;
    emissiveBg: string;
    fontSize: number;
    hasCross?: boolean;
  }> = [
    { text: 'ПРОДУКТЫ', bg: '#14532d', border: '#fef3c7', fg: '#ffffff', emissiveBg: '#1c6d3c', fontSize: 62 },
    {
      text: 'АПТЕКА',
      bg: '#f8fafc',
      border: '#16a34a',
      fg: '#14532d',
      emissiveBg: '#6ee7a0',
      fontSize: 66,
      hasCross: true,
    },
    { text: 'КАФЕ', bg: '#7f1d1d', border: '#fbbf24', fg: '#fef3c7', emissiveBg: '#a3351f', fontSize: 72 },
    { text: 'АВТОЗАПЧАСТИ', bg: '#0f172a', border: '#ea580c', fg: '#f8fafc', emissiveBg: '#2e3f5c', fontSize: 48 },
  ];

  for (let i = 0; i < strips.length; i++) {
    const s = strips[i];
    const y0 = i * 128;
    ctx.fillStyle = s.bg;
    ctx.fillRect(0, y0, 512, 128);
    ctx.strokeStyle = s.border;
    ctx.lineWidth = 10;
    ctx.strokeRect(8, y0 + 8, 496, 112);

    ctx.fillStyle = s.fg;
    ctx.font = `bold ${s.fontSize}px sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const textX = s.hasCross ? 286 : 256;
    ctx.fillText(s.text, textX, y0 + 66);

    if (s.hasCross) {
      ctx.fillStyle = '#16a34a';
      ctx.fillRect(68, y0 + 36, 22, 56);
      ctx.fillRect(51, y0 + 53, 56, 22);
    }

    ectx.fillStyle = s.emissiveBg;
    ectx.fillRect(10, y0 + 10, 492, 108);
    ectx.fillStyle = '#f8fafc';
    ectx.font = `bold ${s.fontSize}px sans-serif`;
    ectx.textAlign = 'center';
    ectx.textBaseline = 'middle';
    ectx.fillText(s.text, textX, y0 + 66);
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  map.needsUpdate = true;

  const emissive = new THREE.CanvasTexture(ec);
  emissive.colorSpace = THREE.SRGBColorSpace;
  emissive.anisotropy = 4;
  emissive.needsUpdate = true;

  return { map, emissive };
}

function makeAtlasPlaneGeo(
  w: number,
  h: number,
  u0: number,
  v0: number,
  u1: number,
  v1: number
): THREE.PlaneGeometry {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  // Отступ внутрь ячейки предотвращает просвечивание соседних спрайтов при мипмаппинге
  const pad = 0.008;
  const su0 = u0 + pad;
  const sv0 = v0 + pad;
  const su1 = u1 - pad;
  const sv1 = v1 - pad;
  uv.setXY(0, su0, sv1);
  uv.setXY(1, su1, sv1);
  uv.setXY(2, su0, sv0);
  uv.setXY(3, su1, sv0);
  uv.needsUpdate = true;
  return g;
}

function getDetailLevel(preset: GraphicsSettings['preset']): 0 | 1 | 2 {
  if (preset === 'ultra-low' || preset === 'low') return 0;
  return preset === 'medium' ? 1 : 2;
}

// Детерминированная вручную спроектированная застройка 3 городов без случайного разброса:
// - Москва: центральная площадь со шпилем, проспекты с периметральной застройкой, панельные дворы, деловой квартал, промзона/ГСК
// - Камень-на-Оби: кирпичная главная улица, площадь, ровные улицы частного сектора с палисадниками, набережная Оби
// - Владивосток: террасные кварталы на сопках, площадка телебашни, портовые склады и контейнерные ряды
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
  private detailLevel: 0 | 1 | 2 = 2;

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
    const towerMat = makeFacadeMat(towerTex, 0.44);
    const lowBrickMat = makeFacadeMat(lowBrickTex, 0.88);
    const woodHouseMat = makeFacadeMat(woodHouseTex, 0.9);
    const industrialMat = makeFacadeMat(industrialTex, 0.78);

    this.roofMat = new THREE.MeshStandardMaterial({
      color: 0x3b4554,
      roughness: 0.82,
      metalness: 0.1,
    });
    const roofMat = this.roofMat;
    const monumentMat = new THREE.MeshStandardMaterial({
      color: 0xd0c9bc,
      roughness: 0.72,
      metalness: 0.1,
    });
    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0x7d8590,
      roughness: 0.92,
      metalness: 0.04,
    });
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const postMat = new THREE.MeshLambertMaterial({ color: 0x475569 });
    const darkMetalMat = new THREE.MeshLambertMaterial({ color: 0x262f3b });
    const canopyMat = new THREE.MeshLambertMaterial({ color: 0x334155 });
    const awningMat = new THREE.MeshLambertMaterial({ color: 0x991b1b });
    const containerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7, metalness: 0.22 });
    const carBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.55, metalness: 0.15 });
    const carGlassMat = new THREE.MeshLambertMaterial({ color: 0x33485e });
    const shelterGlassMat = new THREE.MeshLambertMaterial({
      color: 0x89b4cf,
      transparent: true,
      opacity: 0.48,
    });
    const curbMat = new THREE.MeshLambertMaterial({ color: 0x8f99a6 });
    const zebraMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0 });
    const fenceMat = new THREE.MeshLambertMaterial({ color: 0x6f5136 });
    const benchMat = new THREE.MeshLambertMaterial({ color: 0x7c5433 });
    const foliageConiferMat = new THREE.MeshLambertMaterial({ color: 0x2c4e38 });
    const foliageRoundMat = new THREE.MeshLambertMaterial({ color: 0x436044 });
    const trunkMat = new THREE.MeshLambertMaterial({ color: 0x553e2b });
    const signalRedMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const signalGreenMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const roadSignTex = makeRoadSignAtlasTex();
    const shopSignTex = makeShopSignAtlasTex();
    this.ownedTextures.push(roadSignTex, shopSignTex.map, shopSignTex.emissive);

    const roadSignMat = new THREE.MeshLambertMaterial({
      map: roadSignTex,
      alphaTest: 0.5,
    });
    const shopSignMat = new THREE.MeshStandardMaterial({
      map: shopSignTex.map,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: shopSignTex.emissive,
      emissiveIntensity: 0.35,
      roughness: 0.65,
      metalness: 0.08,
    });
    this.litMats.push(shopSignMat);

    this.ownedMaterials.push(
      roofMat,
      monumentMat,
      plazaMat,
      beaconMat,
      postMat,
      darkMetalMat,
      canopyMat,
      awningMat,
      containerMat,
      carBodyMat,
      carGlassMat,
      shelterGlassMat,
      curbMat,
      zebraMat,
      fenceMat,
      benchMat,
      foliageConiferMat,
      foliageRoundMat,
      trunkMat,
      signalRedMat,
      signalGreenMat,
      roadSignMat,
      shopSignMat
    );

    this.detailLevel = getDetailLevel(gfx.preset);

    for (const city of world.manifest.cities) {
      const bundle = this.buildCity(city, {
        panelMat,
        towerMat,
        lowBrickMat,
        woodHouseMat,
        industrialMat,
        monumentMat,
        plazaMat,
        beaconMat,
        postMat,
        darkMetalMat,
        canopyMat,
        awningMat,
        containerMat,
        carBodyMat,
        carGlassMat,
        shelterGlassMat,
        curbMat,
        zebraMat,
        fenceMat,
        benchMat,
        foliageConiferMat,
        foliageRoundMat,
        trunkMat,
        signalRedMat,
        signalGreenMat,
        roadSignMat,
        shopSignMat,
      });
      this.group.add(bundle.group);
      this.cityBundles.push(bundle);
    }
  }

  private finalizeInstanced(im: THREE.InstancedMesh, hasColor = false): void {
    im.instanceMatrix.needsUpdate = true;
    if (hasColor && im.instanceColor) im.instanceColor.needsUpdate = true;
    // Пересчитываем boundingSphere по всем матрицам инстансов, чтобы камера не отсекала весь город при повороте
    im.computeBoundingSphere();
    im.frustumCulled = true;
  }

  public updateGraphics(gfx: GraphicsSettings): void {
    this.drawDistance = gfx.drawDistance;
    this.detailLevel = getDetailLevel(gfx.preset);
    for (const b of this.cityBundles) {
      b.lastMidVis = null;
      b.lastHighVis = null;
    }
  }

  public getDebugStats(): {
    cities: number;
    totalMeshes: number;
    visibleMeshes: number;
    totalInstances: number;
    detailLevel: 0 | 1 | 2;
    drawDistance: number;
  } {
    let totalMeshes = 0;
    let visibleMeshes = 0;
    let totalInstances = 0;
    for (const b of this.cityBundles) {
      b.group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          totalMeshes++;
          if (b.group.visible && obj.visible) visibleMeshes++;
          if (obj instanceof THREE.InstancedMesh) totalInstances += obj.count;
        }
      });
    }
    return {
      cities: this.cityBundles.length,
      totalMeshes,
      visibleMeshes,
      totalInstances,
      detailLevel: this.detailLevel,
      drawDistance: this.drawDistance,
    };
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

  private isPointBlocked(city: CitySpec, wx: number, wz: number, margin: number): boolean {
    if (this.world.isInsideWaterWorld(wx, wz, 0.12)) return true;
    if (this.world.isOnBridgeWorld(wx, wz)) return true;
    const rd = this.world.getRoadDistWorld(wx, wz);
    if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + margin) return true;
    if (Math.hypot(wx - city.spawnX, wz - city.spawnZ) < 28 + margin) return true;
    for (const poi of this.world.manifest.pois) {
      if (Math.hypot(wx - poi.x, wz - poi.z) < poi.radiusM + margin) return true;
    }
    return false;
  }

  // Проверяем центр и 4 повёрнутых угла здания, чтобы углы длинных корпусов не лезли на дорогу или POI
  private isBuildingBlocked(
    city: CitySpec,
    wx: number,
    wz: number,
    w: number,
    d: number,
    rotY: number,
    extraMargin = 4.5
  ): boolean {
    if (city.id === 'moscow') {
      const lx = wx - city.centerX;
      const lz = wz - city.centerZ;
      const pad = Math.hypot(w, d) * 0.5 + 26;
      const rx = 1760 - pad;
      const rz = 1900 - pad;
      if (rx <= 0 || rz <= 0 || (lx * lx) / (rx * rx) + (lz * lz) / (rz * rz) > 1.0) {
        return true;
      }
      // Защитные зоны знаковых ансамблей Москвы (Кремль, Василий Блаженный, Сити, Останкино, МГУ, МИД, Котельническая, Лужники, Поклонная)
      const zones: Array<[number, number, number]> = [
        [-128, -72, 132],
        [46, -48, 38],
        [-670, -155, 135],
        [250, -1180, 62],
        [-720, 840, 108],
        [-550, 95, 58],
        [315, 78, 54],
        [-640, 290, 92],
        [-1280, -105, 68],
      ];
      const bRad = Math.hypot(w, d) * 0.5;
      for (let i = 0; i < zones.length; i++) {
        const [zx, zz, zr] = zones[i];
        if (Math.hypot(lx - zx, lz - zz) < zr + bRad) return true;
      }
    } else if (city.id === 'kamen_na_obi') {
      const lx = wx - city.centerX;
      const lz = wz - city.centerZ;
      const bRad = Math.hypot(w, d) * 0.5;
      // Компактная вытянутая вдоль Оби граница города (между ЖД и берегом Оби)
      if (lx < -265 || lx > 165 || Math.abs(lz) > 495) return true;
      // Коридор железной дороги x = -295
      if (Math.abs(lx + 295) < 16 + bRad) return true;
      // Защитные зоны доминант (элеватор, вокзал, водонапорная башня, ДК+площадь, Покровский храм)
      const zones: Array<[number, number, number]> = [
        [100, -345, 58],
        [-268, -95, 42],
        [-268, -182, 22],
        [-35, -125, 50],
        [100, 155, 28],
      ];
      for (let i = 0; i < zones.length; i++) {
        const [zx, zz, zr] = zones[i];
        if (Math.hypot(lx - zx, lz - zz) < zr + bRad) return true;
      }
    } else if (city.id === 'vladivostok') {
      const lx = wx - city.centerX;
      const lz = wz - city.centerZ;
      const bRad = Math.hypot(w, d) * 0.5;
      // Береговые и сопочные границы Владивостока (восточнее начинается порт и бухта Золотой Рог)
      if (lx < -520 || lx > 145 || Math.abs(lz) > 460) return true;
      // Защитные зоны телевышки, видовой «Орлиное Гнездо», кранов порта, ростральной колонны и маяка
      const zones: Array<[number, number, number]> = [
        [-135, -210, 32],
        [-55, -245, 34],
        [158, -110, 26],
        [164, -195, 26],
        [170, -280, 26],
        [18, 165, 28],
        [82, 325, 24],
      ];
      for (let i = 0; i < zones.length; i++) {
        const [zx, zz, zr] = zones[i];
        if (Math.hypot(lx - zx, lz - zz) < zr + bRad) return true;
      }
    } else if (city.hasRingRoad && city.ringRadiusM) {
      const dist = Math.hypot(wx - city.centerX, wz - city.centerZ);
      if (dist + Math.hypot(w, d) * 0.5 > city.ringRadiusM - 24) return true;
    }
    if (this.isPointBlocked(city, wx, wz, extraMargin)) return true;
    const cos = Math.cos(rotY);
    const sin = Math.sin(rotY);
    const hw = w * 0.5;
    const hd = d * 0.5;
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const cx = wx + sx * hw * cos + sz * hd * sin;
        const cz = wz - sx * hw * sin + sz * hd * cos;
        if (this.isPointBlocked(city, cx, cz, extraMargin)) return true;
      }
    }
    return false;
  }

  private buildCity(
    city: CitySpec,
    mats: {
      panelMat: THREE.Material;
      towerMat: THREE.Material;
      lowBrickMat: THREE.Material;
      woodHouseMat: THREE.Material;
      industrialMat: THREE.Material;
      monumentMat: THREE.Material;
      plazaMat: THREE.Material;
      beaconMat: THREE.Material;
      postMat: THREE.Material;
      darkMetalMat: THREE.Material;
      canopyMat: THREE.Material;
      awningMat: THREE.Material;
      containerMat: THREE.Material;
      carBodyMat: THREE.Material;
      carGlassMat: THREE.Material;
      shelterGlassMat: THREE.Material;
      curbMat: THREE.Material;
      zebraMat: THREE.Material;
      fenceMat: THREE.Material;
      benchMat: THREE.Material;
      foliageConiferMat: THREE.Material;
      foliageRoundMat: THREE.Material;
      trunkMat: THREE.Material;
      signalRedMat: THREE.Material;
      signalGreenMat: THREE.Material;
      roadSignMat: THREE.Material;
      shopSignMat: THREE.Material;
    }
  ): CityGroupBundle {
    const grp = new THREE.Group();
    // Слои детализации переключаются в рантайме по пресету графики и дистанции до города
    const midDetailObjects: THREE.Object3D[] = [];
    const highDetailObjects: THREE.Object3D[] = [];

    const panels: BuildingBox[] = [];
    const towers: BuildingBox[] = [];
    const lowBricks: BuildingBox[] = [];
    const woodHouses: BuildingBox[] = [];
    const industrials: BuildingBox[] = [];

    const busStops: PlacedProp[] = [];
    const kiosks: PlacedProp[] = [];
    const benches: PlacedProp[] = [];
    const containers: PlacedProp[] = [];
    const parkedCars: PlacedProp[] = [];
    const plazaPads: PlacedProp[] = [];
    const coniferTrees: PlacedProp[] = [];
    const roundTrees: PlacedProp[] = [];

    const tryAdd = (
      list: BuildingBox[],
      lx: number,
      lz: number,
      w: number,
      h: number,
      d: number,
      rotY: number,
      tint: number,
      opts?: {
        hasCanopy?: boolean;
        canopyDir?: 1 | -1;
        hasBalconies?: boolean;
        hasShopSign?: boolean;
        extraMargin?: number;
      }
    ): boolean => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.isBuildingBlocked(city, wx, wz, w, d, rotY, opts?.extraMargin ?? 4.5)) return false;
      const wy = this.world.sampleWorldHeight(wx, wz);
      list.push({
        wx,
        wz,
        wy,
        w,
        h,
        d,
        rotY,
        tint,
        hasCanopy: opts?.hasCanopy,
        canopyDir: opts?.canopyDir,
        hasBalconies: opts?.hasBalconies,
        hasShopSign: opts?.hasShopSign,
      });
      this.world.addWorldCollider(wx, wz, Math.max(w, d) * 0.44, h, 'building', false);
      return true;
    };

    const addTree = (lx: number, lz: number, kind: 'conifer' | 'round', s = 1.0, checkMargin = 3.5) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.isPointBlocked(city, wx, wz, checkMargin)) return;
      const y = this.world.sampleWorldHeight(wx, wz);
      const target = kind === 'conifer' ? coniferTrees : roundTrees;
      target.push({ x: lx, y, z: lz, rotY: hash2i(Math.round(lx), Math.round(lz)) * Math.PI * 2, sx: s, sy: s, sz: s });
    };

    const addBench = (lx: number, lz: number, rotY: number) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.world.isInsideWaterWorld(wx, wz, 0.12) || this.world.isOnBridgeWorld(wx, wz)) return;
      const rd = this.world.getRoadDistWorld(wx, wz);
      if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + 0.8) return;
      benches.push({ x: lx, y: this.world.sampleWorldHeight(wx, wz), z: lz, rotY });
    };

    const addBusStop = (lx: number, lz: number, rotY: number) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.world.isInsideWaterWorld(wx, wz, 0.12) || this.world.isOnBridgeWorld(wx, wz)) return;
      busStops.push({ x: lx, y: this.world.sampleWorldHeight(wx, wz), z: lz, rotY });
    };

    const addKiosk = (lx: number, lz: number, rotY: number, color: number) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.isPointBlocked(city, wx, wz, 1.5)) return;
      kiosks.push({ x: lx, y: this.world.sampleWorldHeight(wx, wz), z: lz, rotY, color });
    };

    const addParkedCar = (lx: number, lz: number, rotY: number, color: number) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.isPointBlocked(city, wx, wz, 1.8)) return;
      parkedCars.push({ x: lx, y: this.world.sampleWorldHeight(wx, wz), z: lz, rotY, color });
    };

    const addContainer = (lx: number, lz: number, layer: number, rotY: number, color: number) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.world.isInsideWaterWorld(wx, wz, 0.12) || this.world.isOnBridgeWorld(wx, wz)) return;
      const rd = this.world.getRoadDistWorld(wx, wz);
      if (rd && rd.dist < rd.width * 0.5 + rd.shoulder + 2.5) return;
      const baseH = this.world.sampleWorldHeight(wx, wz);
      containers.push({ x: lx, y: baseH + layer * 2.65, z: lz, rotY, color });
    };

    const addPlazaPad = (lx: number, lz: number, w: number, d: number, rotY = 0) => {
      const wx = city.centerX + lx;
      const wz = city.centerZ + lz;
      if (this.world.isInsideWaterWorld(wx, wz, 0.12)) return;
      plazaPads.push({ x: lx, y: this.world.sampleWorldHeight(wx, wz) + 0.04, z: lz, rotY, sx: w, sy: 0.22, sz: d });
    };

    // Хелпер: П-образный советский жилой двор с деревьями, лавочками и карманом парковки
    const addCourtyardBlock = (cx: number, cz: number, facing: 'n' | 's', scale = 1, floorsBase = 10) => {
      const rot = facing === 's' ? 0 : Math.PI;
      const s = facing === 's' ? 1 : -1;
      const mainW = 46 * scale;
      const wingD = 32 * scale;
      const thick = 12;
      const hMain = (floorsBase + 2) * 3.15;
      const hWing = floorsBase * 3.15;
      tryAdd(panels, cx, cz - s * 22 * scale, mainW, hMain, thick, rot, 0.94, {
        hasCanopy: true,
        canopyDir: facing === 's' ? 1 : -1,
        hasBalconies: true,
      });
      tryAdd(panels, cx - (mainW * 0.5 - thick * 0.5) - 2, cz, wingD, hWing, thick, Math.PI * 0.5, 0.89, {
        hasBalconies: true,
      });
      tryAdd(panels, cx + (mainW * 0.5 - thick * 0.5) + 2, cz, wingD, hWing, thick, Math.PI * 0.5, 0.97, {
        hasBalconies: true,
      });
      // Внутри двора: зелёный периметр, лавочки и пара припаркованных машин
      addTree(cx - 10 * scale, cz - s * 4, 'conifer', 0.95);
      addTree(cx + 10 * scale, cz - s * 4, 'conifer', 0.9);
      addTree(cx, cz - s * 8, 'round', 1.05);
      addBench(cx - 5, cz + s * 2, rot);
      addBench(cx + 5, cz + s * 2, rot);
      addParkedCar(cx - 8, cz + s * 11, Math.PI * 0.5, 0x9ca3af);
      addParkedCar(cx - 2, cz + s * 11, Math.PI * 0.5, 0x8b2e2e);
      addParkedCar(cx + 5, cz + s * 11, Math.PI * 0.5, 0x2f4f6b);
    };

    const carPalette = [0xc9cdd4, 0x8c2d2d, 0x2d4b6e, 0x4b5563, 0xa89259, 0x2f5441];
    const containerPalette = [0x9b3a2e, 0x2e5b7d, 0xb8862d, 0x3b6951, 0x5c6670];

    // =========================================================================
    // 1. МАСТЕР-ПЛАН ПО ГОРОДАМ (100% детерминированные координаты)
    // =========================================================================
    if (city.id === 'moscow') {
      // 1a. Исторический центр внутри Садового кольца (малоэтажная/среднеэтажная кирпичная застройка)
      for (let gx = -440; gx <= 440; gx += 68) {
        for (let gz = -420; gz <= 420; gz += 68) {
          if ((gx * gx) / (445 * 445) + (gz * gz) / (425 * 425) > 0.96) continue;
          const h = 15 + (Math.abs(gx * 3 + gz) % 4) * 4.5;
          const w = 34 + (Math.abs(gx) % 2) * 8;
          const d = 16 + (Math.abs(gz) % 2) * 6;
          tryAdd(lowBricks, gx, gz, w, h, d, (gx + gz) % 136 === 0 ? 0 : Math.PI * 0.5, 0.92 + ((Math.abs(gx + gz) % 5) * 0.03), {
            hasCanopy: true,
            canopyDir: gz > 0 ? -1 : 1,
            hasShopSign: Math.abs(gz) < 220 && (gx + gz) % 136 === 0,
          });
        }
      }

      // 1b. Парадная застройка вдоль главных вылетных магистралей (Кутузовский, Энтузиастов, Варшавка, Тверская/Ленинградка, Ярославка, Волгоградский, Ленинский)
      const placeAvenueRow = (
        x0: number,
        z0: number,
        x1: number,
        z1: number,
        offset: number,
        step: number,
        minFloors: number,
        maxFloors: number
      ) => {
        const dx = x1 - x0;
        const dz = z1 - z0;
        const len = Math.hypot(dx, dz);
        const ux = dx / len;
        const uz = dz / len;
        const nx = -uz;
        const nz = ux;
        const yaw = Math.atan2(ux, uz);
        const count = Math.floor(len / step);
        for (let i = 1; i < count; i++) {
          const dist = i * step;
          const bx = x0 + ux * dist;
          const bz = z0 + uz * dist;
          const isTower = i % 4 === 0;
          const h = (minFloors + ((i * 3) % (maxFloors - minFloors + 1))) * 3.1;
          for (const side of [-1, 1]) {
            const lx = bx + nx * side * offset;
            const lz = bz + nz * side * offset;
            const list = isTower ? towers : panels;
            tryAdd(list, lx, lz, isTower ? 28 : 42, h, 14, yaw + Math.PI * 0.5, 0.9 + (i % 3) * 0.04, {
              hasCanopy: true,
              canopyDir: side > 0 ? -1 : 1,
              hasBalconies: !isTower,
              hasShopSign: !isTower && i % 2 === 0,
            });
            addTree(bx + nx * side * 21, bz + nz * side * 21, i % 2 === 0 ? 'round' : 'conifer', 0.98, 2.0);
          }
        }
      };
      placeAvenueRow(0, 0, 1700, 0, 48, 86, 8, 13);        // Шоссе Энтузиастов
      placeAvenueRow(0, 0, -1700, 0, 48, 86, 9, 15);       // Кутузовский проспект
      placeAvenueRow(0, 0, 0, 1840, 46, 90, 9, 14);        // Варшавское шоссе
      placeAvenueRow(-310, -350, -1180, -1320, 46, 90, 9, 15); // Тверская / Ленинградское (от СЗ дуги Садового)
      placeAvenueRow(0, 0, 740, -1680, 46, 92, 9, 15);     // Ярославское / ВДНХ
      placeAvenueRow(0, 0, -135, -1840, 46, 96, 9, 14);    // Дмитровское шоссе
      placeAvenueRow(-260, 460, -1180, 1340, 46, 92, 10, 16); // Ленинский проспект
      placeAvenueRow(480, 145, 1580, 700, 46, 92, 8, 13);     // Волгоградский проспект

      // 1c. Плотные спальные микрорайоны (П-образные дворы) между Садовым, ТТК и МКАД
      for (let cx = -1520; cx <= 1520; cx += 210) {
        for (let cz = -1680; cz <= 1680; cz += 210) {
          // Пропускаем центр (там историческая застройка) и всё вне эллипса МКАД
          const normCenter = (cx * cx) / (490 * 490) + (cz * cz) / (470 * 470);
          const normMkad = (cx * cx) / (1660 * 1660) + (cz * cz) / (1800 * 1800);
          if (normCenter < 1.05 || normMkad > 0.94) continue;
          // Восточный промышленный пояс вокруг гаража (960, 120) — оставляем под цеха и ГСК
          if (cx > 720 && cx < 1380 && cz > -160 && cz < 420) continue;
          // Парковые зоны: Сокольники/ВДНХ-Останкино, Парк Победы, Воробьёвы горы
          if (Math.hypot(cx - 250, cz + 1180) < 230) continue;
          if (Math.hypot(cx + 1280, cz + 105) < 180) continue;
          if (Math.hypot(cx + 720, cz - 840) < 185) continue;

          const openDir = (['n', 's'] as const)[Math.abs(Math.round((cx + cz) / 210)) % 2];
          const floors = normMkad > 0.55 ? 14 + (Math.abs(cx * 2 + cz) % 4) * 2 : 11 + (Math.abs(cx + cz) % 3) * 2;
          addCourtyardBlock(cx, cz, openDir, 0.9 + (Math.abs(cx) % 3) * 0.04, floors);
        }
      }

      // 1d. Восточная промзона и ряды ГСК рядом с гаражом (960, 120)
      for (const lz of [-80, 260, 340]) {
        tryAdd(industrials, 1080, lz, 72, 13, 26, 0, 0.92);
        tryAdd(industrials, 1210, lz, 64, 12, 26, 0, 0.86);
      }
      for (let r = 0; r < 4; r++) {
        tryAdd(industrials, 1120, 45 + r * 28, 66, 4.8, 9.0, 0, 0.84 + r * 0.04);
      }
      for (let i = 0; i < 8; i++) {
        addContainer(1040 + i * 14, -30, 0, 0, containerPalette[i % containerPalette.length]);
        if (i % 2 === 0) addContainer(1040 + i * 14, -30, 1, 0, containerPalette[(i + 2) % containerPalette.length]);
      }

      // 1e. Зелёные парковые пояса (Лужники/Парк Горького, Воробьёвы горы, ВДНХ/Останкино, Парк Победы, набережные)
      const parkClusters: Array<[number, number, number, number]> = [
        [-640, 290, 165, 22],   // вокруг Лужников
        [-430, 380, 110, 16],   // Парк Горького
        [-720, 740, 150, 18],   // Воробьёвы горы
        [250, -1180, 195, 26],  // Останкинский парк / ВДНХ
        [-1280, -105, 160, 22], // Парк Победы
        [80, -120, 65, 10],     // Зарядье / сквер у Кремля
      ];
      for (const [px, pz, rad, cnt] of parkClusters) {
        for (let i = 0; i < cnt; i++) {
          const a = (i / cnt) * Math.PI * 2;
          const rr = rad * (0.45 + hash2i(px + i * 7, pz - i * 3) * 0.55);
          addTree(
            px + Math.cos(a) * rr,
            pz + Math.sin(a) * rr,
            i % 2 === 0 ? 'conifer' : 'round',
            0.95 + hash2i(i, px) * 0.45,
            2.5
          );
        }
      }

      // 1f. Остановки, киоски и парковка вдоль главных проспектов
      for (const x of [-1420, -1100, -520, 240, 620, 1280, 1560]) {
        addBusStop(x, -12.6, 0);
        addBusStop(x + 28, 12.6, Math.PI);
      }
      for (const z of [320, 720, 1220, 1560]) {
        addBusStop(-12.2, z, Math.PI * 0.5);
        addBusStop(12.2, z + 24, -Math.PI * 0.5);
      }
      for (const [kx, kz, kr] of [
        [340, -24, 0],
        [-340, 24, Math.PI],
        [720, -24, 0],
        [-1120, 24, Math.PI],
        [24, 620, -Math.PI * 0.5],
      ] as const) {
        addKiosk(kx, kz, kr, 0x1d4ed8);
      }
      for (let i = 0; i < 10; i++) {
        addParkedCar(260 + i * 8, 16.5, Math.PI * 0.5, carPalette[i % carPalette.length]);
        addParkedCar(-280 - i * 8, -16.5, -Math.PI * 0.5, carPalette[(i + 3) % carPalette.length]);
      }
    } else if (city.id === 'kamen_na_obi') {
      // Центральная площадь перед Домом Культуры и обелиском Славы (-35, -125)
      addPlazaPad(-35, -122, 68, 64);
      for (const [tx, tz] of [
        [-10, -104],
        [-60, -104],
        [-10, -142],
        [-60, -142],
      ] as const) {
        addTree(tx, tz, 'conifer', 1.05);
      }
      addBench(-48, -108, 0);
      addBench(-22, -108, 0);

      // Советский кирпичный центр вдоль главной улицы kamen_main_ns (x = 35) и kamen_ave_ew (z = 0)
      for (const lz of [-210, -155, -95, 58, 112, 175, 212]) {
        tryAdd(lowBricks, 64, lz, 14, 11.5, 28, Math.PI * 0.5, 0.92 + (Math.abs(lz) % 3) * 0.04, {
          hasCanopy: true,
          canopyDir: -1,
          hasShopSign: true,
        });
        tryAdd(lowBricks, 6, lz, 14, 9.8, 26, Math.PI * 0.5, 0.94, {
          hasCanopy: true,
          canopyDir: 1,
          hasShopSign: lz % 2 === 0,
        });
      }
      // Компактная кирпичная застройка вдоль главного въезда kamen_ave_ew (z = ±28)
      for (const lx of [-150, -95, -25, 95, 130]) {
        for (const sz of [-1, 1]) {
          tryAdd(lowBricks, lx, sz * 28, 24, 10.5, 13, 0, 0.9 + (Math.abs(lx) % 3) * 0.04, {
            hasCanopy: true,
            canopyDir: sz > 0 ? -1 : 1,
            hasShopSign: true,
          });
        }
      }
      // Пара 5-этажных панелек в центре/на юге (реалистичный акцент райцентра, без небоскрёбов)
      for (const [px, pz, rot] of [
        [-105, 115, 0],
        [-105, 165, 0],
        [-115, -210, Math.PI * 0.5],
      ] as const) {
        tryAdd(panels, px, pz, 42, 15.5, 12.5, rot, 0.95, {
          hasCanopy: true,
          canopyDir: 1,
          hasBalconies: true,
        });
      }

      // Остановки, киоски и припаркованные машины
      addBusStop(-105, -10.5, 0);
      addBusStop(105, 10.5, Math.PI);
      addBusStop(46.5, -145, Math.PI * 0.5);
      addKiosk(16, 22, Math.PI, 0x991b1b);
      addKiosk(-12, -20, 0, 0x1e40af);
      addKiosk(152, 85, -Math.PI * 0.5, 0x166534);
      for (let i = 0; i < 5; i++) {
        addParkedCar(18, -80 + i * 9, 0, carPalette[i % carPalette.length]);
      }

      // Вытянутый частный сектор (деревянные сибирские избы) между ЖД (x=-220) и берегом (x=140)
      for (const rowZ of [-455, -408, -360, -312, -210, -162, -114, -66, 62, 108, 156, 204, 292, 340, 388, 436]) {
        for (const colX of [-248, -190, -148, -106, -64, -22, 68, 104, 136]) {
          const isFacingSouth = rowZ > 0;
          const tint = 0.86 + hash2i(colX, rowZ) * 0.24;
          const w = 10 + (Math.abs(colX + rowZ) % 2) * 2;
          const d = 8.5;
          const ok = tryAdd(woodHouses, colX, rowZ, w, 4.4, d, isFacingSouth ? 0 : Math.PI, tint, {
            extraMargin: 2.8,
          });
          if (ok) {
            addTree(colX + 8.5, rowZ + (isFacingSouth ? 6.5 : -6.5), hash2i(rowZ, colX) > 0.5 ? 'conifer' : 'round', 0.88, 1.5);
          }
        }
      }

      // Склады/ангары рядом с элеватором (севернее центра) и ЖД
      for (const lz of [-415, -370, -225]) {
        tryAdd(industrials, -252, lz, 18, 7.2, 28, Math.PI * 0.5, 0.9);
      }
      for (const lz of [-435, -395]) {
        tryAdd(industrials, 128, lz, 26, 7.5, 16, 0, 0.92);
      }

      // Прогулочный ряд деревьев и скамеек вдоль набережной Оби (x = 175)
      for (let lz = -440; lz <= 440; lz += 26) {
        if (Math.abs(lz) < 28) continue;
        addTree(175, lz, Math.abs(lz) % 52 === 0 ? 'conifer' : 'round', 1.0, 1.8);
        if (Math.abs(lz) % 52 === 0) addBench(179, lz, -Math.PI * 0.5);
      }
      // Лесная опушка западнее железной дороги (визуально отделяет город от сибирской тайги)
      for (let lz = -500; lz <= 500; lz += 34) {
        if (Math.abs(lz) < 24) continue;
        addTree(-322 - (Math.abs(lz) % 3) * 14, lz, Math.abs(lz) % 68 === 0 ? 'round' : 'conifer', 1.1 + hash2i(lz, 7) * 0.35, 2.2);
      }
    } else if (city.id === 'vladivostok') {
      // Техническая площадка у телевышки на сопке «Орлиное Гнездо» (-135, -210)
      tryAdd(industrials, -172, -210, 14, 7.5, 24, 0, 0.92);
      for (const [tx, tz] of [
        [-102, -195],
        [-102, -230],
        [-165, -175],
      ] as const) {
        addTree(tx, tz, 'conifer', 1.1);
      }

      // Плотная фасадная застройка вдоль главного проспекта vl_ave_ew (спуск к вантовому мосту)
      for (const lx of [-415, -355, -295, -225, -165, -20, 15]) {
        for (const sz of [-1, 1]) {
          const isTower = lx >= -165;
          const list = isTower ? towers : panels;
          const h = isTower ? 36 + (lx === -20 ? 14 : 0) : 26;
          tryAdd(list, lx, sz * 35, 34, h, 14, 0, 0.9 + (Math.abs(lx) % 3) * 0.05, {
            hasCanopy: true,
            canopyDir: sz > 0 ? -1 : 1,
            hasBalconies: !isTower,
            hasShopSign: !isTower || lx === -165,
          });
          addTree(lx, sz * 18, sz > 0 ? 'round' : 'conifer', 0.92, 1.5);
        }
      }

      // Вертикальная террасная улица vl_ave_ns (x = -80)
      for (const lz of [-315, -245, -155, -80, 82, 155, 230, 305]) {
        for (const sx of [-1, 1]) {
          const lx = -80 + sx * 36;
          tryAdd(panels, lx, lz, 38, 28 + (Math.abs(lz) % 4) * 4, 13, Math.PI * 0.5, 0.9, {
            hasCanopy: true,
            canopyDir: sx > 0 ? -1 : 1,
            hasBalconies: true,
            hasShopSign: Math.abs(lz) === 80 || Math.abs(lz) === 82,
          });
        }
      }

      // Южные террасные жилые микрорайоны на сопках
      for (const rowZ of [115, 200, 285]) {
        for (const colX of [-430, -340, -240, -165]) {
          addCourtyardBlock(colX, rowZ, rowZ === 200 ? 's' : 'n', 0.88, 10 + (Math.abs(colX) % 3) * 2);
        }
      }
      // Северные террасы (вид на Золотой Рог)
      for (const rowZ of [-115, -205, -295]) {
        for (const colX of [-440, -335, -245]) {
          tryAdd(panels, colX, rowZ, 44, 24 + (Math.abs(rowZ) % 2) * 8, 12, 0.0, 0.92, { hasBalconies: true });
          addTree(colX - 15, rowZ + 17, 'conifer', 1.0);
          addTree(colX + 15, rowZ + 17, 'round', 1.0);
        }
      }
      // Сопки — зелёные хвойные массивы вдоль серпантинов
      for (let i = 0; i < 36; i++) {
        const ang = (i / 36) * Math.PI * 2;
        const rx = 430 + hash2i(i, 11) * 70;
        const rz = 360 + hash2i(i, 19) * 65;
        addTree(Math.cos(ang) * rx - 80, Math.sin(ang) * rz, i % 3 === 0 ? 'round' : 'conifer', 1.08 + hash2i(i, 3) * 0.35, 2.0);
      }

      // Портовые склады и плотные штабели контейнеров вдоль берега Золотого Рога (севернее моста)
      for (const lz of [-250, -185, -120, -55]) {
        tryAdd(industrials, 82, lz, 44, 11.0, 20, 0, 0.88);
      }
      for (let row = 0; row < 5; row++) {
        for (let col = 0; col < 5; col++) {
          const lx = 68 + col * 14;
          const lz = -300 + row * 13;
          const c = containerPalette[(row + col) % containerPalette.length];
          addContainer(lx, lz, 0, 0, c);
          if ((row + col) % 2 === 0) addContainer(lx, lz, 1, 0, containerPalette[(row + col + 2) % containerPalette.length]);
          if (row % 2 === 1 && col % 2 === 1) {
            addContainer(lx, lz, 2, 0, containerPalette[(col + 1) % containerPalette.length]);
          }
        }
      }
      // Остановки, киоски и припаркованные машины
      addBusStop(-220, -10.5, 0);
      addBusStop(-15, 10.5, Math.PI);
      addBusStop(-91.5, -150, -Math.PI * 0.5);
      addKiosk(-104, 16, Math.PI, 0x0f766e);
      addKiosk(-56, -20, 0, 0x1d4ed8);
      for (let i = 0; i < 6; i++) {
        addParkedCar(-265 + i * 8, 14.5, Math.PI * 0.5, carPalette[i % carPalette.length]);
      }
    }

    // =========================================================================
    // 2. СБОРКА ЗДАНИЙ В InstancedMesh (низкое число draw calls)
    // =========================================================================
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    unitBox.translate(0, 0.5, 0);
    const roofSlab = new THREE.BoxGeometry(1.04, 1, 1.04);
    roofSlab.translate(0, 0.5, 0);
    this.ownedGeos.push(unitBox, roofSlab);

    const canopyRecs: PlacedProp[] = [];
    const balconyRecs: Array<{ x: number; y: number; z: number; w: number; d: number; rotY: number }> = [];
    const shopSignRecs: Array<{ x: number; y: number; z: number; rotY: number; w: number; h: number; kind: 0 | 1 | 2 | 3 }> = [];

    const buildInst = (list: BuildingBox[], mat: THREE.Material, roofThick: number) => {
      if (list.length === 0) return;
      const im = new THREE.InstancedMesh(unitBox, mat, list.length);
      const roofIm = new THREE.InstancedMesh(roofSlab, this.roofMat, list.length);

      const foundationDrop = city.hilliness > 0.5 ? 10.0 : 2.8;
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

        // Козырёк подъезда / входной группы на фасаде, обращённом к улице или двору
        if (b.hasCanopy) {
          const dir = b.canopyDir ?? 1;
          const off = b.d * 0.5 + 1.1;
          canopyRecs.push({
            x: lx + Math.sin(b.rotY) * dir * off,
            y: b.wy + 3.4,
            z: lz + Math.cos(b.rotY) * dir * off,
            rotY: b.rotY,
            sx: Math.min(8.5, b.w * 0.42),
            sy: 0.42,
            sz: 2.3,
          });
        }
        // Вывеска магазина/аптеки/кафе над входом со смещением +0.16 м от фасада (без Z-fighting)
        if (b.hasShopSign && b.hasCanopy) {
          const dir = b.canopyDir ?? 1;
          const off = b.d * 0.5 + 0.16;
          const kind = (Math.abs(Math.round(b.wx * 3 + b.wz * 7)) % 4) as 0 | 1 | 2 | 3;
          shopSignRecs.push({
            x: lx + Math.sin(b.rotY) * dir * off,
            y: b.wy + 4.45,
            z: lz + Math.cos(b.rotY) * dir * off,
            rotY: dir === 1 ? b.rotY : b.rotY + Math.PI,
            w: Math.min(7.8, b.w * 0.36),
            h: 1.15,
            kind,
          });
        }
        // Тонкий архитектурный пояс/карниз на средних панельных зданиях
        if (b.hasBalconies && b.h > 14) {
          balconyRecs.push({ x: lx, y: b.wy + b.h * 0.52, z: lz, w: b.w + 0.5, d: b.d + 0.5, rotY: b.rotY });
        }
      }
      this.finalizeInstanced(im, true);
      this.finalizeInstanced(roofIm);
      grp.add(im, roofIm);
    };

    buildInst(panels, mats.panelMat, 0.85);
    buildInst(towers, mats.towerMat, 1.15);
    buildInst(lowBricks, mats.lowBrickMat, 0.9);
    buildInst(industrials, mats.industrialMat, 0.65);

    // Козырьки входных групп
    if (canopyRecs.length > 0) {
      const cIm = new THREE.InstancedMesh(unitBox, mats.canopyMat, canopyRecs.length);
      for (let i = 0; i < canopyRecs.length; i++) {
        const p = canopyRecs[i];
        this._dummy.position.set(p.x, p.y, p.z);
        this._dummy.rotation.set(0, p.rotY, 0);
        this._dummy.scale.set(p.sx ?? 4, p.sy ?? 0.4, p.sz ?? 2);
        this._dummy.updateMatrix();
        cIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(cIm);
      grp.add(cIm);
      midDetailObjects.push(cIm);
    }

    // Межэтажные карнизы на панельных домах
    if (balconyRecs.length > 0) {
      const bIm = new THREE.InstancedMesh(unitBox, mats.curbMat, balconyRecs.length);
      for (let i = 0; i < balconyRecs.length; i++) {
        const r = balconyRecs[i];
        this._dummy.position.set(r.x, r.y, r.z);
        this._dummy.rotation.set(0, r.rotY, 0);
        this._dummy.scale.set(r.w, 0.45, r.d);
        this._dummy.updateMatrix();
        bIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(bIm);
      grp.add(bIm);
      highDetailObjects.push(bIm);
    }

    // Деревянные дома частного сектора: фундамент + двускатная крыша + печная труба + палисадник
    if (woodHouses.length > 0) {
      const houseIm = new THREE.InstancedMesh(unitBox, mats.woodHouseMat, woodHouses.length);
      const gableGeo = new THREE.ConeGeometry(0.76, 1.0, 4);
      gableGeo.rotateY(Math.PI * 0.25);
      gableGeo.translate(0, 0.5, 0);
      const fenceGeo = new THREE.BoxGeometry(1.0, 0.95, 0.16);
      this.ownedGeos.push(gableGeo, fenceGeo);
      const gableIm = new THREE.InstancedMesh(gableGeo, this.roofMat, woodHouses.length);
      const chimneyIm = new THREE.InstancedMesh(unitBox, mats.lowBrickMat, woodHouses.length);
      const fenceIm = new THREE.InstancedMesh(fenceGeo, mats.fenceMat, woodHouses.length * 2);
      const foundationDrop = city.hilliness > 0.5 ? 6.0 : 2.2;
      for (let i = 0; i < woodHouses.length; i++) {
        const b = woodHouses[i];
        const lx = b.wx - city.centerX;
        const lz = b.wz - city.centerZ;
        this._dummy.position.set(lx, b.wy - foundationDrop, lz);
        this._dummy.rotation.set(0, b.rotY, 0);
        this._dummy.scale.set(b.w, b.h + foundationDrop, b.d);
        this._dummy.updateMatrix();
        houseIm.setMatrixAt(i, this._dummy.matrix);
        this._tintColor.setRGB(b.tint, b.tint, b.tint);
        houseIm.setColorAt(i, this._tintColor);

        this._dummy.position.set(lx, b.wy + b.h, lz);
        this._dummy.scale.set(b.w * 1.12, 2.35, b.d * 1.12);
        this._dummy.updateMatrix();
        gableIm.setMatrixAt(i, this._dummy.matrix);

        this._dummy.position.set(lx + 1.5, b.wy + b.h + 1.3, lz - 0.8);
        this._dummy.scale.set(0.75, 1.8, 0.75);
        this._dummy.updateMatrix();
        chimneyIm.setMatrixAt(i, this._dummy.matrix);

        for (let s = 0; s < 2; s++) {
          const sign = s === 0 ? -1 : 1;
          const off = b.d * 0.5 + 3.6;
          this._dummy.position.set(
            lx + Math.sin(b.rotY) * sign * off,
            b.wy + 0.48,
            lz + Math.cos(b.rotY) * sign * off
          );
          this._dummy.rotation.set(0, b.rotY, 0);
          this._dummy.scale.set(b.w * 1.35, 1, 1);
          this._dummy.updateMatrix();
          fenceIm.setMatrixAt(i * 2 + s, this._dummy.matrix);
        }
      }
      this.finalizeInstanced(houseIm, true);
      this.finalizeInstanced(gableIm);
      this.finalizeInstanced(chimneyIm);
      this.finalizeInstanced(fenceIm);
      grp.add(houseIm, gableIm, chimneyIm, fenceIm);
      midDetailObjects.push(fenceIm);
    }

    // Надстройки на крышах (лифтовые шахты / техэтажи)
    const roofProps = [...panels, ...towers];
    if (roofProps.length > 0) {
      const pentIm = new THREE.InstancedMesh(unitBox, mats.postMat, roofProps.length);
      for (let i = 0; i < roofProps.length; i++) {
        const b = roofProps[i];
        const lx = b.wx - city.centerX;
        const lz = b.wz - city.centerZ;
        this._dummy.position.set(lx, b.wy + b.h + 0.9, lz);
        this._dummy.rotation.set(0, b.rotY, 0);
        this._dummy.scale.set(b.w * 0.28, 2.5 + (i % 3) * 0.65, b.d * 0.34);
        this._dummy.updateMatrix();
        pentIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(pentIm);
      grp.add(pentIm);
    }

    // Мощёные площади под ключевыми ансамблями
    if (plazaPads.length > 0) {
      const pIm = new THREE.InstancedMesh(unitBox, mats.plazaMat, plazaPads.length);
      for (let i = 0; i < plazaPads.length; i++) {
        const p = plazaPads[i];
        this._dummy.position.set(p.x, p.y - 0.14, p.z);
        this._dummy.rotation.set(0, p.rotY, 0);
        this._dummy.scale.set(p.sx ?? 40, p.sy ?? 0.22, p.sz ?? 40);
        this._dummy.updateMatrix();
        pIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(pIm);
      grp.add(pIm);
    }

    // Морские контейнеры в порту Владивостока и на складской базе Москвы
    if (containers.length > 0) {
      const contIm = new THREE.InstancedMesh(unitBox, mats.containerMat, containers.length);
      for (let i = 0; i < containers.length; i++) {
        const c = containers[i];
        this._dummy.position.set(c.x, c.y, c.z);
        this._dummy.rotation.set(0, c.rotY, 0);
        this._dummy.scale.set(12.0, 2.6, 2.55);
        this._dummy.updateMatrix();
        contIm.setMatrixAt(i, this._dummy.matrix);
        this._tintColor.setHex(c.color ?? 0x2e5b7d);
        contIm.setColorAt(i, this._tintColor);
      }
      this.finalizeInstanced(contIm, true);
      grp.add(contIm);
    }

    // Остановки общественного транспорта (навес + стеклянная стенка + скамья)
    if (busStops.length > 0) {
      const roofIm = new THREE.InstancedMesh(unitBox, mats.darkMetalMat, busStops.length);
      const wallIm = new THREE.InstancedMesh(unitBox, mats.shelterGlassMat, busStops.length);
      const benchIm = new THREE.InstancedMesh(unitBox, mats.benchMat, busStops.length);
      for (let i = 0; i < busStops.length; i++) {
        const bs = busStops[i];
        this._dummy.rotation.set(0, bs.rotY, 0);
        this._dummy.position.set(bs.x, bs.y + 2.55, bs.z);
        this._dummy.scale.set(5.4, 0.22, 2.2);
        this._dummy.updateMatrix();
        roofIm.setMatrixAt(i, this._dummy.matrix);

        this._dummy.position.set(bs.x - Math.sin(bs.rotY) * 0.9, bs.y + 0.1, bs.z - Math.cos(bs.rotY) * 0.9);
        this._dummy.scale.set(5.0, 2.45, 0.12);
        this._dummy.updateMatrix();
        wallIm.setMatrixAt(i, this._dummy.matrix);

        this._dummy.position.set(bs.x - Math.sin(bs.rotY) * 0.45, bs.y + 0.42, bs.z - Math.cos(bs.rotY) * 0.45);
        this._dummy.scale.set(3.4, 0.16, 0.55);
        this._dummy.updateMatrix();
        benchIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(roofIm);
      this.finalizeInstanced(wallIm);
      this.finalizeInstanced(benchIm);
      grp.add(roofIm, wallIm, benchIm);
      midDetailObjects.push(roofIm, wallIm, benchIm);
    }

    // Уличные киоски и лавочки
    if (kiosks.length > 0) {
      const kBodyIm = new THREE.InstancedMesh(unitBox, mats.containerMat, kiosks.length);
      const kAwningIm = new THREE.InstancedMesh(unitBox, mats.awningMat, kiosks.length);
      for (let i = 0; i < kiosks.length; i++) {
        const k = kiosks[i];
        this._dummy.rotation.set(0, k.rotY, 0);
        this._dummy.position.set(k.x, k.y, k.z);
        this._dummy.scale.set(4.2, 2.8, 3.0);
        this._dummy.updateMatrix();
        kBodyIm.setMatrixAt(i, this._dummy.matrix);
        this._tintColor.setHex(k.color ?? 0x1d4ed8);
        kBodyIm.setColorAt(i, this._tintColor);

        this._dummy.position.set(k.x + Math.sin(k.rotY) * 0.8, k.y + 2.55, k.z + Math.cos(k.rotY) * 0.8);
        this._dummy.scale.set(4.4, 0.28, 2.2);
        this._dummy.updateMatrix();
        kAwningIm.setMatrixAt(i, this._dummy.matrix);

        shopSignRecs.push({
          x: k.x + Math.sin(k.rotY) * 1.66,
          y: k.y + 3.05,
          z: k.z + Math.cos(k.rotY) * 1.66,
          rotY: k.rotY,
          w: 3.2,
          h: 0.62,
          kind: (Math.abs(i + city.name.length) % 4) as 0 | 1 | 2 | 3,
        });
      }
      this.finalizeInstanced(kBodyIm, true);
      this.finalizeInstanced(kAwningIm);
      grp.add(kBodyIm, kAwningIm);
      midDetailObjects.push(kBodyIm, kAwningIm);
    }

    // Вывески на зданиях и киосках (4 полосы общего атласа, один материал с подсветкой)
    if (shopSignRecs.length > 0) {
      for (let kind = 0; kind < 4; kind++) {
        const subset = shopSignRecs.filter((s) => s.kind === kind);
        if (subset.length === 0) continue;
        // В Canvas верхняя строка y=0..128 соответствует UV v=0.75..1.0
        const v1 = 1 - kind * 0.25;
        const v0 = v1 - 0.25;
        const sGeo = makeAtlasPlaneGeo(1, 1, 0, v0, 1, v1);
        this.ownedGeos.push(sGeo);
        const sIm = new THREE.InstancedMesh(sGeo, mats.shopSignMat, subset.length);
        for (let i = 0; i < subset.length; i++) {
          const s = subset[i];
          this._dummy.position.set(s.x, s.y, s.z);
          this._dummy.rotation.set(0, s.rotY, 0);
          this._dummy.scale.set(s.w, s.h, 1);
          this._dummy.updateMatrix();
          sIm.setMatrixAt(i, this._dummy.matrix);
        }
        this.finalizeInstanced(sIm);
        grp.add(sIm);
        highDetailObjects.push(sIm);
      }
    }

    if (benches.length > 0) {
      const bIm = new THREE.InstancedMesh(unitBox, mats.benchMat, benches.length);
      for (let i = 0; i < benches.length; i++) {
        const bn = benches[i];
        this._dummy.position.set(bn.x, bn.y + 0.36, bn.z);
        this._dummy.rotation.set(0, bn.rotY, 0);
        this._dummy.scale.set(2.2, 0.26, 0.55);
        this._dummy.updateMatrix();
        bIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(bIm);
      grp.add(bIm);
      highDetailObjects.push(bIm);
    }

    // Припаркованные силуэты машин во дворах и вдоль бульваров
    if (parkedCars.length > 0) {
      const cBodyIm = new THREE.InstancedMesh(unitBox, mats.carBodyMat, parkedCars.length);
      const cCabIm = new THREE.InstancedMesh(unitBox, mats.carGlassMat, parkedCars.length);
      for (let i = 0; i < parkedCars.length; i++) {
        const pc = parkedCars[i];
        this._dummy.rotation.set(0, pc.rotY, 0);
        this._dummy.position.set(pc.x, pc.y + 0.22, pc.z);
        this._dummy.scale.set(1.75, 0.68, 4.1);
        this._dummy.updateMatrix();
        cBodyIm.setMatrixAt(i, this._dummy.matrix);
        this._tintColor.setHex(pc.color ?? 0x9ca3af);
        cBodyIm.setColorAt(i, this._tintColor);

        this._dummy.position.set(pc.x, pc.y + 0.9, pc.z - Math.cos(pc.rotY) * 0.25);
        this._dummy.scale.set(1.52, 0.58, 2.05);
        this._dummy.updateMatrix();
        cCabIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(cBodyIm, true);
      this.finalizeInstanced(cCabIm);
      grp.add(cBodyIm, cCabIm);
      highDetailObjects.push(cBodyIm, cCabIm);
    }

    // =========================================================================
    // 3. ГОРОДСКАЯ ИНФРАСТРУКТУРА: тротуары, бордюры, зебры, светофоры
    // =========================================================================
    const aveDefs = this.world.roadMeshDefs.filter(
      (d) =>
        d.roadClass === 'city_avenue' &&
        Math.hypot(d.nodes[0].x - city.centerX, d.nodes[0].z - city.centerZ) < city.radiusM + 120
    );
    const curbRecs: Array<{ x: number; y: number; z: number; rotY: number; rotX: number; len: number }> = [];
    for (const ave of aveDefs) {
      const pts = ave.nodes;
      const sideOff = ave.widthM * 0.5 + 2.25;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 1) continue;
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        if (this.world.getOtherRoadDistWorld(mx, mz, ave.id) < 12) continue;
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const rx = -(b.z - a.z) / segLen;
        const rz = (b.x - a.x) / segLen;
        for (const side of [-1, 1]) {
          const sx = mx + rx * side * sideOff;
          const sz = mz + rz * side * sideOff;
          // Не ставим тротуарные бордюры на мостах и внутри русла рек
          if (this.world.isOnBridgeWorld(sx, sz) || this.world.isInsideWaterWorld(sx, sz, 0.08)) continue;
          const hyA = this.world.sampleWorldHeight(a.x + rx * side * sideOff, a.z + rz * side * sideOff);
          const hyB = this.world.sampleWorldHeight(b.x + rx * side * sideOff, b.z + rz * side * sideOff);
          curbRecs.push({
            x: sx - city.centerX,
            y: (hyA + hyB) * 0.5 + 0.08,
            z: sz - city.centerZ,
            rotY: yaw,
            rotX: -Math.atan2(hyB - hyA, segLen),
            len: segLen + 0.35,
          });
        }
      }
    }
    if (curbRecs.length > 0) {
      const curbGeo = new THREE.BoxGeometry(2.6, 0.24, 1.0);
      this.ownedGeos.push(curbGeo);
      const curbIm = new THREE.InstancedMesh(curbGeo, mats.curbMat, curbRecs.length);
      this._dummy.rotation.order = 'YXZ';
      for (let i = 0; i < curbRecs.length; i++) {
        const c = curbRecs[i];
        this._dummy.position.set(c.x, c.y, c.z);
        this._dummy.rotation.set(c.rotX, c.rotY, 0);
        this._dummy.scale.set(1, 1, c.len);
        this._dummy.updateMatrix();
        curbIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(curbIm);
      grp.add(curbIm);
      midDetailObjects.push(curbIm);
    }

    const junctions: Array<{ wx: number; wz: number; w: number }> =
      city.id === 'moscow'
        ? [
            { wx: city.centerX, wz: city.centerZ, w: 16 },
            { wx: city.centerX + 480, wz: city.centerZ, w: 14 },
            { wx: city.centerX - 480, wz: city.centerZ, w: 14 },
            { wx: city.centerX, wz: city.centerZ + 460, w: 14 },
            { wx: city.centerX + 1020, wz: city.centerZ, w: 16 },
            { wx: city.centerX - 1020, wz: city.centerZ, w: 16 },
            { wx: city.centerX, wz: city.centerZ + 980, w: 15 },
          ]
        : city.id === 'kamen_na_obi'
        ? [
            { wx: city.centerX + 35, wz: city.centerZ, w: 11.5 },
            { wx: city.centerX + 165, wz: city.centerZ, w: 10.5 },
            { wx: city.centerX - 220, wz: city.centerZ, w: 10.5 },
          ]
        : [
            { wx: city.centerX - 80, wz: city.centerZ, w: 12.5 },
            { wx: city.centerX + 42, wz: city.centerZ, w: 11.5 },
          ];

    const stripeGeo = new THREE.BoxGeometry(0.65, 0.08, 3.2);
    const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 5.2, 6);
    const headGeo = new THREE.BoxGeometry(0.55, 1.35, 0.42);
    const lensGeo = new THREE.BoxGeometry(0.28, 0.28, 0.48);
    this.ownedGeos.push(stripeGeo, poleGeo, headGeo, lensGeo);

    const stripeRecs: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    const poleRecs: Array<{ x: number; y: number; z: number }> = [];
    const greenRecs: Array<{ x: number; y: number; z: number }> = [];
    const redRecs: Array<{ x: number; y: number; z: number }> = [];

    for (const jn of junctions) {
      const jx = jn.wx - city.centerX;
      const jz = jn.wz - city.centerZ;
      const half = jn.w * 0.5 + 2.2;
      for (const dir of [-1, 1]) {
        const zCount = Math.floor(jn.w / 1.45);
        for (let k = 0; k < zCount; k++) {
          const off = -jn.w * 0.42 + (k / Math.max(1, zCount - 1)) * jn.w * 0.84;
          const sx1 = jn.wx + off;
          const sz1 = jn.wz + dir * half;
          stripeRecs.push({
            x: jx + off,
            y: this.world.sampleWorldHeight(sx1, sz1) + 0.17,
            z: jz + dir * half,
            rotY: 0,
          });
          const sx2 = jn.wx + dir * half;
          const sz2 = jn.wz + off;
          stripeRecs.push({
            x: jx + dir * half,
            y: this.world.sampleWorldHeight(sx2, sz2) + 0.17,
            z: jz + off,
            rotY: Math.PI * 0.5,
          });
        }
      }
      for (const [sx, sz, isGreen] of [
        [-half - 0.8, -half - 0.8, true],
        [half + 0.8, half + 0.8, false],
      ] as const) {
        const py = this.world.sampleWorldHeight(jn.wx + sx, jn.wz + sz);
        poleRecs.push({ x: jx + sx, y: py, z: jz + sz });
        if (isGreen) greenRecs.push({ x: jx + sx, y: py + 4.55, z: jz + sz });
        else redRecs.push({ x: jx + sx, y: py + 5.25, z: jz + sz });
      }
    }

    if (stripeRecs.length > 0) {
      const stripeIm = new THREE.InstancedMesh(stripeGeo, mats.zebraMat, stripeRecs.length);
      this._dummy.rotation.order = 'YXZ';
      for (let i = 0; i < stripeRecs.length; i++) {
        const s = stripeRecs[i];
        this._dummy.position.set(s.x, s.y, s.z);
        this._dummy.rotation.set(0, s.rotY, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        stripeIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(stripeIm);
      grp.add(stripeIm);
    }

    if (poleRecs.length > 0) {
      const poleIm = new THREE.InstancedMesh(poleGeo, mats.postMat, poleRecs.length);
      const headIm = new THREE.InstancedMesh(headGeo, mats.postMat, poleRecs.length);
      for (let i = 0; i < poleRecs.length; i++) {
        const p = poleRecs[i];
        this._dummy.position.set(p.x, p.y + 2.6, p.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        poleIm.setMatrixAt(i, this._dummy.matrix);

        this._dummy.position.set(p.x, p.y + 4.9, p.z);
        this._dummy.updateMatrix();
        headIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(poleIm);
      this.finalizeInstanced(headIm);
      grp.add(poleIm, headIm);
    }

    if (greenRecs.length > 0) {
      const gIm = new THREE.InstancedMesh(lensGeo, mats.signalGreenMat, greenRecs.length);
      for (let i = 0; i < greenRecs.length; i++) {
        const l = greenRecs[i];
        this._dummy.position.set(l.x, l.y, l.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        gIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(gIm);
      grp.add(gIm);
    }

    if (redRecs.length > 0) {
      const rIm = new THREE.InstancedMesh(lensGeo, mats.signalRedMat, redRecs.length);
      for (let i = 0; i < redRecs.length; i++) {
        const l = redRecs[i];
        this._dummy.position.set(l.x, l.y, l.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        rIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(rIm);
      grp.add(rIm);
    }

    // Дорожные знаки РФ: 0=пешеходный переход, 1=40 км/ч, 2=60 км/ч, 3=главная дорога
    // Две лицевые стороны с шагом 0.07 м дают читаемость с обеих полос без лишнего draw call на задник
    type RoadSignKind = 0 | 1 | 2 | 3;
    const roadSignRecs: Array<{ x: number; y: number; z: number; rotY: number; kind: RoadSignKind }> = [];
    const pushRoadSign = (wx: number, wz: number, rotY: number, kind: RoadSignKind) => {
      if (this.world.isInsideWaterWorld(wx, wz, 0.12) || this.world.isOnBridgeWorld(wx, wz)) return;
      const rd = this.world.getRoadDistWorld(wx, wz);
      if (rd && rd.dist < rd.width * 0.5 + 1.0) return;
      roadSignRecs.push({
        x: wx - city.centerX,
        y: this.world.sampleWorldHeight(wx, wz),
        z: wz - city.centerZ,
        rotY,
        kind,
      });
    };
    for (const jn of junctions) {
      const half = jn.w * 0.5 + 2.2;
      // Свободная от светофоров диагональ перекрёстка
      for (const [sx, sz, rotY] of [
        [-half - 1.0, half + 0.65, 0],
        [half + 1.0, -half - 0.65, 0],
        [half + 0.65, half + 1.0, Math.PI * 0.5],
        [-half - 0.65, -half - 1.0, Math.PI * 0.5],
      ] as const) {
        pushRoadSign(jn.wx + sx, jn.wz + sz, rotY, 0);
      }
      // Знаки «Главная дорога» на подходах к перекрёстку
      const approach = half + 19;
      for (const [sx, sz, rotY] of [
        [-jn.w * 0.5 - 1.5, -approach, 0],
        [jn.w * 0.5 + 1.5, approach, 0],
        [-approach, jn.w * 0.5 + 1.5, Math.PI * 0.5],
        [approach, -jn.w * 0.5 - 1.5, Math.PI * 0.5],
      ] as const) {
        pushRoadSign(jn.wx + sx, jn.wz + sz, rotY, 3);
      }
    }
    // Знаки ограничения скорости (40 / 60) вдоль проспектов по краю тротуара без перекрытия перекрёстков
    for (const ave of aveDefs) {
      const pts = ave.nodes;
      const sideOff = ave.widthM * 0.5 + 1.45;
      let accDist = 45;
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.z - a.z);
        if (segLen < 8) continue;
        accDist += segLen;
        if (accDist < 145) continue;
        const mx = (a.x + b.x) * 0.5;
        const mz = (a.z + b.z) * 0.5;
        if (this.world.getOtherRoadDistWorld(mx, mz, ave.id) < 16) continue;
        const rx = -(b.z - a.z) / segLen;
        const rz = (b.x - a.x) / segLen;
        const yaw = Math.atan2(b.x - a.x, b.z - a.z);
        const speedKind: RoadSignKind = Math.hypot(mx - city.centerX, mz - city.centerZ) < 280 ? 1 : 2;
        for (const side of [-1, 1]) {
          pushRoadSign(mx + rx * side * sideOff, mz + rz * side * sideOff, yaw, speedKind);
        }
        accDist = 0;
      }
    }

    if (roadSignRecs.length > 0) {
      const signPostGeo = new THREE.CylinderGeometry(0.055, 0.065, 3.0, 5);
      this.ownedGeos.push(signPostGeo);
      const signPostIm = new THREE.InstancedMesh(signPostGeo, mats.postMat, roadSignRecs.length);
      this._dummy.rotation.order = 'YXZ';
      for (let i = 0; i < roadSignRecs.length; i++) {
        const rs = roadSignRecs[i];
        this._dummy.position.set(rs.x, rs.y + 1.5, rs.z);
        this._dummy.rotation.set(0, 0, 0);
        this._dummy.scale.set(1, 1, 1);
        this._dummy.updateMatrix();
        signPostIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(signPostIm);
      grp.add(signPostIm);
      midDetailObjects.push(signPostIm);

      const signUVs: ReadonlyArray<[number, number, number, number]> = [
        [0, 0.5, 0.5, 1], // пешеходный переход
        [0.5, 0.5, 1, 1], // 40
        [0, 0, 0.5, 0.5], // 60
        [0.5, 0, 1, 0.5], // главная дорога
      ];
      for (let kind = 0; kind < 4; kind++) {
        const subset = roadSignRecs.filter((rs) => rs.kind === kind);
        if (subset.length === 0) continue;
        const [u0, v0, u1, v1] = signUVs[kind];
        const sz = kind === 3 ? 1.05 : 0.92;
        const faceGeo = makeAtlasPlaneGeo(sz, sz, u0, v0, u1, v1);
        this.ownedGeos.push(faceGeo);
        const faceIm = new THREE.InstancedMesh(faceGeo, mats.roadSignMat, subset.length * 2);
        for (let i = 0; i < subset.length; i++) {
          const rs = subset[i];
          const nx = Math.sin(rs.rotY) * 0.04;
          const nz = Math.cos(rs.rotY) * 0.04;
          this._dummy.scale.set(1, 1, 1);
          // Лицевая сторона +Z
          this._dummy.position.set(rs.x + nx, rs.y + 2.82, rs.z + nz);
          this._dummy.rotation.set(0, rs.rotY, 0);
          this._dummy.updateMatrix();
          faceIm.setMatrixAt(i * 2, this._dummy.matrix);
          // Обратная сторона -Z
          this._dummy.position.set(rs.x - nx, rs.y + 2.82, rs.z - nz);
          this._dummy.rotation.set(0, rs.rotY + Math.PI, 0);
          this._dummy.updateMatrix();
          faceIm.setMatrixAt(i * 2 + 1, this._dummy.matrix);
        }
        this.finalizeInstanced(faceIm);
        grp.add(faceIm);
        midDetailObjects.push(faceIm);
      }
    }

    // Упорядоченные городские деревья (хвойные ели и лиственные скверные деревья)
    const tTrunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 5);
    tTrunkGeo.translate(0, 1.6, 0);
    const tConiferGeo = new THREE.ConeGeometry(2.1, 6.2, 6);
    tConiferGeo.translate(0, 5.2, 0);
    const tRoundGeo = new THREE.DodecahedronGeometry(2.3, 0);
    tRoundGeo.translate(0, 4.9, 0);
    this.ownedGeos.push(tTrunkGeo, tConiferGeo, tRoundGeo);

    const allTrunks = coniferTrees.length + roundTrees.length;
    if (allTrunks > 0) {
      const tTrunkIm = new THREE.InstancedMesh(tTrunkGeo, mats.trunkMat, allTrunks);
      let idx = 0;
      for (const yt of coniferTrees) {
        const s = yt.sx ?? 1;
        this._dummy.position.set(yt.x, yt.y - 0.1, yt.z);
        this._dummy.rotation.set(0, yt.rotY, 0);
        this._dummy.scale.set(s, s, s);
        this._dummy.updateMatrix();
        tTrunkIm.setMatrixAt(idx++, this._dummy.matrix);
      }
      for (const yt of roundTrees) {
        const s = yt.sx ?? 1;
        this._dummy.position.set(yt.x, yt.y - 0.1, yt.z);
        this._dummy.rotation.set(0, yt.rotY, 0);
        this._dummy.scale.set(s, s, s);
        this._dummy.updateMatrix();
        tTrunkIm.setMatrixAt(idx++, this._dummy.matrix);
      }
      this.finalizeInstanced(tTrunkIm);
      grp.add(tTrunkIm);
    }
    if (coniferTrees.length > 0) {
      const cIm = new THREE.InstancedMesh(tConiferGeo, mats.foliageConiferMat, coniferTrees.length);
      for (let i = 0; i < coniferTrees.length; i++) {
        const yt = coniferTrees[i];
        const s = yt.sx ?? 1;
        this._dummy.position.set(yt.x, yt.y - 0.1, yt.z);
        this._dummy.rotation.set(0, yt.rotY, 0);
        this._dummy.scale.set(s, s, s);
        this._dummy.updateMatrix();
        cIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(cIm);
      grp.add(cIm);
    }
    if (roundTrees.length > 0) {
      const rIm = new THREE.InstancedMesh(tRoundGeo, mats.foliageRoundMat, roundTrees.length);
      for (let i = 0; i < roundTrees.length; i++) {
        const yt = roundTrees[i];
        const s = yt.sx ?? 1;
        this._dummy.position.set(yt.x, yt.y - 0.1, yt.z);
        this._dummy.rotation.set(0, yt.rotY, 0);
        this._dummy.scale.set(s, s, s);
        this._dummy.updateMatrix();
        rIm.setMatrixAt(i, this._dummy.matrix);
      }
      this.finalizeInstanced(rIm);
      grp.add(rIm);
    }

    // 4. Узнаваемая доминанта каждого города (видна с трассы за километры)
    let beaconMesh: THREE.Mesh | null = null;
    if (city.id === 'moscow') {
      beaconMesh = buildMoscowLandmarks({
        city,
        grp,
        world: this.world,
        ownedGeos: this.ownedGeos,
        ownedMaterials: this.ownedMaterials,
        beaconMat: mats.beaconMat,
        towerMat: mats.towerMat,
      });
    } else if (city.id === 'kamen_na_obi') {
      beaconMesh = buildKamenLandmarks({
        city,
        grp,
        world: this.world,
        ownedGeos: this.ownedGeos,
        ownedMaterials: this.ownedMaterials,
        ownedTextures: this.ownedTextures,
        beaconMat: mats.beaconMat,
        monumentMat: mats.monumentMat,
      });
    } else if (city.id === 'vladivostok') {
      beaconMesh = buildVladivostokLandmarks({
        city,
        grp,
        world: this.world,
        ownedGeos: this.ownedGeos,
        ownedMaterials: this.ownedMaterials,
        beaconMat: mats.beaconMat,
        monumentMat: mats.monumentMat,
      });
    }

    // 5. Дорожный знак въезда в город со стороны трассы
    const signTex = makeCityWelcomeSignTex(
      city.name,
      city.id === 'moscow'
        ? 'МКАД · ТТК · САДОВОЕ'
        : city.id === 'kamen_na_obi'
        ? 'СИБИРЬ · РЕКА ОБЬ · ЖД'
        : 'ДАЛЬНИЙ ВОСТОК · СОПКИ · ПОРТ'
    );
    this.ownedTextures.push(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    this.ownedMaterials.push(signMat);

    const signOffsetX =
      city.id === 'moscow' ? 1715 : city.id === 'kamen_na_obi' ? -405 : -515;
    const signOffsetZ = 18;
    const sy = this.world.sampleWorldHeight(city.centerX + signOffsetX, city.centerZ + signOffsetZ);
    const boardGeo = new THREE.BoxGeometry(0.35, 3.0, 7.6);
    const legGeo = new THREE.CylinderGeometry(0.14, 0.16, 4.4, 5);
    this.ownedGeos.push(boardGeo, legGeo);
    const board = new THREE.Mesh(boardGeo, signMat);
    board.position.set(signOffsetX, sy + 4.4, signOffsetZ);
    grp.add(board);
    for (const dz of [-2.4, 2.4]) {
      const leg = new THREE.Mesh(legGeo, mats.postMat);
      leg.position.set(signOffsetX, sy + 2.2, signOffsetZ + dz);
      grp.add(leg);
    }

    return {
      spec: city,
      group: grp,
      beaconMesh,
      midDetailObjects,
      highDetailObjects,
      lastMidVis: null,
      lastHighVis: null,
    };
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
    const midDist = this.detailLevel === 1 ? Math.min(this.drawDistance, 460) : Math.min(this.drawDistance, 780);
    const highDist = Math.min(this.drawDistance, 520);
    const blinkOn = Math.sin(timeSec * 3.8) > 0.15;

    for (let i = 0; i < this.cityBundles.length; i++) {
      const b = this.cityBundles[i];
      const d = Math.hypot(wx - b.spec.centerX, wz - b.spec.centerZ);
      const vis = d <= cullDist + b.spec.radiusM;
      b.group.visible = vis;
      if (!vis) continue;

      const midVis = this.detailLevel >= 1 && d <= midDist + b.spec.radiusM;
      if (midVis !== b.lastMidVis) {
        for (const obj of b.midDetailObjects) obj.visible = midVis;
        b.lastMidVis = midVis;
      }

      const highVis = this.detailLevel >= 2 && d <= highDist + b.spec.radiusM;
      if (highVis !== b.lastHighVis) {
        for (const obj of b.highDetailObjects) obj.visible = highVis;
        b.lastHighVis = highVis;
      }

      if (b.beaconMesh) {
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
