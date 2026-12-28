import * as THREE from 'three';
import type { CharacterAppearance, CharacterHatKind, MaterialTier, VehicleId, VehicleSpec } from './types';

export type CharacterPose = 'seated' | 'standing';

export type CharacterVisualAppearance = Pick<
  CharacterAppearance,
  'jacketColor' | 'pantsColor' | 'bootsColor' | 'hatKind' | 'accessoryKind'
>;

export interface DriverSeatTransform {
  x: number;
  y: number;
  z: number;
  armReachZ: number;
  armSpreadX: number;
}

export interface CharacterColorPreset {
  hex: string;
  label: string;
}

export const CHARACTER_JACKET_COLORS: readonly CharacterColorPreset[] = [
  { hex: '#2f5d8a', label: 'Синяя' },
  { hex: '#7f2a2a', label: 'Бордовая' },
  { hex: '#2c4a3e', label: 'Хвойная' },
  { hex: '#6b4f35', label: 'Охра' },
  { hex: '#3b3f46', label: 'Графит' },
  { hex: '#9c6626', label: 'Горчичная' },
  { hex: '#4b3a5e', label: 'Слива' },
  { hex: '#6d7580', label: 'Серая' },
];

export const CHARACTER_PANTS_COLORS: readonly CharacterColorPreset[] = [
  { hex: '#242c38', label: 'Тёмно-синие' },
  { hex: '#1e2228', label: 'Чёрные' },
  { hex: '#3c3a32', label: 'Хаки' },
  { hex: '#4a3b2c', label: 'Коричневые' },
  { hex: '#394658', label: 'Джинса' },
  { hex: '#474b52', label: 'Серые' },
];

export const CHARACTER_HAT_OPTIONS: ReadonlyArray<{ id: CharacterHatKind; label: string }> = [
  { id: 'none', label: 'Нет' },
  { id: 'cap', label: 'Кепка' },
  { id: 'beanie', label: 'Шапка' },
  { id: 'ushanka', label: 'Ушанка' },
];

export interface CharacterRig {
  root: THREE.Group;
  headGroup: THREE.Group;
  setAppearance: (appearance: CharacterVisualAppearance) => void;
  setHeadVisible: (visible: boolean) => void;
  setSteerAngle: (steerRad: number) => void;
  dispose: () => void;
}

/**
 * Координаты посадки водителя, синхронизированные с геометрией сидений и руля в carBuilder.ts.
 * В системе машины +Z направлен вперёд, левый руль расположен при +driverX.
 */
export function getDriverSeatLocalPos(
  vehicleId: VehicleId,
  spec: VehicleSpec
): DriverSeatTransform {
  if (vehicleId === 'bicycle') {
    return {
      x: 0,
      y: 0.85,
      z: -0.22,
      armReachZ: 0.56,
      armSpreadX: 0.24,
    };
  }
  const customSeats: Partial<Record<VehicleId, DriverSeatTransform>> = {
    sobol4x4: { x: 0.44, y: 0.68, z: 0.92, armReachZ: 0.36, armSpreadX: 0.16 },
    gazelle_next: { x: 0.46, y: 0.72, z: 1.24, armReachZ: 0.36, armSpreadX: 0.16 },
    transit: { x: 0.46, y: 0.7, z: 1.22, armReachZ: 0.36, armSpreadX: 0.16 },
    sprinter: { x: 0.46, y: 0.76, z: 1.38, armReachZ: 0.36, armSpreadX: 0.16 },
    gaz66: { x: 0.6, y: 0.96, z: 1.78, armReachZ: 0.38, armSpreadX: 0.18 },
    zil130: { x: 0.58, y: 0.88, z: 0.88, armReachZ: 0.38, armSpreadX: 0.18 },
    gazon_next: { x: 0.56, y: 0.9, z: 1.12, armReachZ: 0.38, armSpreadX: 0.18 },
    maz5440: { x: 0.64, y: 1.36, z: 1.88, armReachZ: 0.38, armSpreadX: 0.19 },
    kamaz5490: { x: 0.64, y: 1.42, z: 1.9, armReachZ: 0.38, armSpreadX: 0.19 },
    volvo_fh: { x: 0.65, y: 1.46, z: 1.92, armReachZ: 0.38, armSpreadX: 0.19 },
    scania_r: { x: 0.65, y: 1.44, z: 1.9, armReachZ: 0.38, armSpreadX: 0.19 },
    kraz255b: { x: 0.66, y: 1.04, z: 0.98, armReachZ: 0.38, armSpreadX: 0.19 },
    maz537: { x: 0.82, y: 1.12, z: 2.86, armReachZ: 0.38, armSpreadX: 0.19 },
  };
  const custom = customSeats[vehicleId];
  if (custom) return custom;
  const isKamaz = vehicleId === 'kamaz4310';
  const isUral = vehicleId === 'ural4320';
  const isBuhanka = vehicleId === 'buhanka';
  const isOka = vehicleId === 'oka';
  const isTruck = isUral || isKamaz;

  const halfW = spec.bodyWidth * 0.5;
  const floorY = isKamaz ? 0.14 : isUral ? 0.12 : 0.04;
  const driverX = isTruck ? halfW * 0.52 : isOka ? 0.29 : 0.33;
  const seatBaseZ = isKamaz ? 1.98 : isUral ? 0.56 : isBuhanka ? 1.18 : isOka ? -0.14 : -0.08;
  const dashZ = isKamaz ? 2.74 : isUral ? 1.42 : isBuhanka ? 1.68 : isOka ? 0.5 : 0.62;

  // Верх подушки сиденья: центр (floorY + 0.36/0.2) + половина толщины (0.06)
  const cushionTopY = floorY + (isTruck ? 0.42 : 0.26);
  const hipZ = seatBaseZ + 0.14;
  const wheelZ = dashZ - 0.34;
  const armReachZ = Math.max(0.24, Math.min(0.42, wheelZ - hipZ + 0.08));

  return {
    x: driverX,
    y: cushionTopY,
    z: hipZ,
    armReachZ,
    armSpreadX: isTruck ? 0.18 : 0.145,
  };
}

