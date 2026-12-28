import {
  BETA_ONLY_ZHIGULI,
  createDefaultSave,
  DEFAULT_CHARACTER,
  DEFAULT_TUNING,
  DEFAULT_VEHICLE_WEAR,
  GRAPHICS_PRESETS,
  MAX_SAFE_MONEY_RUB,
  MAX_SAFE_XP,
  SAVE_SCHEMA_VERSION,
  STARTING_MONEY_RUB,
  VEHICLE_SPECS,
} from './constants';
import type {
  CharacterAccessoryKind,
  CharacterHatKind,
  DiffModeId,
  EconomyState,
  EmployeeRole,
  EngineStageId,
  GraphicsPresetId,
  HiredEmployeeEntry,
  OwnedBusinessEntry,
  OwnedPropertyEntry,
  SaveState,
  TireCompoundId,
  TutorialStageId,
  VehicleId,
  VehicleLiveryId,
  VehicleTuning,
  VehicleUnlockedState,
  VehicleWearState,
} from './types';
import { DEFAULT_WORLD_MODE } from './worldSchema';

const STORAGE_KEY = 'taiga_drive_save_v4';
const LEGACY_KEYS = ['taiga_drive_save_v3', 'taiga_drive_save_v2', 'taiga_drive_save_v1'] as const;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

function clampNum(v: unknown, min: number, max: number, fallbackVal: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallbackVal;
}

function clampInt(v: unknown, min: number, max: number, fallbackVal: number): number {
  return typeof v === 'number' && Number.isFinite(v)
    ? Math.max(min, Math.min(max, Math.round(v)))
    : fallbackVal;
}

function sanitizeId(v: unknown, maxLen = 48): string | null {
  if (typeof v !== 'string') return null;
  const trimmed = v.trim();
  if (!trimmed || trimmed.length > maxLen) return null;
  return trimmed;
}

function sanitizeLabel(v: unknown, fallback: string, maxLen = 32): string {
  if (typeof v !== 'string') return fallback;
  const cleaned = v.replace(/[\u0000-\u001F\u007F<>]/g, '').trim().slice(0, maxLen);
  return cleaned || fallback;
}

function sanitizeColor(v: unknown, fallback: string): string {
  return typeof v === 'string' && HEX_COLOR_RE.test(v) ? v : fallback;
}

function sanitizeStringList(v: unknown, maxItems = 128, maxLen = 48): string[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of v) {
    const id = sanitizeId(item, maxLen);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= maxItems) break;
  }
  return out;
}

function sanitizeLivery(v: unknown): VehicleLiveryId {
  return v === 'taxi' || v === 'delivery' || v === 'service' ? v : 'stock';
}

function sanitizeWear(src: unknown): VehicleWearState {
  const obj = src && typeof src === 'object' ? (src as Partial<VehicleWearState>) : undefined;
  return {
    engine: clampNum(obj?.engine, 0, 1, DEFAULT_VEHICLE_WEAR.engine),
    suspension: clampNum(obj?.suspension, 0, 1, DEFAULT_VEHICLE_WEAR.suspension),
    brakes: clampNum(obj?.brakes, 0, 1, DEFAULT_VEHICLE_WEAR.brakes),
    tires: clampNum(obj?.tires, 0, 1, DEFAULT_VEHICLE_WEAR.tires),
  };
}

function sanitizeTutorialStage(v: unknown): TutorialStageId {
  return v === 'receive_bike' ||
    v === 'take_first_job' ||
    v === 'deliver_first_job' ||
    v === 'refuel_and_care' ||
    v === 'markets_and_style' ||
    v === 'build_empire' ||
    v === 'completed'
    ? v
    : 'welcome';
}

function sanitizeHatKind(v: unknown): CharacterHatKind {
  return v === 'none' || v === 'cap' || v === 'ushanka' ? v : 'beanie';
}

function sanitizeAccessoryKind(v: unknown): CharacterAccessoryKind {
  return v === 'scarf' || v === 'sunglasses' || v === 'backpack' ? v : 'none';
}

function sanitizeEmployeeRole(v: unknown): EmployeeRole {
  return v === 'driver' || v === 'mechanic' ? v : 'courier';
}

