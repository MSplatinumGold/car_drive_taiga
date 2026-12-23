import * as THREE from 'three';
import type { WheelSimState } from './physics';
import type { ProceduralTextureSet } from './textures';
import type { TrackMode, WeatherType } from './types';
import type { WorldRuntime } from './worldRuntime';

interface SprayParticle {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  kind: 'snow' | 'exhaust' | 'smoke';
}

export class SnowEffectsSystem {
  public readonly group = new THREE.Group();

  // Dynamic snow track RenderTarget (high / ultra)
  public trackRT: THREE.WebGLRenderTarget | null = null;
  public trackMode: TrackMode = 'off';
  public readonly trackWorldSize = 86;
  public readonly trackCenter = new THREE.Vector2(0, 0);
  private trackScene: THREE.Scene | null = null;
  private trackCamera: THREE.OrthographicCamera | null = null;
  private trackFadeMesh: THREE.Mesh | null = null;
  private trackStamps: THREE.Mesh[] = [];
  private trackClearNeeded = true;

  // Lightweight pooled decals (low / medium)
  private decalPool: THREE.InstancedMesh | null = null;
  private decalCursor = 0;
  private decalCount = 0;
  private lastStampPos: THREE.Vector3[] = [
    new THREE.Vector3(999, 0, 999),
    new THREE.Vector3(999, 0, 999),
    new THREE.Vector3(999, 0, 999),
    new THREE.Vector3(999, 0, 999),
  ];

  // Falling snowfall volume (3D wrap cube around camera)
  private snowPoints: THREE.Points | null = null;
  private snowGeo: THREE.BufferGeometry | null = null;
  private snowMat: THREE.PointsMaterial | null = null;
  private snowCount = 0;
  private snowVelocities: Float32Array | null = null;
  private readonly snowBox = 58;

  // Rooster tails + exhaust steam
  private sprayPoints: THREE.Points | null = null;
  private sprayGeo: THREE.BufferGeometry | null = null;
  private sprayMat: THREE.PointsMaterial | null = null;
  private sprayPool: SprayParticle[] = [];
  private sprayMax = 0;
  private exhaustTimer = 0;

  private readonly _mat4 = new THREE.Matrix4();
  private readonly _pos = new THREE.Vector3();
  private readonly _quat = new THREE.Quaternion();
  private readonly _scale = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _norm = { x: 0, y: 1, z: 0 };
  private readonly _normVec = new THREE.Vector3(0, 1, 0);

