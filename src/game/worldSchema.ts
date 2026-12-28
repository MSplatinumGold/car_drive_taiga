import type { GraphicsSettings, SurfaceType } from './types';

// Базовая схема и единый источник истины для открытого мира в стиле ETS2 (шаг 10).
// Используется одновременно физикой, стримингом чанков, будущей миникартой (шаг 12)
// и системой миссий/сюжета (шаг 13). Не зависит от Three.js и React.

export type WorldModeId = 'polygon_taiga' | 'russia_corridor';

export type RegionBiomeId =
  | 'central_russia'
  | 'siberia_taiga'
  | 'far_east_coast';

export type CityId = 'moscow' | 'kamen_na_obi' | 'vladivostok';

export type RoadClass =
  | 'highway_4lane'
  | 'highway_2lane'
  | 'city_avenue'
  | 'city_street'
  | 'gravel_branch'
  | 'forest_track'
  | 'parking_lot';

export type PoiKind =
  | 'garage'
  | 'hotel'
  | 'gas_station'
  | 'cafe'
  | 'bus_stop'
  | 'village'
  | 'parking'
  | 'port'
  | 'landmark'
  | 'viewpoint';

export type StreetPropKind =
  | 'lamp'
  | 'power_pole'
  | 'sign_city'
  | 'sign_km'
  | 'guardrail'
  | 'stop_shelter'
  | 'billboard'
  | 'crane'
  | 'container'
  | 'house_wood'
  | 'panel_block'
  | 'tower_landmark'
  | 'fuel_canopy'
  | 'hotel_building'
  | 'cafe_building';

export type CityDistrictKind =
  | 'center'
  | 'residential_high'
  | 'residential_low'
  | 'industrial_garage'
  | 'port'
  | 'riverfront';

export type ChunkLoadTier = 'active' | 'mid' | 'far' | 'unloaded';

export interface Vec2XZ {
  x: number;
  z: number;
}

export interface WorldPosDouble {
  x: number;
  y: number;
  z: number;
}

export interface FloatingOriginState {
  // Накопленное смещение мира в метрах (world = local + origin)
  originX: number;
  originZ: number;
  shiftCount: number;
  thresholdM: number;
}

export interface ChunkCoord {
  cx: number;
  cz: number;
}

export interface ChunkBudgetConfig {
  // Радиус чанков (256x256 м), где активны физика, полная геометрия и коллизии
  activeRadiusChunks: number;
  // Радиус чанков со сниженным LOD рельефа и деревьев (без мелких пропсов)
  midRadiusChunks: number;
  // Радиус дальних облегчённых чанков (только силуэт рельефа и трассы)
  farRadiusChunks: number;
  // Ограничитель плотности растительности и пропсов из настроек графики
  forestDensity: number;
  // Целевой потолок draw calls для стримера
  targetMaxDrawCalls: number;
  // Сегментов рельефа на сторону активного чанка (зависит от пресета)
  activeTerrainSegs: number;
  midTerrainSegs: number;
  farTerrainSegs: number;
}

export interface LaneSpec {
  // Смещение центра полосы от оси дороги вправо (м)
  offsetM: number;
  // Ширина полосы (м)
  widthM: number;
  // +1 = по ходу узлов сплайна, -1 = навстречу
  direction: 1 | -1;
  speedLimitKmh: number;
}

export interface RoadNodeSpec {
  x: number;
  z: number;
  y?: number;
}

export interface RoadEdgeSpec {
  id: string;
  name: string;
  roadClass: RoadClass;
  surface: SurfaceType;
  widthM: number;
  shoulderM: number;
  hasGuardrail: boolean;
  hasStreetLamps: boolean;
  hasPowerLine: boolean;
  speedLimitKmh: number;
  lanes: LaneSpec[];
  nodes: RoadNodeSpec[];
  // Для будущего трафика и навигатора/миникарты
  connectsFrom?: string;
  connectsTo?: string;
}

export interface BridgeSpec {
  id: string;
  name: string;
  x: number;
  z: number;
  rotY: number;
  lengthM: number;
  widthM: number;
  deckY: number;
  style: 'river_girder' | 'cable_stayed' | 'city_arch' | 'suspension';
  surface: SurfaceType;
  rampLenM?: number;
}