function sanitizeProperties(src: unknown): OwnedPropertyEntry[] {
  if (!Array.isArray(src)) return [];
  const seen = new Set<string>();
  const out: OwnedPropertyEntry[] = [];
  for (const entry of src) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<OwnedPropertyEntry>;
    const id = sanitizeId(obj.id, 64);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      purchasedAt: clampInt(obj.purchasedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    });
    if (out.length >= 200) break;
  }
  return out;
}

function sanitizeBusinesses(src: unknown): OwnedBusinessEntry[] {
  if (!Array.isArray(src)) return [];
  const seen = new Set<string>();
  const out: OwnedBusinessEntry[] = [];
  for (const entry of src) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<OwnedBusinessEntry>;
    const id = sanitizeId(obj.id, 64);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      purchasedAt: clampInt(obj.purchasedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      level: clampInt(obj.level, 1, 10, 1),
      staffCount: clampInt(obj.staffCount, 0, 50, 0),
      lastCollectedAt: clampInt(obj.lastCollectedAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    });
    if (out.length >= 200) break;
  }
  return out;
}

function sanitizeEmployees(src: unknown): HiredEmployeeEntry[] {
  if (!Array.isArray(src)) return [];
  const seen = new Set<string>();
  const out: HiredEmployeeEntry[] = [];
  for (const entry of src) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Partial<HiredEmployeeEntry>;
    const id = sanitizeId(obj.id, 64);
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push({
      id,
      name: sanitizeLabel(obj.name, 'Сотрудник', 32),
      role: sanitizeEmployeeRole(obj.role),
      businessId: sanitizeId(obj.businessId, 64),
      wagePerHour: clampInt(obj.wagePerHour, 0, 1_000_000, 250),
      hiredAt: clampInt(obj.hiredAt, 0, Number.MAX_SAFE_INTEGER, Date.now()),
    });
    if (out.length >= 200) break;
  }
  return out;
}

function sanitizeEconomy(src: unknown, fallback: EconomyState): EconomyState {
  if (!src || typeof src !== 'object') return fallback;
  const obj = src as Partial<EconomyState>;
  const charSrc =
    obj.character && typeof obj.character === 'object' ? obj.character : undefined;
  const ownedClothing = sanitizeStringList(charSrc?.ownedClothingIds, 256, 48);
  return {
    moneyRub: clampInt(obj.moneyRub, 0, MAX_SAFE_MONEY_RUB, STARTING_MONEY_RUB),
    totalEarnedRub: clampInt(obj.totalEarnedRub, 0, MAX_SAFE_MONEY_RUB * 10, 0),
    totalSpentRub: clampInt(obj.totalSpentRub, 0, MAX_SAFE_MONEY_RUB * 10, 0),
    completedJobs: clampInt(obj.completedJobs, 0, 1_000_000, 0),
    tutorialStage: sanitizeTutorialStage(obj.tutorialStage),
    giftedBikeReceived: obj.giftedBikeReceived === true,
    character: {
      name: sanitizeLabel(charSrc?.name, DEFAULT_CHARACTER.name, 24),
      jacketColor: sanitizeColor(charSrc?.jacketColor, DEFAULT_CHARACTER.jacketColor),
      pantsColor: sanitizeColor(charSrc?.pantsColor, DEFAULT_CHARACTER.pantsColor),
      bootsColor: sanitizeColor(charSrc?.bootsColor, DEFAULT_CHARACTER.bootsColor),
      hatKind: sanitizeHatKind(charSrc?.hatKind),
      accessoryKind: sanitizeAccessoryKind(charSrc?.accessoryKind),
      ownedClothingIds: Array.from(
        new Set([
          ...DEFAULT_CHARACTER.ownedClothingIds,
          ...(ownedClothing.length > 0 ? ownedClothing : []),
        ])
      ),
    },
    ownedProperties: sanitizeProperties(obj.ownedProperties),
    ownedBusinesses: sanitizeBusinesses(obj.ownedBusinesses),
    employees: sanitizeEmployees(obj.employees),
    claimedStoryIds: sanitizeStringList(obj.claimedStoryIds, 64, 48),
    talkedNpcIds: sanitizeStringList(obj.talkedNpcIds, 32, 32),
    ownedCargoTrailer: obj.ownedCargoTrailer === true,
    ownedSemiTrailer: obj.ownedSemiTrailer === true,
    nicknameChangesCount: clampInt(obj.nicknameChangesCount, 0, 10000, 0),
  };
}