  public configure(
    trackMode: TrackMode,
    snowCount: number,
    sprayMax: number,
    tex: ProceduralTextureSet
  ): void {
    this.disposeDynamic();
    this.trackMode = trackMode;

    // 1. World-locked grooved winter tire tracks (crisp on Low/Medium/High/Ultra, zero swimming/crawling!)
    if (trackMode !== 'off') {
      this.decalCount =
        trackMode === 'rt1024'
          ? 1400
          : trackMode === 'rt512'
          ? 900
          : 520;
      const geo = new THREE.PlaneGeometry(0.38, 0.92);
      geo.rotateX(-Math.PI / 2);
      const mat = new THREE.MeshBasicMaterial({
        map: tex.tireTrack,
        color: 0xffffff,
        transparent: true,
        opacity: trackMode === 'rt1024' ? 0.88 : trackMode === 'rt512' ? 0.82 : 0.72,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -2,
      });
      this.decalPool = new THREE.InstancedMesh(geo, mat, this.decalCount);
      this.decalPool.frustumCulled = false;
      this.decalPool.renderOrder = 1;
      this._mat4.makeScale(0, 0, 0);
      for (let i = 0; i < this.decalCount; i++) {
        this.decalPool.setMatrixAt(i, this._mat4);
      }
      this.decalPool.instanceMatrix.needsUpdate = true;
      this.group.add(this.decalPool);
      this.decalCursor = 0;
      for (let i = 0; i < 4; i++) this.lastStampPos[i].set(9999, 0, 9999);
    }

    // 2. Falling 3D snowfall volume
    this.snowCount = Math.max(0, snowCount);
    if (this.snowCount > 0) {
      const positions = new Float32Array(this.snowCount * 3);
      const vels = new Float32Array(this.snowCount * 3);
      for (let i = 0; i < this.snowCount; i++) {
        positions[i * 3] = (Math.random() - 0.5) * this.snowBox;
        positions[i * 3 + 1] = Math.random() * 28;
        positions[i * 3 + 2] = (Math.random() - 0.5) * this.snowBox;
        vels[i * 3] = (Math.random() - 0.5) * 1.4;
        vels[i * 3 + 1] = -(2.2 + Math.random() * 2.5);
        vels[i * 3 + 2] = (Math.random() - 0.5) * 1.4;
      }
      this.snowGeo = new THREE.BufferGeometry();
      this.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      this.snowVelocities = vels;
      this.snowMat = new THREE.PointsMaterial({
        map: tex.snowflake,
        color: 0xeaf4ff,
        size: 0.24,
        transparent: true,
        opacity: 0.82,
        depthWrite: false,
        sizeAttenuation: true,
      });
      this.snowPoints = new THREE.Points(this.snowGeo, this.snowMat);
      this.snowPoints.frustumCulled = false;
      this.group.add(this.snowPoints);
    }

    // 3. Wheel snow spray + exhaust steam + engine smoke
    this.sprayMax = Math.max(0, sprayMax);
    this.sprayPool = [];
    if (this.sprayMax > 0) {
      for (let i = 0; i < this.sprayMax; i++) {
        this.sprayPool.push({
          active: false,
          x: 0,
          y: -999,
          z: 0,
          vx: 0,
          vy: 0,
          vz: 0,
          age: 0,
          life: 1,
          size: 0.5,
          kind: 'snow',
        });
      }
      const posArr = new Float32Array(this.sprayMax * 3);
      const colArr = new Float32Array(this.sprayMax * 3);
      for (let i = 0; i < this.sprayMax; i++) {
        posArr[i * 3 + 1] = -999;
        colArr[i * 3] = 0.9;
        colArr[i * 3 + 1] = 0.94;
        colArr[i * 3 + 2] = 0.98;
      }
      this.sprayGeo = new THREE.BufferGeometry();
      this.sprayGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
      this.sprayGeo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      this.sprayMat = new THREE.PointsMaterial({
        map: tex.puff,
        size: 1.55,
        vertexColors: true,
        transparent: true,
        opacity: 0.55,
        depthWrite: false,
        sizeAttenuation: true,
      });
      this.sprayPoints = new THREE.Points(this.sprayGeo, this.sprayMat);
      this.sprayPoints.frustumCulled = false;
      this.group.add(this.sprayPoints);
    }
  }

  private spawnSpray(
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    life: number,
    kind: SprayParticle['kind']
  ): void {
    for (let i = 0; i < this.sprayPool.length; i++) {
      const p = this.sprayPool[i];
      if (!p.active) {
        p.active = true;
        p.x = x;
        p.y = y;
        p.z = z;
        p.vx = vx;
        p.vy = vy;
        p.vz = vz;
        p.age = 0;
        p.life = life;
        p.kind = kind;
        return;
      }
    }
  }

