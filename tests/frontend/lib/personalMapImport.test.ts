import { describe, expect, it } from 'vitest';
import type { PersonalMapData, SharedPersonalMapData } from '@/lib/personalMapApi';
import { importPersonalMapIntoCollection } from '@/lib/personalMapImport';
import type { LocalPersonalMapCollection } from '@/lib/localPersonalMapStore';

const existingMap: PersonalMapData = {
  exists: true,
  mapName: 'Existing',
  alliances: [{ id: 'local-alliance', tag: 'AAA', name: 'Local', color: '#123456' }],
  modes: [],
  shareToken: null,
  passwordProtected: false,
};

const importedMap: SharedPersonalMapData = {
  exists: true,
  mapName: 'Imported',
  alliances: [{ id: 'file-alliance', tag: 'AAA', name: 'Imported alliance', color: '#654321' }],
  modes: [{
    id: 'imported-mode',
    kind: 'initial',
    name: 'Initial',
    patternId: 'pattern-05',
    startDate: null,
    endDate: null,
    order: 0,
    assignmentsVersion: 0,
    assignments: [{ regionId: 'region-001', allianceId: 'file-alliance' }],
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  }],
};

describe('personal map import', () => {
  it('adds an imported map and remaps its assignments to shared alliance IDs', () => {
    const collection: LocalPersonalMapCollection = {
      selectedMapId: 'existing',
      maps: [{ id: 'existing', map: existingMap }],
    };

    const result = importPersonalMapIntoCollection(
      importedMap,
      collection,
      'Capital War',
      existingMap.alliances,
    );
    const addedMap = result.collection.maps.find(({ id }) =>
      id === result.collection.selectedMapId)?.map;

    expect(result.collection.maps).toHaveLength(2);
    expect(addedMap?.mapName).toBe('Imported');
    expect(addedMap?.modes[0].assignments).toEqual([
      { regionId: 'region-001', allianceId: 'local-alliance' },
    ]);
    expect(result.sharedAlliances?.[0]).toEqual({
      id: 'local-alliance',
      tag: 'AAA',
      name: 'Imported alliance',
      color: '#654321',
    });
  });
});
