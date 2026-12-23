import * as THREE from 'three';
import { CARGO_TEMPLATES, SURFACE_PHYSICS, VEHICLE_SPECS } from './constants';
import type {
  CargoKind,
  DamageState,
  GearboxMode,
  SeasonType,
  SurfaceType,
  VehicleId,
  VehicleOwnedState,
  VehicleSpec,
} from './types';
import { StaticCollider, TaigaWorldData, WORLD_HALF } from './worldData';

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
  massKg: number;
  fragility: number;
  slotIndex: number;
  latchHealth: number; // 0..1
  attached: boolean;
}

export interface DroppedCargoItem {
  id: number;
  kind: CargoKind;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  rotY: number;
  rotX: number;
}

export interface PhysicsCallbacks {
  onImpact: (
    strength01: number,
    localPoint: THREE.Vector3,
    isFront: boolean
  ) => void;
  onGearShift: () => void;
  onStall: () => void;
  onCargoDrop: (kind: CargoKind) => void;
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
  public readonly angVel = new THREE.Vector3();

  public readonly wheels: WheelSimState[] = [];
  public rackCargo: RackCargoItem[] = [];
  public droppedCargo: DroppedCargoItem[] = [];
  private nextCargoId = 1;

  // Drivetrain state
  public gear = 0; // -1=R, 0=N, 1..5
  public rpm = 900;
  public engineRunning = true;
  public stalled = false;
  public turboBoost = 0;
  public engineTempC = 82;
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
  public stallTimer = 0;
  public lastImpactCooldown = 0;
  public shiftKick = 0; // brief Forza/NFS FOV punch on upshift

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

  private readonly world: TaigaWorldData;
  private readonly cb: PhysicsCallbacks;

  constructor(world: TaigaWorldData, cb: PhysicsCallbacks) {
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
    const liftBonus = owned.upgrades.lift ? 0.06 : 0;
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
      w.springLength = this.spec.suspensionRest + liftBonus;
      w.compression = 0;
      w.omega = 0;
      w.slipRatio = 0;
      w.slipAngle = 0;
      w.slipMag = 0;
    }

    if (!owned.upgrades.chains) this.chainsEquipped = false;
    if (!this.spec.hasLowRange) this.lowRange = false;
    if (!this.spec.hasDiffLock) this.diffLock = false;

