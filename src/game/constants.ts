import type {
  CargoKind,
  CargoMountZone,
  CargoSize,
  CargoTemplate,
  DiffModeId,
  EngineStageId,
  GraphicsPresetId,
  GraphicsSettings,
  LocationId,
  RadioMode,
  SaveState,
  SurfaceType,
  TireCompoundId,
  UpgradeId,
  VehicleId,
  VehicleSpec,
  VehicleTuning,
  WorldLocation,
} from './types';
import { DEFAULT_WORLD_MODE } from './worldSchema';
export { PLANNED_VEHICLE_ROSTER, VEHICLE_CATALOG } from './vehicleCatalog';

export const GRAPHICS_PRESETS: Record<
  Exclude<GraphicsPresetId, 'custom'>,
  GraphicsSettings
> = {
  'ultra-low': {
    preset: 'ultra-low',
    renderScale: 0.6,
    maxDpr: 1.0,
    antialias: false,
    shadowMapSize: 0,
    shadowDistance: 0,
    materialTier: 'lambert',
    textureSize: 256,
    anisotropy: 1,
    trackMode: 'off',
    snowSparkle: 0,
    forestDensity: 0.35,
    drawDistance: 210,
    snowParticles: 160,
    sprayParticles: 40,
    bloom: false,
    vignette: false,
    dynamicHeadlights: 0,
    fpsLimit: 0,
  },
  low: {
    preset: 'low',
    renderScale: 0.75,
    maxDpr: 1.0,
    antialias: false,
    shadowMapSize: 512,
    shadowDistance: 36,
    materialTier: 'standard',
    textureSize: 256,
    anisotropy: 2,
    trackMode: 'decals',
    snowSparkle: 0,
    forestDensity: 0.55,
    drawDistance: 290,
    snowParticles: 480,
    sprayParticles: 95,
    bloom: false,
    vignette: false,
    dynamicHeadlights: 0,
    fpsLimit: 0,
  },
  medium: {
    preset: 'medium',
    renderScale: 0.9,
    maxDpr: 1.25,
    antialias: true,
    shadowMapSize: 1024,
    shadowDistance: 48,
    materialTier: 'standard',
    textureSize: 512,
    anisotropy: 4,
    trackMode: 'decals',
    snowSparkle: 0.16,
    forestDensity: 0.72,
    drawDistance: 440,
    snowParticles: 1150,
    sprayParticles: 220,
    bloom: false,
    vignette: true,
    dynamicHeadlights: 1,
    fpsLimit: 0,
  },
  high: {
    preset: 'high',
    renderScale: 1.0,
    maxDpr: 1.5,
    antialias: true,
    shadowMapSize: 2048,
    shadowDistance: 64,
    materialTier: 'physical',
    textureSize: 512,
    anisotropy: 8,
    trackMode: 'rt512',
    snowSparkle: 0.3,
    forestDensity: 0.9,
    drawDistance: 720,
    snowParticles: 2600,
    sprayParticles: 360,
    bloom: true,
    vignette: true,
    dynamicHeadlights: 2,
    fpsLimit: 0,
  },
  ultra: {
    preset: 'ultra',
    renderScale: 1.0,
    maxDpr: 2.0,
    antialias: true,
    shadowMapSize: 4096,
    shadowDistance: 80,
    materialTier: 'physical',
    textureSize: 1024,
    anisotropy: 16,
    trackMode: 'rt1024',
    snowSparkle: 0.42,
    forestDensity: 1.0,
    drawDistance: 1200,
    snowParticles: 4800,
    sprayParticles: 560,
    bloom: true,
    vignette: true,
    dynamicHeadlights: 2,
    fpsLimit: 0,
  },
};

export const PRESET_LABELS: Record<GraphicsPresetId, string> = {
  'ultra-low': 'Ультра-низкая',
  low: 'Низкая',
  medium: 'Средняя',
  high: 'Высокая',
  ultra: 'Ультра',
  custom: 'Своя',
};

export const RADIO_LABELS: Record<RadioMode, string> = {
  off: 'Выкл',
  static: 'Эфир',
  cassette: 'Кассета',
  retro: 'Ретро-FM',
};

export const SEASON_LABELS: Record<'winter' | 'thaw' | 'autumn', string> = {
  winter: 'Зима',
  thaw: 'Оттепель',
  autumn: 'Осень',
};

export const VEHICLE_ORDER: VehicleId[] = [
  'bicycle',
  'oka',
  'zaz968m',
  'zhiguli',
  'vaz2109',
  'vaz2104',
  'niva',
  'uaz469',
  'buhanka',
  'ural4320',
  'kamaz4310',
];

// Флаг беты: в обычном гараже показываются велосипед и Жигули 2105;
// остальные 5 машин остаются рабочими и доступны через админ-дебаг-панель (F3).
export const BETA_ONLY_ZHIGULI = true;

export const VISIBLE_VEHICLE_ORDER: VehicleId[] = BETA_ONLY_ZHIGULI
  ? ['bicycle', 'zhiguli']
  : VEHICLE_ORDER;

