import { describe, expect, it } from 'vitest';
import {
  getThirdPersonLookTarget,
  getThirdPersonMuzzlePosition,
  getThirdPersonCameraDistances,
  getThirdPersonRelativeMovement,
  normalizeThirdPersonYaw,
} from '@/game/rendering/three/ThirdPersonCameraConfig';

describe('third-person camera config', () => {
  it('defines the requested shoulder-camera distances', () => {
    const distances = getThirdPersonCameraDistances();
    expect(distances.distance).toBe(176);
    expect(distances.height).toBeCloseTo(96.8);
    expect(distances.shoulder).toBe(0);
  });

  it('normalizes yaw across every boundary', () => {
    expect(normalizeThirdPersonYaw(Math.PI * 3)).toBeCloseTo(-Math.PI);
    expect(normalizeThirdPersonYaw(-Math.PI * 3)).toBeCloseTo(-Math.PI);
  });

  it('maps forward and strafe input into camera-relative world movement', () => {
    expect(getThirdPersonRelativeMovement(0, 1, 0)).toEqual({ x: 1, y: 0 });
    expect(getThirdPersonRelativeMovement(0, 0, 1)).toEqual({ x: 0, y: 1 });
    const quarterTurn = getThirdPersonRelativeMovement(Math.PI / 2, 1, 0);
    expect(quarterTurn.x).toBeCloseTo(0);
    expect(quarterTurn.y).toBeCloseTo(1);
  });

  it('uses the same yaw for look target and muzzle position', () => {
    const yaw = Math.PI / 4;
    const look = getThirdPersonLookTarget(480, 270, yaw);
    const muzzle = getThirdPersonMuzzlePosition(480, 270, yaw);
    expect(look.x - 480).toBeGreaterThan(0);
    expect(look.z - 270).toBeGreaterThan(0);
    expect(muzzle.x - 480).toBeCloseTo(12.0208, 3);
    expect(muzzle.z - 270).toBeCloseTo(12.0208, 3);
  });

  it('uses no shoulder offset for a centered camera', () => {
    expect(getThirdPersonCameraDistances().shoulder).toBe(0);
  });
});