    if (!preserveTransform) {
      this.resetAt(0, 8, Math.PI * 0.08);
    }
  }

  public getFuelCapacity(): number {
    return this.spec.fuelCapacityL + (this.owned.upgrades.extra_tank ? 20 : 0);
  }

  public resetAt(x: number, z: number, headingRad: number): void {
    const gy = this.world.sampleHeight(x, z);
    const lift = this.owned.upgrades.lift ? 0.06 : 0;
    const attachLocalY = this.spec.suspensionRest + lift - 0.14;
    const eqSpring = Math.max(0.18, this.spec.suspensionRest + lift - this.spec.suspensionTravel * 0.35);
    this.pos.set(x, gy + eqSpring + this.spec.wheelRadius - attachLocalY, z);
    this.quat.setFromAxisAngle(_up, headingRad);
    this.vel.set(0, 0, 0);
    this.angVel.set(0, 0, 0);
    this.gear = 0;
    this.rpm = this.spec.idleRpm;
    this.engineRunning = this.owned.fuel > 0.05 && this.owned.damage.engine > 4;
    this.stalled = false;
    this.turboBoost = 0;
    this.steerCurrent = 0;
    this.winchActive = false;
    this.winchAnchor = null;
    for (const w of this.wheels) {
      w.omega = 0;
      w.springLength = eqSpring;
      w.compression = 0.35;
      w.slipMag = 0;
      this.prevWheelSpring[w.id] = eqSpring;
      this.prevWheelSpin[w.id] = w.spinAngle;
      this.prevWheelSteer[w.id] = 0;
    }
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.snapTrailerBehindCar();
  }

  public setTrailerAttached(attached: boolean): void {
    this.trailerAttached = attached;
    if (attached) {
      this.snapTrailerBehindCar();
    } else {
      this.trailerHitchAngle = 0;
    }
  }

  public snapTrailerBehindCar(): void {
    const tongueLen = 2.65;
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    this.trailerHeading = Math.atan2(_fwd.x, _fwd.z);
    this.trailerHitchAngle = 0;
    this._trailerHitchWorld
      .set(0, 0.12, this.spec.hitchOffsetZ)
      .applyQuaternion(this.quat)
      .add(this.pos);
    const tx = this._trailerHitchWorld.x - Math.sin(this.trailerHeading) * tongueLen;
    const tz = this._trailerHitchWorld.z - Math.cos(this.trailerHeading) * tongueLen;
    const ty = this.world.sampleHeight(tx, tz) + 0.56;
    this.trailerPos.set(tx, ty, tz);
    this.trailerQuat.setFromAxisAngle(_up, this.trailerHeading);
    this.prevTrailerPos.copy(this.trailerPos);
    this.prevTrailerQuat.copy(this.trailerQuat);
    this.prevTrailerWheelSpin = this.trailerWheelSpin;
  }

  public setOrderCargo(items: CargoKind[]): void {
    this.rackCargo = items.map((kind, i) => {
      const tpl = CARGO_TEMPLATES[kind];
      return {
        id: this.nextCargoId++,
        kind,
        massKg: tpl.massKg,
        fragility: tpl.fragility,
        slotIndex: i,
        latchHealth: 1,
        attached: true,
      };
    });
    this.droppedCargo = [];
  }

  public clearOrderCargo(): void {
    this.rackCargo = [];
    this.droppedCargo = [];
  }

  public getAttachedCargoMass(): number {
    let m = 0;
    for (let i = 0; i < this.rackCargo.length; i++) {
      if (this.rackCargo[i].attached) m += this.rackCargo[i].massKg;
    }
    return m;
  }

  public toggleEngine(): boolean {
    if (this.engineRunning) {
      this.engineRunning = false;
      this.stalled = false;
      return false;
    }
    if (this.owned.fuel <= 0.05 || this.owned.damage.engine <= 4) {
      this.cb.onStall();
      return false;
    }
    this.engineRunning = true;
    this.stalled = false;
    this.rpm = Math.max(this.rpm, this.spec.idleRpm);
    return true;
  }

  public shiftGear(delta: -1 | 1): void {
    const next = Math.max(-1, Math.min(5, this.gear + delta));
    if (next !== this.gear) {
      if (delta === 1 && next >= 2 && this.speedKmh > 18) this.shiftKick = 1.0;
      this.gear = next;
      this.shiftCooldown = 0.14;
      this.cb.onGearShift();
    }
  }

  public setGearDirect(g: number): void {
    const next = Math.max(-1, Math.min(5, g));
    if (next !== this.gear) {
      this.gear = next;
      this.shiftCooldown = 0.14;
      this.cb.onGearShift();
    }
  }

  public getAttachLocalY(): number {
    const liftBonus = this.owned.upgrades.lift ? 0.06 : 0;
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

  public tryPickupNearestCargo(): CargoKind | null {
    let bestIdx = -1;
    let bestD = 5.2;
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
    const slot = this.rackCargo.find((r) => !r.attached);
    if (slot) {
      slot.kind = picked.kind;
      slot.attached = true;
      slot.latchHealth = 1;
      slot.massKg = CARGO_TEMPLATES[picked.kind].massKg;
    } else {
      this.rackCargo.push({
        id: picked.id,
        kind: picked.kind,
        massKg: CARGO_TEMPLATES[picked.kind].massKg,
        fragility: CARGO_TEMPLATES[picked.kind].fragility,
        slotIndex: this.rackCargo.length,
        latchHealth: 1,
        attached: true,
      });
    }
    return picked.kind;
  }

  public getNearestDroppedCargo(): {
    id: number;
    kind: CargoKind;
    x: number;
    z: number;
    distance: number;
  } | null {
    let best: { id: number; kind: CargoKind; x: number; z: number; distance: number } | null = null;
    for (let i = 0; i < this.droppedCargo.length; i++) {
      const dc = this.droppedCargo[i];
      const d = Math.hypot(dc.pos.x - this.pos.x, dc.pos.z - this.pos.z);
      if (!best || d < best.distance) {
        best = { id: dc.id, kind: dc.kind, x: dc.pos.x, z: dc.pos.z, distance: d };
      }
    }
    return best;
  }

  public getHeadingRad(): number {
    _fwd.set(0, 0, 1).applyQuaternion(this.quat);
    return Math.atan2(_fwd.x, _fwd.z);
  }

  private dropCargoItem(item: RackCargoItem): void {
    item.attached = false;
    const worldPos = new THREE.Vector3(
      (item.slotIndex % 2 === 0 ? -0.35 : 0.35),
      this.spec.roofRackY + 0.35,
      (Math.floor(item.slotIndex / 2) - 1) * 0.52
    )
      .applyQuaternion(this.quat)
      .add(this.pos);
    const ejectedVel = this.vel.clone();
    ejectedVel.x += (Math.random() - 0.5) * 3.8;
    ejectedVel.y += 2.2 + Math.random() * 1.4;
    ejectedVel.z += (Math.random() - 0.5) * 3.8;
    this.droppedCargo.push({
      id: item.id,
      kind: item.kind,
      pos: worldPos,
      vel: ejectedVel,
      rotY: Math.random() * Math.PI * 2,
      rotX: (Math.random() - 0.5) * 0.4,
    });
    this.cb.onCargoDrop(item.kind);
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

    const cargoMass = this.getAttachedCargoMass();
    const trailerMass = this.trailerAttached ? 920 : 0;
    const fuelMass = this.owned.fuel * 0.74;
    const totalMass = this.spec.massKg + cargoMass + fuelMass + trailerMass * 0.55;
    const invMass = 1 / totalMass;

    // Effective inertia tensor (heavy roof cargo boosts roll inertia!)
    const inertiaPitch = totalMass * (this.spec.bodyLength * this.spec.bodyLength * 0.14);
    const inertiaYaw = totalMass * (this.spec.bodyLength * this.spec.bodyLength * 0.15 + this.spec.bodyWidth * this.spec.bodyWidth * 0.11);
    const inertiaRoll = totalMass * (this.spec.bodyWidth * this.spec.bodyWidth * 0.24) + cargoMass * 0.9;

    const fwdSpeed = this.vel.dot(_fwd);
    this.speedKmh = fwdSpeed * 3.6;
    const absSpeed = Math.abs(fwdSpeed);

    // 2. Per-vehicle speed-sensitive steering + damaged suspension pull
    const speedFactor = 1 / (1 + absSpeed * 0.024);
    const suspPull =
      this.owned.damage.suspension < 85
        ? ((100 - this.owned.damage.suspension) / 100) * 0.09
        : 0;
    const targetSteer =
      THREE.MathUtils.clamp(
        -input.steer * this.spec.maxSteerAngle * (0.62 + 0.38 * speedFactor) * input.steeringSensitivity +
          suspPull,
        -this.spec.maxSteerAngle,
        this.spec.maxSteerAngle
      );
    const steerRate =
      (Math.abs(targetSteer) > Math.abs(this.steerCurrent) ? 13.5 : 16.5) *
      this.spec.steeringResponse;
    this.steerCurrent = THREE.MathUtils.lerp(
      this.steerCurrent,
      targetSteer,
      1 - Math.exp(-steerRate * dt)
    );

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
          if (input.brake < 0.05 && absSpeed < 0.45) {
            this.gear = 0;
          }
        }
      } else {
        if (input.brake > 0.1 && fwdSpeed > 0.6) {
          // Moving forward & pressing S -> pure braking first!
          effectiveThrottle = 0;
          effectiveBrake = input.brake;
        } else if (this.gear === 0 && input.throttle > 0.12) {
          this.gear = 1;
          this.cb.onGearShift();
        } else if (this.gear === 0 && input.brake > 0.12 && fwdSpeed <= 0.6 && this.autoShiftTimer <= 0) {
          this.gear = -1;
          effectiveThrottle = input.brake;
          effectiveBrake = 0;
          this.autoShiftTimer = 0.22;
          this.cb.onGearShift();
        } else if (input.brake > 0.2 && fwdSpeed <= 0.5 && this.gear > 0 && this.autoShiftTimer <= 0) {
          this.gear = -1;
          effectiveThrottle = input.brake;
          effectiveBrake = 0;
          this.autoShiftTimer = 0.28;
          this.cb.onGearShift();
        } else if (this.autoShiftTimer <= 0 && this.gear >= 1) {
          if (this.rpm > this.spec.redlineRpm * 0.8 && this.gear < 5 && this.maxSlip < 0.6) {
            this.gear++;
            this.shiftKick = 1.0;
            this.autoShiftTimer = 0.42;
            this.cb.onGearShift();
          } else if (
            (this.rpm < this.spec.redlineRpm * 0.34 || absSpeed < 2.2) &&
            this.gear > 1
          ) {
            this.gear--;
            this.autoShiftTimer = 0.36;
            this.cb.onGearShift();
          }
        }
      }
    }

    // 4. Clutch & Engine RPM / Torque
    const gearRatio =
      this.gear === 0
        ? 0
        : this.gear === -1
        ? this.spec.gearRatios[0]
        : this.spec.gearRatios[this.gear];
    const totalRatio =
      gearRatio * this.spec.finalDrive * (this.lowRange ? this.spec.lowRangeRatio : 1);

    let clutchPedal = isAuto || input.autoClutchAssist ? 0 : input.clutch;
    if (isAuto || input.autoClutchAssist) {
      if (this.shiftCooldown > 0) clutchPedal = 0.9;
      else if (this.gear !== 0 && absSpeed < 2.2) {
        clutchPedal = Math.max(0, 0.72 - effectiveThrottle * 0.72);
      }
    }
    this.clutchEff = clutchPedal;

    // Wheel-driven average omega
    let drivenOmegaSum = 0;
    let drivenCount = 0;
    for (let i = 0; i < 4; i++) {
      const isDriven = this.spec.isAwd || i >= 2;
      if (isDriven) {
        drivenOmegaSum += this.wheels[i].omega;
        drivenCount++;
      }
    }
    const avgWheelOmega = drivenCount > 0 ? drivenOmegaSum / drivenCount : 0;
    const coupledRpm = Math.abs(avgWheelOmega * totalRatio) * (60 / (Math.PI * 2));

    // Forza Horizon 4-style progressive torque curve (diesels peak low & pull hard!)
    const engHealth = 0.4 + 0.6 * (this.owned.damage.engine / 100);
    const hasTurbo = this.owned.upgrades.turbo;
    const rpmNorm = THREE.MathUtils.clamp(this.rpm / this.spec.redlineRpm, 0, 1.05);
    const baseCurve = this.spec.isDiesel
      ? 0.82 + 0.26 * Math.sin(Math.min(1, rpmNorm * 1.15) * Math.PI * 0.78)
      : 0.66 + 0.42 * Math.sin(Math.min(1, rpmNorm) * Math.PI * 0.92);
    const revLimiter = this.rpm >= this.spec.redlineRpm ? 0.14 : 1.0;

    if (this.engineRunning) {
      const boostTarget =
        hasTurbo && effectiveThrottle > 0.25 && this.rpm > 2100
          ? THREE.MathUtils.clamp(
              ((this.rpm - 2100) / (this.spec.redlineRpm - 2100)) * effectiveThrottle * 1.15,
              0,
              1.15
            )
          : 0;
      this.turboBoost = THREE.MathUtils.lerp(
        this.turboBoost,
        boostTarget,
        1 - Math.exp(-(boostTarget > this.turboBoost ? 3.2 : 7.5) * dt)
      );

      if (this.gear === 0 || clutchPedal > 0.85 || this.shiftCooldown > 0) {
        const freeTarget =
          this.spec.idleRpm + effectiveThrottle * (this.spec.redlineRpm - this.spec.idleRpm + 180);
        this.rpm = THREE.MathUtils.lerp(this.rpm, freeTarget, 1 - Math.exp(-9.0 * dt));
      } else {
        const targetCoupled = Math.max(
          this.spec.idleRpm * (0.65 + 0.35 * effectiveThrottle),
          coupledRpm + effectiveThrottle * 650 * clutchPedal
        );
        this.rpm = THREE.MathUtils.lerp(
          this.rpm,
          Math.min(this.spec.redlineRpm + 120, targetCoupled),
          1 - Math.exp(-10.5 * dt)
        );
      }

      // Hardcore stall check in manual mode when clutch dropped under load at very low RPM
      if (
        !isAuto &&
        !input.autoClutchAssist &&
        this.gear !== 0 &&
        clutchPedal < 0.25 &&
        coupledRpm < 480 &&
        absSpeed < 1.8 &&
        effectiveThrottle < 0.22
      ) {
        this.stallTimer += dt;
        if (this.stallTimer > 0.45) {
          this.engineRunning = false;
          this.stalled = true;
          this.rpm = 0;
          this.stallTimer = 0;
          this.cb.onStall();
        }
      } else {
        this.stallTimer = Math.max(0, this.stallTimer - dt * 2);
      }

      // Engine fuel consumption + leak if fuelTank damaged
      const loadFactor = 0.18 + effectiveThrottle * 0.85 + this.turboBoost * 0.45 + (this.lowRange ? 0.25 : 0);
      const burnRate = (0.0014 + rpmNorm * 0.0052) * loadFactor;
      const leakRate = this.owned.damage.fuelTank < 65 ? ((65 - this.owned.damage.fuelTank) / 65) * 0.025 : 0;
      this.owned.fuel = Math.max(0, this.owned.fuel - (burnRate + leakRate) * dt);
      if (this.owned.fuel <= 0.01) {
        this.engineRunning = false;
        this.stalled = true;
        this.rpm = 0;
        this.cb.onStall();
      }

      // Engine temperature (snorkel protects intake from deep snow dust & heat load)
      const dmgHeat = (100 - this.owned.damage.engine) * 0.3;
      const snowHeat = this.boggedFactor * (this.owned.upgrades.snorkel ? 6 : 14);
      const targetTemp = 78 + effectiveThrottle * 16 + snowHeat + dmgHeat;
      this.engineTempC = THREE.MathUtils.lerp(this.engineTempC, targetTemp, 1 - Math.exp(-0.25 * dt));
    } else {
      this.rpm = THREE.MathUtils.lerp(this.rpm, 0, 1 - Math.exp(-5 * dt));
      this.turboBoost = 0;
      this.engineTempC = THREE.MathUtils.lerp(this.engineTempC, -8, 1 - Math.exp(-0.04 * dt));
    }

    // Transmission slip damage chance
    const transHealth = this.owned.damage.transmission < 40 ? 0.65 : 1.0;

    // Drive torque at wheels
    const boostMult = hasTurbo ? 1 + this.turboBoost * 0.38 : 1.0;
    const engineTorque = this.engineRunning
      ? this.spec.peakTorqueNm * baseCurve * boostMult * engHealth * revLimiter * effectiveThrottle * transHealth
      : 0;
    const clutchEngage = 1 - Math.min(1, clutchPedal);
    const totalWheelTorque =
      this.gear !== 0 && this.shiftCooldown <= 0
        ? engineTorque * totalRatio * clutchEngage * 0.88
        : 0;

    // Reset force & torque accumulators
    _forceSum.set(0, -totalMass * 9.81, 0);
    _torqueSum.set(0, 0, 0);

    const liftBonus = this.owned.upgrades.lift ? 0.06 : 0;
    const restLen = this.spec.suspensionRest + liftBonus;
    const suspHealth = 0.65 + 0.35 * (this.owned.damage.suspension / 100);
    const chainMult = this.chainsEquipped ? 1.32 : 1.0;
    const liftGripBonus = this.owned.upgrades.lift ? 1.08 : 1.0;
    const studsBonus = this.owned.upgrades.studs ? 1.42 : 1.0;

    // 5. Evaluate 4 suspension struts & tire contact patches
    let groundedCount = 0;
    let snowDepthSum = 0;
    let maxSlipNow = 0;
    const surfCounts: Record<SurfaceType, number> = {
      packed_snow: 0,
      deep_snow: 0,
      ice: 0,
      gravel: 0,
    };

    for (let i = 0; i < 4; i++) {
      const w = this.wheels[i];
      const prevComp = w.compression;
      w.steerAngle = w.isFront ? this.steerCurrent : 0;

      // Strut mount in chassis world space (aligned so tires sit snugly inside wheel arches!)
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

      // Soft snow sinkage makes deep snow feel heavy and authentic
      const sinkDepth =
        surfInfo.surface === 'deep_snow'
          ? surfInfo.snowDepth * 0.14 * (this.owned.upgrades.lift ? 0.72 : 1.0)
          : surfInfo.surface === 'packed_snow'
          ? 0.03
          : 0;
      const effGroundY = groundY - sinkDepth;

      // Distance along car down axis from strut mount to ground
      const distToGround = (attachY - effGroundY) / Math.max(0.4, _carUp.y);
      const maxLen = restLen + this.spec.wheelRadius;

      if (distToGround < maxLen) {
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
          1.12
        );
        w.compression = comp;
        // Clamp compression velocity tightly so steep crest transitions NEVER launch the car!
        const rawCompVel = (comp - prevComp) / dt;
        const compVel = THREE.MathUtils.clamp(rawCompVel, -6.5, 6.5);

        // Soft progressive bump stop in final 15% of travel
        const bumpStop = comp > 0.85 ? (comp - 0.85) * 18000 : 0;
        const damp =
          compVel >= 0
            ? this.spec.compressionDamping * 1.1
            : this.spec.reboundDamping * 1.38;
        const springF =
          (comp * this.spec.suspensionTravel * this.spec.springStiffness * suspHealth +
            compVel * this.spec.suspensionTravel * damp +
            bumpStop);
        const normalLoad = Math.max(0, Math.min(totalMass * 11.5, springF));
        w.loadN = normalLoad;

        this.world.sampleNormal(attachX, attachZ, _normObj);
        w.contactPoint.set(attachX, effGroundY, attachZ);

        // Align suspension push closely with terrain normal so hills hug cleanly without kicking out!
        _v.set(_normObj.x * 0.84 + _carUp.x * 0.16, _normObj.y * 0.84 + _carUp.y * 0.16, _normObj.z * 0.84 + _carUp.z * 0.16).normalize();
        const fxN = _v.x * normalLoad;
        const fyN = _v.y * normalLoad;
        const fzN = _v.z * normalLoad;
        _forceSum.x += fxN;
        _forceSum.y += fyN;
        _forceSum.z += fzN;

        _tmpTorque.crossVectors(_r, _v).multiplyScalar(normalLoad);
        _torqueSum.add(_tmpTorque);

        // Wheel forward & right basis in world space
        _wFwd.copy(_fwd).applyAxisAngle(_carUp, w.steerAngle);
        // Project onto slope plane
        const fwdDotN = _wFwd.dot(_v);
        _wFwd.addScaledVector(_v, -fwdDotN).normalize();
        _wRight.crossVectors(_v, _wFwd).normalize();

        // Linear velocity at wheel contact patch
        _velAtWheel.crossVectors(this.angVel, _r).add(this.vel);
        const vLong = _velAtWheel.dot(_wFwd);
        const vLat = _velAtWheel.dot(_wRight);

        // Torque split (AWD 40/60, Diff-Lock equalizes, Zhiguli RWD 0/100)
        let torqueShare = 0;
        if (this.spec.isAwd) {
          if (this.diffLock) torqueShare = 0.25;
          else torqueShare = w.isFront ? 0.2 : 0.3;
        } else {
          torqueShare = w.isFront ? 0 : 0.5;
        }
        const driveForce = (totalWheelTorque * torqueShare) / this.spec.wheelRadius;

        // ABS-modulated progressive braking (front bias + prevents instant snow lockup!)
        const isRearHandbrake = input.handbrake && !w.isFront;
        const absPulse =
          effectiveBrake > 0.35 && absSpeed > 3.5 && !isRearHandbrake
            ? 0.88 + 0.12 * Math.sin(performance.now() * 0.045 + i * 1.4)
            : 1.0;
        const axleShare = w.isFront
          ? this.spec.frontBrakeBias * 0.5
          : (1 - this.spec.frontBrakeBias) * 0.5;
        const brakeForceMax = isRearHandbrake
          ? this.spec.brakeForceN * 0.38
          : effectiveBrake * this.spec.brakeForceN * axleShare * absPulse;

        // Surface friction coefficient (season + studs + chains + aired-down tires!)
        const sPhys = SURFACE_PHYSICS[surfInfo.surface];
        let surfMu = sPhys.mu * this.spec.baseGrip * liftGripBonus * seasonGripMult;
        if (surfInfo.surface === 'ice') {
          surfMu *= chainMult * studsBonus * (season === 'autumn' ? 1.65 : season === 'thaw' ? 0.88 : 1.0);
        } else if (surfInfo.surface === 'deep_snow') {
          surfMu *= chainMult * (this.lowTirePressure ? 1.18 : 1.0);
        } else if (this.chainsEquipped) {
          surfMu *= 1.08;
        }
        const maxGrip = normalLoad * surfMu;

        // Longitudinal target force (with realistic engine braking when throttle is released!)
        let fLong = driveForce;
        if (Math.abs(vLong) > 0.06) {
          fLong -= Math.sign(vLong) * brakeForceMax;
          if (effectiveThrottle < 0.05 && this.gear !== 0 && clutchPedal < 0.5) {
            const engBrake = 480 + (this.lowRange ? 360 : 0);
            fLong -= Math.sign(vLong) * Math.min(Math.abs(vLong) * 420, engBrake);
          }
        } else if (brakeForceMax > 0 && Math.abs(driveForce) < brakeForceMax) {
          fLong = 0;
        }
        // Realistic snow/gravel rolling resistance (aired-down tires add mild firm-road drag)
        const tireResist =
          this.lowTirePressure && (surfInfo.surface === 'gravel' || surfInfo.surface === 'packed_snow')
            ? 1.16
            : 1.0;
        fLong -= vLong * normalLoad * sPhys.rollingResist * 0.46 * tireResist;

        // Lateral Pacejka/Brush-style cornering force (joyful W+A / W+D turn-in drifting!)
        const slipAngle = Math.atan2(vLat, Math.abs(vLong) + 0.8);
        const cornerStiff =
          surfInfo.surface === 'ice'
            ? 2.15
            : surfInfo.surface === 'deep_snow'
            ? 3.85
            : surfInfo.surface === 'packed_snow'
            ? 5.2
            : 6.1;
        const driftTurnIn =
          Math.abs(input.steer) > 0.12 &&
          effectiveThrottle > 0.25 &&
          absSpeed > 3.2;
        let powerDriftEase = 1.0;
        if (!w.isFront && driftTurnIn) {
          const baseEase = this.spec.isAwd
            ? surfInfo.surface === 'gravel'
              ? 0.68
              : 0.56
            : surfInfo.surface === 'gravel'
            ? 0.52
            : 0.42;
          powerDriftEase = this.chainsEquipped ? Math.min(0.84, baseEase + 0.14) : baseEase;
        }
        const handbrakeLatKill = isRearHandbrake ? 0.15 : powerDriftEase;
        let fLat =
          -Math.sin(Math.min(1.5, Math.abs(slipAngle) * cornerStiff)) *
          Math.sign(slipAngle) *
          maxGrip *
          handbrakeLatKill;

        // Friction circle (strong front bite + loose playful rear for effortless counter-steer drifts!)
        const fMag = Math.hypot(fLong, fLat);
        if (fMag > maxGrip && fMag > 0.0001) {
          const latPriority = w.isFront ? 1.28 : 0.88;
          const scale = maxGrip / fMag;
          fLong *= scale;
          fLat = Math.max(-maxGrip, Math.min(maxGrip, fLat * scale * latPriority));
          w.slipRatio = THREE.MathUtils.clamp((fMag / maxGrip - 1) * 1.05, 0, 2.0);
        } else {
          w.slipRatio =
            Math.abs(effectiveThrottle) > 0.35 &&
            Math.abs(vLong) < 2.4 &&
            surfInfo.surface !== 'gravel'
              ? 0.62
              : 0;
        }
        w.slipAngle = slipAngle;
        w.slipMag = THREE.MathUtils.clamp(w.slipRatio + Math.abs(slipAngle) * 1.05, 0, 1.8);
        if (w.slipMag > maxSlipNow) maxSlipNow = w.slipMag;

        // Wheel spin visual omega
        const groundOmega = vLong / this.spec.wheelRadius;
        if (isRearHandbrake) {
          w.omega = THREE.MathUtils.lerp(w.omega, 0, 1 - Math.exp(-16 * dt));
        } else if (Math.abs(effectiveThrottle) > 0.2 && this.gear !== 0 && ((this.spec.isAwd || !w.isFront))) {
          const spinSign = this.gear === -1 ? -1 : 1;
          const targetOmega = groundOmega + w.slipRatio * 14 * spinSign;
          w.omega = THREE.MathUtils.lerp(w.omega, targetOmega, 1 - Math.exp(-10 * dt));
        } else {
          w.omega = THREE.MathUtils.lerp(w.omega, groundOmega, 1 - Math.exp(-12 * dt));
        }
        w.spinAngle += w.omega * dt;

        // Apply tire forces (slightly lowered arm to prevent unnatural instant flip while keeping weight transfer real!)
        _forceSum.addScaledVector(_wFwd, fLong);
        _forceSum.addScaledVector(_wRight, fLat);

        const armScaleY = this.spec.cgHeight + cargoMass * 0.0012;
        const fx = _wFwd.x * fLong + _wRight.x * fLat;
        const fy = _wFwd.y * fLong + _wRight.y * fLat;
        const fz = _wFwd.z * fLong + _wRight.z * fLat;
        _v.set(fx, fy, fz);
        _tmpTorque.set(_r.x, _r.y - armScaleY * 0.32, _r.z).cross(_v);
        _torqueSum.add(_tmpTorque);
      } else {
        w.grounded = false;
        w.compression = 0;
        w.springLength = restLen;
        w.loadN = 0;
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
        -(wL.compression - wR.compression) * this.spec.antiRollStiffness * 0.9
      );
    };
    applyAntiRoll(0, 1);
    applyAntiRoll(2, 3);

    // 7. Dominant surface, snow coat accumulation & belly drag
    let bestSurf: SurfaceType = 'gravel';
    let bestCount = surfCounts.gravel;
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

    // Subtle controllable power-oversteer yaw kick on W+A / W+D so every turn swings smoothly sideways!
    if (
      groundedCount >= 2 &&
      Math.abs(input.steer) > 0.12 &&
      effectiveThrottle > 0.28 &&
      fwdSpeed > 3.2
    ) {
      const surfaceKick =
        this.dominantSurface === 'ice'
          ? 1.25
          : this.dominantSurface === 'deep_snow'
          ? 1.05
          : this.dominantSurface === 'packed_snow'
          ? 1.12
          : 0.72;
      const driveBias = this.spec.isAwd ? 0.85 : 1.28;
      const speedRamp = Math.min(1.0, (fwdSpeed - 3.2) / 9.5);
      // Pressing A (steer=-1) applies +yaw torque (left); D (steer=+1) applies -yaw torque (right)
      const yawKick = -input.steer * totalMass * 1.95 * surfaceKick * driveBias * speedRamp * effectiveThrottle;
      _torqueSum.addScaledVector(_carUp, yawKick);
    }

    // Detect dynamic roadside events & crunch fallen wooden branches / fallen trees!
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
    // Realistic Forza-style longitudinal weight transfer (nose dive on brake, squat on launch!)
    if (groundedCount >= 2) {
      const pitchDive =
        (effectiveBrake * this.spec.brakeForceN * 0.00018 -
          effectiveThrottle * this.spec.peakTorqueNm * 0.00085) *
        Math.min(1, 0.35 + absSpeed * 0.08);
      _torqueSum.addScaledVector(_right, pitchDive * totalMass * 0.65);
    }

    const aeroDrag = this.spec.aeroDragCoeff + (this.chainsEquipped ? 0.05 : 0) + (this.trailerAttached ? 0.14 : 0);
    _forceSum.x -= this.vel.x * (aeroDrag * absSpeed + deepDrag * 46 * seasonDragMult);
    _forceSum.y -= this.vel.y * 14;
    _forceSum.z -= this.vel.z * (aeroDrag * absSpeed + deepDrag * 46 * seasonDragMult);

    // Subtle downhill slope-hugging downforce when fast & grounded so steep descents feel planted!
    if (groundedCount >= 2 && absSpeed > 3) {
      const df = Math.min(totalMass * 8.5, absSpeed * absSpeed * 9.5);
      _forceSum.addScaledVector(_carUp, -df);
    } else if (groundedCount === 1 && this.vel.y > 0.6 && absSpeed > 5) {
      // Gentle crest recovery pull when unloading on steep hills
      _forceSum.y -= totalMass * 6.5;
    }

    // 8. Winch cable pulling force (anchor set externally via aim ray or fallback!)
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
      if (this.winchAnchor && this.owned.fuel > 0.05) {
        this.winchActive = true;
        _v.copy(this.winchAnchor).sub(this.pos);
        const dist = _v.length();
        this.winchDistance = dist;
        if (dist > 3.6 && dist < 35) {
          _v.divideScalar(dist);
          const pullN = totalMass * 8.6;
          _forceSum.addScaledVector(_v, pullN);
          this.owned.fuel = Math.max(0, this.owned.fuel - 0.008 * dt);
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

    // Crisp low-speed settle & hill-hold when player releases BOTH gas and brake!
    if (
      groundedCount >= 2 &&
      input.throttle < 0.04 &&
      input.brake < 0.04 &&
      !input.winchPull &&
      absSpeed < 1.6
    ) {
      const stopDamp = Math.exp(-6.5 * dt);
      this.vel.x *= stopDamp;
      this.vel.z *= stopDamp;
      if (absSpeed < 0.14) {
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

    // 10. Ground belly collision safety (aligned with wheel hubs!)
    const centerGround = this.world.sampleHeight(this.pos.x, this.pos.z);
    const minBodyY = centerGround + this.spec.wheelRadius * 0.55;
    if (this.pos.y < minBodyY) {
      const impactVy = -this.vel.y;
      this.pos.y = minBodyY;
      if (this.vel.y < 0) this.vel.y *= -0.18;
      if (impactVy > 5.2 && this.lastImpactCooldown <= 0) {
        this.registerImpact(impactVy * 0.09, new THREE.Vector3(0, -0.3, 0), false);
      }
    }

    // Prevent escaping world perimeter bowl
    const bound = WORLD_HALF - 28;
    if (Math.abs(this.pos.x) > bound) {
      this.pos.x = Math.sign(this.pos.x) * bound;
      this.vel.x *= -0.25;
    }
    if (Math.abs(this.pos.z) > bound) {
      this.pos.z = Math.sign(this.pos.z) * bound;
      this.vel.z *= -0.25;
    }

    // 11. Static object collisions (trees, rocks, buildings) via O(1) spatial hash
    this.resolveStaticCollisions();

    // 12. Roof cargo latch stress from extreme roll/pitch
    const tilt = 1 - _carUp.y;
    if (tilt > 0.32) {
      for (let i = 0; i < this.rackCargo.length; i++) {
        const item = this.rackCargo[i];
        if (!item.attached) continue;
        item.latchHealth -= (tilt - 0.25) * item.fragility * dt * 1.4;
        if (item.latchHealth <= 0) {
          this.dropCargoItem(item);
        }
      }
    }

    // 13. Simulate dropped world cargo crates resting on snow
    for (let i = 0; i < this.droppedCargo.length; i++) {
      const dc = this.droppedCargo[i];
      dc.vel.y -= 9.81 * dt;
      dc.pos.addScaledVector(dc.vel, dt);
      const gy = this.world.sampleHeight(dc.pos.x, dc.pos.z) + 0.24;
      if (dc.pos.y < gy) {
        dc.pos.y = gy;
        dc.vel.y = 0;
        dc.vel.x *= Math.exp(-6.5 * dt);
        dc.vel.z *= Math.exp(-6.5 * dt);
        dc.rotX = THREE.MathUtils.lerp(dc.rotX, 0, 1 - Math.exp(-5 * dt));
      }
    }

    // 14. Articulated trailer hitch solver (jackknife-clamped ±68°, terrain-aligned!)
    if (this.trailerAttached) {
      const tongueLen = 2.65;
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
      const maxAngle = 1.18;
      rel = Math.max(-maxAngle, Math.min(maxAngle, rel));
      targetHeading = carHead + rel;
      this.trailerHeading = targetHeading;
      this.trailerHitchAngle = rel;

      const tx = this._trailerHitchWorld.x - Math.sin(targetHeading) * tongueLen;
      const tz = this._trailerHitchWorld.z - Math.cos(targetHeading) * tongueLen;
      const ty = this.world.sampleHeight(tx, tz) + 0.56;
      this.trailerPos.set(tx, ty, tz);
      this.trailerWheelSpin += fwdSpeed * dt * 2.1;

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

  private registerImpact(
    strength01: number,
    localPoint: THREE.Vector3,
    isFront: boolean
  ): void {
    this.lastImpactCooldown = 0.26;
    const bumperFactor = this.owned.upgrades.bumper ? 0.55 : 1.0;
    const dmgScale = strength01 * 24 * bumperFactor;

    const d: DamageState = this.owned.damage;
    d.body = Math.max(0, d.body - dmgScale * 1.1);
    if (isFront) {
      d.engine = Math.max(0, d.engine - dmgScale * 0.85);
    } else {
      d.fuelTank = Math.max(0, d.fuelTank - dmgScale * 0.55);
    }
    d.suspension = Math.max(0, d.suspension - dmgScale * 0.55);
    if (strength01 > 0.45) {
      d.transmission = Math.max(0, d.transmission - dmgScale * 0.45);
    }

    // Store dent record for mesh vertex deformation
    if (this.owned.dents.length < 36) {
      this.owned.dents.push({
        lx: localPoint.x,
        ly: localPoint.y,
        lz: localPoint.z,
        strength: strength01 * bumperFactor,
      });
    }

    // Stress roof cargo latches on hard impacts!
    if (strength01 > 0.32) {
      for (let i = 0; i < this.rackCargo.length; i++) {
        const item = this.rackCargo[i];
        if (!item.attached) continue;
        item.latchHealth -= strength01 * 0.65 * item.fragility;
        if (item.latchHealth <= 0) {
          this.dropCargoItem(item);
        }
      }
    }

    this.cb.onImpact(strength01, localPoint.clone(), isFront);
  }
}
