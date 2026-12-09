import { customFetch } from '@/lib/api-client/custom-fetch';

export interface PersonalMapAlliance {
  id: string;
  tag: string;
  name: string;
  color: string;
}

export function getPersonalMapAllianceTag(
  allianceId: string | null,
  alliances: Pick<PersonalMapAlliance, 'id' | 'tag'>[],
): string | null {
  if (allianceId === null) return null;
  return alliances.find((alliance) => alliance.id === allianceId)?.tag ?? allianceId;
}

export interface PersonalMapAssignment {
  regionId: string;
  allianceId: string;
}

export interface PersonalMapData {
  exists: true;
  alliances: PersonalMapAlliance[];
  initialAssignments: PersonalMapAssignment[];
  finalAssignments: PersonalMapAssignment[];
  shared: boolean;
}

export type SharedPersonalMapData = Omit<PersonalMapData, 'shared'>;

export interface NoPersonalMap {
  exists: false;
}

export type PersonalMapResponse = PersonalMapData | NoPersonalMap;

export interface PersonalMapAllianceInput {
  tag: string;
  name: string;
  color: string;
}

export type PersonalMapAssignmentStage = 'initial' | 'final';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parsePersonalMapAlliance(value: unknown): PersonalMapAlliance {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || typeof value.name !== 'string'
    || typeof value.color !== 'string'
    || !/^#[0-9a-f]{6}$/i.test(value.color)
  ) {
    throw new Error('The saved personal map contains invalid alliance data.');
  }
  const tag = typeof value.tag === 'string' && value.tag.trim()
    ? value.tag.trim().toUpperCase()
    : value.name.trim().slice(0, 24).toUpperCase();
  return { id: value.id, tag, name: value.name, color: value.color };
}

function parsePersonalMapAssignments(value: unknown): PersonalMapAssignment[] {
  if (!Array.isArray(value)) {
    throw new Error('The saved personal map contains invalid assignments.');
  }
  return value.map((assignment) => {
    if (
      !isRecord(assignment)
      || typeof assignment.regionId !== 'string'
      || typeof assignment.allianceId !== 'string'
    ) {
      throw new Error('The saved personal map contains invalid assignments.');
    }
    return { regionId: assignment.regionId, allianceId: assignment.allianceId };
  });
}

export function parsePersonalMapResponse(value: unknown): PersonalMapResponse {
  if (!isRecord(value)) throw new Error('The personal map response is invalid.');
  if (value.exists === false) return { exists: false };
  if (
    value.exists !== true
    || !Array.isArray(value.alliances)
    || typeof value.shared !== 'boolean'
  ) {
    throw new Error('The personal map response is invalid.');
  }
  return {
    exists: true,
    alliances: value.alliances.map(parsePersonalMapAlliance),
    initialAssignments: parsePersonalMapAssignments(value.initialAssignments),
    finalAssignments: parsePersonalMapAssignments(value.finalAssignments),
    shared: value.shared,
  };
}

export function parseSharedPersonalMapResponse(value: unknown): SharedPersonalMapData {
  if (!isRecord(value) || 'shared' in value) {
    throw new Error('The shared personal map response is invalid.');
  }
  const parsed = parsePersonalMapResponse({ ...value, exists: true, shared: false });
  if (!parsed.exists) throw new Error('The shared personal map response is invalid.');
  const { shared: _shared, ...map } = parsed;
  return map;
}

async function requestPersonalMap(path: string, options: RequestInit = {}): Promise<PersonalMapData> {
  const response = parsePersonalMapResponse(await customFetch<unknown>(path, {
    ...options,
    responseType: 'json',
  }));
  if (!response.exists) throw new Error('The personal map was not returned after saving.');
  return response;
}

export async function getPersonalMap(signal?: AbortSignal): Promise<PersonalMapResponse> {
  return parsePersonalMapResponse(await customFetch<unknown>('/api/map', {
    method: 'GET',
    responseType: 'json',
    signal,
  }));
}

export function createPersonalMap(alliances: PersonalMapAllianceInput): Promise<PersonalMapData>;
export function createPersonalMap(alliances: PersonalMapAllianceInput[]): Promise<PersonalMapData>;
export function createPersonalMap(alliances: PersonalMapAllianceInput | PersonalMapAllianceInput[]) {
  return requestPersonalMap('/api/map', {
    method: 'POST',
    body: JSON.stringify({ alliances: Array.isArray(alliances) ? alliances : [alliances] }),
  });
}

export function savePersonalMapAssignments(
  stage: PersonalMapAssignmentStage,
  assignments: PersonalMapAssignment[],
): Promise<PersonalMapData> {
  return requestPersonalMap('/api/map/assignments', {
    method: 'PUT',
    body: JSON.stringify({ stage, assignments }),
  });
}

export function addPersonalMapAlliance(alliance: PersonalMapAllianceInput): Promise<PersonalMapData> {
  return requestPersonalMap('/api/map/alliances', {
    method: 'POST',
    body: JSON.stringify(alliance),
  });
}

export function updatePersonalMapAlliance(
  allianceId: string,
  alliance: PersonalMapAllianceInput,
): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/alliances/${encodeURIComponent(allianceId)}`, {
    method: 'PATCH',
    body: JSON.stringify(alliance),
  });
}

export function deletePersonalMapAlliance(allianceId: string): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/alliances/${encodeURIComponent(allianceId)}`, {
    method: 'DELETE',
  });
}

export interface PersonalMapShareLink {
  shared: true;
  url: string;
  token: string;
}

export async function createPersonalMapShare(): Promise<PersonalMapShareLink> {
  const response = await customFetch<unknown>('/api/map/share', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  if (
    !isRecord(response)
    || response.shared !== true
    || typeof response.url !== 'string'
    || typeof response.token !== 'string'
  ) {
    throw new Error('The share-link response is invalid.');
  }
  return { shared: true, url: response.url, token: response.token };
}

export async function revokePersonalMapShare(): Promise<void> {
  const response = await customFetch<unknown>('/api/map/share', {
    method: 'DELETE',
  });
  if (!isRecord(response) || response.shared !== false) {
    throw new Error('The share-revocation response is invalid.');
  }
}

export async function getSharedPersonalMap(
  token: string,
  signal?: AbortSignal,
): Promise<SharedPersonalMapData> {
  return parseSharedPersonalMapResponse(await customFetch<unknown>(
    `/api/map/shared/${encodeURIComponent(token)}`,
    {
      method: 'GET',
      responseType: 'json',
      signal,
    },
  ));
}
