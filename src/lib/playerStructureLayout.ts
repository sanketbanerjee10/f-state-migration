import type { Point } from './interactiveMapData';

export const PLAYER_AVATAR_SIZE = 90;
export const PLAYER_AVATAR_RIGHT_OFFSET = 110;
export const PLAYER_AVATAR_RISE_PX = 10;
export const PLAYER_HQ_HIGHLIGHT_DURATION_MS = 10_000;
export const PLAYER_HQ_POSITION_TRANSITION_DURATION_MS = 1_000;

export interface PlayerHqPositionTransition {
  fromPositions: ReadonlyMap<string, Point>;
  startedAt: number;
}

export function getPlayerHqDisplayPosition(
  city: Pick<Point, 'x' | 'y'> & { id: string },
  transition: PlayerHqPositionTransition | null | undefined,
  now: number,
): Point {
  const from = city.id.startsWith('player-structure-')
    ? transition?.fromPositions.get(city.id)
    : undefined;
  if (!from || !transition) return { x: city.x, y: city.y };

  const progress = Math.min(
    1,
    Math.max(0, (now - transition.startedAt) / PLAYER_HQ_POSITION_TRANSITION_DURATION_MS),
  );
  const easedProgress = progress * progress * (3 - 2 * progress);
  return {
    x: from.x + (city.x - from.x) * easedProgress,
    y: from.y + (city.y - from.y) * easedProgress,
  };
}
