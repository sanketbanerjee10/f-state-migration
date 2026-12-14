import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  createPersonalMapRegistrationData,
  getPersonalMapAllianceTag,
  parsePersonalMapListResponse,
  parsePersonalMapResponse,
  parseSharedPersonalMapResponse,
  removePersonalMapSharePassword,
  setPersonalMapSharePassword,
  unlockSharedPersonalMap,
} from '@/lib/personalMapApi';

describe('createPersonalMapRegistrationData', () => {
  it('converts local alliance IDs to tags for account creation', () => {
    expect(createPersonalMapRegistrationData({
      exists: true,
      alliances: [{ id: 'local-id', tag: 'NORTH', name: 'North', color: '#123456' }],
      initialAssignments: [{ regionId: 'region-001', allianceId: 'local-id' }],
      finalAssignments: [],
      shareToken: null,
      passwordProtected: false,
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
      passwordProtected: true,
    })).toMatchObject({
      exists: true,
      initialAssignments: [{ regionId: 'region-a', allianceId: 'alliance-id' }],
      finalAssignments: [],
      passwordProtected: true,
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

  describe('personal map password API', () => {
    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('uses the owner password endpoints and shared unlock endpoint', async () => {
      const fetchMock = vi.fn()
        .mockResolvedValueOnce(new Response(JSON.stringify({ passwordProtected: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ passwordProtected: false }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }))
        .mockResolvedValueOnce(new Response(JSON.stringify({ unlocked: true }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }));
      vi.stubGlobal('fetch', fetchMock);

      await expect(setPersonalMapSharePassword('map-1', 'a sufficiently long password'))
        .resolves.toBe(true);
      await expect(removePersonalMapSharePassword('map-1')).resolves.toBe(false);
      await expect(unlockSharedPersonalMap('a-share-reference', 'secret')).resolves.toBeUndefined();

      const requests = fetchMock.mock.calls;
      expect(requests.map(([url]) => url)).toEqual([
        '/api/map/map-1/password',
        '/api/map/map-1/password',
        '/api/map/shared/a-share-reference/unlock',
      ]);
      expect(requests.map(([, options]) => options?.method)).toEqual(['PUT', 'DELETE', 'POST']);
      expect(requests[0]?.[1]?.body).toBe(JSON.stringify({ password: 'a sufficiently long password' }));
      expect(requests[2]?.[1]?.body).toBe(JSON.stringify({ password: 'secret' }));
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
          passwordProtected: false,
        }],
      })).toEqual([{
        id: 'map-1',
        mapName: 'Spring campaign',
        createdAt: '2026-12-14T00:00:00.000Z',
        updatedAt: '2026-12-14T00:00:00.000Z',
        shareSlug: null,
        passwordProtected: false,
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
