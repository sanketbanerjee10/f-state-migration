import { describe, expect, it } from 'vitest';
import mapJson from '../../../docs/map/svs/svs_map.json';
import { parseMapData } from '@/lib/interactiveMapData';
import {
  createEmptyLocalPersonalMap,
  updateLocalModeAssignments,
} from '@/lib/localPersonalMapStore';

describe('SVS map definition', () => {
  it('loads its generic geometry and supports local region assignments', () => {
    const map = parseMapData(mapJson, 'generic');

    expect(map.mapWidth).toBe(1412);
    expect(map.mapHeight).toBe(1114);
    expect(map.regions).toHaveLength(37);
    expect(map.cities).toHaveLength(4);
    expect(map.cities.map(({ type }) => type)).toEqual(['capital', 'turret', 'turret', 'turret']);

    const personalMap = createEmptyLocalPersonalMap();
    const initialMode = personalMap.modes.find(({ kind }) => kind === 'initial');
    expect(initialMode).toBeDefined();
    const assignedMap = updateLocalModeAssignments(
      {
        ...personalMap,
        alliances: [{ id: 'alliance-a', tag: 'A', name: 'Alliance A', color: '#123456' }],
      },
      initialMode!.id,
      [{ regionId: map.regions[0].id, allianceId: 'alliance-a' }],
    );
    expect(assignedMap.modes.find(({ kind }) => kind === 'initial')?.assignments)
      .toEqual([{ regionId: 'region-001', allianceId: 'alliance-a' }]);
  });
});
