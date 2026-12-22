import type { Point, Region } from './interactiveMapData';

export interface RegionAdjacency {
  firstRegionId: string;
  secondRegionId: string;
  sharedSegments: { start: Point; end: Point }[];
}

export interface RegionAllianceLabelGroup {
  regionIds: string[];
  allianceTags: string[];
  center: Point;
}

export type ConcentricRegionBand = 'central' | 'middle' | 'outer';

export function getConcentricRegionBand(regionId: string): ConcentricRegionBand | null {
  const match = /^region-(\d+)$/.exec(regionId);
  if (!match) return null;
  const regionNumber = Number(match[1]);
  if (regionNumber >= 38) return 'outer';
  if (regionNumber === 37) return 'central';
  if (regionNumber >= 1 && regionNumber <= 36) return 'middle';
  return null;
}

const GEOMETRY_TOLERANCE = 0.1;

function getSharedSegment(
  firstStart: Point,
  firstEnd: Point,
  secondStart: Point,
  secondEnd: Point,
): { start: Point; end: Point } | null {
  const deltaX = firstEnd.x - firstStart.x;
  const deltaY = firstEnd.y - firstStart.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  if (lengthSquared <= GEOMETRY_TOLERANCE ** 2) return null;

  const length = Math.sqrt(lengthSquared);
  const distanceFromLine = (point: Point) =>
    Math.abs(deltaX * (point.y - firstStart.y) - deltaY * (point.x - firstStart.x)) / length;
  if (
    distanceFromLine(secondStart) > GEOMETRY_TOLERANCE ||
    distanceFromLine(secondEnd) > GEOMETRY_TOLERANCE
  ) {
    return null;
  }

  const project = (point: Point) =>
    ((point.x - firstStart.x) * deltaX + (point.y - firstStart.y) * deltaY) / lengthSquared;
  const overlapStart = Math.max(0, Math.min(project(secondStart), project(secondEnd)));
  const overlapEnd = Math.min(1, Math.max(project(secondStart), project(secondEnd)));
  if ((overlapEnd - overlapStart) * length <= GEOMETRY_TOLERANCE) return null;

  return {
    start: {
      x: firstStart.x + deltaX * overlapStart,
      y: firstStart.y + deltaY * overlapStart,
    },
    end: {
      x: firstStart.x + deltaX * overlapEnd,
      y: firstStart.y + deltaY * overlapEnd,
    },
  };
}

export function getRegionAdjacencies(regions: Region[]): RegionAdjacency[] {
  const visibleRegions = regions.filter((region) => region.visible !== false && region.points.length > 1);
  const adjacencies: RegionAdjacency[] = [];

  for (let firstIndex = 0; firstIndex < visibleRegions.length; firstIndex += 1) {
    const first = visibleRegions[firstIndex];
    const firstMinX = Math.min(...first.points.map((point) => point.x));
    const firstMaxX = Math.max(...first.points.map((point) => point.x));
    const firstMinY = Math.min(...first.points.map((point) => point.y));
    const firstMaxY = Math.max(...first.points.map((point) => point.y));

    for (let secondIndex = firstIndex + 1; secondIndex < visibleRegions.length; secondIndex += 1) {
      const second = visibleRegions[secondIndex];
      if (
        firstMaxX < Math.min(...second.points.map((point) => point.x)) - GEOMETRY_TOLERANCE ||
        firstMinX > Math.max(...second.points.map((point) => point.x)) + GEOMETRY_TOLERANCE ||
        firstMaxY < Math.min(...second.points.map((point) => point.y)) - GEOMETRY_TOLERANCE ||
        firstMinY > Math.max(...second.points.map((point) => point.y)) + GEOMETRY_TOLERANCE
      ) {
        continue;
      }

      const sharedSegments: RegionAdjacency['sharedSegments'] = [];
      for (let firstPointIndex = 0; firstPointIndex < first.points.length; firstPointIndex += 1) {
        const firstStart = first.points[firstPointIndex];
        const firstEnd = first.points[(firstPointIndex + 1) % first.points.length];
        for (let secondPointIndex = 0; secondPointIndex < second.points.length; secondPointIndex += 1) {
          const sharedSegment = getSharedSegment(
            firstStart,
            firstEnd,
            second.points[secondPointIndex],
            second.points[(secondPointIndex + 1) % second.points.length],
          );
          if (sharedSegment) sharedSegments.push(sharedSegment);
        }
      }

      if (sharedSegments.length) {
        adjacencies.push({
          firstRegionId: first.id,
          secondRegionId: second.id,
          sharedSegments,
        });
      }
    }
  }

  return adjacencies;
}

