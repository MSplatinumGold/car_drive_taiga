import * as THREE from 'three';
import type { CarRig, TrailerRig } from './carBuilder';
import { VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type { MaterialTier, VehicleId, VehicleOwnedState } from './types';

export const HEAVY_OR_VAN_IDS = new Set<VehicleId>([
  'sobol4x4',
  'gazelle_next',
  'transit',
  'sprinter',
  'gaz66',
  'zil130',
  'gazon_next',
  'maz5440',
  'kamaz5490',
  'volvo_fh',
  'scania_r',
  'kraz255b',
  'maz537',
]);

export function isHeavyOrVanVehicle(id: VehicleId): boolean {
  return HEAVY_OR_VAN_IDS.has(id);
}

function makeMat(
  tier: MaterialTier,
  opts: {
    color: number | string;
    roughness?: number;
    metalness?: number;
    clearcoat?: number;
    envMapIntensity?: number;
    map?: THREE.Texture;
    bumpMap?: THREE.Texture;
    bumpScale?: number;
    transparent?: boolean;
    opacity?: number;
    emissive?: number;
    emissiveIntensity?: number;
    side?: THREE.Side;
  }
): THREE.Material {
  const common: {
    color: number | string;
    emissive: number;
    emissiveIntensity: number;
    side: THREE.Side;
    map?: THREE.Texture;
    transparent?: boolean;
    opacity?: number;
  } = {
    color: opts.color,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
  };
  if (opts.map !== undefined) common.map = opts.map;
  if (opts.transparent !== undefined) common.transparent = opts.transparent;
  if (opts.opacity !== undefined) common.opacity = opts.opacity;

  if (tier === 'lambert') return new THREE.MeshLambertMaterial(common);
  const bump =
    opts.bumpMap !== undefined
      ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.02 }
      : {};
  if (tier === 'physical' && (opts.clearcoat ?? 0) > 0) {
    return new THREE.MeshPhysicalMaterial({
      ...common,
      ...bump,
      roughness: opts.roughness ?? 0.5,
      metalness: opts.metalness ?? 0.14,
      clearcoat: opts.clearcoat ?? 0.2,
      clearcoatRoughness: 0.24,
      envMapIntensity: opts.envMapIntensity ?? 0.3,
    });
  }
  return new THREE.MeshStandardMaterial({
    ...common,
    ...bump,
    roughness: opts.roughness ?? 0.72,
    metalness: opts.metalness ?? 0.08,
    envMapIntensity: opts.envMapIntensity ?? 0.25,
  });
}

function makePlateTex(plateText: string, regionText: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#f3f4f6';
    ctx.fillRect(0, 0, 256, 64);
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, 248, 56);
    ctx.beginPath();
    ctx.moveTo(192, 4);
    ctx.lineTo(192, 60);
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 34px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(plateText, 98, 34);
    ctx.font = 'bold 20px sans-serif';
    ctx.fillText(regionText, 222, 24);
    ctx.fillStyle = '#2563eb';
    ctx.fillRect(204, 42, 34, 4);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(204, 46, 34, 4);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const PLATE_MAP: Partial<Record<VehicleId, [string, string]>> = {
  sobol4x4: ['М427СБ', '77'],
  gazelle_next: ['А812НХ', '52'],
  transit: ['Т309ФР', '78'],
  sprinter: ['С551МБ', '99'],
  gaz66: ['В066ГШ', '52'],
  zil130: ['Е130ЗЛ', '77'],
  gazon_next: ['Н740ГН', '52'],
  maz5440: ['Р544МЗ', '67'],
  kamaz5490: ['К490ТТ', '16'],
  volvo_fh: ['Х900ВЛ', '78'],
  scania_r: ['О888СК', '98'],
  kraz255b: ['У255КР', '38'],
  maz537: ['М537АТ', '38'],
};

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  track: <T extends { dispose: () => void }>(obj: T) => T,
  castShadow = false
): THREE.Mesh {
  const m = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, d)), mat);
  m.position.set(x, y, z);
  m.castShadow = castShadow;
  m.receiveShadow = castShadow;
  parent.add(m);
  return m;
}

function buildWheelUnit(
  radius: number,
  width: number,
  tireMat: THREE.Material,
  rimMat: THREE.Material,
  hubMat: THREE.Material,
  chainMat: THREE.Material,
  track: <T extends { dispose: () => void }>(obj: T) => T,
  castShadows: boolean,
  isDualRear = false
): { pivot: THREE.Group; mesh: THREE.Group; chains: THREE.Object3D[] } {
  const pivot = new THREE.Group();
  const mesh = new THREE.Group();
  pivot.add(mesh);

  const singleW = isDualRear ? width * 0.62 : width;
  const offsets = isDualRear ? [-singleW * 0.58, singleW * 0.58] : [0];
  const tireGeo = track(new THREE.CylinderGeometry(radius, radius, singleW, 18));
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(radius * 0.54, radius * 0.54, singleW + 0.016, 12));
  rimGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(radius * 0.22, radius * 0.22, width * (isDualRear ? 1.25 : 1.08), 10));
  hubGeo.rotateZ(Math.PI / 2);

  for (const ox of offsets) {
    const t = new THREE.Mesh(tireGeo, tireMat);
    t.position.x = ox;
    t.castShadow = castShadows;
    mesh.add(t);
    const r = new THREE.Mesh(rimGeo, rimMat);
    r.position.x = ox;
    mesh.add(r);
  }
  mesh.add(new THREE.Mesh(hubGeo, hubMat));

  const chains: THREE.Object3D[] = [];
  const chainGeo = track(new THREE.TorusGeometry(radius + 0.012, 0.014, 6, 18));
  chainGeo.rotateY(Math.PI / 2);
  const ch = new THREE.Mesh(chainGeo, chainMat);
  ch.visible = false;
  mesh.add(ch);
  chains.push(ch);

  return { pivot, mesh, chains };
}

/**
 * Процедурный билдер для шага 23 (фургоны, среднетоннажники) и шага 24
 * (тяжёлые внедорожники и магистральные тягачи с седлом).
 * Вынесен отдельно от carBuilder.ts, чтобы не задевать геометрию 19 легковых авто.
 */