export const VEHICLE_SPECS: Record<VehicleId, VehicleSpec> = {
  bicycle: {
    id: 'bicycle',
    name: 'Велосипед «Урал»',
    subtitle: 'Дорожный · Подарок от Дяди Саши',
    massKg: 92,
    wheelBase: 1.08,
    trackWidth: 0.0,
    wheelRadius: 0.34,
    wheelWidth: 0.045,
    suspensionRest: 0.34,
    suspensionTravel: 0.04,
    springStiffness: 0,
    compressionDamping: 0,
    reboundDamping: 0,
    antiRollStiffness: 0,
    cgHeight: 0.72,
    isAwd: false,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.56,
    peakTorqueNm: 45,
    idleRpm: 0,
    redlineRpm: 120,
    gearRatios: [0, 1],
    finalDrive: 1,
    lowRangeRatio: 1,
    fuelCapacityL: 0,
    baseGrip: 0.92,
    bellyClearance: 0.28,
    roofRackY: 0.74,
    bodyLength: 1.76,
    bodyWidth: 0.56,
    bodyHeight: 1.06,
    maxCargoSlots: 2,
    isDiesel: false,
    steeringResponse: 1.35,
    brakeForceN: 440,
    frontBrakeBias: 0.55,
    hitchOffsetZ: -0.78,
    aeroDragCoeff: 0.52,
  },
  oka: {
    id: 'oka',
    name: 'ВАЗ-1111 «Ока»',
    subtitle: '0.65 л · Микрохэтч · Передний привод',
    massKg: 635,
    wheelBase: 2.18,
    trackWidth: 1.32,
    wheelRadius: 0.27,
    wheelWidth: 0.145,
    suspensionRest: 0.39,
    suspensionTravel: 0.16,
    springStiffness: 15800,
    compressionDamping: 2500,
    reboundDamping: 3800,
    antiRollStiffness: 4900,
    cgHeight: 0.52,
    isAwd: false,
    isFwd: true,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.64,
    // Реальные ТТХ ВАЗ-1111 0.65 л: ~50 Н·м, 33 л.с., макс. ~120 км/ч
    peakTorqueNm: 50,
    idleRpm: 920,
    redlineRpm: 5800,
    gearRatios: [-3.7, 3.7, 2.06, 1.27, 0.9],
    finalDrive: 4.54,
    lowRangeRatio: 1.0,
    fuelCapacityL: 30,
    baseGrip: 0.96,
    bellyClearance: 0.16,
    roofRackY: 1.28,
    bodyLength: 3.2,
    bodyWidth: 1.42,
    bodyHeight: 1.32,
    maxCargoSlots: 4,
    isDiesel: false,
    steeringResponse: 1.15,
    brakeForceN: 7600,
    frontBrakeBias: 0.68,
    aeroDragCoeff: 0.44,
    hitchOffsetZ: -1.72,
  },
  zaz968m: {
    id: 'zaz968m',
    name: 'ЗАЗ-968М',
    subtitle: '«Запорожец» · 1.2 л V4 · Заднемоторный',
    massKg: 840,
    wheelBase: 2.16,
    trackWidth: 1.32,
    wheelRadius: 0.295,
    wheelWidth: 0.165,
    suspensionRest: 0.42,
    suspensionTravel: 0.19,
    springStiffness: 18500,
    compressionDamping: 2900,
    reboundDamping: 4400,
    antiRollStiffness: 5600,
    cgHeight: 0.55,
    isAwd: false,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.62,
    // Реальные ТТХ МеМЗ-968Э: ~76 Н·м @ 2800-3000, 45 л.с., 4-ст. КПП
    peakTorqueNm: 76,
    idleRpm: 860,
    redlineRpm: 4800,
    gearRatios: [-3.53, 3.8, 2.12, 1.41, 0.96],
    finalDrive: 4.125,
    lowRangeRatio: 1.0,
    fuelCapacityL: 40,
    baseGrip: 0.99,
    bellyClearance: 0.19,
    roofRackY: 1.26,
    bodyLength: 3.76,
    bodyWidth: 1.54,
    bodyHeight: 1.3,
    maxCargoSlots: 4,
    isDiesel: false,
    steeringResponse: 1.02,
    brakeForceN: 9200,
    frontBrakeBias: 0.6,
    aeroDragCoeff: 0.46,
    hitchOffsetZ: -1.98,
  },
  niva: {
    id: 'niva',
    name: 'Нива 4×4',
    subtitle: 'ВАЗ-2121 · 1.6 л · Лёгкий 4×4',
    massKg: 1210,
    wheelBase: 2.28,
    trackWidth: 1.52,
    wheelRadius: 0.37,
    wheelWidth: 0.22,
    suspensionRest: 0.56,
    suspensionTravel: 0.27,
    springStiffness: 27500,
    compressionDamping: 3500,
    reboundDamping: 5200,
    antiRollStiffness: 8800,
    cgHeight: 0.68,
    isAwd: true,
    hasLowRange: true,
    hasDiffLock: true,
    maxSteerAngle: 0.62,
    // Реальные ТТХ ВАЗ-2121 1.6 л: ~122–126 Н·м, ~76 л.с., 0-100 ~19 с, макс. ~132 км/ч
    peakTorqueNm: 124,
    idleRpm: 880,
    redlineRpm: 5800,
    gearRatios: [-3.53, 3.67, 2.1, 1.36, 1.0, 0.82],
    finalDrive: 4.1,
    lowRangeRatio: 2.13,
    fuelCapacityL: 42,
    baseGrip: 1.08,
    bellyClearance: 0.24,
    roofRackY: 1.58,
    bodyLength: 3.74,
    bodyWidth: 1.68,
    bodyHeight: 1.5,
    maxCargoSlots: 6,
    isDiesel: false,
    steeringResponse: 1.08,
    brakeForceN: 12800,
    frontBrakeBias: 0.62,
    aeroDragCoeff: 0.62,
    hitchOffsetZ: -2.02,
  },
  zhiguli: {
    id: 'zhiguli',
    name: 'Жигули 2105',
    subtitle: 'ВАЗ-2105 · 1.3 л · Задний привод',
    massKg: 995,
    wheelBase: 2.42,
    trackWidth: 1.48,
    wheelRadius: 0.31,
    wheelWidth: 0.19,
    suspensionRest: 0.44,
    suspensionTravel: 0.2,
    springStiffness: 21500,
    compressionDamping: 3400,
    reboundDamping: 5200,
    antiRollStiffness: 6800,
    cgHeight: 0.56,
    isAwd: false,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.6,
    // Реальные ТТХ ВАЗ-2105 1.3 л: ~92-96 Н·м @ 3400 об/мин, 64 л.с., 0-100 ~18 с, макс. ~145 км/ч
    peakTorqueNm: 96,
    idleRpm: 880,
    redlineRpm: 6000,
    gearRatios: [-3.53, 3.667, 2.1, 1.361, 1.0, 0.82],
    finalDrive: 3.9,
    lowRangeRatio: 1.0,
    fuelCapacityL: 39,
    baseGrip: 1.0,
    bellyClearance: 0.17,
    roofRackY: 1.35,
    bodyLength: 4.12,
    bodyWidth: 1.62,
    bodyHeight: 1.3,
    maxCargoSlots: 4,
    isDiesel: false,
    steeringResponse: 0.98,
    brakeForceN: 10800,
    frontBrakeBias: 0.66,
    // 0.5 * rho * Cd * A ≈ 0.5 * 1.225 * 0.42 * 1.88 ≈ 0.48
    aeroDragCoeff: 0.48,
    hitchOffsetZ: -2.18,
  },
  vaz2109: {
    id: 'vaz2109',
    name: 'ВАЗ-2109 «Девятка»',
    subtitle: '1.5 л · Хэтчбек · Передний привод',
    massKg: 915,
    wheelBase: 2.46,
    trackWidth: 1.48,
    wheelRadius: 0.305,
    wheelWidth: 0.185,
    suspensionRest: 0.43,
    suspensionTravel: 0.19,
    springStiffness: 20500,
    compressionDamping: 3300,
    reboundDamping: 5000,
    antiRollStiffness: 6900,
    cgHeight: 0.53,
    isAwd: false,
    isFwd: true,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.6,
    // Реальные ТТХ ВАЗ-2109 1.5 л: ~106 Н·м @ 3500, 68 л.с., 5-ст. КПП
    peakTorqueNm: 106,
    idleRpm: 860,
    redlineRpm: 6000,
    gearRatios: [-3.53, 3.636, 1.95, 1.357, 0.941, 0.784],
    finalDrive: 3.94,
    lowRangeRatio: 1.0,
    fuelCapacityL: 43,
    baseGrip: 1.02,
    bellyClearance: 0.165,
    roofRackY: 1.28,
    bodyLength: 4.01,
    bodyWidth: 1.65,
    bodyHeight: 1.3,
    maxCargoSlots: 5,
    isDiesel: false,
    steeringResponse: 1.08,
    brakeForceN: 11200,
    frontBrakeBias: 0.69,
    aeroDragCoeff: 0.42,
    hitchOffsetZ: -2.1,
  },
  vaz2104: {
    id: 'vaz2104',
    name: 'ВАЗ-2104 «Четвёрка»',
    subtitle: '1.5 л · Универсал · Задний привод',
    massKg: 1020,
    wheelBase: 2.42,
    trackWidth: 1.48,
    wheelRadius: 0.31,
    wheelWidth: 0.19,
    suspensionRest: 0.45,
    suspensionTravel: 0.21,
    springStiffness: 22800,
    compressionDamping: 3550,
    reboundDamping: 5400,
    antiRollStiffness: 7100,
    cgHeight: 0.59,
    isAwd: false,
    hasLowRange: false,
    hasDiffLock: false,
    maxSteerAngle: 0.6,
    // Реальные ТТХ ВАЗ-21043 1.5 л: ~104 Н·м @ 3400, 72 л.с., усиленные пружины под груз
    peakTorqueNm: 104,
    idleRpm: 880,
    redlineRpm: 6000,
    gearRatios: [-3.53, 3.667, 2.1, 1.361, 1.0, 0.82],
    finalDrive: 4.1,
    lowRangeRatio: 1.0,
    fuelCapacityL: 45,
    baseGrip: 1.0,
    bellyClearance: 0.175,
    roofRackY: 1.36,
    bodyLength: 4.12,
    bodyWidth: 1.62,
    bodyHeight: 1.34,
    maxCargoSlots: 6,
    isDiesel: false,
    steeringResponse: 0.96,
    brakeForceN: 11400,
    frontBrakeBias: 0.65,
    aeroDragCoeff: 0.5,
    hitchOffsetZ: -2.18,
  },
  uaz469: {
    id: 'uaz469',
    name: 'УАЗ-469 «Козлик»',
    subtitle: '2.45 л · Армейский вездеход 4×4',
    massKg: 1650,
    wheelBase: 2.38,
    trackWidth: 1.58,
    wheelRadius: 0.41,
    wheelWidth: 0.25,
    suspensionRest: 0.6,
    suspensionTravel: 0.3,
    springStiffness: 35000,
    compressionDamping: 4400,
    reboundDamping: 6500,
    antiRollStiffness: 10200,
    cgHeight: 0.78,
    isAwd: true,
    hasLowRange: true,
    hasDiffLock: true,
    maxSteerAngle: 0.58,
    // Реальные ТТХ ЗМЗ-451/УМЗ-414: ~167 Н·м, ~75 л.с., макс. ~100–110 км/ч
    peakTorqueNm: 167,
    idleRpm: 750,
    redlineRpm: 4800,
    gearRatios: [-3.9, 3.78, 2.6, 1.55, 1.0],
    finalDrive: 4.625,
    lowRangeRatio: 1.94,
    fuelCapacityL: 78,
    baseGrip: 1.1,
    bellyClearance: 0.28,
    roofRackY: 1.72,
    bodyLength: 4.02,
    bodyWidth: 1.78,
    bodyHeight: 1.68,
    maxCargoSlots: 6,
    isDiesel: false,
    steeringResponse: 0.9,
    brakeForceN: 14500,
    frontBrakeBias: 0.6,
    aeroDragCoeff: 0.82,
    hitchOffsetZ: -2.15,
  },
  buhanka: {
    id: 'buhanka',
    name: 'УАЗ «Буханка»',
    subtitle: 'УАЗ-452 · 2.7 л · Экспедиционный 4×4',
    massKg: 2150,
    wheelBase: 2.3,
    trackWidth: 1.62,
    wheelRadius: 0.4,
    wheelWidth: 0.24,
    suspensionRest: 0.58,
    suspensionTravel: 0.28,
    springStiffness: 41000,
    compressionDamping: 5200,
    reboundDamping: 7600,
    antiRollStiffness: 11800,
    cgHeight: 0.88,
    isAwd: true,
    hasLowRange: true,
    hasDiffLock: true,
    maxSteerAngle: 0.56,
    // Реальные ТТХ УАЗ-452/3741: ~186 Н·м, ~84 л.с., макс. ~95–105 км/ч
    peakTorqueNm: 186,
    idleRpm: 750,
    redlineRpm: 4700,
    gearRatios: [-3.9, 3.78, 2.6, 1.55, 1.0],
    finalDrive: 4.625,
    lowRangeRatio: 1.94,
    fuelCapacityL: 86,
    baseGrip: 1.08,
    bellyClearance: 0.26,
    roofRackY: 1.88,
    bodyLength: 4.36,
    bodyWidth: 1.94,
    bodyHeight: 1.92,
    maxCargoSlots: 8,
    isDiesel: false,
    steeringResponse: 0.84,
    brakeForceN: 17500,
    frontBrakeBias: 0.58,
    aeroDragCoeff: 0.96,
    hitchOffsetZ: -2.32,
  },
  ural4320: {
    id: 'ural4320',
    name: 'Урал-4320',
    subtitle: 'ЯМЗ-236 дизель · Таёжный 6×6',
    massKg: 8050,
    wheelBase: 3.52,
    trackWidth: 2.0,
    wheelRadius: 0.58,
    wheelWidth: 0.34,
    suspensionRest: 0.78,
    suspensionTravel: 0.36,
    springStiffness: 118000,
    compressionDamping: 14800,
    reboundDamping: 21000,
    antiRollStiffness: 34000,
    cgHeight: 1.12,
    isAwd: true,
    hasLowRange: true,
    hasDiffLock: true,
    maxSteerAngle: 0.52,
    // Реальные ТТХ Урал-4320 (ЯМЗ-236 180 л.с.): ~667 Н·м @ 1250-1450 об/мин, макс. ~82 км/ч
    peakTorqueNm: 667,
    idleRpm: 600,
    redlineRpm: 2400,
    gearRatios: [-5.62, 5.26, 2.9, 1.78, 1.0, 0.72],
    finalDrive: 5.6,
    lowRangeRatio: 2.15,
    fuelCapacityL: 300,
    baseGrip: 1.16,
    bellyClearance: 0.4,
    roofRackY: 2.24,
    bodyLength: 7.36,
    bodyWidth: 2.48,
    bodyHeight: 2.4,
    maxCargoSlots: 12,
    isDiesel: true,
    steeringResponse: 0.68,
    brakeForceN: 58000,
    frontBrakeBias: 0.55,
    aeroDragCoeff: 1.65,
    hitchOffsetZ: -3.5,
  },
  kamaz4310: {
    id: 'kamaz4310',
    name: 'КамАЗ-4310',
    subtitle: 'Дизель КамАЗ-740 · Тяжёлый 6×6',
    massKg: 8400,
    wheelBase: 3.62,
    trackWidth: 2.02,
    wheelRadius: 0.58,
    wheelWidth: 0.35,
    suspensionRest: 0.78,
    suspensionTravel: 0.36,
    springStiffness: 132000,
    compressionDamping: 16200,
    reboundDamping: 23000,
    antiRollStiffness: 38000,
    cgHeight: 1.18,
    isAwd: true,
    hasLowRange: true,
    hasDiffLock: true,
    maxSteerAngle: 0.52,
    // Реальные ТТХ КамАЗ-4310 (740.10 210 л.с.): ~785 Н·м, макс. ~85 км/ч
    peakTorqueNm: 785,
    idleRpm: 600,
    redlineRpm: 2600,
    gearRatios: [-6.33, 5.62, 3.16, 2.04, 1.38, 1.0, 0.78],
    finalDrive: 6.1,
    lowRangeRatio: 1.69,
    fuelCapacityL: 320,
    baseGrip: 1.18,
    bellyClearance: 0.42,
    roofRackY: 2.42,
    bodyLength: 6.65,
    bodyWidth: 2.48,
    bodyHeight: 2.55,
    maxCargoSlots: 14,
    isDiesel: true,
    steeringResponse: 0.65,
    brakeForceN: 68000,
    frontBrakeBias: 0.56,
    aeroDragCoeff: 1.72,
    hitchOffsetZ: -3.55,
  },
};

