import type { WorldModeId } from './worldSchema';

export type VehicleId =
  | 'bicycle'
  | 'oka'
  | 'zaz968m'
  | 'zhiguli'
  | 'vaz2109'
  | 'vaz2104'
  | 'vaz2110'
  | 'gaz3110'
  | 'granta'
  | 'vesta_sw'
  | 'corolla'
  | 'mark2'
  | 'niva'
  | 'niva_travel'
  | 'buhanka'
  | 'uaz469'
  | 'patriot'
  | 'pickup'
  | 'ural4320'
  | 'kamaz4310'
  | 'sobol4x4'
  | 'gazelle_next'
  | 'transit'
  | 'sprinter'
  | 'gaz66'
  | 'zil130'
  | 'gazon_next'
  | 'maz5440'
  | 'kamaz5490'
  | 'volvo_fh'
  | 'scania_r'
  | 'kraz255b'
  | 'maz537';

export type SeasonType = 'winter' | 'thaw' | 'autumn';

export type UpgradeId =
  | 'chains'
  | 'turbo'
  | 'lift'
  | 'lightbar'
  | 'extra_tank'
  | 'bumper'
  | 'snorkel'
  | 'roofbox'
  | 'studs'
  | 'heater';

export type RadioMode = 'off' | 'static' | 'cassette' | 'retro';

export type RoadEventKind =
  | 'ice_patch'
  | 'branches'
  | 'snowdrift'
  | 'wreck'
  | 'fallen_tree'
  | 'campfire'
  | 'moose_crossing'
  | 'frozen_puddle';

export interface RoadEventData {
  id: number;
  kind: RoadEventKind;
  x: number;
  z: number;
  radius: number;
  rotY: number;
  label: string;
}

export type GraphicsPresetId =
  | 'ultra-low'
  | 'low'
  | 'medium'
  | 'high'
  | 'ultra'
  | 'custom';

export type TrackMode = 'off' | 'decals' | 'rt512' | 'rt1024';
export type MaterialTier = 'lambert' | 'standard' | 'physical';
export type TimeOfDay =
  | 'morning'
  | 'day'
  | 'sunset'
  | 'blue_hour'
  | 'aurora'
  | 'night'
  | 'overcast';
export type WeatherType = 'clear' | 'snow' | 'blizzard' | 'fog' | 'diamond_dust';
export type CameraMode = 'chase_far' | 'chase_near' | 'hood' | 'cockpit' | 'orbit';
export type HudMode = 'full' | 'minimal' | 'cockpit';
export type MobileHudMode = 'auto' | 'on' | 'off';
export type GearboxMode = 'manual' | 'auto';
export type LightMode = 0 | 1 | 2; // 0=off, 1=low beam, 2=high beam + lightbar
export type SurfaceType = 'asphalt' | 'packed_snow' | 'deep_snow' | 'ice' | 'gravel';
export type LocationId =
  | 'sawmill'
  | 'cordon'
  | 'weather_station'
  | 'fisherman'
  | 'logging_camp'
  | 'buran_pass'
  | 'outpost'
  | 'river_ford'
  | 'quarry'
  | 'radio_hub';

export type GamePhase = 'title' | 'playing' | 'paused' | 'base';

export interface GraphicsSettings {
  preset: GraphicsPresetId;
  renderScale: number; // 0.5 .. 1.0
  maxDpr: number; // 1.0 .. 2.0
  antialias: boolean;
  shadowMapSize: 0 | 512 | 1024 | 2048 | 4096;
  shadowDistance: number;
  materialTier: MaterialTier;
  textureSize: 256 | 512 | 1024;
  anisotropy: 1 | 2 | 4 | 8 | 16;
  trackMode: TrackMode;
  snowSparkle: number; // 0 .. 1
  forestDensity: number; // 0.3 .. 1.2
  drawDistance: number; // 150 .. 1200
  snowParticles: number; // 0 .. 4500
  sprayParticles: number; // 0 .. 520
  bloom: boolean;
  vignette: boolean;
  dynamicHeadlights: 0 | 1 | 2;
  fpsLimit: number; // 0 = unlimited, or 15..240
}

export interface PhysicsSettings {
  gearbox: GearboxMode;
  steeringSensitivity: number; // 0.5 .. 1.6
  autoClutchAssist: boolean;
}

export interface AudioSettings {
  muted: boolean;
  masterVolume: number; // 0 .. 1
  engineVolume: number; // 0 .. 1
  sfxVolume: number; // 0 .. 1
}

