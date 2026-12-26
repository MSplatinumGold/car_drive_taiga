import * as THREE from 'three';
import { buildBicycleRig } from './bikeBuilder';
import { CARGO_TEMPLATES, VEHICLE_CATALOG, VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type {
  CargoKind,
  LightMode,
  MaterialTier,
  VehicleId,
  VehicleOwnedState,
} from './types';

export interface CarRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  wheelPivots: THREE.Group[];
  wheelMeshes: THREE.Group[];
  strutMeshes: THREE.Mesh[];
  chainMeshes: THREE.Object3D[];
  steeringWheel: THREE.Group;
  speedNeedle: THREE.Object3D;
  rpmNeedle: THREE.Object3D;
  fuelNeedle: THREE.Object3D;
  tempNeedle: THREE.Object3D;
  gearLever: THREE.Object3D;
  wipers: THREE.Object3D[];
  lampLow: THREE.MeshBasicMaterial;
  lampLock: THREE.MeshBasicMaterial;
  lampBrake: THREE.MeshBasicMaterial;
  lampFuel: THREE.MeshBasicMaterial;
  lampBeam: THREE.MeshBasicMaterial;
  headlightMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  lightbarGroup: THREE.Group;
  lightbarMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  brakeLightMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  reverseLightMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  bumperStock: THREE.Group;
  bumperHeavy: THREE.Group;
  spareCanMesh: THREE.Group;
  beamCones: THREE.Mesh[];
  cargoRackGroup: THREE.Group;
  contactShadow: THREE.Mesh;
  exhaustLocal: THREE.Vector3;
  cockpitCamLocal: THREE.Vector3;
  hoodCamLocal: THREE.Vector3;
  rearviewMirrorMesh: THREE.Mesh;
  mirrorMat: THREE.MeshBasicMaterial;
  rackTopY: number;
  rackCenterZ: number;
  isBicycle?: boolean;
  setBikeVisuals?: (crankRad: number) => void;
  updateVisuals: (params: {
    snowCoat: number;
    lightMode: LightMode;
    braking: boolean;
    reversing: boolean;
    steerAngle: number;
    speedKmh: number;
    rpm: number;
    redlineRpm: number;
    fuelFrac: number;
    tempC: number;
    gear: number;
    lowRange: boolean;
    diffLock: boolean;
    chainsEquipped: boolean;
    wipersOn: boolean;
    dt: number;
    timeSec: number;
    weatherFogFactor: number;
  }) => void;
  dispose: () => void;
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
  // Передаём опциональные параметры только если они определены,
  // иначе Three.js спамит предупреждениями "parameter '...' has value of undefined".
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

  if (tier === 'lambert') {
    return new THREE.MeshLambertMaterial(common);
  }
  const bump =
    opts.bumpMap !== undefined
      ? { bumpMap: opts.bumpMap, bumpScale: opts.bumpScale ?? 0.02 }
      : {};
  if (tier === 'physical' && (opts.clearcoat ?? 0) > 0) {
    return new THREE.MeshPhysicalMaterial({
      ...common,
      ...bump,
      roughness: opts.roughness ?? 0.34,
      metalness: opts.metalness ?? 0.3,
      clearcoat: opts.clearcoat ?? 0.85,
      clearcoatRoughness: 0.22,
      envMapIntensity: opts.envMapIntensity ?? 0.55,
    });
  }
  return new THREE.MeshStandardMaterial({
    ...common,
    ...bump,
    roughness: opts.roughness ?? 0.6,
    metalness: opts.metalness ?? 0.15,
    envMapIntensity: opts.envMapIntensity ?? 0.25,
  });
}

function buildCargoMesh(
  kind: CargoKind,
  tier: MaterialTier,
  tex: ProceduralTextureSet
): THREE.Object3D {
  const g = new THREE.Group();
  const tpl = CARGO_TEMPLATES[kind];
  if (kind === 'parcel') {
    // Обычная картонная коробка со скотчем и белой наклейкой доставки
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.28, 0.36),
      makeMat(tier, {
        color: tpl.color,
        roughness: 0.92,
        envMapIntensity: 0.08,
      })
    );
    box.castShadow = true;
    g.add(box);
    const tapeMat = makeMat(tier, { color: 0x8b6239, roughness: 0.48, metalness: 0.05 });
    const topTape = new THREE.Mesh(new THREE.BoxGeometry(0.43, 0.015, 0.065), tapeMat);
    topTape.position.y = 0.141;
    g.add(topTape);
    const sideTape = new THREE.Mesh(new THREE.BoxGeometry(0.015, 0.2, 0.065), tapeMat);
    sideTape.position.set(0.212, 0.04, 0);
    g.add(sideTape);
    const sideTape2 = sideTape.clone();
    sideTape2.position.x = -0.212;
    g.add(sideTape2);
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.09, 0.012),
      makeMat(tier, { color: 0xf1f5f9, roughness: 0.85 })
    );
    label.position.set(0.06, 0.03, 0.181);
    g.add(label);
  } else if (kind === 'crate') {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.5, 0.28, 0.4),
      makeMat(tier, {
        color: tpl.color,
        roughness: 0.84,
        envMapIntensity: 0.12,
        map: tex.woodAlbedo,
      })
    );
    m.castShadow = true;
    g.add(m);
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.52, 0.045, 0.42),
      makeMat(tier, { color: 0x334155, roughness: 0.62, metalness: 0.25 })
    );
    g.add(strap);
  } else if (kind === 'jerrycan') {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.32, 0.32),
      makeMat(tier, { color: tpl.color, roughness: 0.52, metalness: 0.32 })
    );
    m.castShadow = true;
    g.add(m);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.05, 0.04, 0.18),
      makeMat(tier, { color: 0x365339, roughness: 0.55, metalness: 0.35 })
    );
    handle.position.set(0, 0.18, 0);
    g.add(handle);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.028, 0.028, 0.045, 8),
      makeMat(tier, { color: 0xdc2626, roughness: 0.45 })
    );
    cap.position.set(0, 0.18, 0.11);
    g.add(cap);
  } else if (kind === 'barrel') {
    // Бочка стоит вертикально (высота 0.48 м, диаметр 0.34 м), хорошо читается в свете фар
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.17, 0.17, 0.48, 14),
      makeMat(tier, { color: tpl.color, roughness: 0.44, metalness: 0.38 })
    );
    m.castShadow = true;
    g.add(m);
    const bandMat = makeMat(tier, { color: 0xe2e8f0, roughness: 0.4, metalness: 0.5 });
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.174, 0.174, 0.04, 14), bandMat);
    band.position.y = 0.08;
    g.add(band);
  } else {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.3, 0.36),
      makeMat(tier, { color: 0x374151, roughness: 0.58, metalness: 0.42 })
    );
    frame.castShadow = true;
    g.add(frame);
    const tank = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.14, 0.28),
      makeMat(tier, { color: tpl.color, roughness: 0.42, metalness: 0.2 })
    );
    tank.position.y = 0.11;
    g.add(tank);
  }
  return g;
}

export function createCargoObject(
  kind: CargoKind,
  tier: MaterialTier,
  tex: ProceduralTextureSet
): THREE.Object3D {
  return buildCargoMesh(kind, tier, tex);
}

/**
 * Helper to place a sleek angled rectangular pillar connecting two 3D points.
 */
function createPillar(
  a: THREE.Vector3,
  b: THREE.Vector3,
  thickness: number,
  mat: THREE.Material
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = dir.length();
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(thickness, len, thickness),
    mat
  );
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(
    new THREE.Vector3(0, 1, 0),
    dir.normalize()
  );
  return mesh;
}

/**
 * Боковина кузова с реальными полукруглыми вырезами колёсных арок (без CSG).
 * Локальные координаты после rotateY(-PI/2): shapeX -> +Z, shapeY -> +Y, extrudeZ -> -X.
 */
function createWheelArchSideWall(
  zRear: number,
  zFront: number,
  floorY: number,
  beltY: number,
  wheelCentersZ: number[],
  archCenterY: number,
  cutR: number,
  thickness: number
): THREE.ExtrudeGeometry {
  const sorted = [...wheelCentersZ].sort((a, b) => a - b);
  const shape = new THREE.Shape();
  shape.moveTo(zRear, floorY);

  for (const cz of sorted) {
    const dy = floorY - archCenterY;
    if (Math.abs(dy) >= cutR - 0.01) continue;
    const dz = Math.sqrt(cutR * cutR - dy * dy);
    const zStart = Math.max(zRear + 0.04, cz - dz);
    const zEnd = Math.min(zFront - 0.04, cz + dz);
    const startAng = Math.atan2(dy, -(cz - zStart));
    const endAng = Math.atan2(dy, zEnd - cz);
    shape.lineTo(zStart, floorY);
    shape.absarc(cz, archCenterY, cutR, startAng, endAng, true);
    shape.lineTo(zEnd, floorY);
  }

  shape.lineTo(zFront, floorY);
  shape.lineTo(zFront, beltY);
  shape.lineTo(zRear, beltY);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 14,
  });
  geo.rotateY(-Math.PI / 2);
  return geo;
}

