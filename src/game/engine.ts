import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { TaigaAudioEngine } from './audio';
import { buildCarRig, buildTrailerRig, CarRig, createCargoObject, TrailerRig } from './carBuilder';
import {
  CARGO_TEMPLATES,
  DELIVERY_ORDERS,
  getLocationById,
  GRAPHICS_PRESETS,
  RADIO_LABELS,
  SEASON_LABELS,
  UPGRADE_CATALOG,
  VEHICLE_SPECS,
  WORLD_LOCATIONS,
} from './constants';
import { buildEnvironment, EnvironmentBundle } from './environmentBuilder';
import { VehiclePhysics } from './physics';
import { SnowEffectsSystem } from './snowSystem';
import {
  detectSoftwareWebGL,
  loadSaveState,
  persistSaveState,
  recommendInitialPreset,
} from './storage';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import type {
  ActiveOrderState,
  AudioSettings,
  CameraMode,
  DamageState,
  DeliveryOrder,
  GamePhase,
  GraphicsPresetId,
  GraphicsSettings,
  HudMode,
  HudSnapshot,
  LightMode,
  LocationId,
  MobileHudMode,
  PhysicsSettings,
  RadioMode,
  RoadEventData,
  SaveState,
  SeasonType,
  TimeOfDay,
  TouchInputState,
  UpgradeId,
  VehicleId,
  WeatherType,
} from './types';
import { TaigaWorldData } from './worldData';

const FIXED_DT = 1 / 120;
const CAMERA_ORDER: CameraMode[] = [
  'chase_far',
  'chase_near',
  'hood',
  'cockpit',
  'orbit',
];
const HUD_ORDER: HudMode[] = ['full', 'minimal', 'cockpit'];
const TIME_ORDER: TimeOfDay[] = [
  'morning',
  'day',
  'sunset',
  'blue_hour',
  'aurora',
  'night',
  'overcast',
];
const WEATHER_ORDER: WeatherType[] = ['clear', 'snow', 'blizzard', 'fog', 'diamond_dust'];
const SEASON_ORDER: SeasonType[] = ['winter', 'thaw', 'autumn'];
const RADIO_ORDER: RadioMode[] = ['off', 'static', 'cassette', 'retro'];

const TIME_CONFIGS: Record<
  TimeOfDay,
  {
    top: number;
    horizon: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    fogColor: number;
    exposure: number;
    outpostGlow: number;
    nightFactor: number;
    auroraIntensity: number;
    cloudDensity: number;
    envIntensity: number;
  }
> = {
  morning: {
    top: 0x3b6da3,
    horizon: 0xcfb9b4,
    sunColor: 0xffd7b0,
    sunIntensity: 1.28,
    sunPos: [140, 66, 110],
    hemiSky: 0x9dc0e3,
    hemiGround: 0x5c6d82,
    hemiIntensity: 0.78,
    fogColor: 0xbac0cc,
    exposure: 0.96,
    outpostGlow: 0.45,
    nightFactor: 0.0,
    auroraIntensity: 0.0,
    cloudDensity: 0.36,
    envIntensity: 0.34,
  },
  day: {
    top: 0x3669a6,
    horizon: 0xbad0e3,
    sunColor: 0xfff2dc,
    sunIntensity: 1.18,
    sunPos: [110, 145, 95],
    hemiSky: 0xa6c4e3,
    hemiGround: 0x5d6e85,
    hemiIntensity: 0.72,
    fogColor: 0xb0c4d8,
    exposure: 0.9,
    outpostGlow: 0.12,
    nightFactor: 0.0,
    auroraIntensity: 0.0,
    cloudDensity: 0.28,
    envIntensity: 0.42,
  },
  sunset: {
    top: 0x28436e,
    horizon: 0xcc8e6d,
    sunColor: 0xffb36b,
    sunIntensity: 1.48,
    sunPos: [-165, 44, -110],
    hemiSky: 0x7c9bc4,
    hemiGround: 0x4c5368,
    hemiIntensity: 0.88,
    fogColor: 0xa48883,
    exposure: 1.04,
    outpostGlow: 0.95,
    nightFactor: 0.25,
    auroraIntensity: 0.06,
    cloudDensity: 0.44,
    envIntensity: 0.16,
  },
  blue_hour: {
    top: 0x0d2147,
    horizon: 0x3b5882,
    sunColor: 0x7ba7e0,
    sunIntensity: 0.56,
    sunPos: [-130, 32, 120],
    hemiSky: 0x3e6299,
    hemiGround: 0x1b2438,
    hemiIntensity: 0.52,
    fogColor: 0x243859,
    exposure: 0.98,
    outpostGlow: 1.35,
    nightFactor: 0.72,
    auroraIntensity: 0.16,
    cloudDensity: 0.3,
    envIntensity: 0.08,
  },
  aurora: {
    top: 0x04121f,
    horizon: 0x10363c,
    sunColor: 0x5be8b4,
    sunIntensity: 0.48,
    sunPos: [-60, 110, -140],
    hemiSky: 0x1c695a,
    hemiGround: 0x0b1620,
    hemiIntensity: 0.44,
    fogColor: 0x0c2129,
    exposure: 1.04,
    outpostGlow: 1.55,
    nightFactor: 1.0,
    auroraIntensity: 0.95,
    cloudDensity: 0.08,
    envIntensity: 0.05,
  },
  night: {
    top: 0x060f1f,
    horizon: 0x13243b,
    sunColor: 0x86aee0,
    sunIntensity: 0.42,
    sunPos: [-80, 95, -130],
    hemiSky: 0x2a456e,
    hemiGround: 0x101824,
    hemiIntensity: 0.38,
    fogColor: 0x0f1b2e,
    exposure: 1.02,
    outpostGlow: 1.65,
    nightFactor: 1.0,
    auroraIntensity: 0.3,
    cloudDensity: 0.16,
    envIntensity: 0.04,
  },
  overcast: {
    top: 0x4f5c6c,
    horizon: 0x8f9aa8,
    sunColor: 0xd0d9e3,
    sunIntensity: 0.78,
    sunPos: [40, 130, 80],
    hemiSky: 0x9aa8b8,
    hemiGround: 0x495360,
    hemiIntensity: 0.85,
    fogColor: 0x8a95a3,
    exposure: 0.94,
    outpostGlow: 0.65,
    nightFactor: 0.0,
    auroraIntensity: 0.0,
    cloudDensity: 0.95,
    envIntensity: 0.24,
  },
};

export interface TaigaEngineCallbacks {
  onHudUpdate: (snap: HudSnapshot) => void;
  onSaveUpdate: (save: SaveState) => void;
}

export class TaigaGameEngine {
  private readonly mountEl: HTMLElement;
  private readonly callbacks: TaigaEngineCallbacks;
  public readonly isSoftwareGl: boolean;
  public readonly gpuName: string;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private pmremTex: THREE.Texture | null = null;
  private composer: EffectComposer | null = null;
  private bloomPass: UnrealBloomPass | null = null;
  private vignettePass: ShaderPass | null = null;

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private headlightSpots: THREE.SpotLight[] = [];
  private fog: THREE.FogExp2;

  private world: TaigaWorldData;
  private textures: ProceduralTextureSet;
  private env: EnvironmentBundle;
  private snow: SnowEffectsSystem;
  private carRig: CarRig;
  private trailerRig: TrailerRig;
  private physics: VehiclePhysics;
  private audio = new TaigaAudioEngine();

  private winchLine: THREE.Line;
  private droppedMeshes = new Map<number, THREE.Object3D>();
  private rackMeshes = new Map<number, THREE.Object3D>();

  public save: SaveState;
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase_far';
  private lightMode: LightMode = 1;
  private wipersOn = true;
  private heaterOn = true;
  private frostLevel = 0.08;
  private radioMode: RadioMode = 'off';
  private mirrorRT: THREE.WebGLRenderTarget | null = null;
  private rearCam: THREE.PerspectiveCamera;
  private activeOrder: ActiveOrderState | null = null;
  private orderTimerSec = 0;

  // Input state
  private held = new Set<string>();
  private touch: TouchInputState = {
    throttle: 0,
    brake: 0,
    steer: 0,
    handbrake: false,
    winch: false,
  };
  private orbitYaw = 0.6;
  private orbitPitch = 0.25;
  private lookYawOffset = 0;
  private lookPitchOffset = 0;
  private lookIdleTimer = 0;
  private pointerDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerNDC = new THREE.Vector2(0, 0);
  private readonly _zeroNDC = new THREE.Vector2(0, 0);
  private pointerMoved = false;
  private raycaster = new THREE.Raycaster();
  private prevWinchHeld = false;

  // Dynamic cycle & LOD timers + NFS speed FX
  private dynamicTimeTimer = 0;
  private dynamicWeatherTimer = 0;
  private lodUpdateTimer = 0;
  private speedFxIntensity = 0;

  // Camera smoothing, zoom & shake
  private camPos = new THREE.Vector3(0, 6, -12);
  private camTarget = new THREE.Vector3(0, 1, 0);
  private camOffset = new THREE.Vector3(0, 3.1, -7.6);
  private lookAheadOffset = new THREE.Vector3(0, 0.9, 3.2);
  private cameraZoom = 1.0;
  private cameraZoomTarget = 1.0;
  private activeTouchPts = new Map<number, { x: number; y: number }>();
  private lastPinchDist = 0;
  private shakeIntensity = 0;
  private hitstopTimer = 0;
  private titleAngle = 0.4;
  private readonly _renderPos = new THREE.Vector3();
  private readonly _renderQuat = new THREE.Quaternion();
  private readonly _renderTrailerPos = new THREE.Vector3();
  private readonly _renderTrailerQuat = new THREE.Quaternion();

  // Frame loop & FPS monitor
  private frameId = 0;
  private lastTimeMs = 0;
  private accumulator = 0;
  private totalTimeSec = 0;
  private hudEmitTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private currentFps = 60;
  private lowFpsDuration = 0;
  private suggestLowerGraphics = false;
  private toast: { text: string; tone: 'info' | 'warn' | 'good' | 'bad'; ttl: number } | null = null;
  private disposed = false;

