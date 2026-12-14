import { describe, expect, it } from 'vitest';
import {
  createPersonalMapRegistrationData,
  getPersonalMapAllianceTag,
  parsePersonalMapListResponse,
  parsePersonalMapResponse,
  parseSharedPersonalMapResponse,
} from '@/lib/personalMapApi';

describe('createPersonalMapRegistrationData', () => {
  it('converts local alliance IDs to tags for account creation', () => {
    expect(createPersonalMapRegistrationData({
      exists: true,
      alliances: [{ id: 'local-id', tag: 'NORTH', name: 'North', color: '#123456' }],
      initialAssignments: [{ regionId: 'region-001', allianceId: 'local-id' }],
      finalAssignments: [],
      shareToken: null,
    })).toEqual({
      mapName: 'My map',
      alliances: [{ tag: 'NORTH', name: 'North', color: '#123456' }],
      initialAssignments: [{ regionId: 'region-001', allianceTag: 'NORTH' }],
      finalAssignments: [],
    });
  });
});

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

  describe('parsePersonalMapListResponse', () => {
    it('parses map summaries for the account selector', () => {
      expect(parsePersonalMapListResponse({
        maps: [{
          id: 'map-1',
          mapName: 'Spring campaign',
          createdAt: '2026-12-14T00:00:00.000Z',
          updatedAt: '2026-12-14T00:00:00.000Z',
          shareSlug: null,
        }],
      })).toEqual([{
        id: 'map-1',
        mapName: 'Spring campaign',
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
        shareSlug: null,
      }]);
    });

    it('rejects invalid map summaries', () => {
      expect(() => parsePersonalMapListResponse({ maps: [{ id: 'map-1' }] }))
        .toThrow('contains invalid map data');
    });
  });

  it('rejects owner share tokens in public map responses', () => {
    expect(() => parseSharedPersonalMapResponse({
      alliances: [],
      initialAssignments: [],
      finalAssignments: [],
      shareToken: 'owner-only-token',
    })).toThrow('shared personal map response is invalid');
  });
});