  public update(params: {
    dt: number;
    renderer: THREE.WebGLRenderer;
    cameraPos: THREE.Vector3;
    carPos: THREE.Vector3;
    carVel: THREE.Vector3;
    carHeading: number;
    wheels: WheelSimState[];
    weather: WeatherType;
    season?: 'winter' | 'thaw' | 'autumn';
    world: WorldRuntime;
    exhaustWorld: THREE.Vector3;
    engineRunning: boolean;
    throttle: number;
    isSoftwareGl: boolean;
  }): void {
    const { dt, cameraPos, carPos, carVel, wheels, weather, world } = params;
    const season = params.season ?? 'winter';

    // 1. Update snowfall / thaw sleet / autumn rain volume wrapped around camera
    if (this.snowPoints && this.snowGeo && this.snowVelocities && this.snowMat) {
      const activeRatio =
        weather === 'clear'
          ? 0.14
          : weather === 'fog'
          ? 0.36
          : weather === 'diamond_dust'
          ? 0.72
          : weather === 'snow'
          ? 0.65
          : 1.0;
      const windX =
        weather === 'blizzard'
          ? 11.5
          : weather === 'snow'
          ? 2.4
          : weather === 'diamond_dust'
          ? 0.9
          : 0.45;
      const windZ =
        weather === 'blizzard'
          ? 4.8
          : weather === 'snow'
          ? 1.1
          : weather === 'diamond_dust'
          ? 0.5
          : 0.2;
      this.snowMat.opacity =
        season === 'autumn'
          ? weather === 'clear'
            ? 0.0
            : 0.48
          : weather === 'clear'
          ? 0.38
          : weather === 'fog'
          ? 0.32
          : weather === 'diamond_dust'
          ? 0.9
          : weather === 'snow'
          ? 0.78
          : 0.92;
      this.snowMat.size =
        season === 'autumn'
          ? 0.14
          : season === 'thaw'
          ? 0.19
          : weather === 'blizzard'
          ? 0.28
          : weather === 'diamond_dust'
          ? 0.13
          : weather === 'fog'
          ? 0.18
          : 0.23;
      this.snowMat.color.setHex(
        season === 'autumn'
          ? 0x9fb4c8
          : season === 'thaw'
          ? 0xcbd5e1
          : weather === 'diamond_dust'
          ? 0xdcf4ff
          : 0xeaf4ff
      );

      const fallMult =
        (season === 'autumn' ? 2.6 : season === 'thaw' ? 1.55 : 1.0) *
        (weather === 'blizzard' ? 1.65 : weather === 'diamond_dust' ? 0.38 : weather === 'fog' ? 0.55 : 1.0);

      const attr = this.snowGeo.attributes.position as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const halfBox = this.snowBox * 0.5;
      const maxH = 26;
      const visibleCount = Math.floor(this.snowCount * activeRatio);
      this.snowGeo.setDrawRange(0, visibleCount);

      for (let i = 0; i < visibleCount; i++) {
        const i3 = i * 3;
        let px = arr[i3] + (this.snowVelocities[i3] + windX) * dt;
        let py = arr[i3 + 1] + this.snowVelocities[i3 + 1] * fallMult * dt;
        let pz = arr[i3 + 2] + (this.snowVelocities[i3 + 2] + windZ) * dt;

        // Wrap around camera cleanly
        while (px - cameraPos.x > halfBox) px -= this.snowBox;
        while (px - cameraPos.x < -halfBox) px += this.snowBox;
        while (pz - cameraPos.z > halfBox) pz -= this.snowBox;
        while (pz - cameraPos.z < -halfBox) pz += this.snowBox;
        if (py < cameraPos.y - 6 || py > cameraPos.y + maxH) {
          py = cameraPos.y + maxH - Math.random() * 2;
        }
        arr[i3] = px;
        arr[i3 + 1] = py;
        arr[i3 + 2] = pz;
      }
      attr.needsUpdate = true;
    }

    // 2. Spawn wheel snow rooster tails
    const speed = Math.hypot(carVel.x, carVel.z);
    for (let i = 0; i < 4; i++) {
      const w = wheels[i];
      if (!w.grounded) continue;
      const intensity =
        (w.surface === 'deep_snow'
          ? 1.25
          : w.surface === 'packed_snow'
          ? 0.72
          : w.surface === 'ice'
          ? 0.42
          : w.surface === 'asphalt'
          ? 0.04
          : 0.25) *
        (Math.min(1.2, speed / 9.5) * 0.65 + Math.min(1.4, w.slipMag) * 1.1);
      if (intensity > 0.1 && Math.random() < intensity * dt * 36) {
        this.spawnSpray(
          w.contactPoint.x + (Math.random() - 0.5) * 0.25,
          w.contactPoint.y + 0.14,
          w.contactPoint.z + (Math.random() - 0.5) * 0.25,
          -carVel.x * 0.26 + (Math.random() - 0.5) * 2.8,
          1.35 + Math.random() * (2.0 + intensity * 1.45),
          -carVel.z * 0.26 + (Math.random() - 0.5) * 2.8,
          0.48 + Math.random() * 0.48,
          'snow'
        );
      }
    }

    // Exhaust steam (cold winter vapor!)
    if (params.engineRunning) {
      this.exhaustTimer += dt * (4 + params.throttle * 14);
      if (this.exhaustTimer >= 1) {
        this.exhaustTimer = 0;
        this.spawnSpray(
          params.exhaustWorld.x,
          params.exhaustWorld.y,
          params.exhaustWorld.z,
          (Math.random() - 0.5) * 0.5,
          0.7 + Math.random() * 0.6,
          (Math.random() - 0.5) * 0.5,
          0.65 + Math.random() * 0.45,
          'exhaust'
        );
      }
    }

    // Update spray pool positions & colors
    if (this.sprayPoints && this.sprayGeo) {
      const posAttr = this.sprayGeo.attributes.position as THREE.BufferAttribute;
      const colAttr = this.sprayGeo.attributes.color as THREE.BufferAttribute;
      const pa = posAttr.array as Float32Array;
      const ca = colAttr.array as Float32Array;
      for (let i = 0; i < this.sprayPool.length; i++) {
        const p = this.sprayPool[i];
        const i3 = i * 3;
        if (!p.active) {
          pa[i3 + 1] = -999;
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.active = false;
          pa[i3 + 1] = -999;
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        if (p.kind === 'snow') {
          p.vy -= 4.2 * dt;
        } else {
          p.vy += 0.35 * dt;
        }
        p.vx *= Math.exp(-1.8 * dt);
        p.vz *= Math.exp(-1.8 * dt);

        const fade = 1 - p.age / p.life;
        pa[i3] = p.x;
        pa[i3 + 1] = p.y;
        pa[i3 + 2] = p.z;
        if (p.kind === 'smoke') {
          ca[i3] = 0.28 * fade;
          ca[i3 + 1] = 0.3 * fade;
          ca[i3 + 2] = 0.34 * fade;
        } else if (p.kind === 'exhaust') {
          ca[i3] = 0.72 * fade;
          ca[i3 + 1] = 0.76 * fade;
          ca[i3 + 2] = 0.82 * fade;
        } else {
          ca[i3] = 0.92 * fade;
          ca[i3 + 1] = 0.96 * fade;
          ca[i3 + 2] = 1.0 * fade;
        }
      }
      posAttr.needsUpdate = true;
      colAttr.needsUpdate = true;
    }

    // 3. World-locked persistent tire tracks aligned to actual wheel travel direction!
    if (this.decalPool && this.trackMode !== 'off') {
      let updated = false;
      const spacing = this.trackMode === 'rt1024' ? 0.36 : this.trackMode === 'rt512' ? 0.42 : 0.48;
      for (let i = 0; i < 4; i++) {
        const w = wheels[i];
        if (!w.grounded || w.surface === 'gravel' || w.surface === 'asphalt') {
          this.lastStampPos[i].set(9999, 0, 9999);
          continue;
        }
        const prev = this.lastStampPos[i];
        if (prev.x > 9000) {
          prev.copy(w.contactPoint);
          continue;
        }
        const dx = w.contactPoint.x - prev.x;
        const dz = w.contactPoint.z - prev.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 6) {
          // Телепорт или респавн — просто переносим точку без растянутого следа
          prev.copy(w.contactPoint);
          continue;
        }
        if (dist >= spacing) {
          const midX = (prev.x + w.contactPoint.x) * 0.5;
          const midZ = (prev.z + w.contactPoint.z) * 0.5;
          const travelYaw = Math.atan2(dx, dz);
          prev.copy(w.contactPoint);
          const gy = world.sampleHeight(midX, midZ);
          world.sampleNormal(midX, midZ, this._norm);
          this._pos.set(midX, gy + 0.022, midZ);
          this._normVec.set(this._norm.x, this._norm.y, this._norm.z).normalize();
          this._quat.setFromUnitVectors(this._up, this._normVec);
          const qYaw = new THREE.Quaternion().setFromAxisAngle(this._up, travelYaw);
          this._quat.multiply(qYaw);
          const widthScale = w.surface === 'deep_snow' ? 1.18 : w.surface === 'ice' ? 0.82 : 0.96;
          // Базовая длина плоскости 0.92м — слегка перекрываем отрезок, чтобы не было разрывов
          const lenScale = Math.max(0.45, (dist * 1.18) / 0.92);
          this._scale.set(widthScale, 1, lenScale);
          this._mat4.compose(this._pos, this._quat, this._scale);
          this.decalPool.setMatrixAt(this.decalCursor, this._mat4);
          this.decalCursor = (this.decalCursor + 1) % this.decalCount;
          updated = true;
        }
      }
      if (updated) {
        this.decalPool.instanceMatrix.needsUpdate = true;
      }
    }
    void params.carHeading;
    void carPos;
  }

