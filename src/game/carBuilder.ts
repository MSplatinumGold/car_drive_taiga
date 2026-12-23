import * as THREE from 'three';
import { CARGO_TEMPLATES, VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type {
  CargoKind,
  DentRecord,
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
  engineSmokeLocal: THREE.Vector3;
  cockpitCamLocal: THREE.Vector3;
  hoodCamLocal: THREE.Vector3;
  rearviewMirrorMesh: THREE.Mesh;
  mirrorMat: THREE.MeshBasicMaterial;
  rackTopY: number;
  rackCenterZ: number;
  applyDent: (dent: DentRecord) => void;
  resetDents: () => void;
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
  if (tier === 'lambert') {
    return new THREE.MeshLambertMaterial({
      color: opts.color,
      map: opts.map,
      transparent: opts.transparent,
      opacity: opts.opacity,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      side: opts.side ?? THREE.FrontSide,
    });
  }
  if (tier === 'physical' && (opts.clearcoat ?? 0) > 0) {
    return new THREE.MeshPhysicalMaterial({
      color: opts.color,
      roughness: opts.roughness ?? 0.34,
      metalness: opts.metalness ?? 0.3,
      clearcoat: opts.clearcoat ?? 0.85,
      clearcoatRoughness: 0.22,
      envMapIntensity: opts.envMapIntensity ?? 0.55,
      map: opts.map,
      bumpMap: opts.bumpMap,
      bumpScale: opts.bumpScale ?? 0.02,
      transparent: opts.transparent,
      opacity: opts.opacity,
      emissive: opts.emissive ?? 0x000000,
      emissiveIntensity: opts.emissiveIntensity ?? 0,
      side: opts.side ?? THREE.FrontSide,
    });
  }
  return new THREE.MeshStandardMaterial({
    color: opts.color,
    roughness: opts.roughness ?? 0.6,
    metalness: opts.metalness ?? 0.15,
    envMapIntensity: opts.envMapIntensity ?? 0.25,
    map: opts.map,
    bumpMap: opts.bumpMap,
    bumpScale: opts.bumpScale ?? 0.02,
    transparent: opts.transparent,
    opacity: opts.opacity,
    emissive: opts.emissive ?? 0x000000,
    emissiveIntensity: opts.emissiveIntensity ?? 0,
    side: opts.side ?? THREE.FrontSide,
  });
}

function buildCargoMesh(
  kind: CargoKind,
  tier: MaterialTier,
  tex: ProceduralTextureSet
): THREE.Object3D {
  const g = new THREE.Group();
  const tpl = CARGO_TEMPLATES[kind];
  if (kind === 'crate') {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.3, 0.46),
      makeMat(tier, {
        color: tpl.color,
        roughness: 0.88,
        envMapIntensity: 0.1,
        map: tex.woodAlbedo,
      })
    );
    m.castShadow = true;
    g.add(m);
    const strap = new THREE.Mesh(
      new THREE.BoxGeometry(0.58, 0.05, 0.48),
      makeMat(tier, { color: 0x262b33, roughness: 0.65, metalness: 0.2 })
    );
    g.add(strap);
  } else if (kind === 'jerrycan') {
    const m = new THREE.Mesh(
      new THREE.BoxGeometry(0.36, 0.16, 0.44),
      makeMat(tier, { color: tpl.color, roughness: 0.55, metalness: 0.35 })
    );
    m.castShadow = true;
    g.add(m);
    const handle = new THREE.Mesh(
      new THREE.BoxGeometry(0.18, 0.04, 0.05),
      makeMat(tier, { color: 0x2d4330, roughness: 0.6, metalness: 0.4 })
    );
    handle.position.set(0, 0.09, 0.16);
    g.add(handle);
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.032, 0.032, 0.04, 8),
      makeMat(tier, { color: 0xb91c1c, roughness: 0.5 })
    );
    cap.position.set(-0.08, 0.09, 0.18);
    g.add(cap);
  } else if (kind === 'barrel') {
    const m = new THREE.Mesh(
      new THREE.CylinderGeometry(0.21, 0.21, 0.52, 14),
      makeMat(tier, { color: tpl.color, roughness: 0.48, metalness: 0.45 })
    );
    m.rotation.z = Math.PI / 2;
    m.castShadow = true;
    g.add(m);
  } else {
    const frame = new THREE.Mesh(
      new THREE.BoxGeometry(0.54, 0.34, 0.42),
      makeMat(tier, { color: 0x242830, roughness: 0.65, metalness: 0.45 })
    );
    frame.castShadow = true;
    g.add(frame);
    const tank = new THREE.Mesh(
      new THREE.BoxGeometry(0.46, 0.16, 0.34),
      makeMat(tier, { color: tpl.color, roughness: 0.45, metalness: 0.25 })
    );
    tank.position.y = 0.12;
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

export function buildCarRig(
  vehicleId: VehicleId,
  owned: VehicleOwnedState,
  tier: MaterialTier,
  tex: ProceduralTextureSet,
  castShadows: boolean
): CarRig {
  const spec = VEHICLE_SPECS[vehicleId];
  const isNiva = vehicleId === 'niva';
  const isUaz = vehicleId === 'uaz469';
  const isBuhanka = vehicleId === 'buhanka';
  const isZil = vehicleId === 'zil131';
  const isKamaz = vehicleId === 'kamaz4310';
  const isTruck = isZil || isKamaz;
  const hasRoundLights = isNiva || isUaz || isBuhanka || isZil;
  const hasRearSpare = isNiva || isUaz || isBuhanka;
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(obj: T): T => {
    disposables.push(obj);
    return obj;
  };

  // --- Shared Proportions (grounded right over wheels, ZERO floating gap!) ---
  const W = spec.bodyWidth;
  const halfW = W * 0.5;
  const floorY = isKamaz ? 0.14 : isZil ? 0.1 : 0.04;
  const beltY = isKamaz ? 1.24 : isZil ? 1.06 : isBuhanka ? 0.88 : isUaz ? 0.78 : isNiva ? 0.68 : 0.58;
  const roofY = isKamaz ? 2.34 : isZil ? 1.98 : isBuhanka ? 1.72 : isUaz ? 1.56 : isNiva ? 1.38 : 1.18;
  const frontZ = isKamaz ? 3.24 : isZil ? 2.98 : isBuhanka ? 2.12 : isUaz ? 1.92 : isNiva ? 1.82 : 2.02;
  const rearZ = isKamaz ? -3.32 : isZil ? -3.02 : isBuhanka ? -2.14 : isUaz ? -1.96 : isNiva ? -1.82 : -2.02;
  const cowlZ = isKamaz ? 3.04 : isZil ? 1.64 : isBuhanka ? 1.96 : isUaz ? 0.74 : isNiva ? 0.78 : 0.84;
  const roofFrontZ = isKamaz ? 2.86 : isZil ? 1.36 : isBuhanka ? 1.74 : isUaz ? 0.44 : 0.24;
  const roofRearZ = isKamaz ? 1.24 : isZil ? 0.16 : isBuhanka ? -1.96 : isUaz ? -1.78 : isNiva ? -1.56 : -0.96;
  const rearGlassBottomZ = isKamaz ? 1.2 : isZil ? 0.14 : isBuhanka ? -2.1 : isUaz ? -1.9 : isNiva ? -1.78 : -1.3;
  const frontMidZ = (frontZ + cowlZ) * 0.5;
  const frontLen = Math.max(0.24, frontZ - cowlZ);
  const driverX = isTruck ? halfW * 0.52 : 0.33;

  // Materials
  const paintMat = track(
    makeMat(tier, {
      color: owned.color,
      roughness: 0.34,
      metalness: 0.32,
      clearcoat: 0.88,
      envMapIntensity: 0.62,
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
      roughness: 0.12,
      metalness: 0.08,
      envMapIntensity: 0.35,
      transparent: true,
      opacity: 0.28,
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

  // --- Deformable lower body panels (for real denting on impacts!) ---
  const deformableMeshes: Array<{
    geo: THREE.BufferGeometry;
    orig: Float32Array;
    offset: THREE.Vector3;
  }> = [];

  const addDeformableBox = (
    w: number,
    h: number,
    d: number,
    px: number,
    py: number,
    pz: number,
    mat: THREE.Material,
    segsX = 4,
    segsY = 3,
    segsZ = 5
  ) => {
    const geo = track(new THREE.BoxGeometry(w, h, d, segsX, segsY, segsZ));
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(px, py, pz);
    mesh.castShadow = castShadows;
    mesh.receiveShadow = castShadows;
    bodyGroup.add(mesh);
    deformableMeshes.push({
      geo,
      orig: new Float32Array(geo.attributes.position.array as Float32Array),
      offset: new THREE.Vector3(px, py, pz),
    });
    return mesh;
  };

  // 1. Lower floor pan & frame rails (dark underbody visible above axles!)
  const floorPan = new THREE.Mesh(
    track(new THREE.BoxGeometry(W - 0.14, 0.12, frontZ - rearZ - 0.12)),
    underMat
  );
  floorPan.position.set(0, floorY, (frontZ + rearZ) * 0.5);
  floorPan.castShadow = castShadows;
  bodyGroup.add(floorPan);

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
    addDeformableBox(W, beltY - floorY, noseDepth, 0, (beltY + floorY) * 0.5, frontZ - noseDepth * 0.45, paintMat, 5, 3, 2);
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
    const hoodW = isZil ? W * 0.58 : W;
    addDeformableBox(hoodW, beltY - floorY - 0.02, frontLen, 0, (beltY + floorY) * 0.5, frontMidZ, paintMat, 5, 3, 5);

    // Slightly domed hood top plate
    const hoodTop = new THREE.Mesh(
      track(new THREE.BoxGeometry(hoodW - 0.14, isZil ? 0.09 : 0.055, frontLen - 0.12)),
      paintMat
    );
    hoodTop.position.set(0, beltY + (isZil ? 0.04 : 0.015), frontMidZ - 0.02);
    hoodTop.rotation.x = isUaz ? 0.02 : isZil ? 0.045 : 0.035;
    hoodTop.castShadow = castShadows;
    bodyGroup.add(hoodTop);

    // Classic Soviet hood air vents
    const ventBar = new THREE.Mesh(
      track(new THREE.BoxGeometry(isZil ? 0.62 : isUaz ? 0.56 : 0.46, 0.02, 0.16)),
      darkTrimMat
    );
    ventBar.position.set(0, beltY + (isZil ? 0.08 : 0.045), cowlZ + 0.16);
    bodyGroup.add(ventBar);

    if (isUaz || isZil) {
      const rib = new THREE.Mesh(track(new THREE.BoxGeometry(isZil ? 0.24 : 0.18, 0.035, frontLen - 0.22)), paintMat);
      rib.position.set(0, beltY + (isZil ? 0.09 : 0.045), frontMidZ);
      bodyGroup.add(rib);
    }

    if (isZil) {
      // Iconic wide ZIL-131 military flared front fenders over front wheels!
      for (const sx of [-1, 1]) {
        const fenderTop = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.52, 0.12, frontLen - 0.08)),
          paintMat
        );
        fenderTop.position.set(sx * (halfW - 0.26), beltY - 0.26, frontMidZ - 0.02);
        fenderTop.castShadow = castShadows;
        bodyGroup.add(fenderTop);
        const fenderLip = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.09, 0.34, frontLen - 0.12)),
          paintMat
        );
        fenderLip.position.set(sx * (halfW - 0.04), beltY - 0.4, frontMidZ - 0.02);
        bodyGroup.add(fenderLip);
      }
    }
  }

  // 3. Rear trunk / cargo bay lower tub (or full Soviet wooden flatbed bed for trucks!)
  const rearTubFrontZ = isKamaz ? 1.18 : isZil ? 0.12 : isBuhanka ? rearGlassBottomZ + 0.16 : isUaz ? -1.68 : isNiva ? rearGlassBottomZ + 0.25 : -1.15;
  if (isTruck) {
    // Solid steel ladder frame rails spanning under cab & cargo bed
    const bedFrontZ = rearTubFrontZ - 0.12;
    const bedLen = bedFrontZ - rearZ;
    const bedMidZ = (bedFrontZ + rearZ) * 0.5;
    const bedY = isKamaz ? 0.86 : 0.72;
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
    const wallH = isKamaz ? 0.88 : 0.74;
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
        track(new THREE.BoxGeometry(0.46, 0.36, isKamaz ? 1.1 : 0.86)),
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
    // Strapped expedition cargo load inside bed (spare tire + wooden supply crate + tarp roll)
    const bedSpare = new THREE.Mesh(
      track(new THREE.CylinderGeometry(spec.wheelRadius * 0.92, spec.wheelRadius * 0.92, spec.wheelWidth, 16)),
      track(makeMat(tier, { color: 0x1e2228, map: tex.tireAlbedo, roughness: 0.92 }))
    );
    bedSpare.position.set(0.32, bedY + 0.24, bedFrontZ - 0.62);
    bedSpare.castShadow = castShadows;
    bodyGroup.add(bedSpare);
    const crate1 = buildCargoMesh('crate', tier, tex);
    crate1.scale.setScalar(1.85);
    crate1.position.set(-0.42, bedY + 0.34, bedMidZ - 0.15);
    bodyGroup.add(crate1);
    const barrel1 = buildCargoMesh('barrel', tier, tex);
    barrel1.scale.setScalar(1.6);
    barrel1.position.set(0.55, bedY + 0.38, rearZ + 0.95);
    bodyGroup.add(barrel1);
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
    addDeformableBox(W, beltY - floorY, rearLen, 0, (beltY + floorY) * 0.5, rearMidZ, paintMat, 4, 3, 4);
  }

  // 4. Lower cabin doors (left & right walls — HOLLOW INSIDE so driver sits in open air!)
  const doorLen = cowlZ - rearTubFrontZ + 0.04;
  const doorMidZ = (cowlZ + rearTubFrontZ) * 0.5;
  const doorH = beltY - floorY;
  const doorThick = 0.11;
  for (const sx of [-1, 1]) {
    addDeformableBox(
      doorThick,
      doorH,
      doorLen,
      sx * (halfW - doorThick * 0.5),
      floorY + doorH * 0.5,
      doorMidZ,
      paintMat,
      2,
      3,
      5
    );

    // Classic side chrome molding strip (cars only)
    if (!isTruck) {
      const strip = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.025, 0.032, frontZ - rearZ - 0.18)),
        chromeMat
      );
      strip.position.set(sx * (halfW + 0.01), beltY - 0.14, (frontZ + rearZ) * 0.5);
      bodyGroup.add(strip);
    }

    // Door handle
    const handle = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.032, 0.032, 0.15)),
      darkTrimMat
    );
    handle.position.set(sx * (halfW + 0.014), beltY - 0.08, isKamaz ? 1.88 : isZil ? 0.62 : isNiva ? -0.15 : 0.05);
    bodyGroup.add(handle);

    // Black rocker sill strip
    const sillLen = isTruck ? doorLen : frontZ - rearZ - 0.24;
    const sill = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.09, 0.12, sillLen)),
      darkTrimMat
    );
    sill.position.set(sx * (halfW - 0.02), floorY + 0.02, isTruck ? doorMidZ : (frontZ + rearZ) * 0.5);
    bodyGroup.add(sill);

    // Rubber mudflaps behind each wheel
    for (const wz of [spec.wheelBase * 0.5 - spec.wheelRadius - 0.08, -spec.wheelBase * 0.5 - spec.wheelRadius - 0.06]) {
      const flap = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.24, 0.24, 0.03)),
        underMat
      );
      flap.position.set(sx * (halfW - 0.14), floorY - 0.12, wz);
      bodyGroup.add(flap);
    }

    // Sculpted wheel arch fender flares
    for (const wz of [spec.wheelBase * 0.5, -spec.wheelBase * 0.5]) {
      const arch = new THREE.Mesh(
        track(
          new THREE.TorusGeometry(
            spec.wheelRadius + 0.075,
            0.055,
            6,
            14,
            Math.PI
          )
        ),
        darkTrimMat
      );
      arch.rotation.y = Math.PI / 2;
      arch.position.set(sx * (halfW + 0.01), -0.02, wz);
      bodyGroup.add(arch);
    }
  }

  // Interior seats (visible through clear glass!)
  const seatBaseZ = isKamaz ? 1.98 : isZil ? 0.56 : isBuhanka ? 1.18 : -0.08;
  const seatGeo = track(new THREE.BoxGeometry(0.46, 0.48, 0.12));
  const cushionGeo = track(new THREE.BoxGeometry(0.46, 0.12, 0.44));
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
    bench.position.set(0, floorY + 0.42, isBuhanka ? -0.42 : isUaz ? -0.88 : isNiva ? -0.92 : -0.78);
    bodyGroup.add(bench);
    if (isBuhanka) {
      const bench2 = bench.clone();
      bench2.position.z = -1.35;
      bodyGroup.add(bench2);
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
      const bz = isBuhanka ? 0.85 : isUaz ? -0.25 : isNiva ? -0.45 : -0.25;
      bodyGroup.add(
        createPillar(
          new THREE.Vector3(sx * (halfW - 0.05), beltY, bz),
          new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, bz),
          pThick * 0.92,
          paintMat
        )
      );
    }
    if (isBuhanka || isZil || isKamaz) {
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
      // Classic center divider bar in split Buhanka/ZIL/KamAZ windshield
      if (sx === -1) {
        const splitBar = new THREE.Mesh(
          track(new THREE.BoxGeometry(0.055, roofY - beltY, 0.055)),
          darkTrimMat
        );
        splitBar.position.set(0, (roofY + beltY) * 0.5, (cowlZ + roofFrontZ) * 0.5);
        splitBar.rotation.x = -Math.atan2(cowlZ - roofFrontZ, roofY - beltY);
        bodyGroup.add(splitBar);
      }
    } else if (isUaz) {
      const mUaz = -1.05;
      bodyGroup.add(
        createPillar(
          new THREE.Vector3(sx * (halfW - 0.05), beltY, mUaz),
          new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, mUaz),
          pThick * 1.15,
          paintMat
        )
      );
    }
    // C-pillar (rear frame)
    bodyGroup.add(
      createPillar(
        new THREE.Vector3(sx * (halfW - 0.05), beltY, rearGlassBottomZ),
        new THREE.Vector3(sx * (roofW * 0.5 - 0.03), roofY - 0.01, roofRearZ + 0.03),
        isTruck || isBuhanka || isUaz || isNiva ? pThick * 1.6 : pThick * 1.35,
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

  // Rear window glass
  const rwA = new THREE.Vector3(0, beltY, rearGlassBottomZ);
  const rwB = new THREE.Vector3(0, roofY - 0.01, roofRearZ + 0.03);
  const rwGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(roofW - 0.1, rwA.distanceTo(rwB) - 0.02)),
    glassMat
  );
  rwGlass.position.addVectors(rwA, rwB).multiplyScalar(0.5);
  rwGlass.rotation.x = Math.atan2(roofRearZ - rearGlassBottomZ, roofY - beltY);
  bodyGroup.add(rwGlass);

  // Side windows (thin glass planes tucked right inside pillars)
  for (const sx of [-1, 1]) {
    const swLen = cowlZ - rearGlassBottomZ - 0.25;
    const sw = new THREE.Mesh(
      track(new THREE.PlaneGeometry(swLen, roofY - beltY - 0.06)),
      glassMat
    );
    sw.position.set(
      sx * (halfW - 0.065),
      (roofY + beltY) * 0.5,
      (cowlZ + rearGlassBottomZ) * 0.5 - 0.06
    );
    sw.rotation.y = sx * (Math.PI / 2);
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
    const hoodSnowW = isZil ? W * 0.58 - 0.2 : W - 0.26;
    const hoodSnow = new THREE.Mesh(
      track(new THREE.BoxGeometry(hoodSnowW, 0.024, Math.max(0.2, frontLen - 0.28))),
      snowOverlayMat
    );
    hoodSnow.position.set(0, beltY + (isZil ? 0.095 : 0.052), frontMidZ);
    hoodSnow.rotation.x = 0.035;
    bodyGroup.add(hoodSnow);
  }

  // --- Front Grille, Headlights, Blinkers & Bumpers ---
  const grilleY = isKamaz ? 0.62 : isZil ? 0.68 : isBuhanka ? 0.52 : isUaz ? 0.5 : isNiva ? 0.42 : 0.36;
  const grille = new THREE.Mesh(
    track(
      new THREE.BoxGeometry(
        W * (isKamaz ? 0.78 : isZil ? 0.54 : isBuhanka ? 0.62 : 0.86),
        isKamaz || isZil ? 0.44 : isNiva || isUaz ? 0.26 : 0.2,
        0.055
      )
    ),
    darkTrimMat
  );
  grille.position.set(0, grilleY, frontZ + 0.01);
  bodyGroup.add(grille);

  // Horizontal chrome grille slats (or vertical military slots on UAZ-469 / ZIL-131!)
  if (isUaz || isZil) {
    const slotCount = isZil ? 4 : 3;
    for (let i = -slotCount; i <= slotCount; i++) {
      const slat = new THREE.Mesh(
        track(new THREE.BoxGeometry(isZil ? 0.042 : 0.026, isZil ? 0.38 : 0.22, 0.065)),
        isZil ? paintMat : darkTrimMat
      );
      slat.position.set(i * (isZil ? 0.13 : 0.085), grilleY, frontZ + 0.016);
      bodyGroup.add(slat);
    }
  } else {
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
    // Chrome bezel ring
    const bezel = new THREE.Mesh(
      hasRoundLights
        ? track(new THREE.CylinderGeometry(isBuhanka || isUaz ? 0.14 : 0.125, isBuhanka || isUaz ? 0.14 : 0.125, 0.05, 16))
        : track(new THREE.BoxGeometry(0.28, 0.165, 0.05)),
      chromeMat
    );
    if (hasRoundLights) bezel.rotation.x = Math.PI / 2;
    bezel.position.set(sx * (W * 0.35), grilleY, frontZ + 0.015);
    bodyGroup.add(bezel);

    const hl = hasRoundLights
      ? new THREE.Mesh(track(new THREE.CylinderGeometry(isBuhanka || isUaz ? 0.118 : 0.105, isBuhanka || isUaz ? 0.118 : 0.105, 0.06, 16)), headlightMat)
      : new THREE.Mesh(track(new THREE.BoxGeometry(0.24, 0.135, 0.06)), headlightMat);
    if (hasRoundLights) hl.rotation.x = Math.PI / 2;
    hl.position.set(sx * (W * 0.35), grilleY, frontZ + 0.02);
    bodyGroup.add(hl);

    // Turn signals
    const blink = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.048, 0.04)),
      track(makeMat(tier, { color: 0xe67e22, roughness: 0.35 }))
    );
    blink.position.set(
      sx * (hasRoundLights ? W * 0.34 : W * 0.44),
      hasRoundLights ? grilleY + 0.18 : grilleY,
      frontZ + 0.022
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

  for (const sx of [-1, 1]) {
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

  // Bumpers: stock chrome vs heavy steel bullbar
  const bumperStock = new THREE.Group();
  const fBump = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.08, 0.11, 0.16)),
    chromeMat
  );
  fBump.position.set(0, 0.16, frontZ + 0.08);
  bumperStock.add(fBump);
  const rBump = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.06, 0.1, 0.14)),
    chromeMat
  );
  rBump.position.set(0, 0.16, rearZ - 0.07);
  bumperStock.add(rBump);
  bodyGroup.add(bumperStock);

  const bumperHeavy = new THREE.Group();
  const hFront = new THREE.Mesh(
    track(new THREE.BoxGeometry(W + 0.14, 0.16, 0.2)),
    darkTrimMat
  );
  hFront.position.set(0, 0.18, frontZ + 0.12);
  bumperHeavy.add(hFront);
  const bullL = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.028, 0.028, 0.44, 8)),
    darkTrimMat
  );
  bullL.position.set(-0.34, 0.4, frontZ + 0.17);
  bumperHeavy.add(bullL);
  const bullR = bullL.clone();
  bullR.position.x = 0.34;
  bumperHeavy.add(bullR);
  const bullTop = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.026, 0.026, 0.74, 8)),
    darkTrimMat
  );
  bullTop.rotation.z = Math.PI / 2;
  bullTop.position.set(0, 0.6, frontZ + 0.17);
  bumperHeavy.add(bullTop);
  bumperHeavy.add(rBump.clone());
  bumperHeavy.visible = owned.upgrades.bumper;
  bumperStock.visible = !owned.upgrades.bumper;
  bodyGroup.add(bumperHeavy);

  // License plates
  const plateMat = track(makeMat(tier, { color: 0xd8dee6, roughness: 0.65, envMapIntensity: 0.1 }));
  const plateFront = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.1, 0.02)), plateMat);
  plateFront.position.set(0, 0.16, frontZ + 0.17);
  bodyGroup.add(plateFront);
  const plateRear = new THREE.Mesh(track(new THREE.BoxGeometry(0.44, 0.1, 0.02)), plateMat);
  plateRear.position.set(isNiva ? -0.32 : 0, 0.38, rearZ - 0.025);
  bodyGroup.add(plateRear);

  // Side mirrors on slender stalks
  for (const sx of [-1, 1]) {
    const stalk = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 0.025, 0.025)), darkTrimMat);
    stalk.position.set(sx * (halfW + 0.06), beltY + 0.11, cowlZ - 0.12);
    bodyGroup.add(stalk);
    const housing = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.1, 0.06)), darkTrimMat);
    housing.position.set(sx * (halfW + 0.14), beltY + 0.13, cowlZ - 0.14);
    bodyGroup.add(housing);
  }

  // Exhaust pipe (tall vertical chrome stack behind cab on trucks!)
  const exhaustLocal = isTruck
    ? new THREE.Vector3(-(halfW - 0.16), roofY + 0.38, rearTubFrontZ - 0.12)
    : new THREE.Vector3(-0.46, 0.06, rearZ - 0.1);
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

  // Flat strapped spare jerrycan tucked neatly inside the roof rack!
  const spareCanMesh = buildCargoMesh('jerrycan', tier, tex) as THREE.Group;
  spareCanMesh.position.set(-rackW * 0.28, roofY + 0.16, roofRearZ + 0.34);
  spareCanMesh.visible = owned.jerrycans > 0;
  bodyGroup.add(spareCanMesh);

  // Expedition roofbox upgrade (sleek aerodynamic cargo pod!)
  if (owned.upgrades.roofbox) {
    const boxGroup = new THREE.Group();
    const boxBody = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.76, 0.26, Math.min(1.65, rackL * 0.78))),
      track(makeMat(tier, { color: 0x1c2430, roughness: 0.36, metalness: 0.25, clearcoat: 0.65 }))
    );
    boxBody.position.set(0.22, roofY + 0.22, roofMidZ - 0.08);
    boxBody.castShadow = castShadows;
    boxGroup.add(boxBody);
    const boxLid = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.7, 0.07, Math.min(1.52, rackL * 0.72))),
      track(makeMat(tier, { color: 0x2a3444, roughness: 0.35, metalness: 0.3 }))
    );
    boxLid.position.set(0.22, roofY + 0.36, roofMidZ - 0.08);
    boxGroup.add(boxLid);
    const badge = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.06, 0.06, 0.26)),
      track(new THREE.MeshBasicMaterial({ color: 0xf59e0b }))
    );
    badge.position.set(0.61, roofY + 0.22, roofMidZ - 0.08);
    boxGroup.add(badge);
    bodyGroup.add(boxGroup);
  }

  // Snorkel intake pipe upgrade (mounted cleanly up passenger -X A-pillar!)
  if (owned.upgrades.snorkel) {
    const snkGrp = new THREE.Group();
    const sideX = -(halfW + 0.055);
    const horiz = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.042, 0.042, 0.62, 10)),
      darkTrimMat
    );
    horiz.rotation.x = Math.PI / 2;
    horiz.position.set(sideX, beltY - 0.02, cowlZ + 0.24);
    snkGrp.add(horiz);

    const riser = createPillar(
      new THREE.Vector3(sideX, beltY - 0.02, cowlZ - 0.04),
      new THREE.Vector3(sideX, roofY + 0.16, roofFrontZ + 0.08),
      0.078,
      darkTrimMat
    );
    snkGrp.add(riser);

    const ramHead = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.11, 0.15)),
      darkTrimMat
    );
    ramHead.position.set(sideX, roofY + 0.19, roofFrontZ + 0.12);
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
      bumpMap: tier === 'lambert' ? undefined : tex.tireBump,
      bumpScale: 0.04,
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

  // Deformation helper affecting outer panels cleanly without breaking cockpit!
  const applyDent = (dent: DentRecord) => {
    const radius = 0.72;
    const pushDepth = 0.14 * dent.strength;
    for (const dm of deformableMeshes) {
      const pos = dm.geo.attributes.position;
      let modified = false;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i) + dm.offset.x;
        const vy = pos.getY(i) + dm.offset.y;
        const vz = pos.getZ(i) + dm.offset.z;
        const d = Math.hypot(vx - dent.lx, vy - dent.ly, vz - dent.lz);
        if (d < radius) {
          const falloff = (1 - d / radius) * (1 - d / radius);
          const dirLen = Math.hypot(vx, vy - 0.35, vz) || 1;
          pos.setXYZ(
            i,
            pos.getX(i) - (vx / dirLen) * pushDepth * falloff,
            pos.getY(i) - ((vy - 0.35) / dirLen) * pushDepth * falloff * 0.35,
            pos.getZ(i) - (vz / dirLen) * pushDepth * falloff
          );
          modified = true;
        }
      }
      if (modified) {
        pos.needsUpdate = true;
        dm.geo.computeVertexNormals();
      }
    }
  };

  for (const dent of owned.dents) {
    applyDent(dent);
  }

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
    engineSmokeLocal: new THREE.Vector3(0, beltY + 0.1, isBuhanka || isKamaz ? frontZ - 0.2 : frontMidZ),
    // Positioned cleanly inside open cabin with full view over hood, dials & rearview mirror!
    cockpitCamLocal: new THREE.Vector3(
      driverX,
      isKamaz ? 1.98 : isZil ? 1.66 : isBuhanka ? 1.44 : isUaz ? 1.28 : isNiva ? 1.1 : 0.96,
      isKamaz ? 2.18 : isZil ? 0.68 : isBuhanka ? 1.15 : isUaz ? -0.02 : isNiva ? -0.02 : 0.04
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
    applyDent,
    resetDents: () => {
      for (const dm of deformableMeshes) {
        dm.geo.attributes.position.array.set(dm.orig);
        dm.geo.attributes.position.needsUpdate = true;
        dm.geo.computeVertexNormals();
      }
    },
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
      bumpMap: tier === 'lambert' ? undefined : tex.tireBump,
      bumpScale: 0.04,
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

  // Timber & wooden crate + spare tire cargo inside trailer
  const crateA = buildCargoMesh('crate', tier, tex);
  crateA.scale.setScalar(1.5);
  crateA.position.set(-0.36, deckY + 0.28, 0.35);
  root.add(crateA);
  const crateB = buildCargoMesh('barrel', tier, tex);
  crateB.scale.setScalar(1.35);
  crateB.position.set(0.45, deckY + 0.34, -0.78);
  root.add(crateB);
  const canA = buildCargoMesh('jerrycan', tier, tex);
  canA.scale.setScalar(1.3);
  canA.position.set(-0.48, deckY + 0.18, -0.92);
  root.add(canA);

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
    wheelSpinGroups,
    dispose: () => {
      for (const d of disposables) d.dispose();
    },
  };
}
