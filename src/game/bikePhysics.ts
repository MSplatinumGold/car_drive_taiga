import * as THREE from 'three';
import { SURFACE_PHYSICS, VEHICLE_SPECS } from './constants';
import type { SeasonType, SurfaceType } from './types';
import type { StaticCollider } from './worldData';
import type { WorldRuntime } from './worldRuntime';

export interface BikeStepInput {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  season: SeasonType;
  cargoMassKg: number;
  steeringSensitivity: number;
}

const GRAVITY = 9.81;
const BIKE_COLLIDER_RADIUS = 0.38;
const MAX_LEAN_RAD = 0.44;
const MAX_STEER_RAD = 0.56;
const WHEELBASE_M = 1.08;
const WHEEL_RADIUS_M = 0.34;

/**
 * Упрощённая физика двухколёсного велосипеда: педальная тяга, автоматический каденс,
 * наклон в повороте (баланс), узкий хитбокс и честная зависимость от рельефа/покрытия/груза.
 */
export class BikePhysics {
  public pos = new THREE.Vector3();
  public prevPos = new THREE.Vector3();
  public vel = new THREE.Vector3();
  public quat = new THREE.Quaternion();
  public prevQuat = new THREE.Quaternion();

  public yaw = 0;
  public pitch = 0;
  public leanAngle = 0;
  public steerAngle = 0;
  public speedMs = 0;
  public speedKmh = 0;
  public wheelSpin = 0;
  public prevWheelSpin = 0;
  public crankAngle = 0;
  public odometerDeltaKm = 0;
  public surface: SurfaceType = 'asphalt';
  public snowDepth = 0;
  public airborne = false;

  private verticalVel = 0;
  private world: WorldRuntime;
  private readonly _colliders: StaticCollider[] = [];
  private readonly _qYaw = new THREE.Quaternion();
  private readonly _qPitch = new THREE.Quaternion();
  private readonly _qLean = new THREE.Quaternion();
  private readonly _axX = new THREE.Vector3(1, 0, 0);
  private readonly _axY = new THREE.Vector3(0, 1, 0);
  private readonly _axZ = new THREE.Vector3(0, 0, 1);

  constructor(world: WorldRuntime) {
    this.world = world;
  }

  public setWorld(world: WorldRuntime): void {
    this.world = world;
  }

  public shiftOrigin(shiftX: number, shiftZ: number): void {
    this.pos.x -= shiftX;
    this.pos.z -= shiftZ;
    this.prevPos.x -= shiftX;
    this.prevPos.z -= shiftZ;
  }

  public syncFromPose(x: number, y: number, z: number, yawRad: number): void {
    const groundY = this.world.sampleHeight(x, z);
    this.pos.set(x, Math.max(groundY, y), z);
    this.prevPos.copy(this.pos);
    this.vel.set(0, 0, 0);
    this.yaw = yawRad;
    this.pitch = 0;
    this.leanAngle = 0;
    this.steerAngle = 0;
    this.speedMs = 0;
    this.speedKmh = 0;
    this.verticalVel = 0;
    this.airborne = false;
    this.updateQuat();
    this.prevQuat.copy(this.quat);
  }

  public consumeOdometerDeltaKm(): number {
    const d = this.odometerDeltaKm;
    this.odometerDeltaKm = 0;
    return d;
  }

