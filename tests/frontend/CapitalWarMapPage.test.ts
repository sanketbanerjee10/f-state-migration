import { describe, expect, it } from 'vitest';
import { alignCapitalWarCollections } from '@/pages/CapitalWarMapPage';
import {
  createEmptyLocalPersonalMap,
  type LocalPersonalMapCollection,
} from '@/lib/localPersonalMapStore';

function createNamedMap(mapName: string, regionId: string) {
  const map = createEmptyLocalPersonalMap();
  return {
    ...map,
    mapName,
    modes: map.modes.map((mode, index) => index === 0
      ? { ...mode, assignments: [{ regionId, allianceId: 'alliance-a' }] }
      : mode),
  };
}

describe('Capital War map collection alignment', () => {
  it('shares names and selection while preserving independent mode assignments', () => {
    const attack: LocalPersonalMapCollection = {
      selectedMapId: 'attack-map-2',
      maps: [
        { id: 'attack-map-1', map: createNamedMap('Capital War', 'attack-1') },
        { id: 'attack-map-2', map: createNamedMap('Harbor', 'attack-2') },
      ],
    };
    const defence: LocalPersonalMapCollection = {
      selectedMapId: 'defence-map-1',
      maps: [
        { id: 'defence-map-1', map: createNamedMap('Capital War Defence', 'defence-1') },
        { id: 'defence-map-2', map: createNamedMap('Old harbor name', 'defence-2') },
      ],
    };

    const aligned = alignCapitalWarCollections(attack, defence, 'attack');

    expect(aligned.attack.selectedMapId).toBe('attack-map-2');
    expect(aligned.defence.selectedMapId).toBe('attack-map-2');
    expect(aligned.attack.maps.map(({ map }) => map.mapName)).toEqual(['Capital War', 'Harbor']);
    expect(aligned.defence.maps.map(({ map }) => map.mapName)).toEqual(['Capital War', 'Harbor']);
    expect(aligned.defence.maps.map(({ id }) => id)).toEqual(['attack-map-1', 'attack-map-2']);
    expect(aligned.attack.maps[1]?.map.modes[0]?.assignments).toEqual([
      { regionId: 'attack-2', allianceId: 'alliance-a' },
    ]);
    expect(aligned.defence.maps[1]?.map.modes[0]?.assignments).toEqual([
      { regionId: 'defence-2', allianceId: 'alliance-a' },
    ]);
  });

  it('creates a counterpart when a named map exists in only one mode', () => {
    const attack: LocalPersonalMapCollection = {
      selectedMapId: 'default',
      maps: [{ id: 'default', map: createNamedMap('Capital War', 'attack-1') }],
    };
    const defence: LocalPersonalMapCollection = {
      selectedMapId: 'defence-map-2',
      maps: [
        { id: 'defence-default', map: createNamedMap('Capital War Defence', 'defence-1') },
        { id: 'defence-map-2', map: createNamedMap('Raid plan', 'defence-2') },
      ],
    };

    const aligned = alignCapitalWarCollections(attack, defence, 'defence');

    expect(aligned.attack.maps.map(({ id, map }) => [id, map.mapName])).toEqual([
      ['default', 'Capital War Defence'],
      ['defence-map-2', 'Raid plan'],
    ]);
    expect(aligned.defence.maps.map(({ id, map }) => [id, map.mapName])).toEqual([
      ['default', 'Capital War Defence'],
      ['defence-map-2', 'Raid plan'],
    ]);
    expect(aligned.defence.selectedMapId).toBe('defence-map-2');
    expect(aligned.attack.maps[1]?.map.modes[0]?.assignments).toEqual([]);
  });
});
