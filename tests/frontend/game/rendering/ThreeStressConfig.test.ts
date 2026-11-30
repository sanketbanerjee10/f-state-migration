import { describe, expect, it } from 'vitest';
import { THREE_STRESS_CONFIG } from '@/game/rendering/three/ThreeStressConfig';

describe('ThreeStressConfig', () => {
  it('uses the pinned prototype counts and pixel budget', () => {
    expect(THREE_STRESS_CONFIG.version).toBe('0.187.0');
    expect(THREE_STRESS_CONFIG.enemyCount).toBe(500);
    expect(THREE_STRESS_CONFIG.projectileCount).toBe(500);
    expect(THREE_STRESS_CONFIG.maxPixelRatio).toBe(1.5);
  });

  it('matches the existing logical arena dimensions', () => {
    expect(THREE_STRESS_CONFIG.arenaWidth).toBe(960);
    expect(THREE_STRESS_CONFIG.arenaHeight).toBe(540);
  });
});