  public shiftOrigin(shiftX: number, shiftZ: number): void {
    for (let i = 0; i < 4; i++) {
      if (this.lastStampPos[i].x < 9000) {
        this.lastStampPos[i].x -= shiftX;
        this.lastStampPos[i].z -= shiftZ;
      }
    }
    if (this.sprayPool.length > 0 && this.sprayGeo) {
      const posAttr = this.sprayGeo.attributes.position as THREE.BufferAttribute;
      const pa = posAttr.array as Float32Array;
      for (let i = 0; i < this.sprayPool.length; i++) {
        const p = this.sprayPool[i];
        if (!p.active) continue;
        p.x -= shiftX;
        p.z -= shiftZ;
        pa[i * 3] = p.x;
        pa[i * 3 + 2] = p.z;
      }
      posAttr.needsUpdate = true;
    }
    if (this.decalPool && this.decalCount > 0) {
      for (let i = 0; i < this.decalCount; i++) {
        this.decalPool.getMatrixAt(i, this._mat4);
        const e = this._mat4.elements;
        // Пустые декали имеют нулевой масштаб и не требуют сдвига
        if (e[0] === 0 && e[5] === 0 && e[10] === 0) continue;
        e[12] -= shiftX;
        e[14] -= shiftZ;
        this.decalPool.setMatrixAt(i, this._mat4);
      }
      this.decalPool.instanceMatrix.needsUpdate = true;
    }
  }