export interface PaintOption {
  name: string;
  hex: string;
}

export const SOVIET_PAINTS: PaintOption[] = [
  { name: 'Вишня', hex: '#7f1d22' },
  { name: 'Охра', hex: '#b8762c' },
  { name: 'Хвойный', hex: '#234232' },
  { name: 'Хаки', hex: '#465239' },
  { name: 'Белый', hex: '#d8dde3' },
  { name: 'Лазурь', hex: '#24527a' },
  { name: 'Ралли', hex: '#c84b24' },
  { name: 'Графит', hex: '#333b48' },
];

export interface UpgradeInfo {
  id: UpgradeId;
  name: string;
  price: number;
  description: string;
}

// All upgrades are completely FREE for sandbox exploration!
export const UPGRADE_CATALOG: UpgradeInfo[] = [
  {
    id: 'chains',
    name: 'Цепи на колёса',
    price: 0,
    description: '+32% сцепления на льду и пухляке (клавиша V).',
  },
  {
    id: 'studs',
    name: 'Шипованная резина',
    price: 0,
    description: '+42% уверенного держака на голом льду и гололёде.',
  },
  {
    id: 'turbo',
    name: 'Турбонаддув',
    price: 0,
    description: '+38% тяги, свист турбины и пшик blow-off.',
  },
  {
    id: 'lift',
    name: 'Лифт и злая резина',
    price: 0,
    description: '+6 см клиренса и уверенный ход по глубокому снегу.',
  },
  {
    id: 'lightbar',
    name: 'LED-люстра на крыше',
    price: 0,
    description: 'Мощный дальний свет, пробивает метель и ночь (L).',
  },
  {
    id: 'snorkel',
    name: 'Шноркель',
    price: 0,
    description: 'Экспедиционный вид и защита воздухозаборника в сугробах.',
  },
  {
    id: 'roofbox',
    name: 'Экспедиционный бокс',
    price: 0,
    description: 'Вместительный закрытый кофр на крышу для дальних поездок.',
  },
  {
    id: 'heater',
    name: 'Усиленная печка',
    price: 0,
    description: 'Размораживает стекло в 2.5 раза быстрее (графика «Высокая»+).',
  },
  {
    id: 'bumper',
    name: 'Силовой бампер',
    price: 0,
    description: 'Брутальный металлический кенгурятник для суровой тайги.',
  },
];

