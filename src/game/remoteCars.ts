import * as THREE from 'three';
import { buildCarRig, buildSemiTrailerRig, buildTrailerRig, createCargoObject, type CarRig, type TrailerRig } from './carBuilder';
import {
  buildCharacterRig,
  getDriverSeatLocalPos,
  type CharacterRig,
} from './characterBuilder';
import { CARGO_KIND_ORDER, DEFAULT_CHARACTER, isSemiTractorId, VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type { MaterialTier, VehicleId, VehicleOwnedState } from './types';
import {
  sanitizeCharacterProfile,
  type MpCarState,
  type MpPlayerProfile,
} from '../shared/multiplayerProtocol';
import type { RemoteBufferedCar } from './multiplayerClient';

interface RemoteCarEntry {
  playerId: string;
  profileKey: string;
  nameText: string;
  vehicleId: VehicleId;
  rig: CarRig;
  driverRig: CharacterRig;
  trailerRig: TrailerRig | null;
  trailerIsSemi: boolean;
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  labelMat: THREE.SpriteMaterial;
  wheelSpin: number;
  cargoKey: string;
  cargoMeshes: THREE.Object3D[];
  lastRenderPos: THREE.Vector3;
  smoothOffset: THREE.Vector3;
  initialized: boolean;
}

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qOut = new THREE.Quaternion();
const _strutA = new THREE.Vector3();
const _strutB = new THREE.Vector3();
const _strutDir = new THREE.Vector3();
const _up = new THREE.Vector3(0, 1, 0);

function makeProfileKey(p: MpPlayerProfile): string {
  const up = Object.entries(p.upgrades)
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort()
    .join(',');
  const ch = sanitizeCharacterProfile(p.character ?? DEFAULT_CHARACTER);
  return `${p.vehicleId}|${p.color}|${p.livery ?? 'stock'}|${up}|${p.tuning.rideHeightCm.toFixed(1)}|${p.tuning.frontCamberDeg.toFixed(1)}|${p.tuning.rearCamberDeg.toFixed(1)}|${ch.jacketColor}|${ch.pantsColor}|${ch.bootsColor ?? '#181b20'}|${ch.hatKind}|${ch.accessoryKind ?? 'none'}`;
}

function createNameLabel(name: string, vehicleName: string): {
  sprite: THREE.Sprite;
  tex: THREE.CanvasTexture;
  mat: THREE.SpriteMaterial;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    // Полупрозрачная табличка без размытия, хорошо читается на снегу и ночью
    ctx.fillStyle = 'rgba(10, 16, 29, 0.78)';
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 4;
    const padX = 24;
    const padY = 14;
    const w = canvas.width - padX * 2;
    const h = canvas.height - padY * 2;
    const r = 18;
    ctx.beginPath();
    ctx.moveTo(padX + r, padY);
    ctx.lineTo(padX + w - r, padY);
    ctx.quadraticCurveTo(padX + w, padY, padX + w, padY + r);
    ctx.lineTo(padX + w, padY + h - r);
    ctx.quadraticCurveTo(padX + w, padY + h, padX + w - r, padY + h);
    ctx.lineTo(padX + r, padY + h);
    ctx.quadraticCurveTo(padX, padY + h, padX, padY + h - r);
    ctx.lineTo(padX, padY + r);
    ctx.quadraticCurveTo(padX, padY, padX + r, padY);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    ctx.fillText(name.slice(0, 20), canvas.width * 0.5, 52);

    ctx.fillStyle = '#fbbf24';
    ctx.font = '600 22px system-ui, -apple-system, sans-serif';
    ctx.fillText(vehicleName, canvas.width * 0.5, 84);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const mat = new THREE.SpriteMaterial({
    map: tex,
    transparent: true,
    depthTest: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(3.4, 0.74, 1);
  return { sprite, tex, mat };
}

export class RemoteCarsSystem {
  public readonly group = new THREE.Group();
  private entries = new Map<string, RemoteCarEntry>();
  private tier: MaterialTier;
  private castShadows: boolean;
  private readonly tex: ProceduralTextureSet;

  constructor(tier: MaterialTier, tex: ProceduralTextureSet, castShadows: boolean) {
    this.tier = tier;
    this.tex = tex;
    this.castShadows = castShadows;
    this.group.name = 'remote_players_group';
  }

  public setGraphics(tier: MaterialTier, castShadows: boolean): void {
    if (this.tier === tier && this.castShadows === castShadows) return;
    this.tier = tier;
    this.castShadows = castShadows;
    // Пересобираем машины при смене тира материалов
    for (const entry of Array.from(this.entries.values())) {
      this.removeEntry(entry.playerId);
    }
  }

  public getRenderPose(playerId: string): {
    x: number;
    y: number;
    z: number;
    qx: number;
    qy: number;
    qz: number;
    qw: number;
  } | null {
    const entry = this.entries.get(playerId);
    if (!entry || !entry.initialized) return null;
    return {
      x: entry.lastRenderPos.x,
      y: entry.lastRenderPos.y,
      z: entry.lastRenderPos.z,
      qx: entry.rig.root.quaternion.x,
      qy: entry.rig.root.quaternion.y,
      qz: entry.rig.root.quaternion.z,
      qw: entry.rig.root.quaternion.w,
    };
  }

  public shiftOrigin(shiftX: number, shiftZ: number): void {
    for (const entry of this.entries.values()) {
      if (!entry.initialized) continue;
      entry.rig.root.position.x -= shiftX;
      entry.rig.root.position.z -= shiftZ;
      if (entry.trailerRig && entry.trailerRig.root.visible) {
        entry.trailerRig.root.position.x -= shiftX;
        entry.trailerRig.root.position.z -= shiftZ;
      }
    }
  }

  public update(
    remotes: Map<string, RemoteBufferedCar>,
    originX: number,
    originZ: number,
    dt: number,
    timeSec: number,
    weatherFogFactor: number,
    sampleHeight?: (wx: number, wz: number) => number
  ): void {
    // Удаляем вышедших игроков
    for (const id of Array.from(this.entries.keys())) {
      if (!remotes.has(id)) {
        this.removeEntry(id);
      }
    }

    const nowPerf = performance.now();
    // Буфер 135 мс (~2 интервала при 15 Гц) сохраняет плавную интерполяцию Эрмита при минимальном трафике
    const renderTs = nowPerf - 135;

    for (const [id, remote] of remotes.entries()) {
      if (!remote.latest) {
        if (this.entries.has(id)) this.removeEntry(id);
        continue;
      }

      const key = makeProfileKey(remote.profile);
      let entry = this.entries.get(id);
      if (!entry || entry.profileKey !== key) {
        if (entry) this.removeEntry(id);
        entry = this.createEntry(remote.profile, key);
        this.entries.set(id, entry);
      }

      if (entry.nameText !== remote.profile.name) {
        entry.labelTex.dispose();
        entry.labelMat.dispose();
        entry.rig.root.remove(entry.labelSprite);
        const lbl = createNameLabel(remote.profile.name, VEHICLE_SPECS[entry.vehicleId].name);
        lbl.sprite.position.set(0, VEHICLE_SPECS[entry.vehicleId].bodyHeight + 1.05, 0);
        entry.rig.root.add(lbl.sprite);
        entry.labelSprite = lbl.sprite;
        entry.labelTex = lbl.tex;
        entry.labelMat = lbl.mat;
        entry.nameText = remote.profile.name;
      }

      const interp = this.sampleInterpolated(remote, renderTs);
      const lx = interp.x - originX;
      const lz = interp.z - originZ;
      const ly = interp.y;

      if (!entry.initialized) {
        entry.rig.root.position.set(lx, ly, lz);
        entry.rig.root.quaternion.set(interp.qx, interp.qy, interp.qz, interp.qw);
        entry.lastRenderPos.set(interp.x, interp.y, interp.z);
        entry.smoothOffset.set(0, 0, 0);
        entry.initialized = true;
      } else {
        const dx = interp.x - entry.lastRenderPos.x;
        const dz = interp.z - entry.lastRenderPos.z;
        const jump = Math.hypot(dx, dz);
        if (jump > 28) {
          // Телепорт другого игрока — ставим мгновенно без растягивания
          entry.rig.root.position.set(lx, ly, lz);
          entry.rig.root.quaternion.set(interp.qx, interp.qy, interp.qz, interp.qw);
          entry.smoothOffset.set(0, 0, 0);
          entry.lastRenderPos.set(interp.x, interp.y, interp.z);
        } else {
          // Если был небольшой скачок (например, после экстраполяции), гасим его экспоненциально без «резинки» на ровном ходу
          const speedExpected = Math.max(0.5, Math.hypot(interp.vx, interp.vz) * dt * 2.2);
          if (jump > speedExpected + 0.12) {
            entry.smoothOffset.x += entry.lastRenderPos.x - interp.x;
            entry.smoothOffset.y += entry.lastRenderPos.y - interp.y;
            entry.smoothOffset.z += entry.lastRenderPos.z - interp.z;
          }
          const decay = Math.exp(-12 * dt);
          entry.smoothOffset.multiplyScalar(decay);
          if (entry.smoothOffset.lengthSq() < 0.0001) {
            entry.smoothOffset.set(0, 0, 0);
          }

          const outX = interp.x + entry.smoothOffset.x;
          const outY = interp.y + entry.smoothOffset.y;
          const outZ = interp.z + entry.smoothOffset.z;
          entry.rig.root.position.set(outX - originX, outY, outZ - originZ);
          _qOut.set(interp.qx, interp.qy, interp.qz, interp.qw);
          const rotAlpha = 1 - Math.exp(-22 * dt);
          entry.rig.root.quaternion.slerp(_qOut, rotAlpha);
          entry.lastRenderPos.set(outX, outY, outZ);
        }
      }

      const spec = VEHICLE_SPECS[entry.vehicleId];
      const tuning = remote.profile.tuning;
      const liftBonus = (remote.profile.upgrades.lift ? 0.06 : 0) + tuning.rideHeightCm * 0.01;
      // Совпадает с CarPhysics.getAttachLocalY() в src/game/physics.ts
      const attachLocalY = spec.suspensionRest + liftBonus - 0.14;
      const fallbackSpring = Math.max(0.2, spec.suspensionRest + liftBonus - 0.08);
      const speedMs = interp.speedKmh / 3.6;
      entry.wheelSpin += (speedMs / Math.max(0.25, spec.wheelRadius)) * dt;

      if (entry.rig.isBicycle) {
        entry.rig.wheelMeshes[0].rotation.x = entry.wheelSpin;
        entry.rig.wheelMeshes[1].rotation.x = entry.wheelSpin;
        entry.rig.setBikeVisuals?.(entry.wheelSpin * 0.52);
      } else {
        // Положение колёс, развал, поворот руля и ориентация стоек подвески — как у игрока
        for (let i = 0; i < 4; i++) {
          const piv = entry.rig.wheelPivots[i];
          const wm = entry.rig.wheelMeshes[i];
          if (!piv || !wm) continue;
          const isFront = i < 2;
          const isLeft = i % 2 === 0;
          // В системе машины +Z — вперёд, поэтому левые колёса (FL/RL) имеют отрицательный X
          const localX = (isLeft ? -1 : 1) * spec.trackWidth * 0.5;
          const localZ = isFront ? spec.wheelBase * 0.5 : -spec.wheelBase * 0.5;
          const springLen = interp.wheelSprings ? interp.wheelSprings[i] : fallbackSpring;
          const hubY = attachLocalY - springLen;
          piv.position.set(localX, hubY, localZ);
          const camberDeg = isFront ? tuning.frontCamberDeg : tuning.rearCamberDeg;
          piv.rotation.order = 'YXZ';
          piv.rotation.y = isFront ? interp.steerAngle : 0;
          piv.rotation.z = THREE.MathUtils.degToRad(isLeft ? camberDeg : -camberDeg);
          wm.rotation.x = entry.wheelSpin;

          const strut = entry.rig.strutMeshes[i];
          if (strut) {
            _strutA.set(localX * 0.84, 0.34, localZ);
            _strutB.set(localX * 0.94, hubY, localZ);
            _strutDir.subVectors(_strutB, _strutA);
            const sLen = Math.max(0.05, _strutDir.length());
            strut.position.addVectors(_strutA, _strutB).multiplyScalar(0.5);
            strut.scale.set(1, sLen, 1);
            strut.quaternion.setFromUnitVectors(_up, _strutDir.divideScalar(sLen));
          }
        }
      }

      // Тень под кузовом чужой машины привязана к реальной высоте поверхности под ней
      const groundY = sampleHeight
        ? sampleHeight(interp.x, interp.z)
        : entry.rig.root.position.y - spec.wheelRadius - 0.18;
      entry.rig.contactShadow.position.set(0, groundY - entry.rig.root.position.y + 0.04, 0);

      entry.rig.updateVisuals({
        snowCoat: 0.08,
        lightMode: interp.lightMode,
        braking: interp.braking,
        reversing: interp.reversing,
        steerAngle: interp.steerAngle,
        speedKmh: interp.speedKmh,
        rpm: interp.rpm,
        redlineRpm: spec.redlineRpm,
        fuelFrac: 1,
        tempC: 88,
        gear: interp.gear,
        lowRange: false,
        diffLock: false,
        chainsEquipped: interp.chainsEquipped,
        wipersOn: false,
        dt,
        timeSec,
        weatherFogFactor,
      });
      entry.driverRig.setSteerAngle(interp.steerAngle);

      // Синхронизация прицепа / полуприцепа удалённого игрока
      if (interp.trailerAttached) {
        const wantSemi = isSemiTractorId(entry.vehicleId);
        if (!entry.trailerRig || entry.trailerIsSemi !== wantSemi) {
          if (entry.trailerRig) {
            this.group.remove(entry.trailerRig.root);
            entry.trailerRig.dispose();
          }
          entry.trailerRig = wantSemi
            ? buildSemiTrailerRig(this.tier, this.tex, this.castShadows)
            : buildTrailerRig(this.tier, this.tex, this.castShadows);
          entry.trailerIsSemi = wantSemi;
          this.group.add(entry.trailerRig.root);
        }
        entry.trailerRig.root.visible = true;
        entry.trailerRig.root.position.set(
          interp.trailerX - originX,
          interp.trailerY,
          interp.trailerZ - originZ
        );
        entry.trailerRig.root.quaternion.set(
          interp.trailerQx,
          interp.trailerQy,
          interp.trailerQz,
          interp.trailerQw
        );
        for (const tw of entry.trailerRig.wheelSpinGroups) {
          tw.rotation.x = entry.wheelSpin * 0.9;
        }
      } else if (entry.trailerRig) {
        entry.trailerRig.root.visible = false;
      }

      // Лёгкая синхронизация визуала груза на крыше/в кузове удалённого игрока
      const remoteCargoCount = Math.min(4, Math.max(0, interp.cargoCount ?? 0));
      const remoteCargoKindIdx = Math.min(
        CARGO_KIND_ORDER.length - 1,
        Math.max(0, interp.cargoKindIdx ?? 0)
      );
      const nextCargoKey = `${remoteCargoCount}|${remoteCargoKindIdx}`;
      if (nextCargoKey !== entry.cargoKey) {
        for (const cm of entry.cargoMeshes) {
          entry.rig.cargoRackGroup.remove(cm);
        }
        entry.cargoMeshes = [];
        const kind = CARGO_KIND_ORDER[remoteCargoKindIdx];
        for (let ci = 0; ci < remoteCargoCount; ci++) {
          const m = createCargoObject(kind, this.tier, this.tex);
          const col = ci % 2 === 0 ? -0.32 : 0.32;
          const row = Math.floor(ci / 2) - 0.5;
          m.position.set(col, entry.rig.rackTopY + 0.16, entry.rig.rackCenterZ + row * 0.52);
          entry.rig.cargoRackGroup.add(m);
          entry.cargoMeshes.push(m);
        }
        entry.cargoKey = nextCargoKey;
      }
    }
  }

  public clear(): void {
    for (const id of Array.from(this.entries.keys())) {
      this.removeEntry(id);
    }
  }

  public dispose(): void {
    this.clear();
  }

  private sampleInterpolated(remote: RemoteBufferedCar, renderTs: number): MpCarState {
    const buf = remote.buffer;
    if (buf.length === 0) return remote.latest!;
    if (buf.length === 1) return buf[0].state;

    // Если рендер чуть впереди последнего пакета — мягкая экстраполяция по скорости до 220 мс
    const last = buf[buf.length - 1];
    if (renderTs >= last.sampleTs) {
      const extrapSec = Math.min(0.22, (renderTs - last.sampleTs) * 0.001);
      const s = last.state;
      // Доворачиваем yaw на экстраполируемом отрезке при поворотах
      let qx = s.qx;
      let qy = s.qy;
      let qz = s.qz;
      let qw = s.qw;
      if (Math.abs(s.angVelY) > 0.02 && extrapSec > 0) {
        _qA.set(qx, qy, qz, qw);
        _qB.setFromAxisAngle(_up, s.angVelY * extrapSec * 0.7);
        _qOut.multiplyQuaternions(_qB, _qA).normalize();
        qx = _qOut.x;
        qy = _qOut.y;
        qz = _qOut.z;
        qw = _qOut.w;
      }
      return {
        ...s,
        x: s.x + s.vx * extrapSec,
        y: s.y + s.vy * extrapSec,
        z: s.z + s.vz * extrapSec,
        qx,
        qy,
        qz,
        qw,
      };
    }

    for (let i = buf.length - 2; i >= 0; i--) {
      const a = buf[i];
      const b = buf[i + 1];
      if (renderTs >= a.sampleTs && renderTs <= b.sampleTs) {
        const spanMs = Math.max(1, b.sampleTs - a.sampleTs);
        const dtSec = Math.min(0.25, spanMs * 0.001);
        const t = Math.max(0, Math.min(1, (renderTs - a.sampleTs) / spanMs));

        // Кубическая интерполяция Эрмита с реальными векторами скорости — плавные траектории без углов
        const t2 = t * t;
        const t3 = t2 * t;
        const h00 = 2 * t3 - 3 * t2 + 1;
        const h10 = t3 - 2 * t2 + t;
        const h01 = -2 * t3 + 3 * t2;
        const h11 = t3 - t2;

        const distAB = Math.hypot(b.state.x - a.state.x, b.state.z - a.state.z);
        const useHermite = distAB < 12;
        const ix = useHermite
          ? h00 * a.state.x + h10 * (a.state.vx * dtSec) + h01 * b.state.x + h11 * (b.state.vx * dtSec)
          : THREE.MathUtils.lerp(a.state.x, b.state.x, t);
        const iy = useHermite
          ? h00 * a.state.y + h10 * (a.state.vy * dtSec) + h01 * b.state.y + h11 * (b.state.vy * dtSec)
          : THREE.MathUtils.lerp(a.state.y, b.state.y, t);
        const iz = useHermite
          ? h00 * a.state.z + h10 * (a.state.vz * dtSec) + h01 * b.state.z + h11 * (b.state.vz * dtSec)
          : THREE.MathUtils.lerp(a.state.z, b.state.z, t);

        _qA.set(a.state.qx, a.state.qy, a.state.qz, a.state.qw);
        _qB.set(b.state.qx, b.state.qy, b.state.qz, b.state.qw);
        _qOut.slerpQuaternions(_qA, _qB, t);
        const qx = _qOut.x;
        const qy = _qOut.y;
        const qz = _qOut.z;
        const qw = _qOut.w;

        _qA.set(a.state.trailerQx, a.state.trailerQy, a.state.trailerQz, a.state.trailerQw);
        _qB.set(b.state.trailerQx, b.state.trailerQy, b.state.trailerQz, b.state.trailerQw);
        _qOut.slerpQuaternions(_qA, _qB, t);

        return {
          ...b.state,
          x: ix,
          y: iy,
          z: iz,
          vx: THREE.MathUtils.lerp(a.state.vx, b.state.vx, t),
          vy: THREE.MathUtils.lerp(a.state.vy, b.state.vy, t),
          vz: THREE.MathUtils.lerp(a.state.vz, b.state.vz, t),
          qx,
          qy,
          qz,
          qw,
          speedKmh: THREE.MathUtils.lerp(a.state.speedKmh, b.state.speedKmh, t),
          steerAngle: THREE.MathUtils.lerp(a.state.steerAngle, b.state.steerAngle, t),
          trailerX: THREE.MathUtils.lerp(a.state.trailerX, b.state.trailerX, t),
          trailerY: THREE.MathUtils.lerp(a.state.trailerY, b.state.trailerY, t),
          trailerZ: THREE.MathUtils.lerp(a.state.trailerZ, b.state.trailerZ, t),
          trailerQx: _qOut.x,
          trailerQy: _qOut.y,
          trailerQz: _qOut.z,
          trailerQw: _qOut.w,
          ...(a.state.wheelSprings && b.state.wheelSprings
            ? {
                wheelSprings: [
                  THREE.MathUtils.lerp(a.state.wheelSprings[0], b.state.wheelSprings[0], t),
                  THREE.MathUtils.lerp(a.state.wheelSprings[1], b.state.wheelSprings[1], t),
                  THREE.MathUtils.lerp(a.state.wheelSprings[2], b.state.wheelSprings[2], t),
                  THREE.MathUtils.lerp(a.state.wheelSprings[3], b.state.wheelSprings[3], t),
                ] as [number, number, number, number],
              }
            : {}),
        };
      }
    }

    return buf[0].state;
  }

  private createEntry(profile: MpPlayerProfile, profileKey: string): RemoteCarEntry {
    const spec = VEHICLE_SPECS[profile.vehicleId];
    const owned: VehicleOwnedState = {
      color: profile.color,
      upgrades: profile.upgrades,
      snowCoat: 0.08,
      tuning: profile.tuning,
      owned: true,
      xp: 0,
      odometerKm: 0,
      fuelL: spec.fuelCapacityL,
      wear: { engine: 1, suspension: 1, brakes: 1, tires: 1 },
      livery: profile.livery ?? 'stock',
      rareParts: [],
    };
    const rig = buildCarRig(profile.vehicleId, owned, this.tier, this.tex, this.castShadows);
    // Скрываем локальное зеркало салона у чужих машин (экономит рендер-память)
    rig.rearviewMirrorMesh.visible = false;
    const ch = sanitizeCharacterProfile(profile.character ?? DEFAULT_CHARACTER);
    const seat = getDriverSeatLocalPos(profile.vehicleId, spec);
    const driverRig = buildCharacterRig(ch, this.tier, 'seated', false, seat);
    driverRig.root.position.set(seat.x, seat.y, seat.z);
    rig.bodyGroup.add(driverRig.root);
    const lbl = createNameLabel(profile.name, spec.name);
    lbl.sprite.position.set(0, spec.bodyHeight + 1.05, 0);
    rig.root.add(lbl.sprite);
    this.group.add(rig.root);

    return {
      playerId: profile.id,
      profileKey,
      nameText: profile.name,
      vehicleId: profile.vehicleId,
      rig,
      driverRig,
      trailerRig: null,
      trailerIsSemi: false,
      labelSprite: lbl.sprite,
      labelTex: lbl.tex,
      labelMat: lbl.mat,
      wheelSpin: 0,
      cargoKey: '0|0',
      cargoMeshes: [],
      lastRenderPos: new THREE.Vector3(),
      smoothOffset: new THREE.Vector3(),
      initialized: false,
    };
  }

  private removeEntry(playerId: string): void {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    entry.rig.root.remove(entry.labelSprite);
    entry.labelTex.dispose();
    entry.labelMat.dispose();
    entry.rig.bodyGroup.remove(entry.driverRig.root);
    entry.driverRig.dispose();
    this.group.remove(entry.rig.root);
    entry.rig.dispose();
    if (entry.trailerRig) {
      this.group.remove(entry.trailerRig.root);
      entry.trailerRig.dispose();
    }
    this.entries.delete(playerId);
  }
}
