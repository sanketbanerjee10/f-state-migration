import { describe, expect, it } from 'vitest';
import { getImpossibleGateSpawnInterval } from '../../../../src/game/siege/SiegeEndless';

describe('Impossible section pacing', () => {
  it('uses a bounded gate pacing curve without making section length fixed', () => {
    expect(getImpossibleGateSpawnInterval(2.125, 0)).toBe(2.125);
    expect(getImpossibleGateSpawnInterval(2.125, 8)).toBeCloseTo(2.029375);
    expect(getImpossibleGateSpawnInterval(2.125, 1000)).toBe(0.65);
  });
});
