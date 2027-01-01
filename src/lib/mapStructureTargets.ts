import {
  isCanyonThreeStructureType,
  isCanyonStructureType,
  isVolcanoStructureType,
  type City,
  type Point,
  type Region,
} from './interactiveMapData';

export interface MapStructureAssignmentTarget {
  centralRegionId?: string;
  city: City;
  region: Region;
  sectorRegions?: Region[];
  labelPoint?: Point;
  regionLabelPoint?: Point;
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

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (!lengthSquared) return Math.hypot(point.x - start.x, point.y - start.y);
  const projection = Math.max(0, Math.min(1,
    ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / lengthSquared));
  const closestX = start.x + projection * deltaX;
  const closestY = start.y + projection * deltaY;
  return Math.hypot(point.x - closestX, point.y - closestY);
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let index = 0, previousIndex = polygon.length - 1;
    index < polygon.length;
    previousIndex = index, index += 1) {
    const current = polygon[index];
    const previous = polygon[previousIndex];
    if ((current.y > point.y) !== (previous.y > point.y) &&
      point.x < ((previous.x - current.x) * (point.y - current.y)) / (previous.y - current.y) + current.x) {
      inside = !inside;
    }
  }
  return inside;
}

function getInsideLabelPoint(desired: Point, city: City, region: Region): Point {
  if (pointInPolygon(desired, region.points)) return desired;
  const deltaX = desired.x - city.x;
  const deltaY = desired.y - city.y;
  const length = Math.hypot(deltaX, deltaY);
  if (!length) return city;
  for (let step = 0.95; step >= 0.05; step -= 0.05) {
    const candidate = {
      x: city.x + deltaX * step,
      y: city.y + deltaY * step,
      z: desired.z,
    };
    if (pointInPolygon(candidate, region.points)) return candidate;
  }
  return city;
}

function getInscribedCircleRadius(city: City, region: Region): number {
  const boundaryDistance = Math.min(...region.points.map((start, index) =>
    distanceToSegment(city, start, region.points[(index + 1) % region.points.length])));
  const maxRadius = Math.max(
    40,
    Math.min(boundaryDistance - 24, city.width * 1.05),
  );
  const boundedRadius = pointInPolygon(city, region.points)
    ? maxRadius
    : Math.max(40, maxRadius * 0.5);
  return boundedRadius;
}

function createVolcanoSectorRegions(city: City, sourceRegion: Region): Region[] {
  const sectorCount = 16;
  const outerRadius = city.type === 'lava-pool'
    ? 60
    : getInscribedCircleRadius(city, sourceRegion) * 1.2;
  const hitScale = city.type === 'lava-pool'
    ? 0.6
    : 0.45;
  const structureHitRadius = Math.max(city.width, city.height) * hitScale / 2;
  const gap = city.type === 'lava-pool'
    ? 4
    : city.type === 'volcano'
      ? 12
      : 10;
  const innerRadius = structureHitRadius + gap;
  return Array.from({ length: sectorCount }, (_, sectorIndex) => {
    const startAngle = (sectorIndex / sectorCount) * Math.PI * 2 - Math.PI / 2;
    const endAngle = ((sectorIndex + 1) / sectorCount) * Math.PI * 2 - Math.PI / 2;
    const arcSteps = 3;
    const points: Point[] = [{
      x: city.x + Math.cos(startAngle) * innerRadius,
      y: city.y + Math.sin(startAngle) * innerRadius,
    }];
    for (let step = 0; step <= arcSteps; step += 1) {
      const angle = startAngle + ((endAngle - startAngle) * step) / arcSteps;
      const desiredPoint = {
        x: city.x + Math.cos(angle) * outerRadius,
        y: city.y + Math.sin(angle) * outerRadius,
      };
      points.push(getInsideLabelPoint(desiredPoint, city, sourceRegion));
    }
    points.push({
      x: city.x + Math.cos(endAngle) * innerRadius,
      y: city.y + Math.sin(endAngle) * innerRadius,
    });
    return {
      id: `sector-${city.id}-${String(sectorIndex + 1).padStart(2, '0')}`,
      name: `${city.name} Sector ${sectorIndex + 1}`,
      points,
      allianceId: null,
      visible: true,
      cityId: city.id,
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
    const sourceRegion = regions.find(({ id }) => id === city.regionId);
    if (!sourceRegion) return [];

    const mainStructure = city.type !== 'lava-pool';
    const hitScale = mainStructure ? 0.45 : 0.6;
    const outerRadius = getInscribedCircleRadius(city, sourceRegion);
    const offset = city.labelOffset ?? { x: 0, y: outerRadius + 14 };
    const desiredLabelPoint = {
      x: city.x + offset.x,
      y: city.y + offset.y,
    };
    const labelPoint = city.labelPoint
      ? getInsideLabelPoint(city.labelPoint, city, sourceRegion)
      : getInsideLabelPoint(desiredLabelPoint, city, sourceRegion);
    const regionLabelOffset = city.regionLabelOffset ?? { x: 0, y: 0 };
    const desiredRegionLabelPoint = {
      x: city.x + regionLabelOffset.x,
      y: city.y + regionLabelOffset.y,
    };
    const regionLabelPoint = getInsideLabelPoint(desiredRegionLabelPoint, city, sourceRegion);
    return [{
      city,
      hitScale,
      sectorRegions: createVolcanoSectorRegions(city, sourceRegion),
      labelPoint,
      regionLabelPoint,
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

export function getCanyonStructureAssignmentTargets(
  _regions: Region[],
  cities: City[],
): MapStructureAssignmentTarget[] {
  return cities.flatMap((city) => {
    if (!isCanyonStructureType(city.type) && !isCanyonThreeStructureType(city.type)) return [];
    return [{
      city,
      region: {
        id: `structure-${city.id}`,
        name: city.name,
        points: createCirclePoints(city),
        allianceId: null,
        visible: true,
        cityId: city.id,
      },
      hitScale: 1,
    }];
  });
}

export function getAssignableMapRegions(
  regions: Region[],
  structureTargets: MapStructureAssignmentTarget[],
): Region[] {
  const centralRegionId = structureTargets.find(({ centralRegionId: id }) => id)?.centralRegionId;
  const volcanoRegionIds = new Set(
    structureTargets
      .filter(({ city }) => isVolcanoStructureType(city.type))
      .map(({ city }) => city.regionId)
      .filter((regionId): regionId is string => Boolean(regionId)),
  );
  return [
    ...regions.filter((region) =>
      region.id !== centralRegionId && !volcanoRegionIds.has(region.id)),
    ...structureTargets.flatMap(({ region, sectorRegions }) =>
      sectorRegions ? [...sectorRegions, region] : [region]),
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
  includeStructureName = true,
): string {
  if (!includeStructureName) return allianceTags.join(' / ');
  return allianceTags.length ? `${structureName}: ${allianceTags.join(' / ')}` : structureName;
}

export function shouldShowStructureNameLabel(
  city: Pick<City, 'id' | 'type'>,
  hiddenTypes: readonly City['type'][],
): boolean {
  return city.id.startsWith('player-structure-') || !hiddenTypes.includes(city.type);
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
