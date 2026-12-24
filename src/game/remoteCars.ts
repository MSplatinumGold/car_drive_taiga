import * as THREE from 'three';
import { buildCarRig, buildTrailerRig, type CarRig, type TrailerRig } from './carBuilder';
import { VEHICLE_SPECS } from './constants';
import type { ProceduralTextureSet } from './textures';
import type { MaterialTier, VehicleId, VehicleOwnedState } from './types';
import type { MpCarState, MpPlayerProfile } from '../shared/multiplayerProtocol';
import type { RemoteBufferedCar } from './multiplayerClient';

interface RemoteCarEntry {
  playerId: string;
  profileKey: string;
  nameText: string;
  vehicleId: VehicleId;
  rig: CarRig;
  trailerRig: TrailerRig | null;
  labelSprite: THREE.Sprite;
  labelTex: THREE.CanvasTexture;
  labelMat: THREE.SpriteMaterial;
  wheelSpin: number;
  lastRenderPos: THREE.Vector3;
  initialized: boolean;
}

const _qA = new THREE.Quaternion();
const _qB = new THREE.Quaternion();
const _qOut = new THREE.Quaternion();

function makeProfileKey(p: MpPlayerProfile): string {
  const up = Object.entries(p.upgrades)
    .filter(([, v]) => v)
    .map(([k]) => k)
    .sort()
    .join(',');
  return `${p.vehicleId}|${p.color}|${up}|${p.tuning.rideHeightCm.toFixed(1)}|${p.tuning.frontCamberDeg.toFixed(1)}|${p.tuning.rearCamberDeg.toFixed(1)}`;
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

  public update(
    remotes: Map<string, RemoteBufferedCar>,
    originX: number,
    originZ: number,
    dt: number,
    timeSec: number,
    weatherFogFactor: number
  ): void {
    // Удаляем вышедших игроков
    for (const id of Array.from(this.entries.keys())) {
      if (!remotes.has(id)) {
        this.removeEntry(id);
      }
    }

    const nowPerf = performance.now();
    // Задержка рендера 95 мс даёт плавную интерполяцию при 20 Гц рассылке с сервера
    const renderTs = nowPerf - 95;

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
        entry.initialized = true;
      } else {
        const dx = interp.x - entry.lastRenderPos.x;
        const dz = interp.z - entry.lastRenderPos.z;
        const jump = Math.hypot(dx, dz);
        if (jump > 28) {
          // Телепорт другого игрока — ставим мгновенно без растягивания
          entry.rig.root.position.set(lx, ly, lz);
          entry.rig.root.quaternion.set(interp.qx, interp.qy, interp.qz, interp.qw);
        } else {
          const posAlpha = 1 - Math.exp(-16 * dt);
          entry.rig.root.position.x = THREE.MathUtils.lerp(entry.rig.root.position.x, lx, posAlpha);
          entry.rig.root.position.y = THREE.MathUtils.lerp(entry.rig.root.position.y, ly, posAlpha);
          entry.rig.root.position.z = THREE.MathUtils.lerp(entry.rig.root.position.z, lz, posAlpha);
          _qOut.set(interp.qx, interp.qy, interp.qz, interp.qw);
          entry.rig.root.quaternion.slerp(_qOut, posAlpha);
        }
        entry.lastRenderPos.set(interp.x, interp.y, interp.z);
      }

      const spec = VEHICLE_SPECS[entry.vehicleId];
      const tuning = remote.profile.tuning;
      const rideOffM = tuning.rideHeightCm * 0.01;
      const speedMs = interp.speedKmh / 3.6;
      entry.wheelSpin += (speedMs / Math.max(0.25, spec.wheelRadius)) * dt;

      // Положение колёс + визуальный развал и поворот руля
      for (let i = 0; i < 4; i++) {
        const piv = entry.rig.wheelPivots[i];
        const wm = entry.rig.wheelMeshes[i];
        if (!piv || !wm) continue;
        const isFront = i < 2;
        const isLeft = i % 2 === 0;
        const sideSign = isLeft ? 1 : -1;
        piv.position.set(
          sideSign * spec.trackWidth * 0.5,
          -spec.suspensionRest * 0.55 - rideOffM * 0.45,
          isFront ? spec.wheelBase * 0.5 : -spec.wheelBase * 0.5
        );
        const camberDeg = isFront ? tuning.frontCamberDeg : tuning.rearCamberDeg;
        const camberRad = (camberDeg * Math.PI) / 180;
        piv.rotation.order = 'YXZ';
        piv.rotation.y = isFront ? interp.steerAngle : 0;
        piv.rotation.z = sideSign * -camberRad;
        wm.rotation.x = entry.wheelSpin;
      }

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

      // Синхронизация прицепа удалённого игрока
      if (interp.trailerAttached) {
        if (!entry.trailerRig) {
          entry.trailerRig = buildTrailerRig(this.tier, this.tex, this.castShadows);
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

    // Если рендер чуть впереди последнего пакета — мягкая экстраполяция до 160 мс
    const last = buf[buf.length - 1];
    if (renderTs >= last.recvTs) {
      const extrapSec = Math.min(0.16, (renderTs - last.recvTs) * 0.001);
      const s = last.state;
      return {
        ...s,
        x: s.x + s.vx * extrapSec,
        y: s.y + s.vy * extrapSec,
        z: s.z + s.vz * extrapSec,
      };
    }

    for (let i = buf.length - 2; i >= 0; i--) {
      const a = buf[i];
      const b = buf[i + 1];
      if (renderTs >= a.recvTs && renderTs <= b.recvTs) {
        const span = Math.max(1, b.recvTs - a.recvTs);
        const t = Math.max(0, Math.min(1, (renderTs - a.recvTs) / span));
        _qA.set(a.state.qx, a.state.qy, a.state.qz, a.state.qw);
        _qB.set(b.state.qx, b.state.qy, b.state.qz, b.state.qw);
        _qOut.slerpQuaternions(_qA, _qB, t);
        return {
          ...b.state,
          x: THREE.MathUtils.lerp(a.state.x, b.state.x, t),
          y: THREE.MathUtils.lerp(a.state.y, b.state.y, t),
          z: THREE.MathUtils.lerp(a.state.z, b.state.z, t),
          qx: _qOut.x,
          qy: _qOut.y,
          qz: _qOut.z,
          qw: _qOut.w,
          speedKmh: THREE.MathUtils.lerp(a.state.speedKmh, b.state.speedKmh, t),
          steerAngle: THREE.MathUtils.lerp(a.state.steerAngle, b.state.steerAngle, t),
          trailerX: THREE.MathUtils.lerp(a.state.trailerX, b.state.trailerX, t),
          trailerY: THREE.MathUtils.lerp(a.state.trailerY, b.state.trailerY, t),
          trailerZ: THREE.MathUtils.lerp(a.state.trailerZ, b.state.trailerZ, t),
        };
      }
    }

    return buf[0].state;
  }

  private createEntry(profile: MpPlayerProfile, profileKey: string): RemoteCarEntry {
    const owned: VehicleOwnedState = {
      color: profile.color,
      upgrades: profile.upgrades,
      snowCoat: 0.08,
      tuning: profile.tuning,
    };
    const rig = buildCarRig(profile.vehicleId, owned, this.tier, this.tex, this.castShadows);
    // Скрываем локальное зеркало салона у чужих машин (экономит рендер-память)
    rig.rearviewMirrorMesh.visible = false;
    const spec = VEHICLE_SPECS[profile.vehicleId];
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
      trailerRig: null,
      labelSprite: lbl.sprite,
      labelTex: lbl.tex,
      labelMat: lbl.mat,
      wheelSpin: 0,
      lastRenderPos: new THREE.Vector3(),
      initialized: false,
    };
  }

  private removeEntry(playerId: string): void {
    const entry = this.entries.get(playerId);
    if (!entry) return;
    entry.rig.root.remove(entry.labelSprite);
    entry.labelTex.dispose();
    entry.labelMat.dispose();
    this.group.remove(entry.rig.root);
    entry.rig.dispose();
    if (entry.trailerRig) {
      this.group.remove(entry.trailerRig.root);
      entry.trailerRig.dispose();
    }
    this.entries.delete(playerId);
  }
}
