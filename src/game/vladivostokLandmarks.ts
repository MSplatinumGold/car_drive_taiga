import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import type { CitySpec } from './worldSchema';

interface BuildVladivostokLandmarksArgs {
  city: CitySpec;
  grp: THREE.Group;
  world: CorridorWorld;
  ownedGeos: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
  beaconMat: THREE.Material;
  monumentMat: THREE.Material;
}

/**
 * Узнаваемые доминанты Владивостока:
 * - Телевышка на сопке «Орлиное Гнездо» и видовая площадка на вантовый мост;
 * - 3 портальных контейнерных крана в торговом порту и 2 сухогруза в бухте Золотой Рог;
 * - Бетонная набережная с заглублённой подпорной стеной;
 * - Мемориальная стела / ростральная колонна над бухтой;
 * - Портовый маяк на южной оконечности берега.
 */
export function buildVladivostokLandmarks(args: BuildVladivostokLandmarksArgs): THREE.Mesh | null {
  const { city, grp, world, ownedGeos, ownedMaterials, beaconMat, monumentMat } = args;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeos.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  const addBox = (
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    rotY = 0
  ): THREE.Mesh => {
    const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(w, h, d)), mat);
    m.position.set(x, y, z);
    if (rotY !== 0) m.rotation.y = rotY;
    grp.add(m);
    return m;
  };

  const groundAt = (lx: number, lz: number): number =>
    world.sampleWorldHeight(city.centerX + lx, city.centerZ + lz);

  const concreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.84, metalness: 0.08 }));
  const darkConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88, metalness: 0.08 }));
  const craneBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.48, metalness: 0.42 }));
  const craneOrangeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.48, metalness: 0.35 }));
  const redStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc83e2b, roughness: 0.62, metalness: 0.12 }));
  const whiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72, metalness: 0.08 }));
  const hullDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.32 }));
  const containerRedMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.68, metalness: 0.18 }));
  const containerTealMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.68, metalness: 0.18 }));
  const containerGoldMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.68, metalness: 0.18 }));
  const warmLightMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

  // =========================================================================
  // 1. ТЕЛЕВЫШКА НА СОПКЕ «ОРЛИНОЕ ГНЕЗДО» (-135, -210) + ВИДОВАЯ ПЛОЩАДКА
  // =========================================================================
  let mainBeacon: THREE.Mesh | null = null;
  {
    const tx = -135;
    const tz = -210;
    const by = groundAt(tx, tz);

    // Заглублённый цоколь на склоне сопки
    addBox(30, 8, 30, tx, by - 1.5, tz, darkConcreteMat);

    // Красно-белая сужающаяся телевышка (128 м)
    const lower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 5.2, 54, 8)), whiteMat);
    lower.position.set(tx, by + 29, tz);
    grp.add(lower);
    const mid = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.7, 2.6, 38, 8)), redStripeMat);
    mid.position.set(tx, by + 75, tz);
    grp.add(mid);
    const deck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(7.0, 5.6, 5.2, 12)), concreteMat);
    deck.position.set(tx, by + 62, tz);
    grp.add(deck);
    const top = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 1.5, 36, 6)), redStripeMat);
    top.position.set(tx, by + 112, tz);
    grp.add(top);

    const bcn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.3, 8, 8)), beaconMat);
    bcn.position.set(tx, by + 131, tz);
    grp.add(bcn);
    mainBeacon = bcn;
    world.addWorldCollider(city.centerX + tx, city.centerZ + tz, 6.2, 130, 'building', false);

    // Видовая площадка «Орлиное Гнездо» с ограждением и видом на вантовый мост
    const vx = -55;
    const vz = -245;
    const vy = groundAt(vx, vz);
    addBox(38, 8, 22, vx, vy - 2.6, vz, darkConcreteMat, -0.35);
    addBox(38, 0.7, 22, vx, vy + 1.6, vz, concreteMat, -0.35);
    // Парапет по восточной и южной кромке (к бухте Золотой Рог)
    addBox(38, 1.2, 0.9, vx + 3.6, vy + 2.4, vz + 9.8, whiteMat, -0.35);
    addBox(0.9, 1.2, 22, vx + 17.6, vy + 2.4, vz - 3.6, whiteMat, -0.35);
    // Арка-навес смотровой
    addBox(12, 0.7, 4.5, vx - 6, vy + 7.2, vz - 3, monumentMat, -0.35);
    for (const ox of [-5.2, 5.2]) {
      addBox(0.65, 5.4, 0.65, vx - 6 + ox * Math.cos(-0.35), vy + 4.4, vz - 3 - ox * Math.sin(-0.35), monumentMat);
    }
  }

  // =========================================================================
  // 2. ПОРТОВАЯ НАБЕРЕЖНАЯ И 3 КОНТЕЙНЕРНЫХ КРАНА ВДОЛЬ БУХТЫ ЗОЛОТОЙ РОГ
  // =========================================================================
  {
    const waterY = 0.0;
    const quayY = Math.max(waterY + 3.2, groundAt(125, -140) * 0.45 + 2.5);
    // Северный причальный фронт (на севере бухта смещается восточнее из-за rotY = -0.22)
    addBox(56, 12, 290, 148, quayY - 6.0, -195, darkConcreteMat);
    addBox(56, 0.8, 290, 148, quayY + 0.1, -195, concreteMat);

    // 3 высоких портальных крана (читаются с моста и сопки)
    const cranes: Array<[number, number, THREE.Material]> = [
      [158, -110, craneBlueMat],
      [164, -195, craneOrangeMat],
      [170, -280, craneBlueMat],
    ];
    for (const [cx, cz, cMat] of cranes) {
      // 4 ноги портала
      for (const [ox, oz] of [
        [-6, -6],
        [6, -6],
        [-6, 6],
        [6, 6],
      ] as const) {
        addBox(1.8, 32, 1.8, cx + ox, quayY + 16, cz + oz, cMat);
      }
      // Верхняя балка + кабина
      addBox(16, 2.4, 15, cx, quayY + 32.5, cz, cMat);
      addBox(5.2, 4.2, 6.2, cx + 6, quayY + 29, cz, whiteMat);
      // Длинная стрела над бухтой (восток)
      addBox(48, 2.6, 3.2, cx + 22, quayY + 34.5, cz, cMat);
      // Контрстрела и оттяжки
      addBox(18, 2.0, 2.6, cx - 14, quayY + 34.2, cz, cMat);
      addBox(1.4, 16, 1.4, cx - 2, quayY + 41, cz, cMat);
      const tipLight = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.95, 6, 6)), beaconMat);
      tipLight.position.set(cx + 45, quayY + 36.2, cz);
      grp.add(tipLight);
      world.addWorldCollider(city.centerX + cx, city.centerZ + cz, 8.5, 34, 'building', false);
    }

    // Два сухогруза на рейде в бухте Золотой Рог
    const ships: Array<[number, number, number, THREE.Material]> = [
      [272, -185, 0.16, containerRedMat],
      [252, 220, -0.22, containerTealMat],
    ];
    for (const [sx, sz, sRot, cargoMat] of ships) {
      addBox(18, 6.2, 86, sx, waterY + 2.5, sz, hullDarkMat, sRot);
      addBox(18.6, 1.0, 86.6, sx, waterY + 5.2, sz, redStripeMat, sRot);
      // Надстройка (мостик) в корме
      const bx = sx + Math.sin(sRot) * 28;
      const bz = sz + Math.cos(sRot) * 28;
      addBox(14, 11.5, 16, bx, waterY + 11.0, bz, whiteMat, sRot);
      addBox(15, 2.4, 6.5, bx, waterY + 18.0, bz, whiteMat, sRot);
      // Штабеля контейнеров на палубе
      for (const offset of [-26, -12, 2]) {
        const cx = sx + Math.sin(sRot) * offset;
        const cz = sz + Math.cos(sRot) * offset;
        addBox(13, 5.2, 11, cx, waterY + 8.1, cz, cargoMat, sRot);
        addBox(10.5, 4.0, 10.5, cx, waterY + 12.7, cz, containerGoldMat, sRot);
      }
    }
  }

  // =========================================================================
  // 3. МОЛОДЕЖНАЯ НАБЕРЕЖНАЯ / РОСТРАЛЬНАЯ КОЛОННА (+18, +165)
  // =========================================================================
  {
    const px = 18;
    const pz = 165;
    const by = groundAt(px, pz);
    addBox(34, 8, 28, px, by - 2.6, pz, darkConcreteMat);
    addBox(34, 0.7, 28, px, by + 1.5, pz, concreteMat);
    const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(1.4, 2.4, 26, 8)), whiteMat);
    col.position.set(px, by + 14.8, pz);
    grp.add(col);
    const bowl = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.2, 4.5, 8)), redStripeMat);
    bowl.rotation.x = Math.PI;
    bowl.position.set(px, by + 29.5, pz);
    grp.add(bowl);
    world.addWorldCollider(city.centerX + px, city.centerZ + pz, 3.2, 28, 'building', false);
  }

  // =========================================================================
  // 4. ПОРТОВЫЙ МАЯК НА ЮЖНОМ МЫСУ (+82, +325)
  // =========================================================================
  {
    const lx = 82;
    const lz = 325;
    const by = groundAt(lx, lz);
    addBox(16, 8, 16, lx, by - 2.5, lz, darkConcreteMat);
    const lower = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(3.2, 4.2, 16, 12)), whiteMat);
    lower.position.set(lx, by + 9.2, lz);
    grp.add(lower);
    const band = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.8, 3.2, 6, 12)), redStripeMat);
    band.position.set(lx, by + 20.2, lz);
    grp.add(band);
    const lantern = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.1, 2.1, 3.4, 10)), warmLightMat);
    lantern.position.set(lx, by + 24.8, lz);
    grp.add(lantern);
    const cap = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(2.8, 3.6, 10)), redStripeMat);
    cap.position.set(lx, by + 28.2, lz);
    grp.add(cap);
    world.addWorldCollider(city.centerX + lx, city.centerZ + lz, 4.5, 28, 'building', false);
  }

  return mainBeacon;
}