export function buildHeavyOrVanRig(
  vehicleId: VehicleId,
  owned: VehicleOwnedState,
  tier: MaterialTier,
  tex: ProceduralTextureSet,
  castShadows: boolean
): CarRig {
  const spec = VEHICLE_SPECS[vehicleId];
  const W = spec.bodyWidth;
  const L = spec.bodyLength;
  const halfW = W * 0.5;
  const halfL = L * 0.5;
  const halfWB = spec.wheelBase * 0.5;
  const wheelX = spec.trackWidth * 0.5;
  const wr = spec.wheelRadius;
  const ww = spec.wheelWidth;

  const isVan =
    vehicleId === 'sobol4x4' ||
    vehicleId === 'gazelle_next' ||
    vehicleId === 'transit' ||
    vehicleId === 'sprinter';
  const isSemi =
    vehicleId === 'maz5440' ||
    vehicleId === 'kamaz5490' ||
    vehicleId === 'volvo_fh' ||
    vehicleId === 'scania_r' ||
    vehicleId === 'maz537';
  const isMaz537 = vehicleId === 'maz537';
  const isKraz = vehicleId === 'kraz255b';
  const isZil130 = vehicleId === 'zil130';
  const isGaz66 = vehicleId === 'gaz66';
  const isGazon = vehicleId === 'gazon_next';
  const isEuroSemi = vehicleId === 'volvo_fh' || vehicleId === 'scania_r';

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // Материалы (разброс roughness/metalness для читаемости граней)
  const paintMat = track(
    makeMat(tier, {
      color: owned.color,
      roughness: 0.52,
      metalness: 0.16,
      clearcoat: 0.24,
      envMapIntensity: 0.34,
    })
  );
  const darkTrimMat = track(
    makeMat(tier, { color: 0x1b2029, roughness: 0.84, metalness: 0.12, envMapIntensity: 0.16 })
  );
  const chassisMat = track(
    makeMat(tier, { color: 0x161b22, roughness: 0.78, metalness: 0.38, envMapIntensity: 0.22 })
  );
  const metalMat = track(
    makeMat(tier, { color: 0x9aa5b4, roughness: 0.34, metalness: 0.72, envMapIntensity: 0.45 })
  );
  const chromeMat = track(
    makeMat(tier, { color: 0xd8e0ea, roughness: 0.22, metalness: 0.88, envMapIntensity: 0.6 })
  );
  const woodMat = track(
    makeMat(tier, {
      color: 0x6b533b,
      map: tex.woodAlbedo,
      roughness: 0.9,
      envMapIntensity: 0.08,
    })
  );
  const glassMat = track(
    makeMat(tier, {
      color: 0x22384f,
      roughness: 0.14,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
      envMapIntensity: 0.5,
    })
  );
  const tireMat = track(
    makeMat(tier, {
      color: 0xffffff,
      map: tex.tireAlbedo,
      ...(tier !== 'lambert' ? { bumpMap: tex.tireBump, bumpScale: 0.04 } : {}),
      roughness: 0.92,
      envMapIntensity: 0.08,
    })
  );
  const rimMat = track(
    makeMat(tier, {
      color: isGaz66 || isKraz || isMaz537 ? 0x3b4436 : 0xa3adb9,
      roughness: 0.38,
      metalness: 0.65,
      envMapIntensity: 0.4,
    })
  );
  const chainMat = track(
    makeMat(tier, { color: 0xcfd6de, roughness: 0.35, metalness: 0.82 })
  );
  const headlightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xfff3d0 })
      : new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xffe4a0,
          emissiveIntensity: 0.25,
          roughness: 0.18,
          metalness: 0.1,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const drlMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      : new THREE.MeshStandardMaterial({
          color: 0xffffff,
          emissive: 0xbae6fd,
          emissiveIntensity: 0.55,
          roughness: 0.2,
        })
  );
  const brakeLightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xef4444 })
      : new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0xef4444,
          emissiveIntensity: 0.35,
          roughness: 0.3,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const reverseLightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xf8fafc })
      : new THREE.MeshStandardMaterial({
          color: 0xe2e8f0,
          emissive: 0xffffff,
          emissiveIntensity: 0,
          roughness: 0.3,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const amberMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      : new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xd97706,
          emissiveIntensity: 0.45,
          roughness: 0.25,
        })
  );
  const lightbarMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xe2e8f0 })
      : new THREE.MeshStandardMaterial({
          color: 0xf8fafc,
          emissive: 0xe0f2fe,
          emissiveIntensity: 0,
          roughness: 0.15,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const accentMat = track(
    makeMat(tier, {
      color: isZil130 ? 0xf8fafc : isEuroSemi ? 0xcbd5e1 : 0x334155,
      roughness: 0.42,
      metalness: isEuroSemi ? 0.35 : 0.1,
    })
  );
  const interiorMat = track(
    makeMat(tier, { color: 0x1e2430, roughness: 0.9, metalness: 0.02 })
  );

  // Высоты относительно центра физики (0 = шасси)
  const frameY = isMaz537 ? 0.24 : isKraz ? 0.22 : isSemi ? 0.18 : isVan ? 0.04 : 0.16;
  const chassisH = isMaz537 ? 0.34 : isSemi || isKraz ? 0.28 : isVan ? 0.18 : 0.24;

  // Базовая лонжеронная рама
  for (const sx of [-1, 1]) {
    const railX = sx * (isVan ? W * 0.34 : W * 0.28);
    addBox(bodyGroup, 0.14, chassisH, L - 0.35, railX, frameY, -0.05, chassisMat, track, castShadows);
  }
  addBox(bodyGroup, W * 0.62, chassisH * 0.72, L - 0.7, 0, frameY, -0.05, chassisMat, track);

  // Суммарные группы бамперов и опций
  const bumperStock = new THREE.Group();
  const bumperHeavy = new THREE.Group();
  bodyGroup.add(bumperStock, bumperHeavy);

  const frontZ = halfL;
  const rearZ = -halfL;
  const bumperY = frameY + (isSemi ? 0.08 : isVan ? 0.14 : 0.16);
  const bumperH = isSemi ? 0.44 : isVan ? 0.28 : 0.28;
  addBox(bumperStock, W + 0.04, bumperH, 0.22, 0, bumperY, frontZ - 0.02, darkTrimMat, track, castShadows);
  addBox(bumperHeavy, W + 0.1, bumperH + 0.08, 0.28, 0, bumperY, frontZ + 0.03, chassisMat, track, castShadows);
  addBox(bumperHeavy, W * 0.56, 0.42, 0.08, 0, bumperY + 0.34, frontZ + 0.18, chassisMat, track, castShadows);
  for (const sx of [-1, 1]) {
    addBox(bumperHeavy, 0.08, 0.48, 0.08, sx * W * 0.26, bumperY + 0.32, frontZ + 0.18, chassisMat, track);
  }
  bumperHeavy.visible = Boolean(owned.upgrades.bumper);
  bumperStock.visible = !owned.upgrades.bumper;

  // Задний бампер / противоподкатный брус
  addBox(bodyGroup, W * 0.94, 0.16, 0.16, 0, frameY - 0.02, rearZ + 0.06, chassisMat, track);

  // Номерные знаки (вынесены по Z против Z-fighting)
  const [plateStr, regStr] = PLATE_MAP[vehicleId] ?? ['А001АА', '77'];
  const plateTex = track(makePlateTex(plateStr, regStr));
  const plateMat = track(makeMat(tier, { color: 0xffffff, map: plateTex, roughness: 0.55 }));
  addBox(bodyGroup, 0.52, 0.12, 0.02, 0, bumperY - 0.02, frontZ + 0.105, plateMat, track);
  addBox(bodyGroup, 0.52, 0.12, 0.02, 0, frameY + 0.16, rearZ - 0.015, plateMat, track);

  // Топливные баки и ящики на раме
  if (!isVan) {
    for (const sx of [-1, 1]) {
      const tankZ = isSemi ? -0.35 : -0.1;
      const tankL = isSemi ? 1.55 : isKraz ? 1.35 : 0.98;
      const tank = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.28, 0.28, tankL, 12)),
        sx === 1 || isSemi ? metalMat : chassisMat
      );
      tank.rotation.x = Math.PI / 2;
      tank.position.set(sx * (halfW - 0.32), frameY + 0.02, tankZ);
      bodyGroup.add(tank);
    }
  }

  let headlightY = bumperY + 0.26;
  let headlightX = halfW - 0.26;
  let roofTopY = 2.0;
  let cabFrontZ = frontZ;
  let cockpitCamLocal = new THREE.Vector3(0.45, 1.5, 1.0);
  let hoodCamLocal = new THREE.Vector3(0, 1.5, frontZ - 0.4);
  let exhaustLocal = new THREE.Vector3(-halfW * 0.65, 0.2, -halfL * 0.45);
  let rackCenterZ = -0.3;

  // --- ОСНОВНОЙ КУЗОВ ПО ТИПУ ---
  if (isVan) {
    const isTall = vehicleId === 'sprinter' || vehicleId === 'gazelle_next' || vehicleId === 'transit';
    const beltY = frameY + 0.86;
    const bodyH = isTall ? 2.15 : 1.88;
    const noseLen = 0.78;
    const cabRearZ = frontZ - noseLen - 1.05;
    const cargoLen = frontZ - noseLen - 0.4 - rearZ;
    roofTopY = frameY + bodyH;
    cabFrontZ = frontZ - noseLen;

    // Нижняя юбка по периметру
    addBox(bodyGroup, W, 0.84, L - noseLen, 0, frameY + 0.48, -noseLen * 0.5, paintMat, track, castShadows);
    // Капот со скосом
    const hood = addBox(bodyGroup, W - 0.06, 0.68, noseLen + 0.14, 0, frameY + 0.52, frontZ - noseLen * 0.5, paintMat, track, castShadows);
    hood.rotation.x = 0.18;
    // Защита бампера и пластиковая накладка по бортам
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.04, 0.22, L - noseLen - 0.2, sx * (halfW + 0.01), frameY + 0.24, -noseLen * 0.5, darkTrimMat, track);
      // Арки
      for (const az of [halfWB, -halfWB]) {
        addBox(bodyGroup, 0.08, wr * 0.45, wr * 2.12, sx * (halfW + 0.02), frameY + wr * 0.45, az, darkTrimMat, track);
      }
    }

    // Фургонная коробка (задняя часть + крыша)
    const upperH = bodyH - 0.88;
    addBox(bodyGroup, W - 0.02, upperH, cargoLen + 0.45, 0, beltY + upperH * 0.5, rearZ + (cargoLen + 0.45) * 0.5, paintMat, track, castShadows);
    // Ребра жёсткости крыши
    for (let i = 0; i < 4; i++) {
      addBox(bodyGroup, W - 0.24, 0.05, 0.14, 0, roofTopY + 0.025, rearZ + 0.65 + i * ((cargoLen - 0.8) / 3), paintMat, track);
    }
    // Кабина с остеклением
    addBox(bodyGroup, W - 0.06, upperH - 0.08, 1.08, 0, beltY + upperH * 0.46, cabRearZ + 0.54, interiorMat, track);
    const windshield = addBox(bodyGroup, W - 0.2, upperH * 0.78, 0.06, 0, beltY + upperH * 0.44, cabFrontZ + 0.08, glassMat, track);
    windshield.rotation.x = -0.34;
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.06, upperH * 0.72, 0.92, sx * (halfW - 0.01), beltY + upperH * 0.44, cabRearZ + 0.52, glassMat, track);
      addBox(bodyGroup, 0.05, 0.18, 0.34, sx * (halfW + 0.08), beltY + 0.22, cabFrontZ - 0.12, darkTrimMat, track);
    }
    // Потолок над кабиной
    addBox(bodyGroup, W - 0.04, 0.12, 1.12, 0, roofTopY - 0.04, cabRearZ + 0.52, paintMat, track, castShadows);

    // Характерная морда для каждого фургона
    const grilleW = vehicleId === 'sprinter' ? W * 0.58 : vehicleId === 'transit' ? W * 0.62 : W * 0.56;
    const grilleY = frameY + 0.48;
    addBox(bodyGroup, grilleW, 0.28, 0.05, 0, grilleY, frontZ + 0.012, darkTrimMat, track);
    const slatCount = vehicleId === 'sobol4x4' ? 4 : vehicleId === 'transit' ? 3 : 2;
    for (let i = 0; i < slatCount; i++) {
      addBox(
        bodyGroup,
        grilleW - 0.08,
        0.032,
        0.02,
        0,
        grilleY - 0.08 + i * (0.16 / Math.max(1, slatCount - 1)),
        frontZ + 0.04,
        vehicleId === 'gazelle_next' || vehicleId === 'sprinter' ? chromeMat : metalMat,
        track
      );
    }
    if (vehicleId === 'sprinter') {
      // Эмблема-кольцо на решётке
      const ring = new THREE.Mesh(track(new THREE.TorusGeometry(0.09, 0.016, 6, 16)), chromeMat);
      ring.position.set(0, grilleY, frontZ + 0.055);
      bodyGroup.add(ring);
    } else if (vehicleId === 'transit') {
      addBox(bodyGroup, 0.18, 0.08, 0.02, 0, grilleY + 0.02, frontZ + 0.055, chromeMat, track);
    } else if (vehicleId === 'sobol4x4') {
      // Экспедиционная лента/юбка и доп-оптика
      addBox(bodyGroup, W - 0.12, 0.06, 0.04, 0, frameY + 0.26, frontZ + 0.02, metalMat, track);
    }

    // Двери сзади + шов
    addBox(bodyGroup, 0.03, bodyH - 0.35, 0.03, 0, frameY + bodyH * 0.52, rearZ - 0.01, darkTrimMat, track);
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, W * 0.34, 0.42, 0.03, sx * (W * 0.24), beltY + 0.38, rearZ - 0.008, glassMat, track);
      // Высокие вертикальные фонари фургона
      addBox(bodyGroup, 0.12, 0.56, 0.03, sx * (halfW - 0.08), frameY + 0.68, rearZ - 0.012, brakeLightMat, track);
      addBox(bodyGroup, 0.1, 0.1, 0.032, sx * (halfW - 0.08), frameY + 0.48, rearZ - 0.016, reverseLightMat, track);
      // Передние фары
      addBox(bodyGroup, 0.3, 0.16, 0.04, sx * (halfW - 0.22), grilleY + 0.08, frontZ + 0.018, headlightMat, track);
      if (vehicleId === 'gazelle_next' || vehicleId === 'sprinter') {
        addBox(bodyGroup, 0.28, 0.03, 0.02, sx * (halfW - 0.22), grilleY - 0.015, frontZ + 0.032, drlMat, track);
      }
    }
    headlightY = grilleY + 0.08;
    headlightX = halfW - 0.22;
    cockpitCamLocal = new THREE.Vector3(0.46, beltY + 0.56, cabRearZ + 0.62);
    hoodCamLocal = new THREE.Vector3(0, beltY + 0.26, frontZ - 0.35);
    exhaustLocal = new THREE.Vector3(-0.62, frameY - 0.05, rearZ + 0.22);
    rackCenterZ = rearZ + cargoLen * 0.55;
  } else if (isSemi) {
    // --- МАГИСТРАЛЬНЫЕ ТЯГАЧИ И МАЗ-537 ---
    const cabH = isMaz537 ? 1.86 : isEuroSemi ? 2.75 : vehicleId === 'kamaz5490' ? 2.58 : 2.42;
    const cabL = isMaz537 ? 3.2 : 2.38;
    const cabZ = frontZ - cabL * 0.5 - 0.08;
    const cabBottomY = frameY + (isMaz537 ? 0.38 : 0.48);
    roofTopY = cabBottomY + cabH;
    cabFrontZ = frontZ - 0.08;

    if (isMaz537) {
      // Двухсекционная угловатая кабина МАЗ-537 перед моторным отсеком
      addBox(bodyGroup, W - 0.08, cabH * 0.58, cabL, 0, cabBottomY + cabH * 0.29, cabZ, paintMat, track, castShadows);
      addBox(bodyGroup, W - 0.16, cabH * 0.42, cabL * 0.72, 0, cabBottomY + cabH * 0.76, cabZ + 0.28, paintMat, track, castShadows);
      // Разделённое лобовое стекло
      for (const sx of [-1, 1]) {
        const ws = addBox(bodyGroup, W * 0.38, 0.52, 0.06, sx * (W * 0.23), cabBottomY + cabH * 0.74, cabFrontZ - 0.18, glassMat, track);
        ws.rotation.x = -0.18;
      }
      // Массивный моторный отсек позади кабины
      addBox(bodyGroup, W * 0.84, 1.38, 2.55, 0, cabBottomY + 0.69, cabZ - cabL * 0.5 - 1.25, paintMat, track, castShadows);
      for (const sx of [-1, 1]) {
        addBox(bodyGroup, 0.16, 0.46, 1.4, sx * (W * 0.44), cabBottomY + 0.86, cabZ - cabL * 0.5 - 1.1, darkTrimMat, track);
        // Круглые фары + защитные решётки
        const fl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 12)), headlightMat);
        fl.rotation.x = Math.PI / 2;
        fl.position.set(sx * (halfW - 0.34), cabBottomY + 0.34, frontZ + 0.02);
        bodyGroup.add(fl);
      }
      // Вертикальные выхлопные трубы сзади моторного отсека
      for (const sx of [-1, 1]) {
        const pipe = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 2.1, 10)), chassisMat);
        pipe.position.set(sx * (W * 0.36), cabBottomY + 1.35, -0.35);
        bodyGroup.add(pipe);
      }
      headlightY = cabBottomY + 0.34;
      headlightX = halfW - 0.34;
    } else {
      // Современная высокая спальная кабина магистрального тягача
      addBox(bodyGroup, W - 0.06, cabH * 0.54, cabL, 0, cabBottomY + cabH * 0.27, cabZ, paintMat, track, castShadows);
      addBox(bodyGroup, W - 0.1, cabH * 0.46, cabL - 0.14, 0, cabBottomY + cabH * 0.76, cabZ - 0.06, paintMat, track, castShadows);

      // Аэродинамический обтекатель крыши (Globetrotter / K5 / Scania Highline)
      const spoiler = addBox(
        bodyGroup,
        W - 0.18,
        isEuroSemi ? 0.58 : 0.42,
        1.1,
        0,
        roofTopY + (isEuroSemi ? 0.22 : 0.14),
        cabZ - 0.42,
        paintMat,
        track,
        castShadows
      );
      spoiler.rotation.x = 0.28;

      // Боковые обтекатели позади кабины
      for (const sx of [-1, 1]) {
        addBox(bodyGroup, 0.08, cabH * 0.85, 0.48, sx * (halfW - 0.06), cabBottomY + cabH * 0.46, cabZ - cabL * 0.5 - 0.2, paintMat, track);
        // Подножки
        addBox(bodyGroup, 0.18, 0.06, 0.78, sx * (halfW - 0.04), frameY + 0.18, cabZ + 0.35, metalMat, track);
        addBox(bodyGroup, 0.18, 0.06, 0.78, sx * (halfW - 0.04), frameY + 0.36, cabZ + 0.35, metalMat, track);
        // Большие вертикальные зеркала
        addBox(bodyGroup, 0.12, 0.52, 0.1, sx * (halfW + 0.16), cabBottomY + 1.48, cabFrontZ - 0.18, darkTrimMat, track);
        addBox(bodyGroup, 0.18, 0.04, 0.04, sx * (halfW + 0.06), cabBottomY + 1.66, cabFrontZ - 0.18, darkTrimMat, track);
        addBox(bodyGroup, 0.18, 0.04, 0.04, sx * (halfW + 0.06), cabBottomY + 1.28, cabFrontZ - 0.18, darkTrimMat, track);
        // Боковые окна
        addBox(bodyGroup, 0.05, 0.68, 0.96, sx * (halfW - 0.02), cabBottomY + cabH * 0.64, cabZ + 0.42, glassMat, track);
        // Внутренний козырёк-дефлектор над стеклом
      }

      // Лобовое стекло
      const ws = addBox(
        bodyGroup,
        W - 0.24,
        0.84,
        0.06,
        0,
        cabBottomY + cabH * 0.66,
        cabFrontZ + 0.005,
        glassMat,
        track
      );
      ws.rotation.x = vehicleId === 'volvo_fh' ? -0.22 : -0.1;
      // Солнцезащитный козырёк с габаритными огнями
      addBox(bodyGroup, W - 0.14, 0.22, 0.28, 0, roofTopY - 0.12, cabFrontZ + 0.1, darkTrimMat, track);
      for (const lx of [-0.88, -0.44, 0, 0.44, 0.88]) {
        addBox(bodyGroup, 0.14, 0.05, 0.03, lx, roofTopY - 0.14, cabFrontZ + 0.25, amberMat, track);
      }

      // Индивидуальные решётки радиатора и оптика (МАЗ / КамАЗ K5 / Volvo / Scania)
      const grW = vehicleId === 'scania_r' ? W * 0.78 : W * 0.68;
      const grH = vehicleId === 'kamaz5490' || vehicleId === 'scania_r' ? 1.02 : 0.76;
      const grY = cabBottomY + 0.56;
      addBox(bodyGroup, grW, grH, 0.05, 0, grY, cabFrontZ + 0.015, darkTrimMat, track);

      const slats = vehicleId === 'scania_r' ? 6 : 4;
      for (let i = 0; i < slats; i++) {
        addBox(
          bodyGroup,
          grW - 0.12,
          0.06,
          0.025,
          0,
          grY - grH * 0.36 + i * ((grH * 0.72) / Math.max(1, slats - 1)),
          cabFrontZ + 0.048,
          vehicleId === 'scania_r' ? accentMat : vehicleId === 'kamaz5490' ? chromeMat : metalMat,
          track
        );
      }
      if (vehicleId === 'volvo_fh') {
        // Знаковая диагональная хромированная полоса Volvo
        const slash = addBox(bodyGroup, grW * 0.9, 0.075, 0.03, 0, grY, cabFrontZ + 0.062, chromeMat, track);
        slash.rotation.z = 0.52;
      } else if (vehicleId === 'kamaz5490') {
        // Чёрный каскад K5 + серебряные боковые крылья
        addBox(bodyGroup, grW + 0.08, 0.1, 0.03, 0, grY + grH * 0.5, cabFrontZ + 0.055, chromeMat, track);
      } else if (vehicleId === 'maz5440') {
        addBox(bodyGroup, 0.24, 0.24, 0.03, 0, grY + 0.12, cabFrontZ + 0.062, chromeMat, track);
      }

      // Фары и ДХО в бампере тягача
      for (const sx of [-1, 1]) {
        addBox(bodyGroup, 0.34, 0.18, 0.04, sx * (halfW - 0.28), bumperY + 0.04, frontZ + 0.095, headlightMat, track);
        addBox(bodyGroup, 0.32, 0.035, 0.025, sx * (halfW - 0.28), bumperY + 0.15, frontZ + 0.105, drlMat, track);
      }
      headlightY = bumperY + 0.04;
      headlightX = halfW - 0.28;
    }

    // --- СЕДЕЛЬНО-СЦЕПНОЕ УСТРОЙСТВО (СЕДЛО) ---
    const fifthWheelZ = spec.hitchOffsetZ;
    addBox(bodyGroup, 0.96, 0.1, 0.72, 0, frameY + chassisH * 0.5 + 0.06, fifthWheelZ, chassisMat, track);
    const saddle = new THREE.Mesh(track(new THREE.CylinderGeometry(0.46, 0.42, 0.09, 14)), metalMat);
    saddle.position.set(0, frameY + chassisH * 0.5 + 0.14, fifthWheelZ);
    bodyGroup.add(saddle);

    // Задние фонари и крылья тягача
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.32, 0.14, 0.04, sx * (halfW - 0.36), frameY + 0.02, rearZ + 0.01, brakeLightMat, track);
      addBox(bodyGroup, 0.1, 0.1, 0.04, sx * (halfW - 0.56), frameY + 0.02, rearZ + 0.01, reverseLightMat, track);
      addBox(bodyGroup, ww * 1.45, 0.08, wr * 2.2, sx * wheelX, frameY + wr * 0.62, -halfWB, darkTrimMat, track);
    }

    cockpitCamLocal = new THREE.Vector3(isMaz537 ? 0.8 : 0.64, cabBottomY + cabH * 0.62, cabFrontZ - 0.75);
    hoodCamLocal = new THREE.Vector3(0, cabBottomY + 0.72, frontZ - 0.2);
    exhaustLocal = new THREE.Vector3(-W * 0.36, isMaz537 ? cabBottomY + 2.3 : frameY + 0.3, -0.35);
    rackCenterZ = cabZ;
  } else {
    // --- СРЕДНЕТОННАЖНИКИ И КрАЗ-255Б (gaz66, zil130, gazon_next, kraz255b) ---
    const isHooded = isZil130 || isGazon || isKraz;
    const hoodL = isKraz ? 1.85 : isZil130 ? 1.42 : isGazon ? 1.1 : 0;
    const cabL = isGaz66 ? 1.85 : isKraz ? 1.65 : 1.55;
    const cabH = isKraz ? 1.78 : 1.62;
    const cabBottomY = frameY + (isKraz ? 0.38 : 0.32);
    const cabFrontFaceZ = frontZ - hoodL - 0.08;
    const cabZ = cabFrontFaceZ - cabL * 0.5;
    const bedZStart = cabZ - cabL * 0.5 - 0.16;
    const bedL = bedZStart - rearZ;
    const bedCenterZ = rearZ + bedL * 0.5;
    roofTopY = cabBottomY + cabH;
    cabFrontZ = cabFrontFaceZ;

    // Капот (для ЗИЛ-130, ГАЗон Next и КрАЗ-255Б)
    if (isHooded) {
      const hoodW = isKraz ? W * 0.56 : isZil130 ? W * 0.6 : W * 0.72;
      const hoodH = isKraz ? 1.04 : 0.84;
      addBox(bodyGroup, hoodW, hoodH, hoodL + 0.14, 0, cabBottomY + hoodH * 0.5 - 0.06, frontZ - hoodL * 0.5, paintMat, track, castShadows);
      // Широкие крылья и вынесенные фары (знаковый облик ЗИЛ-130 / КрАЗ)
      for (const sx of [-1, 1]) {
        const fw = (W - hoodW) * 0.48;
        addBox(bodyGroup, fw, 0.42, hoodL + 0.25, sx * (hoodW * 0.5 + fw * 0.5), cabBottomY + 0.28, frontZ - hoodL * 0.55, paintMat, track, castShadows);
        const hl = new THREE.Mesh(
          track(new THREE.CylinderGeometry(isZil130 ? 0.11 : 0.12, isZil130 ? 0.11 : 0.12, 0.08, 12)),
          headlightMat
        );
        hl.rotation.x = Math.PI / 2;
        hl.position.set(sx * (halfW - 0.24), cabBottomY + 0.36, frontZ - 0.02);
        bodyGroup.add(hl);
      }
      // Решётка радиатора (легендарная белая улыбка ЗИЛ-130!)
      const gMat = isZil130 ? accentMat : darkTrimMat;
      addBox(bodyGroup, hoodW - 0.14, hoodH * 0.68, 0.05, 0, cabBottomY + hoodH * 0.44, frontZ + 0.015, gMat, track);
      const bars = isKraz ? 5 : 4;
      for (let i = 0; i < bars; i++) {
        addBox(
          bodyGroup,
          isKraz ? 0.045 : hoodW - 0.28,
          isKraz ? hoodH * 0.58 : 0.045,
          0.02,
          isKraz ? -hoodW * 0.3 + i * (hoodW * 0.15) : 0,
          isKraz ? cabBottomY + hoodH * 0.44 : cabBottomY + 0.2 + i * 0.11,
          frontZ + 0.045,
          isZil130 ? darkTrimMat : metalMat,
          track
        );
      }
      headlightY = cabBottomY + 0.36;
      headlightX = halfW - 0.24;
    } else {
      // Бескапотный ГАЗ-66 «Шишига» — плоский нос с круглыми фарами
      addBox(bodyGroup, W * 0.66, 0.36, 0.05, 0, cabBottomY + 0.38, frontZ + 0.015, darkTrimMat, track);
      for (let i = 0; i < 4; i++) {
        addBox(bodyGroup, W * 0.6, 0.035, 0.02, 0, cabBottomY + 0.26 + i * 0.08, frontZ + 0.045, paintMat, track);
      }
      for (const sx of [-1, 1]) {
        const hl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.105, 0.105, 0.08, 12)), headlightMat);
        hl.rotation.x = Math.PI / 2;
        hl.position.set(sx * (halfW - 0.26), cabBottomY + 0.36, frontZ + 0.018);
        bodyGroup.add(hl);
      }
      headlightY = cabBottomY + 0.36;
      headlightX = halfW - 0.26;
    }

    // Кабина
    addBox(bodyGroup, W - 0.12, cabH * 0.56, cabL, 0, cabBottomY + cabH * 0.28, cabZ, paintMat, track, castShadows);
    addBox(bodyGroup, W - 0.2, cabH * 0.44, cabL - 0.12, 0, cabBottomY + cabH * 0.76, cabZ - 0.04, paintMat, track, castShadows);
    // Остекление кабины
    const ws = addBox(bodyGroup, W - 0.36, 0.54, 0.06, 0, cabBottomY + cabH * 0.74, cabFrontFaceZ + 0.005, glassMat, track);
    ws.rotation.x = isGazon ? -0.18 : -0.08;
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.05, 0.48, 0.78, sx * (halfW - 0.1), cabBottomY + cabH * 0.74, cabZ + 0.16, glassMat, track);
      addBox(bodyGroup, 0.1, 0.34, 0.08, sx * (halfW + 0.14), cabBottomY + cabH * 0.7, cabFrontFaceZ - 0.14, darkTrimMat, track);
    }

    // Грузовая бортовая платформа (дерево для классики / алюминий-металл для ГАЗон Next)
    const bedMat = isGazon ? accentMat : woodMat;
    const deckY = frameY + chassisH * 0.5 + 0.16;
    addBox(bodyGroup, W - 0.06, 0.14, bedL, 0, deckY, bedCenterZ, bedMat, track, castShadows);
    const wallH = isKraz ? 0.92 : isGaz66 ? 0.86 : 0.72;
    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.09, wallH, bedL, sx * (halfW - 0.075), deckY + wallH * 0.5 + 0.06, bedCenterZ, bedMat, track, castShadows);
      for (let i = 0; i < 4; i++) {
        const sz = bedZStart - 0.12 - i * ((bedL - 0.24) / 3);
        addBox(bodyGroup, 0.07, wallH + 0.1, 0.07, sx * (halfW - 0.03), deckY + wallH * 0.5 + 0.08, sz, chassisMat, track);
      }
    }
    addBox(bodyGroup, W - 0.06, wallH + 0.18, 0.09, 0, deckY + (wallH + 0.18) * 0.5 + 0.06, bedZStart - 0.045, bedMat, track, castShadows);
    addBox(bodyGroup, W - 0.06, wallH, 0.09, 0, deckY + wallH * 0.5 + 0.06, rearZ + 0.045, bedMat, track, castShadows);

    for (const sx of [-1, 1]) {
      addBox(bodyGroup, 0.26, 0.14, 0.04, sx * (halfW - 0.34), deckY - 0.14, rearZ + 0.01, brakeLightMat, track);
      addBox(bodyGroup, 0.09, 0.09, 0.04, sx * (halfW - 0.54), deckY - 0.14, rearZ + 0.01, reverseLightMat, track);
    }

    cockpitCamLocal = new THREE.Vector3(isKraz ? 0.66 : 0.58, cabBottomY + cabH * 0.68, cabFrontFaceZ - 0.58);
    hoodCamLocal = new THREE.Vector3(0, cabBottomY + 0.88, frontZ - 0.25);
    exhaustLocal = new THREE.Vector3(-W * 0.35, frameY - 0.02, bedZStart - 0.5);
    rackCenterZ = bedCenterZ;
  }

  // --- КОЛЁСА (4 рабочих wheelPivots для physics.ts + дополнительные ведущие оси 6×6 и 8×8) ---
  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];
  const strutMeshes: THREE.Mesh[] = [];
  const chainMeshes: THREE.Object3D[] = [];
  const extraWheelMeshes: THREE.Group[] = [];

  const isDual = !isVan && !isGaz66 && !isKraz && !isMaz537;
  const wheelCoords: Array<[number, number, boolean]> = [
    [wheelX, halfWB, false],
    [-wheelX, halfWB, false],
    [wheelX, -halfWB, isDual],
    [-wheelX, -halfWB, isDual],
  ];
  for (const [wx, wz, dual] of wheelCoords) {
    const unit = buildWheelUnit(wr, ww, tireMat, rimMat, chassisMat, chainMat, track, castShadows, dual);
    unit.pivot.position.set(wx, -spec.suspensionRest, wz);
    root.add(unit.pivot);
    wheelPivots.push(unit.pivot);
    wheelMeshes.push(unit.mesh);
    chainMeshes.push(...unit.chains);

    const strut = new THREE.Mesh(track(new THREE.CylinderGeometry(0.055, 0.055, 0.45, 8)), metalMat);
    strut.position.set(wx * 0.82, 0.05, wz);
    root.add(strut);
    strutMeshes.push(strut);
  }

  // Дополнительные оси для 6×6 (КрАЗ-255Б) и 8×8 (МАЗ-537)
  const extraAxleZs = isMaz537
    ? [halfWB - 1.55, -halfWB + 1.55]
    : isKraz
      ? [-halfWB + 1.38]
      : [];
  for (const az of extraAxleZs) {
    for (const sx of [1, -1]) {
      const unit = buildWheelUnit(wr, ww, tireMat, rimMat, chassisMat, chainMat, track, castShadows, false);
      unit.pivot.position.set(sx * wheelX, -spec.suspensionRest, az);
      root.add(unit.pivot);
      extraWheelMeshes.push(unit.mesh);
      chainMeshes.push(...unit.chains);
    }
  }

  // --- ОБЩИЕ ЭЛЕМЕНТЫ CarRig ---
  const lightbarGroup = new THREE.Group();
  const bar = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.56, 0.08, 0.14)), darkTrimMat);
  bar.position.set(0, roofTopY + 0.06, cabFrontZ - 0.35);
  lightbarGroup.add(bar);
  const barLens = new THREE.Mesh(track(new THREE.BoxGeometry(W * 0.52, 0.06, 0.03)), lightbarMat);
  barLens.position.set(0, roofTopY + 0.06, cabFrontZ - 0.27);
  lightbarGroup.add(barLens);
  lightbarGroup.visible = Boolean(owned.upgrades.lightbar);
  bodyGroup.add(lightbarGroup);

  const spareCanMesh = new THREE.Group();
  bodyGroup.add(spareCanMesh);

  const cargoRackGroup = new THREE.Group();
  bodyGroup.add(cargoRackGroup);

  // Конусы света фар
  const beamCones: THREE.Mesh[] = [];
  const beamGeo = track(new THREE.ConeGeometry(2.6, 16, 14, 1, true));
  beamGeo.rotateX(Math.PI / 2);
  beamGeo.translate(0, 0, 8);
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xfff3cf,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  for (const sx of [-1, 1]) {
    const cone = new THREE.Mesh(beamGeo, beamMat);
    cone.position.set(sx * headlightX, headlightY, frontZ + 0.1);
    cone.visible = false;
    bodyGroup.add(cone);
    beamCones.push(cone);
  }

  // Руль, дворники, приборы (для совместимости с engine.ts и cockpit-вида)
  const steeringWheel = new THREE.Group();
  const swRing = new THREE.Mesh(track(new THREE.TorusGeometry(0.22, 0.024, 8, 16)), darkTrimMat);
  steeringWheel.add(swRing);
  steeringWheel.position.set(cockpitCamLocal.x, cockpitCamLocal.y - 0.34, cabFrontZ - 0.34);
  steeringWheel.rotation.x = -0.7;
  bodyGroup.add(steeringWheel);

  const wipers: THREE.Object3D[] = [];
  for (const sx of [-0.36, 0.24]) {
    const wp = new THREE.Group();
    const blade = new THREE.Mesh(track(new THREE.BoxGeometry(0.025, 0.42, 0.025)), darkTrimMat);
    blade.position.y = 0.21;
    wp.add(blade);
    wp.position.set(sx, roofTopY - 0.85, cabFrontZ + 0.06);
    bodyGroup.add(wp);
    wipers.push(wp);
  }

  const speedNeedle = new THREE.Object3D();
  const rpmNeedle = new THREE.Object3D();
  const fuelNeedle = new THREE.Object3D();
  const tempNeedle = new THREE.Object3D();
  const gearLever = new THREE.Object3D();
  bodyGroup.add(speedNeedle, rpmNeedle, fuelNeedle, tempNeedle, gearLever);

  const mirrorMat = track(new THREE.MeshBasicMaterial({ color: 0x334155 }));
  const rearviewMirrorMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.18, 0.06)), mirrorMat);
  rearviewMirrorMesh.position.set(0, roofTopY - 0.24, cabFrontZ - 0.2);
  bodyGroup.add(rearviewMirrorMesh);

  const lampLow = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const lampLock = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const lampBrake = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const lampFuel = track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }));
  const lampBeam = track(new THREE.MeshBasicMaterial({ color: 0x38bdf8 }));

  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W * 1.42, L * 1.18)),
    track(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.54,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, -spec.suspensionRest - wr + 0.04, 0);
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    wheelPivots,
    wheelMeshes,
    strutMeshes,
    chainMeshes,
    steeringWheel,
    speedNeedle,
    rpmNeedle,
    fuelNeedle,
    tempNeedle,
    gearLever,
    wipers,
    lampLow,
    lampLock,
    lampBrake,
    lampFuel,
    lampBeam,
    headlightMat,
    lightbarGroup,
    lightbarMat,
    brakeLightMat,
    reverseLightMat,
    bumperStock,
    bumperHeavy,
    spareCanMesh,
    beamCones,
    cargoRackGroup,
    contactShadow,
    exhaustLocal,
    cockpitCamLocal,
    hoodCamLocal,
    rearviewMirrorMesh,
    mirrorMat,
    rackTopY: roofTopY + 0.08,
    rackCenterZ,
    updateVisuals: ({
      lightMode,
      braking,
      reversing,
      steerAngle,
      chainsEquipped,
      wipersOn,
      timeSec,
      weatherFogFactor,
    }) => {
      // Синхронизируем вращение дополнительных осей (6×6 / 8×8) с задним ведущим колесом
      if (extraWheelMeshes.length > 0 && wheelMeshes[2]) {
        const refRotX = wheelMeshes[2].rotation.x;
        for (const em of extraWheelMeshes) em.rotation.x = refRotX;
      }

      const hlOn = lightMode > 0;
      const highOn = lightMode === 2;
      if ('emissiveIntensity' in headlightMat) {
        headlightMat.emissiveIntensity = highOn ? 2.4 : hlOn ? 1.4 : 0.25;
      }
      if ('emissiveIntensity' in lightbarMat) {
        lightbarMat.emissiveIntensity = highOn && owned.upgrades.lightbar ? 2.6 : 0;
      }
      if ('emissiveIntensity' in brakeLightMat) {
        brakeLightMat.emissiveIntensity = braking ? 2.2 : hlOn ? 0.85 : 0.2;
      }
      if ('emissiveIntensity' in reverseLightMat) {
        reverseLightMat.emissiveIntensity = reversing ? 1.8 : 0;
      }
      for (const cone of beamCones) {
        cone.visible = hlOn;
        beamMat.opacity = (highOn ? 0.17 : 0.095) * (1 + weatherFogFactor * 0.4);
      }
      for (const c of chainMeshes) c.visible = chainsEquipped;
      steeringWheel.rotation.z = -steerAngle * 2.4;
      if (wipersOn) {
        const sweep = Math.sin(timeSec * 5.2) * 0.65;
        for (const wp of wipers) wp.rotation.z = sweep;
      } else {
        for (const wp of wipers) wp.rotation.z = -0.9;
      }
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

/**
 * 3-осный магистральный полуприцеп (10.6 м) для тягачей шага 24.
 * Синхронизирован с physics.ts:
 * - tongueLen = 5.20 м (шкворень на z = +5.20 относительно центра полуприцепа)
 * - Колёса radius = 0.52 м с центром y = 0 (низ касается земли на y = -0.52 м)
 */
export function buildSemiTrailerRig(
  tier: MaterialTier,
  tex: ProceduralTextureSet,
  castShadows: boolean
): TrailerRig {
  const root = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const steelMat = track(
    makeMat(tier, { color: 0x1e242f, roughness: 0.72, metalness: 0.45, envMapIntensity: 0.22 })
  );
  const curtainMat = track(
    makeMat(tier, { color: 0xdbe2ea, roughness: 0.58, metalness: 0.08, envMapIntensity: 0.24 })
  );
  const roofMat = track(
    makeMat(tier, { color: 0xf1f5f9, roughness: 0.62, metalness: 0.06 })
  );
  const stripeMat = track(
    makeMat(tier, { color: 0xd97706, roughness: 0.45, metalness: 0.1 })
  );
  const tireMat = track(
    makeMat(tier, {
      color: 0xffffff,
      map: tex.tireAlbedo,
      ...(tier !== 'lambert' ? { bumpMap: tex.tireBump, bumpScale: 0.04 } : {}),
      roughness: 0.92,
      envMapIntensity: 0.08,
    })
  );
  const rimMat = track(
    makeMat(tier, { color: 0xa3adb9, roughness: 0.35, metalness: 0.7, envMapIntensity: 0.45 })
  );
  const tailMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xef4444 })
      : new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0xef4444,
          emissiveIntensity: 0.72,
          roughness: 0.28,
        })
  );
  const markerMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xf59e0b })
      : new THREE.MeshStandardMaterial({
          color: 0xf59e0b,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.55,
          roughness: 0.3,
        })
  );

  const W = 2.5;
  const L = 10.6;
  const floorY = 0.74;
  const boxH = 2.65;

  // Рама, пол и боковые противоподкатные брусья
  addBox(root, W * 0.68, 0.22, L - 0.2, 0, floorY - 0.16, 0.1, steelMat, track);
  addBox(root, W, 0.12, L, 0, floorY, 0.1, steelMat, track, castShadows);
  for (const sx of [-1, 1]) {
    addBox(root, 0.06, 0.12, 3.8, sx * (W * 0.48), 0.14, 1.35, steelMat, track);
    addBox(root, 0.06, 0.12, 3.8, sx * (W * 0.48), 0.34, 1.35, steelMat, track);
    // Опорные лапы (подняты в транспортном положении)
    addBox(root, 0.12, 0.68, 0.12, sx * 0.88, 0.32, 3.65, steelMat, track);
    // Светоотражающая оранжевая полоса
    addBox(root, 0.025, 0.07, L - 0.2, sx * (W * 0.506), floorY + 0.16, 0.1, stripeMat, track);
    for (const mz of [4.2, 1.8, -0.6, -3.2]) {
      addBox(root, 0.03, 0.05, 0.12, sx * (W * 0.51), floorY - 0.04, mz, markerMat, track);
    }
  }

  // Тентованный кузов-фургон
  addBox(root, W, boxH, L, 0, floorY + 0.06 + boxH * 0.5, 0.1, curtainMat, track, castShadows);
  addBox(root, W - 0.06, 0.08, L - 0.06, 0, floorY + boxH + 0.08, 0.1, roofMat, track);

  // Задние ворота, петли и LED-фонари
  const rearFaceZ = 0.1 - L * 0.5;
  addBox(root, 0.04, boxH - 0.1, 0.04, 0, floorY + boxH * 0.52, rearFaceZ - 0.015, steelMat, track);
  for (const sx of [-1, 1]) {
    addBox(root, 0.42, 0.14, 0.05, sx * 0.84, 0.44, rearFaceZ - 0.02, tailMat, track);
    addBox(root, 0.12, 0.08, 0.04, sx * (W * 0.44), floorY + boxH + 0.04, rearFaceZ - 0.02, tailMat, track);
    addBox(root, 0.08, 0.08, 0.04, sx * (W * 0.44), floorY + boxH + 0.04, 0.1 + L * 0.5 + 0.015, markerMat, track);
  }

  // Шкворень на z = +5.20 (стыкуется с седлом тягача!)
  const kingpin = new THREE.Mesh(track(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 10)), steelMat);
  kingpin.position.set(0, floorY - 0.32, 5.2);
  root.add(kingpin);

  // 3-осная тележка (radius 0.52 м, center y = 0 -> низ касается -0.52 м)
  const wheelR = 0.52;
  const wheelW = 0.34;
  const wheelGeo = track(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18));
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(wheelR * 0.54, wheelR * 0.54, wheelW + 0.014, 12));
  rimGeo.rotateZ(Math.PI / 2);
  const axleGeo = track(new THREE.CylinderGeometry(0.06, 0.06, W - 0.24, 8));
  axleGeo.rotateZ(Math.PI / 2);

  const wheelSpinGroups: THREE.Group[] = [];
  for (const az of [-1.55, -2.85, -4.15]) {
    const axle = new THREE.Mesh(axleGeo, steelMat);
    axle.position.set(0, 0, az);
    root.add(axle);
    for (const sx of [-1, 1]) {
      const spin = new THREE.Group();
      spin.position.set(sx * (W * 0.5 - 0.18), 0, az);
      const t = new THREE.Mesh(wheelGeo, tireMat);
      t.castShadow = castShadows;
      spin.add(t);
      spin.add(new THREE.Mesh(rimGeo, rimMat));
      root.add(spin);
      wheelSpinGroups.push(spin);
    }
  }

  const cargoDeckGroup = new THREE.Group();
  root.add(cargoDeckGroup);

  const tShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(W * 1.32, L * 1.1)),
    track(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.52,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  tShadow.rotation.x = -Math.PI / 2;
  tShadow.position.set(0, -0.49, 0.1);
  root.add(tShadow);

  return {
    root,
    cargoDeckGroup,
    deckTopY: floorY + 0.08,
    wheelSpinGroups,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
