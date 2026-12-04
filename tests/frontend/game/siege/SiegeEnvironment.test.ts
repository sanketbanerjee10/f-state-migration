import { describe, expect, it } from 'vitest';
import {
  createSiegeEnvironmentLayout,
  SIEGE_ENVIRONMENT_TREE_MODELS,
  SIEGE_ENVIRONMENT_UNDERSTORY_MODELS,
} from '../../../../src/game/siege/SiegeEnvironment';
import {
  filterForTier,
  getSiegeEnvironmentLod,
  getSiegeEnvironmentTier,
  isSiegeEnvironmentUnderstoryModel,
  SIEGE_ENVIRONMENT_TIER_SETTINGS,
} from '../../../../src/game/siege/SiegeEnvironmentTiers';

describe('Siege environment layout', () => {
  it('reduces high-resolution roadside trees by 20% at every quality tier', () => {
    const newKeepFractions = [
      SIEGE_ENVIRONMENT_TIER_SETTINGS.low.nearTreeKeepFraction,
      SIEGE_ENVIRONMENT_TIER_SETTINGS.medium.nearTreeKeepFraction,
      SIEGE_ENVIRONMENT_TIER_SETTINGS.high.nearTreeKeepFraction,
    ];

    [0.5, 0.75, 1].forEach((previousKeepFraction, index) => {
      expect(newKeepFractions[index] / previousKeepFraction).toBeCloseTo(0.8);
    });
  });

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
    expect(new Set(placements.map(({ model }) => model)).size).toBe(16);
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
    expect(nearbyProps.length).toBeGreaterThan(1440);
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

  it('uses detailed pine and cedar assets beside the road in forest themes', () => {
    const detailedTreeModels = new Set(['black-pine-01', 'cedar-sugi-01']);
    for (const theme of [
      'military_outpost',
      'urban_ruins',
      'industrial_complex',
      'underground_bunker',
    ]) {
      const placements = createSiegeEnvironmentLayout(
        'near-road-detail',
        theme,
        8000,
        24,
        'near-road-detail',
      );
      expect(placements.some(({ model, x }) =>
        detailedTreeModels.has(model) && Math.abs(x) <= 48,
      )).toBe(true);
    }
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

  it('filters tiers deterministically and keeps lower tiers nested', () => {
    const placements = createSiegeEnvironmentLayout(
      'industrial-01',
      'industrial_complex',
      8000,
      24,
      'tier-seed',
      120,
    );
    const low = filterForTier(placements, 'low', 24);
    const medium = filterForTier(placements, 'medium', 24);
    const high = filterForTier(placements, 'high', 24);
    const keys = (items: typeof placements) => new Set(
      items.map(({ model, x, z }) => `${model}:${x}:${z}`),
    );
    const lowKeys = keys(low);
    const mediumKeys = keys(medium);
    const highKeys = keys(high);

    expect(filterForTier(placements, 'medium', 24)).toEqual(medium);
    expect([...lowKeys].every((key) => mediumKeys.has(key))).toBe(true);
    expect([...mediumKeys].every((key) => highKeys.has(key))).toBe(true);
    expect(low.length).toBeLessThan(medium.length);
    expect(medium.length).toBeLessThan(high.length);
  });

  it('keeps tiered props outside the road and distinguishes understory by model', () => {
    const placements = createSiegeEnvironmentLayout(
      'industrial-01',
      'industrial_complex',
      8000,
      24,
      'tier-clearance',
      120,
    );
    const filtered = filterForTier(placements, 'medium', 24);

    expect(filtered.length).toBeGreaterThan(0);
    expect(filtered.every(({ x }) => Math.abs(x) >= 16)).toBe(true);
    expect(filtered.some(({ model }) => isSiegeEnvironmentUnderstoryModel(model))).toBe(true);
    expect(filtered.some(({ model }) => !isSiegeEnvironmentUnderstoryModel(model))).toBe(true);
  });

  it('keeps tree and understory model IDs disjoint for tier classification', () => {
    expect(
      [...SIEGE_ENVIRONMENT_TREE_MODELS].some((model) =>
        SIEGE_ENVIRONMENT_UNDERSTORY_MODELS.has(model),
      ),
    ).toBe(false);
  });

  it('defaults invalid tier query values to medium', () => {
    expect(getSiegeEnvironmentTier('low')).toBe('low');
    expect(getSiegeEnvironmentTier('high')).toBe('high');
    expect(getSiegeEnvironmentTier(null)).toBe('medium');
    expect(getSiegeEnvironmentTier('unsupported')).toBe('medium');
  });

  it('uses stable road-distance LOD bands and tier-specific forward visibility', () => {
    expect(getSiegeEnvironmentLod(30, 48, 'low', false)).toBe('lod0');
    expect(getSiegeEnvironmentLod(30, 49, 'low', false)).toBe('lod1');
    expect(getSiegeEnvironmentLod(30, 97, 'low', false)).toBe('impostor');
    expect(getSiegeEnvironmentLod(350, 48, 'low', false)).toBe('lod0');
    expect(getSiegeEnvironmentLod(351, 48, 'low', false)).toBeNull();

    expect(getSiegeEnvironmentLod(50, 48, 'medium', false)).toBe('lod0');
    expect(getSiegeEnvironmentLod(500, 49, 'medium', false)).toBe('lod1');
    expect(getSiegeEnvironmentLod(500, 96, 'medium', false)).toBe('lod1');
    expect(getSiegeEnvironmentLod(500, 97, 'medium', false)).toBe('impostor');
    expect(getSiegeEnvironmentLod(501, 48, 'medium', false)).toBeNull();

    expect(getSiegeEnvironmentLod(650, 48, 'high', false)).toBe('lod0');
    expect(getSiegeEnvironmentLod(651, 48, 'high', false)).toBeNull();
    expect(getSiegeEnvironmentLod(141, 24, 'medium', true)).toBeNull();
    expect(getSiegeEnvironmentLod(100, 24, 'medium', true)).toBe('lod0');
  });

  it('does not change a tree LOD as it approaches along the road', () => {
    expect(getSiegeEnvironmentLod(450, 30, 'medium', false))
      .toBe(getSiegeEnvironmentLod(30, 30, 'medium', false));
    expect(getSiegeEnvironmentLod(450, 72, 'medium', false))
      .toBe(getSiegeEnvironmentLod(30, 72, 'medium', false));
    expect(getSiegeEnvironmentLod(450, 180, 'medium', false))
      .toBe(getSiegeEnvironmentLod(30, 180, 'medium', false));
  });

  it('keeps every tier within the preallocated per-model capacity for each theme', () => {
    const themes = [
      'military_outpost',
      'urban_ruins',
      'industrial_complex',
      'underground_bunker',
      'contaminated_zone',
    ];
    for (const theme of themes) {
      const placements = createSiegeEnvironmentLayout(
        'pool-capacity',
        theme,
        8000,
        24,
        'pool-capacity',
        320,
      );
      const capacities = new Map<string, number>();
      for (const { model } of placements) {
        capacities.set(model, (capacities.get(model) ?? 0) + 1);
      }

      for (const tier of ['low', 'medium', 'high'] as const) {
        const tierCounts = new Map<string, number>();
        for (const { model } of filterForTier(placements, tier, 24)) {
          tierCounts.set(model, (tierCounts.get(model) ?? 0) + 1);
        }
        for (const [model, count] of tierCounts) {
          expect(count).toBeLessThanOrEqual(capacities.get(model) ?? 0);
        }
      }
    }
  });
});