  // Scratch vectors (Zero-GC)
  private readonly _v1 = new THREE.Vector3();
  private readonly _v2 = new THREE.Vector3();
  private readonly _v3 = new THREE.Vector3();
  private readonly _up = new THREE.Vector3(0, 1, 0);
  private readonly _fwd = new THREE.Vector3();
  private readonly _right = new THREE.Vector3();
  private readonly _strutA = new THREE.Vector3();
  private readonly _strutB = new THREE.Vector3();
  private readonly _strutDir = new THREE.Vector3();

  constructor(mountEl: HTMLElement, callbacks: TaigaEngineCallbacks) {
    this.mountEl = mountEl;
    this.callbacks = callbacks;

    const probe = detectSoftwareWebGL();
    this.isSoftwareGl = probe.isSoftwareGl;
    this.gpuName = probe.gpuName;

    const recPreset = recommendInitialPreset(this.isSoftwareGl, this.gpuName);
    this.save = loadSaveState(recPreset);
    this.audio.setSettings(this.save.audio);

    // Renderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && this.save.graphics.antialias,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.mountEl.appendChild(this.renderer.domElement);
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';

    // Scene & Camera
    this.scene = new THREE.Scene();
    this.fog = new THREE.FogExp2(0xa28379, 0.0038);
    this.scene.fog = this.fog;

    this.camera = new THREE.PerspectiveCamera(
      62,
      mountEl.clientWidth / Math.max(1, mountEl.clientHeight),
      0.12,
      1600
    );
    this.rearCam = new THREE.PerspectiveCamera(64, 2.5, 0.25, 1600);

    // Mandatory studio environment map for crisp metallic & clearcoat reflections
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    if (this.save.graphics.materialTier === 'physical') {
      this.scene.environment = this.pmremTex;
    }

    // Core lights
    this.hemiLight = new THREE.HemisphereLight(0x7ca2d4, 0x3b4254, 0.85);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xffb870, 2.0);
    this.sunLight.castShadow = !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.03;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    // Procedural world, textures, environment, snow, car, physics
    this.world = new TaigaWorldData();
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const effAniso = Math.min(maxAniso, this.save.graphics.anisotropy);
    this.textures = createProceduralTextures(this.save.graphics.textureSize, effAniso);
    this.env = buildEnvironment(this.world, this.textures, this.save.graphics);
    this.scene.add(this.env.group);

    this.snow = new SnowEffectsSystem();
    this.snow.configure(
      this.save.graphics.trackMode,
      this.save.graphics.snowParticles,
      this.save.graphics.sprayParticles,
      this.textures
    );
    this.scene.add(this.snow.group);