export const DEFAULT_TUNING: VehicleTuning = {
  engineStage: 'stock',
  tireCompound: 'all_season',
  diffMode: 'open',
  rideHeightCm: 0,
  springRateMult: 1.0,
  frontCamberDeg: 0,
  rearCamberDeg: 0,
  steeringLockDeg: 34,
  brakeBiasFront: 0.66,
  finalDriveMult: 1.0,
};

export const ENGINE_STAGE_OPTIONS: Array<{
  id: EngineStageId;
  label: string;
  desc: string;
  torqueMult: number;
  redlineBonus: number;
}> = [
  { id: 'stock', label: 'Сток 1.3', desc: '64 л.с., 96 Н·м, отсечка 6000', torqueMult: 1.0, redlineBonus: 0 },
  { id: 'carb', label: 'Доработ. карб', desc: '78 л.с., +18% момента, вал и жиклёры', torqueMult: 1.18, redlineBonus: 300 },
  { id: 'injector', label: 'Инжектор 1.6', desc: '98 л.с., +40% момента, ровный верх', torqueMult: 1.4, redlineBonus: 600 },
  { id: 'turbo_sport', label: 'Турбо 1.6', desc: '135 л.с., +78% момента, дрифт-сетап', torqueMult: 1.78, redlineBonus: 900 },
];

