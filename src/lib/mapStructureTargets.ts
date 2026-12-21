import { isVolcanoStructureType, type City, type Point, type Region } from './interactiveMapData';

export interface MapStructureAssignmentTarget {
  centralRegionId?: string;
  city: City;
  region: Region;
  hitScale?: number;
}

export function getTurretHeadingAngle(turret: Point, capital: Point): number {
  return Math.atan2(turret.y - capital.y, capital.x - turret.x);
}

function createCirclePoints(city: City): Point[] {
  return Array.from({ length: 24 }, (_, index) => {
    const angle = (index / 24) * Math.PI * 2;
    return {
      x: city.x + Math.cos(angle) * city.width / 2,
      y: city.y + Math.sin(angle) * city.height / 2,
    };
  });
}

export function getCentralStructureAssignmentTargets(
  regions: Region[],
  cities: City[],
): MapStructureAssignmentTarget[] {
  const capital = cities.find((city) =>
    city.type === 'capital' && city.representation === 'circle' && city.regionId);
  const centralRegionId = capital?.regionId;
  if (!centralRegionId || !regions.some(({ id }) => id === centralRegionId)) return [];

  return cities
    .filter((city) =>
      city.regionId === centralRegionId &&
      city.representation === 'circle' &&
      (city.type === 'capital' || city.type === 'turret'))
    .map((city) => {
      const regionId = `structure-${city.id}`;
      return {
        centralRegionId,
        city,
        region: {
          id: regionId,
          name: city.name,
          points: createCirclePoints(city),
          allianceId: null,
          visible: true,
          cityId: null,
        },
      };
    });
}

export function getVolcanoStructureAssignmentTargets(
  regions: Region[],
  cities: City[],
): MapStructureAssignmentTarget[] {
  return cities.flatMap((city) => {
    if (!isVolcanoStructureType(city.type) || !city.regionId) return [];
    if (!regions.some(({ id }) => id === city.regionId)) return [];

    return [{
      city,
      hitScale: 0.6,
      region: {
        id: `structure-${city.id}`,
        name: city.name,
        points: [{ x: city.x, y: city.y }],
        allianceId: null,
        visible: true,
        cityId: city.id,
      },
    }];
  });
}

export function getAssignableMapRegions(
  regions: Region[],
  structureTargets: MapStructureAssignmentTarget[],
): Region[] {
  const centralRegionId = structureTargets.find(({ centralRegionId: id }) => id)?.centralRegionId;
  return [
    ...regions.filter((region) => region.id !== centralRegionId),
    ...structureTargets.map(({ region }) => region),
  ];
}

export function isPointInStructureTarget(point: Point, target: MapStructureAssignmentTarget): boolean {
  const { city } = target;
  const hitScale = target.hitScale ?? 1;
  const x = (point.x - city.x) / (city.width * hitScale / 2);
  const y = (point.y - city.y) / (city.height * hitScale / 2);
  return x * x + y * y <= 1;
}

export function getStructureAssignmentLabel(
  structureName: string,
  allianceTags: string[],
): string {
  return allianceTags.length ? `${structureName}: ${allianceTags.join(' / ')}` : structureName;
}

export function toggleStructureAllianceAssignment(
  currentAllianceTags: readonly string[],
  allianceTag: string | null,
): string[] {
  if (allianceTag === null || currentAllianceTags[0] === allianceTag) return [];
  return [allianceTag];
}

export function getStructureAwareRegionSelection(
  selectedRegionIds: readonly string[],
  regionId: string,
  structureRegionIds: ReadonlySet<string>,
  allowMultiple = true,
): string[] {
  if (!allowMultiple) return [regionId];
  if (structureRegionIds.has(regionId)
    || selectedRegionIds.some((selectedRegionId) => structureRegionIds.has(selectedRegionId))) {
    return [regionId];
  }
  return selectedRegionIds.includes(regionId)
    ? [...selectedRegionIds]
    : [...selectedRegionIds, regionId];
}