export type EngineStageId = 'stock' | 'carb' | 'injector' | 'turbo_sport';
export type TireCompoundId = 'all_season' | 'summer' | 'winter_studs' | 'semislick';
export type DiffModeId = 'open' | 'lsd' | 'welded';

export interface VehicleTuning {
  engineStage: EngineStageId;
  tireCompound: TireCompoundId;
  diffMode: DiffModeId;
  rideHeightCm: number; // -7 .. +8 cm
  springRateMult: number; // 0.7 .. 1.6
  frontCamberDeg: number; // -8 .. 0 deg
  rearCamberDeg: number; // -5 .. 0 deg
  steeringLockDeg: number; // 32 .. 50 deg
  brakeBiasFront: number; // 0.50 .. 0.78
  finalDriveMult: number; // 0.85 .. 1.20
}

export type VehicleLiveryId = 'stock' | 'taxi' | 'delivery' | 'service';

export interface VehicleWearState {
  engine: number; // 0..1 (1 = новый)
  suspension: number; // 0..1
  brakes: number; // 0..1
  tires: number; // 0..1
}

export interface VehicleUnlockedState {
  colors: string[];
  liveries: VehicleLiveryId[];
  engineStages: EngineStageId[];
  tireCompounds: TireCompoundId[];
  diffModes: DiffModeId[];
}

export interface VehicleOwnedState {
  color: string;
  upgrades: Record<UpgradeId, boolean>;
  snowCoat: number; // 0..1 accumulated snow/mud
  tuning?: VehicleTuning;
  unlocked?: VehicleUnlockedState;
  owned: boolean;
  xp: number; // отдельный опыт на каждую машину
  odometerKm: number;
  fuelL: number;
  wear: VehicleWearState;
  livery: VehicleLiveryId;
  rareParts: string[]; // ID деталей с коллекционного рынка (шаг 25)
}

export type ShowroomNodeId = 'engine' | 'tires' | 'suspension' | 'diff' | 'brakes' | 'body';

export interface ShowroomAnchorScreen {
  id: ShowroomNodeId;
  x: number; // пиксели экрана (CSS px)
  y: number;
  visible: boolean;
}

export type CharacterHatKind = 'none' | 'cap' | 'beanie' | 'ushanka';
export type CharacterAccessoryKind = 'none' | 'scarf' | 'sunglasses' | 'backpack';

export interface CharacterAppearance {
  name: string;
  jacketColor: string;
  pantsColor: string;
  bootsColor?: string;
  hatKind: CharacterHatKind;
  accessoryKind?: CharacterAccessoryKind;
  ownedClothingIds: string[];
}

export type TutorialStageId =
  | 'welcome'
  | 'receive_bike'
  | 'take_first_job'
  | 'deliver_first_job'
  | 'refuel_and_care'
  | 'markets_and_style'
  | 'build_empire'
  | 'completed';

export interface OwnedPropertyEntry {
  id: string;
  purchasedAt: number;
}

export interface OwnedBusinessEntry {
  id: string;
  purchasedAt: number;
  level: number;
  staffCount: number;
  lastCollectedAt: number;
}

export type EmployeeRole = 'courier' | 'driver' | 'mechanic';

export interface HiredEmployeeEntry {
  id: string;
  name: string;
  role: EmployeeRole;
  businessId: string | null;
  wagePerHour: number;
  hiredAt: number;
}

export interface EconomyState {
  moneyRub: number;
  totalEarnedRub: number;
  totalSpentRub: number;
  completedJobs: number;
  tutorialStage: TutorialStageId;
  giftedBikeReceived: boolean;
  character: CharacterAppearance;
  ownedProperties: OwnedPropertyEntry[];
  ownedBusinesses: OwnedBusinessEntry[];
  employees: HiredEmployeeEntry[];
  claimedStoryIds?: string[];
  talkedNpcIds?: string[];
  ownedCargoTrailer?: boolean;
  ownedSemiTrailer?: boolean;
  nicknameChangesCount?: number;
}

export type CargoKind = 'parcel' | 'crate' | 'jerrycan' | 'barrel' | 'generator';

export type CargoSize = 'small' | 'medium' | 'large';

export type CargoMountZone = 'cabin_seat' | 'trunk' | 'roof' | 'bed' | 'trailer';

export interface CargoTemplate {
  kind: CargoKind;
  label: string;
  massKg: number;
  fragility: number; // 0.5..1.5
  size: CargoSize;
  color: number;
}

export interface WorldLocation {
  id: LocationId;
  name: string;
  shortName: string;
  x: number;
  z: number;
  radius: number;
  elevationBias: number;
  description: string;
}

