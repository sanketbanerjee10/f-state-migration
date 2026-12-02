import { describe, expect, it } from 'vitest';
import {
  getThreeFacingRotation,
  getThreeZombieFacingRotation,
  simulationToWorld,
  worldToSimulation,
} from '@/game/rendering/three/ThreeArenaCoordinates';

describe('Three arena coordinates', () => {
  it('round-trips simulation coordinates at several arena positions', () => {
    const arena = { width: 960, height: 540 };
    for (const [x, y] of [[0, 0], [480, 270], [960, 540], [123, 456]]) {
      const world = simulationToWorld(x, y, arena);
      expect(worldToSimulation(world.x, world.z, arena)).toEqual({ x, y });
    }
  });

  it('uses opposite Y rotation for the same simulation angle', () => {
    expect(getThreeFacingRotation(0)).toBe(-0);
    expect(getThreeFacingRotation(Math.PI / 2)).toBeCloseTo(-Math.PI / 2);
  });

  it('points the zombie model forward along its simulation facing angle', () => {
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const rotation = getThreeZombieFacingRotation(angle);
      expect(Math.sin(rotation)).toBeCloseTo(Math.cos(angle));
      expect(Math.cos(rotation)).toBeCloseTo(Math.sin(angle));
    }
  });
});
