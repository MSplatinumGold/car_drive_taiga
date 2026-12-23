import type { RoadEventData, SurfaceType } from './types';
import type { StaticCollider } from './worldData';
import type { WorldModeId } from './worldSchema';

// Единый контракт мира для физики, снежных эффектов и движка.
// Реализуется как старым полигоном (TaigaWorldData), так и чанковым коридором (CorridorWorld).
export interface WorldRuntime {
  readonly mode: WorldModeId;
  readonly isCorridor: boolean;
  readonly roadPolylines: Array<Array<{ x: number; z: number }>>;
  readonly roadEvents: RoadEventData[];
  treeDensityLimit: number;
  rockDensityLimit: number;
  readonly trees: { readonly length: number };
  readonly rocks: { readonly length: number };
  readonly colliders: { readonly length: number };
  sampleHeight(x: number, z: number): number;
  sampleNormal(x: number, z: number, out: { x: number; y: number; z: number }): void;
  sampleSurface(x: number, z: number): {
    surface: SurfaceType;
    snowDepth: number;
    roadDist: number;
  };
  queryColliders(
    x: number,
    z: number,
    queryRadius: number,
    out: StaticCollider[]
  ): StaticCollider[];
  getRoadEventAt(x: number, z: number): RoadEventData | null;
  setActiveForestDensity(density: number): void;
  clampBounds(pos: { x: number; z: number }, vel: { x: number; z: number }): void;
  getDefaultSpawn(): { x: number; z: number; headingRad: number };
}
