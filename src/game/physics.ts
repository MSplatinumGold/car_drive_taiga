import * as THREE from 'three';
import {
  CARGO_SIZE_RANK,
  CARGO_TEMPLATES,
  CARGO_ZONE_LABELS,
  DEFAULT_TUNING,
  DIFF_MODE_OPTIONS,
  ENGINE_STAGE_OPTIONS,
  SURFACE_PHYSICS,
  TIRE_COMPOUND_OPTIONS,
  TRAILER_CARGO_LIMIT,
  VEHICLE_CARGO_LIMITS,
  VEHICLE_SPECS,
  getCargoZoneLocalOffset,
  getDefaultCargoZonesForVehicle,
  getZoneLimit,
  isSemiTractorId,
} from './constants';
import {
  calcCombinedVehicleBonuses,
  NEUTRAL_VEHICLE_BONUSES,
  type CombinedVehicleBonuses,
} from './markets';
import type {
  CargoKind,
  CargoMountZone,
  GearboxMode,
  SeasonType,
  SurfaceType,
  VehicleId,
  VehicleOwnedState,
  VehicleSpec,
  VehicleTuning,
} from './types';
import type { StaticCollider } from './worldData';
import type { WorldRuntime } from './worldRuntime';

export interface WheelSimState {
  id: number; // 0=FL, 1=FR, 2=RL, 3=RR
  localX: number;
  localZ: number;
  isFront: boolean;
  isLeft: boolean;
  grounded: boolean;
  compression: number; // 0..1
  springLength: number;
  loadN: number;
  slipRatio: number;
  slipAngle: number;
  slipMag: number;
  spinAngle: number;
  omega: number;
  steerAngle: number;
  contactPoint: THREE.Vector3;
  surface: SurfaceType;
  snowDepth: number;
}

export interface RackCargoItem {
  id: number;
  kind: CargoKind;
  zone: CargoMountZone;
  massKg: number;
  fragility: number;
  slotIndex: number;
  latchHealth: number; // 0..1
  integrity: number; // 0..1 (1 = целый)
  attached: boolean;
}

export interface DroppedCargoItem {
  id: number;
  kind: CargoKind;
  zone: CargoMountZone;
  integrity: number; // 0..1
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  rotX: number;
}

export interface CargoStatsSnapshot {
  attachedCount: number;
  droppedCount: number;
  totalMassKg: number;
  vehicleMassKg: number;
  roofMassKg: number;
  trailerMassKg: number;
  maxPayloadKg: number;
  overloadRatio: number; // >1.0 = перегруз по машине, крыше или прицепу
  avgIntegrity01: number;
  primaryKind: CargoKind | null;
}

export type LoadCargoResult =
  | { ok: true; item: RackCargoItem }
  | { ok: false; reason: string };

export interface PhysicsCallbacks {
  onImpact: (
    strength01: number,
    localPoint: THREE.Vector3,
    isFront: boolean
  ) => void;
  onGearShift: () => void;
  onStall: () => void;
  onCargoDrop: (kind: CargoKind, integrity: number, zone: CargoMountZone) => void;
  onBranchSnap?: () => void;
}

export interface VehicleControlsInput {
  throttle: number; // 0..1
  brake: number; // 0..1
  steer: number; // -1..1 (right=+1)
  handbrake: boolean;
  clutch: number; // 0..1 (1=pressed)
  winchPull: boolean;
  gearbox: GearboxMode;
  steeringSensitivity: number;
  autoClutchAssist: boolean;
  season?: SeasonType;
}

// Reusable scratch math objects (Zero-GC inside 120Hz step)
const _up = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _carUp = new THREE.Vector3();
const _v = new THREE.Vector3();
const _r = new THREE.Vector3();
const _velAtWheel = new THREE.Vector3();
const _wFwd = new THREE.Vector3();
const _wRight = new THREE.Vector3();
const _forceSum = new THREE.Vector3();
const _torqueSum = new THREE.Vector3();
const _tmpTorque = new THREE.Vector3();
const _invQ = new THREE.Quaternion();
const _deltaQ = new THREE.Quaternion();
const _localImpact = new THREE.Vector3();
const _normObj = { x: 0, y: 1, z: 0 };
const _nearbyCols: StaticCollider[] = [];
const _contactN = new THREE.Vector3();
const _contactR = new THREE.Vector3();
const _contactVel = new THREE.Vector3();
const _tangent = new THREE.Vector3();
const _rCrossN = new THREE.Vector3();
const _rCrossNLocal = new THREE.Vector3();
const _bodyCorners: [number, number, number][] = [
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
  [0, 0, 0],
];

// Кривая продольного сцепления типа Pacejka: пик ~1.0 при |slip| ≈ 0.16,
// при сильной пробуксовке сцепление падает к ~0.72.
function evalLongSlipCurve(absSlip: number): number {
  const s = Math.min(2.5, absSlip);
  const peak = 0.16;
  if (s <= peak) {
    const t = s / peak;
    return Math.sin(t * Math.PI * 0.5);
  }
  const over = Math.min(1, (s - peak) / 0.85);
  return 1.0 - 0.2 * over * (2 - over);
}

// Боковая кривая сцепления: на асфальте жёсткий увод и высокий держак за пиком (~0.93),
// на льду — ранний срыв (уже при ~5° увода) и ощутимое падение боковой силы (~0.64, выраженный снос передней оси).
function evalLatSlipCurve(
  absSlipAngleRad: number,
  surface: SurfaceType,
  stiffMult: number
): number {
  let stiff: number;
  let peakRad: number;
  let tailFloor: number;
  if (surface === 'asphalt') {
    stiff = 9.2 * stiffMult;
    peakRad = 0.145;
    tailFloor = 0.93;
  } else if (surface === 'ice') {
    stiff = 2.8 * stiffMult;
    peakRad = 0.095;
    tailFloor = 0.64;
  } else if (surface === 'deep_snow') {
    stiff = 3.5 * stiffMult;
    peakRad = 0.26;
    tailFloor = 0.78;
  } else if (surface === 'packed_snow') {
    stiff = 4.6 * stiffMult;
    peakRad = 0.22;
    tailFloor = 0.79;
  } else {
    stiff = 6.2 * stiffMult;
    peakRad = 0.19;
    tailFloor = 0.86;
  }
  if (absSlipAngleRad <= peakRad) {
    return Math.sin(Math.min(Math.PI * 0.5, (absSlipAngleRad / peakRad) * Math.PI * 0.5 * Math.min(1.3, stiff / 5.5)));
  }
  const over = Math.min(1, (absSlipAngleRad - peakRad) / (surface === 'ice' ? 0.28 : 0.45));
  return 1.0 - (1.0 - tailFloor) * over * (2 - over);
}

export class VehiclePhysics {
  public spec: VehicleSpec = VEHICLE_SPECS.niva;
  public owned!: VehicleOwnedState;
  public vehicleId: VehicleId = 'niva';

  public readonly pos = new THREE.Vector3(0, 1.2, 6);
  public readonly quat = new THREE.Quaternion();
  public readonly prevPos = new THREE.Vector3(0, 1.2, 0);
  public readonly prevQuat = new THREE.Quaternion();
  public readonly prevWheelSpring = [0.4, 0.4, 0.4, 0.4];
  public readonly prevWheelSpin = [0, 0, 0, 0];
  public readonly prevWheelSteer = [0, 0, 0, 0];
  public readonly vel = new THREE.Vector3();
  private readonly prevVel = new THREE.Vector3();
  public readonly angVel = new THREE.Vector3();

  public readonly wheels: WheelSimState[] = [];
  public rackCargo: RackCargoItem[] = [];
  public droppedCargo: DroppedCargoItem[] = [];
  private nextCargoId = 1;

  // Drivetrain state
  public gear = 0; // -1=R, 0=N, 1..5
  public rpm = 900;
  public engineRunning = true;
  public isBrokenDown = false;
  public breakdownReason: 'fuel' | 'engine' | 'tire' | 'suspension' | null = null;
  public rareBonuses: CombinedVehicleBonuses = NEUTRAL_VEHICLE_BONUSES;
  private impactWearCooldown = 0;
  public turboBoost = 0;
  public lowRange = false;
  public diffLock = false;
  public chainsEquipped = false;
  public lowTirePressure = false;
  public activeEventLabel: string | null = null;
  private lastBranchEventId = -1;
  public steerCurrent = 0;
  public clutchEff = 0;
  public speedKmh = 0;
  public boggedFactor = 0;
  public dominantSurface: SurfaceType = 'gravel';
  public dominantSnowDepth = 0.08;
  public maxSlip = 0;
  public winchActive = false;
  public winchAnchor: THREE.Vector3 | null = null;
  public winchDistance = 0;
  public shiftCooldown = 0;
  public autoShiftTimer = 0;
  public lastImpactCooldown = 0;
  public shiftKick = 0; // brief Forza/NFS FOV punch on upshift
  public isFlipped = false;
  private flippedTimer = 0;

  // Articulated tandem-axle trailer hitch state
  public trailerAttached = false;
  public readonly trailerPos = new THREE.Vector3(0, 0.6, 2);
  public readonly trailerQuat = new THREE.Quaternion();
  public readonly prevTrailerPos = new THREE.Vector3(0, 0.6, 2);
  public readonly prevTrailerQuat = new THREE.Quaternion();
  public trailerHeading = 0;
  public trailerHitchAngle = 0;
  public trailerWheelSpin = 0;
  public prevTrailerWheelSpin = 0;
  private readonly _trailerHitchWorld = new THREE.Vector3();
  private readonly _trailerNorm = { x: 0, y: 1, z: 0 };
  private readonly _trailerUp = new THREE.Vector3();
  private readonly _trailerFwd = new THREE.Vector3();
  private readonly _trailerRight = new THREE.Vector3();
  private readonly _trailerMat = new THREE.Matrix4();

  private world: WorldRuntime;
  private readonly cb: PhysicsCallbacks;

  constructor(world: WorldRuntime, cb: PhysicsCallbacks) {
    this.world = world;
    this.cb = cb;
    for (let i = 0; i < 4; i++) {
      this.wheels.push({
        id: i,
        localX: 0,
        localZ: 0,
        isFront: i < 2,
        isLeft: i % 2 === 0,
        grounded: false,
        compression: 0,
        springLength: 0.5,
        loadN: 0,
        slipRatio: 0,
        slipAngle: 0,
        slipMag: 0,
        spinAngle: 0,
        omega: 0,
        steerAngle: 0,
        contactPoint: new THREE.Vector3(),
        surface: 'gravel',
        snowDepth: 0.08,
      });
    }
  }

  public loadVehicle(
    id: VehicleId,
    owned: VehicleOwnedState,
    preserveTransform = false
  ): void {
    this.vehicleId = id;
    this.spec = VEHICLE_SPECS[id];
    this.owned = owned;
    const tuning = this.getTuning();
    const liftBonus = (owned.upgrades.lift ? 0.06 : 0) + tuning.rideHeightCm * 0.01;
    const halfW = this.spec.trackWidth * 0.5;
    const halfL = this.spec.wheelBase * 0.5;

    const coords: [number, number][] = [
      [-halfW, halfL], // FL (+Z is forward!)
      [halfW, halfL], // FR
      [-halfW, -halfL], // RL
      [halfW, -halfL], // RR
    ];
    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      w.localX = coords[i][0];
      w.localZ = coords[i][1];
      w.springLength = Math.max(0.2, this.spec.suspensionRest + liftBonus);
      w.compression = 0;
      w.omega = 0;
      w.slipRatio = 0;
      w.slipAngle = 0;
      w.slipMag = 0;
    }

    if (!owned.upgrades.chains) this.chainsEquipped = false;
    if (!this.spec.hasLowRange) this.lowRange = false;
    if (!this.spec.hasDiffLock) this.diffLock = false;
    this.refreshPerformanceBonuses();
    this.syncBreakdownState();