export function sanitizeSaveObject(
  input: unknown,
  initialPreset: Exclude<GraphicsPresetId, 'custom'>
): SaveState {
  const fallback = createDefaultSave(initialPreset);
  if (!input || typeof input !== 'object') return fallback;
  const parsed = input as Partial<SaveState>;

  const mergeTuning = (src?: Partial<VehicleTuning>): VehicleTuning => ({
    engineStage:
      src?.engineStage === 'carb' ||
      src?.engineStage === 'injector' ||
      src?.engineStage === 'turbo_sport'
        ? src.engineStage
        : 'stock',
    tireCompound:
      src?.tireCompound === 'summer' ||
      src?.tireCompound === 'winter_studs' ||
      src?.tireCompound === 'semislick'
        ? src.tireCompound
        : 'all_season',
    diffMode:
      src?.diffMode === 'lsd' || src?.diffMode === 'welded'
        ? src.diffMode
        : 'open',
    rideHeightCm: clampNum(src?.rideHeightCm, -7, 8, DEFAULT_TUNING.rideHeightCm),
    springRateMult: clampNum(src?.springRateMult, 0.7, 1.6, DEFAULT_TUNING.springRateMult),
    frontCamberDeg: clampNum(src?.frontCamberDeg, -8, 0, DEFAULT_TUNING.frontCamberDeg),
    rearCamberDeg: clampNum(src?.rearCamberDeg, -5, 0, DEFAULT_TUNING.rearCamberDeg),
    steeringLockDeg: clampNum(src?.steeringLockDeg, 32, 50, DEFAULT_TUNING.steeringLockDeg),
    brakeBiasFront: clampNum(src?.brakeBiasFront, 0.5, 0.78, DEFAULT_TUNING.brakeBiasFront),
    finalDriveMult: clampNum(src?.finalDriveMult, 0.85, 1.2, DEFAULT_TUNING.finalDriveMult),
  });

  const mergeUnlocked = (
    src: Partial<VehicleUnlockedState> | undefined,
    stockColor: string
  ): VehicleUnlockedState => {
    const rawColors = Array.isArray(src?.colors) ? src.colors : [];
    const colors = Array.from(
      new Set([
        stockColor.toLowerCase(),
        ...rawColors
          .filter((c): c is string => typeof c === 'string' && HEX_COLOR_RE.test(c))
          .map((c) => c.toLowerCase()),
      ])
    );
    const rawLiv = Array.isArray(src?.liveries) ? src.liveries : [];
    const liveries = Array.from(
      new Set<VehicleLiveryId>([
        'stock',
        ...rawLiv.filter((l): l is VehicleLiveryId => l === 'stock' || l === 'taxi' || l === 'delivery' || l === 'service'),
      ])
    );
    const rawEng = Array.isArray(src?.engineStages) ? src.engineStages : [];
    const engineStages = Array.from(
      new Set<EngineStageId>([
        'stock',
        ...rawEng.filter((e): e is EngineStageId => e === 'stock' || e === 'carb' || e === 'injector' || e === 'turbo_sport'),
      ])
    );
    const rawTires = Array.isArray(src?.tireCompounds) ? src.tireCompounds : [];
    const tireCompounds = Array.from(
      new Set<TireCompoundId>([
        'all_season',
        ...rawTires.filter((t): t is TireCompoundId => t === 'all_season' || t === 'summer' || t === 'winter_studs' || t === 'semislick'),
      ])
    );
    const rawDiff = Array.isArray(src?.diffModes) ? src.diffModes : [];
    const diffModes = Array.from(
      new Set<DiffModeId>([
        'open',
        ...rawDiff.filter((d): d is DiffModeId => d === 'open' || d === 'lsd' || d === 'welded'),
      ])
    );
    return { colors, liveries, engineStages, tireCompounds, diffModes };
  };

  const mergeVehicle = (id: VehicleId) => {
    const def = fallback.vehicles[id];
    const src = parsed.vehicles?.[id];
    if (!src || typeof src !== 'object') return def;
    const fuelCap = VEHICLE_SPECS[id].fuelCapacityL * 1.4; // запас под доп. бак
    const unlocked = mergeUnlocked(src.unlocked, def.color);
    const tuning = mergeTuning(src.tuning);
    // Не допускаем бесплатной экипировки некупленных узлов при импорте
    if (!unlocked.engineStages.includes(tuning.engineStage)) tuning.engineStage = 'stock';
    if (!unlocked.tireCompounds.includes(tuning.tireCompound)) tuning.tireCompound = 'all_season';
    if (!unlocked.diffModes.includes(tuning.diffMode)) tuning.diffMode = 'open';
    // Синхронизация апгрейда studs <-> зимней шипованной резины
    const upgrades = { ...def.upgrades, ...(src.upgrades ?? {}) };
    if (upgrades.studs && !unlocked.tireCompounds.includes('winter_studs')) {
      unlocked.tireCompounds.push('winter_studs');
    }
    const rawColor = typeof src.color === 'string' && HEX_COLOR_RE.test(src.color) ? src.color.toLowerCase() : def.color.toLowerCase();
    const safeColor = unlocked.colors.includes(rawColor) ? rawColor : def.color;
    const rawLiv = sanitizeLivery(src.livery);
    const safeLiv = unlocked.liveries.includes(rawLiv) ? rawLiv : 'stock';
    return {
      color: safeColor,
      upgrades,
      snowCoat: clampNum(src.snowCoat, 0, 1, def.snowCoat),
      tuning,
      unlocked,
      owned: typeof src.owned === 'boolean' ? src.owned : def.owned,
      xp: clampInt(src.xp, 0, MAX_SAFE_XP, def.xp),
      odometerKm: clampNum(src.odometerKm, 0, 10_000_000, def.odometerKm),
      fuelL: clampNum(src.fuelL, 0, fuelCap, def.fuelL),
      wear: sanitizeWear(src.wear),
      livery: safeLiv,
      rareParts: sanitizeStringList(src.rareParts, 64, 48),
    };
  };

  const gSrc = parsed.graphics;
  const presetBase =
    gSrc && gSrc.preset && gSrc.preset !== 'custom' && GRAPHICS_PRESETS[gSrc.preset]
      ? GRAPHICS_PRESETS[gSrc.preset]
      : fallback.graphics;

  const rawActiveVehicle = parsed.activeVehicle as string | undefined;
  const normalizedActive = rawActiveVehicle === 'zil131' ? 'ural4320' : rawActiveVehicle;
  const validVehicle: VehicleId =
    normalizedActive === 'bicycle' ||
    normalizedActive === 'oka' ||
    normalizedActive === 'zaz968m' ||
    normalizedActive === 'zhiguli' ||
    normalizedActive === 'vaz2109' ||
    normalizedActive === 'vaz2104' ||
    normalizedActive === 'vaz2110' ||
    normalizedActive === 'gaz3110' ||
    normalizedActive === 'granta' ||
    normalizedActive === 'vesta_sw' ||
    normalizedActive === 'corolla' ||
    normalizedActive === 'mark2' ||
    normalizedActive === 'niva' ||
    normalizedActive === 'niva_travel' ||
    normalizedActive === 'uaz469' ||
    normalizedActive === 'patriot' ||
    normalizedActive === 'pickup' ||
    normalizedActive === 'buhanka' ||
    normalizedActive === 'ural4320' ||
    normalizedActive === 'kamaz4310' ||
    normalizedActive === 'sobol4x4' ||
    normalizedActive === 'gazelle_next' ||
    normalizedActive === 'transit' ||
    normalizedActive === 'sprinter' ||
    normalizedActive === 'gaz66' ||
    normalizedActive === 'zil130' ||
    normalizedActive === 'gazon_next' ||
    normalizedActive === 'maz5440' ||
    normalizedActive === 'kamaz5490' ||
    normalizedActive === 'volvo_fh' ||
    normalizedActive === 'scania_r' ||
    normalizedActive === 'kraz255b' ||
    normalizedActive === 'maz537'
      ? normalizedActive
      : BETA_ONLY_ZHIGULI
        ? 'zhiguli'
        : 'niva';

  const legacyUralSrc = (parsed.vehicles as Record<string, Partial<SaveState['vehicles'][VehicleId]>> | undefined)?.zil131;
  const mergeUral = (): SaveState['vehicles'][VehicleId] => {
    const existing = parsed.vehicles?.ural4320;
    if (existing) return mergeVehicle('ural4320');
    if (legacyUralSrc) {
      const def = fallback.vehicles.ural4320;
      return {
        ...def,
        color: sanitizeColor(legacyUralSrc.color, def.color),
        owned: typeof legacyUralSrc.owned === 'boolean' ? legacyUralSrc.owned : def.owned,
        xp: clampInt(legacyUralSrc.xp, 0, MAX_SAFE_XP, def.xp),
        odometerKm: clampNum(legacyUralSrc.odometerKm, 0, 10_000_000, def.odometerKm),
      };
    }
    return mergeVehicle('ural4320');
  };

  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    activeVehicle: validVehicle,
    vehicles: {
      bicycle: mergeVehicle('bicycle'),
      oka: mergeVehicle('oka'),
      zaz968m: mergeVehicle('zaz968m'),
      zhiguli: mergeVehicle('zhiguli'),
      vaz2109: mergeVehicle('vaz2109'),
      vaz2104: mergeVehicle('vaz2104'),
      vaz2110: mergeVehicle('vaz2110'),
      gaz3110: mergeVehicle('gaz3110'),
      granta: mergeVehicle('granta'),
      vesta_sw: mergeVehicle('vesta_sw'),
      corolla: mergeVehicle('corolla'),
      mark2: mergeVehicle('mark2'),
      niva: mergeVehicle('niva'),
      niva_travel: mergeVehicle('niva_travel'),
      uaz469: mergeVehicle('uaz469'),
      patriot: mergeVehicle('patriot'),
      pickup: mergeVehicle('pickup'),
      buhanka: mergeVehicle('buhanka'),
      ural4320: mergeUral(),
      kamaz4310: mergeVehicle('kamaz4310'),
      sobol4x4: mergeVehicle('sobol4x4'),
      gazelle_next: mergeVehicle('gazelle_next'),
      transit: mergeVehicle('transit'),
      sprinter: mergeVehicle('sprinter'),
      gaz66: mergeVehicle('gaz66'),
      zil130: mergeVehicle('zil130'),
      gazon_next: mergeVehicle('gazon_next'),
      maz5440: mergeVehicle('maz5440'),
      kamaz5490: mergeVehicle('kamaz5490'),
      volvo_fh: mergeVehicle('volvo_fh'),
      scania_r: mergeVehicle('scania_r'),
      kraz255b: mergeVehicle('kraz255b'),
      maz537: mergeVehicle('maz537'),
    },
    economy: sanitizeEconomy(parsed.economy, fallback.economy),
    graphics: {
      ...presetBase,
      ...(gSrc ?? {}),
      drawDistance: clampInt(gSrc?.drawDistance, 150, 1200, presetBase.drawDistance),
      fpsLimit:
        typeof gSrc?.fpsLimit === 'number' && Number.isFinite(gSrc.fpsLimit)
          ? gSrc.fpsLimit <= 0
            ? 0
            : Math.max(15, Math.min(240, Math.round(gSrc.fpsLimit)))
          : 0,
    },
    physics: { ...fallback.physics, ...(parsed.physics ?? {}) },
    audio: { ...fallback.audio, ...(parsed.audio ?? {}) },
    hudMode:
      parsed.hudMode === 'minimal' || parsed.hudMode === 'cockpit'
        ? parsed.hudMode
        : 'full',
    mobileHud:
      parsed.mobileHud === 'on' || parsed.mobileHud === 'off'
        ? parsed.mobileHud
        : 'auto',
    timeOfDay:
      parsed.timeOfDay === 'morning' ||
      parsed.timeOfDay === 'day' ||
      parsed.timeOfDay === 'sunset' ||
      parsed.timeOfDay === 'blue_hour' ||
      parsed.timeOfDay === 'aurora' ||
      parsed.timeOfDay === 'night' ||
      parsed.timeOfDay === 'overcast'
        ? parsed.timeOfDay
        : 'sunset',
    weather:
      parsed.weather === 'clear' ||
      parsed.weather === 'snow' ||
      parsed.weather === 'blizzard' ||
      parsed.weather === 'fog' ||
      parsed.weather === 'diamond_dust'
        ? parsed.weather
        : 'snow',
    season:
      parsed.season === 'thaw' || parsed.season === 'autumn'
        ? parsed.season
        : 'winter',
    dynamicTime: parsed.dynamicTime === true,
    dynamicWeather: parsed.dynamicWeather === true,
    trailerAttached: parsed.trailerAttached === true,
    worldMode:
      parsed.worldMode === 'russia_corridor' || parsed.worldMode === 'polygon_taiga'
        ? parsed.worldMode
        : DEFAULT_WORLD_MODE,
    mpShowRadarNames: parsed.mpShowRadarNames === true,
  };
}

