import { describe, expect, it } from 'vitest';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
  getVolcanoStructureAssignmentTargets,
  isPointInStructureTarget,
  toggleStructureAllianceAssignment,
} from '@/lib/mapStructureTargets';
import volcanoWarSourceMap from '@/lib/maps/volcano-war-map.json';
import { volcanoWarMapDefinition } from '@/pages/VolcanoWarMapPage';

function containsPoint(point: { x: number; y: number }, polygon: Array<{ x: number; y: number }>): boolean {
  let inside = false;
  for (let index = 0, previousIndex = polygon.length - 1; index < polygon.length; previousIndex = index, index += 1) {
    const current = polygon[index];
    const previous = polygon[previousIndex];
    if ((current.y > point.y) !== (previous.y > point.y) &&
      point.x < ((previous.x - current.x) * (point.y - current.y)) / (previous.y - current.y) + current.x) {
      inside = !inside;
    }
  }
  return inside;
}

describe('Volcano War map definition', () => {
  it('uses 16 assignable sectors around each structure and exposes separate structure assignments', () => {
    expect(volcanoWarMapDefinition.mapWidth).toBeLessThan(volcanoWarSourceMap.mapWidth);
    expect(volcanoWarMapDefinition.mapHeight).toBeLessThan(volcanoWarSourceMap.mapHeight);
    expect(volcanoWarMapDefinition.regions).toHaveLength(10);
    expect(volcanoWarMapDefinition.cities).toHaveLength(10);
    expect(volcanoWarMapDefinition.cities.map(({ name, type }) => [name, type])).toEqual([
      ['Blackridge Volcano', 'volcano'],
      ['Energy Tower', 'energy-tower'],
      ['Lava Furnace', 'lava-furnace'],
      ['Radiation Warehouse', 'radiation-warehouse'],
      ['Lava Pool 5', 'lava-pool'],
      ['Lava Pool 6', 'lava-pool'],
      ['Lava Pool 7', 'lava-pool'],
      ['Lava Pool 8', 'lava-pool'],
      ['Lava Pool 9', 'lava-pool'],
      ['Lava Pool 10', 'lava-pool'],
    ]);
    const lavaPools = volcanoWarMapDefinition.cities.filter(({ type }) => type === 'lava-pool');
    expect(lavaPools).toHaveLength(6);
    expect(new Set(lavaPools.map(({ width }) => width)).size).toBe(1);
    expect(new Set(lavaPools.map(({ height }) => height)).size).toBe(1);
    expect(lavaPools.every(({ width, height }) => width === 81 && height === 81)).toBe(true);
    expect(Object.fromEntries(volcanoWarMapDefinition.cities.map(({ regionId, type }) => [
      regionId,
      type,
    ]))).toMatchObject({
      'region-003': 'radiation-warehouse',
      'region-004': 'lava-furnace',
    });
    expect(volcanoWarMapDefinition.regions.every((region) =>
      volcanoWarMapDefinition.cities.some((city) =>
        city.id === region.cityId && city.regionId === region.id))).toBe(true);
    expect(volcanoWarMapDefinition.cities.every((city) => {
      const region = volcanoWarMapDefinition.regions.find(({ id }) => id === city.regionId);
      return region ? containsPoint(city, region.points) : false;
    })).toBe(true);
    for (const city of volcanoWarMapDefinition.cities.filter(({ type }) => type === 'lava-pool')) {
      const sourceRegion = volcanoWarSourceMap.regions.find(({ id }) => id === city.regionId);
      const mappedRegion = volcanoWarMapDefinition.regions.find(({ id }) => id === city.regionId);
      expect(sourceRegion).toBeDefined();
      expect(mappedRegion).toBeDefined();
      if (!sourceRegion || !mappedRegion) continue;
      const offsetX = sourceRegion.points[0].x - mappedRegion.points[0].x;
      const offsetY = sourceRegion.points[0].y - mappedRegion.points[0].y;
      expect(city.x).toBeCloseTo(sourceRegion.centroid.x - offsetX);
      expect(city.y).toBeCloseTo(sourceRegion.centroid.y - offsetY);
    }
    expect(volcanoWarMapDefinition.regions.map(({ name }) => name)).toEqual([
      'Blackridge Volcano',
      'Energy Tower',
      'Radiation Warehouse',
      'Lava Furnace',
      'Lava Pool 5',
      'Lava Pool 6',
      'Lava Pool 7',
      'Lava Pool 8',
      'Lava Pool 9',
      'Lava Pool 10',
    ]);

    const centralStructureTargets = getCentralStructureAssignmentTargets(
      volcanoWarMapDefinition.regions,
      volcanoWarMapDefinition.cities,
    );
    const structureTargets = getVolcanoStructureAssignmentTargets(
      volcanoWarMapDefinition.regions,
      volcanoWarMapDefinition.cities,
    );
    const assignableRegions = getAssignableMapRegions(volcanoWarMapDefinition.regions, structureTargets);

    expect(centralStructureTargets).toHaveLength(0);
    expect(structureTargets).toHaveLength(10);
    expect(structureTargets.every(({ region }) => region.points.length === 1)).toBe(true);
    expect(isPointInStructureTarget(
      { x: structureTargets[0].city.x + structureTargets[0].city.width * 0.15, y: structureTargets[0].city.y },
      structureTargets[0],
    )).toBe(true);
    expect(isPointInStructureTarget(
      { x: structureTargets[0].city.x + structureTargets[0].city.width * 0.24, y: structureTargets[0].city.y },
      structureTargets[0],
    )).toBe(false);
    expect(toggleStructureAllianceAssignment(['BLUE'], 'RED')).toEqual(['RED']);
    expect(toggleStructureAllianceAssignment(['RED'], 'RED')).toEqual([]);
    expect(toggleStructureAllianceAssignment(['RED'], null)).toEqual([]);
    expect(assignableRegions.filter(({ id }) => id.startsWith('sector-'))).toHaveLength(160);
    expect(assignableRegions.filter(({ id }) => id.startsWith('structure-'))).toHaveLength(10);
    expect(assignableRegions.map(({ id }) => id)).not.toEqual(expect.arrayContaining(
      volcanoWarMapDefinition.regions.map(({ id }) => id),
    ));
    expect(structureTargets.every(({ sectorRegions }) =>
      sectorRegions?.length === 16)).toBe(true);
    expect(structureTargets.every(({ city, labelPoint, sectorRegions }) => {
      if (!labelPoint || !sectorRegions?.length) return false;
      const sourceRegion = volcanoWarMapDefinition.regions.find(({ id }) => id === city.regionId);
      return Boolean(sourceRegion && containsPoint(labelPoint, sourceRegion.points));
    })).toBe(true);
    expect(structureTargets.every(({ city, labelPoint }) =>
      !labelPoint || Math.hypot(labelPoint.x - city.x, labelPoint.y - city.y) > city.width * 0.25
    )).toBe(true);
    expect(volcanoWarMapDefinition.cities.every((city) =>
      city.labelPoint !== undefined &&
      Number.isFinite(city.labelPoint.x) &&
      Number.isFinite(city.labelPoint.y) &&
      city.labelPoint.z !== undefined &&
      Number.isFinite(city.labelPoint.z),
    )).toBe(true);
    expect(volcanoWarMapDefinition.cities.find(({ id }) => id === 'pool-5')?.labelPoint)
      .toEqual({ x: 665, y: 115, z: 0 });
    expect(structureTargets.every(({ city, hitScale, sectorRegions }) => {
      if (!sectorRegions?.length) return false;
      const structureRadius = Math.max(city.width, city.height) * (hitScale ?? 1) / 2;
      const requiredGap = city.type === 'lava-pool'
        ? 4
        : city.type === 'volcano'
          ? 12
          : 10;
      return sectorRegions.every((sector) => {
        const innerEdgeDistances = sector.points.map((point) =>
          Math.hypot(point.x - city.x, point.y - city.y));
        return Math.min(...innerEdgeDistances) >= structureRadius + requiredGap - 1e-6;
      });
    })).toBe(true);
    expect(structureTargets.every(({ city, labelPoint }) => {
      const sourceRegion = volcanoWarMapDefinition.regions.find(({ id }) => id === city.regionId);
      return Boolean(sourceRegion && labelPoint && containsPoint(labelPoint, sourceRegion.points));
    })).toBe(true);
    expect(structureTargets.every(({ city, sectorRegions }) => {
      const sourceRegion = volcanoWarMapDefinition.regions.find(({ id }) => id === city.regionId);
      if (!sourceRegion || !sectorRegions) return false;
      return sectorRegions.every((sector) =>
        sector.points.every((point) => containsPoint(point, sourceRegion.points)));
    })).toBe(true);
  });
});
