import { describe, expect, it } from 'vitest';
import { createSiegeEnvironmentLayout } from '../../../../src/game/siege/SiegeEnvironment';
import {
  filterForTier,
  getSiegeEnvironmentLod,
  isSiegeEnvironmentUnderstoryModel,
  SIEGE_ENVIRONMENT_TIER_SETTINGS,
} from '../../../../src/game/siege/SiegeEnvironmentTiers';
import {
  createSiegeEnvironmentCellOffsets,
  getSiegeEnvironmentCell,
  getSiegeEnvironmentCellOffsetKey,
  getSiegeEnvironmentViewHalfWidth,
  isSiegeEnvironmentPointWithinTerrainTiles,
  isSiegeEnvironmentPointInCellMask,
  SIEGE_ENVIRONMENT_CELL_SIZE,
} from '../../../../src/game/siege/SiegeEnvironmentVisibility';

describe('Siege environment visibility mask', () => {
  it('covers each point inside the forward view envelope across a complete cell of travel', () => {
    const aspect = 16 / 9;
    const fov = 54;
    const viewDistance = 650;
    const pad = 48;
    const viewHalfWidth = getSiegeEnvironmentViewHalfWidth(
      aspect,
      fov,
      viewDistance,
      pad,
    );
    const offsets = new Set(
      createSiegeEnvironmentCellOffsets(aspect, fov, viewDistance, pad, viewHalfWidth)
        .map(({ x, z }) => getSiegeEnvironmentCellOffsetKey(x, z)),
    );

    for (let cameraZOffset = 0; cameraZOffset < SIEGE_ENVIRONMENT_CELL_SIZE; cameraZOffset += 8) {
      for (let distance = 0; distance <= viewDistance; distance += 8) {
        const halfWidth = pad +
          distance * Math.tan((fov * Math.PI) / 360) * aspect;
        const cappedHalfWidth = Math.min(viewHalfWidth, halfWidth);
        for (let x = -cappedHalfWidth; x <= cappedHalfWidth; x += 8) {
          if (!isSiegeEnvironmentPointInCellMask(
            x,
            cameraZOffset + distance,
            0,
            cameraZOffset,
            aspect,
            fov,
            viewDistance,
            pad,
          )) continue;

          const pointCell = getSiegeEnvironmentCell(x, cameraZOffset + distance);
          const cameraCell = getSiegeEnvironmentCell(0, cameraZOffset);
          expect(offsets.has(getSiegeEnvironmentCellOffsetKey(
            pointCell.x - cameraCell.x,
            pointCell.z - cameraCell.z,
          ))).toBe(true);
        }
      }
    }
  });

  it('rejects invalid view geometry', () => {
    expect(() => createSiegeEnvironmentCellOffsets(0, 54, 300, 48)).toThrow(RangeError);
    expect(() => getSiegeEnvironmentViewHalfWidth(0, 54, 650, 48)).toThrow(RangeError);
  });

  it('keeps scenery within the rendered terrain tile bounds', () => {
    expect(isSiegeEnvironmentPointWithinTerrainTiles(100, 100, 200, 0, 200, 16))
      .toBe(true);
    expect(isSiegeEnvironmentPointWithinTerrainTiles(190, 100, 200, 0, 200, 16))
      .toBe(false);
    expect(isSiegeEnvironmentPointWithinTerrainTiles(100, 190, 200, 0, 200, 16))
      .toBe(false);
  });

  it('sizes forest bounds to the full horizontal view envelope', () => {
    for (const aspect of [16 / 9, 21 / 9, 32 / 9]) {
      const halfWidth = getSiegeEnvironmentViewHalfWidth(aspect, 54, 650, 48);
      const expected = 48 + 650 * Math.tan((54 * Math.PI) / 360) * aspect;
      expect(halfWidth).toBeGreaterThanOrEqual(expected);
    }
  });

  it.each([
    ['low', 22],
    ['medium', 25],
    ['high', 40],
  ] as const)('meets the %s scenery draw-call budget', (tier, budget) => {
    const treeViewDistance = SIEGE_ENVIRONMENT_TIER_SETTINGS[tier].treeViewDistance;
    const viewHalfWidth = getSiegeEnvironmentViewHalfWidth(
      16 / 9,
      54,
      treeViewDistance,
      48,
    );
    const placements = filterForTier(
      createSiegeEnvironmentLayout(
        'draw-call-budget',
        'industrial_complex',
        8000,
        24,
        'draw-call-budget',
        viewHalfWidth,
      ),
      tier,
      24,
    );
    const tangent = Math.tan((54 * Math.PI) / 360);
    let maximumDrawCalls = 0;
    let maximumDrawModels: string[] = [];

    for (let cameraZ = 0; cameraZ < 8000; cameraZ += SIEGE_ENVIRONMENT_CELL_SIZE) {
      const activeDraws = new Set<string>();
      for (const placement of placements) {
        const distance = placement.z - cameraZ;
        if (distance < 0) continue;
        const lateralLimit = Math.min(
          viewHalfWidth,
          48 + distance * tangent * (16 / 9),
        );
        if (Math.abs(placement.x) > lateralLimit) continue;
        const lod = getSiegeEnvironmentLod(
          distance,
          placement.x,
          tier,
          isSiegeEnvironmentUnderstoryModel(placement.model),
          24,
        );
        if (lod && lod !== 'impostor') activeDraws.add(`${placement.model}:${lod}`);
      }
      const drawCalls = activeDraws.size + 1;
      if (drawCalls > maximumDrawCalls) {
        maximumDrawCalls = drawCalls;
        maximumDrawModels = [...activeDraws];
      }
    }

    expect(
      maximumDrawCalls,
      `active instanced pools: ${maximumDrawModels.join(', ')}`,
    ).toBeLessThanOrEqual(budget);
  });
});