export interface WaterBodySpec {
  id: string;
  name: string;
  kind: 'river' | 'bay' | 'lake';
  levelY: number;
  centerX: number;
  centerZ: number;
  radiusX: number;
  radiusZ: number;
  rotY: number;
  // Для извилистых рек (Москва-река): осевой сплайн и полуширина русла
  polyline?: Vec2XZ[];
  halfWidthM?: number;
}

export interface CityDistrictSpec {
  id: string;
  kind: CityDistrictKind;
  offsetX: number;
  offsetZ: number;
  radiusM: number;
  // 0..1 плотность процедурной застройки
  density: number;
  minFloors: number;
  maxFloors: number;
}

export interface CitySpec {
  id: CityId;
  name: string;
  subtitle: string;
  biome: RegionBiomeId;
  centerX: number;
  centerZ: number;
  baseElevationY: number;
  // Радиус внешней границы города (Москва заметно больше остальных)
  radiusM: number;
  // Кольцевая дорога (есть у Москвы и опционально у крупных узлов)
  hasRingRoad: boolean;
  ringRadiusM?: number;
  // Рельефность (высокая для сопок Владивостока)
  hilliness: number;
  seed: number;
  districts: CityDistrictSpec[];
  // Точка безопасного спавна / телепорта на стоянке гаража (мировые координаты)
  spawnX: number;
  spawnZ: number;
  spawnHeadingRad: number;
}

export interface PoiSpec {
  id: string;
  kind: PoiKind;
  name: string;
  x: number;
  z: number;
  rotY: number;
  radiusM: number;
  cityId?: CityId;
  biome: RegionBiomeId;
  // Для заезда на парковку мотеля/АЗС/гаража
  parkingOffset?: Vec2XZ;
  hasEnterablePad: boolean;
}

export interface ChunkTerrainHeightSample {
  segs: number;
  heights: Float32Array;
  surfaces: Uint8Array;
}

export interface ChunkPropInstance {
  kind: StreetPropKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  tint: number;
  minDensity: number;
}

export interface ChunkColliderBox {
  id: string;
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  rotY: number;
  height: number;
  canWinch: boolean;
  minDensity: number;
}

// Единый контракт данных одного чанка (256x256 м), передаваемый между генератором, физикой и рендером
export interface ChunkDataContract {
  key: string;
  coord: ChunkCoord;
  tier: ChunkLoadTier;
  biome: RegionBiomeId;
  seed: number;
  worldMinX: number;
  worldMinZ: number;
  terrain: ChunkTerrainHeightSample;
  roads: RoadEdgeSpec[];
  bridges: BridgeSpec[];
  pois: PoiSpec[];
  props: ChunkPropInstance[];
  colliders: ChunkColliderBox[];
  // Счётчики для дебаг-панели F3
  treeCount: number;
  buildingCount: number;
}

export interface WorldManifest {
  id: WorldModeId;
  name: string;
  seed: number;
  chunkSizeM: number;
  floatingOriginThresholdM: number;
  totalRouteKm: number;
  corridorHalfWidthM: number;
  cities: CitySpec[];
  roads: RoadEdgeSpec[];
  bridges: BridgeSpec[];
  waterBodies: WaterBodySpec[];
  pois: PoiSpec[];
}

export const CHUNK_SIZE_M = 256;
export const FLOATING_ORIGIN_THRESHOLD_M = 1024;
export const DEFAULT_WORLD_MODE: WorldModeId = 'polygon_taiga';

export function chunkKey(cx: number, cz: number): string {
  return `${cx}:${cz}`;
}

export function worldToChunkCoord(worldX: number, worldZ: number): ChunkCoord {
  return {
    cx: Math.floor(worldX / CHUNK_SIZE_M),
    cz: Math.floor(worldZ / CHUNK_SIZE_M),
  };
}

export function getLocalFromWorld(
  worldPos: WorldPosDouble,
  origin: FloatingOriginState
): WorldPosDouble {
  return {
    x: worldPos.x - origin.originX,
    y: worldPos.y,
    z: worldPos.z - origin.originZ,
  };
}