export interface SaveState {
  schemaVersion: number;
  activeVehicle: VehicleId;
  vehicles: Record<VehicleId, VehicleOwnedState>;
  economy: EconomyState;
  graphics: GraphicsSettings;
  physics: PhysicsSettings;
  audio: AudioSettings;
  hudMode: HudMode;
  mobileHud: 'auto' | 'on' | 'off';
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  season: SeasonType;
  dynamicTime: boolean;
  dynamicWeather: boolean;
  trailerAttached: boolean;
  worldMode: WorldModeId;
  mpShowRadarNames: boolean;
}

export interface VehicleSpec {
  id: VehicleId;
  name: string;
  subtitle: string;
  massKg: number;
  wheelBase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  suspensionRest: number;
  suspensionTravel: number;
  springStiffness: number;
  compressionDamping: number;
  reboundDamping: number;
  antiRollStiffness: number;
  cgHeight: number;
  isAwd: boolean;
  /** Передний привод (игнорируется при isAwd = true) */
  isFwd?: boolean;
  hasLowRange: boolean;
  hasDiffLock: boolean;
  maxSteerAngle: number;
  peakTorqueNm: number;
  idleRpm: number;
  redlineRpm: number;
  gearRatios: number[]; // index 0=R, 1..5=forward
  finalDrive: number;
  lowRangeRatio: number;
  fuelCapacityL: number;
  baseGrip: number;
  bellyClearance: number;
  roofRackY: number;
  bodyLength: number;
  bodyWidth: number;
  bodyHeight: number;
  maxCargoSlots: number;
  isDiesel: boolean;
  steeringResponse: number; // rad/s feel multiplier
  brakeForceN: number; // total base braking capacity
  frontBrakeBias: number; // 0.5 .. 0.72
  aeroDragCoeff: number;
  hitchOffsetZ: number; // rear hitch point behind origin
}

export interface HudSnapshot {
  phase: GamePhase;
  fps: number;
  suggestLowerGraphics: boolean;
  vehicleId: VehicleId;
  speedKmh: number;
  rpm: number;
  redlineRpm: number;
  gear: number; // -1=R, 0=N, 1..5
  gearbox: GearboxMode;
  clutch: number; // 0..1 (1=depressed)
  throttle: number;
  brake: number;
  handbrake: boolean;
  engineRunning: boolean;
  turboBoost: number; // 0..1.2
  lowRange: boolean;
  diffLock: boolean;
  chainsEquipped: boolean;
  chainsOwned: boolean;
  lowTirePressure: boolean;
  heaterOn: boolean;
  frostLevel: number; // 0..1 windshield frost
  frostEnabled: boolean; // only active on high/ultra presets
  radioMode: RadioMode;
  activeEventLabel: string | null;
  lightMode: LightMode;
  hasLightbar: boolean;
  wipersOn: boolean;
  surface: SurfaceType;
  snowDepth: number;
  boggedFactor: number; // 0..1
  winchActive: boolean;
  winchAnchorAvailable: boolean;
  winchDistance: number;
  snowCoat: number;
  x: number;
  z: number;
  headingRad: number;
  nearLocation: LocationId | null;
  nearestLocationName: string;
  distanceToTarget: number;
  headingToTargetRad: number; // relative angle in rad
  cameraMode: CameraMode;
  hudMode: HudMode;
  mobileHud: 'auto' | 'on' | 'off';
  timeOfDay: TimeOfDay;
  weather: WeatherType;
  season: SeasonType;
  dynamicTime: boolean;
  dynamicWeather: boolean;
  trailerAttached: boolean;
  trailerAngleDeg: number;
  speedFxIntensity: number; // 0..1 NFS speed effects
  isSoftwareGl: boolean;
  gpuName: string;
  toast: { text: string; tone: 'info' | 'warn' | 'good' | 'bad' } | null;
  cargoSlotsOnRack: number;
  cargoSlotsTotal: number;
  cargoMassKg: number;
  cargoMaxPayloadKg: number;
  cargoOverloadRatio: number; // 0..2+ (>1 = перегруз)
  cargoIntegrityPct: number;
  droppedCargoCount: number;
  nearestDroppedCargoDistM: number | null;
  nearestDroppedCargoLabel: string | null;
  worldMode: WorldModeId;
  worldX: number;
  worldZ: number;
  biomeLabel: string;
  mpRadarPeers?: MpRadarPeer[];
  moneyRub: number;
  fuelL: number;
  fuelCapL: number;
  wear: VehicleWearState;
  isBrokenDown: boolean;
  breakdownReason: 'fuel' | 'engine' | 'tire' | 'suspension' | null;
  nearGasStationName: string | null;
  nearGarageName: string | null;
  refuelFullCostRub: number;
  odometerKm: number;
  activeJob: HudActiveJobSnapshot | null;
  nearNpc?: HudNearNpcSnapshot | null;
}

