import { describe, expect, it } from 'vitest';
import attackMapJson from '../../../docs/map/svs/attack_svs_map.json';
import defenceMapJson from '../../../docs/map/svs/defence_svs_map.json';
import { parseMapData } from '@/lib/interactiveMapData';
import {
  createEmptyLocalPersonalMap,
  updateLocalModeAssignments,
} from '@/lib/localPersonalMapStore';

describe('SVS map definitions', () => {
  it('loads its generic geometry and supports local region assignments', () => {
    const map = parseMapData(attackMapJson, 'generic');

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

  it('keeps the defence map outer regions separate from the attack map', () => {
    const attackMap = parseMapData(attackMapJson, 'generic');
    const defenceMap = parseMapData(defenceMapJson, 'generic');

    expect(attackMap.regions).toHaveLength(37);
    expect(defenceMap.regions).toHaveLength(73);
    expect(defenceMap.regions.filter(({ name }) => name.startsWith('Outer Region ')))
      .toHaveLength(36);
    expect(attackMap.regions.map(({ id }) => id))
      .not.toContain('region-038');
  });
});
