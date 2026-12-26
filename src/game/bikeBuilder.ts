import * as THREE from 'three';
import type { CarRig } from './carBuilder';
import { VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type { MaterialTier, VehicleOwnedState } from './types';

function makeBikeMat(
  tier: MaterialTier,
  opts: {
    color: number | string;
    roughness?: number;
    metalness?: number;
    emissive?: number;
    emissiveIntensity?: number;
    transparent?: boolean;
    opacity?: number;
  }
): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  if (tier === 'lambert') {
    const params: THREE.MeshLambertMaterialParameters = { color: opts.color };
    if (opts.transparent !== undefined) params.transparent = opts.transparent;
    if (opts.opacity !== undefined) params.opacity = opts.opacity;
    return new THREE.MeshLambertMaterial(params);
  }
  const params: THREE.MeshStandardMaterialParameters = {
    color: opts.color,
    roughness: opts.roughness ?? 0.6,
    metalness: opts.metalness ?? 0.2,
    envMapIntensity: 0.35,
  };
  if (opts.emissive !== undefined) params.emissive = opts.emissive;
  if (opts.emissiveIntensity !== undefined) params.emissiveIntensity = opts.emissiveIntensity;
  if (opts.transparent !== undefined) params.transparent = opts.transparent;
  if (opts.opacity !== undefined) params.opacity = opts.opacity;
  return new THREE.MeshStandardMaterial(params);
}

function createTubeSegment(
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  track: <T extends { dispose: () => void }>(o: T) => T,
  radialSegments = 7
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.01, dir.length());
  const mesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(radius, radius, len, radialSegments)),
    mat
  );
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/**
 * Процедурный дорожный велосипед («Урал»/«Десна») в совместимом с CarRig формате,
 * чтобы рендер локального игрока и удалённых велосипедистов в сети работал без дублирования.
 */
