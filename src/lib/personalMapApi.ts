import { customFetch } from '@/lib/api-client/custom-fetch';

export const MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH = 4;
export const MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH = 32;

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

export interface PersonalMapSummary {
  id: string;
  mapName: string;
  createdAt: string;
  updatedAt: string;
  shareSlug: string | null;
  passwordProtected: boolean;
}

export interface PersonalMapData {
  exists: true;
  id?: string;
  mapName?: string;
  createdAt?: string;
  updatedAt?: string;
  alliances: PersonalMapAlliance[];
  initialAssignments: PersonalMapAssignment[];
  finalAssignments: PersonalMapAssignment[];
  shareToken: string | null;
  shareSlug?: string | null;
  passwordProtected: boolean;
}

export interface PersonalMapRegistrationData {
  mapName: string;
  alliances: PersonalMapAllianceInput[];
  initialAssignments: Array<{ regionId: string; allianceTag: string }>;
  finalAssignments: Array<{ regionId: string; allianceTag: string }>;
}

export function createPersonalMapRegistrationData(map: PersonalMapData): PersonalMapRegistrationData {
  const tagByAllianceId = new Map(map.alliances.map(({ id, tag }) => [id, tag]));
  const toTagAssignments = (assignments: PersonalMapAssignment[]) =>
    assignments.flatMap(({ regionId, allianceId }) => {
      const allianceTag = tagByAllianceId.get(allianceId);
      return allianceTag ? [{ regionId, allianceTag }] : [];
    });

  return {
    mapName: map.mapName ?? 'My map',
    alliances: map.alliances.map(({ tag, name, color }) => ({ tag, name, color })),
    initialAssignments: toTagAssignments(map.initialAssignments),
    finalAssignments: toTagAssignments(map.finalAssignments),
  };
}

export type SharedPersonalMapData = Omit<
  PersonalMapData,
  'shareToken' | 'shareSlug' | 'passwordProtected'
>;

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

function isOptionalString(value: unknown): value is string | null | undefined {
  return value === undefined || value === null || typeof value === 'string';
}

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
    || !isOptionalString(value.id)
    || !isOptionalString(value.mapName)
    || !isOptionalString(value.createdAt)
    || !isOptionalString(value.updatedAt)
    || !isOptionalString(value.shareToken)
    || !isOptionalString(value.shareSlug)
    || (value.passwordProtected !== undefined && typeof value.passwordProtected !== 'boolean')
  ) {
    throw new Error('The personal map response is invalid.');
  }
  return {
    exists: true,
    ...(typeof value.id === 'string' ? { id: value.id } : {}),
    ...(typeof value.mapName === 'string' ? { mapName: value.mapName } : {}),
    ...(typeof value.createdAt === 'string' ? { createdAt: value.createdAt } : {}),
    ...(typeof value.updatedAt === 'string' ? { updatedAt: value.updatedAt } : {}),
    alliances: value.alliances.map(parsePersonalMapAlliance),
    initialAssignments: parsePersonalMapAssignments(value.initialAssignments),
    finalAssignments: parsePersonalMapAssignments(value.finalAssignments),
    shareToken: typeof value.shareToken === 'string' ? value.shareToken : null,
    passwordProtected: value.passwordProtected === true,
    ...(value.shareSlug !== undefined
      ? { shareSlug: typeof value.shareSlug === 'string' ? value.shareSlug : null }
      : {}),
  };
}

export function parseSharedPersonalMapResponse(value: unknown): SharedPersonalMapData {
  if (
    !isRecord(value)
    || 'shareToken' in value
    || 'shareSlug' in value
    || 'passwordProtected' in value
  ) {
    throw new Error('The shared personal map response is invalid.');
  }
  const parsed = parsePersonalMapResponse({
    ...value,
    exists: true,
    shareToken: null,
    passwordProtected: false,
  });
  if (!parsed.exists) throw new Error('The shared personal map response is invalid.');
  const {
    shareToken: _shareToken,
    shareSlug: _shareSlug,
    passwordProtected: _passwordProtected,
    ...map
  } = parsed;
  return map;
}

export function parsePersonalMapListResponse(value: unknown): PersonalMapSummary[] {
  if (!isRecord(value) || !Array.isArray(value.maps)) {
    throw new Error('The personal map list response is invalid.');
  }
  return value.maps.map((item) => {
    if (
      !isRecord(item)
      || typeof item.id !== 'string'
      || typeof item.mapName !== 'string'
      || typeof item.createdAt !== 'string'
      || typeof item.updatedAt !== 'string'
      || !isOptionalString(item.shareSlug)
      || typeof item.passwordProtected !== 'boolean'
    ) {
      throw new Error('The personal map list contains invalid map data.');
    }
    return {
      id: item.id,
      mapName: item.mapName,
      createdAt: item.createdAt,
      updatedAt: item.updatedAt,
      shareSlug: typeof item.shareSlug === 'string' ? item.shareSlug : null,
      passwordProtected: item.passwordProtected,
    };
  });
}