function createLicensePlateTexture(plateText: string, region: string): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 60;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  // Разделитель региона
  ctx.fillStyle = '#111827';
  ctx.fillRect(190, 2, 3, c.height - 4);
  // Основной номер
  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plateText, 97, 32);
  // Регион
  ctx.font = 'bold 24px monospace';
  ctx.fillText(region, 223, 21);
  // RUS + мини-триколор
  ctx.font = 'bold 12px sans-serif';
  ctx.fillText('RUS', 213, 44);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(230, 37, 17, 4);
  ctx.fillStyle = '#2563eb';
  ctx.fillRect(230, 41, 17, 4);
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(230, 45, 17, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBadgeTexture(label: string): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 28;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#1f2937';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  ctx.fillStyle = '#f1f5f9';
  ctx.font = 'bold 18px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, c.width * 0.5, c.height * 0.52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTaxiCheckerTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 32;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.fillStyle = '#111827';
  const sq = 16;
  for (let x = 0; x < c.width / sq; x++) {
    ctx.fillRect(x * sq, x % 2 === 0 ? 0 : sq, sq, sq);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  return tex;
}

function createTaxiSignTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 192;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  ctx.fillStyle = '#facc15';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = '#111827';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, c.width - 4, c.height - 4);
  ctx.fillStyle = '#111827';
  const sq = 12;
  for (let i = 0; i < 4; i++) {
    ctx.fillRect(10 + i * sq, i % 2 === 0 ? 18 : 30, sq, sq);
    ctx.fillRect(c.width - 10 - (i + 1) * sq, i % 2 === 0 ? 18 : 30, sq, sq);
  }
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Т', c.width * 0.5, c.height * 0.52);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCarRig(
  vehicleId: VehicleId,
  owned: VehicleOwnedState,
  tier: MaterialTier,
  tex: ProceduralTextureSet,
  castShadows: boolean
): CarRig {
  if (vehicleId === 'bicycle') {
    return buildBicycleRig(owned, tier, tex, castShadows);
  }
  const spec = VEHICLE_SPECS[vehicleId];
  const isOka = vehicleId === 'oka';
  const isZaz = vehicleId === 'zaz968m';
  const isZhiguli = vehicleId === 'zhiguli';
  const isVaz2109 = vehicleId === 'vaz2109';
  const isVaz2104 = vehicleId === 'vaz2104';
  const isNiva = vehicleId === 'niva';
  const isUaz = vehicleId === 'uaz469';
  const isBuhanka = vehicleId === 'buhanka';
  const isUral = vehicleId === 'ural4320';
  const isKamaz = vehicleId === 'kamaz4310';
  const isTruck = isUral || isKamaz;
  const hasRoundLights = isZaz || isNiva || isUaz || isBuhanka || isUral;
  const hasRearSpare = isNiva || isUaz || isBuhanka;
  const isTaxi = owned.livery === 'taxi' && Boolean(VEHICLE_CATALOG[vehicleId].isTaxiEligible);
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // --- Shared Proportions (синхронизировано с constants.ts и characterBuilder.ts!) ---
  const W = spec.bodyWidth;
  const halfW = W * 0.5;
  const floorY = isKamaz ? 0.14 : isUral ? 0.12 : 0.04;
  const beltY = isKamaz ? 1.24 : isUral ? 1.08 : isBuhanka ? 0.88 : isUaz ? 0.78 : isNiva ? 0.68 : 0.58;
  const roofY = isKamaz
    ? 2.34
    : isUral
      ? 2.02
      : isBuhanka
        ? 1.72
        : isUaz
          ? 1.56
          : isNiva
            ? 1.38
            : isVaz2104
              ? 1.24
              : isOka
                ? 1.2
                : 1.18;
  const frontZ = isKamaz
    ? 3.24
    : isUral
      ? 3.06
      : isBuhanka
        ? 2.12
        : isUaz
          ? 1.92
          : isNiva
            ? 1.82
            : isOka
              ? 1.58
              : isZaz
                ? 1.86
                : isVaz2109
                  ? 1.98
                  : 2.02;
  const rearZ = isKamaz
    ? -3.32
    : isUral
      ? -3.1
      : isBuhanka
        ? -2.14
        : isUaz
          ? -1.96
          : isNiva
            ? -1.82
            : isOka
              ? -1.58
              : isZaz
                ? -1.86
                : isVaz2109
                  ? -1.98
                  : -2.02;
  const cowlZ = isKamaz
    ? 3.04
    : isUral
      ? 1.66
      : isBuhanka
        ? 1.96
        : isUaz
          ? 0.74
          : isNiva
            ? 0.78
            : isOka
              ? 0.66
              : isZaz
                ? 0.76
                : isVaz2109
                  ? 0.8
                  : 0.84;
  const roofFrontZ = isKamaz
    ? 2.86
    : isUral
      ? 1.38
      : isBuhanka
        ? 1.74
        : isUaz
          ? 0.44
          : isOka
            ? 0.16
            : isVaz2109
              ? 0.22
              : 0.24;
  const roofRearZ = isKamaz
    ? 1.24
    : isUral
      ? 0.16
      : isBuhanka
        ? -1.96
        : isUaz
          ? -1.78
          : isNiva
            ? -1.56
            : isVaz2104
              ? -1.76
              : isOka
                ? -1.32
                : isVaz2109
                  ? -1.42
                  : isZaz
                    ? -0.82
                    : -0.96;
  const rearGlassBottomZ = isKamaz
    ? 1.2
    : isUral
      ? 0.14
      : isBuhanka
        ? -2.1
        : isUaz
          ? -1.9
          : isNiva
            ? -1.78
            : isVaz2104
              ? -1.96
              : isOka
                ? -1.52
                : isVaz2109
                  ? -1.82
                  : isZaz
                    ? -1.14
                    : -1.3;
  const frontMidZ = (frontZ + cowlZ) * 0.5;
  const frontLen = Math.max(0.24, frontZ - cowlZ);
  const driverX = isTruck ? halfW * 0.52 : isOka ? 0.29 : 0.33;
  const archCenterY = -0.02;
  const archCutR = spec.wheelRadius + 0.085;
  const innerTubW = isTruck ? W - 0.14 : Math.max(0.65, Math.min(W - 0.22, spec.trackWidth - spec.wheelWidth - 0.18));

  // Зазор под вывернутое на maxSteerAngle переднее колесо, чтобы шина не пересекала моторный отсек/днище
  const steerInnerX =
    spec.trackWidth * 0.5 -
    spec.wheelRadius * Math.sin(spec.maxSteerAngle) -
    spec.wheelWidth * 0.5 * Math.cos(spec.maxSteerAngle);
  const frontBayW = isTruck ? innerTubW : Math.max(0.56, Math.min(innerTubW, (steerInnerX - 0.025) * 2));

  // Materials
  const paintMat = track(
    makeMat(tier, {
      color: isTaxi ? '#eab308' : owned.color,
      roughness: 0.56,
      metalness: 0.14,
      clearcoat: 0.2,
      envMapIntensity: 0.3,
    })
  ) as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

  const darkTrimMat = track(
    makeMat(tier, { color: 0x1e242d, roughness: 0.78, metalness: 0.15, envMapIntensity: 0.18 })
  );
  const underMat = track(
    makeMat(tier, { color: 0x12161c, roughness: 0.92, metalness: 0.25, envMapIntensity: 0.1 })
  );
  const interiorMat = track(
    makeMat(tier, { color: 0x20252e, roughness: 0.92, metalness: 0.04, envMapIntensity: 0.08 })
  );
  const chromeMat = track(
    makeMat(tier, { color: 0xcbd5e1, roughness: 0.2, metalness: 0.88, envMapIntensity: 0.75 })
  );
  const glassMat = track(
    makeMat(tier, {
      color: 0x7099b8,
      roughness: 0.1,
      metalness: 0.14,
      envMapIntensity: 0.45,
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
    })
  );
  const snowOverlayMat = track(
    makeMat(tier, {
      color: 0xb6c5d6,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.04,
      transparent: true,
      opacity: owned.snowCoat * 0.62,
    })
  ) as THREE.MeshStandardMaterial | THREE.MeshLambertMaterial;

  // Панели кузова без деформации — минимальное число полигонов и без копий вершин в RAM
  const addBodyBox = (
    w: number,
    h: number,
    d: number,
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material
  ) => {
    const geo = track(new THREE.BoxGeometry(w, h, d));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = castShadows;
    mesh.receiveShadow = castShadows;
    bodyGroup.add(mesh);
    return mesh;
  };

  // 1. Нижнее днище: под салоном ширина innerTubW, в зоне передних арок сужено до frontBayW
  if (isTruck) {
    const floorPan = new THREE.Mesh(
      track(new THREE.BoxGeometry(innerTubW, 0.12, frontZ - rearZ - 0.12)),
      underMat
    );
    floorPan.position.set(0, floorY, (frontZ + rearZ) * 0.5);
    floorPan.castShadow = castShadows;
    bodyGroup.add(floorPan);
  } else {
    const cabinFloorFrontZ = Math.min(cowlZ + 0.06, spec.wheelBase * 0.5 - archCutR);
    const cabinFloorLen = Math.max(0.4, cabinFloorFrontZ - (rearZ + 0.06));
    const cabinFloor = new THREE.Mesh(
      track(new THREE.BoxGeometry(innerTubW, 0.12, cabinFloorLen)),
      underMat
    );
    cabinFloor.position.set(0, floorY, (cabinFloorFrontZ + rearZ + 0.06) * 0.5);
    cabinFloor.castShadow = castShadows;
    bodyGroup.add(cabinFloor);

    const frontFloorLen = Math.max(0.2, frontZ - 0.06 - cabinFloorFrontZ);
    const frontFloor = new THREE.Mesh(
      track(new THREE.BoxGeometry(frontBayW, 0.12, frontFloorLen)),
      underMat
    );
    frontFloor.position.set(0, floorY, (frontZ - 0.06 + cabinFloorFrontZ) * 0.5);
    frontFloor.castShadow = castShadows;
    bodyGroup.add(frontFloor);
  }

  // Solid front & rear axle tubes visually connecting left & right wheel hubs!
  const axleGeo = track(new THREE.CylinderGeometry(0.048, 0.048, spec.trackWidth - 0.14, 8));
  axleGeo.rotateZ(Math.PI / 2);
  const diffGeo = track(new THREE.SphereGeometry(0.11, 10, 8));
  for (const az of [spec.wheelBase * 0.5, -spec.wheelBase * 0.5]) {
    const axle = new THREE.Mesh(axleGeo, underMat);
    axle.position.set(0, -0.06, az);
    bodyGroup.add(axle);
    const diff = new THREE.Mesh(diffGeo, underMat);
    diff.position.set(0, -0.06, az);
    bodyGroup.add(diff);
  }

  // Visible coilover suspension struts (updated live each frame to connect wheel hubs to chassis!)
  const strutMeshes: THREE.Mesh[] = [];
  const strutGeo = track(new THREE.CylinderGeometry(0.042, 0.032, 1.0, 8));
  const strutMat = track(makeMat(tier, { color: 0xb91c1c, roughness: 0.5, metalness: 0.4 }));
  for (let i = 0; i < 4; i++) {
    const st = new THREE.Mesh(strutGeo, strutMat);
    bodyGroup.add(st);
    strutMeshes.push(st);
  }

  // 2. Front engine bay / sculpted hood section (or flat cab-over nose for Buhanka / KamAZ!)
  if (isBuhanka || isKamaz) {
    // Classic rounded bread-loaf or tall KamAZ cab-over flat nose below windshield
    const noseDepth = isKamaz ? 0.42 : 0.34;
    addBodyBox(W, beltY - floorY, noseDepth, 0, (beltY + floorY) * 0.5, frontZ - noseDepth * 0.45, paintMat);
    const noseLip = new THREE.Mesh(
      track(new THREE.BoxGeometry(W + 0.02, isKamaz ? 0.09 : 0.055, 0.07)),
      darkTrimMat
    );
    noseLip.position.set(0, beltY - (isKamaz ? 0.14 : 0.08), frontZ + 0.02);
    bodyGroup.add(noseLip);
    if (isKamaz) {
      // Distinctive KamAZ step pods & heavy lower cab bumper guard
      const stepMat = darkTrimMat;
      for (const sx of [-1, 1]) {
        const step = new THREE.Mesh(track(new THREE.BoxGeometry(0.18, 0.06, 0.52)), stepMat);
        step.position.set(sx * (halfW - 0.04), floorY + 0.06, 2.52);
        bodyGroup.add(step);
      }
    }
  } else {
    const hoodW = isUral ? W * 0.58 : W;
    // Внутренний моторный отсек сужен до frontBayW и тёмный (underMat), чтобы вывернутое колесо не резало белую стенку
    const innerHoodW = isUral ? Math.min(hoodW, Math.max(0.84, (steerInnerX - 0.025) * 2)) : frontBayW;
    addBodyBox(
      innerHoodW,
      beltY - floorY - 0.04,
      frontLen,
      0,
      (beltY + floorY) * 0.5,
      frontMidZ,
      isUral ? paintMat : underMat
    );
    if (!isUral) {
      // Верхняя полка крыльев над арками и передняя панель перед аркой
      addBodyBox(W, 0.06, frontLen, 0, beltY - 0.03, frontMidZ, paintMat);
      const frontApronDepth = Math.max(0.16, frontZ - (spec.wheelBase * 0.5 + archCutR));
      addBodyBox(W, beltY - floorY, frontApronDepth, 0, (beltY + floorY) * 0.5, frontZ - frontApronDepth * 0.5, paintMat);
    }

    // Slightly domed hood top plate
    const hoodH = isUral ? 0.09 : 0.055;
    const hoodTopY = beltY + (isUral ? 0.04 : 0.015);
    const hoodTopZ = frontMidZ - 0.02;
    const hoodAngle = isUaz ? 0.02 : isUral ? 0.045 : isVaz2109 ? 0.065 : isOka ? 0.055 : 0.035;
    const hoodTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(hoodW - 0.14, hoodH, frontLen - 0.12)),
      paintMat
    );
    hoodTop.position.set(0, hoodTopY, hoodTopZ);
    hoodTop.rotation.x = hoodAngle;
    hoodTop.castShadow = castShadows;
    bodyGroup.add(hoodTop);

    // Вычисляем реальную верхнюю кромку наклонённого капота в точке z, чтобы воздухозаборник и снег не пересекали металл
    const hoodSurfaceY = (z: number) => hoodTopY + hoodH * 0.5 - (z - hoodTopZ) * Math.sin(hoodAngle);

    // Classic Soviet hood air vents
    const ventZ = cowlZ + 0.15;
    const ventBar = new THREE.Mesh(
      track(new THREE.BoxGeometry(isUral ? 0.62 : isUaz ? 0.56 : 0.46, 0.018, 0.14)),
      darkTrimMat
    );
    ventBar.position.set(0, hoodSurfaceY(ventZ) + 0.008, ventZ);
    ventBar.rotation.x = hoodAngle;
    bodyGroup.add(ventBar);

    if (isUaz || isUral) {
      const rib = new THREE.Mesh(track(new THREE.BoxGeometry(isUral ? 0.24 : 0.18, 0.035, frontLen - 0.22)), paintMat);
      rib.position.set(0, beltY + (isUral ? 0.09 : 0.045), frontMidZ);
      bodyGroup.add(rib);
    }

    if (isUral) {
      // Широкие армейские крылья Урал-4320 с зазором над большими внедорожными колёсами
      for (const sx of [-1, 1]) {
        const fenderTop = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.52, 0.12, frontLen - 0.08)),
          paintMat
        );
        fenderTop.position.set(sx * (halfW - 0.26), beltY - 0.22, frontMidZ - 0.02);
        fenderTop.castShadow = castShadows;
        bodyGroup.add(fenderTop);
        const fenderLip = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.08, 0.26, frontLen - 0.12)),
          paintMat
        );
        fenderLip.position.set(sx * (halfW - 0.04), beltY - 0.34, frontMidZ - 0.02);
        bodyGroup.add(fenderLip);
      }
    }
  }

  // 3. Rear trunk / cargo bay lower tub (or full Soviet wooden flatbed bed for trucks!)
  const rearTubFrontZ = isKamaz
    ? 1.18
    : isUral
      ? 0.12
      : isBuhanka
        ? rearGlassBottomZ + 0.16
        : isUaz
          ? -1.68
          : isVaz2104
            ? rearGlassBottomZ + 0.2
            : isOka
              ? rearGlassBottomZ + 0.16
              : isVaz2109
                ? rearGlassBottomZ + 0.24
                : isNiva
                  ? rearGlassBottomZ + 0.25
                  : isZaz
                    ? -1.12
                    : -1.15;
  if (isTruck) {
    // Solid steel ladder frame rails spanning under cab & cargo bed
    const bedFrontZ = rearTubFrontZ - 0.12;
    const bedLen = bedFrontZ - rearZ;
    const bedMidZ = (bedFrontZ + rearZ) * 0.5;
    const bedY = isKamaz ? 0.86 : 0.78;
    const woodMat = track(
      makeMat(tier, {
        color: isKamaz ? 0x5c4734 : 0x4b5336,
        map: tex.woodAlbedo,
        roughness: 0.9,
        envMapIntensity: 0.08,
      })
    );
    const frameRailGeo = track(new THREE.BoxGeometry(0.14, 0.22, frontZ - rearZ - 0.35));
    for (const sx of [-0.46, 0.46]) {
      const rail = new THREE.Mesh(frameRailGeo, underMat);
      rail.position.set(sx, floorY + 0.18, (frontZ + rearZ) * 0.5);
      rail.castShadow = castShadows;
      bodyGroup.add(rail);
    }
    // Flatbed floor deck
    const deck = new THREE.Mesh(
      track(new THREE.BoxGeometry(W + 0.04, 0.12, bedLen)),
      woodMat
    );
    deck.position.set(0, bedY, bedMidZ);
    deck.castShadow = castShadows;
    deck.receiveShadow = castShadows;
    bodyGroup.add(deck);
    // Side slatted wooden cargo walls + steel corner stakes
    const wallH = isKamaz ? 0.88 : 0.78;
    for (const sx of [-1, 1]) {
      const sideWall = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.08, wallH, bedLen - 0.04)),
        woodMat
      );
      sideWall.position.set(sx * (halfW - 0.02), bedY + wallH * 0.5 + 0.06, bedMidZ);
      sideWall.castShadow = castShadows;
      sideWall.receiveShadow = castShadows;
      bodyGroup.add(sideWall);
      // 4 dark metal vertical stakes along each side
      for (let st = 0; st < 4; st++) {
        const sz = bedFrontZ - 0.1 - (st / 3) * (bedLen - 0.2);
        const stake = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.11, wallH + 0.14, 0.08)),
          darkTrimMat
        );
        stake.position.set(sx * (halfW + 0.01), bedY + wallH * 0.5 + 0.08, sz);
        bodyGroup.add(stake);
      }
      // Side steel diesel fuel tank & toolbox under bed
      const tank = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.46, 0.36, isKamaz ? 1.1 : 0.92)),
        underMat
      );
      tank.position.set(sx * (halfW - 0.28), floorY + 0.28, isKamaz ? 0.45 : -0.15);
      bodyGroup.add(tank);
    }
    // Front bulkhead (tall headboard behind cab) + rear tailgate
    const headBoard = new THREE.Mesh(
      track(new THREE.BoxGeometry(W + 0.04, wallH + 0.36, 0.1)),
      woodMat
    );
    headBoard.position.set(0, bedY + (wallH + 0.36) * 0.5 + 0.06, bedFrontZ - 0.04);
    headBoard.castShadow = castShadows;
    bodyGroup.add(headBoard);
    const tailGate = new THREE.Mesh(
      track(new THREE.BoxGeometry(W + 0.04, wallH, 0.09)),
      woodMat
    );
    tailGate.position.set(0, bedY + wallH * 0.5 + 0.06, rearZ + 0.04);
    tailGate.castShadow = castShadows;
    bodyGroup.add(tailGate);
    // Запаска в кузове (динамические грузы добавляются через physics.rackCargo в cargoRackGroup)
    const bedSpare = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.wheelRadius * 0.92, spec.wheelRadius * 0.92, spec.wheelWidth, 16)),
      track(makeMat(tier, { color: 0x1e2228, map: tex.tireAlbedo, roughness: 0.92 }))
    );
    bedSpare.position.set(0.32, bedY + 0.24, bedFrontZ - 0.62);
    bedSpare.castShadow = castShadows;
    bodyGroup.add(bedSpare);
    // Closed rear wall of truck cab
    const cabBack = new THREE.Mesh(
      track(new THREE.BoxGeometry(W - 0.08, beltY - floorY + 0.04, 0.12)),
      paintMat
    );
    cabBack.position.set(0, (beltY + floorY) * 0.5, rearTubFrontZ);
    cabBack.castShadow = castShadows;
    bodyGroup.add(cabBack);
  } else {
    const rearLen = Math.max(0.24, rearTubFrontZ - rearZ);
    const rearMidZ = (rearTubFrontZ + rearZ) * 0.5;
    // Внутренний багажник сужен до innerTubW; верхняя полка и задний фартук перекрывают ширину вне арок
    addBodyBox(innerTubW, beltY - floorY, rearLen, 0, (beltY + floorY) * 0.5, rearMidZ, paintMat);
    addBodyBox(W, 0.06, rearLen, 0, beltY - 0.03, rearMidZ, paintMat);
    const rearApronDepth = Math.max(0.18, (-spec.wheelBase * 0.5 - archCutR) - rearZ);
    addBodyBox(W, beltY - floorY, rearApronDepth, 0, (beltY + floorY) * 0.5, rearZ + rearApronDepth * 0.5, paintMat);

    // ЗАЗ-968М: заднемоторные боковые воздухозаборники («уши»/жабры) и решётка охлаждения на капоте
    if (isZaz) {
      for (const sx of [-1, 1]) {
        const ear = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.06, 0.2, 0.42)),
          darkTrimMat
        );
        ear.position.set(sx * (halfW + 0.014), beltY - 0.14, -1.28);
        bodyGroup.add(ear);
        for (let k = -1; k <= 1; k++) {
          const fin = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.072, 0.022, 0.36)),
            paintMat
          );
          fin.position.set(sx * (halfW + 0.018), beltY - 0.14 + k * 0.055, -1.28);
          bodyGroup.add(fin);
        }
      }
      for (let i = 0; i < 4; i++) {
        const louver = new THREE.Mesh(
          track(new THREE.BoxGeometry(W * 0.56, 0.016, 0.055)),
          darkTrimMat
        );
        louver.position.set(0, beltY + 0.008, rearZ + 0.18 + i * 0.1);
        bodyGroup.add(louver);
      }
    }
  }

  // 4. Lower cabin doors & side fenders (с реальными вырезами колёсных арок на !isTruck)
  const doorLen = cowlZ - rearTubFrontZ + 0.04;
  const doorMidZ = (cowlZ + rearTubFrontZ) * 0.5;
  const doorH = beltY - floorY;
  const doorThick = 0.11;
  const sideWallGeo = !isTruck
    ? track(
        createWheelArchSideWall(
          rearZ,
          frontZ,
          floorY,
          beltY,
          [-spec.wheelBase * 0.5, spec.wheelBase * 0.5],
          archCenterY,
          archCutR,
          doorThick
        )
      )
    : null;
  const wellLinerMat = track(
    makeMat(tier, { color: 0x0f1318, roughness: 0.96, metalness: 0.05, envMapIntensity: 0.04, side: THREE.DoubleSide })
  );
  // Подкрылки перекрывают полный зазор от внутренней стенки арки до борта без щелей
  const rearInnerX = innerTubW * 0.5;
  const frontInnerX = frontBayW * 0.5;
  const rearLinerW = Math.max(0.08, halfW - rearInnerX + 0.012);
  const frontLinerW = Math.max(0.08, halfW - frontInnerX + 0.012);
  const rearLinerGeo = !isTruck
    ? track(new THREE.CylinderGeometry(archCutR - 0.004, archCutR - 0.004, rearLinerW, 14, 1, true, 0, Math.PI))
    : null;
  const frontLinerGeo = !isTruck
    ? track(new THREE.CylinderGeometry(archCutR - 0.004, archCutR - 0.004, frontLinerW, 14, 1, true, 0, Math.PI))
    : null;
  // Внутренняя вертикальная перегородка арки в плоскости YZ закрывает колесо и красную стойку со стороны салона/багажника
  const wellCapGeo = !isTruck
    ? track(new THREE.CircleGeometry(archCutR - 0.002, 14, 0, Math.PI))
    : null;
  if (rearLinerGeo) rearLinerGeo.rotateZ(Math.PI / 2);
  if (frontLinerGeo) frontLinerGeo.rotateZ(Math.PI / 2);
  if (wellCapGeo) wellCapGeo.rotateY(Math.PI / 2);

  for (const sx of [-1, 1]) {
    if (sideWallGeo) {
      const sideMesh = new THREE.Mesh(sideWallGeo, paintMat);
      // После rotateY(-PI/2) толщина уходит в -X, поэтому правый борт (-halfW) сдвигаем на +doorThick
      sideMesh.position.x = sx > 0 ? halfW : -halfW + doorThick;
      sideMesh.castShadow = castShadows;
      sideMesh.receiveShadow = castShadows;
      bodyGroup.add(sideMesh);

      // Закрытые тёмные подкрылки внутри каждой ниши: дуга сверху + внутренняя стенка в YZ
      const arches: Array<{ wz: number; innerX: number; linerW: number; geo: THREE.BufferGeometry }> = [
        { wz: spec.wheelBase * 0.5, innerX: frontInnerX, linerW: frontLinerW, geo: frontLinerGeo! },
        { wz: -spec.wheelBase * 0.5, innerX: rearInnerX, linerW: rearLinerW, geo: rearLinerGeo! },
      ];
      for (const a of arches) {
        const liner = new THREE.Mesh(a.geo, wellLinerMat);
        liner.position.set(sx * (a.innerX + a.linerW * 0.5 - 0.006), archCenterY, a.wz);
        bodyGroup.add(liner);

        const cap = new THREE.Mesh(wellCapGeo!, wellLinerMat);
        cap.position.set(sx * a.innerX, archCenterY, a.wz);
        bodyGroup.add(cap);
      }
    } else {
      addBodyBox(
        doorThick,
        doorH,
        doorLen,
        sx * (halfW - doorThick * 0.5),
        floorY + doorH * 0.5,
        doorMidZ,
        paintMat
      );
    }

    // Молдинг между колёсными арками, чтобы не прорезал чёрные расширители крыльев
    if (!isTruck) {
      const stripLen = Math.max(0.4, spec.wheelBase - (spec.wheelRadius + 0.13) * 2);
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.022, 0.028, stripLen)),
        isZhiguli || isOka || isVaz2109 || isVaz2104 ? darkTrimMat : chromeMat
      );
      strip.position.set(sx * (halfW + 0.008), beltY - 0.14, 0);
      bodyGroup.add(strip);

      // Шашечная полоса такси на дверях (между арками)
      if (isTaxi) {
        const checkerTex = createTaxiCheckerTexture();
        if (checkerTex) {
          track(checkerTex);
          checkerTex.repeat.set(Math.max(2, Math.round(stripLen * 3)), 1);
          const checkerMat = track(
            makeMat(tier, { color: 0xffffff, map: checkerTex, roughness: 0.45, metalness: 0.1 })
          );
          const taxiBand = new THREE.Mesh(
            track(new THREE.BoxGeometry(0.026, 0.088, stripLen)),
            checkerMat
          );
          taxiBand.position.set(sx * (halfW + 0.01), beltY - 0.21, 0);
          bodyGroup.add(taxiBand);
        }
      }
    }

    // Дверные ручки (4-дверные ВАЗ-2105/2109/2104 и УАЗ-469 получают обе пары)
    const handleZs =
      isZhiguli || isVaz2104
        ? [-0.08, -0.9]
        : isVaz2109
          ? [-0.06, -0.88]
          : isUaz
            ? [-0.06, -0.84]
            : [isKamaz ? 1.88 : isUral ? 0.62 : isOka ? -0.14 : isZaz ? -0.12 : isNiva ? -0.15 : 0.05];
    for (const hz of handleZs) {
      const handle = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.03, 0.028, 0.14)),
        darkTrimMat
      );
      handle.position.set(sx * (halfW + 0.012), beltY - 0.08, hz);
      bodyGroup.add(handle);
    }

    // Порог (на машинах с вырезами — строго МЕЖДУ колёсными арками, не режет шины!)
    const sillLen = isTruck ? doorLen : Math.max(0.3, spec.wheelBase - archCutR * 2 + 0.02);
    const sill = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.09, 0.11, sillLen)),
      darkTrimMat
    );
    sill.position.set(sx * (halfW - 0.02), floorY + 0.02, isTruck ? doorMidZ : 0);
    bodyGroup.add(sill);

    // Rubber mudflaps behind each wheel
    for (const wz of [spec.wheelBase * 0.5 - spec.wheelRadius - 0.09, -spec.wheelBase * 0.5 - spec.wheelRadius - 0.07]) {
      const flap = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.24, 0.03)),
        underMat
      );
      flap.position.set(sx * (halfW - 0.14), floorY - 0.12, wz);
      bodyGroup.add(flap);
    }

    // Sculpted wheel arch fender flares (по краю выреза)
    for (const wz of [spec.wheelBase * 0.5, -spec.wheelBase * 0.5]) {
      const arch = new THREE.Mesh(
        track(
          new THREE.TorusGeometry(
            spec.wheelRadius + 0.082,
            0.044,
            6,
            16,
            Math.PI
          )
        ),
        darkTrimMat
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(sx * (halfW + 0.008), archCenterY, wz);
      bodyGroup.add(arch);
    }
  }

  // Interior seats (visible through clear glass!)
  const seatBaseZ = isKamaz ? 1.98 : isUral ? 0.56 : isBuhanka ? 1.18 : isOka ? -0.14 : -0.08;
  const seatGeo = track(new THREE.BoxGeometry(isOka ? 0.42 : 0.46, 0.48, 0.12));
  const cushionGeo = track(new THREE.BoxGeometry(isOka ? 0.42 : 0.46, 0.12, 0.44));
  for (const sx of [-driverX, driverX]) {
    const back = new THREE.Mesh(seatGeo, interiorMat);
    back.position.set(sx, floorY + (isTruck ? 0.62 : 0.44), seatBaseZ);
    back.rotation.x = -0.15;
    bodyGroup.add(back);
    const cush = new THREE.Mesh(cushionGeo, interiorMat);
    cush.position.set(sx, floorY + (isTruck ? 0.36 : 0.2), seatBaseZ + 0.2);
    bodyGroup.add(cush);
  }
  // Rear bench seat (cars only; two rows inside Buhanka van!)
  if (!isTruck) {
    const bench = new THREE.Mesh(
      track(new THREE.BoxGeometry(W - 0.28, 0.44, 0.16)),
      interiorMat
    );
    bench.position.set(
      0,
      floorY + 0.42,
      isBuhanka ? -0.42 : isUaz ? -0.88 : isNiva ? -0.92 : isOka ? -0.68 : isZaz ? -0.74 : -0.78
    );
    bodyGroup.add(bench);
    if (isBuhanka) {
      const bench2 = bench.clone();
      bench2.position.z = -1.35;
      bodyGroup.add(bench2);
    }
    // Задняя полка салона на седанах закрывает пустоту между спинкой дивана и нижней кромкой заднего стекла
    if (isZhiguli || isZaz) {
      const benchZ = isZaz ? -0.74 : -0.78;
      const shelfDepth = Math.max(0.24, benchZ - rearGlassBottomZ + 0.08);
      const shelf = new THREE.Mesh(
        track(new THREE.BoxGeometry(W - 0.16, 0.045, shelfDepth)),
        interiorMat
      );
      shelf.position.set(0, beltY - 0.018, (benchZ + rearGlassBottomZ) * 0.5);
      bodyGroup.add(shelf);
    }
  }

  // 5. Roof panel + interior headliner + REAL slender A/B/C pillars!
  const roofW = W - 0.16;
  const roofLen = roofFrontZ - roofRearZ;
  const roofMidZ = (roofFrontZ + roofRearZ) * 0.5;
  const roofOuter = new THREE.Mesh(
    track(new THREE.BoxGeometry(roofW, 0.065, roofLen)),
    paintMat
  );
  roofOuter.position.set(0, roofY, roofMidZ);
  roofOuter.castShadow = castShadows;
  roofOuter.receiveShadow = castShadows;
  bodyGroup.add(roofOuter);

  const roofInner = new THREE.Mesh(
    track(new THREE.PlaneGeometry(roofW - 0.06, roofLen - 0.06)),
    interiorMat
  );
  roofInner.rotation.x = Math.PI / 2;
  roofInner.position.set(0, roofY - 0.036, roofMidZ);
  bodyGroup.add(roofInner);

  // Pillars framing genuine open windows!
  const pThick = isTruck ? 0.095 : isBuhanka ? 0.085 : 0.065;
  for (const sx of [-1, 1]) {
    // A-pillar (front windshield frame)
    bodyGroup.add(
      createPillar(
        new THREE.Vector3(sx * (halfW - 0.05), beltY, cowlZ - 0.02),
        new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, roofFrontZ + 0.02),
        pThick,
        paintMat
      )
    );
    if (!isTruck) {
      // B-pillar (door frame center)
      const bz = isBuhanka ? 0.85 : isUaz ? -0.25 : isNiva ? -0.45 : isOka ? -0.35 : isZaz ? -0.22 : -0.25;
      bodyGroup.add(
        createPillar(
          new THREE.Vector3(sx * (halfW - 0.05), beltY, bz),
          new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, bz),
          pThick * 0.92,
          paintMat
        )
      );
    }
    if (isBuhanka || isUral || isKamaz) {
      if (isBuhanka) {
        // Extra middle pillars for classic Buhanka 3-bay van windows!
        for (const vz of [-0.15, -1.12]) {
          bodyGroup.add(
            createPillar(
              new THREE.Vector3(sx * (halfW - 0.05), beltY, vz),
              new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, vz),
              pThick * 0.95,
              paintMat
            )
          );
        }
      }
      // Classic center divider bar in split Buhanka/Ural/KamAZ windshield
      if (sx === -1) {
        const splitBar = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.055, roofY - beltY, 0.055)),
          darkTrimMat
        );
        splitBar.position.set(0, (roofY + beltY) * 0.5, (cowlZ + roofFrontZ) * 0.5);
        splitBar.rotation.x = -Math.atan2(cowlZ - roofFrontZ, roofY - beltY);
        bodyGroup.add(splitBar);
      }
    } else if (isUaz || isVaz2104) {
      const mPillarZ = isVaz2104 ? -1.04 : -1.05;
      bodyGroup.add(
        createPillar(
          new THREE.Vector3(sx * (halfW - 0.05), beltY, mPillarZ),
          new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, mPillarZ),
          pThick * (isVaz2104 ? 0.95 : 1.15),
          paintMat
        )
      );
    }
    // C-pillar (rear frame)
    bodyGroup.add(
      createPillar(
        new THREE.Vector3(sx * (halfW - 0.05), beltY, rearGlassBottomZ),
        new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, roofRearZ + 0.03),
        isTruck || isBuhanka || isUaz || isNiva || isVaz2104 ? pThick * 1.6 : pThick * 1.35,
        paintMat
      )
    );
  }
  // 3 amber roof cab clearance lights on Soviet trucks!
  if (isTruck) {
    const markerMat = track(new THREE.MeshBasicMaterial({ color: 0xffb347 }));
    for (const mx of [-0.42, 0, 0.42]) {
      const ml = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.05, 0.07)), markerMat);
      ml.position.set(mx, roofY + 0.06, roofFrontZ - 0.08);
      bodyGroup.add(ml);
    }
  }

  // Windshield glass (mounted cleanly BETWEEN A-pillars!)
  const wsA = new THREE.Vector3(0, beltY, cowlZ - 0.02);
  const wsB = new THREE.Vector3(0, roofY - 0.01, roofFrontZ + 0.02);
  const wsLen = wsA.distanceTo(wsB);
  const wsGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(roofW - 0.08, wsLen - 0.02)),
    glassMat
  );
  wsGlass.position.addVectors(wsA, wsB).multiplyScalar(0.5);
  wsGlass.rotation.x = -Math.atan2(cowlZ - roofFrontZ, roofY - beltY);
  wsGlass.renderOrder = 2;
  bodyGroup.add(wsGlass);

  // Rear window glass + чёрный резиновый уплотнитель по периметру
  const rwA = new THREE.Vector3(0, beltY, rearGlassBottomZ);
  const rwB = new THREE.Vector3(0, roofY - 0.01, roofRearZ + 0.03);
  const rwLen = rwA.distanceTo(rwB);
  const rwW = roofW - 0.1;
  const rwRotX = Math.atan2(roofRearZ - rearGlassBottomZ, roofY - beltY);
  const rwGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(rwW, rwLen - 0.02)),
    glassMat
  );
  rwGlass.position.addVectors(rwA, rwB).multiplyScalar(0.5);
  rwGlass.rotation.x = rwRotX;
  rwGlass.renderOrder = 2;
  bodyGroup.add(rwGlass);
  if (isZhiguli || isVaz2104 || isVaz2109 || isOka) {
    const rwSealGroup = new THREE.Group();
    rwSealGroup.position.copy(rwGlass.position);
    rwSealGroup.rotation.x = rwRotX;
    for (const sy of [-1, 1]) {
      const hBar = new THREE.Mesh(track(new THREE.BoxGeometry(rwW + 0.05, 0.032, 0.028)), darkTrimMat);
      hBar.position.set(0, sy * (rwLen * 0.5 - 0.01), -0.006);
      rwSealGroup.add(hBar);
    }
    for (const sx of [-1, 1]) {
      const vBar = new THREE.Mesh(track(new THREE.BoxGeometry(0.032, rwLen, 0.028)), darkTrimMat);
      vBar.position.set(sx * (rwW * 0.5 + 0.01), 0, -0.006);
      rwSealGroup.add(vBar);
    }
    bodyGroup.add(rwSealGroup);
  }

  // Боковые стёкла трапецией по осям стоек A и C (не выступают за наклонённые стойки и повторяют завал крыши)
  const _swBotF = new THREE.Vector3();
  const _swTopF = new THREE.Vector3();
  const _swBotR = new THREE.Vector3();
  const _swTopR = new THREE.Vector3();
  const _swP0 = new THREE.Vector3();
  const _swP1 = new THREE.Vector3();
  const _swP2 = new THREE.Vector3();
  const _swP3 = new THREE.Vector3();
  for (const sx of [-1, 1]) {
    _swBotF.set(sx * (halfW - 0.05), beltY, cowlZ - 0.02);
    _swTopF.set(sx * (roofW * 0.5 - 0.03), roofY - 0.01, roofFrontZ + 0.02);
    _swBotR.set(sx * (halfW - 0.05), beltY, rearGlassBottomZ);
    _swTopR.set(sx * (roofW * 0.5 - 0.03), roofY - 0.01, roofRearZ + 0.03);
    // Отступ по высоте вдоль наклонных стоек, чтобы стекло заканчивалось строго внутри стоек и рамки крыши
    _swP0.lerpVectors(_swBotF, _swTopF, 0.03);
    _swP1.lerpVectors(_swBotR, _swTopR, 0.03);
    _swP2.lerpVectors(_swBotR, _swTopR, 0.96);
    _swP3.lerpVectors(_swBotF, _swTopF, 0.96);
    const swGeo = track(new THREE.BufferGeometry());
    const swPos = new Float32Array([
      _swP0.x, _swP0.y, _swP0.z,
      _swP1.x, _swP1.y, _swP1.z,
      _swP2.x, _swP2.y, _swP2.z,
      _swP3.x, _swP3.y, _swP3.z,
    ]);
    swGeo.setAttribute('position', new THREE.BufferAttribute(swPos, 3));
    swGeo.setIndex(sx > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]);
    swGeo.computeVertexNormals();
    const sw = new THREE.Mesh(swGeo, glassMat);
    sw.renderOrder = 2;
    bodyGroup.add(sw);
  }

  // Snow dust layer accumulated on roof & hood (subtle, matte, never glowing!)
  const roofSnow = new THREE.Mesh(
    track(new THREE.BoxGeometry(roofW - 0.12, 0.028, roofLen - 0.12)),
    snowOverlayMat
  );
  roofSnow.position.set(0, roofY + 0.042, roofMidZ);
  bodyGroup.add(roofSnow);

  if (!isBuhanka && !isKamaz) {
    const hoodSnowW = isUral ? W * 0.58 - 0.2 : W - 0.28;
    const hoodH = isUral ? 0.09 : 0.055;
    const hoodTopY = beltY + (isUral ? 0.04 : 0.015);
    const hoodTopZ = frontMidZ - 0.02;
    const hoodAngle = isUaz ? 0.02 : isUral ? 0.045 : isVaz2109 ? 0.065 : isOka ? 0.055 : 0.035;
    const snowRearZ = cowlZ + 0.28;
    const snowFrontZ = frontZ - 0.16;
    const snowLen = Math.max(0.2, snowFrontZ - snowRearZ);
    const snowMidZ = (snowFrontZ + snowRearZ) * 0.5;
    const hoodSnowY = hoodTopY + hoodH * 0.5 - (snowMidZ - hoodTopZ) * Math.sin(hoodAngle) + 0.008;
    const hoodSnow = new THREE.Mesh(
      track(new THREE.BoxGeometry(hoodSnowW, 0.014, snowLen)),
      snowOverlayMat
    );
    hoodSnow.position.set(0, hoodSnowY, snowMidZ);
    hoodSnow.rotation.x = hoodAngle;
    bodyGroup.add(hoodSnow);
  }

  // --- Front Grille, Headlights, Blinkers & Bumpers ---
  const grilleY = isKamaz ? 0.62 : isUral ? 0.68 : isBuhanka ? 0.52 : isUaz ? 0.5 : isNiva ? 0.42 : 0.36;
  if (!isZaz) {
    const grille = new THREE.Mesh(
      track(
        new THREE.BoxGeometry(
          W * (isKamaz ? 0.78 : isUral ? 0.54 : isBuhanka ? 0.62 : isOka || isVaz2109 ? 0.56 : 0.86),
          isKamaz || isUral ? 0.44 : isNiva || isUaz ? 0.26 : isOka || isVaz2109 ? 0.13 : 0.2,
          0.055
        )
      ),
      darkTrimMat
    );
    grille.position.set(0, grilleY, frontZ + 0.01);
    bodyGroup.add(grille);
  } else {
    // ЗАЗ-968М: спереди нет радиатора — тонкая хромированная планка между круглыми фарами
    const zazTrim = new THREE.Mesh(
      track(new THREE.BoxGeometry(W * 0.48, 0.026, 0.04)),
      chromeMat
    );
    zazTrim.position.set(0, grilleY, frontZ + 0.012);
    bodyGroup.add(zazTrim);
  }

  // Horizontal chrome grille slats (or vertical military slots on UAZ-469 / Ural-4320!)
  if (isUaz || isUral) {
    const slotCount = isUral ? 4 : 3;
    for (let i = -slotCount; i <= slotCount; i++) {
      const slat = new THREE.Mesh(
        track(new THREE.BoxGeometry(isUral ? 0.042 : 0.026, isUral ? 0.38 : 0.22, 0.065)),
        isUral ? paintMat : darkTrimMat
      );
      slat.position.set(i * (isUral ? 0.13 : 0.085), grilleY, frontZ + 0.016);
      bodyGroup.add(slat);
    }
  } else if (isZhiguli || isVaz2104) {
    // Аутентичная чёрная пластиковая решётка ВАЗ-2105/2104 с вертикальными рёбрами и эмблемой
    for (const gy of [-0.052, 0, 0.052]) {
      const slat = new THREE.Mesh(
        track(new THREE.BoxGeometry(W * 0.42, 0.014, 0.06)),
        underMat
      );
      slat.position.set(0, grilleY + gy, frontZ + 0.015);
      bodyGroup.add(slat);
    }
    const emblemBase = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.044, 0.064, 0.066)),
      chromeMat
    );
    emblemBase.position.set(0, grilleY, frontZ + 0.018);
    bodyGroup.add(emblemBase);
    const emblemCore = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.026, 0.046, 0.07)),
      track(makeMat(tier, { color: 0xb91c1c, roughness: 0.42 }))
    );
    emblemCore.position.set(0, grilleY, frontZ + 0.018);
    bodyGroup.add(emblemCore);
  } else if (isOka || isVaz2109) {
    for (const gy of [-0.032, 0.032]) {
      const slat = new THREE.Mesh(
        track(new THREE.BoxGeometry(W * 0.5, 0.012, 0.06)),
        underMat
      );
      slat.position.set(0, grilleY + gy, frontZ + 0.015);
      bodyGroup.add(slat);
    }
  } else if (!isZaz) {
    for (const gy of isKamaz ? [-0.14, -0.05, 0.04, 0.13] : [-0.05, 0, 0.05]) {
      const slat = new THREE.Mesh(
        track(new THREE.BoxGeometry(W * (isKamaz ? 0.72 : 0.52), isKamaz ? 0.028 : 0.014, 0.06)),
        isKamaz ? darkTrimMat : chromeMat
      );
      slat.position.set(0, grilleY + gy, frontZ + 0.014);
      bodyGroup.add(slat);
    }
  }

  // Classic Soviet headlights (bloom-safe emissiveIntensity!)
  const headlightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xfff3c4 })
      : new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xffd27a,
          emissiveIntensity: 1.5,
          roughness: 0.2,
          envMapIntensity: 0.3,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

  for (const sx of [-1, 1]) {
    const hlX = isZhiguli || isVaz2104 ? W * 0.315 : isOka ? W * 0.33 : isVaz2109 ? W * 0.34 : W * 0.35;
    const isRectDarkBezel = isZhiguli || isVaz2104 || isOka || isVaz2109;
    // Chrome bezel ring
    const bezel = new THREE.Mesh(
      hasRoundLights
        ? track(new THREE.CylinderGeometry(isBuhanka || isUaz ? 0.14 : 0.125, isBuhanka || isUaz ? 0.14 : 0.125, 0.05, 16))
        : track(new THREE.BoxGeometry(isOka ? 0.21 : isVaz2109 ? 0.29 : isRectDarkBezel ? 0.255 : 0.28, isVaz2109 ? 0.14 : 0.165, 0.05)),
      isRectDarkBezel ? darkTrimMat : chromeMat
    );
    if (hasRoundLights) bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx * hlX, grilleY, frontZ + 0.015);
    bodyGroup.add(bezel);

    const hl = hasRoundLights
      ? new THREE.Mesh(track(new THREE.CylinderGeometry(isBuhanka || isUaz ? 0.118 : 0.105, isBuhanka || isUaz ? 0.118 : 0.105, 0.06, 16)), headlightMat)
      : new THREE.Mesh(track(new THREE.BoxGeometry(isOka ? 0.18 : isVaz2109 ? 0.255 : isRectDarkBezel ? 0.22 : 0.24, isVaz2109 ? 0.112 : 0.132, 0.06)), headlightMat);
    if (hasRoundLights) hl.rotation.x = Math.PI / 2;
    hl.position.set(sx * hlX, grilleY, frontZ + 0.02);
    bodyGroup.add(hl);

    // Turn signals (разведены с окантовкой фары без перекрытия)
    const blink = new THREE.Mesh(
      track(new THREE.BoxGeometry(isRectDarkBezel ? 0.078 : 0.11, isRectDarkBezel ? 0.118 : 0.048, 0.045)),
      track(makeMat(tier, { color: 0xe67e22, roughness: 0.35 }))
    );
    blink.position.set(
      sx * (hasRoundLights ? W * 0.34 : isRectDarkBezel ? W * 0.43 : W * 0.44),
      hasRoundLights ? grilleY + (isZaz ? -0.145 : 0.18) : grilleY,
      frontZ + 0.02
    );
    bodyGroup.add(blink);
  }

  // Iconic tailgate spare wheel on Niva, UAZ-469, and Buhanka!
  if (hasRearSpare) {
    const spareR = isBuhanka || isUaz ? 0.36 : 0.32;
    const spareTire = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spareR, spareR, 0.21, 18)),
      track(makeMat(tier, { color: 0x1e2228, map: tex.tireAlbedo, roughness: 0.9, envMapIntensity: 0.08 }))
    );
    spareTire.rotation.x = Math.PI / 2;
    spareTire.position.set(isBuhanka ? 0.36 : 0.26, isBuhanka ? 0.72 : 0.56, rearZ - 0.12);
    spareTire.castShadow = castShadows;
    bodyGroup.add(spareTire);

    const spareRim = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spareR * 0.52, spareR * 0.52, 0.23, 12)),
      chromeMat
    );
    spareRim.rotation.x = Math.PI / 2;
    spareRim.position.set(isBuhanka ? 0.36 : 0.26, isBuhanka ? 0.72 : 0.56, rearZ - 0.12);
    bodyGroup.add(spareRim);
  }

  // Rear brake & reverse lights
  const brakeLightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0x991b1b })
      : new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0xef4444,
          emissiveIntensity: 0.3,
          roughness: 0.25,
          envMapIntensity: 0.2,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

  const reverseLightMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0x94a3b8 })
      : new THREE.MeshStandardMaterial({
          color: 0xcbd5e1,
          emissive: 0xe2e8f0,
          emissiveIntensity: 0.0,
          roughness: 0.25,
          envMapIntensity: 0.2,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;

  const rearTurnMat = track(makeMat(tier, { color: 0xd97706, roughness: 0.32 }));
  const rearFogMat = track(makeMat(tier, { color: 0xb91c1c, emissive: 0xef4444, emissiveIntensity: 0.22, roughness: 0.28 }));
  for (const sx of [-1, 1]) {
    if (isZhiguli) {
      // Двухъярусный блок-фонарь ВАЗ-2105 по реальному фото:
      // верхний ряд — сплошной красный; нижний ряд (от центра к краю) — красный, белый, оранжевый.
      const housing = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.47, 0.185, 0.036)),
        darkTrimMat
      );
      housing.position.set(sx * 0.54, 0.365, rearZ - 0.01);
      bodyGroup.add(housing);

      // Верхняя широкая секция (габарит / стоп)
      const tlTop = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.435, 0.074, 0.042)),
        brakeLightMat
      );
      tlTop.position.set(sx * 0.54, 0.408, rearZ - 0.014);
      bodyGroup.add(tlTop);

      // Нижняя внутренняя (красная противотуманка / габарит)
      const fogBot = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.11, 0.068, 0.042)),
        rearFogMat
      );
      fogBot.position.set(sx * 0.378, 0.322, rearZ - 0.014);
      bodyGroup.add(fogBot);

      // Нижняя средняя (белый задний ход)
      const rv = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.135, 0.068, 0.042)),
        reverseLightMat
      );
      rv.position.set(sx * 0.512, 0.322, rearZ - 0.014);
      bodyGroup.add(rv);

      // Нижняя внешняя (оранжевый поворотник)
      const turn = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.165, 0.068, 0.042)),
        rearTurnMat
      );
      turn.position.set(sx * 0.674, 0.322, rearZ - 0.014);
      bodyGroup.add(turn);
    } else {
      const tl = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.14, 0.04)),
        brakeLightMat
      );
      tl.position.set(sx * (W * 0.36), 0.38, rearZ - 0.015);
      bodyGroup.add(tl);

      const rv = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.08, 0.09, 0.045)),
        reverseLightMat
      );
      rv.position.set(sx * (W * 0.22), 0.38, rearZ - 0.018);
      bodyGroup.add(rv);
    }
  }

  // Детали крышки багажника (шов, замок, шильдик, ниша под номер)
  if (isZhiguli || isVaz2104 || isVaz2109 || isOka || isZaz) {
    const seam = new THREE.Mesh(track(new THREE.BoxGeometry(W - 0.06, 0.012, 0.016)), darkTrimMat);
    seam.position.set(0, beltY - 0.055, rearZ - 0.008);
    bodyGroup.add(seam);
    const lockCyl = new THREE.Mesh(track(new THREE.CylinderGeometry(0.018, 0.018, 0.022, 10)), chromeMat);
    lockCyl.rotation.x = Math.PI / 2;
    lockCyl.position.set(0, beltY - 0.095, rearZ - 0.01);
    bodyGroup.add(lockCyl);
    const badgeLabel = isZhiguli
      ? 'LADA 2105'
      : isVaz2104
        ? 'LADA 2104'
        : isVaz2109
          ? 'LADA 2109'
          : isOka
            ? 'OKA 1111'
            : 'ZAZ 968M';
    const badgeTex = createBadgeTexture(badgeLabel);
    if (badgeTex) track(badgeTex);
    const badgeMat = track(
      makeMat(tier, {
        color: 0xffffff,
        ...(badgeTex ? { map: badgeTex } : {}),
        roughness: 0.4,
        metalness: 0.5,
      })
    );
    const badge = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.036, 0.012)), badgeMat);
    badge.position.set(-(W * 0.29), beltY - 0.095, rearZ - 0.009);
    bodyGroup.add(badge);
    if (isZhiguli) {
      // Углублённая чёрная подложка под номер между фонарями
      const niche = new THREE.Mesh(track(new THREE.BoxGeometry(0.56, 0.175, 0.014)), darkTrimMat);
      niche.position.set(0, 0.365, rearZ - 0.007);
      bodyGroup.add(niche);
    }
  }

  // Bumpers: stock chrome / dark plastic (Ока, 2109) vs heavy steel bullbar
  const stockBumperMat = isOka || isVaz2109 ? darkTrimMat : chromeMat;
  const bumperStock = new THREE.Group();
  const fBump = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.08, 0.11, 0.16)),
    stockBumperMat
  );
  fBump.position.set(0, 0.16, frontZ + 0.08);
  bumperStock.add(fBump);
  const rBump = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.06, 0.1, 0.14)),
    stockBumperMat
  );
  rBump.position.set(0, 0.16, rearZ - 0.07);
  bumperStock.add(rBump);
  bodyGroup.add(bumperStock);

  const bumperHeavy = new THREE.Group();
  const heavyDepth = isTruck ? 0.2 : 0.15;
  const heavyZ = frontZ + (isTruck ? 0.12 : 0.095);
  const heavyH = isTruck ? 0.16 : 0.13;
  const hFront = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + (isTruck ? 0.14 : 0.09), heavyH, heavyDepth)),
    darkTrimMat
  );
  hFront.position.set(0, isTruck ? 0.18 : 0.17, heavyZ);
  bumperHeavy.add(hFront);
  const bullH = isZhiguli ? 0.26 : isTruck ? 0.44 : 0.36;
  const bullCenterY = (isTruck ? 0.18 : 0.17) + heavyH * 0.4 + bullH * 0.5;
  const bullX = isZhiguli ? 0.32 : 0.36;
  const bullZ = heavyZ + heavyDepth * 0.35;
  const bullL = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.024, bullH, 8)),
    darkTrimMat
  );
  bullL.position.set(-bullX, bullCenterY, bullZ);
  bumperHeavy.add(bullL);
  const bullR = bullL.clone();
  bullR.position.x = bullX;
  bumperHeavy.add(bullR);
  const bullTop = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, bullX * 2 + 0.04, 8)),
    darkTrimMat
  );
  bullTop.rotation.z = Math.PI / 2;
  bullTop.position.set(0, bullCenterY + bullH * 0.5, bullZ);
  bumperHeavy.add(bullTop);
  // Задний силовой бампер тоже матовый чёрный, без несоответствия с передом
  const hRear = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.08, isTruck ? 0.14 : 0.115, 0.14)),
    darkTrimMat
  );
  hRear.position.set(0, 0.165, rearZ - 0.07);
  bumperHeavy.add(hRear);
  // Тонкая алюминиевая вставка на заднем силовом бампере ВАЗ-2105 (как на оригинальном фото)
  if (isZhiguli) {
    const rTrim = new THREE.Mesh(track(new THREE.BoxGeometry(W + 0.04, 0.022, 0.022)), chromeMat);
    rTrim.position.set(0, 0.215, rearZ - 0.135);
    bumperHeavy.add(rTrim);
  }
  bumperHeavy.visible = owned.upgrades.bumper;
  bumperStock.visible = !owned.upgrades.bumper;
  bodyGroup.add(bumperHeavy);

  // License plates с процедурным российским номером (передний вынесен на активный бампер)
  const plateCode = isZhiguli ? 'Х841ТУ' : isOka ? 'А111ОУ' : isZaz ? 'К968МН' : isVaz2109 ? 'М209СР' : isVaz2104 ? 'Е204ТК' : 'Т432ГД';
  const plateReg = isZhiguli ? '38' : isVaz2109 || isVaz2104 ? '77' : '54';
  const plateTex = createLicensePlateTexture(plateCode, plateReg);
  if (plateTex) track(plateTex);
  const plateMat = track(
    makeMat(tier, {
      color: plateTex ? 0xffffff : 0xd8dee6,
      ...(plateTex ? { map: plateTex } : {}),
      roughness: 0.65,
      envMapIntensity: 0.1,
    })
  );
  const frontPlateZ = owned.upgrades.bumper ? heavyZ + heavyDepth * 0.5 + 0.012 : frontZ + 0.172;
  const frontPlateFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.47, 0.118, 0.014)), darkTrimMat);
  frontPlateFrame.position.set(0, isTruck ? 0.18 : 0.165, frontPlateZ - 0.004);
  bodyGroup.add(frontPlateFrame);
  const plateFront = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.098, 0.018)), plateMat);
  plateFront.position.set(0, isTruck ? 0.18 : 0.165, frontPlateZ);
  bodyGroup.add(plateFront);
  const rearPlateFrame = new THREE.Mesh(track(new THREE.BoxGeometry(0.47, 0.118, 0.014)), darkTrimMat);
  rearPlateFrame.position.set(isNiva ? -0.32 : 0, 0.365, rearZ - 0.018);
  bodyGroup.add(rearPlateFrame);
  const plateRear = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.098, 0.018)), plateMat);
  plateRear.position.set(isNiva ? -0.32 : 0, 0.365, rearZ - 0.026);
  // Разворот текстуры заднего номера на -Z
  plateRear.rotation.y = Math.PI;
  bodyGroup.add(plateRear);

  // Side mirrors on slender stalks (посажены ближе к рамке передней двери)
  const mirrorY = isZhiguli || isVaz2104 || isVaz2109 || isOka ? beltY + 0.055 : beltY + 0.1;
  const mirrorZ = isZhiguli || isVaz2104 || isVaz2109 || isOka ? cowlZ - 0.22 : cowlZ - 0.12;
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, 0.022, 0.022)), darkTrimMat);
    stalk.position.set(sx * (halfW + 0.03), mirrorY, mirrorZ);
    bodyGroup.add(stalk);
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.125, 0.088, 0.055)), darkTrimMat);
    housing.position.set(sx * (halfW + 0.105), mirrorY + 0.015, mirrorZ - 0.015);
    bodyGroup.add(housing);
  }

  // Выхлопная труба: на ВАЗ-2105/2104 выходит СЛЕВА (+X при взгляде вдоль +Z)
  const exhaustLocal = isTruck
    ? new THREE.Vector3(-(halfW - 0.16), roofY + 0.38, rearTubFrontZ - 0.12)
    : new THREE.Vector3(isZhiguli || isVaz2104 ? 0.48 : -Math.min(0.46, halfW * 0.62), 0.06, rearZ - 0.1);
  const exMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(isTruck ? 0.055 : 0.036, isTruck ? 0.06 : 0.042, isTruck ? 1.85 : 0.28, 8)),
    chromeMat
  );
  if (!isTruck) exMesh.rotation.x = Math.PI / 2;
  exMesh.position.set(
    exhaustLocal.x,
    isTruck ? exhaustLocal.y - 0.9 : exhaustLocal.y,
    exhaustLocal.z
  );
  bodyGroup.add(exMesh);

  // Volumetric headlight cones (subtle, additive in snow/night)
  const beamMat = track(
    new THREE.MeshBasicMaterial({
      map: tex.lightCone,
      color: 0xffe9b5,
      transparent: true,
      opacity: 0.22,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    })
  );
  const beamCones: THREE.Mesh[] = [];
  const beamGeo = track(new THREE.ConeGeometry(2.4, 15, 14, 1, true));
  beamGeo.rotateX(-Math.PI / 2);
  beamGeo.translate(0, 0, 7.5);
  for (const sx of [-1, 1]) {
    const cone = new THREE.Mesh(beamGeo, beamMat);
    cone.position.set(sx * (W * 0.34), grilleY, frontZ + 0.08);
    cone.rotation.x = 0.07;
    bodyGroup.add(cone);
    beamCones.push(cone);
  }

  // --- Sleek Expedition Roof Rack (tucked low on roof!) ---
  const cargoRackGroup = new THREE.Group();
  const rackTopY = roofY + 0.095;
  const rackW = roofW - 0.12;
  const rackL = roofLen - 0.2;
  const railLong = track(new THREE.BoxGeometry(0.035, 0.04, rackL));
  const railCross = track(new THREE.BoxGeometry(rackW, 0.03, 0.035));
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(railLong, darkTrimMat);
    rail.position.set(sx * rackW * 0.5, rackTopY, roofMidZ);
    cargoRackGroup.add(rail);
    for (const fz of [-0.42, 0.42]) {
      const foot = new THREE.Mesh(track(new THREE.BoxGeometry(0.04, 0.06, 0.08)), darkTrimMat);
      foot.position.set(sx * rackW * 0.5, roofY + 0.055, roofMidZ + fz * rackL);
      cargoRackGroup.add(foot);
    }
  }
  for (let i = -2; i <= 2; i++) {
    const bar = new THREE.Mesh(railCross, darkTrimMat);
    bar.position.set(0, roofY + 0.075, roofMidZ + (i / 2) * (rackL * 0.46));
    cargoRackGroup.add(bar);
  }
  bodyGroup.add(cargoRackGroup);

  // LED lightbar (if purchased)
  const lightbarGroup = new THREE.Group();
  const lbHousing = new THREE.Mesh(
    track(new THREE.BoxGeometry(1.06, 0.065, 0.08)),
    darkTrimMat
  );
  lbHousing.position.set(0, roofY + 0.12, roofFrontZ + 0.04);
  lightbarGroup.add(lbHousing);
  const lightbarMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      : new THREE.MeshStandardMaterial({
          color: 0xe0f2fe,
          emissive: 0xbae6fd,
          emissiveIntensity: 0,
          roughness: 0.2,
          envMapIntensity: 0.3,
        })
  ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
  const lbStrip = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.98, 0.04, 0.025)),
    lightbarMat
  );
  lbStrip.position.set(0, roofY + 0.12, roofFrontZ + 0.08);
  lightbarGroup.add(lbStrip);
  lightbarGroup.visible = owned.upgrades.lightbar;
  bodyGroup.add(lightbarGroup);

  // Плафон «Т» такси на передней части крыши (не перекрывает багажный бокс)
  let taxiSignMat: THREE.MeshStandardMaterial | THREE.MeshBasicMaterial | null = null;
  if (isTaxi) {
    const taxiTex = createTaxiSignTexture();
    if (taxiTex) track(taxiTex);
    taxiSignMat = track(
      tier === 'lambert'
        ? new THREE.MeshBasicMaterial({ color: 0xfacc15, ...(taxiTex ? { map: taxiTex } : {}) })
        : new THREE.MeshStandardMaterial({
            color: 0xfacc15,
            ...(taxiTex ? { map: taxiTex } : {}),
            emissive: 0xf59e0b,
            emissiveIntensity: 0.25,
            roughness: 0.32,
          })
    ) as THREE.MeshStandardMaterial | THREE.MeshBasicMaterial;
    const taxiBase = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.025, 0.14)), darkTrimMat);
    taxiBase.position.set(0, roofY + 0.044, roofFrontZ - 0.14);
    bodyGroup.add(taxiBase);
    const taxiBox = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.105, 0.115)), taxiSignMat);
    taxiBox.position.set(0, roofY + 0.108, roofFrontZ - 0.14);
    bodyGroup.add(taxiBox);
  }

  // Flat strapped spare jerrycan tucked neatly inside the roof rack!
  const spareCanMesh = buildCargoMesh('jerrycan', tier, tex) as THREE.Group;
  spareCanMesh.position.set(-rackW * 0.28, roofY + 0.16, roofRearZ + 0.34);
  spareCanMesh.visible = false;
  bodyGroup.add(spareCanMesh);

  // Expedition roofbox upgrade (сидит ровно на поперечинах, без самосветящейся наклейки)
  if (owned.upgrades.roofbox) {
    const boxGroup = new THREE.Group();
    const boxW = isTruck || isBuhanka ? 0.72 : 0.56;
    const boxH = isTruck || isBuhanka ? 0.23 : 0.175;
    const boxLen = Math.min(isTruck || isBuhanka ? 1.55 : rackL * 0.88, rackL * 0.88);
    const boxX = 0;
    const boxCenterY = roofY + 0.09 + boxH * 0.5;
    const boxZ = roofMidZ - 0.02;
    const boxBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(boxW, boxH, boxLen)),
      track(makeMat(tier, { color: 0x1c2430, roughness: 0.44, metalness: 0.22, clearcoat: 0.35 }))
    );
    boxBody.position.set(boxX, boxCenterY, boxZ);
    boxBody.castShadow = castShadows;
    boxGroup.add(boxBody);
    const boxLid = new THREE.Mesh(
      track(new THREE.BoxGeometry(boxW - 0.05, 0.048, boxLen - 0.08)),
      track(makeMat(tier, { color: 0x2b3648, roughness: 0.4, metalness: 0.28 }))
    );
    boxLid.position.set(boxX, boxCenterY + boxH * 0.5 + 0.015, boxZ);
    boxGroup.add(boxLid);
    // Матовый не-самосветящийся шильдик сбоку вместо светящегося MeshBasicMaterial
    const badgeMat = track(makeMat(tier, { color: 0x94a3b8, roughness: 0.45, metalness: 0.55 }));
    for (const sx of [-1, 1]) {
      const badge = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.016, 0.036, 0.2)),
        badgeMat
      );
      badge.position.set(boxX + sx * (boxW * 0.5 + 0.004), boxCenterY, boxZ);
      boxGroup.add(badge);
    }
    bodyGroup.add(boxGroup);
  }

  // Snorkel intake pipe upgrade (повторяет завал передней стойки A и уходит в крыло без висящего конца)
  if (owned.upgrades.snorkel) {
    const snkGrp = new THREE.Group();
    const botX = -(halfW + 0.025);
    const topX = -(roofW * 0.5 + 0.02);
    const entryStub = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.075, 0.07, 0.09)),
      darkTrimMat
    );
    entryStub.position.set(-(halfW - 0.005), beltY - 0.02, cowlZ + 0.16);
    snkGrp.add(entryStub);

    const horiz = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.036, 0.036, 0.22, 10)),
      darkTrimMat
    );
    horiz.rotation.x = Math.PI / 2;
    horiz.position.set(botX, beltY - 0.02, cowlZ + 0.07);
    snkGrp.add(horiz);

    const riser = createPillar(
      new THREE.Vector3(botX, beltY - 0.02, cowlZ - 0.03),
      new THREE.Vector3(topX, roofY + 0.09, roofFrontZ + 0.03),
      0.068,
      darkTrimMat
    );
    snkGrp.add(riser);

    const ramHead = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.095, 0.095, 0.13)),
      darkTrimMat
    );
    ramHead.position.set(topX, roofY + 0.115, roofFrontZ + 0.06);
    snkGrp.add(ramHead);
    bodyGroup.add(snkGrp);
  }

  // --- Detailed Left-Hand Drive Soviet Cockpit (+X is LEFT looking along +Z!) ---
  const dashZ = cowlZ - 0.16;
  const dashY = beltY + 0.04;
  const dash = new THREE.Mesh(
    track(new THREE.BoxGeometry(W - 0.2, 0.22, 0.3)),
    interiorMat
  );
  dash.position.set(0, dashY - 0.06, dashZ);
  bodyGroup.add(dash);

  // Rearview mirror attached inside top of windshield (live WebGLRenderTarget surface!)
  const mirrorStem = new THREE.Mesh(track(new THREE.BoxGeometry(0.02, 0.09, 0.02)), darkTrimMat);
  mirrorStem.position.set(0, roofY - 0.085, roofFrontZ - 0.04);
  bodyGroup.add(mirrorStem);
  const rvHousing = new THREE.Mesh(track(new THREE.BoxGeometry(0.28, 0.092, 0.026)), darkTrimMat);
  rvHousing.position.set(0, roofY - 0.14, roofFrontZ - 0.05);
  bodyGroup.add(rvHousing);

  const mirrorMat = track(
    new THREE.MeshBasicMaterial({
      color: 0x3b4f66,
    })
  );
  const rearviewMirrorMesh = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.255, 0.074)),
    mirrorMat
  );
  rearviewMirrorMesh.position.set(0, roofY - 0.14, roofFrontZ - 0.066);
  rearviewMirrorMesh.rotation.y = Math.PI;
  bodyGroup.add(rearviewMirrorMesh);

  // Instrument cluster housing with 4 CLEAN, NON-OVERLAPPING Soviet round dials!
  const binnacle = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.68, 0.16, 0.14)),
    interiorMat
  );
  binnacle.position.set(driverX - 0.01, dashY + 0.08, dashZ - 0.08);
  bodyGroup.add(binnacle);

  const makeNeedle = (len: number, color: number) => {
    const pivot = new THREE.Group();
    const blade = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.006, len, 0.004)),
      track(new THREE.MeshBasicMaterial({ color }))
    );
    blade.position.y = len * 0.42;
    pivot.add(blade);
    return pivot;
  };

  const buildDial = (xOff: number, radius: number, yOff: number, map: THREE.Texture) => {
    const dial = new THREE.Mesh(
      track(new THREE.CircleGeometry(radius, 20)),
      track(new THREE.MeshBasicMaterial({ map }))
    );
    dial.position.set(xOff, dashY + yOff, dashZ - 0.155);
    dial.rotation.y = Math.PI;
    bodyGroup.add(dial);
  };

  const dxOff = driverX - 0.33;
  // Speedo (right), Tacho (center-left), Fuel (small far-left top), Temp (small right-side)
  buildDial(0.17 + dxOff, 0.064, 0.085, tex.speedGauge);
  buildDial(0.33 + dxOff, 0.064, 0.085, tex.rpmGauge);
  buildDial(0.49 + dxOff, 0.05, 0.085, tex.fuelGauge);
  buildDial(0.61 + dxOff, 0.05, 0.085, tex.tempGauge);

  const speedNeedle = makeNeedle(0.05, 0xf97316);
  speedNeedle.position.set(0.17 + dxOff, dashY + 0.085, dashZ - 0.16);
  speedNeedle.rotation.y = Math.PI;
  bodyGroup.add(speedNeedle);

  const rpmNeedle = makeNeedle(0.05, 0xef4444);
  rpmNeedle.position.set(0.33 + dxOff, dashY + 0.085, dashZ - 0.16);
  rpmNeedle.rotation.y = Math.PI;
  bodyGroup.add(rpmNeedle);

  const fuelNeedle = makeNeedle(0.038, 0xf59e0b);
  fuelNeedle.position.set(0.49 + dxOff, dashY + 0.085, dashZ - 0.16);
  fuelNeedle.rotation.y = Math.PI;
  bodyGroup.add(fuelNeedle);

  const tempNeedle = makeNeedle(0.038, 0x38bdf8);
  tempNeedle.position.set(0.61 + dxOff, dashY + 0.085, dashZ - 0.16);
  tempNeedle.rotation.y = Math.PI;
  bodyGroup.add(tempNeedle);

  // Dashboard warning lamps cleanly beneath dials
  const lampLow = track(new THREE.MeshBasicMaterial({ color: 0x263140 }));
  const lampLock = track(new THREE.MeshBasicMaterial({ color: 0x263140 }));
  const lampBrake = track(new THREE.MeshBasicMaterial({ color: 0x263140 }));
  const lampFuel = track(new THREE.MeshBasicMaterial({ color: 0x263140 }));
  const lampBeam = track(new THREE.MeshBasicMaterial({ color: 0x263140 }));
  const lampGeo = track(new THREE.BoxGeometry(0.022, 0.014, 0.006));
  [lampLow, lampLock, lampBrake, lampFuel, lampBeam].forEach((lm, idx) => {
    const m = new THREE.Mesh(lampGeo, lm);
    m.position.set(0.16 + dxOff + idx * 0.036, dashY + 0.01, dashZ - 0.156);
    bodyGroup.add(m);
  });

  // Steering column + thin-rim classic Lada / large Soviet truck steering wheel
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(driverX, dashY + 0.04, dashZ - 0.34);
  steeringWheel.rotation.x = isTruck ? 0.56 : 0.34;
  steeringWheel.add(
    new THREE.Mesh(track(new THREE.TorusGeometry(isTruck ? 0.21 : 0.155, 0.015, 8, 24)), darkTrimMat)
  );
  steeringWheel.add(
    new THREE.Mesh(track(new THREE.BoxGeometry(0.3, 0.024, 0.014)), darkTrimMat)
  );
  const spokeV = new THREE.Mesh(track(new THREE.BoxGeometry(0.028, 0.15, 0.014)), darkTrimMat);
  spokeV.position.y = -0.075;
  steeringWheel.add(spokeV);
  steeringWheel.add(
    new THREE.Mesh(track(new THREE.BoxGeometry(0.08, 0.055, 0.022)), interiorMat)
  );
  bodyGroup.add(steeringWheel);

  // Center gear lever
  const gearLever = new THREE.Group();
  gearLever.position.set(0.0, floorY + 0.14, dashZ - 0.32);
  const stick = new THREE.Mesh(track(new THREE.CylinderGeometry(0.009, 0.011, 0.36, 6)), chromeMat);
  stick.position.y = 0.18;
  gearLever.add(stick);
  const knob = new THREE.Mesh(track(new THREE.SphereGeometry(0.025, 8, 8)), darkTrimMat);
  knob.position.y = 0.36;
  gearLever.add(knob);
  bodyGroup.add(gearLever);

  // Windshield wipers resting cleanly on OUTER base of windshield
  const wipers: THREE.Object3D[] = [];
  for (const wx of [-0.26, 0.28]) {
    const wp = new THREE.Group();
    wp.position.set(wx, beltY + 0.045, cowlZ + 0.02);
    wp.rotation.x = -Math.atan2(cowlZ - roofFrontZ, roofY - beltY);
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.015, 0.42, 0.01)), darkTrimMat);
    arm.position.y = 0.21;
    wp.add(arm);
    bodyGroup.add(wp);
    wipers.push(wp);
  }

  // --- 4 Articulated Wheel Assemblies (tucked snugly in arches!) ---
  const tireMat = track(
    makeMat(tier, {
      color: 0xffffff,
      map: tex.tireAlbedo,
      ...(tier !== 'lambert' ? { bumpMap: tex.tireBump, bumpScale: 0.04 } : {}),
      roughness: 0.92,
      metalness: 0.02,
      envMapIntensity: 0.08,
    })
  );
  const rimMat = track(
    makeMat(tier, {
      color: isNiva ? 0xc2cbd6 : 0x9aa5b4,
      roughness: 0.3,
      metalness: 0.72,
      envMapIntensity: 0.55,
    })
  );
  const chainMat = track(
    makeMat(tier, { color: 0xe2e8f0, roughness: 0.24, metalness: 0.9, envMapIntensity: 0.65 })
  );

  const wheelPivots: THREE.Group[] = [];
  const wheelMeshes: THREE.Group[] = [];
  const chainMeshes: THREE.Object3D[] = [];
  const wheelGeo = track(
    new THREE.CylinderGeometry(spec.wheelRadius, spec.wheelRadius, spec.wheelWidth, 22)
  );
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(
    new THREE.CylinderGeometry(spec.wheelRadius * 0.56, spec.wheelRadius * 0.56, spec.wheelWidth + 0.014, 16)
  );
  rimGeo.rotateZ(Math.PI / 2);
  const lugGeo = track(new THREE.BoxGeometry(spec.wheelWidth + 0.024, 0.028, 0.028));

  for (let i = 0; i < 4; i++) {
    const pivot = new THREE.Group();
    const spinGroup = new THREE.Group();
    pivot.add(spinGroup);

    const tire = new THREE.Mesh(wheelGeo, tireMat);
    tire.castShadow = castShadows;
    spinGroup.add(tire);

    const rim = new THREE.Mesh(rimGeo, rimMat);
    spinGroup.add(rim);

    // Classic Soviet center hubcap + 5 lug bolts
    const hub = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.wheelRadius * 0.26, spec.wheelRadius * 0.26, spec.wheelWidth + 0.036, 12)),
      chromeMat
    );
    hub.rotation.z = Math.PI / 2;
    spinGroup.add(hub);

    // Tire chains (visible when equipped with V!)
    const chainGroup = new THREE.Group();
    for (let c = 0; c < 8; c++) {
      const ang = (c / 8) * Math.PI * 2;
      const bar = new THREE.Mesh(lugGeo, chainMat);
      bar.position.set(
        0,
        Math.cos(ang) * (spec.wheelRadius + 0.008),
        Math.sin(ang) * (spec.wheelRadius + 0.008)
      );
      bar.rotation.x = ang;
      chainGroup.add(bar);
    }
    chainGroup.visible = false;
    spinGroup.add(chainGroup);
    chainMeshes.push(chainGroup);

    root.add(pivot);
    wheelPivots.push(pivot);
    wheelMeshes.push(spinGroup);
  }

  // Decorative middle 6x6 tandem bogie axle for authentic ZIL-131 & KamAZ-4310 silhouettes!
  const midTruckWheels: THREE.Group[] = [];
  if (isTruck) {
    const midZ = isKamaz ? -0.45 : -0.42;
    const bogieAxle = new THREE.Mesh(axleGeo, underMat);
    bogieAxle.position.set(0, -0.06, midZ);
    bodyGroup.add(bogieAxle);
    for (const sx of [-1, 1]) {
      const spinGrp = new THREE.Group();
      spinGrp.position.set(sx * spec.trackWidth * 0.5, -0.08, midZ);
      const tMesh = new THREE.Mesh(wheelGeo, tireMat);
      tMesh.castShadow = castShadows;
      spinGrp.add(tMesh);
      spinGrp.add(new THREE.Mesh(rimGeo, rimMat));
      root.add(spinGrp);
      midTruckWheels.push(spinGrp);
    }
  }

  // Contact shadow beneath car
  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(spec.bodyWidth * 1.45, spec.bodyLength * 1.18)),
    track(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.56,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  contactShadow.rotation.x = -Math.PI / 2;
  root.add(contactShadow);

  let wiperPhase = 0;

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
    // Positioned cleanly inside open cabin with full view over hood, dials & rearview mirror!
    cockpitCamLocal: new THREE.Vector3(
      driverX,
      isKamaz ? 1.98 : isUral ? 1.66 : isBuhanka ? 1.44 : isUaz ? 1.28 : isNiva ? 1.1 : isVaz2104 ? 1.02 : isOka ? 0.98 : 0.96,
      isKamaz ? 2.18 : isUral ? 0.68 : isBuhanka ? 1.15 : isUaz ? -0.02 : isNiva ? -0.02 : isOka ? -0.02 : 0.04
    ),
    hoodCamLocal: new THREE.Vector3(
      0,
      beltY + (isTruck ? 0.68 : isBuhanka ? 0.56 : 0.32),
      isBuhanka || isKamaz ? frontZ - 0.28 : cowlZ - 0.1
    ),
    rearviewMirrorMesh,
    mirrorMat,
    rackTopY,
    rackCenterZ: roofMidZ,
    updateVisuals: (p) => {
      snowOverlayMat.opacity = Math.min(0.75, p.snowCoat * 0.68);

      const beamOn = p.lightMode > 0;
      const highBeam = p.lightMode === 2;
      if ('emissiveIntensity' in headlightMat) {
        headlightMat.emissiveIntensity = beamOn ? (highBeam ? 2.4 : 1.35) : 0.05;
      } else {
        headlightMat.color.setHex(beamOn ? 0xfff6d2 : 0x64748b);
      }
      if ('emissiveIntensity' in lightbarMat) {
        lightbarMat.emissiveIntensity = highBeam && lightbarGroup.visible ? 2.6 : 0.0;
      }
      if (taxiSignMat && 'emissiveIntensity' in taxiSignMat) {
        taxiSignMat.emissiveIntensity = beamOn ? 1.15 : 0.22;
      }
      beamMat.opacity = beamOn
        ? (highBeam ? 0.25 : 0.15) * (0.4 + p.weatherFogFactor * 0.65)
        : 0;
      for (const cone of beamCones) {
        cone.visible = beamOn;
        cone.scale.z = highBeam ? 1.25 : 0.85;
      }

      if ('emissiveIntensity' in brakeLightMat) {
        brakeLightMat.emissiveIntensity = p.braking ? 2.2 : beamOn ? 0.55 : 0.1;
      } else {
        brakeLightMat.color.setHex(p.braking ? 0xef4444 : 0x7f1d1d);
      }
      if ('emissiveIntensity' in reverseLightMat) {
        reverseLightMat.emissiveIntensity = p.reversing ? 1.9 : 0.0;
      }

      for (const cm of chainMeshes) {
        cm.visible = p.chainsEquipped;
      }

      steeringWheel.rotation.z = -p.steerAngle * 3.8;

      const speedFrac = Math.min(1, Math.abs(p.speedKmh) / 160);
      speedNeedle.rotation.z = Math.PI * 0.75 - speedFrac * Math.PI * 1.5;
      const rpmFrac = Math.min(1.04, Math.max(0, p.rpm / 7000));
      rpmNeedle.rotation.z = Math.PI * 0.75 - rpmFrac * Math.PI * 1.5;
      fuelNeedle.rotation.z = Math.PI * 0.65 - Math.max(0, Math.min(1, p.fuelFrac)) * Math.PI * 1.3;
      tempNeedle.rotation.z =
        Math.PI * 0.65 - Math.max(0, Math.min(1, (p.tempC - 50) / 80)) * Math.PI * 1.3;

      const gX = p.gear === -1 ? 0.22 : p.gear === 0 ? 0 : (p.gear - 1) % 2 === 0 ? -0.18 : 0.18;
      const gZ = p.gear === 0 ? 0 : p.gear <= 2 ? 0.22 : p.gear <= 4 ? -0.22 : 0.0;
      gearLever.rotation.z = THREE.MathUtils.lerp(gearLever.rotation.z, gX, 1 - Math.exp(-14 * p.dt));
      gearLever.rotation.x = THREE.MathUtils.lerp(gearLever.rotation.x, gZ, 1 - Math.exp(-14 * p.dt));

      lampLow.color.setHex(p.lowRange ? 0xf59e0b : 0x263140);
      lampLock.color.setHex(p.diffLock ? 0xef4444 : 0x263140);
      lampBrake.color.setHex(p.braking ? 0xef4444 : 0x263140);
      lampFuel.color.setHex(p.fuelFrac < 0.2 ? 0xf59e0b : 0x263140);
      lampBeam.color.setHex(highBeam ? 0x38bdf8 : beamOn ? 0x22c55e : 0x263140);

      if (p.wipersOn) {
        wiperPhase += p.dt * 3.8;
        const sweep = -0.15 - (Math.sin(wiperPhase) * 0.5 + 0.5) * 1.15;
        for (const wp of wipers) wp.rotation.z = sweep;
      } else {
        for (const wp of wipers) {
          wp.rotation.z = THREE.MathUtils.lerp(wp.rotation.z, -1.25, 1 - Math.exp(-8 * p.dt));
        }
      }
      for (const mw of midTruckWheels) {
        mw.rotation.x = wheelMeshes[2].rotation.x;
        mw.position.y = wheelPivots[2].position.y;
      }
      void p.timeSec;
    },
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}