function makeCharMat(
  tier: MaterialTier,
  color: string | number,
  roughness: number,
  metalness = 0.02
): THREE.MeshStandardMaterial | THREE.MeshLambertMaterial {
  if (tier === 'lambert') {
    return new THREE.MeshLambertMaterial({ color });
  }
  return new THREE.MeshStandardMaterial({
    color,
    roughness,
    metalness,
    envMapIntensity: 0.18,
  });
}

/**
 * Процедурный лоу-поли персонаж с поддержкой сидячей позы (салон/велосипед) и стойки.
 * Все геометрии и материалы отслеживаются для безопасного dispose().
 */
export function buildCharacterRig(
  appearance: CharacterVisualAppearance,
  tier: MaterialTier,
  pose: CharacterPose = 'seated',
  castShadows = false,
  seatDims?: Pick<DriverSeatTransform, 'armReachZ' | 'armSpreadX'>
): CharacterRig {
  const root = new THREE.Group();
  root.name = 'character_rig';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  const jacketMat = track(makeCharMat(tier, appearance.jacketColor, 0.88, 0.02));
  const jacketTrimMat = track(makeCharMat(tier, 0x1e2530, 0.56, 0.16));
  const pantsMat = track(makeCharMat(tier, appearance.pantsColor, 0.92, 0.0));
  const bootsMat = track(makeCharMat(tier, 0x181b20, 0.68, 0.08));
  const skinMat = track(makeCharMat(tier, 0xd8ad8d, 0.78, 0.0));
  const hairMat = track(makeCharMat(tier, 0x2f241c, 0.9, 0.0));
  const eyeMat = track(makeCharMat(tier, 0x17191d, 0.4, 0.05));
  const gloveMat = track(makeCharMat(tier, 0x22201f, 0.62, 0.08));
  const hatMainMat = track(makeCharMat(tier, appearance.jacketColor, 0.9, 0.0));
  const hatDarkMat = track(makeCharMat(tier, 0x242830, 0.88, 0.02));
  const furMat = track(makeCharMat(tier, 0x8e867c, 0.96, 0.0));
  const scarfMat = track(makeCharMat(tier, 0x991b1b, 0.94, 0.0));
  const glassesFrameMat = track(makeCharMat(tier, 0x111827, 0.35, 0.55));
  const glassesLensMat = track(makeCharMat(tier, 0x0b0f17, 0.14, 0.35));
  const backpackMat = track(makeCharMat(tier, 0xb45309, 0.85, 0.05));
  const backpackStrapMat = track(makeCharMat(tier, 0x26292f, 0.78, 0.1));

  const addMesh = (
    parent: THREE.Object3D,
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    x: number,
    y: number,
    z: number,
    rx = 0,
    ry = 0,
    rz = 0
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(track(geo), mat);
    mesh.position.set(x, y, z);
    mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = castShadows;
    mesh.receiveShadow = false;
    parent.add(mesh);
    return mesh;
  };

  const isSeated = pose === 'seated';
  const hipOffsetY = isSeated ? 0.035 : 0.78;

  // Таз и ноги (в сидячей позе бёдра направлены вперёд по +Z, голени опущены к полу)
  const hipsGroup = new THREE.Group();
  hipsGroup.position.set(0, hipOffsetY, 0);
  root.add(hipsGroup);

  addMesh(hipsGroup, new THREE.BoxGeometry(0.32, isSeated ? 0.09 : 0.12, 0.22), pantsMat, 0, 0.01, 0);

  if (isSeated) {
    for (const sx of [-0.095, 0.095]) {
      // Бедро
      addMesh(hipsGroup, new THREE.BoxGeometry(0.115, 0.105, 0.32), pantsMat, sx, 0.0, 0.15, 0.06, 0, 0);
      // Голень к педальному узлу
      addMesh(hipsGroup, new THREE.BoxGeometry(0.095, 0.28, 0.1), pantsMat, sx, -0.14, 0.31, -0.34, 0, 0);
      // Ботинок
      addMesh(hipsGroup, new THREE.BoxGeometry(0.1, 0.07, 0.16), bootsMat, sx, -0.26, 0.4);
    }
  } else {
    for (const sx of [-0.095, 0.095]) {
      addMesh(hipsGroup, new THREE.BoxGeometry(0.12, 0.38, 0.12), pantsMat, sx, -0.22, 0);
      addMesh(hipsGroup, new THREE.BoxGeometry(0.1, 0.34, 0.105), pantsMat, sx, -0.54, 0);
      addMesh(hipsGroup, new THREE.BoxGeometry(0.105, 0.085, 0.2), bootsMat, sx, -0.74, 0.04);
    }
  }

  // Корпус / куртка (в салоне слегка отклонён назад по спинке сиденья)
  const torsoGroup = new THREE.Group();
  torsoGroup.position.set(0, hipOffsetY + (isSeated ? 0.04 : 0.06), isSeated ? -0.04 : 0);
  torsoGroup.rotation.x = isSeated ? -0.14 : 0;
  root.add(torsoGroup);

  // Нижняя пола куртки и основной торс
  addMesh(torsoGroup, new THREE.BoxGeometry(0.35, 0.34, 0.22), jacketMat, 0, 0.19, 0);
  // Плечевой пояс / кокетка
  addMesh(torsoGroup, new THREE.BoxGeometry(0.41, 0.12, 0.21), jacketMat, 0, 0.33, -0.005);
  // Планка молнии и воротник
  addMesh(torsoGroup, new THREE.BoxGeometry(0.032, 0.34, 0.015), jacketTrimMat, 0, 0.19, 0.112);
  addMesh(torsoGroup, new THREE.BoxGeometry(0.2, 0.06, 0.18), jacketTrimMat, 0, 0.405, -0.005);

  // Плечевые шарниры и руки
  const armReachZ = seatDims?.armReachZ ?? 0.3;
  const armSpreadX = seatDims?.armSpreadX ?? 0.145;
  const leftArmPivot = new THREE.Group();
  const rightArmPivot = new THREE.Group();
  leftArmPivot.position.set(0.215, 0.33, 0.01);
  rightArmPivot.position.set(-0.215, 0.33, 0.01);
  torsoGroup.add(leftArmPivot, rightArmPivot);

  const buildArm = (pivot: THREE.Group, sideSign: 1 | -1) => {
    if (isSeated) {
      // Рука вытянута от плеча к ободу руля
      const targetLocalX = sideSign * armSpreadX - sideSign * 0.215;
      const targetLocalY = -0.11;
      const targetLocalZ = armReachZ;
      const len = Math.hypot(targetLocalX, targetLocalY, targetLocalZ);

      const upper = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.085, 0.085, len)),
        jacketMat
      );
      upper.position.set(targetLocalX * 0.5, targetLocalY * 0.5, targetLocalZ * 0.5);
      upper.castShadow = castShadows;
      // Поворачиваем локальный меш строго по вектору плечо->ладонь без world-matrix зависимостей
      const dir = new THREE.Vector3(targetLocalX, targetLocalY, targetLocalZ).normalize();
      upper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir);
      pivot.add(upper);

      const cuff = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.088, 0.088, 0.04)),
        jacketTrimMat
      );
      cuff.position.set(targetLocalX * 0.88, targetLocalY * 0.88, targetLocalZ * 0.88);
      cuff.quaternion.copy(upper.quaternion);
      pivot.add(cuff);

      addMesh(pivot, new THREE.BoxGeometry(0.068, 0.062, 0.072), gloveMat, targetLocalX, targetLocalY, targetLocalZ);
    } else {
      addMesh(pivot, new THREE.BoxGeometry(0.095, 0.3, 0.095), jacketMat, 0, -0.13, 0);
      addMesh(pivot, new THREE.BoxGeometry(0.096, 0.045, 0.096), jacketTrimMat, 0, -0.29, 0);
      addMesh(pivot, new THREE.BoxGeometry(0.075, 0.08, 0.075), skinMat, 0, -0.34, 0.01);
    }
  };

  buildArm(leftArmPivot, 1);
  buildArm(rightArmPivot, -1);

  // Голова и шея (высота выбрана с запасом под крышей Жигулей: верх бини и ушанки ниже roofInner)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.425, 0.01);
  // Компенсируем наклон спинки, чтобы голова смотрела прямо на дорогу
  headGroup.rotation.x = isSeated ? 0.14 : 0;
  torsoGroup.add(headGroup);

  addMesh(headGroup, new THREE.CylinderGeometry(0.052, 0.06, 0.065, 8), skinMat, 0, 0.02, 0);
  addMesh(headGroup, new THREE.BoxGeometry(0.175, 0.19, 0.185), skinMat, 0, 0.135, 0.01);

  // Условные черты лица — считывается направление взгляда через лобовое стекло
  addMesh(headGroup, new THREE.BoxGeometry(0.026, 0.02, 0.014), eyeMat, 0.042, 0.148, 0.104);
  addMesh(headGroup, new THREE.BoxGeometry(0.026, 0.02, 0.014), eyeMat, -0.042, 0.148, 0.104);
  addMesh(headGroup, new THREE.BoxGeometry(0.026, 0.045, 0.028), skinMat, 0, 0.125, 0.108);

  // Базовая стрижка (видна при hatKind === 'none', скрыта или выступает по краю под шапкой)
  const hairGroup = new THREE.Group();
  headGroup.add(hairGroup);
  addMesh(hairGroup, new THREE.BoxGeometry(0.186, 0.06, 0.196), hairMat, 0, 0.21, 0.004);
  addMesh(hairGroup, new THREE.BoxGeometry(0.184, 0.1, 0.05), hairMat, 0, 0.16, -0.068);

  // Вариант 1: Кепка с козырьком
  const capGroup = new THREE.Group();
  headGroup.add(capGroup);
  addMesh(capGroup, new THREE.BoxGeometry(0.19, 0.08, 0.198), hatDarkMat, 0, 0.212, 0.006);
  addMesh(capGroup, new THREE.BoxGeometry(0.175, 0.018, 0.11), hatDarkMat, 0, 0.18, 0.125, 0.12, 0, 0);

  // Вариант 2: Зимняя вязаная шапка (бини) с отворотом
  const beanieGroup = new THREE.Group();
  headGroup.add(beanieGroup);
  addMesh(beanieGroup, new THREE.BoxGeometry(0.198, 0.058, 0.208), hatMainMat, 0, 0.205, 0.006);
  addMesh(beanieGroup, new THREE.BoxGeometry(0.184, 0.075, 0.192), hatMainMat, 0, 0.256, 0.002);

  // Вариант 3: Шапка-ушанка с меховым отворотом и ушами
  const ushankaGroup = new THREE.Group();
  headGroup.add(ushankaGroup);
  addMesh(ushankaGroup, new THREE.BoxGeometry(0.202, 0.09, 0.206), hatDarkMat, 0, 0.228, 0.004);
  addMesh(ushankaGroup, new THREE.BoxGeometry(0.208, 0.068, 0.044), furMat, 0, 0.212, 0.105);
  addMesh(ushankaGroup, new THREE.BoxGeometry(0.044, 0.165, 0.135), furMat, 0.106, 0.168, 0.0);
  addMesh(ushankaGroup, new THREE.BoxGeometry(0.044, 0.165, 0.135), furMat, -0.106, 0.168, 0.0);
  addMesh(ushankaGroup, new THREE.BoxGeometry(0.198, 0.11, 0.046), furMat, 0, 0.185, -0.092);

  // Аксессуар 1: тёплый шарф вокруг шеи со свободным концом на груди
  const scarfGroup = new THREE.Group();
  torsoGroup.add(scarfGroup);
  addMesh(scarfGroup, new THREE.BoxGeometry(0.23, 0.072, 0.215), scarfMat, 0, 0.41, 0.005);
  addMesh(scarfGroup, new THREE.BoxGeometry(0.072, 0.175, 0.022), scarfMat, 0.045, 0.305, 0.118);

  // Аксессуар 2: водительские очки-авиаторы (вынесены на +0.012 м перед глазами, без Z-fighting)
  const sunglassesGroup = new THREE.Group();
  headGroup.add(sunglassesGroup);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.056, 0.036, 0.014), glassesLensMat, 0.042, 0.148, 0.116);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.056, 0.036, 0.014), glassesLensMat, -0.042, 0.148, 0.116);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.176, 0.01, 0.016), glassesFrameMat, 0, 0.162, 0.116);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.036, 0.01, 0.014), glassesFrameMat, 0, 0.15, 0.116);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.01, 0.01, 0.115), glassesFrameMat, 0.09, 0.16, 0.06);
  addMesh(sunglassesGroup, new THREE.BoxGeometry(0.01, 0.01, 0.115), glassesFrameMat, -0.09, 0.16, 0.06);

  // Аксессуар 3: компактный терморюкзак курьера (в сидячей позе чуть тоньше под спинку сиденья)
  const backpackGroup = new THREE.Group();
  torsoGroup.add(backpackGroup);
  const packD = isSeated ? 0.09 : 0.15;
  const packZ = isSeated ? -0.155 : -0.185;
  addMesh(backpackGroup, new THREE.BoxGeometry(0.28, 0.34, packD), backpackMat, 0, 0.23, packZ);
  addMesh(backpackGroup, new THREE.BoxGeometry(0.285, 0.05, packD + 0.006), backpackStrapMat, 0, 0.37, packZ);
  // Лямки на плечах
  for (const sx of [-0.115, 0.115]) {
    addMesh(backpackGroup, new THREE.BoxGeometry(0.038, 0.28, 0.018), backpackStrapMat, sx, 0.26, 0.118);
    addMesh(backpackGroup, new THREE.BoxGeometry(0.038, 0.02, 0.24), backpackStrapMat, sx, 0.398, 0);
  }

  const applyAppearance = (next: CharacterVisualAppearance): void => {
    jacketMat.color.set(next.jacketColor);
    pantsMat.color.set(next.pantsColor);
    bootsMat.color.set(next.bootsColor ?? '#181b20');
    // Бини тонируется чуть темнее куртки для цельного силуэта
    hatMainMat.color.set(next.jacketColor).multiplyScalar(0.82);

    const hat = next.hatKind;
    hairGroup.visible = hat === 'none' || hat === 'cap';
    capGroup.visible = hat === 'cap';
    beanieGroup.visible = hat === 'beanie';
    ushankaGroup.visible = hat === 'ushanka';

    const acc = next.accessoryKind ?? 'none';
    scarfGroup.visible = acc === 'scarf';
    sunglassesGroup.visible = acc === 'sunglasses';
    backpackGroup.visible = acc === 'backpack';
  };

  applyAppearance(appearance);

  const baseHeadRotX = isSeated ? 0.14 : 0;

  return {
    root,
    headGroup,
    setAppearance: applyAppearance,
    setHeadVisible: (visible: boolean) => {
      headGroup.visible = visible;
    },
    setSteerAngle: (steerRad: number) => {
      const clamped = Math.max(-0.7, Math.min(0.7, steerRad));
      // Поворот головы в сторону поворота и лёгкое смещение плеч/рук
      headGroup.rotation.set(baseHeadRotX, clamped * 0.28, 0);
      if (isSeated) {
        leftArmPivot.position.y = 0.33 + clamped * 0.04;
        rightArmPivot.position.y = 0.33 - clamped * 0.04;
        leftArmPivot.rotation.y = clamped * 0.14;
        rightArmPivot.rotation.y = clamped * 0.14;
      }
    },
    dispose: () => {
      for (const item of disposables) {
        item.dispose();
      }
    },
  };
}
