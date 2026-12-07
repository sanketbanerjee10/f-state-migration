import { describe, expect, it } from 'vitest';
import {
  groupRegionsByAlliance,
  isUnassignedInBothStages,
  parseMapAssignmentsResponse,
} from '../../../src/lib/mapAssignments';

describe('parseMapAssignmentsResponse', () => {
  it('reads both saved stages', () => {
    expect(parseMapAssignmentsResponse({
      initialAssignments: [{ regionId: 'region-1', allianceTag: 'VIES' }],
      finalAssignments: [{ regionId: 'region-1', allianceTag: 'TUTU' }],
    })).toEqual({
      initialAssignments: [{ regionId: 'region-1', allianceTag: 'VIES' }],
      finalAssignments: [{ regionId: 'region-1', allianceTag: 'TUTU' }],
    });
  });

  it('treats a legacy single-set response as the final assignment', () => {
    expect(parseMapAssignmentsResponse({
      assignments: [{ regionId: 'region-1', allianceTag: 'VIES' }],
    })).toEqual({
      initialAssignments: [],
      finalAssignments: [{ regionId: 'region-1', allianceTag: 'VIES' }],
    });
  });

  it('rejects invalid response shapes', () => {
    expect(() => parseMapAssignmentsResponse({})).toThrow('The saved map response is invalid.');
  });
});

describe('groupRegionsByAlliance', () => {
  it('groups assigned regions by live alliance tag and omits unassigned regions', () => {
    const groups = groupRegionsByAlliance([
      { id: 'region-1', name: 'Region 1', allianceId: 'VIES' },
      { id: 'region-2', name: 'Region 2', allianceId: null },
      { id: 'region-3', name: 'Region 3', allianceId: 'OLD' },
      { id: 'region-4', name: 'Region 4', allianceId: 'VIES' },
    ], [
      { id: 1, tag: 'VIES', name: 'Vikings', color: '#52A8FF' },
      { id: 2, tag: 'TUTU', name: 'Turtles', color: '#E8B84A' },
    ]);

    expect(groups.map(({ tag, regions }) => [tag, regions.map(({ id }) => id)])).toEqual([
      ['VIES', ['region-1', 'region-4']],
      ['TUTU', []],
      ['OLD', ['region-3']],
    ]);
  });
});

describe('isUnassignedInBothStages', () => {
  it('returns true only when the region is unassigned in both stages', () => {
    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', null]]),
      new Map([['region-1', null]]),
    )).toBe(true);

    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', 'VIES']]),
      new Map([['region-1', null]]),
    )).toBe(false);

    expect(isUnassignedInBothStages(
      'region-1',
      new Map([['region-1', null]]),
      new Map([['region-1', 'TUTU']]),
    )).toBe(false);
  });
});
