import { describe, expect, it } from 'vitest';
import { SiegeEnvironmentQuality } from '../../../../src/game/siege/SiegeEnvironmentQuality';

function recordWindow(
  quality: SiegeEnvironmentQuality,
  startAt: number,
  frameMs: number,
): number {
  let tier = quality.currentTier;
  for (let now = startAt; now <= startAt + 2000; now += 100) {
    tier = quality.recordFrame(frameMs, now);
  }
  return tier;
}

describe('Siege automatic environment quality', () => {
  it('downgrades immediately after a severe render stall but honors manual tiers', () => {
    const automatic = new SiegeEnvironmentQuality('medium', null);
    expect(automatic.recordFrame(100, 0)).toBe('low');

    const manual = new SiegeEnvironmentQuality('high', 'high');
    expect(manual.recordFrame(500, 0)).toBe('high');
  });

  it('steps down after two slow windows and honors manual choices', () => {
    const automatic = new SiegeEnvironmentQuality('medium', null);
    for (let now = 0; now <= 3000; now += 100) automatic.recordFrame(50, now);
    expect(recordWindow(automatic, 3100, 50)).toBe('medium');
    expect(recordWindow(automatic, 5200, 50)).toBe('low');

    const manual = new SiegeEnvironmentQuality('high', 'high');
    for (let now = 0; now <= 30_000; now += 100) manual.recordFrame(80, now);
    expect(manual.currentTier).toBe('high');
    expect(manual.isManual).toBe(true);
  });

  it('only attempts an upgrade after sustained good frame times', () => {
    const quality = new SiegeEnvironmentQuality('low', null);
    for (let now = 0; now <= 3000; now += 100) quality.recordFrame(20, now);
    for (let now = 3100; now <= 24_900; now += 100) quality.recordFrame(20, now);
    expect(quality.currentTier).toBe('low');
    quality.recordFrame(20, 25_000);
    expect(quality.currentTier).toBe('medium');
  });

  it('reverts a failed upgrade and does not oscillate on one good window', () => {
    const quality = new SiegeEnvironmentQuality('low', null);
    for (let now = 0; now <= 3000; now += 100) quality.recordFrame(20, now);
    for (let now = 3100; now <= 24_900; now += 100) quality.recordFrame(20, now);
    quality.recordFrame(20, 25_000);
    expect(quality.currentTier).toBe('medium');

    for (let now = 25_100; now <= 27_000; now += 100) {
      quality.recordFrame(25, now);
    }
    expect(quality.currentTier).toBe('low');

    for (let now = 27_100; now <= 28_900; now += 100) {
      quality.recordFrame(20, now);
    }
    expect(quality.currentTier).toBe('low');
  });
});