export const TIRE_COMPOUND_OPTIONS: Array<{
  id: TireCompoundId;
  label: string;
  desc: string;
  asphaltMult: number;
  gravelMult: number;
  snowMult: number;
  iceMult: number;
  stiffMult: number;
}> = [
  { id: 'all_season', label: 'Всесезонная', desc: 'Сбалансирована, но скользит на льду', asphaltMult: 1.0, gravelMult: 1.0, snowMult: 1.0, iceMult: 1.0, stiffMult: 1.0 },
  { id: 'summer', label: 'Лето (шоссе)', desc: 'Отличный асфальт, на льду — как санки', asphaltMult: 1.14, gravelMult: 0.94, snowMult: 0.78, iceMult: 0.62, stiffMult: 1.16 },
  { id: 'winter_studs', label: 'Зима (шипы)', desc: 'Уверенный зацеп на льду, мягче на асфальте', asphaltMult: 0.93, gravelMult: 1.04, snowMult: 1.24, iceMult: 1.72, stiffMult: 0.94 },
  { id: 'semislick', label: 'Полуслик', desc: 'Рельсы на сухом асфальте, беспомощна в снегу/льду', asphaltMult: 1.28, gravelMult: 0.85, snowMult: 0.64, iceMult: 0.48, stiffMult: 1.32 },
];

export const DIFF_MODE_OPTIONS: Array<{
  id: DiffModeId;
  label: string;
  desc: string;
}> = [
  { id: 'open', label: 'Свободный', desc: 'Спокойная гражданская езда, мягкий поворот' },
  { id: 'lsd', label: 'Самоблок (LSD)', desc: 'Уверенный разгон и контролируемый снос' },
  { id: 'welded', label: 'Заварка', desc: 'Мгновенный срыв обоих колёс в занос на газе' },
];

export const SURFACE_PHYSICS: Record<
  SurfaceType,
  {
    label: string;
    mu: number;
    rollingResist: number;
    dragFactor: number;
    color: string;
  }
> = {
  asphalt: {
    label: 'Асфальт (тест)',
    mu: 0.96,
    rollingResist: 0.011,
    dragFactor: 0.004,
    color: '#475569',
  },
  packed_snow: {
    label: 'Укатанная колея',
    mu: 0.54,
    rollingResist: 0.018,
    dragFactor: 0.025,
    color: '#cbd5e1',
  },
  deep_snow: {
    label: 'Глубокий пухляк',
    mu: 0.39,
    rollingResist: 0.038,
    dragFactor: 0.11,
    color: '#93c5fd',
  },
  ice: {
    label: 'Гололёд / озеро',
    mu: 0.18,
    rollingResist: 0.008,
    dragFactor: 0.006,
    color: '#38bdf8',
  },
  gravel: {
    label: 'Мёрзлый грунт',
    mu: 0.82,
    rollingResist: 0.013,
    dragFactor: 0.01,
    color: '#d6a679',
  },
};

export const WORLD_LOCATIONS: WorldLocation[] = [
  {
    id: 'sawmill',
    name: 'Лесопилка (Гараж)',
    shortName: 'Лесопилка',
    x: 0,
    z: 0,
    radius: 28,
    elevationBias: 0,
    description: 'Гараж, смена машин, покраска и тюнинг.',
  },
  {
    id: 'cordon',
    name: 'Охотничий кордон',
    shortName: 'Кордон',
    x: -245,
    z: -195,
    radius: 22,
    elevationBias: 6,
    description: 'Уютная изба с дымком в густом ельнике за деревянным мостом.',
  },
  {
    id: 'fisherman',
    name: 'Рыбацкий домик',
    shortName: 'Озеро',
    x: 285,
    z: -175,
    radius: 22,
    elevationBias: -2,
    description: 'Огромное замёрзшее озеро — идеально для дрифта.',
  },
  {
    id: 'logging_camp',
    name: 'Старый лесопункт',
    shortName: 'Лесопункт',
    x: 270,
    z: 245,
    radius: 24,
    elevationBias: 11,
    description: 'Заброшенная стоянка лесовозов среди глубоких сугробов.',
  },
  {
    id: 'weather_station',
    name: 'Метеостанция «Север»',
    shortName: 'Метеостанция',
    x: -185,
    z: 310,
    radius: 24,
    elevationBias: 24,
    description: 'Высокая горка с радиовышкой и сильным ветром.',
  },
  {
    id: 'buran_pass',
    name: 'Перевал «Буран»',
    shortName: 'Буран',
    x: 420,
    z: 365,
    radius: 26,
    elevationBias: 30,
    description: 'Высокогорный серпантин с перемётами и видами на всю тайгу.',
  },
  {
    id: 'outpost',
    name: 'Заброшенная застава',
    shortName: 'Застава',
    x: -415,
    z: -320,
    radius: 26,
    elevationBias: 14,
    description: 'Дальний лесной кордон со старой смотровой вышкой.',
  },
  {
    id: 'river_ford',
    name: 'Речной брод',
    shortName: 'Брод',
    x: -640,
    z: 420,
    radius: 26,
    elevationBias: -1,
    description: 'Широкий ледяной разлив вдали от дорог — скользкий простор.',
  },
  {
    id: 'quarry',
    name: 'Карьер «Кварц»',
    shortName: 'Карьер',
    x: 760,
    z: -480,
    radius: 30,
    elevationBias: -4,
    description: 'Занесённая снегом котловина с крутыми спусками и камнями.',
  },
  {
    id: 'radio_hub',
    name: 'Северный узел',
    shortName: 'Узел',
    x: -780,
    z: -690,
    radius: 28,
    elevationBias: 28,
    description: 'Самая дальняя высотная радиостанция в глухой тайге.',
  },
];