export function getAllianceGroupBoundarySegments(
  regions: Region[],
  adjacencies: RegionAdjacency[],
  regionIds: readonly string[],
): { start: Point; end: Point }[] {
  const groupRegionIds = new Set(regionIds);
  const sharedSegmentsByRegion = new Map<string, { start: Point; end: Point }[]>();

  for (const adjacency of adjacencies) {
    if (!groupRegionIds.has(adjacency.firstRegionId) || !groupRegionIds.has(adjacency.secondRegionId)) {
      continue;
    }

    for (const regionId of [adjacency.firstRegionId, adjacency.secondRegionId]) {
      const sharedSegments = sharedSegmentsByRegion.get(regionId) ?? [];
      sharedSegments.push(...adjacency.sharedSegments);
      sharedSegmentsByRegion.set(regionId, sharedSegments);
    }
  }

  const isSharedEdge = (start: Point, end: Point, sharedSegments: { start: Point; end: Point }[]) =>
    sharedSegments.some((segment) =>
      getSharedSegment(start, end, segment.start, segment.end) !== null);

  return regions
    .filter((region) => groupRegionIds.has(region.id) && region.visible !== false)
    .flatMap((region) => {
      const sharedSegments = sharedSegmentsByRegion.get(region.id) ?? [];
      return region.points.flatMap((start, index) => {
        const end = region.points[(index + 1) % region.points.length];
        return isSharedEdge(start, end, sharedSegments) ? [] : [{ start, end }];
      });
    });
}

function getPolygonAreaAndCentroid(points: Point[]): { area: number; center: Point } {
  let twiceSignedArea = 0;
  let centerX = 0;
  let centerY = 0;
  for (let index = 0; index < points.length; index += 1) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    const cross = current.x * next.y - next.x * current.y;
    twiceSignedArea += cross;
    centerX += (current.x + next.x) * cross;
    centerY += (current.y + next.y) * cross;
  }

  if (Math.abs(twiceSignedArea) <= GEOMETRY_TOLERANCE) {
    const pointCount = Math.max(points.length, 1);
    return {
      area: 0,
      center: {
        x: points.reduce((sum, point) => sum + point.x, 0) / pointCount,
        y: points.reduce((sum, point) => sum + point.y, 0) / pointCount,
      },
    };
  }

  return {
    area: Math.abs(twiceSignedArea) / 2,
    center: {
      x: centerX / (3 * twiceSignedArea),
      y: centerY / (3 * twiceSignedArea),
    },
  };
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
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

function distanceToSegment(point: Point, start: Point, end: Point): number {
  const deltaX = end.x - start.x;
  const deltaY = end.y - start.y;
  const lengthSquared = deltaX * deltaX + deltaY * deltaY;
  const projection = lengthSquared
    ? Math.max(0, Math.min(1, ((point.x - start.x) * deltaX + (point.y - start.y) * deltaY) / lengthSquared))
    : 0;
  return Math.hypot(
    point.x - (start.x + projection * deltaX),
    point.y - (start.y + projection * deltaY),
  );
}

function getBoundaryClearance(point: Point, segments: { start: Point; end: Point }[]): number {
  return Math.min(...segments.map(({ start, end }) => distanceToSegment(point, start, end)));
}