export function buildBicycleRig(
  owned: VehicleOwnedState,
  tier: MaterialTier,
  tex: ProceduralTextureSet,
  castShadows: boolean
): CarRig {
  const spec = VEHICLE_SPECS.bicycle;
  const root = new THREE.Group();
  root.name = 'bicycle_root';
  const bodyGroup = new THREE.Group();
  bodyGroup.name = 'bicycle_body';
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const frameMat = track(makeBikeMat(tier, { color: owned.color, roughness: 0.42, metalness: 0.32 }));
  const chromeMat = track(makeBikeMat(tier, { color: 0xcbd5e1, roughness: 0.24, metalness: 0.88 }));
  const rubberMat = track(makeBikeMat(tier, { color: 0x1b1e23, roughness: 0.9, metalness: 0.04 }));
  const leatherMat = track(makeBikeMat(tier, { color: 0x3b2a1e, roughness: 0.72, metalness: 0.05 }));
  const rackMat = track(makeBikeMat(tier, { color: 0x262d36, roughness: 0.62, metalness: 0.48 }));
  const headlightMat = track(
    makeBikeMat(tier, {
      color: 0xfff6d2,
      emissive: 0xffe8a3,
      emissiveIntensity: 0.1,
      roughness: 0.2,
    })
  );
  const brakeLightMat = track(
    makeBikeMat(tier, {
      color: 0xb91c1c,
      emissive: 0xef4444,
      emissiveIntensity: 0.15,
      roughness: 0.35,
    })
  );
  const dummyMat = track(new THREE.MeshBasicMaterial({ color: 0x000000 }));

  const halfWB = spec.wheelBase * 0.5; // 0.54
  const wr = spec.wheelRadius; // 0.34

  // Ключевые узлы классической ромбовидной рамы (+Z — вперёд)
  const bb = new THREE.Vector3(0, 0.29, -0.06); // каретка
  const seatTop = new THREE.Vector3(0, 0.76, -0.22); // верх подседельной трубы
  const headTop = new THREE.Vector3(0, 0.8, 0.38); // верх рулевого стакана
  const headBot = new THREE.Vector3(0, 0.62, 0.42); // низ рулевого стакана
  const rearAxle = new THREE.Vector3(0, wr, -halfWB);
  const frontAxle = new THREE.Vector3(0, wr, halfWB);

  const addTube = (a: THREE.Vector3, b: THREE.Vector3, r: number, mat: THREE.Material) => {
    const t = createTubeSegment(a, b, r, mat, track);
    t.castShadow = castShadows;
    bodyGroup.add(t);
    return t;
  };

  // Основной треугольник рамы
  addTube(bb, seatTop, 0.017, frameMat);
  addTube(bb, headBot, 0.019, frameMat);
  addTube(seatTop, headTop, 0.016, frameMat);
  addTube(headBot, headTop, 0.022, frameMat);

  // Задние перья
  for (const sx of [-0.048, 0.048]) {
    addTube(
      new THREE.Vector3(sx * 0.65, bb.y, bb.z),
      new THREE.Vector3(sx, rearAxle.y, rearAxle.z),
      0.01,
      frameMat
    );
    addTube(
      new THREE.Vector3(sx * 0.5, seatTop.y - 0.04, seatTop.z),
      new THREE.Vector3(sx, rearAxle.y, rearAxle.z),
      0.009,
      frameMat
    );
  }

  // Подседельный штырь и седло
  const saddleBase = new THREE.Vector3(0, 0.86, -0.25);
  addTube(seatTop, saddleBase, 0.013, chromeMat);
  const saddle = new THREE.Mesh(track(new THREE.BoxGeometry(0.16, 0.055, 0.25)), leatherMat);
  saddle.position.set(0, saddleBase.y + 0.02, saddleBase.z + 0.01);
  saddle.castShadow = castShadows;
  bodyGroup.add(saddle);

  // Задний стальной багажник для посылок (совпадает с зоной 'roof' для bicycle)
  const rackY = 0.72;
  const rackCenterZ = -0.54;
  const cargoRackGroup = new THREE.Group();
  bodyGroup.add(cargoRackGroup);

  const rackDeck = new THREE.Mesh(track(new THREE.BoxGeometry(0.22, 0.022, 0.42)), rackMat);
  rackDeck.position.set(0, rackY, rackCenterZ);
  rackDeck.castShadow = castShadows;
  bodyGroup.add(rackDeck);
  for (const sx of [-0.095, 0.095]) {
    addTube(
      new THREE.Vector3(sx, rackY, rackCenterZ + 0.16),
      new THREE.Vector3(sx * 0.5, seatTop.y - 0.05, seatTop.z),
      0.008,
      rackMat
    );
    addTube(
      new THREE.Vector3(sx, rackY, rackCenterZ - 0.14),
      new THREE.Vector3(sx * 0.55, rearAxle.y, rearAxle.z),
      0.008,
      rackMat
    );
  }

  // Красный задний катафот / фонарь
  const tailLight = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.04, 0.025)), brakeLightMat);
  tailLight.position.set(0, rackY, rackCenterZ - 0.22);
  bodyGroup.add(tailLight);

  // Сборка колеса с шиной, ободом, втулкой и спицами
  const buildWheel = (): THREE.Group => {
    const spin = new THREE.Group();
    const tireGeo = track(new THREE.TorusGeometry(wr - 0.022, 0.024, 8, 22));
    tireGeo.rotateY(Math.PI / 2);
    const tire = new THREE.Mesh(tireGeo, rubberMat);
    tire.castShadow = castShadows;
    spin.add(tire);

    const rimGeo = track(new THREE.TorusGeometry(wr - 0.042, 0.01, 6, 20));
    rimGeo.rotateY(Math.PI / 2);
    spin.add(new THREE.Mesh(rimGeo, chromeMat));

    const hub = new THREE.Mesh(track(new THREE.CylinderGeometry(0.026, 0.026, 0.09, 10)), chromeMat);
    hub.rotation.z = Math.PI / 2;
    spin.add(hub);

    // 4 пары перекрещённых спиц — вращение колеса хорошо считывается в движении
    const spokeGeo = track(new THREE.CylinderGeometry(0.004, 0.004, (wr - 0.045) * 2, 5));
    for (let s = 0; s < 4; s++) {
      const spoke = new THREE.Mesh(spokeGeo, chromeMat);
      spoke.rotation.x = (s / 4) * Math.PI;
      spin.add(spoke);
    }
    return spin;
  };

  // Рулевая колонка, вилка, руль, фара и переднее колесо
  const steeringWheel = new THREE.Group();
  steeringWheel.position.set(0, headTop.y, headTop.z);
  bodyGroup.add(steeringWheel);

  // Вилка и вынос внутри steeringWheel, чтобы поворачивались вместе с рулём
  const forkTop = new THREE.Vector3(0, headBot.y - headTop.y, headBot.z - headTop.z);
  const forkEndL = new THREE.Vector3(0.05, wr - headTop.y, frontAxle.z - headTop.z);
  const forkEndR = new THREE.Vector3(-0.05, wr - headTop.y, frontAxle.z - headTop.z);
  steeringWheel.add(createTubeSegment(forkTop, forkEndL, 0.012, frameMat, track));
  steeringWheel.add(createTubeSegment(forkTop, forkEndR, 0.012, frameMat, track));

  const stemTop = new THREE.Vector3(0, 0.14, -0.02);
  steeringWheel.add(createTubeSegment(new THREE.Vector3(0, 0, 0), stemTop, 0.014, chromeMat, track));
  const barBar = createTubeSegment(
    new THREE.Vector3(-0.26, 0.15, -0.08),
    new THREE.Vector3(0.26, 0.15, -0.08),
    0.013,
    chromeMat,
    track
  );
  steeringWheel.add(barBar);

  for (const sx of [-1, 1]) {
    const grip = new THREE.Mesh(track(new THREE.CylinderGeometry(0.017, 0.017, 0.11, 8)), rubberMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(sx * 0.24, 0.15, -0.08);
    steeringWheel.add(grip);
  }

  // Классическая динамо-фара на рулевой колонке
  const lampHousing = new THREE.Mesh(track(new THREE.CylinderGeometry(0.036, 0.044, 0.085, 10)), chromeMat);
  lampHousing.rotation.x = Math.PI / 2;
  lampHousing.position.set(0, 0.06, 0.08);
  steeringWheel.add(lampHousing);

  const lampLens = new THREE.Mesh(track(new THREE.CircleGeometry(0.038, 12)), headlightMat);
  lampLens.position.set(0, 0.06, 0.124);
  steeringWheel.add(lampLens);

  const beamConeMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xffeeb5,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
    })
  );
  const beamCone = new THREE.Mesh(track(new THREE.ConeGeometry(0.85, 6.2, 12, 1, true)), beamConeMat);
  beamCone.rotation.x = -Math.PI / 2;
  beamCone.position.set(0, -0.22, 3.25);
  steeringWheel.add(beamCone);

  const frontWheelPivot = new THREE.Group();
  frontWheelPivot.position.set(0, wr, halfWB);
  bodyGroup.add(frontWheelPivot);
  const frontWheelSpin = buildWheel();
  frontWheelPivot.add(frontWheelSpin);

  const rearWheelPivot = new THREE.Group();
  rearWheelPivot.position.set(0, wr, -halfWB);
  bodyGroup.add(rearWheelPivot);
  const rearWheelSpin = buildWheel();
  rearWheelPivot.add(rearWheelSpin);

  // Каретка, звезда и вращающиеся шатуны с педалями
  const crankGroup = new THREE.Group();
  crankGroup.position.copy(bb);
  bodyGroup.add(crankGroup);

  const chainring = new THREE.Mesh(track(new THREE.CylinderGeometry(0.09, 0.09, 0.012, 16)), chromeMat);
  chainring.rotation.z = Math.PI / 2;
  chainring.position.x = -0.055;
  crankGroup.add(chainring);

  for (const side of [-1, 1]) {
    const arm = new THREE.Mesh(track(new THREE.BoxGeometry(0.016, 0.17, 0.022)), chromeMat);
    arm.position.set(side * 0.075, side * 0.075, 0);
    crankGroup.add(arm);

    const pedal = new THREE.Mesh(track(new THREE.BoxGeometry(0.085, 0.022, 0.07)), rubberMat);
    pedal.position.set(side * 0.115, side * 0.155, 0);
    crankGroup.add(pedal);
  }

  // Пустые заглушки для совместимости с интерфейсом 4-колёсной машины
  const dummyPivot2 = new THREE.Group();
  const dummyPivot3 = new THREE.Group();
  const dummySpin2 = new THREE.Group();
  const dummySpin3 = new THREE.Group();

  const mirrorMat = track(new THREE.MeshBasicMaterial({ color: 0x000000 }));
  const rearviewMirrorMesh = new THREE.Mesh(track(new THREE.PlaneGeometry(0.01, 0.01)), mirrorMat);
  rearviewMirrorMesh.visible = false;

  const contactShadow = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.75, 2.05)),
    track(
      new THREE.MeshBasicMaterial({
        map: tex.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.45,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    )
  );
  contactShadow.rotation.x = -Math.PI / 2;
  root.add(contactShadow);

  return {
    root,
    bodyGroup,
    wheelPivots: [frontWheelPivot, rearWheelPivot, dummyPivot2, dummyPivot3],
    wheelMeshes: [frontWheelSpin, rearWheelSpin, dummySpin2, dummySpin3],
    strutMeshes: [],
    chainMeshes: [],
    steeringWheel,
    speedNeedle: new THREE.Group(),
    rpmNeedle: new THREE.Group(),
    fuelNeedle: new THREE.Group(),
    tempNeedle: new THREE.Group(),
    gearLever: new THREE.Group(),
    wipers: [],
    lampLow: dummyMat,
    lampLock: dummyMat,
    lampBrake: dummyMat,
    lampFuel: dummyMat,
    lampBeam: dummyMat,
    headlightMat: headlightMat as THREE.MeshStandardMaterial,
    lightbarGroup: new THREE.Group(),
    lightbarMat: dummyMat,
    brakeLightMat: brakeLightMat as THREE.MeshStandardMaterial,
    reverseLightMat: dummyMat,
    bumperStock: new THREE.Group(),
    bumperHeavy: new THREE.Group(),
    spareCanMesh: new THREE.Group(),
    beamCones: [beamCone],
    cargoRackGroup,
    contactShadow,
    exhaustLocal: new THREE.Vector3(0, 0.3, -0.5),
    // Камера от первого лица на уровне глаз велосипедиста над рулём
    cockpitCamLocal: new THREE.Vector3(0, 1.56, -0.14),
    hoodCamLocal: new THREE.Vector3(0, 1.05, 0.36),
    rearviewMirrorMesh,
    mirrorMat,
    rackTopY: rackY + 0.015,
    rackCenterZ,
    isBicycle: true,
    setBikeVisuals: (crankRad: number) => {
      crankGroup.rotation.x = crankRad;
    },
    updateVisuals: (p) => {
      steeringWheel.rotation.y = p.steerAngle;
      frontWheelPivot.rotation.y = p.steerAngle;

      const beamOn = p.lightMode > 0;
      const highBeam = p.lightMode === 2;
      if ('emissiveIntensity' in headlightMat) {
        headlightMat.emissiveIntensity = beamOn ? (highBeam ? 2.2 : 1.25) : 0.08;
      }
      if ('emissiveIntensity' in brakeLightMat) {
        brakeLightMat.emissiveIntensity = p.braking ? 2.0 : beamOn ? 0.55 : 0.12;
      }
      beamConeMat.opacity = beamOn ? (0.06 + p.weatherFogFactor * 0.08) * (highBeam ? 1.45 : 0.9) : 0;
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
