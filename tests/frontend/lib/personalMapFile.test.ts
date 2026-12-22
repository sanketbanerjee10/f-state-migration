import { describe, expect, it } from 'vitest';
import type { PersonalMapData } from '@/lib/personalMapApi';
import {
  getPersonalMapExportFilename,
  getPersonalMapImageExportFilename,
  parsePersonalMapBundleFile,
  parsePersonalMapFile,
  serializePersonalMapBundleFile,
  serializePersonalMapFile,
} from '@/lib/personalMapFile';

const sampleMap: PersonalMapData = {
  exists: true,
  id: 'source-map',
  mapName: 'Importable map',
  alliances: [{ id: 'alliance-a', tag: 'AAA', name: 'Alpha', color: '#123456' }],
  modes: [
    {
      id: 'initial-mode',
      kind: 'initial',
      name: 'Initial',
      patternId: 'pattern-05',
      startDate: null,
      endDate: null,
      order: 0,
      assignmentsVersion: 2,
      assignments: [{ regionId: 'region-a', allianceId: 'alliance-a' }],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
    {
      id: 'final-mode',
      kind: 'final',
      name: 'Final',
      patternId: 'pattern-01',
      startDate: null,
      endDate: null,
      order: 1,
      assignmentsVersion: 1,
      assignments: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-02T00:00:00.000Z',
    },
  ],
  shareToken: 'private-token',
  shareSlug: 'private-slug',
  passwordProtected: true,
};

describe('personal map file', () => {
  it('round-trips map alliances and region assignments without sharing credentials', () => {
    const contents = serializePersonalMapFile(sampleMap);
    const parsed = parsePersonalMapFile(contents, new Set(['region-a']));

    expect(parsed.mapName).toBe('Importable map');
    expect(parsed.alliances).toEqual(sampleMap.alliances);
    expect(parsed.modes).toEqual(sampleMap.modes);
    expect(contents).not.toContain('private-token');
    expect(contents).not.toContain('private-slug');
    expect(contents).not.toContain('passwordProtected');
  });

  it('rejects assignments for regions outside the selected map', () => {
    const contents = serializePersonalMapFile(sampleMap);

    expect(() => parsePersonalMapFile(contents, new Set(['other-region'])))
      .toThrow('The map file contains regions that do not belong to this map.');
  });

  it('rejects files that are not in the supported export format', () => {
    expect(() => parsePersonalMapFile('{"format":"other","version":1,"map":{}}'))
      .toThrow('The file is not a supported State 565 map export.');
  });

  it('uses the map name and a readable local export timestamp in the filename', () => {
    const exportedAt = new Date(2026, 11, 19, 14, 5, 6);

    expect(getPersonalMapExportFilename('Capital War', exportedAt))
      .toBe('Capital-War_2026-12-19_14-05-06.json');
  });

  it('uses the map name or a map-specific fallback for image downloads', () => {
    expect(getPersonalMapImageExportFilename('Night Assault'))
      .toBe('Night-Assault.png');
    expect(getPersonalMapImageExportFilename(undefined, 'Volcano War'))
      .toBe('Volcano-War.png');
  });

  it('round-trips only the selected Attack and Defence maps in a bundle', () => {
    const contents = serializePersonalMapBundleFile({
      attack: sampleMap,
      defence: sampleMap,
    });

    expect(parsePersonalMapBundleFile(contents)?.maps).toEqual({
      attack: expect.objectContaining({ mapName: 'Importable map' }),
      defence: expect.objectContaining({ mapName: 'Importable map' }),
    });
    expect(parsePersonalMapBundleFile(serializePersonalMapBundleFile({
      defence: sampleMap,
    }))?.maps).toEqual({
      defence: expect.objectContaining({ mapName: 'Importable map' }),
    });
  });
});