export function getMostInteriorPoint(points: Point[]): Point {
  const fallback = getPolygonAreaAndCentroid(points).center;
  if (points.length < 3) return fallback;

  const minX = Math.min(...points.map(({ x }) => x));
  const maxX = Math.max(...points.map(({ x }) => x));
  const minY = Math.min(...points.map(({ y }) => y));
  const maxY = Math.max(...points.map(({ y }) => y));
  const boundarySegments = points.map((start, index) => ({
    start,
    end: points[(index + 1) % points.length],
  }));
  const sampleCount = 36;
  let bestPoint: Point | null = null;
  let bestClearance = -1;
  const consider = (candidate: Point) => {
    if (!pointInPolygon(candidate, points)) return;
    const clearance = getBoundaryClearance(candidate, boundarySegments);
    if (clearance > bestClearance) {
      bestPoint = candidate;
      bestClearance = clearance;
    }
  };

  consider(fallback);
  for (let xIndex = 0; xIndex < sampleCount; xIndex += 1) {
    for (let yIndex = 0; yIndex < sampleCount; yIndex += 1) {
      consider({
        x: minX + ((xIndex + 0.5) / sampleCount) * (maxX - minX),
        y: minY + ((yIndex + 0.5) / sampleCount) * (maxY - minY),
      });
    }
  }
  return bestPoint ?? fallback;
}

export function getAllianceGroupLabelCenter(
  group: RegionAllianceLabelGroup,
  regions: Region[],
  boundarySegments: { start: Point; end: Point }[],
  obstacles: Array<{ point: Point; radius: number }>,
  structureClearance = 20,
): Point {
  if (!obstacles.length || !boundarySegments.length) return group.center;
  const groupRegions = regions.filter(({ id }) => group.regionIds.includes(id));
  if (!groupRegions.length) return group.center;

  const groupPoints = groupRegions.flatMap(({ points }) => points);
  const minX = Math.min(...groupPoints.map(({ x }) => x));
  const maxX = Math.max(...groupPoints.map(({ x }) => x));
  const minY = Math.min(...groupPoints.map(({ y }) => y));
  const maxY = Math.max(...groupPoints.map(({ y }) => y));
  let bestInterior: Point | null = null;
  let bestAny: Point | null = null;
  let bestInteriorDistance = Number.POSITIVE_INFINITY;
  let bestAnyDistance = Number.POSITIVE_INFINITY;
  const consider = (candidate: Point) => {
    if (!groupRegions.some(({ points }) => pointInPolygon(candidate, points))) return;
    const centerDistance = Math.hypot(
      candidate.x - group.center.x,
      candidate.y - group.center.y,
    );
    const obstacleClearance = Math.min(...obstacles.map(({ point, radius }) =>
      Math.hypot(candidate.x - point.x, candidate.y - point.y) - radius));
    if (centerDistance < bestAnyDistance) {
      bestAny = candidate;
      bestAnyDistance = centerDistance;
    }
    if (
      getBoundaryClearance(candidate, boundarySegments) >= structureClearance
      && obstacleClearance >= structureClearance
      && centerDistance < bestInteriorDistance
    ) {
      bestInterior = candidate;
      bestInteriorDistance = centerDistance;
    }
  };

  consider(group.center);
  const sampleCount = 36;
  for (let xIndex = 0; xIndex < sampleCount; xIndex += 1) {
    for (let yIndex = 0; yIndex < sampleCount; yIndex += 1) {
      consider({
        x: minX + ((xIndex + 0.5) / sampleCount) * (maxX - minX),
        y: minY + ((yIndex + 0.5) / sampleCount) * (maxY - minY),
      });
    }
  }
  return bestInterior ?? bestAny ?? group.center;
}

function findNearestInteriorPoint(target: Point, regions: Region[]): Point {
  let nearest: Point | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;
  const consider = (point: Point, region: Region) => {
    if (!pointInPolygon(point, region.points)) return;
    const deltaX = point.x - target.x;
    const deltaY = point.y - target.y;
    const distance = deltaX * deltaX + deltaY * deltaY;
    if (distance < nearestDistance) {
      nearest = point;
      nearestDistance = distance;
    }
  };

  for (const region of regions) {
    const centroid = getPolygonAreaAndCentroid(region.points).center;
    consider(centroid, region);
    if (nearest && nearestDistance === 0) return nearest;
    if (pointInPolygon(centroid, region.points)) continue;

    const minX = Math.min(...region.points.map(({ x }) => x));
    const maxX = Math.max(...region.points.map(({ x }) => x));
    const minY = Math.min(...region.points.map(({ y }) => y));
    const maxY = Math.max(...region.points.map(({ y }) => y));
    const samplesPerAxis = 32;
    for (let xIndex = 0; xIndex < samplesPerAxis; xIndex += 1) {
      for (let yIndex = 0; yIndex < samplesPerAxis; yIndex += 1) {
        consider({
          x: minX + ((xIndex + 0.5) / samplesPerAxis) * (maxX - minX),
          y: minY + ((yIndex + 0.5) / samplesPerAxis) * (maxY - minY),
        }, region);
      }
    }
  }

  return nearest ?? target;
}

