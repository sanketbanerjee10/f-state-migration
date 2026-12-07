import { describe, expect, it } from 'vitest';
import { groupRegionsByAlliance } from '../../../src/lib/mapAssignments';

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
