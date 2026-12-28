import * as THREE from 'three';
import type { CorridorWorld } from './corridorWorld';
import type { CitySpec } from './worldSchema';

interface BuildMoscowLandmarksArgs {
  city: CitySpec;
  grp: THREE.Group;
  world: CorridorWorld;
  ownedGeos: THREE.BufferGeometry[];
  ownedMaterials: THREE.Material[];
  beaconMat: THREE.Material;
  towerMat: THREE.Material;
}

/**
 * Знаковые силуэты Москвы (Кремль + Красная площадь + храм Василия Блаженного,
 * «Москва-Сити», Останкинская телебашня, МГУ на Воробьёвых горах,
 * сталинские высотки МИД и Котельническая, стадион «Лужники», Поклонная гора).
 * Вынесено в отдельный модуль, чтобы не перегружать corridorCities.ts.
 */
export function buildMoscowLandmarks(args: BuildMoscowLandmarksArgs): THREE.Mesh | null {
  const { city, grp, world, ownedGeos, ownedMaterials, beaconMat, towerMat } = args;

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

  // Общие материалы ансамблей (разделяемые, с корректной очисткой через ownedMaterials)
  const kremlinBrickMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e3429, roughness: 0.88, metalness: 0.04 }));
  const kremlinRoofMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x26593f, roughness: 0.68, metalness: 0.14 }));
  const palaceCreamMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xeadfb8, roughness: 0.78, metalness: 0.05 }));
  const stoneWhiteMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8, metalness: 0.06 }));
  const stalinStoneMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xcabfa8, roughness: 0.76, metalness: 0.08 }));
  const goldDomeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xf4c430, roughness: 0.28, metalness: 0.82 }));
  const rubyStarMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xff2b2b }));
  const cityGlassBlueMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x5c8ab8, roughness: 0.18, metalness: 0.68 }));
  const cityGlassCyanMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x3b6e8c, roughness: 0.22, metalness: 0.62 }));
  const cityGlassBronzeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x9e6a46, roughness: 0.24, metalness: 0.66 }));
  const cityTrimGlowMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xa5f3fc }));
  const concreteLightMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.82, metalness: 0.08 }));
  const redStripeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0xc83e2b, roughness: 0.65, metalness: 0.08 }));
  const cobbleMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.94, metalness: 0.02 }));
  const bronzeMat = trackMat(new THREE.MeshStandardMaterial({ color: 0x8d6e4c, roughness: 0.42, metalness: 0.68 }));

  let mainBeacon: THREE.Mesh | null = null;

  // =========================================================================
  // 1. МОСКОВСКИЙ КРЕМЛЬ, КРАСНАЯ ПЛОЩАДЬ И ХРАМ ВАСИЛИЯ БЛАЖЕННОГО
  //    Размещён строго севернее изгиба Москва-реки (z ≈ -140 .. +35) и западнее Варшавки (x < -16)
  // =========================================================================
  {
    const kCx = -128;
    const kCz = -72;
    const kW = 186;
    const kD = 128;
    const by = groundAt(kCx, kCz);
    const wallH = 12.5;
    const wallT = 4.2;

    // 4 стены Кремля (кирпичные с зубчатым парапетом)
    addBox(kW, wallH, wallT, kCx, by + wallH * 0.5, kCz - kD * 0.5, kremlinBrickMat);
    addBox(kW, wallH, wallT, kCx, by + wallH * 0.5, kCz + kD * 0.5, kremlinBrickMat);
    addBox(wallT, wallH, kD, kCx - kW * 0.5, by + wallH * 0.5, kCz, kremlinBrickMat);
    addBox(wallT, wallH, kD, kCx + kW * 0.5, by + wallH * 0.5, kCz, kremlinBrickMat);

    // Коллизия внутреннего двора Кремля
    world.addWorldCollider(city.centerX + kCx, city.centerZ + kCz, kW * 0.46, wallH, 'building', false);

    // 4 угловые круглые/квадратные башни с зелёными шатрами
    const cornerPositions: Array<[number, number]> = [
      [kCx - kW * 0.5, kCz - kD * 0.5],
      [kCx + kW * 0.5, kCz - kD * 0.5],
      [kCx - kW * 0.5, kCz + kD * 0.5],
      [kCx + kW * 0.5, kCz + kD * 0.5],
    ];
    for (const [tx, tz] of cornerPositions) {
      const cyl = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.6, 6.2, 22, 8)), kremlinBrickMat);
      cyl.position.set(tx, by + 11, tz);
      grp.add(cyl);
      const tent = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.6, 16, 8)), kremlinRoofMat);
      tent.position.set(tx, by + 30, tz);
      grp.add(tent);
    }

    // Спасская башня (восточная стена, выходит на Красную площадь)
    const spX = kCx + kW * 0.5 + 1;
    const spZ = kCz + 16;
    addBox(12, 34, 12, spX, by + 17, spZ, kremlinBrickMat);
    addBox(9.2, 11, 9.2, spX, by + 39.5, spZ, kremlinBrickMat);
    // Циферблаты курантов с 4 сторон
    const clockGeo = trackGeo(new THREE.CylinderGeometry(3.2, 3.2, 0.5, 16));
    const clockMat = trackMat(new THREE.MeshBasicMaterial({ color: 0xfef3c7 }));
    for (const side of [
      { dx: 4.8, dz: 0, ry: Math.PI * 0.5 },
      { dx: -4.8, dz: 0, ry: Math.PI * 0.5 },
      { dx: 0, dz: 4.8, ry: 0 },
      { dx: 0, dz: -4.8, ry: 0 },
    ]) {
      const clk = new THREE.Mesh(clockGeo, clockMat);
      clk.rotation.x = Math.PI * 0.5;
      clk.rotation.z = side.ry;
      clk.position.set(spX + side.dx, by + 39.5, spZ + side.dz);
      grp.add(clk);
    }
    const spRoof = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(6.6, 22, 4)), kremlinRoofMat);
    spRoof.rotation.y = Math.PI * 0.25;
    spRoof.position.set(spX, by + 56, spZ);
    grp.add(spRoof);
    const spStar = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(2.1, 0)), rubyStarMat);
    spStar.position.set(spX, by + 68.5, spZ);
    grp.add(spStar);

    // Большой Кремлёвский дворец (кремово-белый фасад с золотым куполом)
    addBox(74, 17, 28, kCx - 10, by + 8.5, kCz + 22, palaceCreamMat);
    addBox(68, 4.5, 22, kCx - 10, by + 19, kCz + 22, kremlinRoofMat);
    const gkdDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(8.5, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.55)), goldDomeMat);
    gkdDome.position.set(kCx - 10, by + 21, kCz + 22);
    grp.add(gkdDome);

    // Колокольня Ивана Великого (белая доминанта внутри Кремля)
    const ivX = kCx + 42;
    const ivZ = kCz - 10;
    const ivBase = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.5, 7.6, 46, 10)), stoneWhiteMat);
    ivBase.position.set(ivX, by + 23, ivZ);
    grp.add(ivBase);
    const ivTop = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(5.0, 5.4, 18, 10)), stoneWhiteMat);
    ivTop.position.set(ivX, by + 55, ivZ);
    grp.add(ivTop);
    const ivDome = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(5.2, 12, 10)), goldDomeMat);
    ivDome.position.set(ivX, by + 66, ivZ);
    grp.add(ivDome);

    // Успенский / Архангельский собор (5 золотых глав)
    addBox(26, 16, 22, kCx - 50, by + 8, kCz - 24, stoneWhiteMat);
    for (const [ox, oz, r] of [
      [0, 0, 3.8],
      [-7.5, -6.5, 2.3],
      [7.5, -6.5, 2.3],
      [-7.5, 6.5, 2.3],
      [7.5, 6.5, 2.3],
    ] as const) {
      const dm = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(r, 10, 8)), goldDomeMat);
      dm.position.set(kCx - 50 + ox, by + 18 + (r > 3 ? 2.5 : 0.8), kCz - 24 + oz);
      grp.add(dm);
    }

    // Брусчатка Красной площади (восточнее восточной стены, между x=-32..+34? No, keep clear of x=0 road!)
    // Размещаем на восточной стороне Кремля x=-12..-34 не трогая проезжую часть msk_varshavskoe (x=0, w=15)
    addBox(24, 0.25, 118, -22, by + 0.12, kCz, cobbleMat);

    // Храм Василия Блаженного (на южной кромке Красной площади, x = +38, z = -42 — восточнее Варшавки!)
    const sbX = 46;
    const sbZ = -48;
    const sby = groundAt(sbX, sbZ);
    addBox(28, 7.5, 28, sbX, sby + 3.75, sbZ, kremlinBrickMat);
    const centralTent = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(5.6, 24, 8)), kremlinRoofMat);
    centralTent.position.set(sbX, sby + 20, sbZ);
    grp.add(centralTent);
    const topBulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.4, 10, 8)), goldDomeMat);
    topBulb.position.set(sbX, sby + 33, sbZ);
    grp.add(topBulb);

    const onionPalette = [0x16a34a, 0xdc2626, 0x2563eb, 0xfacc15, 0xf97316, 0x9333ea];
    const onionOffsets: Array<[number, number, number, number]> = [
      [-9.5, -9.5, 3.6, 13],
      [9.5, -9.5, 3.6, 14],
      [-9.5, 9.5, 3.6, 12],
      [9.5, 9.5, 3.6, 15],
      [0, -11, 2.8, 16],
      [11, 0, 2.8, 14],
    ];
    onionOffsets.forEach(([ox, oz, rad, h], idx) => {
      const dmMat = trackMat(new THREE.MeshStandardMaterial({ color: onionPalette[idx % onionPalette.length], roughness: 0.35, metalness: 0.45 }));
      const neck = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(rad * 0.65, rad * 0.85, h, 8)), palaceCreamMat);
      neck.position.set(sbX + ox, sby + 7 + h * 0.5, sbZ + oz);
      grp.add(neck);
      const bulb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(rad, 10, 8)), dmMat);
      bulb.scale.set(1, 1.25, 1);
      bulb.position.set(sbX + ox, sby + 7 + h + rad * 0.6, sbZ + oz);
      grp.add(bulb);
    });
    world.addWorldCollider(city.centerX + sbX, city.centerZ + sbZ, 16, 32, 'building', false);
  }

  // =========================================================================
  // 2. «МОСКВА-СИТИ» (западный берег Москва-реки у Кутузовского/ТТК, (-665, -145))
  //    8 разновысотных силуэтных башен: скрученная, двойная, бронзовая ступенчатая
  // =========================================================================
  {
    const cx = -670;
    const cz = -155;
    const by = groundAt(cx, cz);
    addBox(220, 0.32, 160, cx, by + 0.14, cz, cobbleMat);

    // «Эволюция» — стекляннaя башня со ступенчатым поворотом этажей
    for (let i = 0; i < 8; i++) {
      const m = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(24 - i * 0.6, 17, 24 - i * 0.6)), cityGlassCyanMat);
      m.position.set(cx + 68, by + 8.5 + i * 16.5, cz + 26);
      m.rotation.y = i * 0.21;
      grp.add(m);
    }
    world.addWorldCollider(city.centerX + cx + 68, city.centerZ + cz + 26, 14, 140, 'building', false);

    // «Федерация» — две высочайшие башни (Восток 188 м, Запад 128 м)
    const fedEast = addBox(30, 188, 28, cx + 10, by + 94, cz - 14, cityGlassBlueMat, 0.15);
    fedEast.scale.set(1, 1, 1);
    addBox(30, 1.8, 28, cx + 10, by + 188, cz - 14, cityTrimGlowMat, 0.15);
    addBox(26, 128, 24, cx - 26, by + 64, cz - 6, cityGlassBlueMat, -0.1);
    addBox(26, 1.5, 24, cx - 26, by + 128, cz - 6, cityTrimGlowMat, -0.1);
    const fb = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.6, 8, 8)), beaconMat);
    fb.position.set(cx + 10, by + 191, cz - 14);
    grp.add(fb);
    mainBeacon = fb;
    world.addWorldCollider(city.centerX + cx + 10, city.centerZ + cz - 14, 18, 188, 'building', false);
    world.addWorldCollider(city.centerX + cx - 26, city.centerZ + cz - 6, 16, 128, 'building', false);

    // «Меркурий» — бронзовая ступенчатая башня
    addBox(28, 92, 24, cx - 64, by + 46, cz - 32, cityGlassBronzeMat);
    addBox(22, 46, 20, cx - 64, by + 115, cz - 32, cityGlassBronzeMat);
    addBox(16, 28, 16, cx - 64, by + 152, cz - 32, cityGlassBronzeMat);
    world.addWorldCollider(city.centerX + cx - 64, city.centerZ + cz - 32, 16, 166, 'building', false);

    // «ОКО» / «Евразия» / «Империя» / «Башня на Набережной»
    const extraCity: Array<[number, number, number, number, number, THREE.Material]> = [
      [cx + 42, cz - 54, 24, 146, 22, cityGlassCyanMat],
      [cx - 88, cz + 18, 22, 118, 22, towerMat],
      [cx - 28, cz + 42, 24, 108, 20, cityGlassBlueMat],
      [cx + 18, cz + 46, 22, 94, 20, towerMat],
    ];
    for (const [tx, tz, w, h, d, mat] of extraCity) {
      addBox(w, h, d, tx, by + h * 0.5, tz, mat);
      world.addWorldCollider(city.centerX + tx, city.centerZ + tz, Math.max(w, d) * 0.52, h, 'building', false);
    }
  }

  // =========================================================================
  // 3. ОСТАНКИНСКАЯ ТЕЛЕБАШНЯ (север / ССВ, (250, -1180))
  // =========================================================================
  {
    const ox = 250;
    const oz = -1180;
    const by = groundAt(ox, oz);
    // Коническая «юбка» с опорами
    const skirt = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(8.5, 19.5, 36, 12)), concreteLightMat);
    skirt.position.set(ox, by + 18, oz);
    grp.add(skirt);
    // Основной сужающийся ствол
    const shaft = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(2.6, 8.6, 145, 12)), concreteLightMat);
    shaft.position.set(ox, by + 108, oz);
    grp.add(shaft);
    // Смотровая площадка и ресторан «Седьмое небо»
    const deck1 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(9.2, 8.2, 9.5, 14)), cityGlassBlueMat);
    deck1.position.set(ox, by + 128, oz);
    grp.add(deck1);
    const deck2 = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(6.8, 7.2, 5.2, 14)), redStripeMat);
    deck2.position.set(ox, by + 135, oz);
    grp.add(deck2);
    // Красно-белый шпиль-антенна
    const mast = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.45, 2.2, 62, 8)), redStripeMat);
    mast.position.set(ox, by + 210, oz);
    grp.add(mast);
    const beacon = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(2.5, 8, 8)), beaconMat);
    beacon.position.set(ox, by + 242, oz);
    grp.add(beacon);
    world.addWorldCollider(city.centerX + ox, city.centerZ + oz, 19, 240, 'building', false);
  }

  // =========================================================================
  // 4. МГУ НА ВОРОБЬЁВЫХ ГОРАХ (ЮЗ за петлёй Москва-реки, (-720, 840))
  // =========================================================================
  {
    const mx = -720;
    const mz = 840;
    const by = groundAt(mx, mz);
    // Широкие боковые крылья и главный ярусный корпус
    addBox(124, 28, 34, mx, by + 14, mz, stalinStoneMat);
    addBox(34, 24, 96, mx - 54, by + 12, mz, stalinStoneMat);
    addBox(34, 24, 96, mx + 54, by + 12, mz, stalinStoneMat);
    addBox(52, 48, 42, mx, by + 38, mz, stalinStoneMat);
    addBox(32, 34, 30, mx, by + 79, mz, stalinStoneMat);
    addBox(18, 22, 18, mx, by + 107, mz, stalinStoneMat);
    const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(4.5, 34, 6)), goldDomeMat);
    spire.position.set(mx, by + 135, mz);
    grp.add(spire);
    const star = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(2.3, 0)), rubyStarMat);
    star.position.set(mx, by + 153, mz);
    grp.add(star);
    world.addWorldCollider(city.centerX + mx, city.centerZ + mz, 36, 150, 'building', false);
  }

  // =========================================================================
  // 5. СТАЛИНСКИЕ ВЫСОТКИ (МИД на западе и Котельническая на ЮВ изгибе реки)
  // =========================================================================
  const addStalinSister = (lx: number, lz: number, scale: number) => {
    const by = groundAt(lx, lz);
    addBox(54 * scale, 28 * scale, 26 * scale, lx, by + 14 * scale, lz, stalinStoneMat);
    addBox(28 * scale, 36 * scale, 24 * scale, lx, by + 42 * scale, lz, stalinStoneMat);
    addBox(16 * scale, 22 * scale, 16 * scale, lx, by + 70 * scale, lz, stalinStoneMat);
    const spire = new THREE.Mesh(trackGeo(new THREE.ConeGeometry(3.4 * scale, 28 * scale, 6)), stalinStoneMat);
    spire.position.set(lx, by + 95 * scale, lz);
    grp.add(spire);
    const star = new THREE.Mesh(trackGeo(new THREE.OctahedronGeometry(1.7 * scale, 0)), rubyStarMat);
    star.position.set(lx, by + 110 * scale, lz);
    grp.add(star);
    world.addWorldCollider(city.centerX + lx, city.centerZ + lz, 24 * scale, 110 * scale, 'building', false);
  };
  addStalinSister(-550, 95, 0.92); // МИД на Смоленской площади
  addStalinSister(315, 78, 0.88);  // Высотка на Котельнической набережной

  // =========================================================================
  // 6. СТАДИОН «ЛУЖНИКИ» (внутри большой петли Москва-реки, (-640, 290))
  // =========================================================================
  {
    const sx = -640;
    const sz = 290;
    const by = groundAt(sx, sz);
    const bowlMat = trackMat(
      new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.8, metalness: 0.06, side: THREE.DoubleSide })
    );
    const bowlOuter = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(64, 58, 22, 24, 1, true)), bowlMat);
    bowlOuter.position.set(sx, by + 11, sz);
    grp.add(bowlOuter);
    const bowlRoof = new THREE.Mesh(trackGeo(new THREE.TorusGeometry(54, 10.5, 6, 24)), concreteLightMat);
    bowlRoof.rotation.x = Math.PI * 0.5;
    bowlRoof.scale.set(1, 1, 0.35);
    bowlRoof.position.set(sx, by + 22, sz);
    grp.add(bowlRoof);
    const pitch = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(40, 40, 0.8, 20)),
      trackMat(new THREE.MeshStandardMaterial({ color: 0x3b7a4f, roughness: 0.92 }))
    );
    pitch.position.set(sx, by + 0.5, sz);
    grp.add(pitch);
    world.addWorldCollider(city.centerX + sx, city.centerZ + sz, 62, 22, 'building', false);
  }

  // =========================================================================
  // 7. ПОКЛОННАЯ ГОРА / ПАРК ПОБЕДЫ (на Кутузовском проспекте, (-1280, -100))
  // =========================================================================
  {
    const px = -1280;
    const pz = -105;
    const by = groundAt(px, pz);
    addBox(92, 0.3, 64, px, by + 0.14, pz, cobbleMat);
    const obelisk = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.9, 3.8, 92, 3)), bronzeMat);
    obelisk.position.set(px, by + 46, pz);
    grp.add(obelisk);
    world.addWorldCollider(city.centerX + px, city.centerZ + pz, 6, 92, 'building', false);
  }

  return mainBeacon;
}