export function detectSoftwareWebGL(): { isSoftwareGl: boolean; gpuName: string } {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) {
      return { isSoftwareGl: true, gpuName: 'No WebGL' };
    }
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpuName = String(gl.getParameter(param) || 'WebGL GPU');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    const isSoftwareGl =
      /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpuName);
    return { isSoftwareGl, gpuName };
  } catch {
    return { isSoftwareGl: true, gpuName: 'Unknown GPU' };
  }
}

export function recommendInitialPreset(
  isSoftwareGl: boolean,
  gpuName: string
): Exclude<GraphicsPresetId, 'custom'> {
  if (isSoftwareGl) return 'ultra-low';
  if (/Intel.*(HD|UHD)\s*(3000|4000|4400|4600|520|530|620|630)|Vega\s*[36]/i.test(gpuName)) {
    return 'low';
  }
  if (/Intel.*(Iris|UHD)/i.test(gpuName)) {
    return 'medium';
  }
  return 'high';
}

export function loadSaveState(
  initialPreset: Exclude<GraphicsPresetId, 'custom'>
): SaveState {
  const fallback = createDefaultSave(initialPreset);
  try {
    // По требованию пользователя старые сейвы (v1/v2/v3) обнуляются при переходе на экономику v4.
    for (const legacyKey of LEGACY_KEYS) {
      window.localStorage.removeItem(legacyKey);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      persistSaveState(fallback);
      return fallback;
    }
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || (parsed as Partial<SaveState>).schemaVersion !== SAVE_SCHEMA_VERSION) {
      persistSaveState(fallback);
      return fallback;
    }
    const state = sanitizeSaveObject(parsed, initialPreset);
    persistSaveState(state);
    return state;
  } catch {
    return fallback;
  }
}

export function persistSaveState(state: SaveState): boolean {
  try {
    const payload: SaveState = {
      ...state,
      schemaVersion: SAVE_SCHEMA_VERSION,
    };
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function exportSaveJson(state: SaveState): string {
  return JSON.stringify(
    {
      ...state,
      schemaVersion: SAVE_SCHEMA_VERSION,
    },
    null,
    2
  );
}

export function importSaveJson(
  rawJson: string,
  initialPreset: Exclude<GraphicsPresetId, 'custom'>
): { ok: true; state: SaveState } | { ok: false; error: string } {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: 'Пустая строка JSON' };
  }
  if (trimmed.length > 512 * 1024) {
    return { ok: false, error: 'Слишком большой файл (> 512 КБ)' };
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Некорректный синтаксис JSON' };
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Ожидается объект сохранения' };
  }
  const state = sanitizeSaveObject(parsed, initialPreset);
  const ok = persistSaveState(state);
  if (!ok) {
    return { ok: false, error: 'Не удалось записать в localStorage' };
  }
  return { ok: true, state };
}

export function getStorageUsageBytes(): number {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return 0;
    return new Blob([raw]).size;
  } catch {
    return 0;
  }
}