// Проверяет необходимость сдвига floating origin (вызывается вне горячего 120 Гц цикла).
export function computeFloatingOriginShift(
  localX: number,
  localZ: number,
  thresholdM = FLOATING_ORIGIN_THRESHOLD_M
): { shiftX: number; shiftZ: number } | null {
  if (Math.abs(localX) < thresholdM && Math.abs(localZ) < thresholdM) {
    return null;
  }
  // Сдвигаем кратно размеру чанка, чтобы сетка чанков и текстуры не «плыли»
  const shiftX = Math.trunc(localX / CHUNK_SIZE_M) * CHUNK_SIZE_M;
  const shiftZ = Math.trunc(localZ / CHUNK_SIZE_M) * CHUNK_SIZE_M;
  if (shiftX === 0 && shiftZ === 0) return null;
  return { shiftX, shiftZ };
}

export function computeChunkBudget(gfx: GraphicsSettings): ChunkBudgetConfig {
  const distFactor = Math.max(0.4, Math.min(2.0, gfx.drawDistance / 900));
  if (gfx.preset === 'ultra-low' || gfx.preset === 'low') {
    return {
      activeRadiusChunks: 1,
      midRadiusChunks: 2,
      farRadiusChunks: 3,
      forestDensity: gfx.forestDensity,
      targetMaxDrawCalls: 90,
      activeTerrainSegs: 16,
      midTerrainSegs: 8,
      farTerrainSegs: 4,
    };
  }
  if (gfx.preset === 'medium') {
    return {
      activeRadiusChunks: 2,
      midRadiusChunks: 3,
      farRadiusChunks: 4,
      forestDensity: gfx.forestDensity,
      targetMaxDrawCalls: 120,
      activeTerrainSegs: 24,
      midTerrainSegs: 12,
      farTerrainSegs: 6,
    };
  }
  const extraFar = distFactor > 1.25 ? 1 : 0;
  return {
    activeRadiusChunks: 2,
    midRadiusChunks: 4,
    farRadiusChunks: 6 + extraFar,
    forestDensity: gfx.forestDensity,
    targetMaxDrawCalls: gfx.preset === 'ultra' ? 220 : 170,
    activeTerrainSegs: gfx.preset === 'ultra' ? 32 : 24,
    midTerrainSegs: 12,
    farTerrainSegs: 6,
  };
}

export function sampleRegionBiomeAtX(worldX: number): RegionBiomeId {
  // Плавная привязка биомов вдоль коридора Запад -> Восток (Москва -> Камень-на-Оби -> Владивосток)
  if (worldX < 5200) return 'central_russia';
  if (worldX < 14800) return 'siberia_taiga';
  return 'far_east_coast';
}

export function buildHighwayLanes(
  laneCountPerDir: 1 | 2,
  laneWidthM: number,
  speedLimitKmh: number
): LaneSpec[] {
  const lanes: LaneSpec[] = [];
  if (laneCountPerDir === 1) {
    lanes.push(
      { offsetM: -laneWidthM * 0.5, widthM: laneWidthM, direction: -1, speedLimitKmh },
      { offsetM: laneWidthM * 0.5, widthM: laneWidthM, direction: 1, speedLimitKmh }
    );
    return lanes;
  }
  lanes.push(
    { offsetM: -laneWidthM * 1.5, widthM: laneWidthM, direction: -1, speedLimitKmh },
    { offsetM: -laneWidthM * 0.5, widthM: laneWidthM, direction: -1, speedLimitKmh },
    { offsetM: laneWidthM * 0.5, widthM: laneWidthM, direction: 1, speedLimitKmh },
    { offsetM: laneWidthM * 1.5, widthM: laneWidthM, direction: 1, speedLimitKmh }
  );
  return lanes;
}

