import { customFetch } from '@/lib/api-client/custom-fetch';
import type { ActiveAlliance } from '@/lib/api-client';
import type { Region } from './interactiveMapData';

export interface RegionAllianceAssignment {
  regionId: string;
  allianceTag: string | null;
}

export interface MapAssignmentsResponse {
  assignments: RegionAllianceAssignment[];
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
  return customFetch<MapAssignmentsResponse>('/api/map', {
    method: 'GET',
    responseType: 'json',
    signal,
  });
}

export function replaceMapAssignments(
  assignments: RegionAllianceAssignment[],
): Promise<MapAssignmentsResponse> {
  return customFetch<MapAssignmentsResponse>('/api/admin/map', {
    method: 'PUT',
    responseType: 'json',
    body: JSON.stringify({ assignments }),
  });
}
