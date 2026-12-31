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
import { MAX_PERSONAL_MAP_PLAYERS } from '@/lib/personalMapValidation';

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

  it('accepts forty player entries while preserving the ten-alliance file limit', () => {
    const makePlayerMap = (count: number): PersonalMapData => ({
      ...sampleMap,
      alliances: Array.from({ length: count }, (_, index) => ({
        id: index === 0 ? 'alliance-a' : `player-${index}`,
        tag: index === 0 ? 'AAA' : `P${index.toString(36).padStart(3, '0')}`.toUpperCase(),
        name: index === 0 ? 'Alpha' : `Player ${index}`,
        color: '#123456',
      })),
    });

    const fortyPlayers = serializePersonalMapFile(makePlayerMap(MAX_PERSONAL_MAP_PLAYERS));
    expect(parsePersonalMapFile(fortyPlayers, undefined, MAX_PERSONAL_MAP_PLAYERS, 'player').alliances)
      .toHaveLength(MAX_PERSONAL_MAP_PLAYERS);

    const fortyOnePlayers = serializePersonalMapFile(makePlayerMap(MAX_PERSONAL_MAP_PLAYERS + 1));
    expect(() => parsePersonalMapFile(
      fortyOnePlayers,
      undefined,
      MAX_PERSONAL_MAP_PLAYERS,
      'player',
    )).toThrow('The map file exceeds the player limit.');
    expect(() => parsePersonalMapFile(serializePersonalMapFile(makePlayerMap(11))))
      .toThrow('The map file exceeds the alliance limit.');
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
