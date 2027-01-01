import { describe, expect, it } from 'vitest';
import svsMapJson from '@/lib/maps/attack_svs_map.json';
import defenceSvsMapJson from '@/lib/maps/defence_svs_map.json';
import { parseMapData } from '@/lib/interactiveMapData';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
  getStructureAssignmentLabel,
  getStructureAwareRegionSelection,
  getTurretHeadingAngle,
  isPointInStructureTarget,
  shouldShowStructureNameLabel,
} from '../../../src/lib/mapStructureTargets';

const map = parseMapData(svsMapJson, 'generic');
const defenceMap = parseMapData(defenceSvsMapJson, 'generic');

describe('central structure assignment targets', () => {
  it.each([map, defenceMap])('orients each turret toward the Capital', (mapData) => {
    const capital = mapData.cities.find(({ type }) => type === 'capital');
    expect(capital).toBeDefined();
    if (!capital) return;

    for (const turret of mapData.cities.filter(({ type }) => type === 'turret')) {
      const angle = getTurretHeadingAngle(turret, capital);
      const directionLength = Math.hypot(capital.x - turret.x, capital.y - turret.y);
      expect(Math.cos(angle)).toBeCloseTo((capital.x - turret.x) / directionLength);
      expect(Math.sin(angle)).toBeCloseTo((turret.y - capital.y) / directionLength);
    }
  });

  it.each([map, defenceMap])('keeps Turret 1 just inside the lower Capital hex edge', (mapData) => {
    const turret = mapData.cities.find(({ name }) => name === 'Turret 1');
    const capitalRegion = mapData.regions.find(({ name }) => name === 'Capital');
    expect(turret).toBeDefined();
    expect(capitalRegion).toBeDefined();
    if (!turret || !capitalRegion) return;

    const lowerHexEdge = Math.max(...capitalRegion.points.map(({ y }) => y));
    const gap = lowerHexEdge - (turret.y + turret.height / 2);
    expect(gap).toBeGreaterThanOrEqual(10);
    expect(gap).toBeLessThanOrEqual(16);
  });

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
    expect(getStructureAssignmentLabel('Turret 1', [])).toBe('Turret 1');
    expect(getStructureAssignmentLabel('Water 1', ['VIES'], false)).toBe('VIES');
    expect(getStructureAssignmentLabel('Water 1', [], false)).toBe('');
    expect(getCentralStructureAssignmentTargets(
      map.regions,
      map.cities.map((city) => city.type === 'capital'
        ? { ...city, representation: 'placeholder' }
        : city),
    )).toEqual([]);
  });

  it.each([map, defenceMap])('keeps structure names visible without assignments', (mapData) => {
    const targets = getCentralStructureAssignmentTargets(mapData.regions, mapData.cities);

    expect(targets.length).toBeGreaterThan(0);
    for (const { city } of targets) {
      expect(getStructureAssignmentLabel(city.name, [])).toBe(city.name);
    }
  });

  it('keeps player HQ names visible even when their structure type is hidden', () => {
    const hiddenTypes = ['command-base'] as const;

    expect(shouldShowStructureNameLabel({
      id: 'player-structure-player-1',
      type: 'command-base',
    }, hiddenTypes)).toBe(true);
    expect(shouldShowStructureNameLabel({
      id: 'city-command-base',
      type: 'command-base',
    }, hiddenTypes)).toBe(false);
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

  it('does not mix capital structures with multi-region assignments', () => {
    const targets = getCentralStructureAssignmentTargets(map.regions, map.cities);
    const structureRegionIds = new Set(targets.map(({ region }) => region.id));

    expect(getStructureAwareRegionSelection(
      ['region-001'],
      'structure-city-001',
      structureRegionIds,
    )).toEqual(['structure-city-001']);
    expect(getStructureAwareRegionSelection(
      ['structure-city-001'],
      'region-001',
      structureRegionIds,
    )).toEqual(['region-001']);
    expect(getStructureAwareRegionSelection(
      ['structure-city-001'],
      'structure-city-002',
      structureRegionIds,
    )).toEqual(['structure-city-002']);
  });

  it('limits assignment selection to one region when multi-region assignment is disabled', () => {
    expect(getStructureAwareRegionSelection(
      ['region-001', 'region-002'],
      'region-003',
      new Set(),
      false,
    )).toEqual(['region-003']);
  });
});
