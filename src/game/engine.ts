import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { VignetteShader } from 'three/addons/shaders/VignetteShader.js';
import { TaigaAudioEngine } from './audio';
import { BikePhysics } from './bikePhysics';
import { buildCarRig, buildSemiTrailerRig, buildTrailerRig, CarRig, createCargoObject, TrailerRig } from './carBuilder';
import {
  buildCharacterRig,
  getDriverSeatLocalPos,
  type CharacterRig,
} from './characterBuilder';
import {
  CARGO_KIND_ORDER,
  CARGO_TEMPLATES,
  CARGO_TRAILER_PRICE_RUB,
  CARGO_ZONE_LABELS,
  calcPartRepairCostRub,
  calcRefuelCostRub,
  calcVehicleLevel,
  DEFAULT_CHARACTER,
  DEFAULT_TUNING,
  DIFF_MODE_PRICES,
  ENGINE_STAGE_OPTIONS,
  ENGINE_STAGE_PRICES,
  getCargoMeshScaleForZone,
  getCargoZoneLocalOffset,
  getDefaultCargoZonesForVehicle,
  getPaintPriceRub,
  isSemiTractorId,
  getLocationById,
  GRAPHICS_PRESETS,
  MAX_SAFE_MONEY_RUB,
  MAX_SAFE_XP,
  NICKNAME_CHANGE_FEE_RUB,
  RADIO_LABELS,
  REPAIR_FULL_COST_RUB,
  SEASON_LABELS,
  SEMI_TRAILER_PRICE_RUB,
  STARTING_MONEY_RUB,
  TAXI_LIVERY_PRICE_RUB,
  TIRE_COMPOUND_PRICES,
  TOW_TRUCK_COST_RUB,
  TUNING_SETUP_FEE_RUB,
  UPGRADE_CATALOG,
  VEHICLE_CATALOG,
  VEHICLE_ORDER,
  VEHICLE_SPECS,
  WORLD_LOCATIONS,
} from './constants';
import { AUCTION_REFRESH_COST_RUB, type AuctionLot } from './auction';
import { buildEnvironment, EnvironmentBundle } from './environmentBuilder';
import {
  calcRarePartSellPriceRub,
  calcVehicleSellPriceRub,
  getRarePartById,
  getUsedMarketRotationSlot,
  getUsedVehicleListings,
  MARKET_REFRESH_COST_RUB,
  RARE_PART_CATEGORY_LABELS,
  USED_MARKET_REFRESH_COST_RUB,
} from './markets';
import {
  calculateMissionPayout,
  generateSpecialMissions,
  MISSION_KIND_META,
} from './missions';
import { VehiclePhysics } from './physics';
import { NpcSystem } from './npcSystem';
import {
  evaluateStoryProgress,
  getChapterById,
  getNpcById,
  getNpcWorldCoords,
  type StoryNpcId,
} from './story';
import { SnowEffectsSystem } from './snowSystem';
import {
  detectSoftwareWebGL,
  exportSaveJson,
  getStorageUsageBytes,
  importSaveJson,
  loadSaveState,
  persistSaveState,
  recommendInitialPreset,
} from './storage';
import { createProceduralTextures, ProceduralTextureSet } from './textures';
import type {
  AudioSettings,
  CameraMode,
  CharacterAppearance,
  CorridorMapRoad,
  DebugErrorEntry,
  DebugSnapshot,
  GamePhase,
  GraphicsPresetId,
  GraphicsSettings,
  HudActiveJobSnapshot,
  HudMode,
  HudSnapshot,
  LightMode,
  LocationId,
  MobileHudMode,
  MpRadarPeer,
  PhysicsSettings,
  RadioMode,
  RoadEventData,
  SaveState,
  SeasonType,
  ShowroomAnchorScreen,
  ShowroomNodeId,
  TimeOfDay,
  TouchInputState,
  UpgradeId,
  VehicleId,
  VehicleLiveryId,
  VehicleTuning,
  VehicleUnlockedState,
  WeatherType,
} from './types';
import { ChunkStreamer } from './chunkStreamer';
import { CorridorCitiesSystem } from './corridorCities';
import { CorridorPropsSystem } from './corridorProps';
import { CorridorWorld } from './corridorWorld';
import { TaigaWorldData } from './worldData';
import type { WorldRuntime } from './worldRuntime';
import {
  calculateJobPayout,
  generateJobOffers,
  getJobEndpointById,
  type ActiveDeliveryJob,
  type DeliveryJobOffer,
  type JobPayoutResult,
} from './jobs';
import {
  getNextTutorialStage,
  TUTORIAL_FIRST_JOB_BONUS_RUB,
} from './tutorial';
import { computeFloatingOriginShift, RUSSIA_CORRIDOR_MANIFEST, type WorldModeId } from './worldSchema';
import {
  MultiplayerClient,
  type MpUiSnapshot,
} from './multiplayerClient';
import { RemoteCarsSystem } from './remoteCars';
import {
  calcOutfitBundlePrice,
  getClothingItem,
  isBootsColorOwned,
  isClothingOwned,
  isHatKindOwned,
  isJacketColorOwned,
  isPantsColorOwned,
  OUTFIT_BUNDLES,
  type ClothingItem,
} from './clothing';
import {
  applyRepairDiscount,
  calcPropertySellPriceRub,
  getBestPropertyRepairDiscountPct,
  getPropertyById,
  getPropertySpawnCoords,
  isPropertyOwned,
} from './properties';
import {
  calcBusinessCashflow,
  calcBusinessSellPriceRub,
  calcBusinessUpgradeCostRub,
  EMPLOYEE_ROLES,
  getBusinessById,
  getBusinessSpawnCoords,
  getOwnedBusiness,
  isBusinessOwned,
  MAX_COMPANY_EMPLOYEES,
} from './company';
import type { EmployeeRole } from './types';
import {
  MP_COLLISION_COOLDOWN_MS,
  resolveCarPairCollision,
  sanitizeAccessoryKind,
  sanitizeCharacterProfile,
  sanitizeColor,
  sanitizeHatKind,
  sanitizeNickname,
} from '../shared/multiplayerProtocol';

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
  onMpUpdate?: (snap: MpUiSnapshot) => void;
  onJobsUpdate?: () => void;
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

  private taigaWorld: TaigaWorldData;
  private corridorWorld: CorridorWorld | null = null;
  private chunkStreamer: ChunkStreamer | null = null;
  private corridorProps: CorridorPropsSystem | null = null;
  private corridorCities: CorridorCitiesSystem | null = null;
  private npcSystem: NpcSystem | null = null;
  private npcStoryActiveId: StoryNpcId | null = null;
  private npcStoryReadyIds = new Set<StoryNpcId>();
  private npcStoryDoneIds = new Set<StoryNpcId>();
  private npcStoryCacheKey = '';
  private world: WorldRuntime;
  private textures: ProceduralTextureSet;
  private env: EnvironmentBundle;
  private snow: SnowEffectsSystem;
  private carRig: CarRig;
  private driverRig: CharacterRig;
  private trailerRig: TrailerRig;
  private physics: VehiclePhysics;
  private bikePhysics: BikePhysics;
  private audio = new TaigaAudioEngine();
  private mpClient: MultiplayerClient;
  private remoteCars: RemoteCarsSystem;
  private localPairCooldowns = new Map<string, number>();
  private marketRefreshNonce = 0;
  private usedMarketRefreshNonce = 0;
  private auctionRefreshNonce = 0;

  // 3D-шоурум тюнинга в стиле Forza (главная камера, без второго WebGL-контекста)
  private showroomActive = false;
  private showroomYaw = 0.72;
  private showroomPitch = 0.22;
  private showroomZoom = 1.0;
  private showroomTargetYaw = 0.72;
  private showroomTargetPitch = 0.22;
  private showroomTargetZoom = 1.0;
  private showroomShiftRight = true;
  private showroomProjVec = new THREE.Vector3();

  private winchLine: THREE.Line;
  private droppedMeshes = new Map<number, THREE.Object3D>();
  private rackMeshes = new Map<number, THREE.Object3D>();
  private trailerMeshes = new Map<number, THREE.Object3D>();
  private debugCargoCursor = 0;

  // Система заказов и доставки (шаг 19)
  private jobBeaconGroup: THREE.Group;
  private jobBeaconRing: THREE.Mesh;
  private jobBeaconBeam: THREE.Mesh;
  private jobBeaconMat: THREE.MeshBasicMaterial;
  private jobBeaconBeamMat: THREE.MeshBasicMaterial;
  private jobOffers: DeliveryJobOffer[] = [];
  private missionOffers: DeliveryJobOffer[] = [];
  private activeJob: ActiveDeliveryJob | null = null;
  private lastJobPayout: JobPayoutResult | null = null;
  private jobSeed = 104729;
  private jobAutoCooldown = 0;

  public save: SaveState;
  private phase: GamePhase = 'title';
  private cameraMode: CameraMode = 'chase_far';
  private lightMode: LightMode = 1;
  private wipersOn = true;
  private heaterOn = true;
  private frostLevel = 0.08;
  private radioMode: RadioMode = 'off';
  private wasFlippedToast = false;
  private mirrorRT: THREE.WebGLRenderTarget | null = null;
  private rearCam: THREE.PerspectiveCamera;

  // Input state
  private held = new Set<string>();
  private typingChat = false;
  private mpForceSend = false;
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
  private dragPointerId: number | null = null;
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
  private saveSyncTimer = 0;
  private fpsSamples = 0;
  private fpsAccum = 0;
  private frameMsAccum = 0;
  private frameMsMaxSample = 0;
  private currentFps = 60;
  private currentFrameMsAvg = 16.7;
  private currentFrameMsMax = 16.7;
  private debugErrors: DebugErrorEntry[] = [];
  private nextDebugErrorId = 1;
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
    this.renderer.domElement.style.touchAction = 'none';
    // Отключаем autoReset, иначе EffectComposer сбрасывает статистику на финальном OutputPass (1 треугольник).
    this.renderer.info.autoReset = false;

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
    this.taigaWorld = new TaigaWorldData();
    this.world = this.taigaWorld;
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const effAniso = Math.min(maxAniso, this.save.graphics.anisotropy);
    this.textures = createProceduralTextures(this.save.graphics.textureSize, effAniso);
    this.env = buildEnvironment(this.taigaWorld, this.textures, this.save.graphics);
    this.scene.add(this.env.group);
    // Переносим купол неба в корень сцены, чтобы скрытие полигона в режиме коридора не гасило небо
    this.scene.add(this.env.skyMesh);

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

    // 3D-маяк точки погрузки/выгрузки активного заказа (скрыт, когда заказа нет)
    this.jobBeaconGroup = new THREE.Group();
    this.jobBeaconGroup.visible = false;
    this.jobBeaconMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const ringGeo = new THREE.RingGeometry(4.2, 5.1, 36);
    ringGeo.rotateX(-Math.PI / 2);
    this.jobBeaconRing = new THREE.Mesh(ringGeo, this.jobBeaconMat);
    this.jobBeaconGroup.add(this.jobBeaconRing);

    this.jobBeaconBeamMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const beamGeo = new THREE.CylinderGeometry(0.9, 1.35, 36, 14, 1, true);
    this.jobBeaconBeam = new THREE.Mesh(beamGeo, this.jobBeaconBeamMat);
    this.jobBeaconBeam.position.y = 18;
    this.jobBeaconGroup.add(this.jobBeaconBeam);
    this.scene.add(this.jobBeaconGroup);

    // Physics
    this.physics = new VehiclePhysics(this.world, {
      onImpact: (strength, _localPt, isFront) => {
        this.shakeIntensity = Math.min(1.0, this.shakeIntensity + strength * 0.65);
        this.audio.playImpact(strength);
        this.physics.applyWearFromImpact(strength, isFront);
        if (this.activeJob && this.activeJob.stage === 'deliver' && strength >= 0.25) {
          this.activeJob.hardImpacts = (this.activeJob.hardImpacts ?? 0) + 1;
          if (this.activeJob.offer.missionKind === 'taxi') {
            this.activeJob.lastIntegrityPct = Math.max(
              20,
              Math.round((1 - this.activeJob.hardImpacts * 0.18) * 100)
            );
            this.showToast('Осторожнее — пассажир недоволен ударом!', 'warn');
          }
        }
        if (strength >= 0.35) {
          this.persistAndNotify();
        }
      },
      onGearShift: () => this.audio.playGearShift(),
      onStall: () => {
        if (this.physics.breakdownReason === 'fuel') {
          this.showToast('Бензин кончился — заправьтесь на АЗС или вызовите эвакуатор (R)', 'bad');
        } else if (this.physics.breakdownReason === 'engine') {
          this.showToast('Двигатель сломан — нужен ремонт в гараже/СТО или эвакуатор (R)', 'bad');
        } else if (this.physics.breakdownReason === 'tire') {
          this.showToast('Лопнула шина / пробит диск от перегруза — ремонт в СТО (B) или эвакуатор (R)', 'bad');
        } else if (this.physics.breakdownReason === 'suspension') {
          this.showToast('Сломана подвеска от перегруза — ремонт в СТО (B) или эвакуатор (R)', 'bad');
        }
        this.persistAndNotify();
      },
      onCargoDrop: (kind, integrity, zone) => {
        const tpl = CARGO_TEMPLATES[kind];
        const pct = Math.round(integrity * 100);
        this.audio.playImpact(0.42);
        this.showToast(
          `Груз выпал: ${tpl.label} (${CARGO_ZONE_LABELS[zone]}, ${pct}%) — подберите (P)`,
          'warn'
        );
        this.syncCargoVisuals();
        this.emitHud();
      },
      onBranchSnap: () => {
        this.audio.playBranchSnap();
      },
    });

    const owned = this.save.vehicles[this.save.activeVehicle];
    this.physics.loadVehicle(this.save.activeVehicle, owned, false);
    this.bikePhysics = new BikePhysics(this.world);
    this.syncBikeFromPhysics();
    this.physics.setTrailerAttached(this.save.activeVehicle === 'bicycle' ? false : this.save.trailerAttached);

    this.remoteCars = new RemoteCarsSystem(
      this.save.graphics.materialTier,
      this.textures,
      !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0
    );
    this.scene.add(this.remoteCars.group);

    this.mpClient = new MultiplayerClient({
      onWelcome: (room) => {
        if (this.save.worldMode !== room.worldMode) {
          this.setWorldMode(room.worldMode);
        }
        this.showToast(`Мультиплеер: комната «${room.code}» (${room.playerCount}/${room.maxPlayers})`, 'good');
      },
      onRoomSettingsChanged: (room) => {
        if (this.save.worldMode !== room.worldMode) {
          this.setWorldMode(room.worldMode);
          this.showToast(`Хост сменил карту комнаты`, 'info');
        }
      },
      onPlayerJoined: (p) => {
        this.showToast(`Подключился: ${p.name}`, 'info');
      },
      onPlayerLeft: () => {
        this.showToast('Игрок вышел из комнаты', 'info');
      },
      onCollisionImpulse: (col, myId) => {
        if (!this.mpClient.isCollisionsEnabled()) return;
        // Инициатор удара уже применил импульс локально на 120 Гц — не бьём его повторно
        if (col.reportedBy === myId) return;
        const isA = col.aId === myId;
        const dvx = isA ? col.dvAx : col.dvBx;
        const dvz = isA ? col.dvAz : col.dvBz;
        const dYaw = isA ? col.dYawA : col.dYawB;
        const push = isA ? col.pushA : col.pushB;
        const nx = isA ? col.nx : -col.nx;
        const nz = isA ? col.nz : -col.nz;
        // Для подтверждённого репорта от другого игрока применяем полный расчётный импульс сервера
        const otherId = isA ? col.bId : col.aId;
        const lastLocal = this.localPairCooldowns.get(otherId) ?? 0;
        const factor = col.reportedBy
          ? 1.0
          : performance.now() - lastLocal < MP_COLLISION_COOLDOWN_MS * 1.4
          ? 0.35
          : 0.9;
        this.physics.applyExternalImpulse(
          dvx * factor,
          dvz * factor,
          dYaw * factor,
          nx * push * factor,
          nz * push * factor,
          col.impactSpeed * factor,
          nx,
          nz
        );
        this.mpForceSend = true;
      },
      onError: (msg) => {
        this.showToast(msg, 'bad');
      },
      onUiChange: (snap) => {
        this.callbacks.onMpUpdate?.(snap);
      },
    });

    const castShad = !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0;
    this.carRig = buildCarRig(
      this.save.activeVehicle,
      owned,
      this.save.graphics.materialTier,
      this.textures,
      castShad
    );
    this.driverRig = this.mountDriverRig(this.save.activeVehicle);
    this.scene.add(this.carRig.root);

    this.trailerRig = isSemiTractorId(this.save.activeVehicle)
      ? buildSemiTrailerRig(this.save.graphics.materialTier, this.textures, castShad)
      : buildTrailerRig(this.save.graphics.materialTier, this.textures, castShad);
    this.trailerRig.root.visible = this.physics.trailerAttached;
    this.scene.add(this.trailerRig.root);

    this.env.applySeason(this.save.season);
    this.env.updateLods(this.camera.position, this.save.graphics.drawDistance);
    if (this.save.worldMode === 'russia_corridor') {
      this.activateCorridorWorld(false);
    } else {
      this.rebuildNpcSystem();
    }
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
    this.corridorProps?.applyTimeOfDay(this.save.timeOfDay);
    this.corridorCities?.applyTimeOfDay(this.save.timeOfDay);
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
      this.scene.remove(this.env.skyMesh);
      this.scene.remove(this.env.group);
      this.env.dispose();
      this.env = buildEnvironment(this.taigaWorld, this.textures, next);
      this.scene.add(this.env.group);
      this.scene.add(this.env.skyMesh);
      this.env.group.visible = !this.world.isCorridor;
      this.env.applySeason(this.save.season);
      this.env.updateLods(this.camera.position, next.drawDistance);

      this.rebuildCarRig();
      this.rebuildTrailerRig();
      this.syncCargoVisuals();
      this.remoteCars.setGraphics(
        next.materialTier,
        !this.isSoftwareGl && next.shadowMapSize > 0
      );
    } else {
      this.env.terrainUniforms.uSparkle.value =
        this.save.season === 'winter' ? next.snowSparkle : this.save.season === 'thaw' ? next.snowSparkle * 0.25 : 0;
      this.env.updateLods(this.camera.position, next.drawDistance);
    }

    if (this.chunkStreamer && this.corridorWorld) {
      this.chunkStreamer.updateGraphics(next);
      this.corridorProps?.updateGraphics(next);
      this.corridorCities?.updateGraphics(next);
      if (this.world === this.corridorWorld) {
        this.chunkStreamer.primeAround(this.physics.pos.x, this.physics.pos.z);
        this.corridorProps?.update(this.physics.pos.x, this.physics.pos.z);
        this.corridorCities?.update(this.physics.pos.x, this.physics.pos.z, this.totalTimeSec);
      }
    }

    if (needSnowRebuild) {
      this.snow.configure(next.trackMode, next.snowParticles, next.sprayParticles, this.textures);
    }

    if (!this.isCabinFrostEnabled()) {
      this.frostLevel = 0;
    }

    this.rebuildHeadlightSpots();
    this.applyGraphicsSizingAndComposer();
    this.applyAtmosphere();
    this.syncCargoVisuals();
    this.persistAndNotify();
  }

  public isCabinFrostEnabled(): boolean {
    const p = this.save.graphics.preset;
    return (
      p === 'high' ||
      p === 'ultra' ||
      (p === 'custom' &&
        this.save.graphics.materialTier === 'physical' &&
        this.save.graphics.shadowMapSize >= 2048)
    );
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
    if (this.chunkStreamer) {
      this.chunkStreamer.setSeason(s);
      this.corridorProps?.applySeason(s);
      this.corridorCities?.applySeason(s);
      if (this.world.isCorridor) {
        this.chunkStreamer.primeAround(this.physics.pos.x, this.physics.pos.z);
      }
    }
    if (s === 'autumn') {
      this.frostLevel = 0;
    } else if (s === 'thaw') {
      this.frostLevel = Math.min(this.frostLevel, 0.35);
    }
    this.applyAtmosphere();
    this.showToast(`Сезон: ${SEASON_LABELS[s]}`, 'info');
    this.persistAndNotify();
  }

  private ensureCorridorWorld(): {
    cw: CorridorWorld;
    cs: ChunkStreamer;
    cp: CorridorPropsSystem;
    cc: CorridorCitiesSystem;
  } {
    if (!this.corridorWorld) {
      this.corridorWorld = new CorridorWorld();
    }
    if (!this.chunkStreamer) {
      this.chunkStreamer = new ChunkStreamer(this.corridorWorld, this.save.graphics, this.save.season);
      this.scene.add(this.chunkStreamer.group);
    }
    if (!this.corridorProps) {
      this.corridorProps = new CorridorPropsSystem(
        this.corridorWorld,
        this.save.graphics,
        this.save.season
      );
      this.corridorProps.applyTimeOfDay(this.save.timeOfDay);
      this.scene.add(this.corridorProps.group);
    }
    if (!this.corridorCities) {
      this.corridorCities = new CorridorCitiesSystem(this.corridorWorld, this.save.graphics);
      this.corridorCities.applyTimeOfDay(this.save.timeOfDay);
      this.corridorCities.applySeason(this.save.season);
      this.scene.add(this.corridorCities.group);
    }
    return {
      cw: this.corridorWorld,
      cs: this.chunkStreamer,
      cp: this.corridorProps,
      cc: this.corridorCities,
    };
  }

  private activateCorridorWorld(notify: boolean): void {
    const { cw, cs, cp, cc } = this.ensureCorridorWorld();
    cw.setSeason(this.save.season);
    cw.resetOriginForWorldPos(920, 0);
    this.world = cw;
    this.physics.setWorld(cw);
    this.bikePhysics.setWorld(cw);
    this.env.group.visible = false;
    cs.group.visible = true;
    cp.group.visible = true;
    cc.group.visible = true;
    cs.setSeason(this.save.season);
    cs.updateGraphics(this.save.graphics);
    cp.applySeason(this.save.season);
    cp.updateGraphics(this.save.graphics);
    cc.applySeason(this.save.season);
    cc.applyTimeOfDay(this.save.timeOfDay);
    cc.updateGraphics(this.save.graphics);
    const sp = cw.getDefaultSpawn();
    this.physics.resetAt(sp.x, sp.z, sp.headingRad);
    this.syncBikeFromPhysics();
    this.snow.clearTracks();
    cs.syncPositions(cw.origin);
    cs.primeAround(this.physics.pos.x, this.physics.pos.z);
    cp.syncPositions(cw.origin);
    cp.update(this.physics.pos.x, this.physics.pos.z);
    cc.syncPositions(cw.origin);
    cc.update(this.physics.pos.x, this.physics.pos.z, this.totalTimeSec);
    this.rebuildNpcSystem();
    this.snapCameraNearCar();
    if (notify) {
      this.showToast('Карта: Россия (Москва — Владивосток, бета)', 'good');
    }
  }

  private activatePolygonWorld(notify: boolean): void {
    this.world = this.taigaWorld;
    this.physics.setWorld(this.taigaWorld);
    this.bikePhysics.setWorld(this.taigaWorld);
    this.env.group.visible = true;
    if (this.chunkStreamer) {
      this.chunkStreamer.group.visible = false;
    }
    if (this.corridorProps) {
      this.corridorProps.group.visible = false;
    }
    if (this.corridorCities) {
      this.corridorCities.group.visible = false;
    }
    const sp = this.taigaWorld.getDefaultSpawn();
    this.physics.resetAt(sp.x, sp.z, sp.headingRad);
    this.syncBikeFromPhysics();
    this.snow.clearTracks();
    this.rebuildNpcSystem();
    this.snapCameraNearCar();
    if (notify) {
      this.showToast('Карта: Полигон (Тайга)', 'info');
    }
  }

  private rebuildNpcSystem(): void {
    if (this.npcSystem) {
      this.scene.remove(this.npcSystem.group);
      this.npcSystem.dispose();
      this.npcSystem = null;
    }
    this.npcSystem = new NpcSystem(this.world, this.save.worldMode, this.save.graphics.materialTier);
    if (this.corridorWorld && this.world === this.corridorWorld) {
      this.npcSystem.syncPositions(this.corridorWorld.origin);
    }
    this.scene.add(this.npcSystem.group);
    this.npcStoryCacheKey = '';
    this.refreshStoryNpcCache();
    this.npcSystem.update(
      this.physics.pos.x,
      this.physics.pos.z,
      this.totalTimeSec,
      this.npcStoryActiveId,
      this.npcStoryReadyIds,
      this.npcStoryDoneIds
    );
  }

  private refreshStoryNpcCache(): void {
    const ec = this.save.economy;
    const key = `${(ec.claimedStoryIds ?? []).join(',')}|${(ec.talkedNpcIds ?? []).join(',')}|${ec.completedJobs}|${ec.ownedProperties.length}|${ec.ownedBusinesses.length}`;
    if (key === this.npcStoryCacheKey) return;
    this.npcStoryCacheKey = key;

    const progress = evaluateStoryProgress(ec);
    let activeId: StoryNpcId | null = null;
    const readyIds = new Set<StoryNpcId>();
    const doneIds = new Set<StoryNpcId>();
    for (const p of progress) {
      if (p.status === 'ready') {
        readyIds.add(p.chapter.npcId);
        if (!activeId) activeId = p.chapter.npcId;
      } else if (p.status === 'active') {
        if (!activeId) activeId = p.chapter.npcId;
      } else if (p.status === 'claimed') {
        doneIds.add(p.chapter.npcId);
      }
    }
    this.npcStoryActiveId = activeId;
    this.npcStoryReadyIds = readyIds;
    this.npcStoryDoneIds = doneIds;
  }

  private snapCameraNearCar(): void {
    this._renderPos.copy(this.physics.pos);
    this._renderQuat.copy(this.physics.quat);
    this._fwd.set(0, 0, 1).applyQuaternion(this.physics.quat);
    this.camPos.copy(this.physics.pos).addScaledVector(this._fwd, -8).add(new THREE.Vector3(0, 3.2, 0));
    this.camTarget.copy(this.physics.pos).add(new THREE.Vector3(0, 1.0, 0));
  }

  public setWorldMode(mode: WorldModeId): void {
    if (this.save.worldMode === mode) return;
    this.save.worldMode = mode;
    if (mode === 'russia_corridor') {
      this.activateCorridorWorld(true);
    } else {
      this.activatePolygonWorld(true);
    }
    // При смене карты сбрасываем заказ старого мира и пересобираем список под новые POI
    if (this.activeJob && this.activeJob.offer.worldMode !== mode) {
      this.removeJobCargoIds(this.activeJob.cargoIds);
      this.activeJob = null;
      this.jobBeaconGroup.visible = false;
    }
    this.jobSeed += 37;
    this.jobOffers = [];
    this.audio.playClick(true);
    this.persistAndNotify();
    this.callbacks.onJobsUpdate?.();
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

  public setMpShowRadarNames(show: boolean): void {
    this.save.mpShowRadarNames = show;
    this.persistAndNotify();
  }

  public setTypingChat(typing: boolean): void {
    this.typingChat = typing;
    if (typing) {
      this.held.clear();
    }
  }

  public buyTrailer(kind: 'cargo' | 'semi'): { ok: boolean; error?: string } {
    const eco = this.save.economy;
    const isSemi = kind === 'semi';
    if ((isSemi && eco.ownedSemiTrailer) || (!isSemi && eco.ownedCargoTrailer)) {
      return { ok: true };
    }
    const price = isSemi ? SEMI_TRAILER_PRICE_RUB : CARGO_TRAILER_PRICE_RUB;
    if (eco.moneyRub < price) {
      const msg = `Недостаточно средств: нужно ${price.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    eco.moneyRub -= price;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + price);
    if (isSemi) {
      eco.ownedSemiTrailer = true;
    } else {
      eco.ownedCargoTrailer = true;
    }
    this.audio.playDeliverySuccess();
    this.showToast(
      `Куплен ${isSemi ? 'полуприцеп' : 'грузовой прицеп'} (−${price.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public toggleTrailer(): void {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('К велосипеду нельзя прицепить прицеп', 'warn');
      return;
    }
    const semi = isSemiTractorId(this.save.activeVehicle);
    const owned = semi
      ? this.save.economy.ownedSemiTrailer === true
      : this.save.economy.ownedCargoTrailer === true;
    if (!this.physics.trailerAttached && !owned) {
      const price = semi ? SEMI_TRAILER_PRICE_RUB : CARGO_TRAILER_PRICE_RUB;
      this.showToast(
        `${semi ? 'Полуприцеп' : 'Прицеп'} не куплен — откройте Гараж (B) (${price.toLocaleString('ru-RU')} ₽)`,
        'warn'
      );
      return;
    }
    const next = !this.physics.trailerAttached;
    this.physics.setTrailerAttached(next);
    this.save.trailerAttached = next;
    this.trailerRig.root.visible = next;
    this.syncCargoVisuals();
    this.audio.playClick(next);
    this.showToast(
      semi
        ? next
          ? 'Полуприцеп сцеплен'
          : 'Полуприцеп отцеплен'
        : next
          ? 'Прицеп прицеплен'
          : 'Прицеп отцеплен',
      next ? 'good' : 'info'
    );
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
      if (this.physics.isBrokenDown) {
        const msg =
          this.physics.breakdownReason === 'fuel'
            ? 'Бак пуст — заправьтесь или вызовите эвакуатор (R)'
            : this.physics.breakdownReason === 'tire'
            ? 'Лопнула шина — отремонтируйте в СТО (B) или эвакуатор (R)'
            : this.physics.breakdownReason === 'suspension'
            ? 'Сломана подвеска — отремонтируйте в СТО (B) или эвакуатор (R)'
            : 'Двигатель сломан — отремонтируйте в СТО (B)';
        this.showToast(msg, 'bad');
      } else {
        const ok = this.physics.toggleEngine();
        if (ok) this.audio.playStarter();
        this.showToast(ok ? 'Двигатель запущен' : 'Двигатель заглушен', 'info');
      }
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
      if (!this.isCabinFrostEnabled()) {
        this.showToast('Дворники доступны с графики «Высокая»', 'info');
      } else {
        this.wipersOn = !this.wipersOn;
        this.audio.playClick(this.wipersOn);
      }
    } else if (action === 'heater') {
      if (!this.isCabinFrostEnabled()) {
        this.showToast('Печка и иней доступны с графики «Высокая»', 'info');
      } else {
        this.heaterOn = !this.heaterOn;
        this.audio.playClick(this.heaterOn);
        this.showToast(this.heaterOn ? 'Печка ВКЛ — стекло оттаивает' : 'Печка ВЫКЛ — стекло замёрзнет', 'info');
      }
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
    } else if (action === 'pickup') {
      this.pickupNearestCargo();
    } else if (action === 'tow') {
      if (this.physics.isFlipped) {
        this.physics.flipUprightInPlace();
        this.wasFlippedToast = false;
        this.audio.playClick(true);
        this.showToast('Машина возвращена на колёса', 'good');
      } else {
        this.towToSawmill(this.physics.isBrokenDown);
      }
    }
    this.emitHud();
  }

  public pickupNearestCargo(): boolean {
    const picked = this.physics.tryPickupNearestCargo();
    if (!picked) {
      if (this.physics.droppedCargo.length > 0) {
        this.showToast('Подъедьте ближе к выпавшему грузу (до 5.8 м)', 'warn');
      }
      return false;
    }
    const tpl = CARGO_TEMPLATES[picked.kind];
    this.syncCargoVisuals();
    this.audio.playClick(true);
    this.showToast(
      `Погружено: ${tpl.label} → ${CARGO_ZONE_LABELS[picked.zone]} (${Math.round(picked.integrity * 100)}%)`,
      'good'
    );
    this.emitHud();
    return true;
  }

  public towToSawmill(paid = false): void {
    let towNote = 'бесплатно';
    if (paid) {
      const eco = this.save.economy;
      const inTutorial = eco.tutorialStage !== 'completed';
      const charge = inTutorial ? 0 : Math.min(eco.moneyRub, TOW_TRUCK_COST_RUB);
      if (charge > 0) {
        eco.moneyRub -= charge;
        eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + charge);
        towNote = `-${charge.toLocaleString('ru-RU')} ₽`;
      } else if (inTutorial) {
        towNote = 'бесплатно (тутор)';
      } else {
        towNote = 'в долг (0 ₽)';
      }
    }
    if (this.corridorWorld && this.world === this.corridorWorld) {
      this.corridorWorld.resetOriginForWorldPos(920, 0);
      const sp = this.corridorWorld.getDefaultSpawn();
      this.physics.resetAt(sp.x, sp.z, sp.headingRad);
      this.snow.clearTracks();
      this.chunkStreamer?.syncPositions(this.corridorWorld.origin);
      this.chunkStreamer?.primeAround(this.physics.pos.x, this.physics.pos.z);
      this.corridorProps?.syncPositions(this.corridorWorld.origin);
      this.corridorProps?.update(this.physics.pos.x, this.physics.pos.z);
      this.corridorCities?.syncPositions(this.corridorWorld.origin);
      this.corridorCities?.update(this.physics.pos.x, this.physics.pos.z, this.totalTimeSec);
      this.snapCameraNearCar();
      this.audio.playClick(false);
      this.showToast(`Эвакуатор на выезд из Москвы (${towNote})`, 'info');
      this.persistAndNotify();
      return;
    }
    this.physics.resetAt(0, 7, 0);
    this.audio.playClick(false);
    this.showToast(`Эвакуация на лесопилку (${towNote})`, 'info');
    this.persistAndNotify();
  }

  // --- Gas Station & Service / Repair (Step 17) ---
  private getWorldXZ(): { worldX: number; worldZ: number; isCorridor: boolean } {
    const isCorridor = Boolean(this.corridorWorld && this.world === this.corridorWorld);
    return {
      isCorridor,
      worldX: isCorridor
        ? this.physics.pos.x + this.corridorWorld!.origin.originX
        : this.physics.pos.x,
      worldZ: isCorridor
        ? this.physics.pos.z + this.corridorWorld!.origin.originZ
        : this.physics.pos.z,
    };
  }

  private findNearGasStation(): string | null {
    const { isCorridor, worldX, worldZ } = this.getWorldXZ();
    if (isCorridor) {
      for (const poi of RUSSIA_CORRIDOR_MANIFEST.pois) {
        if (poi.kind !== 'gas_station') continue;
        const px = poi.x + (poi.parkingOffset?.x ?? 0);
        const pz = poi.z + (poi.parkingOffset?.z ?? 0);
        if (Math.hypot(worldX - px, worldZ - pz) <= poi.radiusM + 14) {
          return poi.name;
        }
      }
      return null;
    }
    const base = getLocationById('sawmill');
    return Math.hypot(worldX - base.x, worldZ - base.z) <= base.radius + 10 ? 'Колонка на базе' : null;
  }

  private findNearGarage(): string | null {
    const { isCorridor, worldX, worldZ } = this.getWorldXZ();
    if (isCorridor) {
      for (const poi of RUSSIA_CORRIDOR_MANIFEST.pois) {
        if (poi.kind !== 'garage') continue;
        const px = poi.x + (poi.parkingOffset?.x ?? 0);
        const pz = poi.z + (poi.parkingOffset?.z ?? 0);
        if (Math.hypot(worldX - px, worldZ - pz) <= poi.radiusM + 16) {
          return poi.name;
        }
      }
      return null;
    }
    const base = getLocationById('sawmill');
    return Math.hypot(worldX - base.x, worldZ - base.z) <= base.radius + 10 ? base.name : null;
  }

  public refuelVehicle(): void {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('Велосипед не требует топлива', 'info');
      return;
    }
    const vState = this.save.vehicles[this.save.activeVehicle];
    const cap = this.physics.getFuelCapacityL();
    const missing = Math.max(0, cap - vState.fuelL);
    if (missing <= 0.1) {
      this.showToast('Бак уже полный', 'info');
      return;
    }
    const cost = calcRefuelCostRub(missing, this.physics.spec.isDiesel);
    const eco = this.save.economy;
    if (eco.moneyRub < cost) {
      const pricePerL = cost / missing;
      const canBuyL = eco.moneyRub / pricePerL;
      if (canBuyL < 0.25) {
        this.showToast(`Не хватает средств (${cost.toLocaleString('ru-RU')} ₽)`, 'bad');
        return;
      }
      const spent = eco.moneyRub;
      vState.fuelL = Math.min(cap, vState.fuelL + canBuyL);
      eco.moneyRub = 0;
      eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + spent);
      this.physics.syncBreakdownState();
      this.audio.playClick(true);
      this.showToast(`Дозаправлено +${canBuyL.toFixed(1)} л (−${spent.toLocaleString('ru-RU')} ₽)`, 'warn');
      this.persistAndNotify();
      return;
    }
    eco.moneyRub -= cost;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + cost);
    vState.fuelL = cap;
    this.physics.syncBreakdownState();
    this.audio.playClick(true);
    this.showToast(`Полный бак (+${missing.toFixed(1)} л · −${cost.toLocaleString('ru-RU')} ₽)`, 'good');
    this.persistAndNotify();
  }

  public repairPart(part: keyof typeof REPAIR_FULL_COST_RUB): void {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('Велосипед не требует ремонта в СТО', 'info');
      return;
    }
    const vState = this.save.vehicles[this.save.activeVehicle];
    const discountPct = getBestPropertyRepairDiscountPct(this.save.economy.ownedProperties);
    const cost = applyRepairDiscount(calcPartRepairCostRub(part, vState.wear[part]), discountPct);
    if (cost <= 0) {
      this.showToast('Узел в норме', 'info');
      return;
    }
    const eco = this.save.economy;
    if (eco.moneyRub < cost) {
      this.showToast(`Нужно ${cost.toLocaleString('ru-RU')} ₽`, 'bad');
      return;
    }
    eco.moneyRub -= cost;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + cost);
    vState.wear[part] = 1;
    this.physics.syncBreakdownState();
    this.audio.playClick(true);
    const discountSuffix = discountPct > 0 ? ` · скидка −${discountPct}%` : '';
    this.showToast(`Ремонт выполнен (−${cost.toLocaleString('ru-RU')} ₽${discountSuffix})`, 'good');
    this.persistAndNotify();
  }

  public repairAll(): void {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('Велосипед не требует ремонта в СТО', 'info');
      return;
    }
    const vState = this.save.vehicles[this.save.activeVehicle];
    const discountPct = getBestPropertyRepairDiscountPct(this.save.economy.ownedProperties);
    const parts: (keyof typeof REPAIR_FULL_COST_RUB)[] = ['engine', 'suspension', 'brakes', 'tires'];
    // Суммируем уже со скидкой, чтобы цена «Починить всё» точно совпадала с суммой кнопок по узлам
    let total = 0;
    for (const p of parts) {
      total += applyRepairDiscount(calcPartRepairCostRub(p, vState.wear[p]), discountPct);
    }
    if (total <= 0) {
      this.showToast('Машина полностью исправна', 'info');
      return;
    }
    const eco = this.save.economy;
    if (eco.moneyRub < total) {
      this.showToast(`Нужно ${total.toLocaleString('ru-RU')} ₽ на полный ремонт`, 'bad');
      return;
    }
    eco.moneyRub -= total;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + total);
    vState.wear = { engine: 1, suspension: 1, brakes: 1, tires: 1 };
    this.physics.syncBreakdownState();
    this.audio.playClick(true);
    const discountSuffix = discountPct > 0 ? ` · скидка −${discountPct}%` : '';
    this.showToast(`Полный ремонт (−${total.toLocaleString('ru-RU')} ₽${discountSuffix})`, 'good');
    this.persistAndNotify();
  }

  public debugDrainFuel(): void {
    const vState = this.save.vehicles[this.save.activeVehicle];
    vState.fuelL = 0;
    this.physics.syncBreakdownState();
    this.showToast('Бак слит (тест)', 'warn');
    this.persistAndNotify();
  }

  public debugBreakEngine(): void {
    const vState = this.save.vehicles[this.save.activeVehicle];
    vState.wear.engine = 0;
    this.physics.syncBreakdownState();
    this.showToast('Двигатель сломан (тест)', 'bad');
    this.persistAndNotify();
  }

  public debugLoadParcel(): void {
    const zones = getDefaultCargoZonesForVehicle(
      this.save.activeVehicle,
      this.physics.trailerAttached
    );
    let lastReason = 'Нет свободного места';
    for (const z of zones) {
      const res = this.physics.loadCargoItem('parcel', z);
      if (res.ok) {
        this.syncCargoVisuals();
        const stats = this.physics.getCargoStats();
        const hiddenNote = !getCargoZoneLocalOffset(
          this.physics.spec,
          res.item.zone,
          res.item.slotIndex,
          this.physics.owned.upgrades.roofbox
        ).visible
          ? ' (внутри)'
          : '';
        const over = stats.overloadRatio > 1 ? ' · ПЕРЕГРУЗ!' : '';
        this.showToast(
          `Коробка (14 кг) → ${CARGO_ZONE_LABELS[res.item.zone]}${hiddenNote}${over}`,
          stats.overloadRatio > 1 ? 'warn' : 'good'
        );
        this.emitHud();
        return;
      }
      lastReason = res.reason;
    }
    this.showToast(lastReason, 'bad');
    this.emitHud();
  }

  public debugLoadCargo(): void {
    const zones = getDefaultCargoZonesForVehicle(
      this.save.activeVehicle,
      this.physics.trailerAttached
    );
    const kind = CARGO_KIND_ORDER[this.debugCargoCursor % CARGO_KIND_ORDER.length];
    const startZoneIdx = this.debugCargoCursor % zones.length;
    this.debugCargoCursor++;

    let lastReason = 'Нет свободного места';
    for (let i = 0; i < zones.length; i++) {
      const z = zones[(startZoneIdx + i) % zones.length];
      const res = this.physics.loadCargoItem(kind, z);
      if (res.ok) {
        this.syncCargoVisuals();
        const tpl = CARGO_TEMPLATES[res.item.kind];
        const stats = this.physics.getCargoStats();
        const hiddenNote = !getCargoZoneLocalOffset(
          this.physics.spec,
          res.item.zone,
          res.item.slotIndex,
          this.physics.owned.upgrades.roofbox
        ).visible
          ? ' (внутри)'
          : '';
        const over = stats.overloadRatio > 1 ? ' · ПЕРЕГРУЗ!' : '';
        this.showToast(
          `${tpl.label} (${tpl.massKg} кг) → ${CARGO_ZONE_LABELS[res.item.zone]}${hiddenNote}${over}`,
          stats.overloadRatio > 1 ? 'warn' : 'info'
        );
        this.emitHud();
        return;
      }
      lastReason = res.reason;
    }
    this.showToast(lastReason, 'bad');
    this.emitHud();
  }

  public debugDropCargo(): void {
    const count = this.physics.dropAllCargoForTest();
    this.syncCargoVisuals();
    if (count > 0) {
      this.showToast(`Сброшено мест груза: ${count}`, 'warn');
    } else {
      this.showToast('Нет закреплённого груза для сброса', 'info');
    }
    this.emitHud();
  }

  // ===== Система заказов и доставки (шаг 19) =====

  private getCurrentWorldCoords(): { worldX: number; worldZ: number; originX: number; originZ: number } {
    const isCorridor = this.corridorWorld && this.world === this.corridorWorld;
    const originX = isCorridor ? this.corridorWorld!.origin.originX : 0;
    const originZ = isCorridor ? this.corridorWorld!.origin.originZ : 0;
    return {
      worldX: this.physics.pos.x + originX,
      worldZ: this.physics.pos.z + originZ,
      originX,
      originZ,
    };
  }

  private ensureJobOffers(): void {
    const mode = this.world.mode;
    const activeVid = this.save.activeVehicle;
    const activeLivery = this.save.vehicles[activeVid].livery ?? 'stock';
    if (
      this.jobOffers.length === 0 ||
      this.jobOffers[0].worldMode !== mode
    ) {
      const { worldX, worldZ } = this.getCurrentWorldCoords();
      this.jobOffers = generateJobOffers(
        mode,
        worldX,
        worldZ,
        activeVid,
        this.physics.trailerAttached,
        this.jobSeed
      );
    }
    const expectedMinMissions = activeVid === 'bicycle' ? 1 : 4;
    if (
      this.missionOffers.length === 0 ||
      this.missionOffers[0].worldMode !== mode ||
      (activeVid === 'bicycle' && this.missionOffers.length > 1) ||
      (activeVid !== 'bicycle' && this.missionOffers.length < expectedMinMissions)
    ) {
      const { worldX, worldZ } = this.getCurrentWorldCoords();
      this.missionOffers = generateSpecialMissions(
        mode,
        worldX,
        worldZ,
        activeVid,
        activeLivery,
        this.jobSeed
      );
    }
  }

  public getJobUiState(): {
    offers: DeliveryJobOffer[];
    missions: DeliveryJobOffer[];
    activeJob: ActiveDeliveryJob | null;
    lastPayout: JobPayoutResult | null;
  } {
    this.ensureJobOffers();
    return {
      offers: this.jobOffers,
      missions: this.missionOffers,
      activeJob: this.activeJob
        ? {
            ...this.activeJob,
            cargoIds: [...this.activeJob.cargoIds],
          }
        : null,
      lastPayout: this.lastJobPayout,
    };
  }

  public refreshJobOffers(): void {
    this.jobSeed = (this.jobSeed + 7919 + Math.floor(Math.random() * 997)) >>> 0;
    const { worldX, worldZ } = this.getCurrentWorldCoords();
    const activeVid = this.save.activeVehicle;
    this.jobOffers = generateJobOffers(
      this.world.mode,
      worldX,
      worldZ,
      activeVid,
      this.physics.trailerAttached,
      this.jobSeed
    );
    this.missionOffers = generateSpecialMissions(
      this.world.mode,
      worldX,
      worldZ,
      activeVid,
      this.save.vehicles[activeVid].livery ?? 'stock',
      this.jobSeed
    );
    this.audio.playClick(true);
    this.callbacks.onJobsUpdate?.();
  }

  public dismissLastJobPayout(): void {
    this.lastJobPayout = null;
    this.callbacks.onJobsUpdate?.();
  }

  private loadJobCargo(offer: DeliveryJobOffer): { ids: number[]; zoneSummary: string } {
    const zones = getDefaultCargoZonesForVehicle(
      this.save.activeVehicle,
      this.physics.trailerAttached
    );
    const orderedZones = offer.requiresTrailer
      ? (['trailer', ...zones.filter((z) => z !== 'trailer')] as typeof zones)
      : zones;

    const loadedIds: number[] = [];
    const zoneNames = new Set<string>();
    for (const kind of offer.cargoItems) {
      let placed = false;
      for (const z of orderedZones) {
        const res = this.physics.loadCargoItem(kind, z);
        if (res.ok) {
          loadedIds.push(res.item.id);
          const mount = getCargoZoneLocalOffset(
            this.physics.spec,
            res.item.zone,
            res.item.slotIndex,
            this.physics.owned.upgrades.roofbox
          );
          zoneNames.add(
            mount.visible ? CARGO_ZONE_LABELS[res.item.zone] : `${CARGO_ZONE_LABELS[res.item.zone]} (внутри)`
          );
          placed = true;
          break;
        }
      }
      if (!placed) {
        this.showToast(
          `Не хватило места под «${CARGO_TEMPLATES[kind].label}» — проверьте прицеп или разгрузите авто`,
          'warn'
        );
      }
    }
    this.syncCargoVisuals();
    return { ids: loadedIds, zoneSummary: Array.from(zoneNames).join(', ') };
  }

  // ===== Сюжетный тутор до первого заработка (шаг 19a) =====

  public advanceTutorial(): void {
    const next = getNextTutorialStage(this.save.economy.tutorialStage, 'next');
    if (next === this.save.economy.tutorialStage) return;
    this.save.economy.tutorialStage = next;
    this.audio.playClick(true);
    this.persistAndNotify();
  }

  public claimTutorialBike(): void {
    this.save.economy.giftedBikeReceived = true;
    this.save.vehicles.bicycle.owned = true;
    this.save.economy.tutorialStage = getNextTutorialStage(
      this.save.economy.tutorialStage,
      'claim_bike'
    );
    if (this.save.activeVehicle !== 'bicycle') {
      this.switchVehicle('bicycle');
    }
    this.audio.playClick(true);
    this.showToast('Подарочный велосипед «Урал» ваш! Возьмите первый заказ (Z)', 'good');
    this.persistAndNotify();
  }

  public skipTutorial(): void {
    this.save.economy.tutorialStage = 'completed';
    this.audio.playClick(false);
    this.showToast('Обучение пропущено', 'info');
    this.persistAndNotify();
  }

  public restartTutorial(): void {
    this.save.economy.tutorialStage = 'welcome';
    this.audio.playClick(true);
    this.showToast('Обучение запущено с начала', 'info');
    this.persistAndNotify();
  }

  private removeJobCargoIds(ids: number[]): void {
    if (ids.length === 0) return;
    const idSet = new Set(ids);
    this.physics.rackCargo = this.physics.rackCargo.filter((c) => !idSet.has(c.id));
    this.physics.droppedCargo = this.physics.droppedCargo.filter((d) => !idSet.has(d.id));
    this.syncCargoVisuals();
  }

  private getJobTargetRadius(offer: DeliveryJobOffer, stage: 'pickup' | 'deliver'): number {
    const ep = getJobEndpointById(offer.worldMode, stage === 'pickup' ? offer.fromId : offer.toId);
    return Math.max(24, (ep?.radiusM ?? 28) + 6);
  }

  public acceptJob(offerId: string): { ok: true } | { ok: false; reason: string } {
    this.ensureJobOffers();
    if (this.activeJob) {
      return { ok: false, reason: 'Сначала завершите или отмените текущий заказ' };
    }
    if (this.physics.isBrokenDown) {
      return { ok: false, reason: 'Автомобиль неисправен — сначала заправьтесь или отремонтируйте' };
    }
    const offer =
      this.jobOffers.find((o) => o.id === offerId) ??
      this.missionOffers.find((o) => o.id === offerId);
    if (!offer) {
      return { ok: false, reason: 'Заказ устарел — обновите список' };
    }
    if (
      this.save.activeVehicle === 'bicycle' &&
      offer.missionKind &&
      offer.missionKind !== 'fragile_express'
    ) {
      this.showToast('Эта миссия доступна только на автомобиле', 'warn');
      return { ok: false, reason: 'Нужен автомобиль' };
    }
    if (offer.requiresTrailer && !this.physics.trailerAttached) {
      this.showToast('Для этого заказа нужен прицеп (Y)', 'warn');
      return { ok: false, reason: 'Прицепите прицеп (Y)' };
    }

    const isPassengerMission = offer.missionKind === 'taxi';
    const { worldX, worldZ } = this.getCurrentWorldCoords();
    const distToFrom = Math.hypot(offer.fromX - worldX, offer.fromZ - worldZ);
    const pickupRad = this.getJobTargetRadius(offer, 'pickup');
    const canLoadNow = distToFrom <= Math.max(pickupRad + 22, 65);

    this.lastJobPayout = null;
    if (canLoadNow) {
      if (isPassengerMission) {
        this.activeJob = {
          offer,
          stage: 'deliver',
          elapsedSec: 0,
          cargoIds: [],
          lastIntegrityPct: 100,
          attachedCount: 1,
          hardImpacts: 0,
        };
        this.showToast(`Пассажир в салоне! Везём в: ${offer.toName}`, 'good');
      } else {
        const { ids, zoneSummary } = this.loadJobCargo(offer);
        if (ids.length === 0) {
          return { ok: false, reason: 'Нет свободного места для погрузки груза' };
        }
        this.activeJob = {
          offer,
          stage: 'deliver',
          elapsedSec: 0,
          cargoIds: ids,
          lastIntegrityPct: 100,
          attachedCount: ids.length,
          hardImpacts: 0,
        };
        this.showToast(
          `Погружено (${zoneSummary})! Везём в: ${offer.toName}`,
          'good'
        );
      }
    } else {
      this.activeJob = {
        offer,
        stage: 'pickup',
        elapsedSec: 0,
        cargoIds: [],
        lastIntegrityPct: 100,
        attachedCount: 0,
        hardImpacts: 0,
      };
      this.showToast(
        isPassengerMission
          ? `Едьте к пассажиру: ${offer.fromName}`
          : `Едьте на погрузку: ${offer.fromName}`,
        'info'
      );
    }
    const nextTut = getNextTutorialStage(this.save.economy.tutorialStage, 'job_accepted');
    if (nextTut !== this.save.economy.tutorialStage) {
      this.save.economy.tutorialStage = nextTut;
      this.persistAndNotify();
    }
    this.jobAutoCooldown = 1.2;
    this.audio.playClick(true);
    this.callbacks.onJobsUpdate?.();
    this.emitHud();
    return { ok: true };
  }

  public cancelActiveJob(): void {
    if (!this.activeJob) return;
    this.removeJobCargoIds(this.activeJob.cargoIds);
    this.activeJob = null;
    this.jobBeaconGroup.visible = false;
    this.audio.playClick(false);
    this.showToast('Заказ отменён, груз выгружен', 'info');
    this.callbacks.onJobsUpdate?.();
    this.emitHud();
  }

  public interactActiveJob(): boolean {
    if (!this.activeJob) return false;
    const job = this.activeJob;
    const { worldX, worldZ } = this.getCurrentWorldCoords();
    const tx = job.stage === 'pickup' ? job.offer.fromX : job.offer.toX;
    const tz = job.stage === 'pickup' ? job.offer.fromZ : job.offer.toZ;
    const dist = Math.hypot(tx - worldX, tz - worldZ);
    const rad = this.getJobTargetRadius(job.offer, job.stage);
    if (dist > rad) return false;

    if (job.stage === 'pickup') {
      if (job.offer.missionKind === 'taxi') {
        job.stage = 'deliver';
        job.attachedCount = 1;
        job.lastIntegrityPct = 100;
        job.hardImpacts = 0;
        this.jobAutoCooldown = 1.5;
        this.audio.playClick(true);
        this.showToast(`Пассажир сел! Везём в: ${job.offer.toName}`, 'good');
        this.callbacks.onJobsUpdate?.();
        this.emitHud();
        return true;
      }
      if (job.offer.requiresTrailer && !this.physics.trailerAttached) {
        this.showToast('Для погрузки прицепите прицеп (Y)', 'warn');
        return false;
      }
      const { ids, zoneSummary } = this.loadJobCargo(job.offer);
      if (ids.length === 0) {
        this.showToast('Не удалось погрузить заказ — освободите место или прицепите прицеп', 'bad');
        return false;
      }
      job.cargoIds = ids;
      job.stage = 'deliver';
      job.attachedCount = ids.length;
      job.lastIntegrityPct = 100;
      job.hardImpacts = 0;
      this.jobAutoCooldown = 1.5;
      this.audio.playClick(true);
      this.showToast(
        `Погружено (${ids.length}: ${zoneSummary}). Везём в: ${job.offer.toName}`,
        'good'
      );
      this.callbacks.onJobsUpdate?.();
      this.emitHud();
      return true;
    }

    // Сдача заказа/миссии: учитываем только реально закреплённые на машине/прицепе места
    const idSet = new Set(job.cargoIds);
    const arrivedIntegrities: number[] = [];
    for (const item of this.physics.rackCargo) {
      if (item.attached && idSet.has(item.id)) {
        arrivedIntegrities.push(item.integrity);
      }
    }

    const vState = this.save.vehicles[this.save.activeVehicle];
    const payoutCore = calculateMissionPayout(
      job.offer,
      arrivedIntegrities,
      job.elapsedSec,
      job.hardImpacts ?? 0,
      vState.livery ?? 'stock'
    );
    const prevLevel = calcVehicleLevel(vState.xp).level;
    vState.xp = Math.min(MAX_SAFE_XP, vState.xp + payoutCore.xpEarned);
    const newLevel = calcVehicleLevel(vState.xp).level;
    this.physics.refreshPerformanceBonuses();

    const wasTutorial = this.save.economy.tutorialStage !== 'completed';
    const tutBonus =
      wasTutorial && this.save.economy.completedJobs === 0
        ? TUTORIAL_FIRST_JOB_BONUS_RUB
        : 0;
    if (tutBonus > 0) {
      this.save.economy.giftedBikeReceived = true;
    }
    this.save.economy.moneyRub = Math.min(
      MAX_SAFE_MONEY_RUB,
      this.save.economy.moneyRub + payoutCore.totalPayRub + tutBonus
    );
    this.save.economy.totalEarnedRub = Math.min(
      MAX_SAFE_MONEY_RUB,
      this.save.economy.totalEarnedRub + payoutCore.totalPayRub + tutBonus
    );
    this.save.economy.completedJobs += 1;
    if (wasTutorial) {
      this.save.economy.tutorialStage = getNextTutorialStage(
        this.save.economy.tutorialStage,
        'job_delivered'
      );
    }

    this.lastJobPayout = {
      ...payoutCore,
      totalPayRub: payoutCore.totalPayRub + tutBonus,
      leveledUp: newLevel > prevLevel,
      newLevel,
    };

    this.removeJobCargoIds(job.cargoIds);
    this.activeJob = null;
    this.jobBeaconGroup.visible = false;
    // Обновляем доску заказов и спецмиссий рядом с новой точкой выгрузки
    this.jobSeed = (this.jobSeed + 1009) >>> 0;
    const activeVid = this.save.activeVehicle;
    this.jobOffers = generateJobOffers(
      this.world.mode,
      worldX,
      worldZ,
      activeVid,
      this.physics.trailerAttached,
      this.jobSeed
    );
    this.missionOffers = generateSpecialMissions(
      this.world.mode,
      worldX,
      worldZ,
      activeVid,
      vState.livery ?? 'stock',
      this.jobSeed
    );

    this.audio.playClick(true);
    this.showToast(
      `Доставлено! +${(payoutCore.totalPayRub + tutBonus).toLocaleString('ru-RU')} ₽` +
        (tutBonus > 0 ? ` (вкл. бонус +${tutBonus} ₽)` : '') +
        ` · +${payoutCore.xpEarned} XP` +
        (newLevel > prevLevel ? ` · Новый уровень ${newLevel}!` : ''),
      'good'
    );
    this.persistAndNotify();
    this.callbacks.onJobsUpdate?.();
    return true;
  }

  private tickActiveJob(dt: number): void {
    const job = this.activeJob;
    if (!job) {
      this.jobBeaconGroup.visible = false;
      return;
    }

    job.elapsedSec += dt;
    if (this.jobAutoCooldown > 0) this.jobAutoCooldown -= dt;

    if (job.stage === 'deliver' && job.cargoIds.length > 0) {
      const idSet = new Set(job.cargoIds);
      let cnt = 0;
      let intSum = 0;
      for (const item of this.physics.rackCargo) {
        if (item.attached && idSet.has(item.id)) {
          cnt++;
          intSum += item.integrity;
        }
      }
      job.attachedCount = cnt;
      job.lastIntegrityPct = cnt > 0 ? Math.round((intSum / cnt) * 100) : 0;
    }

    const { originX, originZ, worldX, worldZ } = this.getCurrentWorldCoords();
    const tx = job.stage === 'pickup' ? job.offer.fromX : job.offer.toX;
    const tz = job.stage === 'pickup' ? job.offer.fromZ : job.offer.toZ;
    const lx = tx - originX;
    const lz = tz - originZ;
    const groundY = this.world.sampleHeight(lx, lz);

    this.jobBeaconGroup.visible = true;
    this.jobBeaconGroup.position.set(lx, groundY + 0.25, lz);
    const colHex = job.offer.missionKind
      ? job.stage === 'pickup'
        ? MISSION_KIND_META[job.offer.missionKind].beaconHex
        : 0x10b981
      : job.stage === 'pickup'
      ? 0xf59e0b
      : 0x10b981;
    this.jobBeaconMat.color.setHex(colHex);
    this.jobBeaconBeamMat.color.setHex(colHex);
    const pulse = 1 + Math.sin(this.totalTimeSec * 4.2) * 0.08;
    this.jobBeaconRing.scale.set(pulse, 1, pulse);
    this.jobBeaconBeamMat.opacity = 0.14 + 0.08 * Math.sin(this.totalTimeSec * 3.0);

    // Автоматическая погрузка/выгрузка при снижении скорости внутри зоны
    if (this.jobAutoCooldown <= 0 && Math.abs(this.physics.speedKmh) < 16) {
      const dist = Math.hypot(tx - worldX, tz - worldZ);
      const rad = this.getJobTargetRadius(job.offer, job.stage);
      if (dist <= rad) {
        this.interactActiveJob();
      }
    }
  }

  public teleportToLocation(id: LocationId): void {
    if (this.world.isCorridor) {
      this.showToast('В режиме «Россия» используйте телепорт в F3', 'info');
      return;
    }
    const loc = getLocationById(id);
    this.physics.resetAt(loc.x, loc.z + (id === 'sawmill' ? 7 : 6), 0);
    this.syncBikeFromPhysics();
    this.audio.playClick(true);
    this.showToast(`Перемещение: ${loc.name}`, 'good');
    this.phase = 'playing';
    this.emitHud();
  }

  public teleportToCoords(x: number, z: number): void {
    if (this.corridorWorld && this.world === this.corridorWorld) {
      const local = this.corridorWorld.resetOriginForWorldPos(x, z);
      this.physics.resetAt(local.localX, local.localZ, Math.PI * 0.5);
      this.syncBikeFromPhysics();
      this.snow.clearTracks();
      this.chunkStreamer?.syncPositions(this.corridorWorld.origin);
      this.chunkStreamer?.primeAround(this.physics.pos.x, this.physics.pos.z);
      this.corridorProps?.syncPositions(this.corridorWorld.origin);
      this.corridorProps?.update(this.physics.pos.x, this.physics.pos.z);
      this.corridorCities?.syncPositions(this.corridorWorld.origin);
      this.corridorCities?.update(this.physics.pos.x, this.physics.pos.z, this.totalTimeSec);
      this.npcSystem?.syncPositions(this.corridorWorld.origin);
      this.snapCameraNearCar();
      this.audio.playClick(true);
      this.showToast(`Телепорт (мир): ${Math.round(x)}, ${Math.round(z)}`, 'info');
      this.phase = 'playing';
      this.emitHud();
      return;
    }
    this.physics.resetAt(x, z, 0);
    this.syncBikeFromPhysics();
    this.audio.playClick(true);
    this.showToast(`Телепорт: ${Math.round(x)}, ${Math.round(z)}`, 'info');
    this.phase = 'playing';
    this.emitHud();
  }

  public talkToNpc(npcId: StoryNpcId): void {
    const talked = this.save.economy.talkedNpcIds ?? [];
    if (!talked.includes(npcId)) {
      this.save.economy.talkedNpcIds = [...talked, npcId];
      this.refreshStoryNpcCache();
      this.persistAndNotify();
    }
  }

  public claimStoryReward(chapterId: string): { ok: boolean; error?: string; rewardRub?: number } {
    const chapter = getChapterById(chapterId);
    if (!chapter) return { ok: false, error: 'Глава не найдена' };
    const claimed = this.save.economy.claimedStoryIds ?? [];
    if (claimed.includes(chapterId)) {
      return { ok: false, error: 'Награда уже получена' };
    }
    const prog = evaluateStoryProgress(this.save.economy).find((p) => p.chapter.id === chapterId);
    if (!prog || prog.status !== 'ready') {
      return { ok: false, error: 'Условия главы ещё не выполнены' };
    }
    this.save.economy.claimedStoryIds = [...claimed, chapterId];
    const talked = this.save.economy.talkedNpcIds ?? [];
    if (!talked.includes(chapter.npcId)) {
      this.save.economy.talkedNpcIds = [...talked, chapter.npcId];
    }
    const reward = chapter.rewardRub;
    this.save.economy.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, this.save.economy.moneyRub + reward);
    this.save.economy.totalEarnedRub = Math.min(
      MAX_SAFE_MONEY_RUB,
      this.save.economy.totalEarnedRub + reward
    );
    this.audio.playClick(true);
    this.showToast(`+${reward.toLocaleString('ru-RU')} ₽ · ${chapter.title}`, 'good');
    this.refreshStoryNpcCache();
    this.persistAndNotify();
    return { ok: true, rewardRub: reward };
  }

  public teleportToNpc(npcId: StoryNpcId): { ok: boolean } {
    const npc = getNpcById(npcId);
    const coords = getNpcWorldCoords(npc, this.save.worldMode);
    // Спавним машину рядом с НПС, чтобы не оказаться внутри персонажа
    this.teleportToCoords(coords.x + 8, coords.z + 8);
    return { ok: true };
  }

  public clearDebugErrors(): void {
    this.debugErrors = [];
  }

  public getDebugSnapshot(): DebugSnapshot {
    const wheelLabels = ['FL', 'FR', 'RL', 'RR'];
    const headingDeg = Math.round(((this.physics.getHeadingRad() * 180) / Math.PI + 360) % 360);
    const info = this.renderer.info;
    return {
      fps: this.currentFps,
      frameMsAvg: this.currentFrameMsAvg,
      frameMsMax: this.currentFrameMsMax,
      drawCalls: info.render.calls,
      triangles: info.render.triangles,
      geometries: info.memory.geometries,
      textures: info.memory.textures,
      programs: info.programs ? info.programs.length : 0,
      canvasWidth: this.renderer.domElement.width,
      canvasHeight: this.renderer.domElement.height,
      pixelRatio: this.renderer.getPixelRatio(),
      drawDistance: this.save.graphics.drawDistance,
      forestDensity: this.save.graphics.forestDensity,
      treeDensityLimit: this.world.treeDensityLimit,
      rockDensityLimit: this.world.rockDensityLimit,
      treesTotal:
        this.world.isCorridor && this.corridorProps
          ? this.corridorProps.getTreeCount()
          : this.world.trees.length,
      rocksTotal: this.world.rocks.length,
      collidersTotal: this.world.colliders.length,
      vehicleId: this.save.activeVehicle,
      x: this.physics.pos.x,
      y: this.physics.pos.y,
      z: this.physics.pos.z,
      headingDeg,
      speedKmh: Math.round(Math.abs(this.physics.speedKmh)),
      rpm: Math.round(this.physics.rpm),
      gear: this.physics.gear,
      turboBoost: this.physics.turboBoost,
      boggedFactor: this.physics.boggedFactor,
      isSoftwareGl: this.isSoftwareGl,
      wheels: this.physics.wheels.map((w, idx) => ({
        id: w.id,
        label: wheelLabels[idx] ?? `W${idx}`,
        grounded: w.grounded,
        loadN: w.loadN,
        slipRatio: w.slipRatio,
        slipMag: w.slipMag,
        surface: w.surface,
        snowDepth: w.snowDepth,
      })),
      errors: this.debugErrors,
      worldMode: this.world.mode,
      worldX:
        this.corridorWorld && this.world === this.corridorWorld
          ? this.physics.pos.x + this.corridorWorld.origin.originX
          : this.physics.pos.x,
      worldZ:
        this.corridorWorld && this.world === this.corridorWorld
          ? this.physics.pos.z + this.corridorWorld.origin.originZ
          : this.physics.pos.z,
      originX:
        this.corridorWorld && this.world === this.corridorWorld
          ? this.corridorWorld.origin.originX
          : 0,
      originZ:
        this.corridorWorld && this.world === this.corridorWorld
          ? this.corridorWorld.origin.originZ
          : 0,
      originShifts:
        this.corridorWorld && this.world === this.corridorWorld
          ? this.corridorWorld.origin.shiftCount
          : 0,
      ...(this.corridorWorld && this.world === this.corridorWorld && this.chunkStreamer
        ? (() => {
            const st = this.chunkStreamer.getStats();
            const os = this.corridorWorld.getOriginStats(this.physics.pos.x, this.physics.pos.z);
            return {
              loadedChunks: st.loadedChunks,
              activeChunks: st.activeChunks,
              midChunks: st.midChunks,
              farChunks: st.farChunks,
              queuedChunks: st.queuedBuilds,
              biomeLabel: os.biomeLabel,
              nearestCity: `${os.nearestCityName} (${os.nearestCityDistM} м)`,
            };
          })()
        : {
            loadedChunks: 0,
            activeChunks: 0,
            midChunks: 0,
            farChunks: 0,
            queuedChunks: 0,
            biomeLabel: 'Тайга (полигон)',
            nearestCity: 'Лесопилка',
          }),
      economy: (() => {
        const activeId = this.save.activeVehicle;
        const vState = this.save.vehicles[activeId];
        const spec = VEHICLE_SPECS[activeId];
        const lvl = calcVehicleLevel(vState.xp);
        let ownedCount = 0;
        for (const id of VEHICLE_ORDER) {
          if (this.save.vehicles[id].owned) ownedCount += 1;
        }
        return {
          schemaVersion: this.save.schemaVersion,
          saveBytes: getStorageUsageBytes(),
          moneyRub: this.save.economy.moneyRub,
          totalEarnedRub: this.save.economy.totalEarnedRub,
          totalSpentRub: this.save.economy.totalSpentRub,
          completedJobs: this.save.economy.completedJobs,
          tutorialStage: this.save.economy.tutorialStage,
          giftedBikeReceived: this.save.economy.giftedBikeReceived,
          activeVehicleOwned: vState.owned,
          activeVehicleXp: vState.xp,
          activeVehicleLevel: lvl.level,
          activeVehicleXpInLevel: lvl.xpInLevel,
          activeVehicleXpForNext: lvl.xpForNext,
          activeVehicleFuelL: vState.fuelL,
          activeVehicleFuelCapL: spec.fuelCapacityL,
          activeVehicleOdometerKm: vState.odometerKm,
          activeVehicleWear: { ...vState.wear },
          activeVehicleLivery: vState.livery,
          ownedVehiclesCount: ownedCount,
          propertiesCount: this.save.economy.ownedProperties.length,
          businessesCount: this.save.economy.ownedBusinesses.length,
          employeesCount: this.save.economy.employees.length,
        };
      })(),
      mp: (() => {
        const m = this.mpClient.getMetrics();
        return {
          status: m.status,
          roomCode: m.roomCode,
          isHost: m.isHost,
          pingMs: m.pingMs,
          txRateHz: m.txRateHz,
          rxRateHz: m.rxRateHz,
          playerCount: m.playerCount,
          maxPlayers: m.maxPlayers,
          collisionsServer: m.collisionsServer,
          collisionsLocal: m.collisionsLocal,
          collisionsEnabled: m.collisionsEnabled,
          lastError: m.lastError,
          clientBytesTx: m.clientBytesTx,
          clientBytesRx: m.clientBytesRx,
          serverTraffic: m.serverTraffic,
        };
      })(),
    };
  }

  // --- Economy / Save v3 Debug & Backup Helpers (Step 16) ---
  public debugAddMoney(deltaRub: number): void {
    const delta = Math.round(deltaRub);
    if (!Number.isFinite(delta) || delta === 0) return;
    const eco = this.save.economy;
    eco.moneyRub = Math.max(0, Math.min(MAX_SAFE_MONEY_RUB, eco.moneyRub + delta));
    if (delta > 0) {
      eco.totalEarnedRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalEarnedRub + delta);
    } else {
      eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + Math.abs(delta));
    }
    this.showToast(`Баланс: ${eco.moneyRub.toLocaleString('ru-RU')} ₽`, 'info');
    this.persistAndNotify();
  }

  public debugAddVehicleXp(deltaXp: number): void {
    const delta = Math.round(deltaXp);
    if (!Number.isFinite(delta) || delta === 0) return;
    const vState = this.save.vehicles[this.save.activeVehicle];
    const prevLvl = calcVehicleLevel(vState.xp).level;
    vState.xp = Math.max(0, Math.min(MAX_SAFE_XP, vState.xp + delta));
    const nextLvl = calcVehicleLevel(vState.xp).level;
    this.physics.refreshPerformanceBonuses();
    if (nextLvl > prevLvl) {
      this.showToast(
        `${VEHICLE_SPECS[this.save.activeVehicle].name}: новый уровень ${nextLvl}`,
        'good'
      );
    } else {
      this.showToast(`XP машины: ${vState.xp.toLocaleString('ru-RU')}`, 'info');
    }
    this.persistAndNotify();
  }

  public debugResetEconomy(): void {
    this.save.economy = {
      moneyRub: STARTING_MONEY_RUB,
      totalEarnedRub: 0,
      totalSpentRub: 0,
      completedJobs: 0,
      tutorialStage: 'welcome',
      giftedBikeReceived: false,
      character: {
        ...DEFAULT_CHARACTER,
        ownedClothingIds: [...DEFAULT_CHARACTER.ownedClothingIds],
      },
      ownedProperties: [],
      ownedBusinesses: [],
      employees: [],
      claimedStoryIds: [],
      talkedNpcIds: [],
      ownedCargoTrailer: false,
      ownedSemiTrailer: false,
      nicknameChangesCount: 0,
    };
    for (const id of VEHICLE_ORDER) {
      const v = this.save.vehicles[id];
      v.xp = 0;
      v.odometerKm = 0;
      v.fuelL = VEHICLE_SPECS[id].fuelCapacityL;
      v.wear = { engine: 1, suspension: 1, brakes: 1, tires: 1 };
      v.livery = 'stock';
      v.rareParts = [];
      v.tuning = { ...DEFAULT_TUNING };
      v.unlocked = {
        colors: [v.color.toLowerCase()],
        liveries: ['stock'],
        engineStages: ['stock'],
        tireCompounds: ['all_season'],
        diffModes: ['open'],
      };
      v.owned = id === 'zhiguli';
    }
    this.physics.refreshPerformanceBonuses();
    this.showToast(`Экономика сброшена (${STARTING_MONEY_RUB} ₽)`, 'warn');
    this.persistAndNotify();
  }

  public exportSave(): string {
    return exportSaveJson(this.save);
  }

  public importSave(rawJson: string): { ok: true } | { ok: false; error: string } {
    const recPreset = recommendInitialPreset(this.isSoftwareGl, this.gpuName);
    const res = importSaveJson(rawJson, recPreset);
    if (!res.ok) return res;
    const prevWorldMode = this.save.worldMode;
    this.save = res.state;
    this.physics.loadVehicle(this.save.activeVehicle, this.save.vehicles[this.save.activeVehicle], true);
    this.syncBikeFromPhysics();
    this.physics.setTrailerAttached(this.save.activeVehicle === 'bicycle' ? false : this.save.trailerAttached);
    this.rebuildCarRig();
    this.rebuildTrailerRig();
    this.applyGraphicsSettings(this.save.graphics);
    this.audio.setSettings(this.save.audio);
    if (this.save.worldMode !== prevWorldMode) {
      this.setWorldMode(this.save.worldMode);
    }
    this.showToast('Сохранение импортировано', 'good');
    this.persistAndNotify();
    this.syncMpProfile();
    return { ok: true };
  }

  private rebuildTrailerRig(): void {
    const castShad = !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0;
    this.scene.remove(this.trailerRig.root);
    this.trailerRig.dispose();
    this.trailerRig = isSemiTractorId(this.save.activeVehicle)
      ? buildSemiTrailerRig(this.save.graphics.materialTier, this.textures, castShad)
      : buildTrailerRig(this.save.graphics.materialTier, this.textures, castShad);
    this.trailerRig.root.visible = this.physics.trailerAttached;
    this.scene.add(this.trailerRig.root);
  }

  // --- Free Sandbox Garage & Tuning (Everything is FREE!) ---
  public switchVehicle(id: VehicleId): void {
    if (this.save.activeVehicle === id) return;
    if (id === 'bicycle' && this.physics.trailerAttached) {
      this.physics.setTrailerAttached(false);
      this.save.trailerAttached = false;
      this.trailerRig.root.visible = false;
    }
    this.save.activeVehicle = id;
    const owned = this.save.vehicles[id];
    this.physics.loadVehicle(id, owned, true);
    if (this.physics.trailerAttached) {
      this.physics.snapTrailerBehindCar();
    }
    if (id === 'bicycle') {
      this.syncBikeFromPhysics();
    }
    this.rebuildCarRig();
    this.rebuildTrailerRig();
    this.syncCargoVisuals();
    this.audio.playClick(true);
    this.showToast(`Выбрано: ${VEHICLE_SPECS[id].name}`, 'good');
    this.persistAndNotify();
    this.syncMpProfile();
  }

  private syncBikeFromPhysics(): void {
    const fwd = this._fwd.set(0, 0, 1).applyQuaternion(this.physics.quat);
    const yaw = Math.atan2(fwd.x, fwd.z);
    this.bikePhysics.syncFromPose(
      this.physics.pos.x,
      this.physics.pos.y,
      this.physics.pos.z,
      yaw
    );
  }

  private ensureVehicleUnlocked(id: VehicleId): VehicleUnlockedState {
    const owned = this.save.vehicles[id];
    if (!owned.unlocked) {
      owned.unlocked = {
        colors: [owned.color.toLowerCase()],
        liveries: ['stock'],
        engineStages: ['stock'],
        tireCompounds: ['all_season'],
        diffModes: ['open'],
      };
    }
    return owned.unlocked;
  }

  public paintVehicle(hex: string): boolean {
    const norm = hex.toLowerCase();
    const id = this.save.activeVehicle;
    const owned = this.save.vehicles[id];
    const unlocked = this.ensureVehicleUnlocked(id);
    if (!unlocked.colors.includes(norm)) {
      const price = getPaintPriceRub(norm);
      if (this.save.economy.moneyRub < price) {
        this.showToast(`Недостаточно средств на покраску: ${price.toLocaleString('ru-RU')} ₽`, 'bad');
        return false;
      }
      this.save.economy.moneyRub -= price;
      this.save.economy.totalSpentRub = Math.min(
        MAX_SAFE_MONEY_RUB * 10,
        this.save.economy.totalSpentRub + price
      );
      unlocked.colors.push(norm);
      this.audio.playDeliverySuccess();
      this.showToast(`Кузов перекрашен (−${price.toLocaleString('ru-RU')} ₽)`, 'good');
    } else {
      this.audio.playClick(true);
    }
    owned.color = hex;
    this.rebuildCarRig();
    this.persistAndNotify();
    this.syncMpProfile();
    return true;
  }

  public setVehicleLivery(livery: VehicleLiveryId): boolean {
    const id = this.save.activeVehicle;
    const allowed: VehicleLiveryId =
      livery === 'taxi' && !VEHICLE_CATALOG[id].isTaxiEligible ? 'stock' : livery;
    const owned = this.save.vehicles[id];
    const unlocked = this.ensureVehicleUnlocked(id);
    if (allowed === 'taxi' && !unlocked.liveries.includes('taxi')) {
      if (this.save.economy.moneyRub < TAXI_LIVERY_PRICE_RUB) {
        this.showToast(
          `Ливрея «Такси» стоит ${TAXI_LIVERY_PRICE_RUB.toLocaleString('ru-RU')} ₽`,
          'bad'
        );
        return false;
      }
      this.save.economy.moneyRub -= TAXI_LIVERY_PRICE_RUB;
      this.save.economy.totalSpentRub = Math.min(
        MAX_SAFE_MONEY_RUB * 10,
        this.save.economy.totalSpentRub + TAXI_LIVERY_PRICE_RUB
      );
      unlocked.liveries.push('taxi');
      this.audio.playDeliverySuccess();
      this.showToast(`Установлена ливрея «Такси» (−${TAXI_LIVERY_PRICE_RUB.toLocaleString('ru-RU')} ₽)`, 'good');
    } else {
      this.audio.playClick(true);
      this.showToast(
        allowed === 'taxi' ? 'Оформление: Такси' : 'Оформление: Обычный кузов',
        'info'
      );
    }
    owned.livery = allowed;
    this.rebuildCarRig();
    this.persistAndNotify();
    this.syncMpProfile();
    return true;
  }

  private applyClothingItemToCharacter(item: ClothingItem): void {
    const ch = this.save.economy.character;
    if (item.category === 'jacket' && item.colorHex) {
      ch.jacketColor = item.colorHex;
    } else if (item.category === 'pants' && item.colorHex) {
      ch.pantsColor = item.colorHex;
    } else if (item.category === 'boots' && item.colorHex) {
      ch.bootsColor = item.colorHex;
    } else if (item.category === 'hat' && item.hatKind) {
      ch.hatKind = item.hatKind;
    } else if (item.category === 'accessory' && item.accessoryKind) {
      ch.accessoryKind = item.accessoryKind;
    }
  }

  public updateCharacter(
    patch: Partial<
      Pick<
        CharacterAppearance,
        'name' | 'jacketColor' | 'pantsColor' | 'bootsColor' | 'hatKind' | 'accessoryKind'
      >
    >
  ): void {
    const ch = this.save.economy.character;
    const owned = ch.ownedClothingIds;
    if (patch.name !== undefined) {
      const nextName = sanitizeNickname(patch.name, DEFAULT_CHARACTER.name);
      if (nextName !== ch.name) {
        const changes = this.save.economy.nicknameChangesCount ?? 0;
        if (changes >= 1) {
          if (this.save.economy.moneyRub < NICKNAME_CHANGE_FEE_RUB) {
            this.showToast(
              `Смена позывного стоит ${NICKNAME_CHANGE_FEE_RUB.toLocaleString('ru-RU')} ₽`,
              'bad'
            );
            return;
          }
          this.save.economy.moneyRub -= NICKNAME_CHANGE_FEE_RUB;
          this.save.economy.totalSpentRub = Math.min(
            MAX_SAFE_MONEY_RUB * 10,
            this.save.economy.totalSpentRub + NICKNAME_CHANGE_FEE_RUB
          );
          this.showToast(
            `Позывной изменён на «${nextName}» (−${NICKNAME_CHANGE_FEE_RUB.toLocaleString('ru-RU')} ₽)`,
            'good'
          );
        } else {
          this.showToast(`Позывной изменён на «${nextName}» (первая смена бесплатно)`, 'good');
        }
        ch.name = nextName;
        this.save.economy.nicknameChangesCount = changes + 1;
      }
    }
    if (patch.jacketColor !== undefined) {
      const col = sanitizeColor(patch.jacketColor, DEFAULT_CHARACTER.jacketColor);
      if (isJacketColorOwned(col, owned)) {
        ch.jacketColor = col;
      } else {
        this.showToast('Эта куртка ещё не куплена — откройте «Магазин одежды»', 'info');
      }
    }
    if (patch.pantsColor !== undefined) {
      const col = sanitizeColor(patch.pantsColor, DEFAULT_CHARACTER.pantsColor);
      if (isPantsColorOwned(col, owned)) {
        ch.pantsColor = col;
      } else {
        this.showToast('Эти штаны ещё не куплены — откройте «Магазин одежды»', 'info');
      }
    }
    if (patch.bootsColor !== undefined) {
      const col = sanitizeColor(patch.bootsColor, DEFAULT_CHARACTER.bootsColor);
      if (isBootsColorOwned(col, owned)) {
        ch.bootsColor = col;
      } else {
        this.showToast('Эта обувь ещё не куплена — откройте «Магазин одежды»', 'info');
      }
    }
    if (patch.hatKind !== undefined) {
      const hat = sanitizeHatKind(patch.hatKind, DEFAULT_CHARACTER.hatKind);
      if (isHatKindOwned(hat, owned)) {
        ch.hatKind = hat;
      } else {
        this.showToast('Этот головной убор ещё не куплен — откройте «Магазин одежды»', 'info');
      }
    }
    if (patch.accessoryKind !== undefined) {
      const acc = sanitizeAccessoryKind(patch.accessoryKind, DEFAULT_CHARACTER.accessoryKind);
      const accOwned =
        acc === 'none' || isClothingOwned(`acc_${acc}`, owned);
      if (accOwned) {
        ch.accessoryKind = acc;
      } else {
        this.showToast('Этот аксессуар ещё не куплен — откройте «Магазин одежды»', 'info');
      }
    }
    this.driverRig.setAppearance(ch);
    this.persistAndNotify();
    this.syncMpProfile(ch.name);
  }

  public buyClothingItem(itemId: string): { ok: boolean; error?: string } {
    const item = getClothingItem(itemId);
    if (!item) return { ok: false, error: 'Вещь не найдена' };
    const eco = this.save.economy;
    const ch = eco.character;
    if (isClothingOwned(itemId, ch.ownedClothingIds)) {
      return this.equipClothingItem(itemId);
    }
    if (eco.moneyRub < item.priceRub) {
      const msg = `Недостаточно средств: нужно ${item.priceRub.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    eco.moneyRub -= item.priceRub;
    eco.totalSpentRub += item.priceRub;
    ch.ownedClothingIds = Array.from(new Set([...ch.ownedClothingIds, item.id]));
    this.applyClothingItemToCharacter(item);
    this.driverRig.setAppearance(ch);
    this.showToast(`Куплено и надето: ${item.name} (−${item.priceRub.toLocaleString('ru-RU')} ₽)`, 'good');
    this.persistAndNotify();
    this.syncMpProfile(ch.name);
    return { ok: true };
  }

  public equipClothingItem(itemId: string): { ok: boolean; error?: string } {
    const item = getClothingItem(itemId);
    if (!item) return { ok: false, error: 'Вещь не найдена' };
    const ch = this.save.economy.character;
    if (!isClothingOwned(itemId, ch.ownedClothingIds)) {
      const msg = 'Сначала купите эту вещь в магазине одежды';
      this.showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    this.applyClothingItemToCharacter(item);
    this.driverRig.setAppearance(ch);
    this.showToast(`Надето: ${item.name}`, 'info');
    this.persistAndNotify();
    this.syncMpProfile(ch.name);
    return { ok: true };
  }

  public buyOutfitBundle(bundleId: string): { ok: boolean; error?: string } {
    const bundle = OUTFIT_BUNDLES.find((b) => b.id === bundleId);
    if (!bundle) return { ok: false, error: 'Комплект не найден' };
    const eco = this.save.economy;
    const ch = eco.character;
    const { finalPrice, missingIds } = calcOutfitBundlePrice(bundle, ch.ownedClothingIds);
    if (missingIds.length > 0 && eco.moneyRub < finalPrice) {
      const msg = `Недостаточно средств: нужно ${finalPrice.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    if (missingIds.length > 0) {
      eco.moneyRub -= finalPrice;
      eco.totalSpentRub += finalPrice;
      ch.ownedClothingIds = Array.from(new Set([...ch.ownedClothingIds, ...missingIds]));
    }
    for (const id of bundle.itemIds) {
      const item = getClothingItem(id);
      if (item) this.applyClothingItemToCharacter(item);
    }
    this.driverRig.setAppearance(ch);
    this.showToast(
      missingIds.length > 0
        ? `Куплен и надет ${bundle.name} (−${finalPrice.toLocaleString('ru-RU')} ₽)`
        : `Надет ${bundle.name}`,
      missingIds.length > 0 ? 'good' : 'info'
    );
    this.persistAndNotify();
    this.syncMpProfile(ch.name);
    return { ok: true };
  }

  public buyProperty(propertyId: string): { ok: boolean; error?: string } {
    const spec = getPropertyById(propertyId);
    if (!spec) return { ok: false, error: 'Объект не найден' };
    const eco = this.save.economy;
    if (isPropertyOwned(propertyId, eco.ownedProperties)) {
      return { ok: false, error: 'Объект уже в собственности' };
    }
    if (eco.moneyRub < spec.priceRub) {
      const msg = `Недостаточно средств: нужно ${spec.priceRub.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    eco.moneyRub -= spec.priceRub;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + spec.priceRub);
    eco.ownedProperties = [
      ...eco.ownedProperties,
      { id: spec.id, purchasedAt: Date.now() },
    ];
    this.audio.playClick(true);
    this.showToast(
      `Куплено: ${spec.name} (−${spec.priceRub.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public sellProperty(propertyId: string): { ok: boolean; error?: string } {
    const spec = getPropertyById(propertyId);
    if (!spec) return { ok: false, error: 'Объект не найден' };
    const eco = this.save.economy;
    if (!isPropertyOwned(propertyId, eco.ownedProperties)) {
      return { ok: false, error: 'Объект не в собственности' };
    }
    const refund = calcPropertySellPriceRub(spec);
    eco.ownedProperties = eco.ownedProperties.filter((p) => p.id !== propertyId);
    eco.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, eco.moneyRub + refund);
    this.audio.playClick(true);
    this.showToast(
      `Продано: ${spec.name} (+${refund.toLocaleString('ru-RU')} ₽)`,
      'info'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public teleportToProperty(propertyId: string): { ok: boolean; error?: string } {
    const spec = getPropertyById(propertyId);
    if (!spec) return { ok: false, error: 'Объект не найден' };
    if (!isPropertyOwned(propertyId, this.save.economy.ownedProperties)) {
      const msg = 'Сначала купите этот объект';
      this.showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    if (!this.corridorWorld || this.world !== this.corridorWorld) {
      const msg = 'Переезд к недвижимости доступен на карте Россия';
      this.showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    const pos = getPropertySpawnCoords(spec);
    if (!pos) {
      const msg = 'Точка спавна объекта не найдена';
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    this.teleportToCoords(pos.x, pos.z);
    this.showToast(`Перемещение к объекту: ${spec.name}`, 'good');
    this.emitHud();
    return { ok: true };
  }

  private syncBusinessStaffCounts(): void {
    const eco = this.save.economy;
    for (const biz of eco.ownedBusinesses) {
      biz.staffCount = eco.employees.filter((e) => e.businessId === biz.id).length;
    }
  }

  // Фиксирует накопленную прибыль конкретной точки перед сменой уровня или штата,
  // чтобы изменения не пересчитывали уже прошедшее время задним числом
  private settleBusinessProfit(businessId: string, nowMs: number): number {
    const eco = this.save.economy;
    const spec = getBusinessById(businessId);
    const entry = getOwnedBusiness(businessId, eco.ownedBusinesses);
    if (!spec || !entry) return 0;
    const cf = calcBusinessCashflow(spec, entry, eco.employees, nowMs);
    entry.lastCollectedAt = nowMs;
    if (cf.pendingNetRub > 0) {
      eco.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, eco.moneyRub + cf.pendingNetRub);
      eco.totalEarnedRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalEarnedRub + cf.pendingNetRub);
    }
    return cf.pendingNetRub;
  }

  public buyBusiness(businessId: string): { ok: boolean; error?: string } {
    const spec = getBusinessById(businessId);
    if (!spec) return { ok: false, error: 'Бизнес не найден' };
    const eco = this.save.economy;
    if (isBusinessOwned(businessId, eco.ownedBusinesses)) {
      return { ok: false, error: 'Бизнес уже куплен' };
    }
    if (eco.moneyRub < spec.priceRub) {
      const msg = `Недостаточно средств: нужно ${spec.priceRub.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    const now = Date.now();
    eco.moneyRub -= spec.priceRub;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + spec.priceRub);
    eco.ownedBusinesses = [
      ...eco.ownedBusinesses,
      {
        id: spec.id,
        purchasedAt: now,
        level: 1,
        staffCount: 0,
        lastCollectedAt: now,
      },
    ];
    this.audio.playClick(true);
    this.showToast(
      `Куплен бизнес: ${spec.name} (−${spec.priceRub.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public upgradeBusiness(businessId: string): { ok: boolean; error?: string } {
    const spec = getBusinessById(businessId);
    if (!spec) return { ok: false, error: 'Бизнес не найден' };
    const eco = this.save.economy;
    const entry = getOwnedBusiness(businessId, eco.ownedBusinesses);
    if (!entry) return { ok: false, error: 'Бизнес не куплен' };
    if (entry.level >= spec.maxLevel) {
      return { ok: false, error: 'Достигнут максимальный уровень' };
    }
    const cost = calcBusinessUpgradeCostRub(spec, entry.level);
    if (eco.moneyRub < cost) {
      const msg = `Недостаточно средств: нужно ${cost.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    const settled = this.settleBusinessProfit(businessId, Date.now());
    eco.moneyRub -= cost;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + cost);
    entry.level += 1;
    this.audio.playClick(true);
    const settledNote = settled > 0 ? ` · собрано +${settled.toLocaleString('ru-RU')} ₽` : '';
    this.showToast(
      `${spec.name}: ур. ${entry.level} (−${cost.toLocaleString('ru-RU')} ₽${settledNote})`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public sellBusiness(businessId: string): { ok: boolean; error?: string } {
    const spec = getBusinessById(businessId);
    if (!spec) return { ok: false, error: 'Бизнес не найден' };
    const eco = this.save.economy;
    const entry = getOwnedBusiness(businessId, eco.ownedBusinesses);
    if (!entry) return { ok: false, error: 'Бизнес не куплен' };
    const settled = this.settleBusinessProfit(businessId, Date.now());
    const refund = calcBusinessSellPriceRub(spec, entry.level);
    eco.ownedBusinesses = eco.ownedBusinesses.filter((b) => b.id !== businessId);
    eco.employees = eco.employees.map((e) =>
      e.businessId === businessId ? { ...e, businessId: null } : e
    );
    eco.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, eco.moneyRub + refund);
    this.syncBusinessStaffCounts();
    this.audio.playClick(true);
    const extra = settled > 0 ? ` + прибыль ${settled.toLocaleString('ru-RU')} ₽` : '';
    this.showToast(
      `Продан бизнес: ${spec.name} (+${refund.toLocaleString('ru-RU')} ₽${extra})`,
      'info'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public collectBusinessProfit(businessId: string): { ok: boolean; collected: number } {
    const spec = getBusinessById(businessId);
    const eco = this.save.economy;
    const entry = getOwnedBusiness(businessId, eco.ownedBusinesses);
    if (!spec || !entry) return { ok: false, collected: 0 };
    const now = Date.now();
    const cf = calcBusinessCashflow(spec, entry, eco.employees, now);
    if (cf.pendingNetRub <= 0) {
      this.showToast('Пока нечего собирать', 'info');
      return { ok: false, collected: 0 };
    }
    const collected = this.settleBusinessProfit(businessId, now);
    this.audio.playClick(true);
    this.showToast(
      `Собрано с «${spec.name}»: +${collected.toLocaleString('ru-RU')} ₽`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true, collected };
  }

  public collectAllBusinessProfits(): { ok: boolean; collected: number } {
    const eco = this.save.economy;
    const now = Date.now();
    let total = 0;
    for (const entry of eco.ownedBusinesses) {
      const spec = getBusinessById(entry.id);
      if (!spec) continue;
      const cf = calcBusinessCashflow(spec, entry, eco.employees, now);
      if (cf.pendingNetRub > 0) {
        total += this.settleBusinessProfit(entry.id, now);
      }
    }
    if (total <= 0) {
      this.showToast('Прибыль ещё не накопилась', 'info');
      return { ok: false, collected: 0 };
    }
    this.audio.playClick(true);
    this.showToast(`Собрано со всех бизнесов: +${total.toLocaleString('ru-RU')} ₽`, 'good');
    this.persistAndNotify();
    return { ok: true, collected: total };
  }

  public teleportToBusiness(businessId: string): { ok: boolean; error?: string } {
    const spec = getBusinessById(businessId);
    if (!spec) return { ok: false, error: 'Бизнес не найден' };
    if (!isBusinessOwned(businessId, this.save.economy.ownedBusinesses)) {
      const msg = 'Сначала купите этот бизнес';
      this.showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    if (!this.corridorWorld || this.world !== this.corridorWorld) {
      const msg = 'Переезд к бизнесу доступен на карте Россия';
      this.showToast(msg, 'info');
      return { ok: false, error: msg };
    }
    const pos = getBusinessSpawnCoords(spec);
    if (!pos) {
      const msg = 'Точка спавна бизнеса не найдена';
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    this.teleportToCoords(pos.x, pos.z);
    this.showToast(`Перемещение к точке: ${spec.name}`, 'good');
    this.emitHud();
    return { ok: true };
  }

  public hireEmployee(
    role: EmployeeRole,
    name: string
  ): { ok: boolean; error?: string } {
    const roleSpec = EMPLOYEE_ROLES[role];
    const eco = this.save.economy;
    if (!roleSpec) return { ok: false, error: 'Неизвестная роль' };
    if (eco.employees.length >= MAX_COMPANY_EMPLOYEES) {
      const msg = `Достигнут лимит штата (${MAX_COMPANY_EMPLOYEES})`;
      this.showToast(msg, 'warn');
      return { ok: false, error: msg };
    }
    if (eco.moneyRub < roleSpec.hireCostRub) {
      const msg = `Недостаточно средств: нужно ${roleSpec.hireCostRub.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    const now = Date.now();
    const safeName = name.trim().slice(0, 32) || roleSpec.label;
    eco.moneyRub -= roleSpec.hireCostRub;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + roleSpec.hireCostRub);
    eco.employees = [
      ...eco.employees,
      {
        id: `emp_${now}_${Math.floor(Math.random() * 10_000)}`,
        name: safeName,
        role,
        businessId: null,
        wagePerHour: roleSpec.wagePerHour,
        hiredAt: now,
      },
    ];
    this.audio.playClick(true);
    this.showToast(
      `Нанят сотрудник: ${safeName} (${roleSpec.label}, −${roleSpec.hireCostRub.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  public assignEmployee(
    employeeId: string,
    businessId: string | null
  ): { ok: boolean; error?: string } {
    const eco = this.save.economy;
    const emp = eco.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Сотрудник не найден' };
    if (emp.businessId === businessId) return { ok: true };

    if (businessId !== null) {
      const spec = getBusinessById(businessId);
      if (!spec || !isBusinessOwned(businessId, eco.ownedBusinesses)) {
        return { ok: false, error: 'Бизнес не в собственности' };
      }
      const occupied = eco.employees.filter(
        (e) => e.businessId === businessId && e.id !== employeeId
      ).length;
      if (occupied >= spec.maxStaff) {
        const msg = `В «${spec.name}» нет свободных мест`;
        this.showToast(msg, 'warn');
        return { ok: false, error: msg };
      }
    }

    const now = Date.now();
    if (emp.businessId) this.settleBusinessProfit(emp.businessId, now);
    if (businessId) this.settleBusinessProfit(businessId, now);

    emp.businessId = businessId;
    this.syncBusinessStaffCounts();
    this.audio.playClick(true);
    const targetName = businessId ? getBusinessById(businessId)?.name ?? 'бизнес' : 'резерв';
    this.showToast(`${emp.name}: назначен на «${targetName}»`, 'info');
    this.persistAndNotify();
    return { ok: true };
  }

  public fireEmployee(employeeId: string): { ok: boolean; error?: string } {
    const eco = this.save.economy;
    const emp = eco.employees.find((e) => e.id === employeeId);
    if (!emp) return { ok: false, error: 'Сотрудник не найден' };
    if (emp.businessId) {
      this.settleBusinessProfit(emp.businessId, Date.now());
    }
    eco.employees = eco.employees.filter((e) => e.id !== employeeId);
    this.syncBusinessStaffCounts();
    this.audio.playClick(true);
    this.showToast(`Уволен: ${emp.name}`, 'info');
    this.persistAndNotify();
    return { ok: true };
  }

  public buyUpgrade(id: UpgradeId): void {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('Обвес и оснащение доступны только для автомобилей', 'info');
      return;
    }
    const owned = this.save.vehicles[this.save.activeVehicle];
    if (owned.upgrades[id]) return;
    const info = UPGRADE_CATALOG.find((u) => u.id === id);
    if (!info) return;
    const eco = this.save.economy;
    if (eco.moneyRub < info.price) {
      this.showToast(
        `Недостаточно средств: нужно ${info.price.toLocaleString('ru-RU')} ₽`,
        'bad'
      );
      return;
    }
    eco.moneyRub -= info.price;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + info.price);
    owned.upgrades[id] = true;
    if (id === 'chains') {
      this.physics.chainsEquipped = true;
    } else if (id === 'studs') {
      // Синхронизируем платную шипованную резину с тюнинг-шинами
      const unlocked = this.ensureVehicleUnlocked(this.save.activeVehicle);
      if (!unlocked.tireCompounds.includes('winter_studs')) {
        unlocked.tireCompounds.push('winter_studs');
      }
      const t = owned.tuning ?? DEFAULT_TUNING;
      owned.tuning = { ...t, tireCompound: 'winter_studs' };
    }
    this.physics.loadVehicle(this.save.activeVehicle, owned, true);
    this.rebuildCarRig();
    this.audio.playDeliverySuccess();
    this.showToast(
      `Установлено: ${info.name} (−${info.price.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    this.syncMpProfile();
  }

  public updateTuning(patch: Partial<VehicleTuning>): boolean {
    const id = this.save.activeVehicle;
    if (id === 'bicycle') {
      this.showToast('Двигатель, дифференциал и сход-развал недоступны для велосипеда', 'info');
      return false;
    }
    const owned = this.save.vehicles[id];
    const unlocked = this.ensureVehicleUnlocked(id);
    const current = owned.tuning ?? DEFAULT_TUNING;
    const eco = this.save.economy;
    let totalCost = 0;

    // 1. Покупка/переключение двигателя
    if (patch.engineStage !== undefined && patch.engineStage !== current.engineStage) {
      if (!unlocked.engineStages.includes(patch.engineStage)) {
        totalCost += ENGINE_STAGE_PRICES[patch.engineStage];
      }
    }
    // 2. Покупка/переключение резины
    if (patch.tireCompound !== undefined && patch.tireCompound !== current.tireCompound) {
      if (!unlocked.tireCompounds.includes(patch.tireCompound)) {
        totalCost += TIRE_COMPOUND_PRICES[patch.tireCompound];
      }
    }
    // 3. Покупка/переключение дифференциала
    if (patch.diffMode !== undefined && patch.diffMode !== current.diffMode) {
      if (!unlocked.diffModes.includes(patch.diffMode)) {
        totalCost += DIFF_MODE_PRICES[patch.diffMode];
      }
    }
    // 4. Плата за работу СТО при изменении тонких настроек подвески/КПП/тормозов
    const setupKeys: Array<keyof VehicleTuning> = [
      'rideHeightCm',
      'springRateMult',
      'frontCamberDeg',
      'rearCamberDeg',
      'steeringLockDeg',
      'brakeBiasFront',
      'finalDriveMult',
    ];
    const hasSetupChange = setupKeys.some(
      (k) => patch[k] !== undefined && Math.abs(Number(patch[k]) - Number(current[k])) > 1e-4
    );
    if (hasSetupChange) {
      totalCost += TUNING_SETUP_FEE_RUB;
    }

    if (totalCost > 0 && eco.moneyRub < totalCost) {
      this.showToast(`Недостаточно средств: нужно ${totalCost.toLocaleString('ru-RU')} ₽`, 'bad');
      return false;
    }

    if (totalCost > 0) {
      eco.moneyRub -= totalCost;
      eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + totalCost);
    }

    if (patch.engineStage !== undefined && !unlocked.engineStages.includes(patch.engineStage)) {
      unlocked.engineStages.push(patch.engineStage);
    }
    if (patch.tireCompound !== undefined && !unlocked.tireCompounds.includes(patch.tireCompound)) {
      unlocked.tireCompounds.push(patch.tireCompound);
      if (patch.tireCompound === 'winter_studs') {
        owned.upgrades.studs = true;
      }
    }
    if (patch.diffMode !== undefined && !unlocked.diffModes.includes(patch.diffMode)) {
      unlocked.diffModes.push(patch.diffMode);
    }

    owned.tuning = { ...current, ...patch };
    this.physics.loadVehicle(id, owned, true);
    if (totalCost > 0) {
      this.audio.playDeliverySuccess();
      this.showToast(`Тюнинг применён (−${totalCost.toLocaleString('ru-RU')} ₽)`, 'good');
    } else {
      this.audio.playClick(true);
    }
    this.persistAndNotify();
    this.syncMpProfile();
    return true;
  }

  public resetTuning(): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    owned.tuning = { ...DEFAULT_TUNING };
    this.physics.loadVehicle(this.save.activeVehicle, owned, true);
    this.audio.playClick(true);
    this.showToast('Настройки сброшены в сток (купленные узлы сохранены)', 'info');
    this.persistAndNotify();
    this.syncMpProfile();
  }

  // --- Локальный аукцион редких и заряженных авто ---
  public getAuctionRefreshNonce(): number {
    return this.auctionRefreshNonce;
  }

  public refreshAuction(): boolean {
    const eco = this.save.economy;
    if (eco.moneyRub < AUCTION_REFRESH_COST_RUB) {
      this.showToast(
        `Обновление аукциона стоит ${AUCTION_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽`,
        'bad'
      );
      return false;
    }
    eco.moneyRub -= AUCTION_REFRESH_COST_RUB;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + AUCTION_REFRESH_COST_RUB);
    this.auctionRefreshNonce += 1;
    this.audio.playClick(true);
    this.showToast(`Лоты аукциона обновлены (−${AUCTION_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽)`, 'info');
    this.persistAndNotify();
    return true;
  }

  public buyAuctionVehicle(lot: AuctionLot, paidRub: number): { ok: boolean; error?: string } {
    const target = this.save.vehicles[lot.vehicleId];
    if (!target) return { ok: false, error: 'Модель не найдена' };
    if (target.owned) {
      return { ok: false, error: 'Такая машина уже есть в вашем гараже' };
    }
    const cost = Math.max(lot.startBidRub, Math.round(paidRub));
    if (this.save.economy.moneyRub < cost) {
      const msg = `Недостаточно средств для оплаты лота: ${cost.toLocaleString('ru-RU')} ₽`;
      this.showToast(msg, 'bad');
      return { ok: false, error: msg };
    }
    this.save.economy.moneyRub -= cost;
    this.save.economy.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, this.save.economy.totalSpentRub + cost);
    target.owned = true;
    target.color = lot.color;
    target.livery = lot.livery;
    target.odometerKm = lot.odometerKm;
    target.wear = { ...lot.wear };
    target.fuelL = VEHICLE_SPECS[lot.vehicleId].fuelCapacityL * 0.75;
    target.tuning = {
      ...DEFAULT_TUNING,
      engineStage: lot.engineStage,
      tireCompound: lot.tireCompound,
      diffMode: lot.diffMode,
    };
    const unlocked = this.ensureVehicleUnlocked(lot.vehicleId);
    if (!unlocked.colors.includes(lot.color.toLowerCase())) unlocked.colors.push(lot.color.toLowerCase());
    if (!unlocked.liveries.includes(lot.livery)) unlocked.liveries.push(lot.livery);
    if (!unlocked.engineStages.includes(lot.engineStage)) unlocked.engineStages.push(lot.engineStage);
    if (!unlocked.tireCompounds.includes(lot.tireCompound)) unlocked.tireCompounds.push(lot.tireCompound);
    if (!unlocked.diffModes.includes(lot.diffMode)) unlocked.diffModes.push(lot.diffMode);
    for (const up of lot.bonusUpgrades) {
      target.upgrades[up] = true;
    }
    if (lot.tireCompound === 'winter_studs') target.upgrades.studs = true;
    this.audio.playDeliverySuccess();
    this.showToast(
      `Аукцион выигран: ${lot.title} (−${cost.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    return { ok: true };
  }

  // --- 3D-шоурум тюнинга (Forza-стиль без второго WebGL-контекста) ---
  public setShowroomMode(active: boolean, shiftRight = true): void {
    this.showroomActive = active;
    this.showroomShiftRight = shiftRight;
    if (active) {
      this.showroomYaw = 0.78;
      this.showroomTargetYaw = 0.78;
      this.showroomPitch = 0.22;
      this.showroomTargetPitch = 0.22;
      this.showroomZoom = 1.0;
      this.showroomTargetZoom = 1.0;
    }
  }

  public focusShowroomNode(node: ShowroomNodeId): void {
    const isBike = this.save.activeVehicle === 'bicycle';
    if (isBike) {
      this.showroomTargetYaw = node === 'tires' ? 1.45 : 0.95;
      this.showroomTargetPitch = 0.2;
      this.showroomTargetZoom = 0.92;
      return;
    }
    switch (node) {
      case 'engine':
        this.showroomTargetYaw = 0.45;
        this.showroomTargetPitch = 0.26;
        this.showroomTargetZoom = 0.88;
        break;
      case 'tires':
        this.showroomTargetYaw = 1.32;
        this.showroomTargetPitch = 0.14;
        this.showroomTargetZoom = 0.92;
        break;
      case 'suspension':
        this.showroomTargetYaw = 1.56;
        this.showroomTargetPitch = 0.1;
        this.showroomTargetZoom = 0.86;
        break;
      case 'diff':
        this.showroomTargetYaw = Math.PI - 0.35;
        this.showroomTargetPitch = 0.16;
        this.showroomTargetZoom = 0.92;
        break;
      case 'brakes':
        this.showroomTargetYaw = 1.98;
        this.showroomTargetPitch = 0.15;
        this.showroomTargetZoom = 0.9;
        break;
      case 'body':
      default:
        this.showroomTargetYaw = 0.78;
        this.showroomTargetPitch = 0.26;
        this.showroomTargetZoom = 1.08;
        break;
    }
  }

  public getShowroomAnchors(): ShowroomAnchorScreen[] {
    const w = Math.max(1, this.mountEl.clientWidth);
    const h = Math.max(1, this.mountEl.clientHeight);
    const isBike = this.save.activeVehicle === 'bicycle';
    const halfL = Math.max(0.85, this.physics.spec.bodyLength * 0.45);
    const halfW = Math.max(0.32, this.physics.spec.bodyWidth * 0.48);

    const locals: Array<{ id: ShowroomNodeId; x: number; y: number; z: number }> = isBike
      ? [
          { id: 'body', x: 0, y: 0.95, z: 0.1 },
          { id: 'tires', x: 0, y: 0.38, z: 0.65 },
        ]
      : [
          { id: 'engine', x: 0.1, y: 0.95, z: halfL * 0.78 },
          { id: 'tires', x: halfW * 0.95, y: 0.42, z: halfL * 0.62 },
          { id: 'suspension', x: halfW * 0.95, y: 0.68, z: -halfL * 0.05 },
          { id: 'brakes', x: -halfW * 0.92, y: 0.42, z: -halfL * 0.56 },
          { id: 'diff', x: 0, y: 0.58, z: -halfL * 0.92 },
          { id: 'body', x: -halfW * 0.35, y: 1.55, z: 0.1 },
        ];

    this.camera.updateMatrixWorld();
    return locals.map((pt) => {
      this.showroomProjVec.set(pt.x, pt.y, pt.z).applyQuaternion(this._renderQuat).add(this._renderPos);
      this.showroomProjVec.project(this.camera);
      const visible =
        this.showroomProjVec.z >= -1 &&
        this.showroomProjVec.z <= 1 &&
        this.showroomProjVec.x >= -1.05 &&
        this.showroomProjVec.x <= 1.05 &&
        this.showroomProjVec.y >= -1.05 &&
        this.showroomProjVec.y <= 1.05;
      return {
        id: pt.id,
        x: (this.showroomProjVec.x * 0.5 + 0.5) * w,
        y: (-this.showroomProjVec.y * 0.5 + 0.5) * h,
        visible,
      };
    });
  }

  // --- Коллекционный рынок редких деталей (шаг 25) ---
  public getRareMarketRefreshNonce(): number {
    return this.marketRefreshNonce;
  }

  public buyRarePart(partId: string): boolean {
    if (this.save.activeVehicle === 'bicycle') {
      this.showToast('Коллекционные детали доступны только для автомобилей', 'info');
      return false;
    }
    const part = getRarePartById(partId);
    if (!part) {
      this.showToast('Деталь не найдена в каталоге', 'bad');
      return false;
    }
    const owned = this.save.vehicles[this.save.activeVehicle];
    if (owned.rareParts.includes(part.id)) {
      this.showToast('Эта деталь уже установлена на машине', 'info');
      return false;
    }
    const level = calcVehicleLevel(owned.xp).level;
    if (level < part.minLevel) {
      this.showToast(`Требуется уровень машины ${part.minLevel} (сейчас ${level})`, 'warn');
      return false;
    }
    // В одной категории одновременно стоит только одна редкая деталь.
    const conflictId = owned.rareParts.find((id) => getRarePartById(id)?.category === part.category);
    if (conflictId) {
      const catLabel = RARE_PART_CATEGORY_LABELS[part.category];
      this.showToast(`Слот «${catLabel}» занят — сначала продайте текущую деталь`, 'warn');
      return false;
    }
    const eco = this.save.economy;
    if (eco.moneyRub < part.priceRub) {
      this.showToast(`Недостаточно средств: нужно ${part.priceRub.toLocaleString('ru-RU')} ₽`, 'bad');
      return false;
    }
    eco.moneyRub -= part.priceRub;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + part.priceRub);
    owned.rareParts = [...owned.rareParts, part.id];
    this.physics.refreshPerformanceBonuses();
    this.audio.playDeliverySuccess();
    this.showToast(`Установлено: ${part.name} (−${part.priceRub.toLocaleString('ru-RU')} ₽)`, 'good');
    this.persistAndNotify();
    return true;
  }

  public sellRarePart(partId: string): boolean {
    const owned = this.save.vehicles[this.save.activeVehicle];
    if (!owned.rareParts.includes(partId)) return false;
    const part = getRarePartById(partId);
    owned.rareParts = owned.rareParts.filter((id) => id !== partId);
    if (part) {
      const refund = calcRarePartSellPriceRub(part);
      this.save.economy.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, this.save.economy.moneyRub + refund);
      this.showToast(`Продано: ${part.name} (+${refund.toLocaleString('ru-RU')} ₽)`, 'info');
    } else {
      this.showToast('Неизвестная деталь снята', 'info');
    }
    this.physics.refreshPerformanceBonuses();
    this.audio.playClick(true);
    this.persistAndNotify();
    return true;
  }

  public refreshRareMarket(): boolean {
    const eco = this.save.economy;
    if (eco.moneyRub < MARKET_REFRESH_COST_RUB) {
      this.showToast(
        `Нужно ${MARKET_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽ для обновления завоза`,
        'bad'
      );
      return false;
    }
    eco.moneyRub -= MARKET_REFRESH_COST_RUB;
    eco.totalSpentRub = Math.min(
      MAX_SAFE_MONEY_RUB * 10,
      eco.totalSpentRub + MARKET_REFRESH_COST_RUB
    );
    this.marketRefreshNonce += 1;
    this.audio.playClick(true);
    this.showToast(`Новый завоз на рынке (−${MARKET_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽)`, 'info');
    this.persistAndNotify();
    return true;
  }

  // --- Б/у рынок техники (шаг 26) ---
  public getUsedMarketRefreshNonce(): number {
    return this.usedMarketRefreshNonce;
  }

  public buyUsedVehicle(listingId: string): boolean {
    const slot = getUsedMarketRotationSlot();
    // Небольшой запас в 1 прошлый слот на случай клика прямо в момент смены таймера.
    const candidates = [
      ...getUsedVehicleListings(slot, this.usedMarketRefreshNonce),
      ...getUsedVehicleListings(slot - 1, this.usedMarketRefreshNonce),
    ];
    const listing = candidates.find((l) => l.listingId === listingId);
    if (!listing) {
      this.showToast('Лот уже ушёл с рынка — обновите список', 'warn');
      return false;
    }
    const vState = this.save.vehicles[listing.vehicleId];
    if (vState.owned) {
      this.showToast(`${VEHICLE_SPECS[listing.vehicleId].name} уже есть в вашем гараже`, 'info');
      return false;
    }
    const eco = this.save.economy;
    if (eco.moneyRub < listing.priceRub) {
      this.showToast(
        `Недостаточно средств: нужно ${listing.priceRub.toLocaleString('ru-RU')} ₽`,
        'bad'
      );
      return false;
    }
    eco.moneyRub -= listing.priceRub;
    eco.totalSpentRub = Math.min(MAX_SAFE_MONEY_RUB * 10, eco.totalSpentRub + listing.priceRub);

    vState.owned = true;
    vState.color = listing.color;
    vState.odometerKm = listing.odometerKm;
    vState.wear = { ...listing.wear };
    for (const upId of listing.bonusUpgrades) {
      vState.upgrades[upId] = true;
    }
    const fuelCap =
      VEHICLE_SPECS[listing.vehicleId].fuelCapacityL * (vState.upgrades.extra_tank ? 1.35 : 1.0);
    vState.fuelL = Math.round(fuelCap * listing.fuelPct * 10) / 10;

    this.save.activeVehicle = listing.vehicleId;
    this.physics.loadVehicle(listing.vehicleId, vState, true);
    this.rebuildCarRig();
    this.audio.playDeliverySuccess();
    this.showToast(
      `Куплено с рук: ${VEHICLE_SPECS[listing.vehicleId].name} (−${listing.priceRub.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    this.syncMpProfile();
    return true;
  }

  public sellVehicle(id: VehicleId): boolean {
    if (id === 'bicycle') {
      this.showToast('Подарочный велосипед нельзя продать', 'info');
      return false;
    }
    const vState = this.save.vehicles[id];
    if (!vState.owned) return false;
    const ownedMotorized = VEHICLE_ORDER.filter(
      (vid) => vid !== 'bicycle' && this.save.vehicles[vid].owned
    );
    if (ownedMotorized.length <= 1) {
      this.showToast('Нельзя продать последний автомобиль в гараже', 'warn');
      return false;
    }
    const sellPrice = calcVehicleSellPriceRub(id, vState);
    this.save.economy.moneyRub = Math.min(MAX_SAFE_MONEY_RUB, this.save.economy.moneyRub + sellPrice);

    vState.owned = false;
    vState.xp = 0;
    vState.odometerKm = 0;
    vState.wear = { engine: 1, suspension: 1, brakes: 1, tires: 1 };
    vState.rareParts = [];
    vState.livery = 'stock';
    for (const k of Object.keys(vState.upgrades) as UpgradeId[]) {
      vState.upgrades[k] = false;
    }
    vState.fuelL = VEHICLE_SPECS[id].fuelCapacityL;

    if (this.save.activeVehicle === id) {
      const nextId = ownedMotorized.find((vid) => vid !== id) ?? 'bicycle';
      this.save.activeVehicle = nextId;
      this.physics.loadVehicle(nextId, this.save.vehicles[nextId], true);
      if (nextId === 'bicycle') this.syncBikeFromPhysics();
      this.rebuildCarRig();
    }

    this.audio.playClick(true);
    this.showToast(
      `Продано: ${VEHICLE_SPECS[id].name} (+${sellPrice.toLocaleString('ru-RU')} ₽)`,
      'good'
    );
    this.persistAndNotify();
    this.syncMpProfile();
    return true;
  }

  public refreshUsedMarket(): boolean {
    const eco = this.save.economy;
    if (eco.moneyRub < USED_MARKET_REFRESH_COST_RUB) {
      this.showToast(
        `Нужно ${USED_MARKET_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽ для обновления б/у рынка`,
        'bad'
      );
      return false;
    }
    eco.moneyRub -= USED_MARKET_REFRESH_COST_RUB;
    eco.totalSpentRub = Math.min(
      MAX_SAFE_MONEY_RUB * 10,
      eco.totalSpentRub + USED_MARKET_REFRESH_COST_RUB
    );
    this.usedMarketRefreshNonce += 1;
    this.audio.playClick(true);
    this.showToast(
      `Обновлены объявления б/у рынка (−${USED_MARKET_REFRESH_COST_RUB.toLocaleString('ru-RU')} ₽)`,
      'info'
    );
    this.persistAndNotify();
    return true;
  }

  // --- Мультиплеер (Express + WebSocket, порт 3000) ---
  public mpConnect(nickname: string, roomCode: string): void {
    const owned = this.save.vehicles[this.save.activeVehicle];
    const ch = this.save.economy.character;
    this.mpClient.connect(roomCode, this.save.worldMode, {
      name: sanitizeNickname(nickname, ch.name || 'Водитель'),
      vehicleId: this.save.activeVehicle,
      color: owned.color,
      livery: owned.livery ?? 'stock',
      upgrades: owned.upgrades,
      tuning: owned.tuning ?? DEFAULT_TUNING,
      character: sanitizeCharacterProfile(ch),
    });
  }

  public mpDisconnect(): void {
    this.mpClient.disconnect();
    this.remoteCars.clear();
  }

  public mpRefreshInfo(): void {
    void this.mpClient.fetchServerInfo();
  }

  public mpSetRoomSettings(patch: { worldMode?: WorldModeId; collisionsEnabled?: boolean }): void {
    this.mpClient.sendRoomSettings(patch);
  }

  public mpSendChat(text: string): boolean {
    return this.mpClient.sendChat(text);
  }

  public mpTeleportToPlayer(playerId: string): void {
    const remote = this.mpClient.getRemotes().get(playerId);
    if (!remote || !remote.latest) {
      this.showToast('Координаты игрока ещё не получены', 'warn');
      return;
    }
    this.teleportToCoords(remote.latest.x + 5.5, remote.latest.z + 2.5);
    this.showToast(`Переход к игроку: ${remote.profile.name}`, 'good');
  }

  public getMpUiSnapshot(): MpUiSnapshot {
    return this.mpClient.getUiSnapshot();
  }

  private syncMpProfile(nicknameOverride?: string): void {
    if (!this.mpClient.isConnected()) return;
    const owned = this.save.vehicles[this.save.activeVehicle];
    const ch = this.save.economy.character;
    const current = this.mpClient.getUiSnapshot().players.find(
      (p) => p.id === this.mpClient.getPlayerId()
    );
    this.mpClient.sendProfile({
      name: nicknameOverride ?? current?.name ?? ch.name ?? 'Водитель',
      vehicleId: this.save.activeVehicle,
      color: owned.color,
      livery: owned.livery ?? 'stock',
      upgrades: owned.upgrades,
      tuning: owned.tuning ?? DEFAULT_TUNING,
      character: sanitizeCharacterProfile(ch),
    });
  }

  public getRoadPolylines(): Array<Array<{ x: number; z: number }>> {
    return this.world.roadPolylines;
  }

  public getCorridorMapRoads(): CorridorMapRoad[] {
    if (!this.corridorWorld) return [];
    return this.corridorWorld.roadMeshDefs;
  }

  public getRoadEvents(): RoadEventData[] {
    return this.world.roadEvents;
  }

  private mountDriverRig(vehicleId: VehicleId): CharacterRig {
    const seat = getDriverSeatLocalPos(vehicleId, VEHICLE_SPECS[vehicleId]);
    const ch = this.save.economy.character;
    const rig = buildCharacterRig(
      ch,
      this.save.graphics.materialTier,
      'seated',
      !this.isSoftwareGl && this.save.graphics.shadowMapSize > 0,
      seat
    );
    rig.root.position.set(seat.x, seat.y, seat.z);
    // Скрываем водителя в виде из кабины, чтобы голова/шапка не перекрывали камеру
    rig.root.visible = this.cameraMode !== 'cockpit';
    this.carRig.bodyGroup.add(rig.root);
    return rig;
  }

  private rebuildCarRig(): void {
    this.carRig.bodyGroup.remove(this.driverRig.root);
    this.driverRig.dispose();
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
    this.driverRig = this.mountDriverRig(this.save.activeVehicle);
    this.scene.add(this.carRig.root);
    this.rebuildHeadlightSpots();
    this.syncCargoVisuals();
  }

  private syncCargoVisuals(): void {
    // Очищаем старые меши груза с машины, прицепа и земли
    for (const [, m] of this.rackMeshes) {
      this.carRig.cargoRackGroup.remove(m);
    }
    this.rackMeshes.clear();

    for (const [, m] of this.trailerMeshes) {
      this.trailerRig.cargoDeckGroup.remove(m);
    }
    this.trailerMeshes.clear();

    const hasRoofbox = this.physics.owned.upgrades.roofbox;
    for (const item of this.physics.rackCargo) {
      if (!item.attached) continue;
      const mount = getCargoZoneLocalOffset(
        this.physics.spec,
        item.zone,
        item.slotIndex,
        hasRoofbox
      );
      // Закрытый багажник седана или аэробокс скрывают меш внутри (не торчит сквозь кузов)
      if (!mount.visible) continue;
      const m = createCargoObject(item.kind, this.save.graphics.materialTier, this.textures);
      const scale = getCargoMeshScaleForZone(item.zone, hasRoofbox);
      m.scale.setScalar(scale);
      if (item.zone === 'trailer') {
        m.position.set(mount.x, this.trailerRig.deckTopY + 0.18, mount.z);
        this.trailerRig.cargoDeckGroup.add(m);
        this.trailerMeshes.set(item.id, m);
      } else {
        m.position.set(mount.x, mount.y, mount.z);
        this.carRig.cargoRackGroup.add(m);
        this.rackMeshes.set(item.id, m);
      }
    }

    // Выпавшие грузы на земле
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
    const ok = persistSaveState(this.save);
    if (!ok) {
      this.showToast('Ошибка записи сохранения в браузер', 'bad');
    }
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

  // --- Events ---
  private readonly onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    const isEditable =
      this.typingChat ||
      target?.tagName === 'INPUT' ||
      target?.tagName === 'TEXTAREA' ||
      target?.isContentEditable === true;
    if (isEditable) {
      return;
    }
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
    else if (e.code === 'KeyR') this.triggerAction('tow');
    else if (e.code === 'KeyU') this.triggerAction('heater');
    else if (e.code === 'KeyO') this.triggerAction('tires');
    else if (e.code === 'KeyT') this.triggerAction('radio');
    else if (e.code === 'KeyY') this.toggleTrailer();
    else if (e.code === 'KeyB') {
      this.setPhase('base');
    } else if (e.code === 'KeyK') {
      if (this.findNearGasStation()) {
        this.refuelVehicle();
      }
    } else if (e.code === 'KeyP') {
      this.triggerAction('pickup');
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
        this.dragPointerId = null;
        return;
      }
    }
    if ((this.phase === 'playing' || (this.phase === 'base' && this.showroomActive)) && this.dragPointerId === null) {
      this.pointerDragging = true;
      this.dragPointerId = e.pointerId;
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
    if (!this.pointerDragging || e.pointerId !== this.dragPointerId) return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    if (this.phase === 'base' && this.showroomActive) {
      this.showroomTargetYaw -= dx * 0.008;
      this.showroomTargetPitch = THREE.MathUtils.clamp(this.showroomTargetPitch + dy * 0.006, 0.06, 0.95);
      return;
    }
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
    if (e.pointerId === this.dragPointerId) {
      this.pointerDragging = false;
      this.dragPointerId = null;
    }
  };

  private readonly onWheel = (e: WheelEvent) => {
    if (this.phase === 'base' && this.showroomActive) {
      e.preventDefault();
      const step = Math.sign(e.deltaY) * 0.1;
      this.showroomTargetZoom = THREE.MathUtils.clamp(this.showroomTargetZoom + step, 0.72, 1.65);
      return;
    }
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

  private pushDebugError(kind: 'error' | 'rejection', rawMsg: string): void {
    const clean = rawMsg
      .replace(/(token|apikey|api_key|password|secret)=[^&\s]+/gi, '$1=***')
      .slice(0, 260);
    const now = new Date();
    const time = now.toTimeString().slice(0, 8);
    this.debugErrors = [
      { id: this.nextDebugErrorId++, time, kind, message: clean },
      ...this.debugErrors,
    ].slice(0, 30);
  }

  private readonly onWindowError = (e: ErrorEvent) => {
    this.pushDebugError('error', e.message || 'Неизвестная ошибка скрипта');
  };

  private readonly onUnhandledRejection = (e: PromiseRejectionEvent) => {
    const reason = e.reason instanceof Error ? e.reason.message : String(e.reason);
    this.pushDebugError('rejection', reason || 'Отклонённый Promise');
  };

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    window.addEventListener('resize', this.onResize);
    window.addEventListener('error', this.onWindowError);
    window.addEventListener('unhandledrejection', this.onUnhandledRejection);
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
      const frameMs = rawDt * 1000;
      this.fpsSamples++;
      this.fpsAccum += 1 / rawDt;
      this.frameMsAccum += frameMs;
      if (frameMs > this.frameMsMaxSample) this.frameMsMaxSample = frameMs;
      if (this.fpsSamples >= Math.max(8, Math.min(18, fpsLimit > 0 ? Math.round(fpsLimit * 0.4) : 18))) {
        this.currentFps = Math.round(this.fpsAccum / this.fpsSamples);
        this.currentFrameMsAvg = this.frameMsAccum / this.fpsSamples;
        this.currentFrameMsMax = this.frameMsMaxSample;
        this.fpsSamples = 0;
        this.fpsAccum = 0;
        this.frameMsAccum = 0;
        this.frameMsMaxSample = 0;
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
        const onBike = this.save.activeVehicle === 'bicycle';
        while (this.accumulator >= FIXED_DT) {
          if (onBike) {
            this.bikePhysics.step(FIXED_DT, {
              throttle,
              brake,
              steer,
              handbrake,
              season: this.save.season,
              cargoMassKg: this.physics.getCargoStats().totalMassKg,
              steeringSensitivity: this.save.physics.steeringSensitivity,
            });
            // Зеркалируем состояние велосипеда в общую физику, чтобы камера/радар/заказы/MP работали без дублирования
            this.physics.prevPos.copy(this.bikePhysics.prevPos);
            this.physics.pos.copy(this.bikePhysics.pos);
            this.physics.prevQuat.copy(this.bikePhysics.prevQuat);
            this.physics.quat.copy(this.bikePhysics.quat);
            this.physics.vel.copy(this.bikePhysics.vel);
            this.physics.speedKmh = this.bikePhysics.speedKmh;
            this.physics.steerCurrent = this.bikePhysics.steerAngle;
            this.physics.dominantSurface = this.bikePhysics.surface;
            this.physics.rpm = 0;
            this.physics.gear = this.bikePhysics.speedMs < -0.1 ? -1 : 1;
            this.physics.engineRunning = false;
            this.physics.isFlipped = false;
            this.save.vehicles.bicycle.odometerKm += this.bikePhysics.consumeOdometerDeltaKm();
          } else {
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
          }
          // Локальная мгновенная обработка столкновений с машинами других игроков (120 Гц)
          if (this.mpClient.isConnected() && this.mpClient.isCollisionsEnabled()) {
            const ox = this.corridorWorld && this.world === this.corridorWorld ? this.corridorWorld.origin.originX : 0;
            const oz = this.corridorWorld && this.world === this.corridorWorld ? this.corridorWorld.origin.originZ : 0;
            const nowPerf = performance.now();
            for (const [otherId, remote] of this.mpClient.getRemotes().entries()) {
              const rs = remote.latest;
              if (!rs) continue;
              // Сверяем коллизию с видимой интерполированной позой чужой машины, чтобы бампер упирался ровно в дверь
              const rp = this.remoteCars.getRenderPose(otherId) ?? rs;
              const col = resolveCarPairCollision(
                {
                  id: 'me',
                  x: this.physics.pos.x + ox,
                  y: this.physics.pos.y,
                  z: this.physics.pos.z + oz,
                  qx: this.physics.quat.x,
                  qy: this.physics.quat.y,
                  qz: this.physics.quat.z,
                  qw: this.physics.quat.w,
                  vx: this.physics.vel.x,
                  vz: this.physics.vel.z,
                  vehicleId: this.save.activeVehicle,
                },
                {
                  id: otherId,
                  x: rp.x,
                  y: rp.y,
                  z: rp.z,
                  qx: rp.qx,
                  qy: rp.qy,
                  qz: rp.qz,
                  qw: rp.qw,
                  vx: rs.vx,
                  vz: rs.vz,
                  vehicleId: remote.profile.vehicleId,
                }
              );
              if (!col) continue;

              // Позиционное выталкивание и гашение встречной скорости работают КАЖДЫЙ шаг 120 Гц без кулдауна,
              // чтобы на 60+ км/ч машина гарантированно не проезжала сквозь другую.
              const solidPush = Math.min(1.8, Math.max(col.pushA, col.penetration * 0.98));
              const lastCol = this.localPairCooldowns.get(otherId) ?? 0;
              if (nowPerf - lastCol >= MP_COLLISION_COOLDOWN_MS) {
                this.localPairCooldowns.set(otherId, nowPerf);
                this.mpClient.recordLocalCollision();
                this.mpForceSend = true;
                if (col.impactSpeed > 0.2 || col.penetration > 0.04) {
                  this.mpClient.sendCollisionReport(
                    otherId,
                    col.nx,
                    col.nz,
                    col.impactSpeed,
                    col.penetration
                  );
                }
                this.physics.applyExternalImpulse(
                  col.dvAx,
                  col.dvAz,
                  col.dYawA,
                  col.nx * solidPush,
                  col.nz * solidPush,
                  col.impactSpeed,
                  col.nx,
                  col.nz
                );
              } else {
                const rvx = this.physics.vel.x - rs.vx;
                const rvz = this.physics.vel.z - rs.vz;
                const vn = rvx * col.nx + rvz * col.nz;
                const stopDv = vn < 0 ? -vn * 1.02 : 0;
                this.physics.applyExternalImpulse(
                  col.nx * stopDv,
                  col.nz * stopDv,
                  0,
                  col.nx * solidPush,
                  col.nz * solidPush,
                  0,
                  col.nx,
                  col.nz
                );
              }
            }
          }
          this.accumulator -= FIXED_DT;
        }
      }
      if (this.physics.isFlipped && !this.wasFlippedToast) {
        this.wasFlippedToast = true;
        this.showToast('Машина перевернулась — нажмите R, чтобы поставить на колёса', 'warn');
      } else if (!this.physics.isFlipped && this.wasFlippedToast) {
        this.wasFlippedToast = false;
      }
      this.tickActiveJob(dt);
    } else if (this.phase === 'title') {
      // Gentle idling engine on title screen
      this.physics.rpm = this.physics.spec.idleRpm + Math.sin(this.totalTimeSec * 2.2) * 28;
    }

    // Проверка сдвига floating origin и потоковая подгрузка чанков в режиме коридора
    if (this.corridorWorld && this.world === this.corridorWorld) {
      const shift = computeFloatingOriginShift(this.physics.pos.x, this.physics.pos.z);
      if (shift) {
        this.corridorWorld.applyOriginShift(shift.shiftX, shift.shiftZ);
        this.physics.shiftOrigin(shift.shiftX, shift.shiftZ);
        this.bikePhysics.shiftOrigin(shift.shiftX, shift.shiftZ);
        this.snow.shiftOrigin(shift.shiftX, shift.shiftZ);
        this.camPos.x -= shift.shiftX;
        this.camPos.z -= shift.shiftZ;
        this.camTarget.x -= shift.shiftX;
        this.camTarget.z -= shift.shiftZ;
        this.chunkStreamer?.syncPositions(this.corridorWorld.origin);
        this.corridorProps?.syncPositions(this.corridorWorld.origin);
        this.corridorCities?.syncPositions(this.corridorWorld.origin);
        this.npcSystem?.syncPositions(this.corridorWorld.origin);
        this.remoteCars.shiftOrigin(shift.shiftX, shift.shiftZ);
      }
      this.chunkStreamer?.update(this.physics.pos.x, this.physics.pos.z, 2);
      this.corridorProps?.update(this.physics.pos.x, this.physics.pos.z);
      this.corridorCities?.update(this.physics.pos.x, this.physics.pos.z, this.totalTimeSec);
    }
    if (this.npcSystem) {
      this.refreshStoryNpcCache();
      this.npcSystem.update(
        this.physics.pos.x,
        this.physics.pos.z,
        this.totalTimeSec,
        this.npcStoryActiveId,
        this.npcStoryReadyIds,
        this.npcStoryDoneIds
      );
    }

    // Interpolate physics state cleanly to exact render frame time (ZERO discrete step jitter!)
    const alpha = this.phase === 'playing' ? THREE.MathUtils.clamp(this.accumulator / FIXED_DT, 0, 1) : 1;
    this._renderPos.lerpVectors(this.physics.prevPos, this.physics.pos, alpha);
    this._renderQuat.slerpQuaternions(this.physics.prevQuat, this.physics.quat, alpha);

    // Sync car transforms, grounded wheels snugly inside arches, & animated coilover struts!
    this.carRig.root.position.copy(this._renderPos);
    this.carRig.root.quaternion.copy(this._renderQuat);
    const curTuning = this.physics.getTuning();
    if (this.carRig.isBicycle) {
      const interpBikeSpin = THREE.MathUtils.lerp(
        this.bikePhysics.prevWheelSpin,
        this.bikePhysics.wheelSpin,
        alpha
      );
      this.carRig.wheelMeshes[0].rotation.x = interpBikeSpin;
      this.carRig.wheelMeshes[1].rotation.x = interpBikeSpin;
      this.carRig.setBikeVisuals?.(this.bikePhysics.crankAngle);
    } else {
      const attachLocalY = this.physics.getAttachLocalY();
      for (let i = 0; i < 4; i++) {
        const w = this.physics.wheels[i];
        const piv = this.carRig.wheelPivots[i];
        const interpSpring = THREE.MathUtils.lerp(this.physics.prevWheelSpring[i], w.springLength, alpha);
        const interpSteer = THREE.MathUtils.lerp(this.physics.prevWheelSteer[i], w.steerAngle, alpha);
        const interpSpin = THREE.MathUtils.lerp(this.physics.prevWheelSpin[i], w.spinAngle, alpha);
        const hubY = attachLocalY - interpSpring;
        piv.position.set(w.localX, hubY, w.localZ);
        piv.rotation.order = 'YXZ';
        piv.rotation.y = interpSteer;
        const camberDeg = w.isFront ? curTuning.frontCamberDeg : curTuning.rearCamberDeg;
        piv.rotation.z = THREE.MathUtils.degToRad(w.isLeft ? camberDeg : -camberDeg);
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
      redlineRpm:
        this.physics.spec.redlineRpm +
        (ENGINE_STAGE_OPTIONS.find((o) => o.id === curTuning.engineStage)?.redlineBonus ?? 0),
      fuelFrac: 1,
      tempC: 86,
      gear: this.physics.gear,
      lowRange: this.physics.lowRange,
      diffLock: this.physics.diffLock,
      chainsEquipped: this.physics.chainsEquipped,
      wipersOn: this.isCabinFrostEnabled() && this.wipersOn,
      dt,
      timeSec: this.totalTimeSec,
      weatherFogFactor: fogFac,
    });
    this.driverRig.root.visible = this.cameraMode !== 'cockpit';
    if (this.driverRig.root.visible) {
      this.driverRig.setSteerAngle(this.physics.steerCurrent);
    }

    // Синхронизация мультиплеера в мировых координатах (без артефактов floating origin!)
    const mpOx =
      this.corridorWorld && this.world === this.corridorWorld
        ? this.corridorWorld.origin.originX
        : 0;
    const mpOz =
      this.corridorWorld && this.world === this.corridorWorld
        ? this.corridorWorld.origin.originZ
        : 0;
    if (this.mpClient.isConnected()) {
      const isMoving = Math.abs(this.physics.speedKmh) > 0.6 || throttle > 0.05 || brake > 0.05;
      const mpCargo = this.physics.getCargoStats();
      const mpCargoKindIdx = mpCargo.primaryKind
        ? Math.max(0, CARGO_KIND_ORDER.indexOf(mpCargo.primaryKind))
        : 0;
      this.mpClient.maybeSendState(
        {
          x: this.physics.pos.x + mpOx,
          y: this.physics.pos.y,
          z: this.physics.pos.z + mpOz,
          qx: this.physics.quat.x,
          qy: this.physics.quat.y,
          qz: this.physics.quat.z,
          qw: this.physics.quat.w,
          vx: this.physics.vel.x,
          vy: this.physics.vel.y,
          vz: this.physics.vel.z,
          angVelY: this.physics.angVel.y,
          speedKmh: this.physics.speedKmh,
          steerAngle: this.physics.steerCurrent,
          rpm: this.physics.rpm,
          gear: this.physics.gear,
          braking: brake > 0.1 || handbrake,
          reversing: this.physics.gear === -1,
          lightMode: this.lightMode,
          chainsEquipped: this.physics.chainsEquipped,
          trailerAttached: this.physics.trailerAttached,
          trailerX: this.physics.trailerPos.x + mpOx,
          trailerY: this.physics.trailerPos.y,
          trailerZ: this.physics.trailerPos.z + mpOz,
          trailerQx: this.physics.trailerQuat.x,
          trailerQy: this.physics.trailerQuat.y,
          trailerQz: this.physics.trailerQuat.z,
          trailerQw: this.physics.trailerQuat.w,
          wheelSprings: [
            this.physics.wheels[0].springLength,
            this.physics.wheels[1].springLength,
            this.physics.wheels[2].springLength,
            this.physics.wheels[3].springLength,
          ],
          cargoCount: mpCargo.attachedCount,
          cargoKindIdx: mpCargoKindIdx,
          t: Date.now(),
        },
        isMoving,
        this.mpForceSend
      );
      this.mpForceSend = false;
      this.remoteCars.update(
        this.mpClient.getRemotes(),
        mpOx,
        mpOz,
        dt,
        this.totalTimeSec,
        fogFac,
        (wx, wz) => this.world.sampleHeight(wx - mpOx, wz - mpOz)
      );
    }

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

    this.env.waypointGroup.visible = false;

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

    // Windshield frost buildup & heater defroster (active ONLY on High/Ultra graphics!)
    if (this.phase === 'playing') {
      if (!this.isCabinFrostEnabled() || this.save.season === 'autumn') {
        this.frostLevel = Math.max(0, this.frostLevel - dt * 0.45);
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
      if (!this.world.isCorridor) {
        this.env.updateLods(this.camera.position, this.save.graphics.drawDistance);
      }
    }

    // Sky dome tracks camera position so horizon is infinite
    this.env.skyMesh.position.copy(this.camera.position);

    // Snow / sleet / rain effects
    this._v2.copy(this.carRig.exhaustLocal).applyQuaternion(this.physics.quat).add(this.physics.pos);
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
      engineRunning: this.physics.engineRunning,
      throttle,
      isSoftwareGl: this.isSoftwareGl,
    });

    // Legacy RT uniform kept off — tracks now use world-locked grooved InstancedMesh ribbons!
    this.env.terrainUniforms.uUseTrack.value = 0;

    // Audio synth update
    this.audio.update({
      dt,
      engineRunning: this.carRig.isBicycle ? false : this.physics.engineRunning,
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

    // Сбрасываем счётчики renderer.info один раз на кадр (учитывает зеркало, сцену и пост-обработку)
    this.renderer.info.reset();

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
    if (this.phase === 'playing') {
      this.saveSyncTimer += dt;
      if (this.saveSyncTimer >= 3.0) {
        this.saveSyncTimer = 0;
        persistSaveState(this.save);
      }
    }

    this.scheduleNextFrame();
  };

  private updateCamera(dt: number): void {
    this._fwd.set(0, 0, 1).applyQuaternion(this._renderQuat);
    this._right.set(1, 0, 0).applyQuaternion(this._renderQuat);

    // Smooth camera zoom interpolation
    this.cameraZoom = THREE.MathUtils.lerp(this.cameraZoom, this.cameraZoomTarget, 1 - Math.exp(-10 * dt));

    if (this.phase === 'base' && this.showroomActive) {
      const k = 1 - Math.exp(-8.5 * dt);
      this.showroomYaw = THREE.MathUtils.lerp(this.showroomYaw, this.showroomTargetYaw, k);
      this.showroomPitch = THREE.MathUtils.lerp(this.showroomPitch, this.showroomTargetPitch, k);
      this.showroomZoom = THREE.MathUtils.lerp(this.showroomZoom, this.showroomTargetZoom, k);
      const isBike = this.save.activeVehicle === 'bicycle';
      const baseDist = isBike ? 3.8 : this.physics.spec.bodyLength > 5.0 ? 10.6 : 6.2;
      const dist = baseDist * this.showroomZoom;
      const carYaw = Math.atan2(this._fwd.x, this._fwd.z);
      const yaw = carYaw + this.showroomYaw;
      this._v1.set(
        this._renderPos.x + Math.sin(yaw) * Math.cos(this.showroomPitch) * dist,
        this._renderPos.y + Math.sin(this.showroomPitch) * dist + (isBike ? 0.75 : 0.95),
        this._renderPos.z + Math.cos(yaw) * Math.cos(this.showroomPitch) * dist
      );
      this.camPos.lerp(this._v1, 1 - Math.exp(-7 * dt));
      // Смещаем точку фокуса вправо, чтобы машина была левее правой панели тюнинга
      this._v2.set(Math.cos(yaw), 0, -Math.sin(yaw)).multiplyScalar(
        this.showroomShiftRight && this.mountEl.clientWidth >= 900 ? (isBike ? 0.7 : 1.55) : 0
      );
      this.camTarget.set(
        this._renderPos.x + this._v2.x,
        this._renderPos.y + (isBike ? 0.78 : 0.85),
        this._renderPos.z + this._v2.z
      );
      this.camera.position.copy(this.camPos);
      this.camera.lookAt(this.camTarget);
      return;
    }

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
    const targetLoc = getLocationById('sawmill');
    const dx = targetLoc.x - this.physics.pos.x;
    const dz = targetLoc.z - this.physics.pos.z;
    const dist = Math.hypot(dx, dz);
    const targetAngle = Math.atan2(dx, dz);
    const heading = this.physics.getHeadingRad();
    let relAngle = targetAngle - heading;
    while (relAngle > Math.PI) relAngle -= Math.PI * 2;
    while (relAngle < -Math.PI) relAngle += Math.PI * 2;

    const cargoStats = this.physics.getCargoStats();
    const nearestDrop = this.physics.getNearestDroppedCargo();

    const isCorridor = this.corridorWorld && this.world === this.corridorWorld;
    const worldX = isCorridor
      ? this.physics.pos.x + this.corridorWorld!.origin.originX
      : this.physics.pos.x;
    const worldZ = isCorridor
      ? this.physics.pos.z + this.corridorWorld!.origin.originZ
      : this.physics.pos.z;

    let nearestLabel = '';
    let biomeLabel = 'Тайга (полигон)';
    if (isCorridor && this.corridorWorld) {
      const os = this.corridorWorld.getOriginStats(this.physics.pos.x, this.physics.pos.z);
      biomeLabel = os.biomeLabel;
      nearestLabel = `${os.nearestCityName} · ${os.nearestCityDistM >= 1000 ? `${(os.nearestCityDistM / 1000).toFixed(1)} км` : `${os.nearestCityDistM} м`}`;
    } else {
      let nearestLoc = WORLD_LOCATIONS[0];
      let nearestDist = Infinity;
      for (const loc of WORLD_LOCATIONS) {
        const ld = Math.hypot(loc.x - this.physics.pos.x, loc.z - this.physics.pos.z);
        if (ld < nearestDist) {
          nearestDist = ld;
          nearestLoc = loc;
        }
      }
      nearestLabel = `${nearestLoc.shortName} · ${Math.round(nearestDist)} м`;
    }

    // Общие горизонтальные оси камеры для компаса (игроки в сети + точка заказа)
    this.camera.getWorldDirection(this._v3);
    const camLenXZ = Math.hypot(this._v3.x, this._v3.z);
    const camFwdX = camLenXZ > 1e-4 ? this._v3.x / camLenXZ : Math.sin(heading);
    const camFwdZ = camLenXZ > 1e-4 ? this._v3.z / camLenXZ : Math.cos(heading);
    const camRightX = -camFwdZ;
    const camRightZ = camFwdX;

    let mpRadarPeers: MpRadarPeer[] | undefined;
    if (this.mpClient.isConnected()) {
      const remotes = this.mpClient.getRemotes();
      if (remotes.size > 0) {
        mpRadarPeers = [];
        for (const [id, remote] of remotes.entries()) {
          const pose = this.remoteCars.getRenderPose(id) ?? remote.latest;
          if (!pose) continue;
          const pdx = pose.x - worldX;
          const pdz = pose.z - worldZ;
          const pDist = Math.hypot(pdx, pdz);
          const dotFwd = pdx * camFwdX + pdz * camFwdZ;
          const dotRight = pdx * camRightX + pdz * camRightZ;
          mpRadarPeers.push({
            id,
            name: remote.profile.name,
            color: remote.profile.color,
            distM: Math.round(pDist),
            worldX: pose.x,
            worldZ: pose.z,
            screenAngleRad: Math.atan2(dotRight, dotFwd),
          });
        }
        mpRadarPeers.sort((a, b) => a.distM - b.distM);
      }
    }

    let activeJobSnap: HudActiveJobSnapshot | null = null;
    if (this.activeJob) {
      const j = this.activeJob;
      const tx = j.stage === 'pickup' ? j.offer.fromX : j.offer.toX;
      const tz = j.stage === 'pickup' ? j.offer.fromZ : j.offer.toZ;
      const tName = j.stage === 'pickup' ? j.offer.fromName : j.offer.toName;
      const jdx = tx - worldX;
      const jdz = tz - worldZ;
      const jDist = Math.hypot(jdx, jdz);
      const jDotFwd = jdx * camFwdX + jdz * camFwdZ;
      const jDotRight = jdx * camRightX + jdz * camRightZ;
      const rad = this.getJobTargetRadius(j.offer, j.stage);
      activeJobSnap = {
        id: j.offer.id,
        title: j.offer.title,
        stage: j.stage,
        targetName: tName,
        targetDistM: Math.round(jDist),
        targetWorldX: tx,
        targetWorldZ: tz,
        targetScreenAngleRad: Math.atan2(jDotRight, jDotFwd),
        cargoCount: j.stage === 'pickup' ? j.offer.cargoItems.length : j.attachedCount,
        expectedCargoCount: j.offer.cargoItems.length,
        integrityPct: j.lastIntegrityPct,
        elapsedSec: Math.round(j.elapsedSec),
        parTimeSec: j.offer.parTimeSec,
        potentialPayRub: j.offer.basePayRub + j.offer.speedBonusRub + j.offer.integrityBonusRub,
        nearTarget: jDist <= rad,
        actionLabel: j.stage === 'pickup' ? 'Погрузить заказ' : 'Сдать заказ',
      };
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
      turboBoost: this.physics.turboBoost,
      lowRange: this.physics.lowRange,
      diffLock: this.physics.diffLock,
      chainsEquipped: this.physics.chainsEquipped,
      chainsOwned: owned.upgrades.chains,
      lowTirePressure: this.physics.lowTirePressure,
      heaterOn: this.heaterOn,
      frostLevel: this.isCabinFrostEnabled() ? this.frostLevel : 0,
      frostEnabled: this.isCabinFrostEnabled(),
      radioMode: this.radioMode,
      activeEventLabel: this.physics.activeEventLabel,
      nearestLocationName: nearestLabel,
      lightMode: this.lightMode,
      hasLightbar: owned.upgrades.lightbar,
      wipersOn: this.isCabinFrostEnabled() && this.wipersOn,
      surface: this.physics.dominantSurface,
      snowDepth: this.physics.dominantSnowDepth,
      boggedFactor: this.physics.boggedFactor,
      winchActive: this.physics.winchActive,
      winchAnchorAvailable:
        this.phase === 'playing' &&
        this.physics.findBestWinchAnchor(this.pointerMoved ? this.raycaster.ray : null) !== null,
      winchDistance: Math.round(this.physics.winchDistance * 10) / 10,
      snowCoat: owned.snowCoat,
      x: this.physics.pos.x,
      z: this.physics.pos.z,
      headingRad: heading,
      nearLocation: this.findNearLocation(),
      distanceToTarget: Math.round(dist),
      headingToTargetRad: relAngle,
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
      cargoSlotsOnRack: cargoStats.attachedCount,
      cargoSlotsTotal: this.physics.rackCargo.length,
      cargoMassKg: Math.round(cargoStats.totalMassKg),
      cargoMaxPayloadKg: cargoStats.maxPayloadKg,
      cargoOverloadRatio: Math.round(cargoStats.overloadRatio * 100) / 100,
      cargoIntegrityPct: Math.round(cargoStats.avgIntegrity01 * 100),
      droppedCargoCount: cargoStats.droppedCount,
      nearestDroppedCargoDistM: nearestDrop ? Math.round(nearestDrop.distance * 10) / 10 : null,
      nearestDroppedCargoLabel: nearestDrop ? CARGO_TEMPLATES[nearestDrop.kind].label : null,
      worldMode: this.world.mode,
      worldX,
      worldZ,
      biomeLabel,
      mpRadarPeers,
      moneyRub: this.save.economy.moneyRub,
      fuelL: owned.fuelL,
      fuelCapL: this.physics.getFuelCapacityL(),
      wear: { ...owned.wear },
      isBrokenDown: this.physics.isBrokenDown,
      breakdownReason: this.physics.breakdownReason,
      nearGasStationName: this.findNearGasStation(),
      nearGarageName: this.findNearGarage(),
      refuelFullCostRub: calcRefuelCostRub(
        Math.max(0, this.physics.getFuelCapacityL() - owned.fuelL),
        this.physics.spec.isDiesel
      ),
      odometerKm: owned.odometerKm,
      activeJob: activeJobSnap,
      nearNpc: (() => {
        const nearest = this.npcSystem?.findNearestNpc(this.physics.pos.x, this.physics.pos.z, 22);
        if (!nearest) return null;
        return {
          id: nearest.spec.id,
          name: nearest.spec.name,
          role: nearest.spec.role,
          distM: Math.round(nearest.distM),
          hasReadyReward: this.npcStoryReadyIds.has(nearest.spec.id),
        };
      })(),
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
    window.removeEventListener('error', this.onWindowError);
    window.removeEventListener('unhandledrejection', this.onUnhandledRejection);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);

    this.audio.dispose();
    this.mpClient.dispose();
    this.remoteCars.dispose();
    this.carRig.bodyGroup.remove(this.driverRig.root);
    this.driverRig.dispose();
    this.carRig.dispose();
    this.trailerRig.dispose();
    this.scene.remove(this.env.skyMesh);
    this.env.dispose();
    if (this.chunkStreamer) {
      this.scene.remove(this.chunkStreamer.group);
      this.chunkStreamer.dispose();
      this.chunkStreamer = null;
    }
    if (this.corridorProps) {
      this.scene.remove(this.corridorProps.group);
      this.corridorProps.dispose();
      this.corridorProps = null;
    }
    if (this.corridorCities) {
      this.scene.remove(this.corridorCities.group);
      this.corridorCities.dispose();
      this.corridorCities = null;
    }
    if (this.npcSystem) {
      this.scene.remove(this.npcSystem.group);
      this.npcSystem.dispose();
      this.npcSystem = null;
    }
    this.snow.dispose();
    this.textures.dispose();
    this.pmremTex?.dispose();
    this.mirrorRT?.dispose();
    this.composer?.dispose();
    this.winchLine.geometry.dispose();
    (this.winchLine.material as THREE.Material).dispose();
    this.jobBeaconRing.geometry.dispose();
    this.jobBeaconBeam.geometry.dispose();
    this.jobBeaconMat.dispose();
    this.jobBeaconBeamMat.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.mountEl) {
      this.mountEl.removeChild(this.renderer.domElement);
    }
  }
}