export interface TrailerRig {
  root: THREE.Group;
  cargoDeckGroup: THREE.Group;
  deckTopY: number;
  wheelSpinGroups: THREE.Group[];
  dispose: () => void;
}

/**
 * Soviet tandem-axle flatbed cargo trailer aligned exactly with physics.ts hitch solver:
 * - Origin is trailer body center (+Z forward toward tow hitch).
 * - Steel drawbar tongue extends to z = +2.65 to meet car's hitchOffsetZ.
 * - Tandem wheel radius 0.40 m centered at y = -0.16 m so bottoms touch ground at y = -0.56 m.
 */
export function buildTrailerRig(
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
    makeMat(tier, { color: 0x202630, roughness: 0.72, metalness: 0.45, envMapIntensity: 0.22 })
  );
  const woodMat = track(
    makeMat(tier, {
      color: 0x5d4935,
      map: tex.woodAlbedo,
      roughness: 0.9,
      envMapIntensity: 0.08,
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
    makeMat(tier, { color: 0x9aa5b4, roughness: 0.35, metalness: 0.7, envMapIntensity: 0.45 })
  );
  const tailMat = track(
    tier === 'lambert'
      ? new THREE.MeshBasicMaterial({ color: 0xef4444 })
      : new THREE.MeshStandardMaterial({
          color: 0x991b1b,
          emissive: 0xef4444,
          emissiveIntensity: 0.65,
          roughness: 0.3,
        })
  );

  // Trailer flatbed frame & deck
  const bedW = 1.98;
  const bedL = 3.25;
  const deckY = 0.28;
  const deck = new THREE.Mesh(track(new THREE.BoxGeometry(bedW, 0.12, bedL)), woodMat);
  deck.position.set(0, deckY, -0.15);
  deck.castShadow = castShadows;
  deck.receiveShadow = castShadows;
  root.add(deck);

  // Under-frame rails
  for (const sx of [-0.58, 0.58]) {
    const rail = new THREE.Mesh(track(new THREE.BoxGeometry(0.11, 0.16, bedL - 0.12)), steelMat);
    rail.position.set(sx, deckY - 0.14, -0.15);
    root.add(rail);
  }

  // Side timber walls & corner stakes
  const wallH = 0.58;
  for (const sx of [-1, 1]) {
    const side = new THREE.Mesh(track(new THREE.BoxGeometry(0.07, wallH, bedL - 0.04)), woodMat);
    side.position.set(sx * (bedW * 0.5 - 0.03), deckY + wallH * 0.5 + 0.06, -0.15);
    side.castShadow = castShadows;
    root.add(side);
    for (let i = 0; i < 3; i++) {
      const sz = 1.32 - i * 1.48;
      const stake = new THREE.Mesh(track(new THREE.BoxGeometry(0.09, wallH + 0.12, 0.07)), steelMat);
      stake.position.set(sx * (bedW * 0.5 + 0.01), deckY + wallH * 0.5 + 0.07, sz);
      root.add(stake);
    }
  }
  const frontWall = new THREE.Mesh(track(new THREE.BoxGeometry(bedW, wallH, 0.08)), woodMat);
  frontWall.position.set(0, deckY + wallH * 0.5 + 0.06, 1.44);
  frontWall.castShadow = castShadows;
  root.add(frontWall);

  const rearWall = new THREE.Mesh(track(new THREE.BoxGeometry(bedW, wallH, 0.08)), woodMat);
  rearWall.position.set(0, deckY + wallH * 0.5 + 0.06, -1.74);
  rearWall.castShadow = castShadows;
  root.add(rearWall);

  // Rear taillights + amber reflectors
  for (const sx of [-1, 1]) {
    const tl = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.12, 0.04)), tailMat);
    tl.position.set(sx * 0.72, deckY + 0.04, -1.79);
    root.add(tl);
  }

  // Группа реального динамического груза на платформе прицепа (синхронизируется из physics.rackCargo)
  const cargoDeckGroup = new THREE.Group();
  root.add(cargoDeckGroup);

  // A-frame steel drawbar tongue reaching z = +2.65!
  for (const sx of [-1, 1]) {
    root.add(
      createPillar(
        new THREE.Vector3(sx * 0.55, deckY - 0.14, 1.38),
        new THREE.Vector3(0, -0.22, 2.65),
        0.075,
        steelMat
      )
    );
  }
  const hitchCoupler = new THREE.Mesh(track(new THREE.SphereGeometry(0.08, 10, 8)), steelMat);
  hitchCoupler.position.set(0, -0.22, 2.65);
  root.add(hitchCoupler);

  // Grounded tandem axles (radius 0.40 m, center y = -0.16 m -> bottoms sit flush at y = -0.56 m!)
  const wheelR = 0.4;
  const wheelW = 0.26;
  const wheelGeo = track(new THREE.CylinderGeometry(wheelR, wheelR, wheelW, 18));
  wheelGeo.rotateZ(Math.PI / 2);
  const rimGeo = track(new THREE.CylinderGeometry(wheelR * 0.54, wheelR * 0.54, wheelW + 0.014, 12));
  rimGeo.rotateZ(Math.PI / 2);
  const axleGeo = track(new THREE.CylinderGeometry(0.045, 0.045, bedW - 0.16, 8));
  axleGeo.rotateZ(Math.PI / 2);

  const wheelSpinGroups: THREE.Group[] = [];
  for (const az of [0.22, -0.78]) {
    const axle = new THREE.Mesh(axleGeo, steelMat);
    axle.position.set(0, -0.16, az);
    root.add(axle);
    for (const sx of [-1, 1]) {
      const spin = new THREE.Group();
      spin.position.set(sx * (bedW * 0.5 - 0.05), -0.16, az);
      const t = new THREE.Mesh(wheelGeo, tireMat);
      t.castShadow = castShadows;
      spin.add(t);
      spin.add(new THREE.Mesh(rimGeo, rimMat));
      root.add(spin);
      wheelSpinGroups.push(spin);
    }
  }

  // Contact shadow beneath trailer
  const tShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(bedW * 1.38, bedL * 1.15)),
    track(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.48,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  tShadow.rotation.x = -Math.PI / 2;
  tShadow.position.set(0, -0.52, -0.15);
  root.add(tShadow);

  return {
    root,
    cargoDeckGroup,
    deckTopY: deckY + 0.06,
    wheelSpinGroups,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
