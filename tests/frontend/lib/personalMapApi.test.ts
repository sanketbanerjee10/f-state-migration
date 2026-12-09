import { describe, expect, it } from 'vitest';
import {
  getPersonalMapAllianceTag,
  parsePersonalMapResponse,
  parseSharedPersonalMapResponse,
} from '@/lib/personalMapApi';

describe('getPersonalMapAllianceTag', () => {
  const alliances = [{ id: 'alliance-id', tag: 'NORTH' }];

  it('resolves personal-map assignment IDs to alliance tags for display', () => {
    expect(getPersonalMapAllianceTag('alliance-id', alliances)).toBe('NORTH');
  });

  it('preserves unassigned and unknown alliance values', () => {
    expect(getPersonalMapAllianceTag(null, alliances)).toBeNull();
    expect(getPersonalMapAllianceTag('deleted-alliance-id', alliances)).toBe('deleted-alliance-id');
  });
});

describe('parsePersonalMapResponse', () => {
  it('accepts a map with stage-specific assignments and an empty-map response', () => {
    expect(parsePersonalMapResponse({ exists: false })).toEqual({ exists: false });
    expect(parsePersonalMapResponse({
      exists: true,
      shared: false,
      alliances: [{ id: 'alliance-id', name: 'North', color: '#123ABC' }],
      initialAssignments: [{ regionId: 'region-a', allianceId: 'alliance-id' }],
      finalAssignments: [],
    })).toMatchObject({
      exists: true,
      initialAssignments: [{ regionId: 'region-a', allianceId: 'alliance-id' }],
      finalAssignments: [],
    });
  });

  it('rejects malformed assignments instead of accepting incomplete data', () => {
    expect(() => parsePersonalMapResponse({
      exists: true,
      shared: false,
      alliances: [],
      initialAssignments: [{ regionId: 'region-a' }],
      finalAssignments: [],
    })).toThrow('invalid assignments');
  });

  it('parses public share responses without owner-only fields', () => {
    expect(parseSharedPersonalMapResponse({
      alliances: [{ id: 'alliance-id', name: 'North', color: '#123ABC' }],
      initialAssignments: [],
      finalAssignments: [],
    })).toEqual({
      exists: true,
      alliances: [{ id: 'alliance-id', tag: 'NORTH', name: 'North', color: '#123ABC' }],
      initialAssignments: [],
      finalAssignments: [],
    });
  });
});