export const CARGO_TEMPLATES: Record<CargoKind, CargoTemplate> = {
  parcel: {
    kind: 'parcel',
    label: 'Картонная коробка',
    massKg: 14,
    fragility: 1.05,
    size: 'small',
    color: 0xc99b63,
  },
  crate: {
    kind: 'crate',
    label: 'Ящик запчастей',
    massKg: 38,
    fragility: 0.9,
    size: 'medium',
    color: 0xc4955e,
  },
  jerrycan: {
    kind: 'jerrycan',
    label: 'Канистра топлива',
    massKg: 20,
    fragility: 0.7,
    size: 'small',
    color: 0x4b704e,
  },
  barrel: {
    kind: 'barrel',
    label: 'Бочка смазки',
    massKg: 65,
    fragility: 1.1,
    size: 'large',
    color: 0x3a72a8,
  },
  generator: {
    kind: 'generator',
    label: 'Мини-генератор',
    massKg: 95,
    fragility: 1.4,
    size: 'large',
    color: 0xd45b2c,
  },
};

export const CARGO_ZONE_LABELS: Record<CargoMountZone, string> = {
  cabin_seat: 'Сиденье',
  trunk: 'Багажник',
  roof: 'Крыша',
  bed: 'Кузов',
  trailer: 'Прицеп',
};

export const CARGO_KIND_ORDER: readonly CargoKind[] = [
  'parcel',
  'jerrycan',
  'crate',
  'barrel',
  'generator',
];

export const CARGO_SIZE_RANK: Record<CargoSize, number> = {
  small: 1,
  medium: 2,
  large: 3,
};

export interface CargoZoneLimit {
  maxSlots: number;
  maxWeightKg: number;
  maxSize: CargoSize;
  /** Скрывать ли меш, если груз лежит внутри закрытого багажника седана */
  enclosed?: boolean;
}

export interface VehicleCargoLimits {
  /** Номинальная грузоподъёмность машины (при превышении ускоряется износ шин и подвески) */
  maxPayloadKg: number;
  /** Жёсткий предел перегруза (нельзя загрузить больше этой доли от maxPayloadKg) */
  hardOverloadMult: number;
  zones: Partial<Record<CargoMountZone, CargoZoneLimit>>;
}

export const TRAILER_CARGO_LIMIT: CargoZoneLimit = {
  maxSlots: 6,
  maxWeightKg: 750,
  maxSize: 'large',
};

export const VEHICLE_CARGO_LIMITS: Record<VehicleId, VehicleCargoLimits> = {
  bicycle: {
    maxPayloadKg: 30,
    hardOverloadMult: 1.2,
    zones: {
      roof: { maxSlots: 2, maxWeightKg: 30, maxSize: 'small' },
    },
  },
  oka: {
    maxPayloadKg: 180,
    hardOverloadMult: 1.3,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 70, maxSize: 'small' },
      trunk: { maxSlots: 2, maxWeightKg: 80, maxSize: 'medium', enclosed: true },
      roof: { maxSlots: 2, maxWeightKg: 40, maxSize: 'small' },
    },
  },
  zaz968m: {
    maxPayloadKg: 210,
    hardOverloadMult: 1.3,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 80, maxSize: 'medium' },
      trunk: { maxSlots: 2, maxWeightKg: 95, maxSize: 'medium', enclosed: true },
      roof: { maxSlots: 2, maxWeightKg: 45, maxSize: 'small' },
    },
  },
  zhiguli: {
    maxPayloadKg: 260,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 90, maxSize: 'medium' },
      trunk: { maxSlots: 3, maxWeightKg: 140, maxSize: 'medium', enclosed: true },
      roof: { maxSlots: 2, maxWeightKg: 55, maxSize: 'medium' },
    },
  },
  vaz2109: {
    maxPayloadKg: 280,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 95, maxSize: 'medium' },
      trunk: { maxSlots: 3, maxWeightKg: 155, maxSize: 'medium', enclosed: true },
      roof: { maxSlots: 2, maxWeightKg: 55, maxSize: 'medium' },
    },
  },
  vaz2104: {
    maxPayloadKg: 390,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 100, maxSize: 'medium' },
      trunk: { maxSlots: 4, maxWeightKg: 240, maxSize: 'large', enclosed: true },
      roof: { maxSlots: 3, maxWeightKg: 70, maxSize: 'medium' },
    },
  },
  niva: {
    maxPayloadKg: 300,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 90, maxSize: 'medium' },
      trunk: { maxSlots: 3, maxWeightKg: 150, maxSize: 'medium', enclosed: true },
      roof: { maxSlots: 2, maxWeightKg: 60, maxSize: 'medium' },
    },
  },
  uaz469: {
    maxPayloadKg: 520,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 110, maxSize: 'medium' },
      trunk: { maxSlots: 4, maxWeightKg: 280, maxSize: 'large', enclosed: true },
      roof: { maxSlots: 3, maxWeightKg: 85, maxSize: 'medium' },
    },
  },
  buhanka: {
    maxPayloadKg: 820,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 2, maxWeightKg: 120, maxSize: 'medium' },
      trunk: { maxSlots: 6, maxWeightKg: 620, maxSize: 'large', enclosed: true },
      roof: { maxSlots: 4, maxWeightKg: 110, maxSize: 'medium' },
    },
  },
  ural4320: {
    maxPayloadKg: 5000,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 1, maxWeightKg: 80, maxSize: 'medium' },
      bed: { maxSlots: 10, maxWeightKg: 4900, maxSize: 'large' },
    },
  },
  kamaz4310: {
    maxPayloadKg: 5800,
    hardOverloadMult: 1.35,
    zones: {
      cabin_seat: { maxSlots: 1, maxWeightKg: 80, maxSize: 'medium' },
      bed: { maxSlots: 12, maxWeightKg: 5700, maxSize: 'large' },
    },
  },
};

export function getZoneLimit(
  vehicleId: VehicleId,
  zone: CargoMountZone
): CargoZoneLimit | null {
  if (zone === 'trailer') return TRAILER_CARGO_LIMIT;
  return VEHICLE_CARGO_LIMITS[vehicleId].zones[zone] ?? null;
}

export function getCargoMeshScaleForZone(
  zone: CargoMountZone,
  hasRoofbox = false
): number {
  if (zone === 'trailer') return 1.08;
  if (zone === 'bed') return 1.15;
  if (zone === 'cabin_seat') return 0.74;
  if (zone === 'roof') return hasRoofbox ? 0.72 : 0.84;
  return 0.78;
}

