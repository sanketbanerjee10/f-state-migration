import { THREE_ARENA_CONFIG } from './ThreeArenaConfig';

export const THREE_STRESS_CONFIG = {
  version: THREE_ARENA_CONFIG.version,
  enemyCount: 500,
  projectileCount: 500,
  maxPixelRatio: THREE_ARENA_CONFIG.maxPixelRatio,
  fieldOfViewDegrees: THREE_ARENA_CONFIG.fieldOfViewDegrees,
  cameraPitchDegreesFromHorizontal: THREE_ARENA_CONFIG.cameraPitchDegreesFromHorizontal,
  arenaWidth: THREE_ARENA_CONFIG.arenaWidth,
  arenaHeight: THREE_ARENA_CONFIG.arenaHeight,
  movementBoundsPadding: 20,
  statsPublishIntervalMs: 500,
} as const;
