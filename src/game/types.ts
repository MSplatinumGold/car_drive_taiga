export type VehicleId = 'niva' | 'zhiguli' | 'buhanka' | 'uaz469' | 'zil131' | 'kamaz4310';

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
export type SurfaceType = 'packed_snow' | 'deep_snow' | 'ice' | 'gravel';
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

export interface DamageState {
  body: number; // 0..100
  engine: number; // 0..100
  suspension: number; // 0..100
  transmission: number; // 0..100
  fuelTank: number; // 0..100
}

export interface DentRecord {
  lx: number;
  ly: number;
  lz: number;
  strength: number;
}

export interface VehicleOwnedState {
  color: string;
  upgrades: Record<UpgradeId, boolean>;
  damage: DamageState;
  fuel: number; // liters
  jerrycans: number; // spare cans on rack/trunk
  snowCoat: number; // 0..1 accumulated snow/mud
  dents: DentRecord[];
}

export type CargoKind = 'crate' | 'jerrycan' | 'barrel' | 'generator';

export interface CargoTemplate {
  kind: CargoKind;
  label: string;
  massKg: number;
  fragility: number; // 0.5..1.5
  color: number;
}

export interface DeliveryOrder {
  id: string;
  title: string;
  destination: LocationId;
  rewardRub: number;
  bonusTimeSec: number;
  items: CargoKind[];
  description: string;
  weatherHint: WeatherType;
}

export interface ActiveOrderState {
  order: DeliveryOrder;
  startedAtSec: number;
  itemsRemainingOnRack: number;
  itemsDropped: number;
  itemsLost: number;
  delivered: boolean;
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
  money: number;
  completedDeliveries: number;
  activeVehicle: VehicleId;
  vehicles: Record<VehicleId, VehicleOwnedState>;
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

export interface DroppedCargoSnapshot {
  id: number;
  kind: CargoKind;
  x: number;
  z: number;
  distance: number;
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
  stalled: boolean;
  turboBoost: number; // 0..1.2
  engineTempC: number;
  fuelL: number;
  fuelCapacityL: number;
  jerrycans: number;
  lowRange: boolean;
  diffLock: boolean;
  chainsEquipped: boolean;
  chainsOwned: boolean;
  lowTirePressure: boolean;
  heaterOn: boolean;
  frostLevel: number; // 0..1 windshield frost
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
  damage: DamageState;
  snowCoat: number;
  x: number;
  z: number;
  headingRad: number;
  nearLocation: LocationId | null;
  nearestLocationName: string;
  activeOrder: ActiveOrderState | null;
  orderElapsedSec: number;
  distanceToTarget: number;
  headingToTargetRad: number; // relative angle in rad
  nearbyDroppedCargo: DroppedCargoSnapshot | null;
  money: number;
  completedDeliveries: number;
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
}

export interface TouchInputState {
  throttle: number;
  brake: number;
  steer: number;
  handbrake: boolean;
  winch: boolean;
}
