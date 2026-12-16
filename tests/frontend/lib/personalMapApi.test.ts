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

function mode(
  kind: 'initial' | 'final',
  assignments: unknown[] = [],
) {
  const isInitial = kind === 'initial';
  return {
    id: `${kind}-id`,
    kind,
    name: isInitial ? 'Initial' : 'Final',
    patternId: isInitial ? 'pattern-01' : 'pattern-02',
    startDate: null,
    endDate: null,
    order: isInitial ? 0 : 1,
    assignmentsVersion: 0,
    assignments,
    createdAt: '2026-12-14T00:00:00.000Z',
    updatedAt: '2026-12-14T00:00:00.000Z',
  };
}

describe('createPersonalMapRegistrationData', () => {
  it('converts local alliance IDs to tags for account creation', () => {
    expect(createPersonalMapRegistrationData({
      exists: true,
      alliances: [{ id: 'local-id', tag: 'NORTH', name: 'North', color: '#123456' }],
      modes: [
        mode('initial', [{ regionId: 'region-001', allianceId: 'local-id' }]),
        mode('final'),
      ],
      shareToken: null,
      passwordProtected: false,
    })).toEqual({
      mapName: 'My map',
      alliances: [{ tag: 'NORTH', name: 'North', color: '#123456' }],
      initialAssignments: [{ regionId: 'region-001', allianceTag: 'NORTH' }],
      finalAssignments: [],
      customModes: [],
    });
  });

  it('includes custom stage metadata and assignments in account registration data', () => {
    expect(createPersonalMapRegistrationData({
      exists: true,
      alliances: [{ id: 'local-id', tag: 'NORTH', name: 'North', color: '#123456' }],
      modes: [
        mode('initial'),
        {
          ...mode('final'),
          id: 'custom-id',
          kind: 'custom',
          name: 'Spring',
          patternId: 'pattern-03',
          startDate: '2027-03-01',
          endDate: '2027-03-31',
          order: 1,
          assignments: [{ regionId: 'region-003', allianceId: 'local-id' }],
        },
        mode('final'),
      ],
      shareToken: null,
      passwordProtected: false,
    }).customModes).toEqual([{
      name: 'Spring',
      patternId: 'pattern-03',
      startDate: '2027-03-01',
      endDate: '2027-03-31',
      assignments: [{ regionId: 'region-003', allianceTag: 'NORTH' }],
    }]);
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
  it('migrates a saved mode with no representation pattern to Solid', () => {
    const plainMode = { ...mode('initial'), patternId: 'pattern-00' as const };
    expect(parsePersonalMapResponse({
      exists: true,
      alliances: [],
      modes: [plainMode, mode('final')],
      shareToken: null,
      passwordProtected: false,
    })).toMatchObject({
      exists: true,
      modes: expect.arrayContaining([
        expect.objectContaining({ kind: 'initial', patternId: 'pattern-01' }),
      ]),
    });
  });

  it('migrates a legacy no-pattern mode to an unused pattern if Solid is already used', () => {
    const legacyMode = { ...mode('final'), patternId: 'pattern-00' as const };
    const solidMode = { ...mode('initial'), patternId: 'pattern-01' as const };
    expect(parsePersonalMapResponse({
      exists: true,
      alliances: [],
      modes: [solidMode, legacyMode],
      shareToken: null,
      passwordProtected: false,
    })).toMatchObject({
      exists: true,
      modes: expect.arrayContaining([
        expect.objectContaining({ kind: 'final', patternId: 'pattern-02' }),
        expect.objectContaining({ kind: 'initial', patternId: 'pattern-01' }),
      ]),
    });
  });

  it('accepts a map with mode assignments and an empty-map response', () => {
    expect(parsePersonalMapResponse({ exists: false })).toEqual({ exists: false });
    expect(parsePersonalMapResponse({
      exists: true,
      alliances: [{ id: 'alliance-id', name: 'North', color: '#123ABC' }],
      modes: [
        mode('initial', [{ regionId: 'region-a', allianceId: 'alliance-id' }]),
        mode('final'),
      ],
      passwordProtected: true,
    })).toMatchObject({
      exists: true,
      modes: [
        { kind: 'initial', assignments: [{ regionId: 'region-a', allianceId: 'alliance-id' }] },
        { kind: 'final', assignments: [] },
      ],
      passwordProtected: true,
    });

  });

  it('rejects malformed assignments instead of accepting incomplete data', () => {
    expect(() => parsePersonalMapResponse({
      exists: true,
      alliances: [],
      modes: [
        mode('initial', [{ regionId: 'region-a' }]),
        mode('final'),
      ],
    })).toThrow('invalid assignments');
  });

  it('parses public share responses without owner-only fields', () => {
    expect(parseSharedPersonalMapResponse({
      alliances: [{ id: 'alliance-id', name: 'North', color: '#123ABC' }],
      modes: [mode('initial'), mode('final')],
    })).toEqual({
      exists: true,
      alliances: [{ id: 'alliance-id', tag: 'NORTH', name: 'North', color: '#123ABC' }],
      modes: [mode('initial'), mode('final')],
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
      modes: [mode('initial'), mode('final')],
      shareToken: 'owner-only-token',
    })).toThrow('shared personal map response is invalid');
  });
});
