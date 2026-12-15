import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getAllianceDetailsAssignmentStage,
  getCachedPublicMapAssignments,
  getMapAssignments,
  getMapAssignmentsQueryOptions,
  groupRegionsByAlliance,
  isUnassignedInBothStages,
  MAP_ASSIGNMENTS_QUERY_KEY,
  parseMapAssignmentsResponse,
  PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS,
  PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY,
  writePublicMapAssignmentsCache,
  assignmentsToMap,
  toggleAllianceAssignment,
} from '../../../src/lib/mapAssignments';

const savedAssignments = {
  initialAssignments: [{ regionId: 'region-1', allianceTags: ['VIES'] }],
  finalAssignments: [{ regionId: 'region-1', allianceTags: ['TUTU'] }],
};

beforeEach(() => {
  const values = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => values.set(key, value),
    removeItem: (key: string) => values.delete(key),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('getMapAssignmentsQueryOptions', () => {
  it('caches the public map for one hour without adding that cache to leadership', () => {
    expect(getMapAssignmentsQueryOptions(true)).toEqual({
      queryKey: PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY,
      staleTime: 60 * 60 * 1000,
      gcTime: 60 * 60 * 1000,
    });
    expect(getMapAssignmentsQueryOptions(false)).toEqual({
      queryKey: MAP_ASSIGNMENTS_QUERY_KEY,
      staleTime: undefined,
      gcTime: undefined,
    });
    expect(PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS).toBe(60 * 60 * 1000);
  });
});

describe('getAllianceDetailsAssignmentStage', () => {
  it('uses the selected initial stage and final assignments for final or both views', () => {
    expect(getAllianceDetailsAssignmentStage('initial')).toBe('initial');
    expect(getAllianceDetailsAssignmentStage('final')).toBe('final');
    expect(getAllianceDetailsAssignmentStage('both')).toBe('final');
  });
});

describe('getCachedPublicMapAssignments', () => {
  it('uses persisted assignments after reload and leaves leadership fetches uncached', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(savedAssignments), {
      headers: { 'content-type': 'application/json' },
    })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCachedPublicMapAssignments()).resolves.toEqual(savedAssignments);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    fetchMock.mockClear();
    await expect(getCachedPublicMapAssignments()).resolves.toEqual(savedAssignments);
    expect(fetchMock).not.toHaveBeenCalled();

    await getMapAssignments();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fetches again when the persisted entry reaches one hour old', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    writePublicMapAssignmentsCache(savedAssignments);
    vi.setSystemTime(Date.now() + PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS);

    const latestAssignments = {
      initialAssignments: [],
      finalAssignments: [{ regionId: 'region-1', allianceTags: ['WOLF'] }],
    };
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify(latestAssignments), {
      headers: { 'content-type': 'application/json' },
    })));
    vi.stubGlobal('fetch', fetchMock);

    await expect(getCachedPublicMapAssignments()).resolves.toEqual(latestAssignments);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('returns the persisted map when the backend fails', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-01-01T00:00:00.000Z'));
    writePublicMapAssignmentsCache(savedAssignments);
    vi.setSystemTime(Date.now() + PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS);

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('backend unavailable'))));

    await expect(getCachedPublicMapAssignments()).resolves.toEqual(savedAssignments);
  });

  it('returns the persisted map for leadership loading when the backend fails', async () => {
    writePublicMapAssignmentsCache(savedAssignments);
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('backend unavailable'))));

    await expect(getMapAssignments()).resolves.toEqual(savedAssignments);
  });
});

describe('parseMapAssignmentsResponse', () => {
  it('reads both saved stages', () => {
    expect(parseMapAssignmentsResponse({
      initialAssignments: [{ regionId: 'region-1', allianceTags: ['VIES', 'TUTU'] }],
      finalAssignments: [{ regionId: 'region-1', allianceTags: ['TUTU'] }],
    })).toEqual({
      initialAssignments: [{ regionId: 'region-1', allianceTags: ['VIES', 'TUTU'] }],
      finalAssignments: [{ regionId: 'region-1', allianceTags: ['TUTU'] }],
    });
  });

  it('treats a legacy single-set response as the final assignment', () => {
    expect(parseMapAssignmentsResponse({
      assignments: [{ regionId: 'region-1', allianceTag: 'VIES' }],
    })).toEqual({
      initialAssignments: [],
      finalAssignments: [{ regionId: 'region-1', allianceTags: ['VIES'] }],
    });
  });

  it('normalizes region assignments into unique alliance memberships', () => {
    expect(assignmentsToMap([
      { regionId: 'region-1', allianceTags: ['VIES', 'TUTU'] },
      { regionId: 'region-1', allianceTags: ['TUTU', 'WOLF'] },
      { regionId: 'region-2', allianceTags: [] },
    ])).toEqual(new Map([
      ['region-1', ['VIES', 'TUTU', 'WOLF']],
      ['region-2', []],
    ]));
  });

  it('rejects invalid response shapes', () => {
    expect(() => parseMapAssignmentsResponse({})).toThrow('The saved map response is invalid.');
  });
});

describe('groupRegionsByAlliance', () => {
  it('groups assigned regions by live alliance tag and omits unassigned regions', () => {
    const groups = groupRegionsByAlliance([
      { id: 'region-1', name: 'Region 1', allianceId: 'VIES' },
      { id: 'region-1', name: 'Region 1', allianceId: 'TUTU' },
      { id: 'region-2', name: 'Region 2', allianceId: null },
      { id: 'region-3', name: 'Region 3', allianceId: 'OLD' },
      { id: 'region-4', name: 'Region 4', allianceId: 'VIES' },
    ], [
      { id: 1, tag: 'VIES', name: 'Vikings', color: '#52A8FF' },
      { id: 2, tag: 'TUTU', name: 'Turtles', color: '#E8B84A' },
    ]);

    expect(groups.map(({ tag, regions }) => [tag, regions.map(({ id }) => id)])).toEqual([
      ['VIES', ['region-1', 'region-4']],
      ['TUTU', ['region-1']],
      ['OLD', ['region-3']],
    ]);
  });
});

describe('toggleAllianceAssignment', () => {
  it('adds, removes, and clears region memberships', () => {
    expect(toggleAllianceAssignment(['VIES'], 'TUTU')).toEqual(['VIES', 'TUTU']);
    expect(toggleAllianceAssignment(['VIES', 'TUTU'], 'VIES')).toEqual(['TUTU']);
    expect(toggleAllianceAssignment(['VIES', 'TUTU'], null)).toEqual([]);
  });
});

describe('isUnassignedInBothStages', () => {
  it('returns true only when the region is unassigned in both stages', () => {
    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', []]]),
      new Map([['region-1', []]]),
    )).toBe(true);

    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', ['VIES']]]),
      new Map([['region-1', []]]),
    )).toBe(false);

    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', []]]),
      new Map([['region-1', ['TUTU']]]),
    )).toBe(false);
  });
});
