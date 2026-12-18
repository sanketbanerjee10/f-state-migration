import { describe, expect, it } from 'vitest';
import type { PersonalMapData } from '@/lib/personalMapApi';
import { parsePersonalMapFile, serializePersonalMapFile } from '@/lib/personalMapFile';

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
});
