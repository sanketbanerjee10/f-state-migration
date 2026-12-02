import { describe, expect, it } from 'vitest';
import { createSiegeEnvironmentLayout } from '../../../../src/game/siege/SiegeEnvironment';

describe('Siege environment layout', () => {
  it('creates a stable layout for the same level and theme', () => {
    const first = createSiegeEnvironmentLayout('easy-01', 'military_outpost', 8000, 18);
    const retry = createSiegeEnvironmentLayout('easy-01', 'military_outpost', 8000, 18);

    expect(retry).toEqual(first);
  });

  it('varies placements between levels sharing a theme', () => {
    const first = createSiegeEnvironmentLayout('easy-01', 'military_outpost', 8000, 18);
    const second = createSiegeEnvironmentLayout('easy-02', 'military_outpost', 8000, 18);

    expect(second).not.toEqual(first);
  });

  it.each(['underground_bunker', 'unrecognized_theme', 'constructor'])(
    'does not add outdoor assets for %s',
    (theme) => {
      expect(createSiegeEnvironmentLayout('level-01', theme, 8000, 18)).toEqual([]);
    },
  );

  it('keeps props outside the road and within the battlefield length', () => {
    const placements = createSiegeEnvironmentLayout(
      'contaminated-01',
      'contaminated_zone',
      8000,
      18,
    );

    expect(placements.length).toBeGreaterThan(100);
    expect(placements.every(({ x, z }) => (
      Math.abs(x) >= 16 &&
      Math.abs(x) <= 33 &&
      z >= 16 &&
      z <= 7988
    ))).toBe(true);
    expect(new Set(placements.map(({ model }) => model)).size).toBeGreaterThan(1);
  });

  it('places props densely enough to populate the full roadside', () => {
    const placements = createSiegeEnvironmentLayout(
      'industrial-01',
      'industrial_complex',
      8000,
      18,
    );

    expect(placements.length).toBeGreaterThan(400);
    expect(new Set(placements.map(({ model }) => model)).size).toBe(5);
  });

  it('rejects invalid battlefield dimensions for enabled themes', () => {
    expect(() => createSiegeEnvironmentLayout(
      'level-01',
      'military_outpost',
      24,
      18,
    )).toThrow(RangeError);
    expect(() => createSiegeEnvironmentLayout(
      'level-01',
      'military_outpost',
      8000,
      0,
    )).toThrow(RangeError);
  });
});