// Базовый манифест коридора Россия (ETS2-стиль, ~20 км):
// Москва (0, 0) -> Камень-на-Оби (~9 км) -> Владивосток (~20 км)
export const RUSSIA_CORRIDOR_MANIFEST: WorldManifest = {
  id: 'russia_corridor',
  name: 'Трасса: Москва — Камень-на-Оби — Владивосток',
  seed: 210509,
  chunkSizeM: CHUNK_SIZE_M,
  floatingOriginThresholdM: FLOATING_ORIGIN_THRESHOLD_M,
  totalRouteKm: 20.4,
  corridorHalfWidthM: 2100,
  cities: [
    {
      id: 'moscow',
      name: 'Москва',
      subtitle: 'Мегаполис 4× · МКАД, ТТК, Садовое · Москва-река и Кремль',
      biome: 'central_russia',
      centerX: 0,
      centerZ: 0,
      baseElevationY: 4,
      radiusM: 2100,
      hasRingRoad: true,
      ringRadiusM: 1840,
      hilliness: 0.25,
      seed: 1001,
      spawnX: 900,
      spawnZ: 46,
      spawnHeadingRad: Math.PI * 0.5,
      districts: [
        { id: 'msk_center', kind: 'center', offsetX: 0, offsetZ: -60, radiusM: 520, density: 0.96, minFloors: 5, maxFloors: 22 },
        { id: 'msk_res_n', kind: 'residential_high', offsetX: -260, offsetZ: -1150, radiusM: 640, density: 0.88, minFloors: 9, maxFloors: 22 },
        { id: 'msk_res_s', kind: 'residential_high', offsetX: 180, offsetZ: 1180, radiusM: 640, density: 0.88, minFloors: 9, maxFloors: 20 },
        { id: 'msk_ind_e', kind: 'industrial_garage', offsetX: 1040, offsetZ: 160, radiusM: 460, density: 0.72, minFloors: 1, maxFloors: 5 },
      ],
    },
    {
      id: 'kamen_na_obi',
      name: 'Камень-на-Оби',
      subtitle: 'Сибирь · Широкая Обь · Элеватор и ЖД',
      biome: 'siberia_taiga',
      centerX: 9000,
      centerZ: -420,
      baseElevationY: 6,
      radiusM: 620,
      hasRingRoad: false,
      hilliness: 0.28,
      seed: 2002,
      spawnX: 8820,
      spawnZ: -390,
      spawnHeadingRad: Math.PI * 0.5,
      districts: [
        { id: 'kamen_center', kind: 'center', offsetX: 35, offsetZ: -20, radiusM: 190, density: 0.78, minFloors: 2, maxFloors: 5 },
        { id: 'kamen_low', kind: 'residential_low', offsetX: -120, offsetZ: 210, radiusM: 320, density: 0.82, minFloors: 1, maxFloors: 2 },
        { id: 'kamen_river', kind: 'riverfront', offsetX: 140, offsetZ: -120, radiusM: 280, density: 0.65, minFloors: 1, maxFloors: 3 },
      ],
    },
    {
      id: 'vladivostok',
      name: 'Владивосток',
      subtitle: 'Дальний Восток · Сопки · Порт и вантовый мост',
      biome: 'far_east_coast',
      centerX: 20000,
      centerZ: 360,
      baseElevationY: 14,
      radiusM: 880,
      hasRingRoad: false,
      hilliness: 0.96,
      seed: 3003,
      spawnX: 19660,
      spawnZ: 340,
      spawnHeadingRad: Math.PI * 0.5,
      districts: [
        { id: 'vl_center', kind: 'center', offsetX: -110, offsetZ: -20, radiusM: 320, density: 0.9, minFloors: 5, maxFloors: 16 },
        { id: 'vl_res', kind: 'residential_high', offsetX: -280, offsetZ: 240, radiusM: 360, density: 0.85, minFloors: 7, maxFloors: 14 },
        { id: 'vl_port', kind: 'port', offsetX: 140, offsetZ: -160, radiusM: 280, density: 0.78, minFloors: 1, maxFloors: 4 },
      ],
    },
  ],
  waterBodies: [
    {
      id: 'river_moskva',
      name: 'Москва-река',
      kind: 'river',
      levelY: 0.0,
      centerX: 0,
      centerZ: 200,
      radiusX: 1950,
      radiusZ: 2100,
      rotY: 0,
      halfWidthM: 52,
      // Реальная геометрия: СЗ (Строгино) -> Сити -> петля Лужников -> Кремль -> Котельническая -> ЮВ (Печатники)
      polyline: [
        { x: -1950, z: -1650 },
        { x: -1520, z: -1150 },
        { x: -1160, z: -620 },
        { x: -840, z: -160 },
        { x: -960, z: 280 },
        { x: -640, z: 590 },
        { x: -240, z: 360 },
        { x: 60, z: 145 },
        { x: 420, z: 210 },
        { x: 680, z: 560 },
        { x: 1080, z: 1040 },
        { x: 1580, z: 1580 },
        { x: 2050, z: 2100 },
      ],
    },
    {
      id: 'river_ob',
      name: 'Река Обь',
      kind: 'river',
      levelY: 0.0,
      centerX: 9380,
      centerZ: -420,
      radiusX: 190,
      radiusZ: 1800,
      rotY: 0,
      halfWidthM: 160,
      polyline: [
        { x: 9660, z: -2100 },
        { x: 9510, z: -1520 },
        { x: 9405, z: -960 },
        { x: 9380, z: -420 },
        { x: 9385, z: 120 },
        { x: 9455, z: 680 },
        { x: 9620, z: 1260 },
        { x: 9820, z: 1820 },
      ],
    },
    {
      id: 'bay_golden_horn',
      name: 'Бухта Золотой Рог',
      kind: 'bay',
      levelY: 0.0,
      centerX: 20460,
      centerZ: 360,
      radiusX: 340,
      radiusZ: 1400,
      rotY: -0.22,
    },
  ],
  bridges: [
    // Московские мосты через Москва-реку (координаты и углы совпадают с пересечениями колец/лучей)
    {
      id: 'bridge_msk_moskvoretsky',
      name: 'Большой Москворецкий мост',
      x: 0,
      z: 169,
      rotY: 0,
      lengthM: 168,
      widthM: 15.0,
      deckY: 5.2,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 48,
    },
    {
      id: 'bridge_msk_krymsky',
      name: 'Крымский мост',
      x: -270,
      z: 380,
      rotY: -2.1726,
      lengthM: 164,
      widthM: 15.0,
      deckY: 5.6,
      style: 'suspension',
      surface: 'asphalt',
      rampLenM: 52,
    },
    {
      id: 'bridge_msk_krasnokholmsky',
      name: 'Большой Краснохолмский мост',
      x: 425,
      z: 213,
      rotY: -0.5088,
      lengthM: 152,
      widthM: 15.0,
      deckY: 5.2,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 48,
    },
    {
      id: 'bridge_msk_novoarbatsky',
      name: 'Новоарбатский мост',
      x: -872,
      z: 0,
      rotY: -1.5708,
      lengthM: 168,
      widthM: 16.0,
      deckY: 5.4,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 52,
    },
    {
      id: 'bridge_msk_dorogomilovsky',
      name: 'Дорогомиловский мост (ТТК)',
      x: -947,
      z: -363,
      rotY: 2.7682,
      lengthM: 174,
      widthM: 17.0,
      deckY: 5.6,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 54,
    },
    {
      id: 'bridge_msk_avtozavodsky',
      name: 'Автозаводский мост (ТТК)',
      x: 757,
      z: 656,
      rotY: -0.7727,
      lengthM: 154,
      widthM: 17.0,
      deckY: 5.6,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 54,
    },
    {
      id: 'bridge_msk_stroginsky',
      name: 'Строгинский мост (МКАД)',
      x: -1457,
      z: -1065,
      rotY: 2.5556,
      lengthM: 168,
      widthM: 18.5,
      deckY: 5.8,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 56,
    },
    {
      id: 'bridge_msk_besedinsky',
      name: 'Бесединский мост (МКАД)',
      x: 1300,
      z: 1280,
      rotY: -0.7146,
      lengthM: 158,
      widthM: 18.5,
      deckY: 5.8,
      style: 'city_arch',
      surface: 'asphalt',
      rampLenM: 56,
    },
    {
      id: 'bridge_ob',
      name: 'Мост через Обь',
      x: 9380,
      z: -420,
      rotY: Math.PI * 0.5,
      lengthM: 380,
      widthM: 13.5,
      deckY: 8.5,
      style: 'river_girder',
      surface: 'asphalt',
    },
    {
      id: 'bridge_vladivostok',
      name: 'Вантовый мост через бухту',
      x: 20310,
      z: 360,
      rotY: Math.PI * 0.5,
      lengthM: 460,
      widthM: 16.0,
      deckY: 19.5,
      style: 'cable_stayed',
      surface: 'asphalt',
    },
  ],
  roads: [
    {
      id: 'hwy_moscow_kamen',
      name: 'Трасса М-7 — Сибирь',
      roadClass: 'highway_4lane',
      surface: 'asphalt',
      widthM: 15.0,
      shoulderM: 2.5,
      hasGuardrail: true,
      hasStreetLamps: false,
      hasPowerLine: true,
      speedLimitKmh: 110,
      lanes: buildHighwayLanes(2, 3.6, 110),
      connectsFrom: 'moscow',
      connectsTo: 'kamen_na_obi',
      nodes: [
        { x: 1760, z: 0 },
        { x: 2420, z: -60 },
        { x: 3100, z: -240 },
        { x: 4450, z: 120 },
        { x: 5850, z: -180 },
        { x: 7200, z: -560 },
        { x: 8550, z: -420 },
        { x: 9000, z: -420 },
      ],
    },
    {
      id: 'hwy_kamen_vladivostok',
      name: 'Трасса Сибирь — Владивосток',
      roadClass: 'highway_2lane',
      surface: 'asphalt',
      widthM: 10.2,
      shoulderM: 2.2,
      hasGuardrail: true,
      hasStreetLamps: false,
      hasPowerLine: true,
      speedLimitKmh: 90,
      lanes: buildHighwayLanes(1, 3.75, 90),
      connectsFrom: 'kamen_na_obi',
      connectsTo: 'vladivostok',
      nodes: [
        { x: 9000, z: -420 },
        { x: 9150, z: -420 },
        { x: 9190, z: -420 },
        { x: 9380, z: -420 },
        { x: 9570, z: -420 },
        { x: 9650, z: -420 },
        { x: 9850, z: -420 },
        { x: 10900, z: -180 },
        { x: 12450, z: 260 },
        { x: 13900, z: -140 },
        { x: 15500, z: 320 },
        { x: 17100, z: 620 },
        { x: 18600, z: 480 },
        { x: 19450, z: 360 },
        { x: 19880, z: 360 },
        { x: 20080, z: 360 },
        { x: 20310, z: 360 },
        { x: 20540, z: 360 },
        { x: 20760, z: 360 },
      ],
    },
    {
      id: 'branch_taiga_fields_1',
      name: 'Съезд в поля и лес',
      roadClass: 'gravel_branch',
      surface: 'gravel',
      widthM: 6.8,
      shoulderM: 1.0,
      hasGuardrail: false,
      hasStreetLamps: false,
      hasPowerLine: false,
      speedLimitKmh: 50,
      lanes: buildHighwayLanes(1, 3.2, 50),
      nodes: [
        { x: 4450, z: 120 },
        { x: 4580, z: 340 },
        { x: 4890, z: 510 },
        { x: 5250, z: 460 },
      ],
    },
    {
      id: 'branch_siberia_forest',
      name: 'Лесная дорога (Сибирь)',
      roadClass: 'forest_track',
      surface: 'packed_snow',
      widthM: 6.0,
      shoulderM: 0.8,
      hasGuardrail: false,
      hasStreetLamps: false,
      hasPowerLine: false,
      speedLimitKmh: 40,
      lanes: buildHighwayLanes(1, 2.9, 40),
      nodes: [
        { x: 12450, z: 260 },
        { x: 12620, z: 540 },
        { x: 12950, z: 690 },
        { x: 13400, z: 610 },
      ],
    },
  ],
  pois: [
    // Москва (все poiId сохранены для совместимости с properties.ts, company.ts и jobs.ts)
    { id: 'poi_msk_garage', kind: 'garage', name: 'Гараж — Москва', x: 960, z: 120, rotY: 0, radiusM: 34, cityId: 'moscow', biome: 'central_russia', hasEnterablePad: true, parkingOffset: { x: 0, z: 18 } },
    { id: 'poi_msk_hotel', kind: 'hotel', name: 'Отель «Кольцевой»', x: 1690, z: 75, rotY: Math.PI, radiusM: 30, cityId: 'moscow', biome: 'central_russia', hasEnterablePad: true, parkingOffset: { x: 0, z: -18 } },
    { id: 'poi_msk_gas', kind: 'gas_station', name: 'АЗС на выезде из Москвы', x: 2020, z: 42, rotY: Math.PI, radiusM: 26, biome: 'central_russia', hasEnterablePad: true, parkingOffset: { x: 0, z: -16 } },

    // Перегон Москва -> Камень-на-Оби
    { id: 'poi_mid1_hotel', kind: 'hotel', name: 'Придорожный мотель «Дубрава»', x: 3100, z: -195, rotY: Math.PI, radiusM: 32, biome: 'central_russia', hasEnterablePad: true, parkingOffset: { x: 0, z: -18 } },
    { id: 'poi_mid1_cafe', kind: 'cafe', name: 'Кафе «У трассы»', x: 3160, z: -195, rotY: Math.PI, radiusM: 24, biome: 'central_russia', hasEnterablePad: true, parkingOffset: { x: 0, z: -14 } },
    { id: 'poi_mid1_gas', kind: 'gas_station', name: 'АЗС «Полевая»', x: 5850, z: -140, rotY: Math.PI, radiusM: 28, biome: 'siberia_taiga', hasEnterablePad: true, parkingOffset: { x: 0, z: -14 } },
    { id: 'poi_mid1_village', kind: 'village', name: 'Деревня Берёзовка', x: 4890, z: 545, rotY: 0.4, radiusM: 85, biome: 'central_russia', hasEnterablePad: false },

    // Камень-на-Оби
    { id: 'poi_kamen_garage', kind: 'garage', name: 'База — Камень-на-Оби', x: 8820, z: -365, rotY: 0, radiusM: 32, cityId: 'kamen_na_obi', biome: 'siberia_taiga', hasEnterablePad: true, parkingOffset: { x: 0, z: -14 } },
    { id: 'poi_kamen_hotel', kind: 'hotel', name: 'Гостиница «Обь»', x: 9090, z: -375, rotY: Math.PI, radiusM: 26, cityId: 'kamen_na_obi', biome: 'siberia_taiga', hasEnterablePad: true, parkingOffset: { x: 0, z: -14 } },
    { id: 'poi_kamen_bus', kind: 'bus_stop', name: 'Автовокзал Камень-на-Оби', x: 8960, z: -460, rotY: 0, radiusM: 18, cityId: 'kamen_na_obi', biome: 'siberia_taiga', hasEnterablePad: false },

    // Перегон Камень-на-Оби -> Владивосток
    { id: 'poi_mid2_hotel', kind: 'hotel', name: 'Мотель «Тайга»', x: 12450, z: 215, rotY: 0, radiusM: 32, biome: 'siberia_taiga', hasEnterablePad: true, parkingOffset: { x: 0, z: 18 } },
    { id: 'poi_mid2_gas', kind: 'gas_station', name: 'АЗС «Перевал»', x: 15500, z: 275, rotY: 0, radiusM: 28, biome: 'far_east_coast', hasEnterablePad: true, parkingOffset: { x: 0, z: 14 } },
    { id: 'poi_mid2_view', kind: 'viewpoint', name: 'Смотровая сопка', x: 17100, z: 575, rotY: 0, radiusM: 26, biome: 'far_east_coast', hasEnterablePad: true, parkingOffset: { x: 0, z: 12 } },

    // Владивосток
    { id: 'poi_vl_garage', kind: 'garage', name: 'Гараж — Владивосток', x: 19660, z: 390, rotY: Math.PI, radiusM: 34, cityId: 'vladivostok', biome: 'far_east_coast', hasEnterablePad: true, parkingOffset: { x: 0, z: -16 } },
    { id: 'poi_vl_hotel', kind: 'hotel', name: 'Отель «Бухта»', x: 19940, z: 405, rotY: Math.PI, radiusM: 28, cityId: 'vladivostok', biome: 'far_east_coast', hasEnterablePad: true, parkingOffset: { x: 0, z: -16 } },
    { id: 'poi_vl_port', kind: 'port', name: 'Порт Владивосток', x: 20220, z: 455, rotY: 0, radiusM: 110, cityId: 'vladivostok', biome: 'far_east_coast', hasEnterablePad: true, parkingOffset: { x: -38, z: 20 } },
  ],
};