export interface HudNearNpcSnapshot {
  id: string;
  name: string;
  role: string;
  distM: number;
  hasReadyReward: boolean;
}

export interface HudActiveJobSnapshot {
  id: string;
  title: string;
  stage: 'pickup' | 'deliver';
  targetName: string;
  targetDistM: number;
  targetWorldX?: number;
  targetWorldZ?: number;
  /** Угол на точку заказа относительно направления камеры (< 0 слева, > 0 справа). */
  targetScreenAngleRad: number;
  cargoCount: number;
  expectedCargoCount: number;
  integrityPct: number;
  elapsedSec: number;
  parTimeSec: number;
  potentialPayRub: number;
  nearTarget: boolean;
  actionLabel: string;
}

export interface MpRadarPeer {
  id: string;
  name: string;
  color: string;
  distM: number;
  worldX?: number;
  worldZ?: number;
  /** Угол относительно носа машины в радианах: < 0 — слева на экране, > 0 — справа */
  screenAngleRad: number;
}

export interface CorridorMapRoad {
  id: string;
  roadClass:
    | 'highway_4lane'
    | 'highway_2lane'
    | 'city_avenue'
    | 'city_street'
    | 'gravel_branch'
    | 'forest_track'
    | 'parking_lot';
  isRing: boolean;
  nodes: Array<{ x: number; z: number }>;
}

export interface TouchInputState {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  winch: boolean;
}

export interface DebugErrorEntry {
  id: number;
  time: string;
  kind: 'error' | 'rejection';
  message: string;
}

export interface DebugWheelSnapshot {
  id: number;
  label: string;
  grounded: boolean;
  loadN: number;
  slipRatio: number;
  slipMag: number;
  surface: SurfaceType;
  snowDepth: number;
}

export interface DebugSnapshot {
  fps: number;
  frameMsAvg: number;
  frameMsMax: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  programs: number;
  canvasWidth: number;
  canvasHeight: number;
  pixelRatio: number;
  drawDistance: number;
  forestDensity: number;
  treeDensityLimit: number;
  rockDensityLimit: number;
  treesTotal: number;
  rocksTotal: number;
  collidersTotal: number;
  vehicleId: VehicleId;
  x: number;
  y: number;
  z: number;
  headingDeg: number;
  speedKmh: number;
  rpm: number;
  gear: number;
  turboBoost: number;
  boggedFactor: number;
  isSoftwareGl: boolean;
  wheels: DebugWheelSnapshot[];
  errors: DebugErrorEntry[];
  worldMode: WorldModeId;
  worldX: number;
  worldZ: number;
  originX: number;
  originZ: number;
  originShifts: number;
  loadedChunks: number;
  activeChunks: number;
  midChunks: number;
  farChunks: number;
  queuedChunks: number;
  biomeLabel: string;
  nearestCity: string;
  economy?: {
    schemaVersion: number;
    saveBytes: number;
    moneyRub: number;
    totalEarnedRub: number;
    totalSpentRub: number;
    completedJobs: number;
    tutorialStage: TutorialStageId;
    giftedBikeReceived: boolean;
    activeVehicleOwned: boolean;
    activeVehicleXp: number;
    activeVehicleLevel: number;
    activeVehicleXpInLevel: number;
    activeVehicleXpForNext: number;
    activeVehicleFuelL: number;
    activeVehicleFuelCapL: number;
    activeVehicleOdometerKm: number;
    activeVehicleWear: VehicleWearState;
    activeVehicleLivery: VehicleLiveryId;
    ownedVehiclesCount: number;
    propertiesCount: number;
    businessesCount: number;
    employeesCount: number;
  };
  mp?: {
    status: 'offline' | 'connecting' | 'connected' | 'error';
    roomCode: string | null;
    isHost: boolean;
    pingMs: number;
    txRateHz: number;
    rxRateHz: number;
    playerCount: number;
    maxPlayers: number;
    collisionsServer: number;
    collisionsLocal: number;
    collisionsEnabled: boolean;
    lastError: string | null;
    clientBytesTx: number;
    clientBytesRx: number;
    serverTraffic: {
      uptimeSec: number;
      bytesIn: number;
      bytesOut: number;
      totalBytes: number;
      msgsIn: number;
      msgsOut: number;
    } | null;
  };
}

