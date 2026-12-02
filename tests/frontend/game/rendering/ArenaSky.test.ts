import { describe, expect, it } from 'vitest';
import {
  getArenaSkyCloudPlacements,
  getArenaSkyCloudParallaxOffset,
  getArenaSkyVariant,
} from '../../../../src/game/rendering/three/ArenaSky';

describe('getArenaSkyVariant', () => {
  it('uses the campaign sky for campaign levels', () => {
    expect(getArenaSkyVariant('level')).toBe('campaign');
  });

  describe('getArenaSkyCloudPlacements', () => {
    it('places Siege clouds across the outer sky and near its center', () => {
      const clouds = getArenaSkyCloudPlacements('siege', 0);

      expect(clouds).toHaveLength(20);
      expect(new Set(clouds.map(({ x, z }) => `${x}:${z}`)).size).toBe(20);
      expect(clouds.slice(0, 16).every(({ x }) => Math.abs(x) >= 350)).toBe(true);
      expect(clouds.slice(16).some(({ x }) => x === 0)).toBe(true);
      expect(clouds.slice(16).every(({ x }) => Math.abs(x) <= 120)).toBe(true);
      expect(new Set(clouds.map(({ parallaxSpeed }) => parallaxSpeed)).size).toBeGreaterThan(1);
      expect(clouds.every(({ parallaxSpeed }) => (
        parallaxSpeed >= 0.65 && parallaxSpeed < 1.4
      ))).toBe(true);
      expect(Math.max(...clouds.map(({ y }) => y)))
        .toBeGreaterThan(Math.min(...clouds.map(({ y }) => y)));
    });

    describe('getArenaSkyCloudParallaxOffset', () => {
      it('moves clouds opposite forward camera travel', () => {
        expect(getArenaSkyCloudParallaxOffset(10, 0.2)).toBe(-2);
        expect(getArenaSkyCloudParallaxOffset(-10, 0.2)).toBe(2);
      });
    });

    it('preserves the smaller cloud count for non-Siege skies', () => {
      expect(getArenaSkyCloudPlacements('survival', 0)).toHaveLength(4);
      expect(getArenaSkyCloudPlacements('campaign', 0)).toHaveLength(4);
    });
  });

  it.each(['standard', 'survival', 'dev'] as const)(
    'uses the survival sky for %s mode',
    (mode) => {
      expect(getArenaSkyVariant(mode)).toBe('survival');
    },
  );
});
