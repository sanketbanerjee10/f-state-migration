import { describe, expect, it } from 'vitest';
import { ARENA_THEME_CYCLE } from '@/game/arena/ArenaSystem';
import {
  getThreeObstacleVisualDimensions,
  THREE_ARENA_THEME_VISUALS,
} from '@/game/rendering/three/ThreeArenaMapVisuals';

describe('Three arena map visuals', () => {
  it('provides a distinct floor palette for all five arena themes', () => {
    expect(Object.keys(THREE_ARENA_THEME_VISUALS)).toEqual(
      ARENA_THEME_CYCLE.map(({ id }) => id),
    );
    expect(new Set(Object.values(THREE_ARENA_THEME_VISUALS).map(({ floor }) => floor)).size).toBe(5);
  });

  it('preserves collision width and depth while using low-profile visual heights', () => {
    expect(getThreeObstacleVisualDimensions('crate', 62, 74)).toEqual({
      width: 62,
      depth: 74,
      height: 26,
    });
    expect(getThreeObstacleVisualDimensions('barricade', 92, 24)).toEqual({
      width: 92,
      depth: 24,
      height: 18,
    });
    expect(getThreeObstacleVisualDimensions('cover', 36, 22).height).toBe(12);
  });
});