    // Winch visual steel cable
    const lineGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(),
      new THREE.Vector3(),
    ]);
    const lineMat = new THREE.LineBasicMaterial({ color: 0xf59e0b, linewidth: 2 });
    this.winchLine = new THREE.Line(lineGeo, lineMat);
    this.winchLine.visible = false;
    this.winchLine.frustumCulled = false;
    this.scene.add(this.winchLine);

    // Physics
    this.physics = new VehiclePhysics(this.world, {
      onImpact: (strength, localPt, isFront) => {
        this.shakeIntensity = Math.min(1.0, this.shakeIntensity + strength * 0.85);
        if (strength > 0.55) {
          this.hitstopTimer = 0.04;
        }
        this.carRig.applyDent({
          lx: localPt.x,
          ly: localPt.y,
          lz: localPt.z,
          strength: strength * (this.physics.owned.upgrades.bumper ? 0.55 : 1),
        });
        this.audio.playImpact(strength);
        if (strength > 0.45 && isFront) {
          this.showToast('Сильный удар по передней части!', 'warn');
        }
      },
      onGearShift: () => this.audio.playGearShift(),
      onStall: () => {
        this.audio.playStall();
        this.showToast('Двигатель заглох! Нажмите I для запуска', 'warn');
      },
      onCargoDrop: (kind) => {
        this.audio.playImpact(0.45);
        const label = CARGO_TEMPLATES[kind].label;
        this.showToast(`Сорвался груз: ${label}! Подберите (P)`, 'bad');
        this.syncCargoVisuals();
      },
      onBranchSnap: () => {
        this.audio.playBranchSnap();
      },
    });

    const owned = this.save.vehicles[this.save.activeVehicle];
    this.physics.loadVehicle(this.save.activeVehicle, owned, false);
    this.physics.setTrailerAttached(this.save.trailerAttached);

    const castShad = !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0;
    this.carRig = buildCarRig(
      this.save.activeVehicle,
      owned,
      this.save.graphics.materialTier,
      this.textures,
      castShad
    );
    this.scene.add(this.carRig.root);

    this.trailerRig = buildTrailerRig(this.save.graphics.materialTier, this.textures, castShad);
    this.trailerRig.root.visible = this.physics.trailerAttached;
    this.scene.add(this.trailerRig.root);

    this.env.applySeason(this.save.season);
    this.env.updateLods(this.camera.position, this.save.graphics.drawDistance);
    this.rebuildHeadlightSpots();
    this.applyGraphicsSizingAndComposer();
    this.applyAtmosphere();

    this.bindEvents();
    this.onResize();

    if (!this.isSoftwareGl) {
      try {
        this.renderer.compile(this.scene, this.camera);
      } catch {
        // ignore shader prewarm warning
      }
    }

    this.callbacks.onSaveUpdate(this.save);
    this.emitHud();

    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  private showToast(text: string, tone: 'info' | 'warn' | 'good' | 'bad' = 'info'): void {
    this.toast = { text, tone, ttl: 3.1 };
  }

  private rebuildHeadlightSpots(): void {
    for (const s of this.headlightSpots) {
      this.carRig.bodyGroup.remove(s);
      this.carRig.bodyGroup.remove(s.target);
      s.dispose();
    }
    this.headlightSpots = [];
    const count = this.isSoftwareGl ? 0 : this.save.graphics.dynamicHeadlights;
    if (count <= 0) return;

    const positions = count === 1 ? [0] : [-this.physics.spec.bodyWidth * 0.34, this.physics.spec.bodyWidth * 0.34];
    const headZ = this.physics.spec.bodyLength * 0.48;
    const headY = Math.max(0.56, this.physics.spec.bodyHeight * 0.36);
    for (const sx of positions) {
      const sp = new THREE.SpotLight(0xffe9b5, count === 1 ? 65 : 46, 56, Math.PI * 0.24, 0.55, 1.3);
      sp.position.set(sx, headY, headZ);
      sp.target.position.set(sx * 0.4, 0.1, headZ + 18);
      sp.castShadow = false;
      this.carRig.bodyGroup.add(sp);
      this.carRig.bodyGroup.add(sp.target);
      this.headlightSpots.push(sp);
    }
  }

  private applyGraphicsSizingAndComposer(): void {
    const g = this.save.graphics;
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    const dpr = this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, g.maxDpr);
    this.renderer.setPixelRatio(dpr * g.renderScale);
    this.renderer.setSize(w, h, false);

    this.renderer.shadowMap.enabled = !this.isSoftwareGl && g.shadowMapSize > 0;
    this.sunLight.castShadow = this.renderer.shadowMap.enabled;
    if (g.shadowMapSize > 0) {
      this.sunLight.shadow.mapSize.set(g.shadowMapSize, g.shadowMapSize);
      const d = g.shadowDistance;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 10;
      this.sunLight.shadow.camera.far = 260;
      this.sunLight.shadow.camera.updateProjectionMatrix();
      this.sunLight.shadow.map?.dispose();
      this.sunLight.shadow.map = null;
    }

    // Always keep camera.far comfortably past the sky dome radius and extended drawDistance!
    this.camera.far = Math.max(1900, g.drawDistance + 700);
    this.camera.updateProjectionMatrix();
    this.rearCam.far = Math.max(1900, g.drawDistance + 700);
    this.rearCam.updateProjectionMatrix();

    // Environment reflection only on physical tier (saves iGPU bandwidth)
    this.scene.environment = g.materialTier === 'physical' ? this.pmremTex : null;

    // Post-processing composer (skip on software WebGL or when disabled)
    if (this.composer) {
      this.composer.dispose();
      this.composer = null;
      this.bloomPass = null;
      this.vignettePass = null;
    }
    if (!this.isSoftwareGl && (g.bloom || g.vignette)) {
      const comp = new EffectComposer(this.renderer);
      comp.setSize(w, h);
      comp.addPass(new RenderPass(this.scene, this.camera));
      if (g.bloom) {
        const bp = new UnrealBloomPass(
          new THREE.Vector2(Math.max(1, w >> 1), Math.max(1, h >> 1)),
          0.18,
          0.32,
          1.45
        );
        comp.addPass(bp);
        this.bloomPass = bp;
      }
      if (g.vignette) {
        const vp = new ShaderPass(VignetteShader);
        vp.uniforms.offset.value = 1.05;
        vp.uniforms.darkness.value = 0.72;
        comp.addPass(vp);
        this.vignettePass = vp;
      }
      this.composer = comp;
    }

    // Live rearview mirror RenderTarget on medium+ hardware WebGL
    const wantMirror = !this.isSoftwareGl && g.preset !== 'ultra-low' && g.preset !== 'low';
    if (wantMirror && !this.mirrorRT) {
      const rt = new THREE.WebGLRenderTarget(256, 102, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: true,
      });
      rt.texture.wrapS = THREE.RepeatWrapping;
      rt.texture.repeat.x = -1;
      rt.texture.offset.x = 1;
      this.mirrorRT = rt;
    } else if (!wantMirror && this.mirrorRT) {
      this.mirrorRT.dispose();
      this.mirrorRT = null;
      if (this.carRig) {
        this.carRig.mirrorMat.map = null;
        this.carRig.mirrorMat.color.setHex(0x3b4f66);
        this.carRig.mirrorMat.needsUpdate = true;
      }
    }
  }

  private applyAtmosphere(): void {
    const tc = TIME_CONFIGS[this.save.timeOfDay];
    const w = this.save.weather;
    const g = this.save.graphics;

    this.env.skyUniforms.uTopColor.value.setHex(tc.top);
    this.env.skyUniforms.uHorizonColor.value.setHex(tc.horizon);
    this.env.skyUniforms.uSunColor.value.setHex(tc.sunColor);
    const sunDir = new THREE.Vector3(...tc.sunPos).normalize();
    this.env.skyUniforms.uSunDir.value.copy(sunDir);
    this.env.terrainUniforms.uSunDir.value.copy(sunDir);

    // Drive stars, aurora curtains & cloud cover smoothly into sky dome
    this.env.skyUniforms.uNightFactor.value = tc.nightFactor;
    this.env.skyUniforms.uAuroraIntensity.value = tc.auroraIntensity;
    this.env.skyUniforms.uCloudDensity.value =
      w === 'blizzard' || w === 'fog' ? Math.max(tc.cloudDensity, 0.85) : tc.cloudDensity;

    this.sunLight.color.setHex(tc.sunColor);
    const weatherDim =
      w === 'blizzard'
        ? 0.56
        : w === 'fog'
        ? 0.68
        : w === 'snow'
        ? 0.84
        : w === 'diamond_dust'
        ? 1.06
        : 1.0;
    const tierSunBoost =
      g.materialTier === 'lambert' ? 1.4 : g.materialTier === 'standard' ? 1.15 : 1.05;
    const tierHemiBoost =
      g.materialTier === 'lambert' ? 1.95 : g.materialTier === 'standard' ? 1.4 : 0.95;
    this.sunLight.intensity = tc.sunIntensity * weatherDim * tierSunBoost;

    this.hemiLight.color.setHex(tc.hemiSky);
    this.hemiLight.groundColor.setHex(tc.hemiGround);
    this.hemiLight.intensity = tc.hemiIntensity * tierHemiBoost;

    // Keep Ultra night/aurora/blue_hour moody & dark so headlights punch cleanly!
    this.scene.environmentIntensity = g.materialTier === 'physical' ? tc.envIntensity : 0;

    // Horizon fog density adapts to 5 weather types AND draw distance
    const distScale = 360 / Math.max(180, g.drawDistance);
    const weatherFog =
      w === 'fog'
        ? 0.0115
        : w === 'blizzard'
        ? 0.0085
        : w === 'snow'
        ? 0.0042
        : w === 'diamond_dust'
        ? 0.003
        : 0.0019;
    const isDarkSky =
      this.save.timeOfDay === 'night' ||
      this.save.timeOfDay === 'aurora' ||
      this.save.timeOfDay === 'blue_hour';
    const fogHex =
      w === 'blizzard' || w === 'fog'
        ? isDarkSky
          ? tc.fogColor
          : w === 'fog'
          ? 0xaeb8c4
          : 0xb0bfd0
        : tc.fogColor;
    const seasonFogTint =
      this.save.season === 'autumn' && !isDarkSky
        ? 0x9aa09a
        : this.save.season === 'thaw' && !isDarkSky
        ? 0x9fb0be
        : fogHex;
    this.fog.color.setHex(seasonFogTint);
    this.scene.background = new THREE.Color(seasonFogTint);
    this.fog.density = weatherFog * (0.65 + 0.35 * distScale);
    this.renderer.toneMappingExposure =
      tc.exposure * (g.materialTier === 'lambert' ? 1.14 : g.materialTier === 'standard' ? 1.08 : 1.0);

    for (const pl of this.env.outpostLights) {
      pl.intensity = (isDarkSky ? 88 : 44) * Math.max(0.2, tc.outpostGlow);
    }
    const winColor = this.save.timeOfDay === 'day' ? 0x8fa8bc : 0xffd27f;
    for (const wm of this.env.windowMats) {
      wm.color.setHex(winColor);
    }
    if (isDarkSky && this.lightMode === 0) {
      this.lightMode = 2;
    }
    this.wipersOn = w === 'snow' || w === 'blizzard';
  }

  public applyGraphicsSettings(next: GraphicsSettings): void {
    const prev = this.save.graphics;
    const needTexRebuild =
      next.textureSize !== prev.textureSize || next.anisotropy !== prev.anisotropy;
    const needWorldRebuild =
      needTexRebuild ||
      next.materialTier !== prev.materialTier ||
      Math.abs(next.forestDensity - prev.forestDensity) > 0.04 ||
      next.shadowMapSize !== prev.shadowMapSize;
    const needSnowRebuild =
      needTexRebuild ||
      next.trackMode !== prev.trackMode ||
      next.snowParticles !== prev.snowParticles ||
      next.sprayParticles !== prev.sprayParticles;

    this.save.graphics = { ...next };
    this.lowFpsDuration = 0;
    this.suggestLowerGraphics = false;

    if (needTexRebuild) {
      this.textures.dispose();
      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.textures = createProceduralTextures(next.textureSize, Math.min(maxAniso, next.anisotropy));
    }

    if (needWorldRebuild) {
      this.scene.remove(this.env.group);
      this.env.dispose();
      this.env = buildEnvironment(this.world, this.textures, next);
      this.scene.add(this.env.group);
      this.env.applySeason(this.save.season);
      this.env.updateLods(this.camera.position, next.drawDistance);

      this.rebuildCarRig();
      this.scene.remove(this.trailerRig.root);
      this.trailerRig.dispose();
      this.trailerRig = buildTrailerRig(
        next.materialTier,
        this.textures,
        !this.isSoftwareGl && next.shadowMapSize > 0
      );
      this.trailerRig.root.visible = this.physics.trailerAttached;
      this.scene.add(this.trailerRig.root);
    } else {
      this.env.terrainUniforms.uSparkle.value =
        this.save.season === 'winter' ? next.snowSparkle : this.save.season === 'thaw' ? next.snowSparkle * 0.25 : 0;
      this.env.updateLods(this.camera.position, next.drawDistance);
    }

    if (needSnowRebuild) {
      this.snow.configure(next.trackMode, next.snowParticles, next.sprayParticles, this.textures);
    }

    this.rebuildHeadlightSpots();
    this.applyGraphicsSizingAndComposer();
    this.applyAtmosphere();
    this.syncCargoVisuals();
    this.persistAndNotify();
  }

  public setPreset(preset: Exclude<GraphicsPresetId, 'custom'>): void {
    this.applyGraphicsSettings({ ...GRAPHICS_PRESETS[preset] });
    this.showToast(`Пресет графики: ${preset.toUpperCase()}`, 'info');
  }

  public setPhysicsSettings(next: PhysicsSettings): void {
    this.save.physics = { ...next };
    this.persistAndNotify();
  }

  public setAudioSettings(next: AudioSettings): void {
    this.save.audio = { ...next };
    this.audio.setSettings(next);
    this.persistAndNotify();
  }

  public toggleMute(): void {
    this.setAudioSettings({ ...this.save.audio, muted: !this.save.audio.muted });
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.save.timeOfDay = tod;
    this.applyAtmosphere();
    this.persistAndNotify();
  }

  public cycleTimeOfDay(): void {
    const idx = TIME_ORDER.indexOf(this.save.timeOfDay);
    this.setTimeOfDay(TIME_ORDER[(idx + 1) % TIME_ORDER.length]);
  }

  public setWeather(w: WeatherType): void {
    this.save.weather = w;
    this.applyAtmosphere();
    this.persistAndNotify();
  }

  public cycleWeather(): void {
    const idx = WEATHER_ORDER.indexOf(this.save.weather);
    this.setWeather(WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length]);
  }

  public setSeason(s: SeasonType): void {
    this.save.season = s;
    this.env.applySeason(s);
    if (s === 'autumn') {
      this.frostLevel = 0;
    } else if (s === 'thaw') {
      this.frostLevel = Math.min(this.frostLevel, 0.35);
    }
    this.applyAtmosphere();
    this.showToast(`Сезон: ${SEASON_LABELS[s]}`, 'info');
    this.persistAndNotify();
  }

  public cycleSeason(): void {
    const idx = SEASON_ORDER.indexOf(this.save.season);
    this.setSeason(SEASON_ORDER[(idx + 1) % SEASON_ORDER.length]);
  }

  public setDynamicTime(v: boolean): void {
    this.save.dynamicTime = v;
    this.dynamicTimeTimer = 0;
    this.persistAndNotify();
  }

  public setDynamicWeather(v: boolean): void {
    this.save.dynamicWeather = v;
    this.dynamicWeatherTimer = 0;
    this.persistAndNotify();
  }

  public setMobileHud(mode: MobileHudMode): void {
    this.save.mobileHud = mode;
    this.persistAndNotify();
  }

  public toggleTrailer(): void {
    const next = !this.physics.trailerAttached;
    this.physics.setTrailerAttached(next);
    this.save.trailerAttached = next;
    this.trailerRig.root.visible = next;
    this.audio.playClick(next);
    this.showToast(next ? 'Прицеп прицеплен' : 'Прицеп отцеплен', next ? 'good' : 'info');
    this.persistAndNotify();
  }

  public setHudMode(mode: HudMode): void {
    this.save.hudMode = mode;
    this.persistAndNotify();
  }

  public cycleHudMode(): void {
    const idx = HUD_ORDER.indexOf(this.save.hudMode);
    this.setHudMode(HUD_ORDER[(idx + 1) % HUD_ORDER.length]);
  }

  public cycleCamera(): void {
    const idx = CAMERA_ORDER.indexOf(this.cameraMode);
    this.cameraMode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    this.lookYawOffset = 0;
    this.lookPitchOffset = 0;
    this.audio.playClick(true);
    this.emitHud();
  }

  public setPhase(phase: GamePhase): void {
    this.phase = phase;
    if (phase === 'playing') {
      this.audio.unlock();
    }
    this.held.clear();
    this.emitHud();
  }

  public startGame(): void {
    this.audio.unlock();
    this.phase = 'playing';
    this.audio.playStarter();
    this.physics.engineRunning = true;
    this.emitHud();
  }

  public setTouchInput(partial: Partial<TouchInputState>): void {
    this.touch = { ...this.touch, ...partial };
  }

  public triggerAction(
    action:
      | 'engine'
      | 'low'
      | 'lock'
      | 'chains'
      | 'lights'
      | 'wipers'
      | 'can'
      | 'pickup'
      | 'tow'
      | 'heater'
      | 'tires'
      | 'radio'
  ): void {
    this.audio.unlock();
    if (action === 'engine') {
      const ok = this.physics.toggleEngine();
      if (ok) this.audio.playStarter();
      this.showToast(ok ? 'Двигатель запущен' : 'Двигатель заглушен', 'info');
    } else if (action === 'low') {
      if (!this.physics.spec.hasLowRange) {
        this.showToast('На Жигулях нет понижайки', 'warn');
      } else {
        this.physics.lowRange = !this.physics.lowRange;
        this.audio.playClick(this.physics.lowRange);
        this.showToast(this.physics.lowRange ? 'Понижайка ВКЛ' : 'Понижайка ВЫКЛ', 'info');
      }
    } else if (action === 'lock') {
      if (!this.physics.spec.hasDiffLock) {
        this.showToast('На Жигулях нет блокировки', 'warn');
      } else {
        this.physics.diffLock = !this.physics.diffLock;
        this.audio.playClick(this.physics.diffLock);
        this.showToast(this.physics.diffLock ? 'Блокировка ВКЛ' : 'Блокировка ВЫКЛ', 'info');
      }
    } else if (action === 'chains') {
      if (!this.physics.owned.upgrades.chains) {
        this.showToast('Поставьте цепи бесплатно в гараже (B)!', 'warn');
      } else {
        this.physics.chainsEquipped = !this.physics.chainsEquipped;
        this.audio.playClick(this.physics.chainsEquipped);
        this.showToast(this.physics.chainsEquipped ? 'Цепи надеты' : 'Цепи сняты', 'info');
      }
    } else if (action === 'lights') {
      this.lightMode = ((this.lightMode + 1) % 3) as LightMode;
      this.audio.playClick(this.lightMode > 0);
    } else if (action === 'wipers') {
      this.wipersOn = !this.wipersOn;
      this.audio.playClick(this.wipersOn);
    } else if (action === 'heater') {
      this.heaterOn = !this.heaterOn;
      this.audio.playClick(this.heaterOn);
      this.showToast(this.heaterOn ? 'Печка ВКЛ — стекло оттаивает' : 'Печка ВЫКЛ — стекло замёрзнет', 'info');
    } else if (action === 'tires') {
      this.physics.lowTirePressure = !this.physics.lowTirePressure;
      this.audio.playClick(this.physics.lowTirePressure);
      this.showToast(
        this.physics.lowTirePressure ? 'Шины приспущены (1.1 атм) — лучше по снегу' : 'Нормальное давление (2.2 атм)',
        'info'
      );
    } else if (action === 'radio') {
      const idx = RADIO_ORDER.indexOf(this.radioMode);
      this.radioMode = RADIO_ORDER[(idx + 1) % RADIO_ORDER.length];
      this.audio.setRadioMode(this.radioMode);
      this.audio.playClick(this.radioMode !== 'off');
      this.showToast(`Магнитола: ${RADIO_LABELS[this.radioMode]}`, 'info');
    } else if (action === 'can') {
      this.useJerrycan();
    } else if (action === 'pickup') {
      const picked = this.physics.tryPickupNearestCargo();
      if (picked) {
        this.audio.playClick(true);
        this.showToast(`Подобран груз: ${CARGO_TEMPLATES[picked].label}`, 'good');
        this.syncCargoVisuals();
      }
    } else if (action === 'tow') {
      this.towToSawmill();
    }
    this.emitHud();
  }

  private useJerrycan(): void {
    const owned = this.physics.owned;
    if (owned.jerrycans <= 0) {
      this.showToast('Нет запасных канистр!', 'warn');
      return;
    }
    const cap = this.physics.getFuelCapacity();
    if (owned.fuel >= cap - 1) {
      this.showToast('Бак уже полный', 'info');
      return;
    }
    owned.jerrycans -= 1;
    owned.fuel = Math.min(cap, owned.fuel + 20);
    this.carRig.spareCanMesh.visible = owned.jerrycans > 0;
    this.audio.playDeliverySuccess();
    this.showToast('Залито +20 л из канистры!', 'good');
    this.persistAndNotify();
  }

  public towToSawmill(): void {
    this.physics.resetAt(0, 7, 0);
    this.audio.playClick(false);
    this.showToast('Эвакуация на лесопилку (бесплатно)', 'info');
    this.persistAndNotify();
  }

  public teleportToLocation(id: LocationId): void {
    const loc = getLocationById(id);
    this.physics.resetAt(loc.x, loc.z + (id === 'sawmill' ? 7 : 6), 0);
    this.audio.playClick(true);
    this.showToast(`Перемещение: ${loc.name}`, 'good');
    this.phase = 'playing';
    this.emitHud();
  }

  // --- Free Sandbox Garage & Tuning (Everything is FREE!) ---
  public switchVehicle(id: VehicleId): void {
    if (this.save.activeVehicle === id) return;
    this.save.activeVehicle = id;
    const owned = this.save.vehicles[id];
    this.physics.loadVehicle(id, owned, true);
    this.rebuildCarRig();
    this.audio.playClick(true);
    this.showToast(`Выбрана: ${VEHICLE_SPECS[id].name}`, 'good');
    this.persistAndNotify();
  }

  public paintVehicle(hex: string): void {
    this.save.vehicles[this.save.activeVehicle].color = hex;
    this.rebuildCarRig();
    this.persistAndNotify();
  }

  public buyUpgrade(id: UpgradeId): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    if (owned.upgrades[id]) return;
    const info = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!info) return;
    owned.upgrades[id] = true;
    if (id === 'extra_tank') {
      owned.fuel = Math.min(this.physics.getFuelCapacity(), owned.fuel + 20);
    }
    if (id === 'chains') {
      this.physics.chainsEquipped = true;
    }
    this.physics.loadVehicle(this.save.activeVehicle, owned, true);
    this.rebuildCarRig();
    this.audio.playDeliverySuccess();
    this.showToast(`Установлено бесплатно: ${info.name}`, 'good');
    this.persistAndNotify();
  }

  public refuelFull(): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    const cap = this.physics.getFuelCapacity();
    if (owned.fuel >= cap - 0.5) {
      this.showToast('Бак уже полный', 'info');
      return;
    }
    owned.fuel = cap;
    this.audio.playClick(true);
    this.showToast('Бак заправлен бесплатно', 'good');
    this.persistAndNotify();
  }

  public buyJerrycan(): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    if (owned.jerrycans >= 4) {
      this.showToast('Максимум 4 канистры в запасе', 'info');
      return;
    }
    owned.jerrycans += 1;
    this.carRig.spareCanMesh.visible = true;
    this.audio.playClick(true);
    this.showToast('Добавлена канистра топлива (+20 л)', 'good');
    this.persistAndNotify();
  }

  public repairPart(part: keyof DamageState | 'all'): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    const parts: Array<keyof DamageState> =
      part === 'all' ? ['body', 'engine', 'suspension', 'transmission', 'fuelTank'] : [part];
    for (const p of parts) {
      owned.damage[p] = 100;
      if (p === 'body') {
        owned.dents = [];
        owned.snowCoat = 0.02;
        this.carRig.resetDents();
      }
    }
    this.audio.playDeliverySuccess();
    this.showToast('Ремонт выполнен бесплатно', 'good');
    this.persistAndNotify();
  }

  public acceptOrder(order: DeliveryOrder): void {
    this.activeOrder = {
      order,
      startedAtSec: this.totalTimeSec,
      itemsRemainingOnRack: order.items.length,
      itemsDropped: 0,
      itemsLost: 0,
      delivered: false,
    };
    this.orderTimerSec = 0;
    this.physics.setOrderCargo(order.items);
    this.syncCargoVisuals();
    this.phase = 'playing';
    this.audio.playClick(true);
    this.showToast(`Заказ принят: ${order.title}`, 'good');
    this.emitHud();
  }

  public cancelOrder(): void {
    this.activeOrder = null;
    this.physics.clearOrderCargo();
    this.syncCargoVisuals();
    this.showToast('Заказ отменён — свободная езда', 'info');
    this.emitHud();
  }

  public getAvailableOrders(): DeliveryOrder[] {
    return DELIVERY_ORDERS;
  }

  public getRoadPolylines(): Array<Array<{ x: number; z: number }>> {
    return this.world.roadPolylines;
  }

  public getRoadEvents(): RoadEventData[] {
    return this.world.roadEvents;
  }

  private rebuildCarRig(): void {
    this.scene.remove(this.carRig.root);
    this.carRig.dispose();
    const owned = this.save.vehicles[this.save.activeVehicle];
    this.carRig = buildCarRig(
      this.save.activeVehicle,
      owned,
      this.save.graphics.materialTier,
      this.textures,
      !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0
    );
    this.scene.add(this.carRig.root);
    this.rebuildHeadlightSpots();
    this.syncCargoVisuals();
  }

  private syncCargoVisuals(): void {
    // Clear old rack cargo meshes
    for (const [, m] of this.rackMeshes) {
      this.carRig.cargoRackGroup.remove(m);
    }
    this.rackMeshes.clear();

    const rackY = this.carRig.rackTopY;
    const rackZ = this.carRig.rackCenterZ;

    for (const item of this.physics.rackCargo) {
      if (!item.attached) continue;
      const m = createCargoObject(item.kind, this.save.graphics.materialTier, this.textures);
      const col = item.slotIndex % 2 === 0 ? -0.32 : 0.32;
      const row = Math.floor(item.slotIndex / 2) - 0.5;
      m.position.set(col, rackY + 0.16, rackZ + row * 0.52);
      this.carRig.cargoRackGroup.add(m);
      this.rackMeshes.set(item.id, m);
    }

    // Clear and rebuild dropped world crates
    for (const [, m] of this.droppedMeshes) {
      this.scene.remove(m);
    }
    this.droppedMeshes.clear();
    for (const dc of this.physics.droppedCargo) {
      const m = createCargoObject(dc.kind, this.save.graphics.materialTier, this.textures);
      m.position.copy(dc.pos);
      m.rotation.set(dc.rotX, dc.rotY, 0);
      this.scene.add(m);
      this.droppedMeshes.set(dc.id, m);
    }
  }

  private persistAndNotify(): void {
    persistSaveState(this.save);
    this.callbacks.onSaveUpdate({ ...this.save });
    this.emitHud();
  }

  private findNearLocation(): LocationId | null {
    for (const loc of WORLD_LOCATIONS) {
      const d = Math.hypot(this.physics.pos.x - loc.x, this.physics.pos.z - loc.z);
      if (d < loc.radius) return loc.id;
    }
    return null;
  }

  private checkDeliveryArrival(): void {
    if (!this.activeOrder) return;
    const dest = getLocationById(this.activeOrder.order.destination);
    const d = Math.hypot(this.physics.pos.x - dest.x, this.physics.pos.z - dest.z);
    if (d < dest.radius * 0.85 && Math.abs(this.physics.speedKmh) < 22) {
      const attached = this.physics.rackCargo.filter((c) => c.attached).length;
      const total = this.activeOrder.order.items.length;
      const ratio = total > 0 ? attached / total : 1;
      const timeBonus =
        this.orderTimerSec <= this.activeOrder.order.bonusTimeSec && ratio === 1
          ? Math.round(this.activeOrder.order.rewardRub * 0.25)
          : 0;
      const payout = Math.round(this.activeOrder.order.rewardRub * ratio) + timeBonus;

      this.save.money += payout;
      this.save.completedDeliveries += 1;
      this.audio.playDeliverySuccess();
      this.showToast(
        ratio === 1
          ? `Доставлено идеально! +${payout} ₽${timeBonus ? ` (бонус ${timeBonus} ₽)` : ''}`
          : `Доставлено ${attached}/${total} грузов: +${payout} ₽`,
        ratio === 1 ? 'good' : 'warn'
      );
      this.activeOrder = null;
      this.physics.clearOrderCargo();
      this.syncCargoVisuals();
      this.persistAndNotify();
    }
  }

  // --- Events ---
  private readonly onKeyDown = (e: KeyboardEvent) => {
    if (e.repeat && (e.code === 'KeyQ' || e.code === 'KeyE' || e.code === 'KeyC' || e.code === 'KeyH' || e.code === 'KeyX' || e.code === 'KeyV' || e.code === 'KeyL' || e.code === 'KeyJ' || e.code === 'KeyB' || e.code === 'KeyI' || e.code === 'Tab' || e.code === 'Escape')) {
      return;
    }
    this.audio.unlock();
    this.held.add(e.code);

    if (e.code === 'Tab') {
      e.preventDefault();
      if (this.phase === 'playing') this.cycleHudMode();
      return;
    }
    if (e.code === 'Escape') {
      if (this.phase === 'base') this.setPhase('playing');
      else if (this.phase === 'playing') this.setPhase('paused');
      else if (this.phase === 'paused') this.setPhase('playing');
      return;
    }
    if (this.phase === 'title' && (e.code === 'Enter' || e.code === 'Space')) {
      this.startGame();
      return;
    }
    if (this.phase !== 'playing') return;

    if (e.code === 'KeyQ') this.physics.shiftGear(-1);
    else if (e.code === 'KeyE') this.physics.shiftGear(1);
    else if (e.code === 'Digit1') this.physics.setGearDirect(1);
    else if (e.code === 'Digit2') this.physics.setGearDirect(2);
    else if (e.code === 'Digit3') this.physics.setGearDirect(3);
    else if (e.code === 'Digit4') this.physics.setGearDirect(4);
    else if (e.code === 'Digit5') this.physics.setGearDirect(5);
    else if (e.code === 'KeyN') this.physics.setGearDirect(0);
    else if (e.code === 'KeyC') this.cycleCamera();
    else if (e.code === 'KeyH') this.triggerAction('low');
    else if (e.code === 'KeyX') this.triggerAction('lock');
    else if (e.code === 'KeyV') this.triggerAction('chains');
    else if (e.code === 'KeyL') this.triggerAction('lights');
    else if (e.code === 'KeyJ') this.triggerAction('wipers');
    else if (e.code === 'KeyI') this.triggerAction('engine');
    else if (e.code === 'KeyK') this.triggerAction('can');
    else if (e.code === 'KeyP') this.triggerAction('pickup');
    else if (e.code === 'KeyR') this.triggerAction('tow');
    else if (e.code === 'KeyU') this.triggerAction('heater');
    else if (e.code === 'KeyO') this.triggerAction('tires');
    else if (e.code === 'KeyT') this.triggerAction('radio');
    else if (e.code === 'KeyY') this.toggleTrailer();
    else if (e.code === 'KeyB') {
      this.setPhase('base');
    } else if (e.code === 'KeyM') {
      this.toggleMute();
    }
  };

  private readonly onKeyUp = (e: KeyboardEvent) => {
    this.held.delete(e.code);
  };

  private readonly onBlur = () => {
    this.held.clear();
  };

  private readonly onPointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (e.pointerType === 'touch') {
      this.activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPts.size === 2) {
        const pts = Array.from(this.activeTouchPts.values());
        this.lastPinchDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        this.pointerDragging = false;
        return;
      }
    }
    if (this.phase === 'playing') {
      this.pointerDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private readonly onPointerMove = (e: PointerEvent) => {
    if (e.pointerType === 'touch' && this.activeTouchPts.has(e.pointerId)) {
      this.activeTouchPts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (this.activeTouchPts.size === 2) {
        const pts = Array.from(this.activeTouchPts.values());
        const dist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y);
        if (this.lastPinchDist > 8) {
          const scale = this.lastPinchDist / Math.max(8, dist);
          this.cameraZoomTarget = THREE.MathUtils.clamp(this.cameraZoomTarget * scale, 0.45, 2.6);
        }
        this.lastPinchDist = dist;
        return;
      }
    }
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.pointerMoved = true;
    }
    if (!this.pointerDragging) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.cameraMode === 'orbit') {
      this.orbitYaw -= dx * 0.007;
      this.orbitPitch = THREE.MathUtils.clamp(this.orbitPitch + dy * 0.006, 0.05, 1.15);
    } else if (this.cameraMode === 'cockpit' || this.cameraMode === 'hood') {
      this.lookYawOffset = THREE.MathUtils.clamp(this.lookYawOffset - dx * 0.0055, -1.75, 1.75);
      this.lookPitchOffset = THREE.MathUtils.clamp(this.lookPitchOffset - dy * 0.0045, -0.55, 0.65);
      this.lookIdleTimer = 0;
    } else {
      this.lookYawOffset = THREE.MathUtils.clamp(this.lookYawOffset - dx * 0.0065, -Math.PI, Math.PI);
      this.lookPitchOffset = THREE.MathUtils.clamp(this.lookPitchOffset + dy * 0.005, -0.18, 0.72);
      this.lookIdleTimer = 0;
    }
  };

  private readonly onPointerUp = (e: PointerEvent) => {
    if (e.pointerType === 'touch') {
      this.activeTouchPts.delete(e.pointerId);
      if (this.activeTouchPts.size < 2) this.lastPinchDist = 0;
    }
    this.pointerDragging = false;
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    if (this.cameraMode === 'cockpit' || this.cameraMode === 'hood') return;
    e.preventDefault();
    const step = Math.sign(e.deltaY) * Math.min(0.22, Math.max(0.06, Math.abs(e.deltaY) * 0.0014));
    this.cameraZoomTarget = THREE.MathUtils.clamp(this.cameraZoomTarget * (1 + step), 0.45, 2.6);
  };

  private readonly onResize = () => {
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.applyGraphicsSizingAndComposer();
  };

  private readonly onContextLost = (e: Event) => {
    e.preventDefault();
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: false });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  // --- Loop ---
  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || !gl.fenceSync) {
      this.frameId = window.setTimeout(cb, 85);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private scheduleNextFrame(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  }

  private readonly tick = () => {
    if (this.disposed) return;
    const nowMs = performance.now();
    const fpsLimit = this.save.graphics.fpsLimit;
    if (fpsLimit > 0 && !this.isSoftwareGl) {
      const minIntervalMs = 1000 / fpsLimit;
      const elapsedMs = nowMs - this.lastTimeMs;
      if (elapsedMs < minIntervalMs - 1.5) {
        this.scheduleNextFrame();
        return;
      }
    }
    const rawDt = (nowMs - this.lastTimeMs) / 1000;
    this.lastTimeMs = nowMs;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
    this.totalTimeSec += dt;

    // FPS tracking (gentle recommendation if GPU struggles on high preset & not intentionally capped)
    if (rawDt > 0.001) {
      this.fpsSamples++;
      this.fpsAccum += 1 / rawDt;
      if (this.fpsSamples >= Math.max(8, Math.min(18, fpsLimit > 0 ? Math.round(fpsLimit * 0.4) : 18))) {
        this.currentFps = Math.round(this.fpsAccum / this.fpsSamples);
        this.fpsSamples = 0;
        this.fpsAccum = 0;
        const userCappedLow = fpsLimit > 0 && fpsLimit <= 30;
        if (
          this.phase === 'playing' &&
          !this.isSoftwareGl &&
          !userCappedLow &&
          this.save.graphics.preset !== 'ultra-low' &&
          this.save.graphics.preset !== 'low'
        ) {
          if (this.currentFps < 24) {
            this.lowFpsDuration += 0.6;
            if (this.lowFpsDuration > 4.5) this.suggestLowerGraphics = true;
          } else {
            this.lowFpsDuration = Math.max(0, this.lowFpsDuration - 0.5);
          }
        }
      }
    }

    if (this.toast) {
      this.toast.ttl -= dt;
      if (this.toast.ttl <= 0) this.toast = null;
    }

    // Read continuous inputs
    const throttle =
      this.phase === 'playing'
        ? Math.max(
            this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : 0,
            this.touch.throttle
          )
        : 0;
    const brake =
      this.phase === 'playing'
        ? Math.max(
            this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : 0,
            this.touch.brake
          )
        : 0;
    let steer = 0;
    if (this.phase === 'playing') {
      if (this.held.has('KeyA') || this.held.has('ArrowLeft')) steer -= 1;
      if (this.held.has('KeyD') || this.held.has('ArrowRight')) steer += 1;
      if (this.touch.steer !== 0) steer = this.touch.steer;
    }
    const handbrake = this.phase === 'playing' && (this.held.has('Space') || this.touch.handbrake);
    const clutch = this.phase === 'playing' && (this.held.has('ShiftLeft') || this.held.has('ShiftRight')) ? 1 : 0;
    const winchPull = this.phase === 'playing' && (this.held.has('KeyF') || this.touch.winch);

    // Compute camera ray under mouse pointer for mouse-aimed winch targeting!
    if (this.phase === 'playing' && this.pointerMoved) {
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
    } else {
      this.raycaster.setFromCamera(this._zeroNDC, this.camera);
    }
    const aimRay = this.phase === 'playing' ? this.raycaster.ray : null;

    // On initial F press, latch onto the exact tree where the mouse cursor is aiming!
    if (winchPull && !this.prevWinchHeld) {
      const targetTree = this.physics.findBestWinchAnchor(aimRay);
      if (targetTree) {
        this.physics.winchAnchor = new THREE.Vector3(
          targetTree.x,
          this.world.sampleHeight(targetTree.x, targetTree.z) + 1.25,
          targetTree.z
        );
        this.physics.winchActive = true;
      }
    }
    this.prevWinchHeld = winchPull;

    // Step physics at 120Hz (freeze briefly during impact hitstop or pause/base)
    if (this.phase === 'playing') {
      if (this.hitstopTimer > 0) {
        this.hitstopTimer -= dt;
      } else {
        this.accumulator = Math.min(this.accumulator + dt, FIXED_DT * 6);
        while (this.accumulator >= FIXED_DT) {
          this.physics.step(FIXED_DT, {
            throttle,
            brake,
            steer,
            handbrake,
            clutch,
            winchPull,
            gearbox: this.save.physics.gearbox,
            steeringSensitivity: this.save.physics.steeringSensitivity,
            autoClutchAssist: this.save.physics.autoClutchAssist,
            season: this.save.season,
          });
          this.accumulator -= FIXED_DT;
        }
      }
      if (this.activeOrder) {
        this.orderTimerSec += dt;
        this.checkDeliveryArrival();
      }
    } else if (this.phase === 'title') {
      // Gentle idling engine on title screen
      this.physics.rpm = this.physics.spec.idleRpm + Math.sin(this.totalTimeSec * 2.2) * 28;
    }

    // Interpolate physics state cleanly to exact render frame time (ZERO discrete step jitter!)
    const alpha = this.phase === 'playing' ? THREE.MathUtils.clamp(this.accumulator / FIXED_DT, 0, 1) : 1;
    this._renderPos.lerpVectors(this.physics.prevPos, this.physics.pos, alpha);
    this._renderQuat.slerpQuaternions(this.physics.prevQuat, this.physics.quat, alpha);

    // Sync car transforms, grounded wheels snugly inside arches, & animated coilover struts!
    this.carRig.root.position.copy(this._renderPos);
    this.carRig.root.quaternion.copy(this._renderQuat);
    const attachLocalY = this.physics.getAttachLocalY();
    for (let i = 0; i < 4; i++) {
      const w = this.physics.wheels[i];
      const piv = this.carRig.wheelPivots[i];
      const interpSpring = THREE.MathUtils.lerp(this.physics.prevWheelSpring[i], w.springLength, alpha);
      const interpSteer = THREE.MathUtils.lerp(this.physics.prevWheelSteer[i], w.steerAngle, alpha);
      const interpSpin = THREE.MathUtils.lerp(this.physics.prevWheelSpin[i], w.spinAngle, alpha);
      const hubY = attachLocalY - interpSpring;
      piv.position.set(w.localX, hubY, w.localZ);
      piv.rotation.y = interpSteer;
      this.carRig.wheelMeshes[i].rotation.x = interpSpin;

      // Connect red coilover strut cleanly from inner arch mount down to wheel hub!
      const strut = this.carRig.strutMeshes[i];
      if (strut) {
        this._strutA.set(w.localX * 0.84, 0.34, w.localZ);
        this._strutB.set(w.localX * 0.94, hubY, w.localZ);
        this._strutDir.subVectors(this._strutB, this._strutA);
        const sLen = Math.max(0.05, this._strutDir.length());
        strut.position.addVectors(this._strutA, this._strutB).multiplyScalar(0.5);
        strut.scale.set(1, sLen, 1);
        strut.quaternion.setFromUnitVectors(this._up, this._strutDir.divideScalar(sLen));
      }
    }

    // Grounded contact shadow beneath vehicle
    const gUnder = this.world.sampleHeight(this._renderPos.x, this._renderPos.z);
    this.carRig.contactShadow.position.set(0, gUnder - this._renderPos.y + 0.04, 0);

    // Sync articulated trailer rig transform & wheel rotation (interpolated!)
    this.trailerRig.root.visible = this.physics.trailerAttached;
    if (this.physics.trailerAttached) {
      this._renderTrailerPos.lerpVectors(this.physics.prevTrailerPos, this.physics.trailerPos, alpha);
      this._renderTrailerQuat.slerpQuaternions(this.physics.prevTrailerQuat, this.physics.trailerQuat, alpha);
      const interpTrailerSpin = THREE.MathUtils.lerp(this.physics.prevTrailerWheelSpin, this.physics.trailerWheelSpin, alpha);
      this.trailerRig.root.position.copy(this._renderTrailerPos);
      this.trailerRig.root.quaternion.copy(this._renderTrailerQuat);
      for (const tw of this.trailerRig.wheelSpinGroups) {
        tw.rotation.x = interpTrailerSpin;
      }
    }

    // Update car visuals (gauges, lights, steering wheel, wipers, snow coat)
    const fogFac = this.save.weather === 'blizzard' ? 1 : this.save.weather === 'snow' ? 0.6 : 0.2;
    this.carRig.updateVisuals({
      snowCoat: this.physics.owned.snowCoat,
      lightMode: this.lightMode,
      braking: brake > 0.1 || handbrake,
      reversing: this.physics.gear === -1,
      steerAngle: this.physics.steerCurrent,
      speedKmh: this.physics.speedKmh,
      rpm: this.physics.rpm,
      redlineRpm: this.physics.spec.redlineRpm,
      fuelFrac: this.physics.owned.fuel / this.physics.getFuelCapacity(),
      tempC: this.physics.engineTempC,
      gear: this.physics.gear,
      lowRange: this.physics.lowRange,
      diffLock: this.physics.diffLock,
      chainsEquipped: this.physics.chainsEquipped,
      wipersOn: this.wipersOn,
      dt,
      timeSec: this.totalTimeSec,
      weatherFogFactor: fogFac,
    });

    // Update dropped world crates meshes
    for (const dc of this.physics.droppedCargo) {
      const m = this.droppedMeshes.get(dc.id);
      if (m) {
        m.position.copy(dc.pos);
        m.rotation.set(dc.rotX, dc.rotY, 0);
      }
    }

    // Update dynamic headlights spotlights (strong beams across night, aurora & blue hour!)
    const isDarkNow =
      this.save.timeOfDay === 'night' ||
      this.save.timeOfDay === 'aurora' ||
      this.save.timeOfDay === 'blue_hour';
    const nightBoost = isDarkNow ? 1.48 : 1.0;
    for (const sp of this.headlightSpots) {
      sp.intensity =
        (this.lightMode === 2
          ? this.headlightSpots.length === 1
            ? 105
            : 74
          : this.lightMode === 1
          ? 48
          : 0) * nightBoost;
    }

    // Update winch cable & anchor tree highlight (tracks mouse pointer aim!)
    const anchor = this.phase === 'playing' ? this.physics.findBestWinchAnchor(aimRay) : null;
    if (this.physics.winchActive && this.physics.winchAnchor) {
      this._v1.set(0, 0.25, this.physics.spec.bodyLength * 0.48).applyQuaternion(this.physics.quat).add(this.physics.pos);
      const posAttr = this.winchLine.geometry.attributes.position as THREE.BufferAttribute;
      posAttr.setXYZ(0, this._v1.x, this._v1.y, this._v1.z);
      posAttr.setXYZ(1, this.physics.winchAnchor.x, this.physics.winchAnchor.y, this.physics.winchAnchor.z);
      posAttr.needsUpdate = true;
      this.winchLine.visible = true;
      this.env.winchAnchorRing.visible = true;
      this.env.winchAnchorRing.position.copy(this.physics.winchAnchor);
      this.env.winchAnchorRing.scale.setScalar(1.0 + Math.sin(this.totalTimeSec * 8) * 0.08);
    } else {
      this.winchLine.visible = false;
      if (anchor) {
        this.env.winchAnchorRing.visible = true;
        this.env.winchAnchorRing.position.set(
          anchor.x,
          this.world.sampleHeight(anchor.x, anchor.z) + 1.1,
          anchor.z
        );
        this.env.winchAnchorRing.scale.setScalar(1.0 + Math.sin(this.totalTimeSec * 4) * 0.06);
      } else {
        this.env.winchAnchorRing.visible = false;
      }
    }

    // Update active delivery waypoint pillar
    if (this.activeOrder) {
      const dest = getLocationById(this.activeOrder.order.destination);
      this.env.waypointGroup.visible = true;
      this.env.waypointGroup.position.set(dest.x, this.world.sampleHeight(dest.x, dest.z), dest.z);
      this.env.waypointGroup.rotation.y += dt * 0.9;
    } else {
      this.env.waypointGroup.visible = false;
    }

    // Blink radio tower beacons at Weather Station & Northern Radio Hub
    const beaconColor = Math.sin(this.totalTimeSec * 4.5) > 0.2 ? 0xff3b30 : 0x450a0a;
    for (const bm of this.env.beaconMeshes) {
      (bm.material as THREE.MeshBasicMaterial).color.setHex(beaconColor);
    }

    // Animate multi-species tree wind sway, chimney/campfire smoke & wreck hazard lights
    const windStrength =
      this.save.weather === 'blizzard'
        ? 1.35
        : this.save.weather === 'snow'
        ? 0.65
        : this.save.weather === 'fog'
        ? 0.28
        : this.save.weather === 'diamond_dust'
        ? 0.2
        : 0.25;
    this.env.updateAtmosphereAnim(dt, this.totalTimeSec, windStrength);

    // Dynamic time-of-day & dynamic weather cycling
    if (this.phase === 'playing') {
      if (this.save.dynamicTime) {
        this.dynamicTimeTimer += dt;
        if (this.dynamicTimeTimer >= 48) {
          this.dynamicTimeTimer = 0;
          const idx = TIME_ORDER.indexOf(this.save.timeOfDay);
          this.save.timeOfDay = TIME_ORDER[(idx + 1) % TIME_ORDER.length];
          this.applyAtmosphere();
        }
      }
      if (this.save.dynamicWeather) {
        this.dynamicWeatherTimer += dt;
        if (this.dynamicWeatherTimer >= 40) {
          this.dynamicWeatherTimer = 0;
          const idx = WEATHER_ORDER.indexOf(this.save.weather);
          this.save.weather = WEATHER_ORDER[(idx + 1) % WEATHER_ORDER.length];
          this.applyAtmosphere();
        }
      }
    }

    // Windshield frost buildup & heater defroster simulation (no icing in autumn!)
    if (this.phase === 'playing') {
      if (this.save.season === 'autumn') {
        this.frostLevel = Math.max(0, this.frostLevel - dt * 0.25);
      } else {
        const seasonFrostMult = this.save.season === 'thaw' ? 0.35 : 1.0;
        const baseFrost =
          this.save.weather === 'blizzard'
            ? 0.036
            : this.save.weather === 'diamond_dust'
            ? 0.028
            : this.save.weather === 'snow'
            ? 0.018
            : this.save.weather === 'fog'
            ? 0.016
            : 0.008;
        const nightMult = isDarkNow ? 1.35 : 1.0;
        const melt =
          this.heaterOn && this.physics.engineRunning
            ? this.physics.owned.upgrades.heater
              ? 0.16
              : 0.065
            : 0;
        this.frostLevel = THREE.MathUtils.clamp(
          this.frostLevel + (baseFrost * seasonFrostMult * nightMult - melt) * dt,
          0,
          1
        );
      }
    }

    // Move directional shadow camera smoothly on EXACT shadow texel grid (NO 2-meter teleporting!)
    const tc = TIME_CONFIGS[this.save.timeOfDay];
    const gShadow = this.save.graphics;
    const texel =
      gShadow.shadowMapSize > 0
        ? (gShadow.shadowDistance * 2) / Math.max(256, gShadow.shadowMapSize)
        : 0.25;
    const cx = Math.round(this.physics.pos.x / texel) * texel;
    const cz = Math.round(this.physics.pos.z / texel) * texel;
    this.sunLight.target.position.set(cx, this.physics.pos.y, cz);
    this.sunLight.position.set(
      cx + tc.sunPos[0] * 0.55,
      this.physics.pos.y + Math.max(40, tc.sunPos[1] * 0.65),
      cz + tc.sunPos[2] * 0.55
    );

    // Update camera
    this.updateCamera(dt);

    // Update spatial forest LOD chunks & distance culling every ~0.12s
    this.lodUpdateTimer += dt;
    if (this.lodUpdateTimer >= 0.12) {
      this.lodUpdateTimer = 0;
      this.env.updateLods(this.camera.position, this.save.graphics.drawDistance);
    }

    // Sky dome tracks camera position so horizon is infinite
    this.env.skyMesh.position.copy(this.camera.position);

    // Snow / sleet / rain effects
    this._v2.copy(this.carRig.exhaustLocal).applyQuaternion(this.physics.quat).add(this.physics.pos);
    this._v3.copy(this.carRig.engineSmokeLocal).applyQuaternion(this.physics.quat).add(this.physics.pos);
    this.snow.update({
      dt,
      renderer: this.renderer,
      cameraPos: this.camera.position,
      carPos: this.physics.pos,
      carVel: this.physics.vel,
      carHeading: this.physics.getHeadingRad(),
      wheels: this.physics.wheels,
      weather: this.save.weather,
      season: this.save.season,
      world: this.world,
      exhaustWorld: this._v2,
      engineSmokeWorld: this._v3,
      engineRunning: this.physics.engineRunning,
      engineDamage: this.physics.owned.damage.engine,
      throttle,
      isSoftwareGl: this.isSoftwareGl,
    });

    // Legacy RT uniform kept off — tracks now use world-locked grooved InstancedMesh ribbons!
    this.env.terrainUniforms.uUseTrack.value = 0;

    // Audio synth update
    this.audio.update({
      dt,
      engineRunning: this.physics.engineRunning,
      rpm: this.physics.rpm,
      redlineRpm: this.physics.spec.redlineRpm,
      throttle,
      speedKmh: this.physics.speedKmh,
      slip: this.physics.maxSlip,
      surface: this.physics.dominantSurface,
      hasTurbo: this.physics.owned.upgrades.turbo,
      turboBoost: this.physics.turboBoost,
      chainsEquipped: this.physics.chainsEquipped,
      winchActive: this.physics.winchActive,
      weather: this.save.weather,
      paused: this.phase !== 'playing',
      cockpit: this.cameraMode === 'cockpit',
      isDiesel: this.physics.spec.isDiesel,
    });

    // Live Rearview Mirror Render Pass (in cockpit view on medium+ WebGL!)
    if (
      this.phase === 'playing' &&
      this.cameraMode === 'cockpit' &&
      this.mirrorRT &&
      !this.isSoftwareGl
    ) {
      this._fwd.set(0, 0, 1).applyQuaternion(this.physics.quat);
      this._v1
        .copy(this.physics.pos)
        .addScaledVector(this._fwd, -this.physics.spec.bodyLength * 0.56);
      this._v1.y += this.physics.spec.bodyHeight * 0.72;
      this.rearCam.position.copy(this._v1);
      this._v2.copy(this._v1).addScaledVector(this._fwd, -25);
      this._v2.y -= 0.4;
      this.rearCam.lookAt(this._v2);
      this.rearCam.up.set(0, 1, 0).applyQuaternion(this.physics.quat);
      this.renderer.setRenderTarget(this.mirrorRT);
      this.renderer.render(this.scene, this.rearCam);
      this.renderer.setRenderTarget(null);
      if (this.carRig.mirrorMat.map !== this.mirrorRT.texture) {
        this.carRig.mirrorMat.map = this.mirrorRT.texture;
        this.carRig.mirrorMat.color.setHex(0xffffff);
        this.carRig.mirrorMat.needsUpdate = true;
      }
    }

    // Render frame
    if (this.composer && !this.isSoftwareGl) {
      this.composer.render();
    } else {
      this.renderer.render(this.scene, this.camera);
    }

    // Throttled HUD snapshot push (~16Hz so React never slows down WebGL!)
    this.hudEmitTimer += dt;
    if (this.hudEmitTimer >= 0.06) {
      this.hudEmitTimer = 0;
      this.emitHud();
    }

    this.scheduleNextFrame();
  };

  private updateCamera(dt: number): void {
    this._fwd.set(0, 0, 1).applyQuaternion(this._renderQuat);
    this._right.set(1, 0, 0).applyQuaternion(this._renderQuat);

    // Smooth camera zoom interpolation
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, this.cameraZoomTarget, 1 - Math.exp(-10 * dt));

    if (this.phase === 'title' || this.phase === 'base') {
      this.titleAngle += dt * 0.14;
      const dist = this.phase === 'base' ? 7.8 : 9.2;
      const h = this.phase === 'base' ? 2.6 : 3.2;
      this._v1.set(
        this._renderPos.x + Math.sin(this.titleAngle) * dist,
        this._renderPos.y + h,
        this._renderPos.z + Math.cos(this.titleAngle) * dist
      );
      this.camPos.lerp(this._v1, 1 - Math.exp(-3.5 * dt));
      this.camTarget.set(this._renderPos.x, this._renderPos.y + 0.9, this._renderPos.z);
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

    // Smooth impact shake + ultra-subtle sinusoidal high-speed road hum (ZERO white-noise strobing!)
    this.shakeIntensity = Math.max(0, this.shakeIntensity - dt * 2.8);
    const absSpd = Math.abs(this.physics.speedKmh);
    const speedNorm = Math.min(1, absSpd / 135);
    this.speedFxIntensity = THREE.MathUtils.clamp((absSpd - 65) / 85, 0, 1);
    const humAmp = Math.max(0, (absSpd - 95) / 80) * 0.008;
    const t = this.totalTimeSec;
    const impactAmp = this.shakeIntensity * 0.18;
    const shakeX = Math.sin(t * 34) * impactAmp + Math.sin(t * 17) * humAmp;
    const shakeY = Math.cos(t * 41) * impactAmp * 0.75 + Math.cos(t * 23) * humAmp;

    // Smooth auto-recenter for mouse free-look when released while driving forward!
    if (!this.pointerDragging && this.cameraMode !== 'orbit') {
      this.lookIdleTimer += dt;
      if (this.lookIdleTimer > 2.0 && absSpd > 6) {
        const decay = 1 - Math.exp(-3.4 * dt);
        this.lookYawOffset = THREE.MathUtils.lerp(this.lookYawOffset, 0, decay);
        this.lookPitchOffset = THREE.MathUtils.lerp(this.lookPitchOffset, 0, decay);
      }
    }

    if (this.cameraMode === 'cockpit') {
      this._v1.copy(this.carRig.cockpitCamLocal).applyQuaternion(this._renderQuat).add(this._renderPos);
      this.camera.position.copy(this._v1);
      this.camera.position.x += shakeX * 0.3;
      this.camera.position.y += shakeY * 0.3;
      this._v2.set(Math.sin(this.lookYawOffset), Math.sin(this.lookPitchOffset) * 0.8 - 0.03, Math.cos(this.lookYawOffset))
        .applyQuaternion(this._renderQuat)
        .multiplyScalar(14)
        .add(this.camera.position);
      this.camera.lookAt(this._v2);
      this.camera.up.set(0, 1, 0).applyQuaternion(this._renderQuat);
      const targetFov = 70 + speedNorm * 14 + this.physics.shiftKick * 3.0;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
      return;
    }

    this.camera.up.copy(this._up);

    if (this.cameraMode === 'hood') {
      this._v1.copy(this.carRig.hoodCamLocal).applyQuaternion(this._renderQuat).add(this._renderPos);
      this.camera.position.copy(this._v1);
      this._v2.set(Math.sin(this.lookYawOffset), Math.sin(this.lookPitchOffset) * 0.8 - 0.03, Math.cos(this.lookYawOffset))
        .applyQuaternion(this._renderQuat)
        .multiplyScalar(18)
        .add(this.camera.position);
      this.camera.lookAt(this._v2);
      const targetFov = 68 + speedNorm * 16 + this.physics.shiftKick * 3.2;
      this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6 * dt));
      this.camera.updateProjectionMatrix();
      return;
    }

    if (this.cameraMode === 'orbit') {
      const dist = (this.physics.spec.bodyLength > 5.0 ? 11.4 : 8.4) * this.cameraZoom;
      this._v1.set(
        Math.sin(this.orbitYaw) * Math.cos(this.orbitPitch) * dist,
        Math.sin(this.orbitPitch) * dist + 1.4,
        Math.cos(this.orbitYaw) * Math.cos(this.orbitPitch) * dist
      );
      this.camOffset.lerp(this._v1, 1 - Math.exp(-11 * dt));
      this.camPos.copy(this._renderPos).add(this.camOffset);
      const gy = this.world.sampleHeight(this.camPos.x, this.camPos.z) + 0.6;
      if (this.camPos.y < gy) this.camPos.y = gy;
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this._renderPos.x, this._renderPos.y + 1.0, this._renderPos.z);
      return;
    }

    // Rock-solid car-relative chase camera: smoothly damps ONLY the offset relative to interpolated renderPos!
    const isFar = this.cameraMode === 'chase_far';
    const truckZoom = this.physics.spec.bodyLength > 5.0 ? 1.38 : 1.0;
    const trailerZoom = this.physics.trailerAttached ? 1.18 : 1.0;
    const backDist = (isFar ? 7.6 : 5.4) * truckZoom * trailerZoom * this.cameraZoom;
    const upDist = (isFar ? 3.1 : 2.15) * (this.physics.spec.bodyLength > 5.0 ? 1.32 : 1.0) * (0.72 + 0.28 * this.cameraZoom);
    const carHeading = Math.atan2(this._fwd.x, this._fwd.z);
    const viewYaw = carHeading + this.lookYawOffset;
    const cosP = Math.cos(this.lookPitchOffset);

    this._v1.set(
      -Math.sin(viewYaw) * backDist * cosP,
      upDist + Math.sin(this.lookPitchOffset) * backDist * 0.72,
      -Math.cos(viewYaw) * backDist * cosP
    );
    this.camOffset.lerp(this._v1, 1 - Math.exp(-7.5 * dt));

    this.camPos.copy(this._renderPos).add(this.camOffset);
    const minY = this.world.sampleHeight(this.camPos.x, this.camPos.z) + 0.75;
    if (this.camPos.y < minY) this.camPos.y = minY;

    this._v2.copy(this._fwd).multiplyScalar(Math.abs(this.lookYawOffset) > 0.3 ? 0.4 : 2.4);
    this._v2.y += this.physics.spec.bodyLength > 5.0 ? 1.35 : 0.85;
    this.lookAheadOffset.lerp(this._v2, 1 - Math.exp(-10 * dt));
    this.camTarget.copy(this._renderPos).add(this.lookAheadOffset);

    this.camera.position.set(this.camPos.x + shakeX, this.camPos.y + shakeY, this.camPos.z);
    this.camera.lookAt(this.camTarget);

    // Need for Speed dynamic FOV surge + gear shift kick punch!
    const targetFov = 60 + speedNorm * 22 + this.physics.shiftKick * 4.5;
    this.camera.fov = THREE.MathUtils.lerp(this.camera.fov, targetFov, 1 - Math.exp(-6.2 * dt));
    this.camera.updateProjectionMatrix();
  }

  private emitHud(): void {
    const owned = this.physics.owned;
    const targetLoc = this.activeOrder
      ? getLocationById(this.activeOrder.order.destination)
      : getLocationById('sawmill');
    const dx = targetLoc.x - this.physics.pos.x;
    const dz = targetLoc.z - this.physics.pos.z;
    const dist = Math.hypot(dx, dz);
    const targetAngle = Math.atan2(dx, dz);
    const heading = this.physics.getHeadingRad();
    let relAngle = targetAngle - heading;
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;

    const attached = this.physics.rackCargo.filter((c) => c.attached).length;

    // Find nearest named taiga landmark for free-roam HUD readout
    let nearestLoc = WORLD_LOCATIONS[0];
    let nearestDist = Infinity;
    for (const loc of WORLD_LOCATIONS) {
      const ld = Math.hypot(loc.x - this.physics.pos.x, loc.z - this.physics.pos.z);
      if (ld < nearestDist) {
        nearestDist = ld;
        nearestLoc = loc;
      }
    }

    const snap: HudSnapshot = {
      phase: this.phase,
      fps: this.currentFps,
      suggestLowerGraphics: this.suggestLowerGraphics,
      vehicleId: this.save.activeVehicle,
      speedKmh: Math.round(Math.abs(this.physics.speedKmh)),
      rpm: Math.round(this.physics.rpm),
      redlineRpm: this.physics.spec.redlineRpm,
      gear: this.physics.gear,
      gearbox: this.save.physics.gearbox,
      clutch: this.physics.clutchEff,
      throttle:
        this.held.has('KeyW') || this.held.has('ArrowUp') ? 1 : this.touch.throttle,
      brake:
        this.held.has('KeyS') || this.held.has('ArrowDown') ? 1 : this.touch.brake,
      handbrake: this.held.has('Space') || this.touch.handbrake,
      engineRunning: this.physics.engineRunning,
      stalled: this.physics.stalled,
      turboBoost: this.physics.turboBoost,
      engineTempC: Math.round(this.physics.engineTempC),
      fuelL: Math.round(owned.fuel * 10) / 10,
      fuelCapacityL: this.physics.getFuelCapacity(),
      jerrycans: owned.jerrycans,
      lowRange: this.physics.lowRange,
      diffLock: this.physics.diffLock,
      chainsEquipped: this.physics.chainsEquipped,
      chainsOwned: owned.upgrades.chains,
      lowTirePressure: this.physics.lowTirePressure,
      heaterOn: this.heaterOn,
      frostLevel: this.frostLevel,
      radioMode: this.radioMode,
      activeEventLabel: this.physics.activeEventLabel,
      nearestLocationName: `${nearestLoc.shortName} · ${Math.round(nearestDist)} м`,
      lightMode: this.lightMode,
      hasLightbar: owned.upgrades.lightbar,
      wipersOn: this.wipersOn,
      surface: this.physics.dominantSurface,
      snowDepth: this.physics.dominantSnowDepth,
      boggedFactor: this.physics.boggedFactor,
      winchActive: this.physics.winchActive,
      winchAnchorAvailable:
        this.phase === 'playing' &&
        this.physics.findBestWinchAnchor(this.pointerMoved ? this.raycaster.ray : null) !== null,
      winchDistance: Math.round(this.physics.winchDistance * 10) / 10,
      damage: { ...owned.damage },
      snowCoat: owned.snowCoat,
      x: this.physics.pos.x,
      z: this.physics.pos.z,
      headingRad: heading,
      nearLocation: this.findNearLocation(),
      activeOrder: this.activeOrder
        ? {
            ...this.activeOrder,
            itemsRemainingOnRack: attached,
            itemsDropped: this.physics.droppedCargo.length,
          }
        : null,
      orderElapsedSec: this.orderTimerSec,
      distanceToTarget: Math.round(dist),
      headingToTargetRad: relAngle,
      nearbyDroppedCargo: this.physics.getNearestDroppedCargo(),
      money: this.save.money,
      completedDeliveries: this.save.completedDeliveries,
      cameraMode: this.cameraMode,
      hudMode: this.save.hudMode,
      mobileHud: this.save.mobileHud,
      timeOfDay: this.save.timeOfDay,
      weather: this.save.weather,
      season: this.save.season,
      dynamicTime: this.save.dynamicTime,
      dynamicWeather: this.save.dynamicWeather,
      trailerAttached: this.physics.trailerAttached,
      trailerAngleDeg: Math.round((this.physics.trailerHitchAngle * 180) / Math.PI),
      speedFxIntensity: this.speedFxIntensity,
      isSoftwareGl: this.isSoftwareGl,
      gpuName: this.gpuName,
      toast: this.toast ? { text: this.toast.text, tone: this.toast.tone } : null,
      cargoSlotsOnRack: attached,
      cargoSlotsTotal: this.physics.rackCargo.length,
    };
    this.callbacks.onHudUpdate(snap);
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.carRig.dispose();
    this.trailerRig.dispose();
    this.env.dispose();
    this.snow.dispose();
    this.textures.dispose();
    this.pmremTex?.dispose();
    this.mirrorRT?.dispose();
    this.composer?.dispose();
    this.winchLine.geometry.dispose();
    (this.winchLine.material as THREE.Material).dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