async function requestPersonalMap(path: string, options: RequestInit = {}): Promise<PersonalMapData> {
  const response = parsePersonalMapResponse(await customFetch<unknown>(path, {
    ...options,
    responseType: 'json',
  }));
  if (!response.exists) throw new Error('The personal map was not returned after saving.');
  return response;
}

export async function getPersonalMaps(signal?: AbortSignal): Promise<PersonalMapSummary[]> {
  return parsePersonalMapListResponse(await customFetch<unknown>('/api/map', {
    method: 'GET',
    responseType: 'json',
    signal,
  }));
}

export async function getPersonalMap(mapId: string, signal?: AbortSignal): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/${encodeURIComponent(mapId)}`, {
    method: 'GET',
    signal,
  });
}

export function createPersonalMap(
  mapName: string,
  alliances: PersonalMapAllianceInput[] = [],
): Promise<PersonalMapData> {
  return requestPersonalMap('/api/map', {
    method: 'POST',
    body: JSON.stringify({ mapName, alliances }),
  });
}

export function savePersonalMapAssignments(
  mapId: string,
  stage: PersonalMapAssignmentStage,
  assignments: PersonalMapAssignment[],
): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/${encodeURIComponent(mapId)}/assignments`, {
    method: 'PUT',
    body: JSON.stringify({ stage, assignments }),
  });
}

export function addPersonalMapAlliance(
  mapId: string,
  alliance: PersonalMapAllianceInput,
): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/${encodeURIComponent(mapId)}/alliances`, {
    method: 'POST',
    body: JSON.stringify(alliance),
  });
}

export function updatePersonalMapAlliance(
  mapId: string,
  allianceId: string,
  alliance: PersonalMapAllianceInput,
): Promise<PersonalMapData> {
  return requestPersonalMap(
    `/api/map/${encodeURIComponent(mapId)}/alliances/${encodeURIComponent(allianceId)}`,
    {
    method: 'PATCH',
    body: JSON.stringify(alliance),
    },
  );
}

export function deletePersonalMapAlliance(mapId: string, allianceId: string): Promise<PersonalMapData> {
  return requestPersonalMap(
    `/api/map/${encodeURIComponent(mapId)}/alliances/${encodeURIComponent(allianceId)}`,
    { method: 'DELETE' },
  );
}

export async function isPersonalMapShareSlugAvailable(
  mapId: string,
  slug: string,
  signal?: AbortSignal,
): Promise<boolean> {
  const value = await customFetch<unknown>(
    `/api/map/${encodeURIComponent(mapId)}/slug/availability/${encodeURIComponent(slug)}`,
    { method: 'GET', responseType: 'json', signal },
  );
  if (!isRecord(value) || typeof value.available !== 'boolean') {
    throw new Error('The share URL availability response is invalid.');
  }
  return value.available;
}

export function updatePersonalMapShareSlug(mapId: string, slug: string): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/${encodeURIComponent(mapId)}/slug`, {
    method: 'PUT',
    body: JSON.stringify({ slug }),
  });
}

async function requestSharePasswordState(path: string, options: RequestInit): Promise<boolean> {
  const value = await customFetch<unknown>(path, {
    ...options,
    responseType: 'json',
  });
  if (!isRecord(value) || typeof value.passwordProtected !== 'boolean') {
    throw new Error('The personal map password response is invalid.');
  }
  return value.passwordProtected;
}

export function setPersonalMapSharePassword(mapId: string, password: string): Promise<boolean> {
  return requestSharePasswordState(`/api/map/${encodeURIComponent(mapId)}/password`, {
    method: 'PUT',
    body: JSON.stringify({ password }),
  });
}

export function removePersonalMapSharePassword(mapId: string): Promise<boolean> {
  return requestSharePasswordState(`/api/map/${encodeURIComponent(mapId)}/password`, {
    method: 'DELETE',
  });
}

export async function unlockSharedPersonalMap(reference: string, password: string): Promise<void> {
  const value = await customFetch<unknown>(
    `/api/map/shared/${encodeURIComponent(reference)}/unlock`,
    {
      method: 'POST',
      body: JSON.stringify({ password }),
      responseType: 'json',
    },
  );
  if (!isRecord(value) || value.unlocked !== true) {
    throw new Error('The shared map unlock response is invalid.');
  }
}

export async function rotatePersonalMapShareToken(mapId: string): Promise<string> {
  const value = await customFetch<unknown>(`/api/map/${encodeURIComponent(mapId)}/share-token`, {
    method: 'POST',
    body: JSON.stringify({}),
    responseType: 'json',
  });
  if (!isRecord(value) || typeof value.shareToken !== 'string') {
    throw new Error('The personal map share token response is invalid.');
  }
  return value.shareToken;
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
