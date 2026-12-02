import { describe, expect, it } from 'vitest';
import {
  segmentBoxHitFraction3D,
  segmentCylinderHitFraction3D,
} from '@/game/core/ArenaCollision3D';

describe('3D arena collision geometry', () => {
  it('uses the rotated box footprint when sweeping a projectile', () => {
    const fraction = segmentBoxHitFraction3D(
      { x: -20, y: 5, z: 0 },
      { x: 20, y: 5, z: 0 },
      {
        centerX: 0,
        centerZ: 0,
        width: 20,
        depth: 2,
        height: 10,
        rotationY: Math.PI / 2,
      },
    );

    expect(fraction).toBeCloseTo(0.475);
  });

  it('requires a swept projectile to overlap the cylinder height', () => {
    const cylinder = {
      centerX: 0,
      centerZ: 0,
      radius: 5,
      height: 10,
    };

    expect(segmentCylinderHitFraction3D(
      { x: -10, y: 9, z: 0 },
      { x: 10, y: 9, z: 0 },
      cylinder,
    )).toBeDefined();
    expect(segmentCylinderHitFraction3D(
      { x: -10, y: 14, z: 0 },
      { x: 10, y: 14, z: 0 },
      cylinder,
    )).toBeUndefined();
  });
});
