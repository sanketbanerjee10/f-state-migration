import { describe, expect, it } from 'vitest';
import {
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

  it('limits alliance tags to four and names to twelve characters', () => {
    expect(validatePersonalAllianceDrafts([
      { tag: 'ABCDE', name: 'Name', color: '#123456' },
    ])).toBe('too_long_tag');
    expect(validatePersonalAllianceDrafts([
      { tag: 'ABCD', name: '1234567890123', color: '#123456' },
    ])).toBe('too_long');
  });
});
