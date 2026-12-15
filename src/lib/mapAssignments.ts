import { customFetch } from '@/lib/api-client/custom-fetch';
import type { ActiveAlliance } from '@/lib/api-client';
import type { Region } from './interactiveMapData';

export interface RegionAllianceAssignment {
  regionId: string;
  allianceTags: string[];
}

export type MapAssignmentStage = 'initial' | 'final';
export type MapViewMode = MapAssignmentStage | 'both';

export function getAllianceDetailsAssignmentStage(mapMode: MapViewMode): MapAssignmentStage {
  return mapMode === 'initial' ? 'initial' : 'final';
}

export function isUnassignedInBothStages(
  regionId: string,
  initialAssignments: ReadonlyMap<string, string[]>,
  finalAssignments: ReadonlyMap<string, string[]>,
): boolean {
  return (initialAssignments.get(regionId)?.length ?? 0) === 0 &&
    (finalAssignments.get(regionId)?.length ?? 0) === 0;
}

export interface MapAssignmentsResponse {
  initialAssignments: RegionAllianceAssignment[];
  finalAssignments: RegionAllianceAssignment[];
}

export interface MapAssignmentUpdate {
  stage: MapAssignmentStage;
  assignments: RegionAllianceAssignment[];
}

function parseAssignmentList(value: unknown): RegionAllianceAssignment[] | null {
  if (!Array.isArray(value)) return null;
  const assignments: RegionAllianceAssignment[] = [];
  for (const assignment of value) {
    if (typeof assignment !== 'object' || assignment === null) return null;
    const record = assignment as Record<string, unknown>;
    if (typeof record.regionId !== 'string') return null;
    if (Array.isArray(record.allianceTags) &&
      record.allianceTags.every((tag) => typeof tag === 'string') &&
      new Set(record.allianceTags).size === record.allianceTags.length) {
      assignments.push({ regionId: record.regionId, allianceTags: record.allianceTags as string[] });
      continue;
    }
    if (typeof record.allianceTag === 'string' || record.allianceTag === null) {
      assignments.push({
        regionId: record.regionId,
        allianceTags: record.allianceTag === null ? [] : [record.allianceTag],
      });
      continue;
    }
    return null;
  }
  return assignments;
}

export function parseMapAssignmentsResponse(value: unknown): MapAssignmentsResponse {
  if (typeof value !== 'object' || value === null) {
    throw new Error('The saved map response is invalid.');
  }
  const response = value as Record<string, unknown>;
  const initialAssignments = parseAssignmentList(response.initialAssignments);
  const finalAssignments = parseAssignmentList(response.finalAssignments);
  if (initialAssignments && finalAssignments) {
    return {
      initialAssignments,
      finalAssignments,
    };
  }
  const assignments = parseAssignmentList(response.assignments);
  if (assignments) {
    return { initialAssignments: [], finalAssignments: assignments };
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
export const PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY = ['map', 'assignments', 'public'] as const;
export const PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS = 60 * 60 * 1000;
const PUBLIC_MAP_ASSIGNMENTS_STORAGE_KEY = 'state565_public_map_assignments';

interface CachedPublicMapAssignments {
  cachedAt: number;
  assignments: MapAssignmentsResponse;
}

function getMapAssignmentsQueryKey(isPublicMap: boolean) {
  return isPublicMap ? PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY : MAP_ASSIGNMENTS_QUERY_KEY;
}

export function getMapAssignmentsQueryOptions(isPublicMap: boolean) {
  return {
    queryKey: getMapAssignmentsQueryKey(isPublicMap),
    staleTime: isPublicMap ? PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS : undefined,
    gcTime: isPublicMap ? PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS : undefined,
  };
}

function readPublicMapAssignmentsCache(
  allowExpired = false,
): CachedPublicMapAssignments | null {
  try {
    const raw = localStorage.getItem(PUBLIC_MAP_ASSIGNMENTS_STORAGE_KEY);
    if (!raw) return null;

    const cached: unknown = JSON.parse(raw);
    if (typeof cached !== 'object' || cached === null || Array.isArray(cached)) return null;

    const entry = cached as Record<string, unknown>;
    const age = Date.now() - Number(entry.cachedAt);
    if (!Number.isFinite(age) || age < 0) {
      return null;
    }
    if (!allowExpired && age >= PUBLIC_MAP_ASSIGNMENTS_CACHE_TTL_MS) {
      return null;
    }

    return {
      cachedAt: Number(entry.cachedAt),
      assignments: parseMapAssignmentsResponse(entry.assignments),
    };
  } catch {
    return null;
  }
}

export function writePublicMapAssignmentsCache(assignments: MapAssignmentsResponse): void {
  try {
    const cached: CachedPublicMapAssignments = { cachedAt: Date.now(), assignments };
    localStorage.setItem(PUBLIC_MAP_ASSIGNMENTS_STORAGE_KEY, JSON.stringify(cached));
  } catch {
    // Keep map loading available when browser storage is unavailable.
  }
}

export async function getCachedPublicMapAssignments(signal?: AbortSignal): Promise<MapAssignmentsResponse> {
  const cached = readPublicMapAssignmentsCache();
  if (cached) return cached.assignments;

  const staleCached = readPublicMapAssignmentsCache(true);
  try {
    const assignments = await getMapAssignments(signal);
    writePublicMapAssignmentsCache(assignments);
    return assignments;
  } catch (error) {
    if (staleCached && !signal?.aborted) return staleCached.assignments;
    throw error;
  }
}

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

export function assignmentsToMap(
  assignments: readonly RegionAllianceAssignment[],
): Map<string, string[]> {
  const result = new Map<string, string[]>();
  for (const { regionId, allianceTags } of assignments) {
    result.set(regionId, [...new Set([...(result.get(regionId) ?? []), ...allianceTags])]);
  }
  return result;
}

export function toggleAllianceAssignment(
  currentAllianceTags: readonly string[],
  allianceTag: string | null,
): string[] {
  if (allianceTag === null) return [];
  return currentAllianceTags.includes(allianceTag)
    ? currentAllianceTags.filter((currentTag) => currentTag !== allianceTag)
    : [...currentAllianceTags, allianceTag];
}

export function getMapAssignments(signal?: AbortSignal): Promise<MapAssignmentsResponse> {
  return customFetch<unknown>('/api/map/assignments', {
    method: 'GET',
    responseType: 'json',
    signal,
  }).then(parseMapAssignmentsResponse).catch((error: unknown) => {
    if (signal?.aborted) throw error;
    const cached = readPublicMapAssignmentsCache(true);
    if (cached) return cached.assignments;
    throw error;
  });
}

export function replaceMapAssignments(
  update: MapAssignmentUpdate,
): Promise<MapAssignmentsResponse> {
  return customFetch<unknown>('/api/admin/map/assignments', {
    method: 'PUT',
    responseType: 'json',
    body: JSON.stringify(update),
  }).then(parseMapAssignmentsResponse);
}
