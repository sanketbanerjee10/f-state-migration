import { describe, expect, it } from 'vitest';
import {
  MAX_PERSONAL_MAP_PLAYERS,
  normalizePersonalAllianceName,
  validatePersonalAllianceDrafts,
} from '@/lib/personalMapValidation';

describe('personal map alliance validation', () => {
  it('normalizes whitespace and compares names case-insensitively', () => {
    expect(normalizePersonalAllianceName('  North\t  Star  ')).toBe('North Star');
    expect(validatePersonalAllianceDrafts([
      { tag: 'NS', name: ' North Star ', color: '#AABBCC' },
      { tag: 'NW', name: 'north   star', color: '#123456' },
    ])).toBe('duplicate_name');
  });

  it('requires one to ten alliances with unique tags and valid colors', () => {
    expect(validatePersonalAllianceDrafts([])).toBe('minimum');
    expect(validatePersonalAllianceDrafts([
      { tag: 'ONE', name: 'One', color: '#123456' },
      { tag: 'TWO', name: 'Two', color: '#654321' },
    ])).toBeNull();
    expect(validatePersonalAllianceDrafts(
      Array.from({ length: 11 }, (_, index) => ({
        tag: `A${index}`,
        name: `A${index}`,
        color: '#123456',
      })),
    )).toBe('maximum');
    expect(validatePersonalAllianceDrafts([{ tag: '', name: '', color: '#123456' }])).toBe('required_tag');
    expect(validatePersonalAllianceDrafts([{ tag: 'ONE', name: '', color: '#123456' }])).toBeNull();
    expect(validatePersonalAllianceDrafts([{ tag: 'ONE', name: 'Alliance', color: 'red' }])).toBe('invalid_color');
  });

  it('allows up to forty players when validating a player-centric map', () => {
    const players = Array.from({ length: MAX_PERSONAL_MAP_PLAYERS }, (_, index) => ({
      tag: index.toString(36).padStart(4, '0').toUpperCase(),
      name: `Player ${index + 1}`,
      color: '#123456',
    }));

    expect(validatePersonalAllianceDrafts(players, MAX_PERSONAL_MAP_PLAYERS)).toBeNull();
    expect(validatePersonalAllianceDrafts(
      [...players, { tag: 'EXTR', name: 'Extra', color: '#123456' }],
      MAX_PERSONAL_MAP_PLAYERS,
    )).toBe('maximum');
  });

  it('limits alliance tags to four and names to twelve characters', () => {
    expect(validatePersonalAllianceDrafts([
      { tag: 'ABCDE', name: 'Name', color: '#123456' },
    ])).toBe('too_long_tag');
    expect(validatePersonalAllianceDrafts([
      { tag: 'ABCD', name: '1234567890123', color: '#123456' },
    ])).toBe('too_long');
  });
});
