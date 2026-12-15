import { describe, expect, it } from 'vitest';
import {
  MAX_MODES,
  PATTERN_ORDER,
  canAddMode,
  formatDateSummary,
  nameKey,
  neighborAfterDelete,
  nextFreePattern,
  normalizeName,
  placeByDate,
  reorderCustom,
  sortModes,
  usedPatterns,
  validateDates,
  validateName,
  type MapStageMode,
} from '@/lib/mapStageLogic';

function makeMode(
  id: string,
  kind: MapStageMode['kind'],
  order: number,
  overrides: Partial<MapStageMode> = {},
): MapStageMode {
  return {
    id,
    kind,
    name: id,
    patternId: PATTERN_ORDER[order % PATTERN_ORDER.length],
    startDate: null,
    endDate: null,
    order,
    assignments: [],
    ...overrides,
  };
}

const endpointModes = [
  makeMode('initial', 'initial', 0, { patternId: PATTERN_ORDER[0] }),
  makeMode('final', 'final', 1, { patternId: PATTERN_ORDER[1] }),
];

describe('map stage logic', () => {
  it('normalizes names and compares them without case or Unicode composition differences', () => {
    expect(normalizeName('  Playoffs  ')).toBe('Playoffs');
    expect(nameKey('é')).toBe(nameKey('e\u0301'));
    const modes = [...endpointModes, makeMode('custom-a', 'custom', 1, { name: 'é' })];
    expect(validateName('e\u0301', modes)).toBe('duplicate');
    expect(validateName(' Playoffs ', modes)).toBeNull();
  });

  it('validates required, limited, reserved, and duplicate names', () => {
    expect(validateName('  ', endpointModes)).toBe('empty');
    expect(validateName('x'.repeat(17), endpointModes)).toBe('too_long');
    expect(validateName('x'.repeat(16), endpointModes)).toBeNull();
    expect(validateName('BOTH', endpointModes)).toBe('reserved');
    expect(validateName('compare', endpointModes)).toBe('reserved');
    const modes = [...endpointModes, makeMode('custom-a', 'custom', 1, { name: 'Season' })];
    expect(validateName(' season ', modes)).toBe('duplicate');
    expect(validateName('Season', modes, 'custom-a')).toBeNull();
  });

  it('allocates the first unused pattern and respects mode capacity', () => {
    const modes = endpointModes.map((mode) => ({ ...mode }));
    expect(usedPatterns(modes).size).toBe(2);
    expect(nextFreePattern(modes)).toBe(PATTERN_ORDER[2]);
    expect(canAddMode(modes)).toEqual({ ok: true });

    const fullList = PATTERN_ORDER.map((patternId, index) =>
      makeMode(`mode-${index}`, index === 0 ? 'initial' : index === 9 ? 'final' : 'custom', index, {
        patternId,
      }));
    expect(fullList).toHaveLength(MAX_MODES);
    expect(nextFreePattern(fullList)).toBeNull();
    expect(canAddMode(fullList)).toEqual({ ok: false, reason: 'limit' });
  });

  it('sorts fixed endpoints around the ordered custom stages', () => {
    const modes = [
      makeMode('custom-b', 'custom', 2),
      makeMode('final', 'final', 1),
      makeMode('initial', 'initial', 7),
      makeMode('custom-a', 'custom', 0),
    ];
    expect(sortModes(modes).map(({ id }) => id))
      .toEqual(['initial', 'custom-a', 'custom-b', 'final']);
    expect(reorderCustom(modes, 'custom-b', 0).map(({ id }) => id))
      .toEqual(['initial', 'custom-b', 'custom-a', 'final']);
    expect(reorderCustom(modes, 'initial', 1).map(({ id }) => id))
      .toEqual(['initial', 'custom-a', 'custom-b', 'final']);
  });

  it('places dated customs chronologically without shifting undated customs', () => {
    const modes = [
      makeMode('initial', 'initial', 0),
      makeMode('mar', 'custom', 1, { startDate: '2030-03-01' }),
      makeMode('undated-a', 'custom', 2),
      makeMode('jan', 'custom', 3, { startDate: '2030-01-01' }),
      makeMode('undated-b', 'custom', 4),
      makeMode('final', 'final', 5),
    ];
    expect(placeByDate(modes, 'mar').map(({ id }) => id))
      .toEqual(['initial', 'jan', 'undated-a', 'mar', 'undated-b', 'final']);
  });

  it('validates date order, formats date-only values locally, and picks a deletion neighbor', () => {
    expect(validateDates('2030-03-02', '2030-03-01')).toBe('end_before_start');
    expect(validateDates('2030-03-01', '2030-03-01')).toBeNull();
    expect(formatDateSummary('2030-03-01', '2030-04-12', 'en-US')).toBe('Mar 1 - Apr 12');
    expect(formatDateSummary('2030-03-01', undefined, 'en-US')).toBe('Mar 1, 2030');
    expect(formatDateSummary(undefined, undefined, 'en-US')).toBeNull();

    const modes = [
      makeMode('initial', 'initial', 0),
      makeMode('spring', 'custom', 1),
      makeMode('summer', 'custom', 2),
      makeMode('final', 'final', 3),
    ];
    expect(neighborAfterDelete(modes, 'summer')).toBe('spring');
    expect(neighborAfterDelete(modes, 'spring')).toBe('initial');
  });
});
