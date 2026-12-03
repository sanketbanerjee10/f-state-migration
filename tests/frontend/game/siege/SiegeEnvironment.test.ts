import { describe, expect, it } from 'vitest';
import { createSiegeEnvironmentLayout } from '../../../../src/game/siege/SiegeEnvironment';

describe('Siege environment layout', () => {
  it('creates a stable layout for the same level and theme', () => {
    const first = createSiegeEnvironmentLayout(
      'easy-01',
      'military_outpost',
      8000,
      18,
      'test-seed',
    );
    const retry = createSiegeEnvironmentLayout(
      'easy-01',
      'military_outpost',
      8000,
      18,
      'test-seed',
    );

    expect(retry).toEqual(first);
  });

  it('changes the prop layout between runs of the same level', () => {
    const first = createSiegeEnvironmentLayout(
      'easy-01',
      'industrial_complex',
      8000,
      18,
      'run-one',
    );
    const second = createSiegeEnvironmentLayout(
      'easy-01',
      'industrial_complex',
      8000,
      18,
      'run-two',
    );

    expect(second).not.toEqual(first);
  });

  it('varies placements between levels sharing a theme', () => {
    const first = createSiegeEnvironmentLayout('easy-01', 'military_outpost', 8000, 18);
    const second = createSiegeEnvironmentLayout('easy-02', 'military_outpost', 8000, 18);

    expect(second).not.toEqual(first);
  });

  it.each(['unrecognized_theme', 'constructor'])(
    'does not add outdoor assets for %s',
    (theme) => {
      expect(createSiegeEnvironmentLayout('level-01', theme, 8000, 18)).toEqual([]);
    },
  );

  it('fills the Impossible bunker theme with trees and understory', () => {
    const placements = createSiegeEnvironmentLayout(
      'impossible-01',
      'underground_bunker',
      1000,
      24,
      'impossible-run',
    );
    const models = new Set(placements.map(({ model }) => model));
    const trees = placements.filter(({ height }) => height >= 6);

    expect(trees.length).toBeGreaterThan(1000);
    expect(models.has('wildflower')).toBe(true);
    expect(models.has('lineside-shrub')).toBe(true);
  });

  it('keeps props outside the road and within the battlefield length', () => {
    const placements = createSiegeEnvironmentLayout(
      'contaminated-01',
      'contaminated_zone',
      8000,
      18,
      'roadside-bounds',
      38,
    );

    expect(placements.length).toBeGreaterThan(100);
    expect(placements.every(({ x, z }) => (
      Math.abs(x) >= 13 &&
      Math.abs(x) <= 38 &&
      z >= 8 &&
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

    expect(placements.length).toBeGreaterThan(3000);
    expect(new Set(placements.map(({ model }) => model)).size).toBe(14);
  });

  it('puts prominent scenery in view near the start of industrial levels', () => {
    const placements = createSiegeEnvironmentLayout(
      'easy-01',
      'industrial_complex',
      8000,
      24,
    );
    const nearbyTallProps = placements.filter(({ height, z }) => height >= 5 && z <= 400);
    const nearbyProps = placements.filter(({ z }) => z <= 400);
    const farTreeModels = new Set([
      'lineside-pine',
      'birch-tree',
      'arborvitae-conifer',
      'lineside-oak',
    ]);
    const farProps = placements.filter(({ x }) => Math.abs(x) > 48);

    expect(nearbyTallProps.length).toBeGreaterThan(10);
    expect(nearbyProps.length).toBeGreaterThan(1800);
    expect(Math.max(...placements.map(({ x }) => Math.abs(x)))).toBeGreaterThan(150);
    expect(farProps.length).toBeGreaterThan(100);
    expect(farProps.every(({ model }) => farTreeModels.has(model))).toBe(true);
  });

  it('uses the full set of supplied environment models across forest themes', () => {
    const models = new Set(
      ['military_outpost', 'urban_ruins', 'industrial_complex', 'contaminated_zone']
        .flatMap((theme) => createSiegeEnvironmentLayout(
          'asset-check',
          theme,
          8000,
          24,
          'asset-check',
        ).map(({ model }) => model)),
    );

    expect(models.size).toBe(18);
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