export interface CargoMountOffset {
  x: number;
  y: number;
  z: number;
  /** Множитель подъёма ЦТ и инерции крена */
  cgFactor: number;
  /** Прочность фиксации: >1 — держит лучше (салон/багажник), <1 — слетает быстрее (крыша) */
  latchMult: number;
  /** Коэффициент защиты от ударов по целостности (меньше = целее при аварии) */
  damageMult: number;
  /** Виден ли меш снаружи (закрытый багажник седана / бокс на крыше — false) */
  visible: boolean;
}

export function getDefaultCargoZonesForVehicle(
  vehicleId: VehicleId,
  trailerAttached: boolean
): CargoMountZone[] {
  if (vehicleId === 'bicycle') return ['roof'];
  const isTruck = vehicleId === 'ural4320' || vehicleId === 'kamaz4310';
  const base: CargoMountZone[] = isTruck
    ? ['bed', 'cabin_seat']
    // Сначала видимые места (салон и крыша), закрытый багажник — для переполнения.
    : ['cabin_seat', 'roof', 'trunk'];
  if (trailerAttached) base.push('trailer');
  return base;
}

export function getCargoZoneLocalOffset(
  spec: VehicleSpec,
  zone: CargoMountZone,
  slotIndex: number,
  hasRoofbox = false
): CargoMountOffset {
  if (spec.id === 'bicycle') {
    // Задний стальной багажник велосипеда: до 2 коробок (стопкой, без торчащих краёв)
    const stackIdx = Math.max(0, Math.min(1, slotIndex));
    return {
      x: 0,
      y: 0.855 + stackIdx * 0.24,
      z: -0.54,
      cgFactor: 0.72,
      latchMult: 1.45,
      damageMult: 0.85,
      visible: true,
    };
  }
  const isKamaz = spec.id === 'kamaz4310';
  const isUral = spec.id === 'ural4320';
  const isTruck = isKamaz || isUral;
  const isBuhanka = spec.id === 'buhanka';
  const isNiva = spec.id === 'niva';
  const isUaz = spec.id === 'uaz469';

  const isOka = spec.id === 'oka';
  const isZaz = spec.id === 'zaz968m';
  const isVaz2109 = spec.id === 'vaz2109';
  const isVaz2104 = spec.id === 'vaz2104';

  // Точные базовые координаты из carBuilder.ts.
  const floorY = isKamaz ? 0.14 : isUral ? 0.12 : 0.04;
  const roofY = isKamaz
    ? 2.34
    : isUral
      ? 2.02
      : isBuhanka
        ? 1.72
        : isUaz
          ? 1.56
          : isNiva
            ? 1.38
            : isVaz2104
              ? 1.24
              : isOka
                ? 1.2
                : 1.18;
  const roofFrontZ = isKamaz
    ? 2.86
    : isUral
      ? 1.38
      : isBuhanka
        ? 1.74
        : isUaz
          ? 0.44
          : isNiva
            ? 0.24
            : isOka
              ? 0.16
              : isVaz2109
                ? 0.22
                : 0.24;
  const roofRearZ = isKamaz
    ? 1.24
    : isUral
      ? 0.16
      : isBuhanka
        ? -1.96
        : isUaz
          ? -1.78
          : isNiva
            ? -1.56
            : isVaz2104
              ? -1.76
              : isOka
                ? -1.32
                : isVaz2109
                  ? -1.42
                  : isZaz
                    ? -0.82
                    : -0.96;
  const roofMidZ = (roofFrontZ + roofRearZ) * 0.5;
  const seatBaseZ = isKamaz ? 1.98 : isUral ? 0.56 : isBuhanka ? 1.18 : isOka ? -0.14 : -0.08;
  const rackSurfaceY = roofY + 0.095; // верх поперечин багажника

  const limit = getZoneLimit(spec.id, zone);
  const clampedSlot = limit
    ? Math.max(0, Math.min(limit.maxSlots - 1, slotIndex))
    : Math.max(0, slotIndex);

  if (zone === 'cabin_seat') {
    // Слот 0 — подушка правого пассажирского сиденья (-X), слот 1 — задний диван ближе к правому окну.
    const cushTopY = floorY + (isTruck ? 0.42 : 0.26);
    if (clampedSlot === 0 || isTruck) {
      const driverX = isTruck ? spec.bodyWidth * 0.26 : 0.33;
      return {
        x: -driverX,
        y: cushTopY + 0.11,
        z: seatBaseZ + 0.2,
        cgFactor: 0.58,
        latchMult: 1.95,
        damageMult: 0.5,
        visible: true,
      };
    }
    const benchZ = isBuhanka ? -0.22 : isUaz ? -0.64 : isNiva ? -0.68 : -0.54;
    return {
      x: -0.24,
      y: floorY + 0.28 + 0.11,
      z: benchZ,
      cgFactor: 0.62,
      latchMult: 1.85,
      damageMult: 0.55,
      visible: true,
    };
  }

  if (zone === 'trunk') {
    // Закрытый багажник: груз физически лежит внутри, не протыкая металлическую крышку!
    const col = clampedSlot % 2 === 0 ? -1 : 1;
    const row = Math.floor(clampedSlot / 2);
    return {
      x: col * 0.28,
      y: floorY + 0.22,
      z: -1.35 - Math.min(row, 1) * 0.35,
      cgFactor: 0.56,
      latchMult: 1.75,
      damageMult: 0.6,
      visible: false,
    };
  }

  if (zone === 'bed') {
    const bedCols = 3;
    const bCol = (clampedSlot % bedCols) - 1;
    const bRow = Math.floor(clampedSlot / bedCols);
    const bedY = isKamaz ? 1.06 : 0.94;
    return {
      x: bCol * 0.56,
      y: bedY + 0.24,
      z: (isKamaz ? -0.35 : -0.65) - bRow * 0.64,
      cgFactor: 0.94,
      latchMult: 1.25,
      damageMult: 0.85,
      visible: true,
    };
  }

  if (zone === 'trailer') {
    const col = clampedSlot % 2 === 0 ? -1 : 1;
    const row = Math.floor(clampedSlot / 2);
    return {
      x: col * 0.44,
      y: 0.56,
      z: 0.82 - row * 0.78,
      cgFactor: 0.72,
      latchMult: 1.15,
      damageMult: 0.92,
      visible: true,
    };
  }

  // Крыша: строго внутри габаритов релингов (rackMidZ ± 0.24), на высоте поперечин rackSurfaceY.
  // Если установлен аэробокс (roofbox), груз считается убранным ВНУТРЬ бокса и не торчит сквозь крышку.
  const zSpread = isBuhanka ? 0.58 : isUaz ? 0.44 : isNiva ? 0.34 : 0.24;
  const col = clampedSlot % 2 === 0 ? -1 : 1;
  const row = Math.floor(clampedSlot / 2);
  const zPos =
    limit && limit.maxSlots <= 2
      ? roofMidZ + (clampedSlot === 0 ? -zSpread * 0.8 : zSpread * 0.8)
      : roofMidZ + (row === 0 ? -zSpread * 0.75 : zSpread * 0.75);
  return {
    x: limit && limit.maxSlots <= 2 ? 0 : col * 0.3,
    y: rackSurfaceY + 0.14,
    z: zPos,
    cgFactor: 1.65,
    latchMult: hasRoofbox ? 1.45 : 0.82,
    damageMult: hasRoofbox ? 0.75 : 1.28,
    visible: !hasRoofbox,
  };
}

