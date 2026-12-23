import { createDefaultSave, GRAPHICS_PRESETS } from './constants';
import type { GraphicsPresetId, SaveState, VehicleId } from './types';

const STORAGE_KEY = 'taiga_drive_save_v2';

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
    const raw =
      window.localStorage.getItem(STORAGE_KEY) ||
      window.localStorage.getItem('taiga_drive_save_v1');
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<SaveState>;
    if (!parsed || typeof parsed !== 'object') return fallback;

    const mergeVehicle = (id: VehicleId) => {
      const def = fallback.vehicles[id];
      const src = parsed.vehicles?.[id];
      if (!src) return def;
      return {
        color: typeof src.color === 'string' ? src.color : def.color,
        upgrades: { ...def.upgrades, ...(src.upgrades ?? {}) },
        damage: { ...def.damage, ...(src.damage ?? {}) },
        fuel: typeof src.fuel === 'number' && Number.isFinite(src.fuel) ? src.fuel : def.fuel,
        jerrycans:
          typeof src.jerrycans === 'number' && Number.isFinite(src.jerrycans)
            ? Math.max(0, Math.min(4, Math.round(src.jerrycans)))
            : def.jerrycans,
        snowCoat: typeof src.snowCoat === 'number' ? Math.max(0, Math.min(1, src.snowCoat)) : def.snowCoat,
        dents: Array.isArray(src.dents) ? src.dents.slice(0, 40) : [],
      };
    };

    const gSrc = parsed.graphics;
    const presetBase =
      gSrc && gSrc.preset && gSrc.preset !== 'custom' && GRAPHICS_PRESETS[gSrc.preset]
        ? GRAPHICS_PRESETS[gSrc.preset]
        : fallback.graphics;

    const validVehicle: VehicleId =
      parsed.activeVehicle === 'zhiguli' ||
      parsed.activeVehicle === 'uaz469' ||
      parsed.activeVehicle === 'buhanka' ||
      parsed.activeVehicle === 'zil131' ||
      parsed.activeVehicle === 'kamaz4310'
        ? parsed.activeVehicle
        : 'niva';

    return {
      money: 0,
      completedDeliveries: 0,
      activeVehicle: validVehicle,
      vehicles: {
        niva: mergeVehicle('niva'),
        zhiguli: mergeVehicle('zhiguli'),
        uaz469: mergeVehicle('uaz469'),
        buhanka: mergeVehicle('buhanka'),
        zil131: mergeVehicle('zil131'),
        kamaz4310: mergeVehicle('kamaz4310'),
      },
      graphics: {
        ...presetBase,
        ...(gSrc ?? {}),
        drawDistance:
          typeof gSrc?.drawDistance === 'number' && Number.isFinite(gSrc.drawDistance)
            ? Math.max(150, Math.min(1200, Math.round(gSrc.drawDistance)))
            : presetBase.drawDistance,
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
    };
  } catch {
    return fallback;
  }
}

export function persistSaveState(state: SaveState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore quota / sandbox errors
  }
}
