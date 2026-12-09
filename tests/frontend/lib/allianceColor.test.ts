import { describe, expect, it } from 'vitest';
import {
  areAllianceColorsDistinct,
  getRandomDistinctAllianceColor,
} from '@/lib/allianceColor';

describe('alliance color randomizer', () => {
  it('chooses a color perceptually distinct from all existing alliances', () => {
    const existingColors = ['#FF1744', '#00E676', '#2979FF', '#FFD600'];

    for (let attempt = 0; attempt < 20; attempt += 1) {
      const color = getRandomDistinctAllianceColor(existingColors);
      expect(existingColors.every((existing) => areAllianceColorsDistinct(color, existing))).toBe(true);
    }
  });

  it('keeps sequentially randomized alliance colors distinct', () => {
    const colors: string[] = [];

    for (let index = 0; index < 10; index += 1) {
      const color = getRandomDistinctAllianceColor(colors);
      expect(colors.every((existing) => areAllianceColorsDistinct(color, existing))).toBe(true);
      colors.push(color);
    }
  });
});
