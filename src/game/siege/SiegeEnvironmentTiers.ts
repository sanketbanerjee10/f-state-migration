import {
  SIEGE_ENVIRONMENT_UNDERSTORY_MODELS,
  type SiegeEnvironmentPlacement,
} from './SiegeEnvironment';

export type SiegeEnvironmentTier = 'low' | 'medium' | 'high';

export interface SiegeEnvironmentTierSettings {
  readonly nearTreeKeepFraction: number;
  readonly outerTreeKeepFraction: number;
  readonly understoryKeepFraction: number;
  readonly treeViewDistance: number;
  readonly understoryDistance: number;
  readonly pixelRatioCap: number;
}

export const SIEGE_ENVIRONMENT_TIER_SETTINGS: Readonly<
  Record<SiegeEnvironmentTier, SiegeEnvironmentTierSettings>
> = {
  low: {
    nearTreeKeepFraction: 2 / 5,
    outerTreeKeepFraction: 1 / 6,
    understoryKeepFraction: 2 / 12,
    treeViewDistance: 350,
    understoryDistance: 60,
    pixelRatioCap: 1,
  },
  medium: {
    nearTreeKeepFraction: 3 / 5,
    outerTreeKeepFraction: 3 / 6,
    understoryKeepFraction: 4 / 12,
    treeViewDistance: 500,
    understoryDistance: 100,
    pixelRatioCap: 1.5,
  },
  high: {
    nearTreeKeepFraction: 4 / 5,
    outerTreeKeepFraction: 5 / 6,
    understoryKeepFraction: 8 / 12,
    treeViewDistance: 650,
    understoryDistance: 140,
    pixelRatioCap: 2,
  },
};

const UINT32_RANGE = 0x1_0000_0000;
const ROAD_EDGE_CLEARANCE = 4;
const NEAR_BAND_WIDTH = 32;
const MID_FOREST_LOD1_WIDTH = 48;

function hashPlacement(model: string, x: number, z: number): number {
  const key = `${model}:${x}:${z}`;
  let hash = 2166136261;
  for (let index = 0; index < key.length; index += 1) {
    hash ^= key.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function getSiegeEnvironmentTier(value: string | null): SiegeEnvironmentTier {
  return value === 'low' || value === 'high' ? value : 'medium';
}

export function isSiegeEnvironmentUnderstoryModel(model: string): boolean {
  return SIEGE_ENVIRONMENT_UNDERSTORY_MODELS.has(model);
}

export type SiegeEnvironmentLod = 'lod0' | 'lod1' | 'impostor';

export function getSiegeEnvironmentLod(
  forwardDistance: number,
  lateralDistance: number,
  tier: SiegeEnvironmentTier,
  isUnderstory: boolean,
  roadWidth = 24,
): SiegeEnvironmentLod | null {
  const settings = SIEGE_ENVIRONMENT_TIER_SETTINGS[tier];
  if (!Number.isFinite(forwardDistance) || forwardDistance < 0 ||
      !Number.isFinite(lateralDistance)) return null;
  if (isUnderstory) {
    return forwardDistance <= settings.understoryDistance ? 'lod0' : null;
  }
  if (forwardDistance > settings.treeViewDistance) return null;
  const nearRoadLimit = roadWidth / 2 + ROAD_EDGE_CLEARANCE + NEAR_BAND_WIDTH;
  const distanceFromRoad = Math.abs(lateralDistance);
  if (distanceFromRoad <= nearRoadLimit) return 'lod0';
  if (distanceFromRoad <= nearRoadLimit + MID_FOREST_LOD1_WIDTH) return 'lod1';
  return 'impostor';
}

export function filterForTier(
  placements: readonly SiegeEnvironmentPlacement[],
  tier: SiegeEnvironmentTier,
  roadWidth: number,
): readonly SiegeEnvironmentPlacement[] {
  if (!Number.isFinite(roadWidth) || roadWidth <= 0) {
    throw new RangeError('Siege environment road width must be positive.');
  }

  const settings = SIEGE_ENVIRONMENT_TIER_SETTINGS[tier];
  const nearBandLimit = roadWidth / 2 + ROAD_EDGE_CLEARANCE + NEAR_BAND_WIDTH;
  return placements.filter((placement) => {
    const isUnderstory = isSiegeEnvironmentUnderstoryModel(placement.model);
    const keepFraction = isUnderstory
      ? settings.understoryKeepFraction
      : Math.abs(placement.x) < nearBandLimit
        ? settings.nearTreeKeepFraction
        : settings.outerTreeKeepFraction;
    return hashPlacement(placement.model, placement.x, placement.z) <
      keepFraction * UINT32_RANGE;
  });
}
