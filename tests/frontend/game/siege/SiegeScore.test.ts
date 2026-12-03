import { describe, expect, it } from 'vitest';
import {
  IMPOSSIBLE_BEST_SCORE_STORAGE_KEY,
  calculateImpossibleScore,
  readImpossibleBestScore,
  recordImpossibleScore,
} from '../../../../src/game/siege/SiegeScore';

function createStorage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
  };
}

describe('Impossible Siege scoring', () => {
  it('awards section, gate, and zombie points with a small survivor bonus', () => {
    expect(calculateImpossibleScore({
      sectionsCompleted: 3,
      gatesCleared: 2,
      zombiesKilled: 12,
      survivingTroops: 1_450,
    })).toBe(441);
    expect(calculateImpossibleScore({
      sectionsCompleted: 3,
      gatesCleared: 2,
      zombiesKilled: 12,
    })).toBe(440);
  });

  it('rejects invalid score inputs and caps very long runs safely', () => {
    expect(() => calculateImpossibleScore({
      sectionsCompleted: -1,
      gatesCleared: 0,
      zombiesKilled: 0,
    })).toThrow(RangeError);
    expect(calculateImpossibleScore({
      sectionsCompleted: Number.MAX_SAFE_INTEGER,
      gatesCleared: 0,
      zombiesKilled: 0,
    })).toBe(1_000_000_000);
  });

  it('persists and retains only a new local personal best', () => {
    const storage = createStorage();
    expect(readImpossibleBestScore(storage)).toBeNull();
    expect(recordImpossibleScore(250, storage)).toEqual({
      bestScore: 250,
      isPersonalBest: true,
    });
    expect(storage.getItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY)).toBe('250');
    expect(recordImpossibleScore(200, storage)).toEqual({
      bestScore: 250,
      isPersonalBest: false,
    });
    expect(readImpossibleBestScore(storage)).toBe(250);
  });
});
