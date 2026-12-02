import { describe, expect, it } from 'vitest';
import {
  createThreeImpactGeometry,
  getThreeImpactPulseScale,
  THREE_IMPACT_EFFECT_RADIUS,
} from '@/game/rendering/three/ThreeArenaRenderer';

describe('Three arena impact effects', () => {
  it('uses a compact volumetric collision flash', () => {
    expect(THREE_IMPACT_EFFECT_RADIUS * 2).toBeLessThan(8);
    const geometry = createThreeImpactGeometry();
    geometry.computeBoundingBox();
    const bounds = geometry.boundingBox;
    expect(bounds).not.toBeNull();
    if (!bounds) throw new Error('Impact geometry should have bounds');
    expect(bounds.max.z - bounds.min.z).toBeGreaterThan(0);
    expect(getThreeImpactPulseScale(0.5)).toBeCloseTo(1);
    geometry.dispose();
  });

  it('pulses in and out over its lifetime and clamps progress', () => {
    expect(getThreeImpactPulseScale(0)).toBeCloseTo(0);
    expect(getThreeImpactPulseScale(1)).toBeCloseTo(0);
    expect(getThreeImpactPulseScale(-1)).toBeCloseTo(0);
    expect(getThreeImpactPulseScale(2)).toBeCloseTo(0);
  });
});
