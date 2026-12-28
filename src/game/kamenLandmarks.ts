import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import type { CitySpec } from './worldSchema';

interface BuildKamenLandmarksArgs {
  city: CitySpec;
  grp: THREE.Group;
  world: CorridorWorld;
  ownedGeos: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
  ownedTextures: THREE.Texture[];
  beaconMat: THREE.Material;
  monumentMat: THREE.Material;
}

function makePierSignTex(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#0f3d6e';
  ctx.fillRect(0, 0, 512, 128);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 112);
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 52px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 256, 66);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Узнаваемые доминанты Камня-на-Оби:
 * - Каменский зерновой элеватор (севернее центра у берега Оби — виден с трассы за километры);
 * - Железнодорожная ветка с насыпью, шпалами и рельсами (InstancedMesh), вокзал и кирпичная водонапорная башня;
 * - Бетонная набережная с парапетом, деревянная пристань/дебаркадер «ПРИСТАНЬ ОБЬ» и пришвартованная баржа;
 * - Центральная площадь с Домом Культуры и обелиском Славы;
 * - Покровский храм на южной набережной.
 */
export function buildKamenLandmarks(args: BuildKamenLandmarksArgs): THREE.Mesh | null {
  const { city, grp, world, ownedGeos, ownedMaterials, ownedTextures, beaconMat, monumentMat } = args;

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

  const siloConcreteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcbd1d8, roughness: 0.86, metalness: 0.06 }));
  const siloTopMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.72, metalness: 0.24 }));
  const redBrickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9b3e2f, roughness: 0.88, metalness: 0.04 }));
  const woodDarkMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c422e, roughness: 0.92, metalness: 0.02 }));
  const woodDeckMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8b6a4b, roughness: 0.9, metalness: 0.02 }));
  const gravelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6d7076, roughness: 0.96, metalness: 0.02 }));
  const steelMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.42, metalness: 0.78 }));
  const greenRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26593f, roughness: 0.65, metalness: 0.14 }));
  const creamWallMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeadfb8, roughness: 0.8, metalness: 0.04 }));
  const whiteChurchMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.78, metalness: 0.04 }));
  const goldDomeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.28, metalness: 0.82 }));
  const hullMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x273549, roughness: 0.62, metalness: 0.35 }));
  const hullStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.68, metalness: 0.18 }));
  const cabinWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.56, metalness: 0.1 }));

  const dummy = new THREE.Object3D();

  // =========================================================================
  // 1. КАМЕНСКИЙ ЗЕРНОВОЙ ЭЛЕВАТОР (севернее центра у берега Оби, (100, -340))
  // =========================================================================
  let mainBeacon: THREE.Mesh | null = null;
  {
    const ex = 100;
    const ez = -345;
    const by = groundAt(ex, ez);

    // Платформа-фундамент
    addBox(46, 1.4, 88, ex, by + 0.7, ez, siloTopMat);

    // 2 ряда по 5 бетонных силосных башен
    const siloGeo = trackGeo(new THREE.CylinderGeometry(5.6, 5.6, 36, 12));
    const siloIm = new THREE.InstancedMesh(siloGeo, siloConcreteMat, 10);
    let idx = 0;
    for (const dx of [-6.4, 6.4]) {
      for (let r = -2; r <= 2; r++) {
        dummy.position.set(ex + dx, by + 18.8, ez + r * 11.4);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        siloIm.setMatrixAt(idx++, dummy.matrix);
      }
    }
    siloIm.instanceMatrix.needsUpdate = true;
    siloIm.computeBoundingSphere();
    grp.add(siloIm);

    // Надсилосная галерея
    addBox(24, 5.2, 62, ex, by + 39.2, ez, siloConcreteMat);
    addBox(25.2, 1.1, 63.2, ex, by + 42.3, ez, siloTopMat);

    // Высокая рабочая башня элеватора с маяком на крыше
    addBox(19, 54, 18, ex, by + 27, ez + 36, siloConcreteMat);
    addBox(20.5, 2.2, 19.5, ex, by + 54.8, ez + 36, siloTopMat);
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.35, 0.7, 10, 6)), steelMat);
    mast.position.set(ex, by + 60.5, ez + 36);
    grp.add(mast);
    const bcn = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(1.4, 8, 8)), beaconMat);
    bcn.position.set(ex, by + 66.2, ez + 36);
    grp.add(bcn);
    mainBeacon = bcn;

    // Приёмный навес для зерновозов (восточный фасад)
    addBox(14, 11, 28, ex + 18, by + 5.5, ez - 10, siloTopMat);

    world.addWorldCollider(city.centerX + ex, city.centerZ + ez, 24, 56, 'building', false);
  }

  // =========================================================================
  // 2. ЖЕЛЕЗНОДОРОЖНАЯ ЛИНИЯ (параллельно Оби, x = -295, z = -600 .. +600)
  //    Включает вокзал «Камень-на-Оби» и кирпичную водонапорную башню
  // =========================================================================
  {
    const railX = -295;
    const zStart = -600;
    const zEnd = 600;
    const length = zEnd - zStart;
    const midY = groundAt(railX, 0);

    // Гравийная балластная насыпь
    addBox(6.8, 0.42, length, railX, midY + 0.16, 0, gravelMat);

    // Шпалы через InstancedMesh (шаг 2.4 м — читается хорошо и дёшево по draw calls)
    const sleeperStep = 2.4;
    const sleeperCount = Math.floor(length / sleeperStep);
    const sleeperGeo = trackGeo(new THREE.BoxGeometry(2.65, 0.16, 0.28));
    const sleeperIm = new THREE.InstancedMesh(sleeperGeo, woodDarkMat, sleeperCount);
    for (let i = 0; i < sleeperCount; i++) {
      const lz = zStart + i * sleeperStep;
      const ly = groundAt(railX, lz);
      dummy.position.set(railX, ly + 0.42, lz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      sleeperIm.setMatrixAt(i, dummy.matrix);
    }
    sleeperIm.instanceMatrix.needsUpdate = true;
    sleeperIm.computeBoundingSphere();
    grp.add(sleeperIm);

    // Два стальных рельса (сегменты по 40 м, повторяющие высоту рельефа)
    const railSegLen = 40;
    const railSegs = Math.floor(length / railSegLen);
    const railGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.22, railSegLen + 0.15));
    const railIm = new THREE.InstancedMesh(railGeo, steelMat, railSegs * 2);
    let rIdx = 0;
    for (let s = 0; s < railSegs; s++) {
      const lz = zStart + s * railSegLen + railSegLen * 0.5;
      const ly = groundAt(railX, lz);
      for (const ox of [-0.76, 0.76]) {
        dummy.position.set(railX + ox, ly + 0.56, lz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        railIm.setMatrixAt(rIdx++, dummy.matrix);
      }
    }
    railIm.instanceMatrix.needsUpdate = true;
    railIm.computeBoundingSphere();
    grp.add(railIm);

    // Деревянный настил переезда на пересечении с главной дорогой kamen_ave_ew (z = 0)
    const crossY = groundAt(railX, 0);
    addBox(9.2, 0.22, 13.5, railX, crossY + 0.48, 0, woodDeckMat);
    // Знаки/стойки ЖД-переезда (без коллизии на проезжей части)
    for (const [ox, oz] of [
      [-6.5, -7.8],
      [6.5, 7.8],
    ] as const) {
      const pole = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.14, 0.16, 4.4, 6)), steelMat);
      pole.position.set(railX + ox, crossY + 2.2, oz);
      grp.add(pole);
      addBox(0.22, 1.5, 1.5, railX + ox, crossY + 3.8, oz, hullStripeMat, Math.PI * 0.25);
    }

    // Старый кирпичный ЖД-вокзал «Камень-на-Оби» + пассажирская платформа (-268, -95)
    const stX = -268;
    const stZ = -95;
    const sy = groundAt(stX, stZ);
    addBox(12, 0.7, 74, railX + 9.2, sy + 0.35, stZ, siloConcreteMat);
    addBox(16, 9.2, 34, stX, sy + 4.6, stZ, creamWallMat);
    addBox(17.8, 2.2, 36, stX, sy + 10.3, stZ, greenRoofMat);
    addBox(6.5, 13, 10, stX, sy + 6.5, stZ, creamWallMat);
    addBox(7.4, 2.6, 11, stX, sy + 14.3, stZ, greenRoofMat);
    // Навес перрона
    addBox(5.5, 0.4, 30, stX - 10.5, sy + 4.2, stZ, greenRoofMat);
    for (const pz of [-12, 0, 12]) {
      addBox(0.32, 4.2, 0.32, stX - 12.6, sy + 2.1, stZ + pz, steelMat);
    }
    world.addWorldCollider(city.centerX + stX, city.centerZ + stZ, 9.5, 12, 'building', false);

    // Водонапорная башня у станции (красный кирпич + деревянный верхний барабан + зелёный шатёр)
    const wtX = -268;
    const wtZ = -182;
    const wy = groundAt(wtX, wtZ);
    const wtBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(4.4, 5.2, 16, 8)), redBrickMat);
    wtBase.position.set(wtX, wy + 8, wtZ);
    grp.add(wtBase);
    const wtDrum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.1, 5.0, 6.2, 8)), woodDarkMat);
    wtDrum.position.set(wtX, wy + 19.1, wtZ);
    grp.add(wtDrum);
    const wtRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.8, 6.2, 8)), greenRoofMat);
    wtRoof.position.set(wtX, wy + 25.3, wtZ);
    grp.add(wtRoof);
    world.addWorldCollider(city.centerX + wtX, city.centerZ + wtZ, 5.2, 24, 'building', false);
  }

  // =========================================================================
  // 3. НАБЕРЕЖНАЯ ОБИ, ПРИСТАНЬ «ПРИСТАНЬ ОБЬ» И ПРИШВАРТОВАННАЯ БАРЖА
  // =========================================================================
  {
    const embX = 183;
    const embY = groundAt(embX, 0);
    // Бетонная прогулочная набережная с заглублённой подпорной стеной (две секции: севернее и южнее захода на мост)
    for (const [z0, z1] of [
      [-460, -28],
      [28, 450],
    ] as const) {
      const segLen = z1 - z0;
      const segCz = (z0 + z1) * 0.5;
      addBox(12, 5.2, segLen, embX, embY - 2.0, segCz, siloConcreteMat);
      addBox(1.1, 1.0, segLen, embX + 5.6, embY + 1.1, segCz, whiteChurchMat);
    }

    // Деревянный пирс и дебаркадер на южной части набережной (z = +118)
    const pZ = 118;
    const waterY = 0.0;
    const pierDeckY = Math.max(waterY + 1.6, embY - 2.0);
    // Подход с берега и пирс, уходящий в русло Оби (до wx = 9258)
    addBox(68, 0.7, 9.5, 224, pierDeckY, pZ, woodDeckMat);
    addBox(16, 0.85, 26, 256, pierDeckY + 0.08, pZ, woodDeckMat);
    // Сваи в воде (InstancedMesh)
    const pileGeo = trackGeo(new THREE.CylinderGeometry(0.32, 0.36, 9, 6));
    const pileIm = new THREE.InstancedMesh(pileGeo, woodDarkMat, 14);
    let pIdx = 0;
    for (const px of [196, 212, 228, 244, 258]) {
      for (const dz of [-4.0, 4.0]) {
        dummy.position.set(px, pierDeckY - 4.4, pZ + dz);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        pileIm.setMatrixAt(pIdx++, dummy.matrix);
      }
    }
    for (const dz of [-11.5, -5.5, 5.5, 11.5]) {
      dummy.position.set(262, pierDeckY - 4.4, pZ + dz);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      pileIm.setMatrixAt(pIdx++, dummy.matrix);
    }
    pileIm.instanceMatrix.needsUpdate = true;
    pileIm.computeBoundingSphere();
    grp.add(pileIm);

    // Дебаркадер (павильон пристани) с вывеской «ПРИСТАНЬ ОБЬ»
    addBox(10.5, 4.8, 18, 255, pierDeckY + 2.8, pZ, cabinWhiteMat);
    addBox(11.6, 0.65, 19.2, 255, pierDeckY + 5.5, pZ, hullStripeMat);
    const pierSignTex = makePierSignTex('ПРИСТАНЬ ОБЬ');
    ownedTextures.push(pierSignTex);
    const pierSignMat = trackMat(new THREE.MeshBasicMaterial({ map: pierSignTex }));
    const signBoard = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28, 1.5, 7.6)), pierSignMat);
    signBoard.position.set(249.6, pierDeckY + 6.4, pZ);
    grp.add(signBoard);

    // Пришвартованный речной катер/баржа на воде рядом с пристанью
    const boatX = 278;
    const boatZ = pZ + 6;
    addBox(11, 2.8, 38, boatX, waterY + 1.1, boatZ, hullMat);
    addBox(11.2, 0.6, 38.2, boatX, waterY + 2.0, boatZ, hullStripeMat);
    addBox(7.2, 4.2, 10, boatX, waterY + 4.4, boatZ - 8, cabinWhiteMat);
    addBox(5.2, 2.6, 5.2, boatX, waterY + 7.2, boatZ - 9, cabinWhiteMat);
    world.addWorldCollider(city.centerX + 255, city.centerZ + pZ, 6, 8, 'building', false);
  }

  // =========================================================================
  // 4. ЦЕНТРАЛЬНАЯ ПЛОЩАДЬ: ДОМ КУЛЬТУРЫ И ОБЕЛИСК СЛАВЫ (-35, -120)
  // =========================================================================
  {
    const px = -35;
    const pz = -125;
    const by = groundAt(px, pz);

    // Дом Культуры (кремовый классический фасад с колоннами)
    addBox(38, 11.5, 20, px, by + 5.75, pz - 18, creamWallMat);
    addBox(40, 1.4, 22, px, by + 12.1, pz - 18, greenRoofMat);
    addBox(18, 2.6, 4.2, px, by + 10.2, pz - 6.8, creamWallMat);
    for (const cx of [-7.5, -2.5, 2.5, 7.5]) {
      const col = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.65, 0.72, 9.2, 8)), whiteChurchMat);
      col.position.set(px + cx, by + 4.6, pz - 6.8);
      grp.add(col);
    }

    // Обелиск Славы на площади перед ДК
    const obX = px + 6;
    const obZ = pz + 16;
    addBox(6.8, 1.2, 6.8, obX, by + 0.6, obZ, siloTopMat);
    const obShaft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(2.6, 13.5, 2.6)), monumentMat);
    obShaft.position.set(obX, by + 7.9, obZ);
    grp.add(obShaft);
    const star = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.1, 0)), hullStripeMat);
    star.position.set(obX, by + 15.6, obZ);
    grp.add(star);

    world.addWorldCollider(city.centerX + px, city.centerZ + pz - 18, 18, 13, 'building', false);
    world.addWorldCollider(city.centerX + obX, city.centerZ + obZ, 3.6, 14, 'building', false);
  }

  // =========================================================================
  // 5. ПОКРОВСКИЙ ХРАМ (южная часть набережной, (100, 155))
  // =========================================================================
  {
    const chX = 100;
    const chZ = 155;
    const by = groundAt(chX, chZ);
    addBox(14, 9.5, 16, chX, by + 4.75, chZ, whiteChurchMat);
    addBox(15.2, 1.4, 17.2, chX, by + 10.1, chZ, greenRoofMat);
    const drum = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.4, 2.6, 5.2, 10)), whiteChurchMat);
    drum.position.set(chX, by + 13.4, chZ);
    grp.add(drum);
    const dome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.9, 10, 8)), goldDomeMat);
    dome.scale.set(1, 1.25, 1);
    dome.position.set(chX, by + 17.4, chZ);
    grp.add(dome);
    // Колокольня
    addBox(6.2, 17, 6.2, chX - 9.5, by + 8.5, chZ, whiteChurchMat);
    const bRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.2, 9.5, 6)), greenRoofMat);
    bRoof.position.set(chX - 9.5, by + 21.7, chZ);
    grp.add(bRoof);
    world.addWorldCollider(city.centerX + chX, city.centerZ + chZ, 9.5, 18, 'building', false);
  }

  return mainBeacon;
}