  public clearTracks(): void {
    for (let i = 0; i < 4; i++) this.lastStampPos[i].set(9999, 0, 9999);
    if (this.decalPool && this.decalCount > 0) {
      this._mat4.makeScale(0, 0, 0);
      for (let i = 0; i < this.decalCount; i++) {
        this.decalPool.setMatrixAt(i, this._mat4);
      }
      this.decalPool.instanceMatrix.needsUpdate = true;
      this.decalCursor = 0;
    }
  }

  private disposeDynamic(): void {
    if (this.trackRT) {
      this.trackRT.dispose();
      this.trackRT = null;
    }
    this.trackStamps = [];
    this.trackScene = null;
    this.trackCamera = null;
    if (this.decalPool) {
      this.group.remove(this.decalPool);
      this.decalPool.geometry.dispose();
      (this.decalPool.material as THREE.Material).dispose();
      this.decalPool = null;
    }
    if (this.snowPoints) {
      this.group.remove(this.snowPoints);
      this.snowGeo?.dispose();
      this.snowMat?.dispose();
      this.snowPoints = null;
      this.snowGeo = null;
      this.snowMat = null;
    }
    if (this.sprayPoints) {
      this.group.remove(this.sprayPoints);
      this.sprayGeo?.dispose();
      this.sprayMat?.dispose();
      this.sprayPoints = null;
      this.sprayGeo = null;
      this.sprayMat = null;
    }
  }

  public dispose(): void {
    this.disposeDynamic();
  }
}