export function groupAdjacentAllianceRegions(
  regions: Region[],
  adjacencies: RegionAdjacency[],
  allianceTagsByRegion: ReadonlyMap<string, readonly string[]>,
  separateConcentricRegionBands = false,
): RegionAllianceLabelGroup[] {
  const regionsById = new Map(regions.map((region) => [region.id, region]));
  const tagsBySignature = new Map<string, string[]>();
  const neighborsByRegion = new Map<string, Set<string>>();
  const getRegionBand = (regionId: string): ConcentricRegionBand | null =>
    separateConcentricRegionBands ? getConcentricRegionBand(regionId) : null;

  for (const [regionId, tags] of allianceTagsByRegion) {
    if (!tags.length) continue;
    const uniqueSortedTags = [...new Set(tags)].sort();
    tagsBySignature.set(regionId, uniqueSortedTags);
  }

  for (const adjacency of adjacencies) {
    if (!tagsBySignature.has(adjacency.firstRegionId) || !tagsBySignature.has(adjacency.secondRegionId)) continue;
    if (
      separateConcentricRegionBands &&
      getRegionBand(adjacency.firstRegionId) !== getRegionBand(adjacency.secondRegionId)
    ) continue;
    for (const [regionId, neighborId] of [
      [adjacency.firstRegionId, adjacency.secondRegionId],
      [adjacency.secondRegionId, adjacency.firstRegionId],
    ]) {
      const neighbors = neighborsByRegion.get(regionId) ?? new Set<string>();
      neighbors.add(neighborId);
      neighborsByRegion.set(regionId, neighbors);
    }
  }

  const signatureByRegion = new Map<string, string>();
  for (const [regionId, tags] of tagsBySignature) {
    signatureByRegion.set(regionId, JSON.stringify(tags));
  }

  const visited = new Set<string>();
  const groups: RegionAllianceLabelGroup[] = [];
  for (const regionId of tagsBySignature.keys()) {
    if (visited.has(regionId)) continue;
    const signature = signatureByRegion.get(regionId);
    const pending = [regionId];
    const memberIds: string[] = [];
    visited.add(regionId);

    while (pending.length) {
      const currentId = pending.pop()!;
      memberIds.push(currentId);
      for (const neighborId of neighborsByRegion.get(currentId) ?? []) {
        if (visited.has(neighborId) || signatureByRegion.get(neighborId) !== signature) continue;
        visited.add(neighborId);
        pending.push(neighborId);
      }
    }

    let totalArea = 0;
    let weightedX = 0;
    let weightedY = 0;
    for (const memberId of memberIds) {
      const region = regionsById.get(memberId);
      if (!region || !region.points.length) continue;
      const { area, center } = getPolygonAreaAndCentroid(region.points);
      if (area > 0) {
        totalArea += area;
        weightedX += center.x * area;
        weightedY += center.y * area;
      } else {
        weightedX += center.x;
        weightedY += center.y;
      }
    }

    const center = totalArea > 0
      ? { x: weightedX / totalArea, y: weightedY / totalArea }
      : { x: weightedX / memberIds.length, y: weightedY / memberIds.length };
    const memberRegions = memberIds
      .map((memberId) => regionsById.get(memberId))
      .filter((region): region is Region => Boolean(region));
    const labelCenter = memberRegions.some((region) => pointInPolygon(center, region.points))
      ? center
      : findNearestInteriorPoint(center, memberRegions);

    groups.push({
      regionIds: memberIds,
      allianceTags: tagsBySignature.get(regionId) ?? [],
      center: labelCenter,
    });
  }

  return groups;
}
