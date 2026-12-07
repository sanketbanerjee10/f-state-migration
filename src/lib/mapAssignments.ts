import { customFetch } from '@/lib/api-client/custom-fetch';
import type { ActiveAlliance } from '@/lib/api-client';
import type { Region } from './interactiveMapData';

export interface RegionAllianceAssignment {
  regionId: string;
  allianceTag: string | null;
}

export type MapAssignmentStage = 'initial' | 'final';
export type MapViewMode = MapAssignmentStage | 'both';

export function isUnassignedInBothStages(
  regionId: string,
  initialAssignments: ReadonlyMap<string, string | null>,
  finalAssignments: ReadonlyMap<string, string | null>,
): boolean {
  return (initialAssignments.get(regionId) ?? null) === null &&
    (finalAssignments.get(regionId) ?? null) === null;
}

export interface MapAssignmentsResponse {
  initialAssignments: RegionAllianceAssignment[];
  finalAssignments: RegionAllianceAssignment[];
}

export interface MapAssignmentUpdate {
  stage: MapAssignmentStage;
  assignments: RegionAllianceAssignment[];
}

function isAssignmentList(value: unknown): value is RegionAllianceAssignment[] {
  return Array.isArray(value) && value.every((assignment) => {
    if (typeof assignment !== 'object' || assignment === null) return false;
    const record = assignment as Record<string, unknown>;
    return typeof record.regionId === 'string' &&
      (typeof record.allianceTag === 'string' || record.allianceTag === null);
  });
}

export function parseMapAssignmentsResponse(value: unknown): MapAssignmentsResponse {
  if (typeof value !== 'object' || value === null) {
    throw new Error('The saved map response is invalid.');
  }
  const response = value as Record<string, unknown>;
  if (isAssignmentList(response.initialAssignments) && isAssignmentList(response.finalAssignments)) {
    return {
      initialAssignments: response.initialAssignments,
      finalAssignments: response.finalAssignments,
    };
  }
  if (isAssignmentList(response.assignments)) {
    return { initialAssignments: [], finalAssignments: response.assignments };
  }
  throw new Error('The saved map response is invalid.');
}

export interface MapAllianceRegionGroup {
  id: string;
  tag: string | null;
  name: string;
  color: string;
  regions: Pick<Region, 'id' | 'name' | 'allianceId'>[];
}

export const MAP_ASSIGNMENTS_QUERY_KEY = ['map', 'assignments'] as const;

export function groupRegionsByAlliance(
  regions: Pick<Region, 'id' | 'name' | 'allianceId'>[],
  alliances: ActiveAlliance[],
): MapAllianceRegionGroup[] {
  const groups = alliances.map((alliance): MapAllianceRegionGroup => ({
    id: String(alliance.id),
    tag: alliance.tag,
    name: alliance.name,
    color: alliance.color,
    regions: [],
  }));
  const groupsByTag = new Map(groups.map((group) => [group.tag, group]));

  for (const region of regions) {
    if (region.allianceId === null) continue;

    let group = groupsByTag.get(region.allianceId);
    if (!group) {
      group = {
        id: region.allianceId,
        tag: region.allianceId,
        name: region.allianceId,
        color: '#718096',
        regions: [],
      };
      groups.push(group);
      groupsByTag.set(region.allianceId, group);
    }
    group.regions.push(region);
  }

  return groups;
}

export function getMapAssignments(signal?: AbortSignal): Promise<MapAssignmentsResponse> {
  return customFetch<unknown>('/api/map', {
    method: 'GET',
    responseType: 'json',
    signal,
  }).then(parseMapAssignmentsResponse);
}

export function replaceMapAssignments(
  update: MapAssignmentUpdate,
): Promise<MapAssignmentsResponse> {
  return customFetch<unknown>('/api/admin/map', {
    method: 'PUT',
    responseType: 'json',
    body: JSON.stringify(update),
  }).then(parseMapAssignmentsResponse);
}