    if (!preserveTransform) {
      const sp = this.world.getDefaultSpawn();
      this.resetAt(sp.x, sp.z, sp.headingRad);
    }
  }

  public refreshPerformanceBonuses(): void {
    if (this.vehicleId === 'bicycle' || !this.owned) {
      this.rareBonuses = NEUTRAL_VEHICLE_BONUSES;
      return;
    }
    this.rareBonuses = calcCombinedVehicleBonuses(this.owned.rareParts ?? [], this.owned.xp ?? 0);
  }

  public getFuelCapacityL(): number {
    return this.spec.fuelCapacityL * (this.owned.upgrades.extra_tank ? 1.35 : 1.0);
  }

  public syncBreakdownState(): void {
    if (this.vehicleId === 'bicycle') {
      this.isBrokenDown = false;
      this.breakdownReason = null;
      this.engineRunning = false;
      this.rpm = 0;
      return;
    }
    if (this.owned.wear.engine <= 0.001) {
      this.isBrokenDown = true;
      this.breakdownReason = 'engine';
      this.engineRunning = false;
      this.rpm = 0;
    } else if (this.owned.wear.tires <= 0.001) {
      this.isBrokenDown = true;
      this.breakdownReason = 'tire';
      this.engineRunning = false;
      this.rpm = 0;
    } else if (this.owned.wear.suspension <= 0.001) {
      this.isBrokenDown = true;
      this.breakdownReason = 'suspension';
      this.engineRunning = false;
      this.rpm = 0;
    } else if (this.owned.fuelL <= 0.001) {
      this.isBrokenDown = true;
      this.breakdownReason = 'fuel';
      this.engineRunning = false;
      this.rpm = 0;
    } else {
      this.isBrokenDown = false;
      this.breakdownReason = null;
    }
  }

  public applyWearFromImpact(strength01: number, isFront: boolean): void {
    if (this.impactWearCooldown > 0 || strength01 < 0.22) return;
    this.impactWearCooldown = 0.28;
    const s = Math.min(1, Math.max(0, strength01));
    const w = this.owned.wear;
    const wearMult = this.rareBonuses.wearRateMult;
    // Сильный лобовой удар бьёт мотор и подвеску; боковой/задний — больше ходовую и тормоза/шины.
    w.engine = Math.max(0, w.engine - s * (isFront ? 0.16 : 0.04) * wearMult);
    w.suspension = Math.max(0, w.suspension - s * (isFront ? 0.12 : 0.14) * wearMult);
    w.brakes = Math.max(0, w.brakes - s * 0.05 * wearMult);
    w.tires = Math.max(0, w.tires - s * 0.04 * wearMult);

    // Повреждение и срыв креплений груза при ударе (в салоне/багажнике безопаснее, чем на крыше).
    const hasRoofbox = this.owned.upgrades.roofbox;
    for (let i = 0; i < this.rackCargo.length; i++) {
      const item = this.rackCargo[i];
      if (!item.attached) continue;
      const mount = getCargoZoneLocalOffset(this.spec, item.zone, item.slotIndex, hasRoofbox);
      const dmg = s * item.fragility * mount.damageMult * 0.42;
      item.integrity = Math.max(0, item.integrity - dmg);
      if (s >= 0.25) {
        const latchLoss = (s - 0.12) * (item.fragility / mount.latchMult) * 1.15;
        item.latchHealth -= latchLoss;
        if (item.latchHealth <= 0) {
          this.dropCargoItem(item, 0.14);
        }
      }
    }

    const wasBroken = this.isBrokenDown;
    this.syncBreakdownState();
    if (!wasBroken && this.isBrokenDown) {
      this.cb.onStall();
    }
  }

  public setWorld(world: WorldRuntime): void {
    this.world = world;
    this.winchActive = false;
    this.winchAnchor = null;
    this.activeEventLabel = null;
    this.lastBranchEventId = -1;
  }

  // Сдвигает все локальные координаты физики на (-shiftX, -shiftZ) при пересчёте floating origin
  public shiftOrigin(shiftX: number, shiftZ: number): void {
    this.pos.x -= shiftX;
    this.pos.z -= shiftZ;
    this.prevPos.x -= shiftX;
    this.prevPos.z -= shiftZ;
    this.trailerPos.x -= shiftX;
    this.trailerPos.z -= shiftZ;
    this.prevTrailerPos.x -= shiftX;
    this.prevTrailerPos.z -= shiftZ;
    if (this.winchAnchor) {
      this.winchAnchor.x -= shiftX;
      this.winchAnchor.z -= shiftZ;
    }
    for (let i = 0; i < this.wheels.length; i++) {
      this.wheels[i].contactPoint.x -= shiftX;
      this.wheels[i].contactPoint.z -= shiftZ;
    }
    for (let i = 0; i < this.droppedCargo.length; i++) {
      this.droppedCargo[i].pos.x -= shiftX;
      this.droppedCargo[i].pos.z -= shiftZ;
    }
  }

  public getTuning(): VehicleTuning {
    return this.owned?.tuning ?? DEFAULT_TUNING;
  }

  public resetAt(x: number, z: number, headingRad: number): void {
    const gy = this.world.sampleHeight(x, z);
    const tuning = this.getTuning();
    const lift = (this.owned.upgrades.lift ? 0.06 : 0) + tuning.rideHeightCm * 0.01;
    const attachLocalY = this.getAttachLocalY();
    const effSpringRate = this.spec.springStiffness * tuning.springRateMult;
    const eqComp = THREE.MathUtils.clamp(
      (this.spec.massKg * 9.81) / (4 * this.spec.suspensionTravel * effSpringRate),
      0.22,
      0.72
    );
    const eqSpring = Math.max(0.18, this.spec.suspensionRest + lift - this.spec.suspensionTravel * eqComp);
    this.pos.set(x, gy + eqSpring + this.spec.wheelRadius - attachLocalY, z);
    this.quat.setFromAxisAngle(_up, headingRad);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.gear = 0;
    this.engineRunning = true;
    this.syncBreakdownState();
    this.rpm = this.engineRunning ? this.spec.idleRpm : 0;
    this.turboBoost = 0;
    this.steerCurrent = 0;
    this.winchActive = false;
    this.winchAnchor = null;
    this.isFlipped = false;
    this.flippedTimer = 0;
    for (const w of this.wheels) {
      w.omega = 0;
      w.springLength = eqSpring;
      w.compression = eqComp;
      w.grounded = true;
      w.slipRatio = 0;
      w.slipAngle = 0;
      w.slipMag = 0;
      this.prevWheelSpring[w.id] = eqSpring;
      this.prevWheelSpin[w.id] = w.spinAngle;
      this.prevWheelSteer[w.id] = 0;
    }
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.snapTrailerBehindCar();
  }

  public flipUprightInPlace(): void {
    const heading = this.getHeadingRad();
    this.resetAt(this.pos.x, this.pos.z, heading);
  }

  public setTrailerAttached(attached: boolean): void {
    const wasAttached = this.trailerAttached;
    this.trailerAttached = attached;
    if (attached) {
      this.snapTrailerBehindCar();
    } else {
      // При отцепке прицепа с грузом аккуратно выгружаем его на землю в позиции прицепа.
      if (wasAttached) {
        for (let i = 0; i < this.rackCargo.length; i++) {
          const item = this.rackCargo[i];
          if (item.attached && item.zone === 'trailer') {
            this.dropCargoItem(item, 0);
          }
        }
      }
      this.trailerHitchAngle = 0;
    }
  }

  private getTrailerParams(): {
    tongueLen: number;
    baseMassKg: number;
    massCoupling: number;
    maxAngleRad: number;
    groundOffsetY: number;
  } {
    if (isSemiTractorId(this.vehicleId)) {
      return {
        tongueLen: 5.2,
        baseMassKg: 5400,
        massCoupling: 0.55,
        maxAngleRad: 0.98, // ±56° ограничение складывания автопоезда
        groundOffsetY: 0.52,
      };
    }
    return {
      tongueLen: 2.65,
      baseMassKg: 920,
      massCoupling: 0.42,
      maxAngleRad: 1.18, // ±68° для обычного прицепа
      groundOffsetY: 0.56,
    };
  }

  public snapTrailerBehindCar(): void {
    const tp = this.getTrailerParams();
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.trailerHeading = Math.atan2(_fwd.x, _fwd.z);
    this.trailerHitchAngle = 0;
    this._trailerHitchWorld
      .set(0, 0.12, this.spec.hitchOffsetZ)
      .applyQuaternion(this.quat)
      .add(this.pos);
    const tx = this._trailerHitchWorld.x - Math.sin(this.trailerHeading) * tp.tongueLen;
    const tz = this._trailerHitchWorld.z - Math.cos(this.trailerHeading) * tp.tongueLen;
    const ty = this.world.sampleHeight(tx, tz) + tp.groundOffsetY;
    this.trailerPos.set(tx, ty, tz);
    this.trailerQuat.setFromAxisAngle(_up, this.trailerHeading);
    this.prevTrailerPos.copy(this.trailerPos);
    this.prevTrailerQuat.copy(this.trailerQuat);
    this.prevTrailerWheelSpin = this.trailerWheelSpin;
  }

  private getZoneSlotIndex(zone: CargoMountZone): number {
    let idx = 0;
    const used = new Set<number>();
    for (const r of this.rackCargo) {
      if (r.attached && r.zone === zone) used.add(r.slotIndex);
    }
    while (used.has(idx)) idx++;
    return idx;
  }

  public getZoneUsage(zone: CargoMountZone): { count: number; massKg: number } {
    let count = 0;
    let massKg = 0;
    for (let i = 0; i < this.rackCargo.length; i++) {
      const r = this.rackCargo[i];
      if (r.attached && r.zone === zone) {
        count++;
        massKg += r.massKg;
      }
    }
    return { count, massKg };
  }

  public canLoadCargo(kind: CargoKind, zone: CargoMountZone): { ok: true } | { ok: false; reason: string } {
    if (zone === 'trailer' && !this.trailerAttached) {
      return { ok: false, reason: 'Прицеп не прицеплен' };
    }
    const zLimit = getZoneLimit(this.vehicleId, zone);
    if (!zLimit) {
      return { ok: false, reason: `У этой машины нет зоны «${CARGO_ZONE_LABELS[zone]}»` };
    }
    const tpl = CARGO_TEMPLATES[kind];
    if (CARGO_SIZE_RANK[tpl.size] > CARGO_SIZE_RANK[zLimit.maxSize]) {
      return {
        ok: false,
        reason: `«${tpl.label}» не помещается по габаритам в «${CARGO_ZONE_LABELS[zone]}»`,
      };
    }
    const usage = this.getZoneUsage(zone);
    if (usage.count >= zLimit.maxSlots) {
      return {
        ok: false,
        reason: `Нет места в зоне «${CARGO_ZONE_LABELS[zone]}» (${usage.count}/${zLimit.maxSlots})`,
      };
    }
    const vLimit = VEHICLE_CARGO_LIMITS[this.vehicleId];
    const zoneHardMax =
      zLimit.maxWeightKg * (zone === 'trailer' ? 1.25 : vLimit.hardOverloadMult);
    if (usage.massKg + tpl.massKg > zoneHardMax) {
      return {
        ok: false,
        reason: `Превышен предел веса в «${CARGO_ZONE_LABELS[zone]}» (${usage.massKg + tpl.massKg} > ${Math.round(zoneHardMax)} кг)`,
      };
    }
    if (zone !== 'trailer') {
      const stats = this.getCargoStats();
      const hardPayload = vLimit.maxPayloadKg * vLimit.hardOverloadMult;
      if (stats.vehicleMassKg + tpl.massKg > hardPayload) {
        return {
          ok: false,
          reason: `Критический перегруз авто (${stats.vehicleMassKg + tpl.massKg} > ${Math.round(hardPayload)} кг)`,
        };
      }
    }
    return { ok: true };
  }

  public loadCargoItem(kind: CargoKind, preferredZone?: CargoMountZone): LoadCargoResult {
    const zones = getDefaultCargoZonesForVehicle(this.vehicleId, this.trailerAttached);
    const zone: CargoMountZone =
      preferredZone && (preferredZone !== 'trailer' || this.trailerAttached)
        ? preferredZone
        : zones[0];
    const check = this.canLoadCargo(kind, zone);
    if (!check.ok) return check;

    const tpl = CARGO_TEMPLATES[kind];
    const item: RackCargoItem = {
      id: this.nextCargoId++,
      kind,
      zone,
      massKg: tpl.massKg,
      fragility: tpl.fragility,
      slotIndex: this.getZoneSlotIndex(zone),
      latchHealth: 1,
      integrity: 1,
      attached: true,
    };
    this.rackCargo.push(item);
    return { ok: true, item };
  }

  public setOrderCargo(items: CargoKind[], preferredZone?: CargoMountZone): void {
    this.rackCargo = [];
    this.droppedCargo = [];
    const zones = getDefaultCargoZonesForVehicle(this.vehicleId, this.trailerAttached);
    for (let i = 0; i < items.length; i++) {
      const orderZones = preferredZone
        ? [preferredZone, ...zones.filter((z) => z !== preferredZone)]
        : zones;
      for (const z of orderZones) {
        const res = this.loadCargoItem(items[i], z);
        if (res.ok) break;
      }
    }
  }

  public dropAllCargoForTest(): number {
    let dropped = 0;
    for (let i = 0; i < this.rackCargo.length; i++) {
      const item = this.rackCargo[i];
      if (!item.attached) continue;
      this.dropCargoItem(item, 0.14);
      dropped++;
    }
    return dropped;
  }

  public clearOrderCargo(): void {
    this.rackCargo = [];
    this.droppedCargo = [];
  }

  public getCargoStats(): CargoStatsSnapshot {
    let attachedCount = 0;
    let totalMassKg = 0;
    let vehicleMassKg = 0;
    let roofMassKg = 0;
    let trailerMassKg = 0;
    let integritySum = 0;
    let primaryKind: CargoKind | null = null;
    for (let i = 0; i < this.rackCargo.length; i++) {
      const item = this.rackCargo[i];
      if (!item.attached) continue;
      attachedCount++;
      totalMassKg += item.massKg;
      integritySum += item.integrity;
      if (primaryKind === null) primaryKind = item.kind;
      if (item.zone === 'trailer') {
        trailerMassKg += item.massKg;
      } else {
        vehicleMassKg += item.massKg;
        if (item.zone === 'roof') roofMassKg += item.massKg;
      }
    }
    const vLimit = VEHICLE_CARGO_LIMITS[this.vehicleId];
    const roofLimit = vLimit.zones.roof;
    const vehRatio = vehicleMassKg / Math.max(1, vLimit.maxPayloadKg);
    const roofRatio = roofLimit ? roofMassKg / Math.max(1, roofLimit.maxWeightKg) : 0;
    const trRatio = trailerMassKg / Math.max(1, TRAILER_CARGO_LIMIT.maxWeightKg);
    return {
      attachedCount,
      droppedCount: this.droppedCargo.length,
      totalMassKg,
      vehicleMassKg,
      roofMassKg,
      trailerMassKg,
      maxPayloadKg: vLimit.maxPayloadKg,
      overloadRatio: Math.max(vehRatio, roofRatio, trRatio),
      avgIntegrity01: attachedCount > 0 ? integritySum / attachedCount : 1,
      primaryKind,
    };
  }

  public getAttachedCargoMass(): number {
    return this.getCargoStats().totalMassKg;
  }

  public toggleEngine(): boolean {
    if (this.engineRunning) {
      this.engineRunning = false;
      return false;
    }
    this.syncBreakdownState();
    if (this.isBrokenDown) {
      this.engineRunning = false;
      return false;
    }
    this.engineRunning = true;
    this.rpm = Math.max(this.rpm, this.spec.idleRpm);
    return true;
  }

  public getMaxForwardGear(): number {
    return Math.max(1, this.spec.gearRatios.length - 1);
  }

  public shiftGear(delta: -1 | 1): void {
    const maxGear = this.getMaxForwardGear();
    const next = Math.max(-1, Math.min(maxGear, this.gear + delta));
    if (next !== this.gear) {
      if (delta === 1 && next >= 2 && this.speedKmh > 18) this.shiftKick = 1.0;
      this.gear = next;
      this.shiftCooldown = 0.14;
      this.cb.onGearShift();
    }
  }

  public setGearDirect(g: number): void {
    const maxGear = this.getMaxForwardGear();
    const next = Math.max(-1, Math.min(maxGear, g));
    if (next !== this.gear) {
      this.gear = next;
      this.shiftCooldown = 0.14;
      this.cb.onGearShift();
    }
  }

  public getAttachLocalY(): number {
    const tuning = this.getTuning();
    const liftBonus = (this.owned.upgrades.lift ? 0.06 : 0) + tuning.rideHeightCm * 0.01;
    return this.spec.suspensionRest + liftBonus - 0.14;
  }

  public findBestWinchAnchor(aimRay?: THREE.Ray | null): StaticCollider | null {
    this.world.queryColliders(this.pos.x, this.pos.z, 34, _nearbyCols);

    // 1. If mouse aim ray is provided, prioritize the winchable tree closest to the cursor ray!
    if (aimRay) {
      let bestAim: StaticCollider | null = null;
      let bestAimScore = Infinity;
      for (let i = 0; i < _nearbyCols.length; i++) {
        const c = _nearbyCols[i];
        if (!c.canWinch) continue;
        const dx = c.x - this.pos.x;
        const dz = c.z - this.pos.z;
        const distCar = Math.hypot(dx, dz);
        if (distCar < 3.6 || distCar > 32) continue;

        const baseY = this.world.sampleHeight(c.x, c.z);
        const midY = baseY + Math.min(4.5, c.height * 0.45);
        _v.set(c.x, midY, c.z);

        // Reject trees behind the camera
        const toCamDot =
          (_v.x - aimRay.origin.x) * aimRay.direction.x +
          (_v.y - aimRay.origin.y) * aimRay.direction.y +
          (_v.z - aimRay.origin.z) * aimRay.direction.z;
        if (toCamDot < 0.5) continue;

        // Check distance from cursor ray to the tree trunk vertical segment
        const hitDist = Math.min(
          aimRay.distanceToPoint(_v),
          aimRay.distanceToPoint(_r.set(c.x, baseY + 1.4, c.z)),
          aimRay.distanceToPoint(_velAtWheel.set(c.x, baseY + Math.min(7.5, c.height * 0.8), c.z))
        );
        // Slightly wider tolerance for far trees so aiming feels effortless
        const tol = Math.max(2.2, Math.min(4.8, toCamDot * 0.085 + 1.2));
        if (hitDist <= tol) {
          const score = hitDist + distCar * 0.04;
          if (score < bestAimScore) {
            bestAimScore = score;
            bestAim = c;
          }
        }
      }
      if (bestAim) return bestAim;
    }

    // 2. Fallback: closest tree inside forward cone of the car
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    let best: StaticCollider | null = null;
    let bestScore = -999;
    for (let i = 0; i < _nearbyCols.length; i++) {
      const c = _nearbyCols[i];
      if (!c.canWinch) continue;
      const dx = c.x - this.pos.x;
      const dz = c.z - this.pos.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 4.0 || dist > 26) continue;
      const dot = (dx * _fwd.x + dz * _fwd.z) / dist;
      if (dot < 0.35) continue;
      const score = dot * 1.4 - dist * 0.03;
      if (score > bestScore) {
        bestScore = score;
        best = c;
      }
    }
    return best;
  }

  public tryPickupNearestCargo(): {
    kind: CargoKind;
    integrity: number;
    zone: CargoMountZone;
  } | null {
    let bestIdx = -1;
    let bestD = 5.8;
    for (let i = 0; i < this.droppedCargo.length; i++) {
      const dc = this.droppedCargo[i];
      const d = Math.hypot(dc.pos.x - this.pos.x, dc.pos.z - this.pos.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = i;
      }
    }
    if (bestIdx === -1) return null;
    const picked = this.droppedCargo.splice(bestIdx, 1)[0];
    const allowedZones = getDefaultCargoZonesForVehicle(this.vehicleId, this.trailerAttached);
    const targetZone: CargoMountZone =
      picked.zone === 'trailer' && !this.trailerAttached
        ? allowedZones[0]
        : picked.zone;

    const slot = this.rackCargo.find((r) => !r.attached && r.id === picked.id);
    if (slot) {
      slot.kind = picked.kind;
      slot.zone = targetZone;
      slot.slotIndex = this.getZoneSlotIndex(targetZone);
      slot.integrity = picked.integrity;
      slot.attached = true;
      slot.latchHealth = 1;
      slot.massKg = CARGO_TEMPLATES[picked.kind].massKg;
      slot.fragility = CARGO_TEMPLATES[picked.kind].fragility;
    } else {
      this.rackCargo.push({
        id: picked.id,
        kind: picked.kind,
        zone: targetZone,
        massKg: CARGO_TEMPLATES[picked.kind].massKg,
        fragility: CARGO_TEMPLATES[picked.kind].fragility,
        slotIndex: this.getZoneSlotIndex(targetZone),
        latchHealth: 1,
        integrity: picked.integrity,
        attached: true,
      });
    }
    return { kind: picked.kind, integrity: picked.integrity, zone: targetZone };
  }

  public getNearestDroppedCargo(): {
    id: number;
    kind: CargoKind;
    zone: CargoMountZone;
    integrity: number;
    x: number;
    z: number;
    distance: number;
  } | null {
    let best: {
      id: number;
      kind: CargoKind;
      zone: CargoMountZone;
      integrity: number;
      x: number;
      z: number;
      distance: number;
    } | null = null;
    for (let i = 0; i < this.droppedCargo.length; i++) {
      const dc = this.droppedCargo[i];
      const d = Math.hypot(dc.pos.x - this.pos.x, dc.pos.z - this.pos.z);
      if (!best || d < best.distance) {
        best = {
          id: dc.id,
          kind: dc.kind,
          zone: dc.zone,
          integrity: dc.integrity,
          x: dc.pos.x,
          z: dc.pos.z,
          distance: d,
        };
      }
    }
    return best;
  }

  public getHeadingRad(): number {
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    return Math.atan2(_fwd.x, _fwd.z);
  }

  private dropCargoItem(item: RackCargoItem, dropDamageFactor = 0.16): void {
    if (!item.attached) return;
    item.attached = false;
    const mount = getCargoZoneLocalOffset(
      this.spec,
      item.zone,
      item.slotIndex,
      this.owned.upgrades.roofbox
    );
    if (dropDamageFactor > 0) {
      item.integrity = Math.max(
        0,
        item.integrity - dropDamageFactor * item.fragility * mount.damageMult
      );
    }

    const fromTrailer = item.zone === 'trailer' && this.trailerAttached;
    const basePos = fromTrailer ? this.trailerPos : this.pos;
    const baseQuat = fromTrailer ? this.trailerQuat : this.quat;

    const worldPos = new THREE.Vector3(mount.x, mount.y + 0.25, mount.z)
      .applyQuaternion(baseQuat)
      .add(basePos);
    const ejectedVel = this.vel.clone();
    if (dropDamageFactor > 0) {
      ejectedVel.x += (Math.random() - 0.5) * 3.8;
      ejectedVel.y += 2.2 + Math.random() * 1.4;
      ejectedVel.z += (Math.random() - 0.5) * 3.8;
    } else {
      ejectedVel.multiplyScalar(0.3);
      ejectedVel.y = 0.4;
    }
    this.droppedCargo.push({
      id: item.id,
      kind: item.kind,
      zone: item.zone,
      integrity: item.integrity,
      pos: worldPos,
      vel: ejectedVel,
      rotY: Math.random() * Math.PI * 2,
      rotX: (Math.random() - 0.5) * 0.4,
    });
    this.cb.onCargoDrop(item.kind, item.integrity, item.zone);
  }

  public step(dt: number, input: VehicleControlsInput): void {
    // Snapshot previous physics state for rock-solid frame interpolation (zero car jitter!)
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.prevTrailerPos.copy(this.trailerPos);
    this.prevTrailerQuat.copy(this.trailerQuat);
    this.prevTrailerWheelSpin = this.trailerWheelSpin;
    for (let i = 0; i < 4; i++) {
      this.prevWheelSpring[i] = this.wheels[i].springLength;
      this.prevWheelSpin[i] = this.wheels[i].spinAngle;
      this.prevWheelSteer[i] = this.wheels[i].steerAngle;
    }

    if (this.shiftCooldown > 0) this.shiftCooldown -= dt;
    if (this.lastImpactCooldown > 0) this.lastImpactCooldown -= dt;
    if (this.shiftKick > 0) this.shiftKick = Math.max(0, this.shiftKick - dt * 3.8);

    const season: SeasonType = input.season ?? 'winter';
    const seasonGripMult = season === 'autumn' ? 1.14 : season === 'thaw' ? 0.92 : 1.0;
    const seasonDragMult = season === 'thaw' ? 1.32 : season === 'autumn' ? 0.72 : 1.0;

    // 1. World axes of chassis
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    _right.set(1, 0, 0).applyQuaternion(this.quat);
    _carUp.set(0, 1, 0).applyQuaternion(this.quat);

    const tp = this.getTrailerParams();
    const cargoStats = this.getCargoStats();
    const cargoMass = cargoStats.vehicleMassKg;
    const trailerMass = this.trailerAttached ? tp.baseMassKg + cargoStats.trailerMassKg : 0;
    const totalMass = this.spec.massKg + cargoMass + trailerMass * tp.massCoupling;
    const invMass = 1 / totalMass;

    // Взвешенный подъём ЦТ от груза (крыша сильно увеличивает крен и инерцию, багажник/салон — слабо).
    let weightedCgShift = 0;
    let rollInertiaExtra = 0;
    for (let i = 0; i < this.rackCargo.length; i++) {
      const item = this.rackCargo[i];
      if (!item.attached || item.zone === 'trailer') continue;
      const mount = getCargoZoneLocalOffset(
        this.spec,
        item.zone,
        item.slotIndex,
        this.owned.upgrades.roofbox
      );
      weightedCgShift += item.massKg * mount.cgFactor;
      rollInertiaExtra += item.massKg * (0.45 + mount.cgFactor * mount.cgFactor * 0.55);
    }

    // Effective inertia tensor (heavy roof cargo boosts roll inertia!)
    const inertiaPitch = totalMass * (this.spec.bodyLength * this.spec.bodyLength * 0.14) + cargoMass * 0.4;
    const inertiaYaw = totalMass * (this.spec.bodyLength * this.spec.bodyLength * 0.15 + this.spec.bodyWidth * this.spec.bodyWidth * 0.11);
    const inertiaRoll = totalMass * (this.spec.bodyWidth * this.spec.bodyWidth * 0.24) + rollInertiaExtra;

    const fwdSpeed = this.vel.dot(_fwd);
    this.speedKmh = fwdSpeed * 3.6;
    const absSpeed = Math.abs(fwdSpeed);
    const planarSpeed = Math.hypot(this.vel.x, this.vel.z);

    const tuning = this.getTuning();
    const stageOpt =
      ENGINE_STAGE_OPTIONS.find((o) => o.id === tuning.engineStage) ?? ENGINE_STAGE_OPTIONS[0];
    const tireOpt =
      TIRE_COMPOUND_OPTIONS.find((o) => o.id === tuning.tireCompound) ?? TIRE_COMPOUND_OPTIONS[0];
    const diffOpt =
      DIFF_MODE_OPTIONS.find((o) => o.id === tuning.diffMode) ?? DIFF_MODE_OPTIONS[0];
    const bonus = this.rareBonuses;
    const effRedline = this.spec.redlineRpm + stageOpt.redlineBonus + bonus.redlineBonus;
    const effFinalDrive = this.spec.finalDrive * tuning.finalDriveMult;
    const wear = this.owned.wear;
    // Износ напрямую ухудшает поведение машины, а не является декоративной шкалой.
    const engineHealthMult = wear.engine <= 0.001 ? 0 : 0.45 + 0.55 * wear.engine;
    const suspSpringHealth = 0.78 + 0.22 * wear.suspension;
    const suspDampHealth = 0.45 + 0.55 * wear.suspension;
    const brakeHealthMult = 0.35 + 0.65 * wear.brakes;
    const tireGripHealth = 0.62 + 0.38 * wear.tires;
    const effSpringStiffness =
      this.spec.springStiffness * tuning.springRateMult * suspSpringHealth * bonus.suspStiffMult;
    const effAntiRoll = this.spec.antiRollStiffness * (0.65 + tuning.springRateMult * 0.35) * suspSpringHealth;
    const effCgHeight = Math.max(0.36, this.spec.cgHeight + tuning.rideHeightCm * 0.0085);
    const effBrakeBias = tuning.brakeBiasFront;
    const maxLockRad = THREE.MathUtils.degToRad(tuning.steeringLockDeg);

    if (this.impactWearCooldown > 0) this.impactWearCooldown = Math.max(0, this.impactWearCooldown - dt);
    this.syncBreakdownState();

    // 2. Адекватный угол поворота от скорости: полный выворот на парковке, плавное сужение на трассе
    const speedKmhAbs = absSpeed * 3.6;
    const speedFactor = 0.14 + 0.86 / (1 + Math.pow(speedKmhAbs / 38, 1.55));
    const surfaceSteerAuth =
      this.dominantSurface === 'ice' ? 0.88 : this.dominantSurface === 'asphalt' ? 1.0 : 0.94;
    const targetSteer = THREE.MathUtils.clamp(
      -input.steer * maxLockRad * speedFactor * surfaceSteerAuth * input.steeringSensitivity,
      -maxLockRad,
      maxLockRad
    );
    const isReturning = Math.abs(targetSteer) < Math.abs(this.steerCurrent);
    const returnBoost = this.dominantSurface === 'asphalt' ? 1.15 : this.dominantSurface === 'ice' ? 0.72 : 0.95;
    const steerMaxRate = (isReturning ? 9.8 * returnBoost : 6.8) * this.spec.steeringResponse;
    const maxSteerStep = steerMaxRate * dt;
    const steerDiff = targetSteer - this.steerCurrent;
    if (Math.abs(steerDiff) <= maxSteerStep) {
      this.steerCurrent = targetSteer;
    } else {
      this.steerCurrent += Math.sign(steerDiff) * maxSteerStep;
    }

    // 3. Automatic gearbox helper (ALWAYS brakes to stop before reversing direction!)
    const isAuto = input.gearbox === 'auto';
    let effectiveThrottle = input.throttle;
    let effectiveBrake = input.brake;

    if (isAuto) {
      this.autoShiftTimer = Math.max(0, this.autoShiftTimer - dt);
      if (this.gear === -1) {
        if (input.throttle > 0.1) {
          // Moving backward & pressing W -> brake smoothly first, shift to 1 once stopped
          effectiveThrottle = 0;
          effectiveBrake = input.throttle;
          if (fwdSpeed > -0.6 && this.autoShiftTimer <= 0) {
            this.gear = 1;
            this.autoShiftTimer = 0.22;
            this.cb.onGearShift();
          }
        } else {
          effectiveThrottle = input.brake;
          effectiveBrake = 0;
          // Released S while nearly stopped -> disengage reverse cleanly to avoid creeping!
          if (input.brake < 0.05 && planarSpeed < 0.45) {
            this.gear = 0;
          }
        }
      } else {
        if (input.brake > 0.1 && (fwdSpeed > 0.6 || planarSpeed > 1.6)) {
          // Moving forward or sliding sideways & pressing S -> pure braking first!
          effectiveThrottle = 0;
          effectiveBrake = input.brake;
        } else if (this.gear === 0 && input.throttle > 0.12) {
          this.gear = 1;
          this.cb.onGearShift();
        } else if (this.gear === 0 && input.brake > 0.12 && fwdSpeed <= 0.6 && planarSpeed < 1.4 && this.autoShiftTimer <= 0) {
          this.gear = -1;
          effectiveThrottle = input.brake;
          effectiveBrake = 0;
          this.autoShiftTimer = 0.22;
          this.cb.onGearShift();
        } else if (input.brake > 0.2 && fwdSpeed <= 0.5 && planarSpeed < 1.4 && this.gear > 0 && this.autoShiftTimer <= 0) {
          this.gear = -1;
          effectiveThrottle = input.brake;
          effectiveBrake = 0;
          this.autoShiftTimer = 0.28;
          this.cb.onGearShift();
        } else if (this.autoShiftTimer <= 0 && this.gear >= 1) {
          const maxGear = this.getMaxForwardGear();
          if (this.gear > maxGear) this.gear = maxGear;
          // Считаем реальную скорость авто относительно передаточного числа,
          // чтобы АКПП НЕ щёлкала на 2-ю и 3-ю передачи при пробуксовке на 7 км/ч!
          const curTotalRatio = Math.max(
            0.1,
            Math.abs(
              this.spec.gearRatios[this.gear] *
                effFinalDrive *
                (this.lowRange ? this.spec.lowRangeRatio : 1)
            )
          );
          const gearMaxRoadSpeed =
            (((effRedline * Math.PI * 2) / 60) / curTotalRatio) *
            this.spec.wheelRadius;
          const roadRpm =
            (absSpeed / this.spec.wheelRadius) * curTotalRatio * (60 / (Math.PI * 2));

          const canUpshift =
            this.gear < maxGear &&
            effectiveThrottle > 0.12 &&
            this.rpm > effRedline * 0.84 &&
            roadRpm > effRedline * 0.7 &&
            absSpeed > gearMaxRoadSpeed * 0.66 &&
            this.maxSlip < 0.75;

          if (canUpshift) {
            this.gear++;
            this.shiftKick = 1.0;
            this.autoShiftTimer = 0.36;
            this.cb.onGearShift();
          } else if (
            (roadRpm < effRedline * 0.35 || absSpeed < 2.2) &&
            this.gear > 1
          ) {
            this.gear--;
            this.autoShiftTimer = 0.28;
            this.cb.onGearShift();
          }
        }
      }
    }

    // 4. Сцепление, реальные обороты двигателя и момент на колёсах
    const maxGearNow = this.getMaxForwardGear();
    const clampedGear = Math.min(this.gear, maxGearNow);
    const gearRatio =
      clampedGear === 0
        ? 0
        : clampedGear === -1
        ? this.spec.gearRatios[0]
        : this.spec.gearRatios[clampedGear] ?? 0;
    const totalRatio =
      gearRatio * effFinalDrive * (this.lowRange ? this.spec.lowRangeRatio : 1);

    // Средняя угловая скорость ведущих колёс (определяет честную связь RPM с пробуксовкой!)
    let drivenOmegaSum = 0;
    let drivenCount = 0;
    for (let i = 0; i < 4; i++) {
      const isDriven = this.spec.isAwd || (this.spec.isFwd ? i < 2 : i >= 2);
      if (isDriven) {
        drivenOmegaSum += Math.abs(this.wheels[i].omega);
        drivenCount++;
      }
    }
    const avgDrivenOmega = drivenCount > 0 ? drivenOmegaSum / drivenCount : 0;
    const coupledRpm = Math.abs(avgDrivenOmega * totalRatio) * (60 / (Math.PI * 2));

    let clutchPedal = isAuto || input.autoClutchAssist ? 0 : input.clutch;
    const launchRpm = Math.min(2000, effRedline * 0.36);
    if (isAuto || input.autoClutchAssist) {
      if (this.shiftCooldown > 0) {
        clutchPedal = 0.92;
      } else if (this.gear !== 0 && Math.abs(this.gear) === 1 && coupledRpm < launchRpm) {
        // Короткая мягкая пробуксовка сцепления только на старте (передаёт 82–100% момента, не душит разгон).
        // При отпущенном газе держим сцепление замкнутым почти до холостых, чтобы торможение двигателем не пропадало.
        if (effectiveThrottle > 0.05) {
          clutchPedal = Math.max(0, (1 - coupledRpm / launchRpm) * 0.18);
        } else {
          const freewheelRpm = Math.max(this.spec.idleRpm * 1.1, 900);
          clutchPedal = coupledRpm < freewheelRpm ? 0.9 : 0;
        }
      }
    }
    this.clutchEff = clutchPedal;

    const hasTurbo = this.owned.upgrades.turbo || tuning.engineStage === 'turbo_sport';
    const rpmNorm = THREE.MathUtils.clamp(this.rpm / effRedline, 0, 1.08);
    let baseCurve: number;
    if (this.spec.isDiesel) {
      baseCurve = 0.72 + 0.28 * Math.sin(Math.min(1, rpmNorm * 1.3) * Math.PI * 0.72);
    } else {
      // Пик момента ~58% отсечки (~3480 об/мин для ВАЗ-2105), ~0.85 у 5600 об/мин (~64 л.с.)
      const dist = rpmNorm - 0.58;
      baseCurve = rpmNorm <= 0.58
        ? 1.0 - 1.55 * dist * dist
        : 1.0 - 1.25 * dist * dist;
      baseCurve = Math.max(0.55, baseCurve);
    }

    // Жёсткая мягкая отсечка на красной зоне — не даёт бесконечно крутить колёса на льду/снегу
    let revLimiter = 1.0;
    if (this.rpm >= effRedline * 1.02) {
      revLimiter = 0.08;
    } else if (this.rpm >= effRedline * 0.985) {
      const t = (this.rpm - effRedline * 0.985) / (effRedline * 0.035);
      revLimiter = 1.0 - 0.92 * t;
    }

    if (this.engineRunning) {
      const turboSpoolRpm = this.spec.isDiesel
        ? Math.min(1150, effRedline * 0.45)
        : Math.min(1800, effRedline * 0.35);
      const boostTarget =
        hasTurbo && effectiveThrottle > 0.2 && this.rpm > turboSpoolRpm
          ? THREE.MathUtils.clamp(
              ((this.rpm - turboSpoolRpm) / Math.max(400, effRedline - turboSpoolRpm)) * effectiveThrottle * 1.2,
              0,
              1.2
            )
          : 0;
      this.turboBoost = THREE.MathUtils.lerp(
        this.turboBoost,
        boostTarget,
        1 - Math.exp(-(boostTarget > this.turboBoost ? 4.2 : 7.5) * dt)
      );

      if (this.gear === 0 || clutchPedal > 0.85 || this.shiftCooldown > 0) {
        const freeTarget =
          this.spec.idleRpm + effectiveThrottle * (effRedline - this.spec.idleRpm + 80);
        this.rpm = THREE.MathUtils.lerp(this.rpm, freeTarget, 1 - Math.exp(-9.0 * dt));
      } else {
        // На трогании с места обороты выходят в рабочую зону, дальше жёстко связаны с колесом
        const launchFloorRpm = Math.min(2200, effRedline * 0.38);
        const launchBonus = Math.min(1400, (effRedline - this.spec.idleRpm) * 0.3);
        const launchBlend =
          Math.abs(this.gear) === 1 && effectiveThrottle > 0.05
            ? Math.max(0, 1 - coupledRpm / launchFloorRpm)
            : 0;
        const launchFloor = this.spec.idleRpm + effectiveThrottle * launchBonus * launchBlend;
        const targetCoupled = Math.max(this.spec.idleRpm * 0.95, coupledRpm, launchFloor);
        this.rpm = THREE.MathUtils.lerp(
          this.rpm,
          Math.min(effRedline * 1.03, targetCoupled),
          1 - Math.exp(-18.0 * dt)
        );
      }
    } else {
      this.rpm = THREE.MathUtils.lerp(this.rpm, 0, 1 - Math.exp(-5 * dt));
      this.turboBoost = 0;
    }

    // Реальный КПД трансмиссии (~84% с учётом потерь в КПП и редукторе заднего моста)
    const drivetrainEfficiency = this.spec.isAwd ? 0.8 : 0.84;
    const boostMult = this.owned.upgrades.turbo && tuning.engineStage !== 'turbo_sport' ? 1 + this.turboBoost * 0.36 : 1.0;
    const engineTorque = this.engineRunning
      ? this.spec.peakTorqueNm *
        stageOpt.torqueMult *
        bonus.torqueMult *
        baseCurve *
        boostMult *
        revLimiter *
        effectiveThrottle *
        engineHealthMult
      : 0;
    const clutchEngage = 1 - Math.min(1, clutchPedal);
    const totalWheelTorque =
      this.gear !== 0 && this.shiftCooldown <= 0
        ? engineTorque * totalRatio * clutchEngage * drivetrainEfficiency
        : 0;

    // Reset force & torque accumulators
    _forceSum.set(0, -totalMass * 9.81, 0);
    _torqueSum.set(0, 0, 0);

    // Момент от смещённого груза на сиденьях/в багажнике/на крыше (реально наклоняет подвеску!)
    if (cargoMass > 0) {
      for (let i = 0; i < this.rackCargo.length; i++) {
        const item = this.rackCargo[i];
        if (!item.attached || item.zone === 'trailer') continue;
        const mount = getCargoZoneLocalOffset(
          this.spec,
          item.zone,
          item.slotIndex,
          this.owned.upgrades.roofbox
        );
        _v.set(mount.x, 0, mount.z).applyQuaternion(this.quat);
        _tmpTorque.set(0, -item.massKg * 9.81, 0);
        _tmpTorque.crossVectors(_v, _tmpTorque);
        _torqueSum.addScaledVector(_tmpTorque, 0.85);
      }
    }

    const liftBonus = (this.owned.upgrades.lift ? 0.06 : 0) + tuning.rideHeightCm * 0.01;
    const restLen = Math.max(0.22, this.spec.suspensionRest + liftBonus);
    const chainMult = this.chainsEquipped ? 1.32 : 1.0;
    const liftGripBonus = this.owned.upgrades.lift ? 1.08 : 1.0;
    const studsBonus = this.owned.upgrades.studs ? 1.42 : 1.0;

    // 5. Evaluate 4 suspension struts & tire contact patches
    let groundedCount = 0;
    let snowDepthSum = 0;
    let maxSlipNow = 0;
    const surfCounts: Record<SurfaceType, number> = {
      asphalt: 0,
      packed_snow: 0,
      deep_snow: 0,
      ice: 0,
      gravel: 0,
    };

    const wheelInertia = THREE.MathUtils.clamp(
      this.spec.massKg * this.spec.wheelRadius * this.spec.wheelRadius * 0.012,
      1.1,
      4.8
    );

    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const prevComp = w.compression;
      // Геометрия Аккермана: внутреннее переднее колесо поворачивает чуть круче внешнего
      if (w.isFront) {
        const absSteer = Math.abs(this.steerCurrent);
        if (absSteer > 0.005) {
          const turnSign = Math.sign(this.steerCurrent);
          const turnRadius = this.spec.wheelBase / Math.tan(absSteer);
          const halfT = this.spec.trackWidth * 0.5;
          const isInner = (turnSign > 0 && w.isLeft) || (turnSign < 0 && !w.isLeft);
          const effR = Math.max(0.9, isInner ? turnRadius - halfT : turnRadius + halfT);
          w.steerAngle = turnSign * Math.atan(this.spec.wheelBase / effR);
        } else {
          w.steerAngle = 0;
        }
      } else {
        w.steerAngle = 0;
      }

      // Точка крепления стойки в мировом пространстве
      const attachLocalY = restLen - 0.14;
      _r.set(w.localX, attachLocalY, w.localZ).applyQuaternion(this.quat);
      const attachX = this.pos.x + _r.x;
      const attachY = this.pos.y + _r.y;
      const attachZ = this.pos.z + _r.z;

      const groundY = this.world.sampleHeight(attachX, attachZ);
      const surfInfo = this.world.sampleSurface(attachX, attachZ);
      w.surface = surfInfo.surface;
      w.snowDepth = surfInfo.snowDepth;
      surfCounts[surfInfo.surface]++;

      // Просадка колеса в мягком снегу
      const sinkDepth =
        surfInfo.surface === 'deep_snow'
          ? surfInfo.snowDepth * 0.15 * (this.owned.upgrades.lift ? 0.72 : 1.0)
          : surfInfo.surface === 'packed_snow'
          ? 0.03
          : 0;
      const effGroundY = groundY - sinkDepth;

      this.world.sampleNormal(attachX, attachZ, _normObj);
      _contactN.set(_normObj.x, _normObj.y, _normObj.z).normalize();
      const alignDot = _contactN.dot(_carUp);

      // Колёса работают только когда стойка действительно смотрит в грунт (на крыше/боку колёса не толкают!)
      const distToGround =
        _carUp.y > 0.15 && alignDot > 0.1
          ? (attachY - effGroundY) / Math.max(0.25, alignDot)
          : Infinity;
      const maxLen = restLen + this.spec.wheelRadius;

      const isDriven = this.spec.isAwd || (this.spec.isFwd ? w.isFront : !w.isFront);
      let torqueShare = 0;
      if (this.spec.isAwd) {
        torqueShare = this.diffLock ? 0.25 : w.isFront ? 0.2 : 0.3;
      } else if (this.spec.isFwd) {
        if (!w.isFront) {
          torqueShare = 0;
        } else if (diffOpt.id === 'welded' || diffOpt.id === 'lsd') {
          torqueShare = 0.5;
        } else {
          const turnSign = Math.sign(this.steerCurrent);
          const isInner = (turnSign > 0 && w.isLeft) || (turnSign < 0 && !w.isLeft);
          torqueShare = Math.abs(this.steerCurrent) > 0.08 ? (isInner ? 0.44 : 0.56) : 0.5;
        }
      } else {
        if (w.isFront) {
          torqueShare = 0;
        } else if (diffOpt.id === 'welded') {
          // Заварка: жёсткий момент 50/50 на оба задних колеса (провоцирует боковой срыв на газе в повороте)
          torqueShare = 0.5;
        } else if (diffOpt.id === 'lsd') {
          torqueShare = 0.5;
        } else {
          // Свободный дифференциал чуть разгружает внутреннее буксующее колесо
          const turnSign = Math.sign(this.steerCurrent);
          const isInner = (turnSign > 0 && w.isLeft) || (turnSign < 0 && !w.isLeft);
          torqueShare = Math.abs(this.steerCurrent) > 0.08 ? (isInner ? 0.44 : 0.56) : 0.5;
        }
      }
      const wheelDriveTorque = totalWheelTorque * torqueShare;

      if (distToGround < maxLen) {
        const wasGrounded = w.grounded;
        w.grounded = true;
        groundedCount++;
        snowDepthSum += surfInfo.snowDepth;

        const springLen = THREE.MathUtils.clamp(
          distToGround - this.spec.wheelRadius,
          restLen - this.spec.suspensionTravel,
          restLen
        );
        w.springLength = springLen;
        const comp = THREE.MathUtils.clamp(
          (restLen - springLen) / this.spec.suspensionTravel,
          0,
          1.1
        );
        w.compression = comp;

        // На первом кадре приземления берём реальную скорость удара колеса о грунт,
        // иначе (comp - 0) / dt даёт огромный ложный пик и машина смешно подпрыгивает!
        _velAtWheel.crossVectors(this.angVel, _r).add(this.vel);
        const normalVel = _velAtWheel.dot(_contactN);
        const rawCompVel = wasGrounded
          ? (comp - prevComp) / dt
          : -normalVel / Math.max(0.08, this.spec.suspensionTravel);
        const compVel = THREE.MathUtils.clamp(rawCompVel, -6.5, 6.5);

        // Гарантированный минимум демпфирования относительно критического для любой машины
        const cCrit = 2 * Math.sqrt(effSpringStiffness * (totalMass * 0.25));
        const effCompDamp =
          Math.max(this.spec.compressionDamping, cCrit * 0.65) * suspDampHealth * bonus.suspDampMult;
        const effRebDamp =
          Math.max(this.spec.reboundDamping, cCrit * 0.92) * suspDampHealth * bonus.suspDampMult;
        const damp = compVel >= 0 ? effCompDamp : effRebDamp;

        // Мягкий энергопоглощающий отбойник: гасит пробой, но НЕ пружинит машину обратно в воздух
        const bumpStop =
          comp > 0.85 && compVel >= -0.25 ? (comp - 0.85) * 9500 : 0;
        const springF =
          comp * this.spec.suspensionTravel * effSpringStiffness +
          compVel * this.spec.suspensionTravel * damp +
          bumpStop;
        const normalLoad = Math.max(0, Math.min(totalMass * 6.5, springF));
        w.loadN = normalLoad;

        w.contactPoint.set(attachX, effGroundY, attachZ);

        // Честная нормаль рельефа без искусственного смешивания с вектором крыши
        const fxN = _contactN.x * normalLoad;
        const fyN = _contactN.y * normalLoad;
        const fzN = _contactN.z * normalLoad;
        _forceSum.x += fxN;
        _forceSum.y += fyN;
        _forceSum.z += fzN;

        _tmpTorque.crossVectors(_r, _contactN).multiplyScalar(normalLoad);
        _torqueSum.add(_tmpTorque);

        // Базис колеса на плоскости склона
        _wFwd.copy(_fwd).applyAxisAngle(_carUp, w.steerAngle);
        const fwdDotN = _wFwd.dot(_contactN);
        _wFwd.addScaledVector(_contactN, -fwdDotN).normalize();
        _wRight.crossVectors(_contactN, _wFwd).normalize();

        // Скорость в пятне контакта берётся на том же плече ниже ЦТ, куда прикладывается сила шины.
        // Иначе при выборке на верхней опоре (+attachLocalY) крен вызывает силу с обратным знаком момента
        // и запускает незатухающую раскачку (вплоть до отрыва борта и 4671 Н / air).
        const contactArmY = -(effCgHeight + weightedCgShift * 0.00095) * (0.94 + comp * 0.1);
        _contactR.set(_r.x, contactArmY, _r.z);
        _velAtWheel.crossVectors(this.angVel, _contactR).add(this.vel);
        const vLong = _velAtWheel.dot(_wFwd);
        const vLat = _velAtWheel.dot(_wRight);

        // Коэффициент сцепления поверхности (учитывает состав резины, шипы, цепи, развал, давление и сезон)
        const sPhys = SURFACE_PHYSICS[surfInfo.surface];
        const tireSurfaceMult =
          surfInfo.surface === 'asphalt'
            ? tireOpt.asphaltMult
            : surfInfo.surface === 'ice'
            ? tireOpt.iceMult
            : surfInfo.surface === 'gravel'
            ? tireOpt.gravelMult
            : tireOpt.snowMult;
        const absCamber = Math.abs(w.isFront ? tuning.frontCamberDeg : tuning.rearCamberDeg);
        const camberLatBonus = 1 + Math.min(absCamber, 4.5) * 0.022 - Math.max(0, absCamber - 5.5) * 0.025;
        let surfMu =
          sPhys.mu *
          this.spec.baseGrip *
          liftGripBonus *
          seasonGripMult *
          tireSurfaceMult *
          bonus.gripMult;
        if (surfInfo.surface === 'ice') {
          surfMu *= chainMult * studsBonus * (season === 'autumn' ? 1.65 : season === 'thaw' ? 0.88 : 1.0);
        } else if (surfInfo.surface === 'deep_snow') {
          surfMu *= chainMult * (this.lowTirePressure ? 1.18 : 1.0);
        } else if (this.chainsEquipped) {
          surfMu *= 1.08;
        }
        const maxGrip = normalLoad * surfMu * tireGripHealth;

        // Тормозной момент (ABS только сглаживает блокировку на скорости)
        const isRearHandbrake = input.handbrake && !w.isFront;
        const absPulse =
          effectiveBrake > 0.45 && absSpeed > 4.0 && !isRearHandbrake
            ? 0.9 + 0.1 * Math.sin(performance.now() * 0.04 + i * 1.4)
            : 1.0;
        const axleShare = w.isFront ? effBrakeBias * 0.5 : (1 - effBrakeBias) * 0.5;
        const brakeForceMax =
          (isRearHandbrake
            ? this.spec.brakeForceN * 0.42
            : effectiveBrake * this.spec.brakeForceN * axleShare * absPulse) *
          brakeHealthMult *
          bonus.brakeMult;
        const brakeTorqueMax = brakeForceMax * this.spec.wheelRadius;

        // Торможение двигателем при отпущенном газе: масштабируется по массе, передаче, оборотам и типу мотора
        let engineBrakeTorque = 0;
        if (isDriven && effectiveThrottle < 0.05 && this.gear !== 0 && clutchPedal < 0.65) {
          const rpmFrac = THREE.MathUtils.clamp(
            (this.rpm - this.spec.idleRpm * 0.7) / Math.max(1000, effRedline - this.spec.idleRpm),
            0.22,
            1.2
          );
          const gearFactor = THREE.MathUtils.clamp(0.42 + Math.abs(totalRatio) * 0.072, 0.52, 1.48);
          const drivenWheels = this.spec.isAwd ? 4 : 2;
          const baseEngDecel = this.spec.isDiesel ? 1.95 : 1.6;
          const totalEngBrakeForce =
            totalMass *
            baseEngDecel *
            (0.65 + 0.55 * rpmFrac) *
            gearFactor *
            (this.lowRange ? 1.55 : 1.0);
          const wheelGroundSpd = Math.abs(w.omega * this.spec.wheelRadius);
          const speedRamp = THREE.MathUtils.clamp(wheelGroundSpd / 0.85, 0, 1);
          const perWheelForce = (totalEngBrakeForce / drivenWheels) * (1 - clutchPedal) * speedRamp;
          engineBrakeTorque = perWheelForce * this.spec.wheelRadius * Math.sign(w.omega);
        }

        // Реальное продольное скольжение от инерции вращения колеса (slipRatio)
        const R = this.spec.wheelRadius;
        const wheelSpeed = w.omega * R;
        const groundOmega = vLong / R;
        const slipDenom = Math.max(Math.abs(vLong), Math.abs(wheelSpeed), 1.4);
        let rawSlipRatio = THREE.MathUtils.clamp((wheelSpeed - vLong) / slipDenom, -2.5, 2.5);

        // Поперечная сила (реалистично разный увод и срыв на льду vs асфальте!)
        const slipAngle = Math.atan2(vLat, Math.abs(vLong) + 0.75);
        const handbrakeLatKill = isRearHandbrake ? 0.16 : 1.0;
        const weldedDriftEase =
          !w.isFront && diffOpt.id === 'welded' && effectiveThrottle > 0.35 && Math.abs(this.steerCurrent) > 0.06
            ? 0.78
            : !w.isFront && diffOpt.id === 'lsd' && effectiveThrottle > 0.55 && Math.abs(this.steerCurrent) > 0.1
            ? 0.9
            : 1.0;
        const latCurve = evalLatSlipCurve(Math.abs(slipAngle), surfInfo.surface, tireOpt.stiffMult);
        let fLat =
          -latCurve *
          Math.sign(slipAngle) *
          maxGrip *
          camberLatBonus *
          handbrakeLatKill *
          weldedDriftEase;

        // Доступный продольный запас сцепления с учётом бокового увода
        const availLong = Math.sqrt(Math.max(0, maxGrip * maxGrip - fLat * fLat));
        const netWheelTorque = wheelDriveTorque - engineBrakeTorque;
        const demandLong = netWheelTorque / R;
        const isStaticDriveGrip =
          brakeTorqueMax < 1 &&
          Math.abs(netWheelTorque) >= 1 &&
          Math.abs(rawSlipRatio) <= 0.14 &&
          Math.abs(demandLong) <= availLong &&
          (Math.abs(wheelDriveTorque) < 1 || Math.sign(demandLong) * (vLong - wheelSpeed) >= -0.05);

        let fLong = 0;
        if (isStaticDriveGrip) {
          // Чистое сцепление: момент тяги или торможения двигателем передаётся в грунт напрямую без обнуления
          fLong = demandLong;
          const staticSlip =
            maxGrip > 1 ? Math.sign(demandLong) * (Math.abs(demandLong) / maxGrip) * 0.08 : 0;
          rawSlipRatio = staticSlip;
          w.omega = groundOmega + (staticSlip * slipDenom) / R;
        } else {
          const longCurve = evalLongSlipCurve(Math.abs(rawSlipRatio));
          fLong = Math.sign(rawSlipRatio) * maxGrip * longCurve;
          // При очень малых скоростях на тормозе/ручнике гасим ползание на уклонах
          const nearlyStopped = Math.abs(vLong) < 0.55 && Math.abs(wheelDriveTorque) < 12;
          if (nearlyStopped && brakeTorqueMax > 0) {
            fLong = -Math.sign(vLong) * Math.min(maxGrip, Math.abs(vLong) * totalMass * 6);
          }

          // Строгий круг сцепления (без искусственного раздувания передней оси > maxGrip!)
          const fMag = Math.hypot(fLong, fLat);
          if (fMag > maxGrip && fMag > 0.0001) {
            const scale = maxGrip / fMag;
            fLong *= scale;
            fLat *= scale;
          }

          // Интегрируем угловую скорость колеса от реального момента двигателя, реакции дороги и тормозов
          const tireReactionTorque = fLong * R;
          const netTorque = wheelDriveTorque - tireReactionTorque - engineBrakeTorque;
          const rawOmegaNext = w.omega + (netTorque / wheelInertia) * dt;
          const errBefore = w.omega - groundOmega;
          const errAfter = rawOmegaNext - groundOmega;

          // Защита от высокочастотной дрожи колеса на низкой скорости и при чистом сцеплении
          if (Math.abs(wheelDriveTorque) < Math.abs(tireReactionTorque) && errBefore * errAfter < 0) {
            w.omega = groundOmega;
            if (Math.abs(brakeTorqueMax) < 1) {
              const targetLong = Math.abs(netWheelTorque) >= 1 ? demandLong : 0;
              fLong = THREE.MathUtils.clamp(targetLong, -availLong, availLong);
            }
          } else {
            w.omega = rawOmegaNext;
          }

          // Применение тормозов с точным захватом в ноль (колесо блокируется без осцилляций)
          if (brakeTorqueMax > 0) {
            const brakeDelta = (brakeTorqueMax / wheelInertia) * dt;
            if (Math.abs(w.omega) <= brakeDelta) {
              w.omega = 0;
            } else {
              w.omega -= Math.sign(w.omega) * brakeDelta;
            }
          }
        }

        // Сопротивление качению колеса
        const tireResist =
          this.lowTirePressure && (surfInfo.surface === 'gravel' || surfInfo.surface === 'packed_snow')
            ? 1.12
            : 1.0;
        const rrSpeedRamp = Math.sign(vLong) * Math.min(Math.abs(vLong), 1.2) / 1.2;
        const fRoll = -rrSpeedRamp * normalLoad * sPhys.rollingResist * tireResist;
        // Предохранитель от ухода угловой скорости за абсурдные обороты
        const maxOmega = Math.abs(totalRatio) > 0.1
          ? ((effRedline * 1.08) * (Math.PI * 2) / 60) / Math.abs(totalRatio)
          : 220;
        const omegaCap = isDriven && this.gear !== 0 ? Math.max(maxOmega, Math.abs(groundOmega) + 20) : 220;
        w.omega = THREE.MathUtils.clamp(w.omega, -omegaCap, omegaCap);

        w.spinAngle += w.omega * dt;
        w.slipRatio = rawSlipRatio;
        w.slipAngle = slipAngle;
        w.slipMag = THREE.MathUtils.clamp(Math.abs(rawSlipRatio) + Math.abs(slipAngle) * 0.9, 0, 1.8);
        if (w.slipMag > maxSlipNow) maxSlipNow = w.slipMag;

        // Силы сцепления + сопротивление качению прикладываются в точке контакта с реальным плечом ЦТ
        const totalFLong = fLong + fRoll;
        _forceSum.addScaledVector(_wFwd, totalFLong);
        _forceSum.addScaledVector(_wRight, fLat);

        // Полноценное плечо ЦТ (совпадает с _contactR для выборки скорости в пятне контакта)
        _v.set(
          _wFwd.x * totalFLong + _wRight.x * fLat,
          _wFwd.y * totalFLong + _wRight.y * fLat,
          _wFwd.z * totalFLong + _wRight.z * fLat
        );
        _tmpTorque.copy(_contactR).cross(_v);
        _torqueSum.add(_tmpTorque);
      } else {
        w.grounded = false;
        w.compression = 0;
        w.springLength = restLen;
        w.loadN = 0;
        // В воздухе ведущие колёса свободно раскручиваются от двигателя, тормоза их останавливают
        if (wheelDriveTorque !== 0) {
          w.omega += (wheelDriveTorque / wheelInertia) * dt;
        }
        const isRearHandbrakeAir = input.handbrake && !w.isFront;
        const airBrake = isRearHandbrakeAir
          ? this.spec.brakeForceN * 0.42 * this.spec.wheelRadius
          : effectiveBrake * this.spec.brakeForceN * 0.25 * this.spec.wheelRadius;
        if (airBrake > 0) {
          const bDelta = (airBrake / wheelInertia) * dt;
          w.omega = Math.abs(w.omega) <= bDelta ? 0 : w.omega - Math.sign(w.omega) * bDelta;
        } else {
          w.omega *= Math.exp(-0.35 * dt);
        }
        const maxAirOmega = 160;
        w.omega = THREE.MathUtils.clamp(w.omega, -maxAirOmega, maxAirOmega);
        w.slipRatio = 0;
        w.slipAngle = 0;
        w.slipMag = 0;
        w.spinAngle += w.omega * dt;
      }
    }

    // 6. Anti-roll bars (front & rear) for realistic body roll
    const applyAntiRoll = (iL: number, iR: number) => {
      const wL = this.wheels[iL];
      const wR = this.wheels[iR];
      if (!wL.grounded && !wR.grounded) return;
      // Add restoring roll torque around forward axis
      _torqueSum.addScaledVector(
        _fwd,
        -(wL.compression - wR.compression) * effAntiRoll * 0.9
      );
    };
    applyAntiRoll(0, 1);
    applyAntiRoll(2, 3);

    // 7. Dominant surface, snow coat accumulation & belly drag
    let bestSurf: SurfaceType = 'gravel';
    let bestCount = surfCounts.gravel;
    if (surfCounts.asphalt > bestCount) {
      bestCount = surfCounts.asphalt;
      bestSurf = 'asphalt';
    }
    if (surfCounts.packed_snow > bestCount) {
      bestCount = surfCounts.packed_snow;
      bestSurf = 'packed_snow';
    }
    if (surfCounts.deep_snow > bestCount) {
      bestCount = surfCounts.deep_snow;
      bestSurf = 'deep_snow';
    }
    if (surfCounts.ice > bestCount) {
      bestCount = surfCounts.ice;
      bestSurf = 'ice';
    }
    this.dominantSurface = bestSurf;
    this.dominantSnowDepth = groundedCount > 0 ? snowDepthSum / groundedCount : 0;
    this.maxSlip = maxSlipNow;

    // Snow/mud accumulation on body
    if (groundedCount > 0 && absSpeed > 1.5 && this.dominantSurface === 'deep_snow') {
      this.owned.snowCoat = Math.min(1, this.owned.snowCoat + dt * 0.015 * absSpeed * 0.15);
    }

    // Deep snow viscous drag against bumper/belly (low tire pressure helps float over snow!)
    const pressureDragMult = this.lowTirePressure ? 0.62 : 1.0;
    const deepDrag =
      this.dominantSurface === 'deep_snow'
        ? SURFACE_PHYSICS.deep_snow.dragFactor *
          0.48 *
          this.dominantSnowDepth *
          (this.owned.upgrades.lift ? 0.5 : 1.0) *
          pressureDragMult
        : 0;
    this.boggedFactor = THREE.MathUtils.clamp(
      deepDrag * (absSpeed < 6 ? 1.15 : 0.65) * (this.chainsEquipped ? 0.6 : 1.0),
      0,
      1
    );

    // Динамические придорожные события (ветки, поваленные деревья)
    const roadEv = this.world.getRoadEventAt(this.pos.x, this.pos.z);
    this.activeEventLabel = roadEv ? roadEv.label : null;
    if (
      (roadEv?.kind === 'branches' || roadEv?.kind === 'fallen_tree') &&
      absSpeed > 1.0 &&
      this.lastBranchEventId !== roadEv.id
    ) {
      this.lastBranchEventId = roadEv.id;
      this.angVel.x += (Math.random() - 0.5) * 0.35;
      this.vel.y += 0.42;
      this.cb.onBranchSnap?.();
    } else if (!roadEv) {
      this.lastBranchEventId = -1;
    }

    // Честное аэродинамическое сопротивление (0.5 * rho * Cd * A * v^2) и сопротивление сугробов
    // без фейкового прижима и без искусственного демпфирования по Y
    const aeroDrag =
      this.spec.aeroDragCoeff +
      (this.chainsEquipped ? 0.03 : 0) +
      (this.trailerAttached ? 0.16 : 0);
    const speed3D = this.vel.length();
    const dragScalar = aeroDrag * speed3D + deepDrag * 24 * seasonDragMult;
    _forceSum.x -= this.vel.x * dragScalar;
    _forceSum.y -= this.vel.y * (aeroDrag * speed3D);
    _forceSum.z -= this.vel.z * dragScalar;

    // Расход топлива, пробег и постепенный износ узлов (шаг 17)
    const distKm = (planarSpeed * dt) / 1000;
    if (distKm > 0.00001) {
      this.owned.odometerKm = Math.min(10_000_000, this.owned.odometerKm + distKm);
    }
    if (this.engineRunning) {
      const massRatio = Math.max(0.7, totalMass / 1200);
      const idleLps = (this.spec.isDiesel ? 0.00038 : 0.00028) * Math.sqrt(massRatio);
      const rpmFrac = Math.min(1.1, this.rpm / Math.max(1000, effRedline));
      const baseLPerKm = (this.spec.isDiesel ? 0.52 : 0.36) * Math.pow(massRatio, 0.42) * stageOpt.torqueMult;
      const loadMult = 0.55 + effectiveThrottle * 0.95 + (this.lowRange ? 0.25 : 0) + (this.trailerAttached ? 0.22 : 0);
      const burnL =
        (idleLps * dt + distKm * baseLPerKm * loadMult * (0.7 + 0.5 * rpmFrac)) * bonus.fuelBurnMult;
      this.owned.fuelL = Math.max(0, this.owned.fuelL - burnL);

      // Медленный эксплуатационный износ (ощутим за несколько поездок, но не душит за 30 секунд)
      const redlineWear = rpmFrac > 0.92 ? 0.00045 * dt : 0;
      wear.engine = Math.max(0, wear.engine - (distKm * 0.0012 + redlineWear) * bonus.wearRateMult);
      if (this.owned.fuelL <= 0.001 || wear.engine <= 0.001) {
        this.owned.fuelL = Math.max(0, this.owned.fuelL);
        this.syncBreakdownState();
        this.cb.onStall();
      }
    }
    if (distKm > 0) {
      const offroadMult =
        this.dominantSurface === 'deep_snow' ? 2.4 : this.dominantSurface === 'gravel' ? 1.5 : 1.0;
      const slipWear = Math.max(0, this.maxSlip - 0.18) * 0.0028;
      const loadMult = cargoStats.overloadRatio > 1 ? 1 + (cargoStats.overloadRatio - 1) * 8 : 1;
      wear.tires = Math.max(
        0,
        wear.tires -
          distKm *
            (0.0018 + slipWear) *
            (this.dominantSurface === 'asphalt' ? 1.15 : 0.85) *
            loadMult *
            bonus.wearRateMult
      );
      wear.suspension = Math.max(
        0,
        wear.suspension - distKm * 0.0014 * offroadMult * loadMult * bonus.wearRateMult
      );
      wear.brakes = Math.max(
        0,
        wear.brakes - distKm * (0.0008 + effectiveBrake * 0.0065) * Math.sqrt(loadMult) * bonus.wearRateMult
      );
    }

    // Реальный урон от перегруза и пробоя подвески до отбойников (вплоть до разрыва шины / поломки стойки!)
    let bottomedCount = 0;
    for (let i = 0; i < 4; i++) {
      if (this.wheels[i].compression >= 0.92) bottomedCount++;
    }
    const excessLoad = Math.max(0, cargoStats.overloadRatio - 1.0);
    if (excessLoad > 0 || (bottomedCount > 0 && cargoStats.vehicleMassKg > 0)) {
      const speedFactor = 0.25 + Math.min(2.2, planarSpeed / 12);
      const bumpFactor = bottomedCount > 0 ? 1 + bottomedCount * 0.65 : 1;
      const overloadRate = (excessLoad * excessLoad * 0.09 + (excessLoad > 0 ? 0.015 : 0) + (bottomedCount >= 2 ? 0.012 : 0)) * speedFactor * bumpFactor;
      const wasBroken = this.isBrokenDown;
      wear.tires = Math.max(0, wear.tires - overloadRate * dt * 1.15);
      wear.suspension = Math.max(0, wear.suspension - overloadRate * dt * 0.95);
      if (wear.tires <= 0.001 || wear.suspension <= 0.001) {
        this.syncBreakdownState();
        if (!wasBroken && this.isBrokenDown) {
          this.cb.onStall();
        }
      }
    }

    // 8. Winch cable pulling force (no fuel cost!)
    if (input.winchPull) {
      if (!this.winchActive && this.winchAnchor === null) {
        const anchor = this.findBestWinchAnchor();
        if (anchor) {
          this.winchActive = true;
          this.winchAnchor = new THREE.Vector3(
            anchor.x,
            this.world.sampleHeight(anchor.x, anchor.z) + 1.25,
            anchor.z
          );
        }
      }
      if (this.winchAnchor) {
        this.winchActive = true;
        _v.copy(this.winchAnchor).sub(this.pos);
        const dist = _v.length();
        this.winchDistance = dist;
        if (dist > 3.6 && dist < 35) {
          _v.divideScalar(dist);
          const pullN = totalMass * 8.6;
          _forceSum.addScaledVector(_v, pullN);
        } else if (dist <= 3.6) {
          this.winchActive = false;
        }
      } else {
        this.winchActive = false;
      }
    } else {
      this.winchActive = false;
      this.winchAnchor = null;
      this.winchDistance = 0;
    }

    // 9. Integrate linear & angular velocity
    this.vel.addScaledVector(_forceSum, invMass * dt);

    // Удержание на месте только при реально малой ПОЛНОЙ скорости (а не fwdSpeed ≈ 0 при дрифте 90°!)
    if (
      groundedCount >= 2 &&
      input.throttle < 0.04 &&
      input.brake < 0.04 &&
      !input.winchPull &&
      planarSpeed < 1.6
    ) {
      const stopDamp = Math.exp(-6.5 * dt);
      this.vel.x *= stopDamp;
      this.vel.z *= stopDamp;
      if (planarSpeed < 0.14) {
        this.vel.x = 0;
        this.vel.z = 0;
      }
    }

    // Convert world torque to local body space for inertia division
    _invQ.copy(this.quat).invert();
    _tmpTorque.copy(_torqueSum).applyQuaternion(_invQ);
    _tmpTorque.x /= inertiaPitch;
    _tmpTorque.y /= inertiaYaw;
    _tmpTorque.z /= inertiaRoll;
    _tmpTorque.applyQuaternion(this.quat);
    this.angVel.addScaledVector(_tmpTorque, dt);

    // Lighter yaw damping while sliding so power drifts carry cleanly around corners!
    const isSliding = maxSlipNow > 0.32 || Math.abs(this.angVel.y) > 0.65;
    const angDamp = Math.exp(
      -(groundedCount > 0 ? (isSliding ? 0.92 : 1.38) : 0.75) * dt
    );
    this.angVel.multiplyScalar(angDamp);

    const maxAng = 3.2;
    if (this.angVel.lengthSq() > maxAng * maxAng) {
      this.angVel.setLength(maxAng);
    }

    this.pos.addScaledVector(this.vel, dt);

    const angLen = this.angVel.length();
    if (angLen > 0.0001) {
      _v.copy(this.angVel).divideScalar(angLen);
      _deltaQ.setFromAxisAngle(_v, angLen * dt);
      this.quat.premultiply(_deltaQ).normalize();
    }

    // 10. Коллизия кузова, бамперов и крыши с рельефом (8 контрольных точек) — машина честно лежит на крыше/боку
    const halfW = this.spec.bodyWidth * 0.44;
    const halfL = this.spec.bodyLength * 0.45;
    const lowY = -0.05;
    const roofY = this.spec.roofRackY - 0.16;
    const roofHalfW = halfW * 0.82;
    const roofHalfL = halfL * 0.56;
    _bodyCorners[0][0] = -halfW;     _bodyCorners[0][1] = lowY;  _bodyCorners[0][2] =  halfL;
    _bodyCorners[1][0] =  halfW;     _bodyCorners[1][1] = lowY;  _bodyCorners[1][2] =  halfL;
    _bodyCorners[2][0] = -halfW;     _bodyCorners[2][1] = lowY;  _bodyCorners[2][2] = -halfL;
    _bodyCorners[3][0] =  halfW;     _bodyCorners[3][1] = lowY;  _bodyCorners[3][2] = -halfL;
    _bodyCorners[4][0] = -roofHalfW; _bodyCorners[4][1] = roofY; _bodyCorners[4][2] =  roofHalfL;
    _bodyCorners[5][0] =  roofHalfW; _bodyCorners[5][1] = roofY; _bodyCorners[5][2] =  roofHalfL;
    _bodyCorners[6][0] = -roofHalfW; _bodyCorners[6][1] = roofY; _bodyCorners[6][2] = -roofHalfL;
    _bodyCorners[7][0] =  roofHalfW; _bodyCorners[7][1] = roofY; _bodyCorners[7][2] = -roofHalfL;

    _invQ.copy(this.quat).invert();
    let maxBodyImpact = 0;
    for (let ci = 0; ci < 8; ci++) {
      const c = _bodyCorners[ci];
      _contactR.set(c[0], c[1], c[2]).applyQuaternion(this.quat);
      const wx = this.pos.x + _contactR.x;
      const wy = this.pos.y + _contactR.y;
      const wz = this.pos.z + _contactR.z;
      const gy = this.world.sampleHeight(wx, wz);
      const pen = gy - wy;
      if (pen > 0) {
        this.world.sampleNormal(wx, wz, _normObj);
        _contactN.set(_normObj.x, _normObj.y, _normObj.z).normalize();
        const push = Math.min(0.45, pen * 0.65);
        this.pos.addScaledVector(_contactN, push);

        _contactVel.crossVectors(this.angVel, _contactR).add(this.vel);
        const vn = _contactVel.dot(_contactN);
        if (vn < 0) {
          _rCrossN.crossVectors(_contactR, _contactN);
          _rCrossNLocal.copy(_rCrossN).applyQuaternion(_invQ);
          const denom =
            invMass +
            (_rCrossNLocal.x * _rCrossNLocal.x) / inertiaPitch +
            (_rCrossNLocal.y * _rCrossNLocal.y) / inertiaYaw +
            (_rCrossNLocal.z * _rCrossNLocal.z) / inertiaRoll;
          const restitution = -vn > 3.2 ? 0.04 : 0.0;
          const j = (-(1 + restitution) * vn) / Math.max(0.0001, denom);

          this.vel.addScaledVector(_contactN, j * invMass);
          _rCrossNLocal.x *= j / inertiaPitch;
          _rCrossNLocal.y *= j / inertiaYaw;
          _rCrossNLocal.z *= j / inertiaRoll;
          _rCrossNLocal.applyQuaternion(this.quat);
          this.angVel.add(_rCrossNLocal);

          // Трение скольжения кузова/крыши о снег и грунт
          _tangent.copy(_contactVel).addScaledVector(_contactN, -vn);
          const tLen = _tangent.length();
          if (tLen > 0.01) {
            _tangent.divideScalar(tLen);
            const jt = Math.min(j * 0.55, tLen / Math.max(0.0001, denom));
            this.vel.addScaledVector(_tangent, -jt * invMass);
            _rCrossN.crossVectors(_contactR, _tangent);
            _rCrossNLocal.copy(_rCrossN).applyQuaternion(_invQ);
            _rCrossNLocal.x *= -jt / inertiaPitch;
            _rCrossNLocal.y *= -jt / inertiaYaw;
            _rCrossNLocal.z *= -jt / inertiaRoll;
            _rCrossNLocal.applyQuaternion(this.quat);
            this.angVel.add(_rCrossNLocal);
          }

          if (-vn > maxBodyImpact) maxBodyImpact = -vn;
        }
      }
    }
    if (maxBodyImpact > 4.2 && this.lastImpactCooldown <= 0) {
      this.registerImpact(Math.min(1, maxBodyImpact * 0.1), new THREE.Vector3(0, 0.4, 0), false);
    }

    // Резервная проверка центра днища, чтобы кузов ни при каких условиях не провалился под землю
    const centerGround = this.world.sampleHeight(this.pos.x, this.pos.z);
    const minBodyY = centerGround + 0.14;
    if (this.pos.y < minBodyY) {
      this.pos.y = minBodyY;
      if (this.vel.y < 0) this.vel.y *= -0.1;
    }

    // Детектор переворота (обновляем _carUp после интегрирования кватерниона)
    _carUp.set(0, 1, 0).applyQuaternion(this.quat);
    if (_carUp.y < 0.25 && absSpeed < 2.2) {
      this.flippedTimer += dt;
      if (this.flippedTimer >= 0.8) {
        this.isFlipped = true;
      }
    } else {
      this.flippedTimer = 0;
      this.isFlipped = false;
    }

    // Границы мира определяются активной реализацией (полигон 2400×2400 м или коридор ~20 км)
    this.world.clampBounds(this.pos, this.vel);

    // 11. Static object collisions (trees, rocks, buildings) via O(1) spatial hash
    this.resolveStaticCollisions();

    // 12. Нагрузка на крепления груза от крена/переворота и резких рывков/поворотов
    const accelG =
      dt > 1e-4 ? Math.hypot(this.vel.x - this.prevVel.x, this.vel.z - this.prevVel.z) / (dt * 9.81) : 0;
    this.prevVel.copy(this.vel);
    const tilt = 1 - _carUp.y;
    if (tilt > 0.26 || accelG > 1.35) {
      for (let i = 0; i < this.rackCargo.length; i++) {
        const item = this.rackCargo[i];
        if (!item.attached) continue;
        const mount = getCargoZoneLocalOffset(
          this.spec,
          item.zone,
          item.slotIndex,
          this.owned.upgrades.roofbox
        );
        let stress = 0;
        if (tilt > 0.26) stress += (tilt - 0.22) * 1.45;
        if (accelG > 1.35) stress += (accelG - 1.35) * 0.55;
        item.latchHealth -= stress * (item.fragility / mount.latchMult) * dt;
        if (item.latchHealth <= 0) {
          this.dropCargoItem(item, 0.18);
        }
      }
    }

    // 13. Физика выпавших грузов и повреждение при жёстком приземлении
    for (let i = 0; i < this.droppedCargo.length; i++) {
      const dc = this.droppedCargo[i];
      dc.vel.y -= 9.81 * dt;
      dc.pos.addScaledVector(dc.vel, dt);
      const gy = this.world.sampleHeight(dc.pos.x, dc.pos.z) + 0.24;
      if (dc.pos.y < gy) {
        if (dc.vel.y < -2.6) {
          const hitDmg = Math.min(0.28, (-dc.vel.y - 2.2) * 0.035) * CARGO_TEMPLATES[dc.kind].fragility;
          dc.integrity = Math.max(0, dc.integrity - hitDmg);
        }
        dc.pos.y = gy;
        dc.vel.y = 0;
        dc.vel.x *= Math.exp(-6.5 * dt);
        dc.vel.z *= Math.exp(-6.5 * dt);
        dc.rotX = THREE.MathUtils.lerp(dc.rotX, 0, 1 - Math.exp(-5 * dt));
      }
    }

    // 14. Articulated trailer / semi-trailer hitch solver (jackknife-clamped, terrain-aligned!)
    if (this.trailerAttached) {
      const tpHitch = this.getTrailerParams();
      this._trailerHitchWorld
        .set(0, 0.12, this.spec.hitchOffsetZ)
        .applyQuaternion(this.quat)
        .add(this.pos);

      const dx = this._trailerHitchWorld.x - this.trailerPos.x;
      const dz = this._trailerHitchWorld.z - this.trailerPos.z;
      let targetHeading = Math.atan2(dx, dz);

      const carHead = this.getHeadingRad();
      let rel = targetHeading - carHead;
      while (rel > Math.PI) rel -= Math.PI * 2;
      while (rel < -Math.PI) rel += Math.PI * 2;
      rel = Math.max(-tpHitch.maxAngleRad, Math.min(tpHitch.maxAngleRad, rel));
      targetHeading = carHead + rel;
      this.trailerHeading = targetHeading;
      this.trailerHitchAngle = rel;

      const tx = this._trailerHitchWorld.x - Math.sin(targetHeading) * tpHitch.tongueLen;
      const tz = this._trailerHitchWorld.z - Math.cos(targetHeading) * tpHitch.tongueLen;
      const ty = this.world.sampleHeight(tx, tz) + tpHitch.groundOffsetY;
      this.trailerPos.set(tx, ty, tz);
      this.trailerWheelSpin += fwdSpeed * dt * (isSemiTractorId(this.vehicleId) ? 1.85 : 2.1);

      this.world.sampleNormal(tx, tz, this._trailerNorm);
      this._trailerUp.set(this._trailerNorm.x, this._trailerNorm.y, this._trailerNorm.z).normalize();
      this._trailerFwd.set(Math.sin(targetHeading), 0, Math.cos(targetHeading));
      this._trailerRight.crossVectors(this._trailerUp, this._trailerFwd).normalize();
      this._trailerFwd.crossVectors(this._trailerRight, this._trailerUp).normalize();
      this._trailerMat.makeBasis(this._trailerRight, this._trailerUp, this._trailerFwd);
      this.trailerQuat.setFromRotationMatrix(this._trailerMat);
    }
  }

  private resolveStaticCollisions(): void {
    const carRadius = this.spec.bodyWidth * 0.56;
    this.world.queryColliders(this.pos.x, this.pos.z, carRadius + 4.5, _nearbyCols);

    for (let i = 0; i < _nearbyCols.length; i++) {
      const col = _nearbyCols[i];
      const dx = this.pos.x - col.x;
      const dz = this.pos.z - col.z;
      const dist = Math.hypot(dx, dz);
      const minDist = carRadius + col.radius;
      if (dist < minDist && dist > 0.001) {
        const nx = dx / dist;
        const nz = dz / dist;
        const pen = minDist - dist;
        this.pos.x += nx * pen;
        this.pos.z += nz * pen;

        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) {
          const impactSpeed = -vn;
          this.vel.x -= (1 + 0.28) * vn * nx;
          this.vel.z -= (1 + 0.28) * vn * nz;
          this.vel.x *= 0.78;
          this.vel.z *= 0.78;
          // Gentle spin impulse
          this.angVel.y += (Math.random() - 0.5) * Math.min(1.5, impactSpeed * 0.14);

          if (impactSpeed > 2.2 && this.lastImpactCooldown <= 0) {
            _invQ.copy(this.quat).invert();
            _localImpact.set(-nx * 0.9, 0.2, -nz * 1.4).applyQuaternion(_invQ);
            const isFront = _localImpact.z > 0.3;
            this.registerImpact(Math.min(1, impactSpeed / 14), _localImpact, isFront);
          }
        }
      }
    }
  }

  /**
   * Внешний импульс от столкновения с машиной другого игрока (локальный расчёт или серверная коррекция).
   */
  public applyExternalImpulse(
    dvx: number,
    dvz: number,
    dYaw: number,
    pushX: number,
    pushZ: number,
    impactSpeed: number,
    nx: number,
    nz: number
  ): void {
    const safePushX = Math.max(-1.8, Math.min(1.8, pushX));
    const safePushZ = Math.max(-1.8, Math.min(1.8, pushZ));
    this.pos.x += safePushX;
    this.pos.z += safePushZ;

    const maxDv = 26;
    this.vel.x += Math.max(-maxDv, Math.min(maxDv, dvx));
    this.vel.z += Math.max(-maxDv, Math.min(maxDv, dvz));
    this.angVel.y += Math.max(-3.2, Math.min(3.2, dYaw));

    if (impactSpeed > 1.8 && this.lastImpactCooldown <= 0) {
      _invQ.copy(this.quat).invert();
      _localImpact.set(-nx * 0.9, 0.25, -nz * 1.4).applyQuaternion(_invQ);
      this.registerImpact(Math.min(1, impactSpeed / 14), _localImpact, _localImpact.z > 0.3);
    }
  }

  private registerImpact(
    strength01: number,
    localPoint: THREE.Vector3,
    isFront: boolean
  ): void {
    this.lastImpactCooldown = 0.26;
    this.cb.onImpact(strength01, localPoint.clone(), isFront);
  }
}
