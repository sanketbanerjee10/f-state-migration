import { GAME_VIEWPORT } from '../../core/GameConfig';

export const THREE_ARENA_CONFIG = {
  version: '0.187.0',
  maxPixelRatio: 1.5,
  fieldOfViewDegrees: 35,
  cameraPitchDegreesFromHorizontal: 60,
  arenaWidth: GAME_VIEWPORT.width,
  arenaHeight: GAME_VIEWPORT.height,
  gunHeight: 18,
  nearClip: 1,
  farClip: 3000,
  cameraFitMargin: 1.08,
} as const;