export function getLocationById(id: LocationId): WorldLocation {
  return (
    WORLD_LOCATIONS.find((l) => l.id === id) ?? WORLD_LOCATIONS[0]
  );
}

export const SAVE_SCHEMA_VERSION = 3;
export const STARTING_MONEY_RUB = 500;
export const MAX_SAFE_MONEY_RUB = 1_000_000_000;
export const MAX_SAFE_XP = 10_000_000;

export const FUEL_PRICE_PETROL_RUB_PER_L = 58;
export const FUEL_PRICE_DIESEL_RUB_PER_L = 64;
export const TOW_TRUCK_COST_RUB = 1200;

export const REPAIR_FULL_COST_RUB = {
  engine: 18000,
  suspension: 9500,
  brakes: 6500,
  tires: 12000,
} as const;

export function getFuelPricePerL(isDiesel: boolean): number {
  return isDiesel ? FUEL_PRICE_DIESEL_RUB_PER_L : FUEL_PRICE_PETROL_RUB_PER_L;
}

export function calcRefuelCostRub(missingL: number, isDiesel: boolean): number {
  if (missingL <= 0.05) return 0;
  return Math.max(10, Math.round(missingL * getFuelPricePerL(isDiesel)));
}

export function calcPartRepairCostRub(
  part: keyof typeof REPAIR_FULL_COST_RUB,
  health01: number
): number {
  const missing = Math.max(0, Math.min(1, 1 - health01));
  if (missing <= 0.005) return 0;
  return Math.max(150, Math.round(missing * REPAIR_FULL_COST_RUB[part]));
}

export const DEFAULT_VEHICLE_WEAR = {
  engine: 1,
  suspension: 1,
  brakes: 1,
  tires: 1,
} as const;

export const DEFAULT_CHARACTER = {
  name: 'Водитель',
  jacketColor: '#2f5d8a',
  pantsColor: '#242c38',
  hatKind: 'beanie' as const,
  ownedClothingIds: ['jacket_basic', 'pants_basic', 'hat_beanie'],
};

/** Прогрессия уровня отдельной машины: ранние уровни набираются быстро ("в кайф"). */
export function calcVehicleLevel(xp: number): {
  level: number;
  xpInLevel: number;
  xpForNext: number;
} {
  let rem = Math.max(0, Math.floor(Number.isFinite(xp) ? xp : 0));
  let level = 1;
  while (level < 100) {
    const req = 250 * level;
    if (rem < req) {
      return { level, xpInLevel: rem, xpForNext: req };
    }
    rem -= req;
    level += 1;
  }
  return { level: 100, xpInLevel: 0, xpForNext: 250 * 100 };
}

export function createDefaultSave(initialPreset: Exclude<GraphicsPresetId, 'custom'> = 'high'): SaveState {
  const defaultVehicle = (id: VehicleId, color: string) => ({
    color,
    upgrades: {
      chains: false,
      turbo: false,
      lift: false,
      lightbar: false,
      extra_tank: false,
      bumper: false,
      snorkel: false,
      roofbox: false,
      studs: false,
      heater: false,
    },
    snowCoat: 0.08,
    tuning: { ...DEFAULT_TUNING },
    // Велосипед и Жигули открыты как стартовый тестовый транспорт (до шага 22).
    owned: id === 'bicycle' || id === 'zhiguli' || !BETA_ONLY_ZHIGULI,
    xp: 0,
    odometerKm: 0,
    fuelL: VEHICLE_SPECS[id].fuelCapacityL,
    wear: { ...DEFAULT_VEHICLE_WEAR },
    livery: 'stock' as const,
    rareParts: [] as string[],
  });

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    activeVehicle: BETA_ONLY_ZHIGULI ? 'zhiguli' : 'niva',
    vehicles: {
      bicycle: defaultVehicle('bicycle', '#1e5f74'),
      oka: defaultVehicle('oka', '#d97706'),
      zaz968m: defaultVehicle('zaz968m', '#3b82f6'),
      zhiguli: defaultVehicle('zhiguli', '#7f1d22'),
      vaz2109: defaultVehicle('vaz2109', '#475569'),
      vaz2104: defaultVehicle('vaz2104', '#0f766e'),
      niva: defaultVehicle('niva', '#234232'),
      uaz469: defaultVehicle('uaz469', '#465239'),
      buhanka: defaultVehicle('buhanka', '#24527a'),
      ural4320: defaultVehicle('ural4320', '#465239'),
      kamaz4310: defaultVehicle('kamaz4310', '#c84b24'),
    },
    economy: {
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
    },
    graphics: { ...GRAPHICS_PRESETS[initialPreset] },
    physics: {
      gearbox: 'manual',
      steeringSensitivity: 1.0,
      autoClutchAssist: false,
    },
    audio: {
      muted: false,
      masterVolume: 0.75,
      engineVolume: 0.8,
      sfxVolume: 0.85,
    },
    hudMode: 'full',
    mobileHud: 'auto',
    timeOfDay: 'sunset',
    weather: 'snow',
    season: 'winter',
    dynamicTime: false,
    dynamicWeather: false,
    trailerAttached: false,
    worldMode: DEFAULT_WORLD_MODE,
    mpShowRadarNames: false,
  };
}