  public step(dt: number, input: BikeStepInput): void {
    this.prevPos.copy(this.pos);
    this.prevQuat.copy(this.quat);
    this.prevWheelSpin = this.wheelSpin;

    const spec = VEHICLE_SPECS.bicycle;
    const totalMass = spec.massKg + Math.max(0, input.cargoMassKg);
    const surfSample = this.world.sampleSurface(this.pos.x, this.pos.z);
    this.surface = surfSample.surface;
    this.snowDepth = surfSample.snowDepth;
    const surf = SURFACE_PHYSICS[surfSample.surface];

    // Уменьшаем максимальный угол руля с ростом скорости для устойчивой рулёжки
    const speedNorm = Math.min(1, Math.abs(this.speedMs) / 9.5);
    const maxSteerAtSpeed = THREE.MathUtils.lerp(MAX_STEER_RAD, 0.22, speedNorm * 0.85);
    const targetSteer = -input.steer * maxSteerAtSpeed * THREE.MathUtils.clamp(input.steeringSensitivity, 0.6, 1.5);
    this.steerAngle = THREE.MathUtils.lerp(this.steerAngle, targetSteer, 1 - Math.exp(-10 * dt));

    const fx = Math.sin(this.yaw);
    const fz = Math.cos(this.yaw);

    // Педальный привод: бодрый старт с места, крейсер ~28 км/ч на асфальте, тяжело в глубоком снегу
    const pedalPowerW = 340;
    const speedForPower = Math.max(2.0, Math.abs(this.speedMs));
    const driveForce = input.throttle > 0.02
      ? Math.min(310, (pedalPowerW / speedForPower) * input.throttle)
      : 0;

    // Уклон по направлению движения (переднее и заднее колесо)
    const hFront = this.world.sampleHeight(this.pos.x + fx * WHEELBASE_M * 0.5, this.pos.z + fz * WHEELBASE_M * 0.5);
    const hRear = this.world.sampleHeight(this.pos.x - fx * WHEELBASE_M * 0.5, this.pos.z - fz * WHEELBASE_M * 0.5);
    const slopeSin = THREE.MathUtils.clamp((hFront - hRear) / WHEELBASE_M, -0.45, 0.45);
    const gravitySlopeForce = -totalMass * GRAVITY * slopeSin;

    // Сопротивление качению и глубокому снегу
    const snowDragMult = surfSample.surface === 'deep_snow' ? 1.25 : surfSample.surface === 'packed_snow' ? 1.15 : 1.0;
    const rollingForce = totalMass * GRAVITY * surf.rollingResist * snowDragMult;
    const aeroForce = 0.5 * 1.225 * 0.52 * this.speedMs * Math.abs(this.speedMs);

    // Тормоз и медленный шаг назад при удержании S с места
    let brakeForce = 0;
    let reverseWalkForce = 0;
    if (input.handbrake) {
      brakeForce = 440;
    } else if (input.brake > 0.02) {
      if (this.speedMs > 0.35) {
        brakeForce = 390 * input.brake;
      } else {
        reverseWalkForce = -115 * input.brake;
      }
    }

    let netForce = driveForce + reverseWalkForce + gravitySlopeForce - aeroForce;
    if (this.speedMs > 0.05) {
      netForce -= rollingForce + brakeForce;
    } else if (this.speedMs < -0.05) {
      netForce += rollingForce + brakeForce;
    } else if (Math.abs(driveForce + reverseWalkForce) <= rollingForce) {
      netForce = 0;
      this.speedMs = 0;
    }

    // Принудительный лимит крейсерской скорости по поверхности (на снегу тяжелее крутить педали)
    const maxForwardMs = surfSample.surface === 'deep_snow' ? 2.6 : surfSample.surface === 'packed_snow' ? 6.4 : 8.8;
    const acc = netForce / totalMass;
    this.speedMs += acc * dt;
    if (this.speedMs > maxForwardMs && slopeSin >= -0.02) {
      this.speedMs = THREE.MathUtils.lerp(this.speedMs, maxForwardMs, 1 - Math.exp(-3 * dt));
    }
    this.speedMs = THREE.MathUtils.clamp(this.speedMs, -1.4, 12.2);

    // Поворот велосипеда по кинематике колесной базы (слегка ограничивается сцеплением на льду)
    const gripLimit = Math.max(0.32, Math.min(1.0, surf.mu / 0.55));
    const yawRate = (this.speedMs / WHEELBASE_M) * Math.tan(this.steerAngle) * gripLimit;
    this.yaw += yawRate * dt;

    // Динамический наклон корпуса велосипеда и велосипедиста в поворот
    const targetLean = THREE.MathUtils.clamp(
      Math.atan((this.speedMs * yawRate) / GRAVITY) * 0.92,
      -MAX_LEAN_RAD,
      MAX_LEAN_RAD
    );
    this.leanAngle = THREE.MathUtils.lerp(this.leanAngle, targetLean, 1 - Math.exp(-11 * dt));

    const nfx = Math.sin(this.yaw);
    const nfz = Math.cos(this.yaw);
    this.vel.x = nfx * this.speedMs;
    this.vel.z = nfz * this.speedMs;

    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.z * dt;

    // Узкие коллизии с деревьями, опорами и зданиями
    const cols = this.world.queryColliders(this.pos.x, this.pos.z, 3.0, this._colliders);
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      const dx = this.pos.x - c.x;
      const dz = this.pos.z - c.z;
      const minD = c.radius + BIKE_COLLIDER_RADIUS;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.max(0.001, Math.sqrt(dSq));
        const nx = dx / d;
        const nz = dz / d;
        this.pos.x = c.x + nx * minD;
        this.pos.z = c.z + nz * minD;
        const vn = this.vel.x * nx + this.vel.z * nz;
        if (vn < 0) {
          this.speedMs *= 0.25;
          this.vel.x -= nx * vn;
          this.vel.z -= nz * vn;
        }
      }
    }
    this.world.clampBounds(this.pos, this.vel);

    // Вертикальное следование рельефу с мягкой гравитацией на кочках
    const groundY = this.world.sampleHeight(this.pos.x, this.pos.z);
    if (this.pos.y > groundY + 0.04) {
      this.airborne = true;
      this.verticalVel -= GRAVITY * dt;
      this.pos.y += this.verticalVel * dt;
      if (this.pos.y <= groundY) {
        this.pos.y = groundY;
        this.verticalVel = 0;
        this.airborne = false;
      }
    } else {
      this.airborne = false;
      this.verticalVel = 0;
      this.pos.y = groundY;
    }

    this.vel.y = this.verticalVel;
    this.speedKmh = this.speedMs * 3.6;
    const distM = Math.hypot(this.pos.x - this.prevPos.x, this.pos.z - this.prevPos.z);
    this.odometerDeltaKm += distM * 0.001;

    // Вращение колёс и шатунов педалей
    this.wheelSpin += (this.speedMs / WHEEL_RADIUS_M) * dt;
    if (input.throttle > 0.05 && this.speedMs >= -0.05) {
      this.crankAngle += (2.4 + Math.abs(this.speedMs) * 0.85) * dt;
    }

    const targetPitch = -Math.asin(slopeSin);
    this.pitch = THREE.MathUtils.lerp(this.pitch, targetPitch, 1 - Math.exp(-12 * dt));
    this.updateQuat();
  }

  private updateQuat(): void {
    this._qYaw.setFromAxisAngle(this._axY, this.yaw);
    this._qPitch.setFromAxisAngle(this._axX, this.pitch);
    // Отрицательный знак вокруг Z наклоняет байк внутрь левого/правого поворота
    this._qLean.setFromAxisAngle(this._axZ, -this.leanAngle);
    this.quat.copy(this._qYaw).multiply(this._qPitch).multiply(this._qLean);
  }
}
