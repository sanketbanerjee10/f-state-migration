import { describe, expect, it } from 'vitest';
import svsMapJson from '../../../docs/map/svs/svs_map.json';
import { parseMapData } from '../../../src/lib/interactiveMapData';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
  getStructureAssignmentLabel,
  isPointInStructureTarget,
} from '../../../src/lib/mapStructureTargets';

const map = parseMapData(svsMapJson, 'generic');

describe('central structure assignment targets', () => {
  it('creates independently assignable circles for the existing Capital and turrets', () => {
    const targets = getCentralStructureAssignmentTargets(map.regions, map.cities);

    expect(targets.map(({ region }) => [region.id, region.name])).toEqual([
      ['structure-city-001', 'Capital'],
      ['structure-city-002', 'Turret 1'],
      ['structure-city-003', 'Turret 2'],
      ['structure-city-004', 'Turret 3'],
    ]);
    expect(isPointInStructureTarget(
      { x: targets[0].city.x, y: targets[0].city.y },
      targets[0],
    )).toBe(true);
    expect(isPointInStructureTarget(
      { x: targets[0].city.x + targets[0].city.width / 2 + 1, y: targets[0].city.y },
      targets[0],
    )).toBe(false);
    expect(getStructureAssignmentLabel('Capital', ['VIES'])).toBe('Capital: VIES');
    expect(getStructureAssignmentLabel('Turret 1', [])).toBeUndefined();
    expect(getCentralStructureAssignmentTargets(
      map.regions,
      map.cities.map((city) => city.type === 'capital'
        ? { ...city, representation: 'placeholder' }
        : city),
    )).toEqual([]);
  });

  it('excludes the central hex from assignment while retaining its structure targets', () => {
    const targets = getCentralStructureAssignmentTargets(map.regions, map.cities);
    const regions = getAssignableMapRegions(map.regions, targets);

    expect(regions.map(({ id }) => id)).toContain('region-001');
    expect(regions.map(({ id }) => id)).not.toContain('region-037');
    expect(regions.map(({ id }) => id)).toEqual(expect.arrayContaining([
      'structure-city-001',
      'structure-city-002',
      'structure-city-003',
      'structure-city-004',
    ]));
  });
});
