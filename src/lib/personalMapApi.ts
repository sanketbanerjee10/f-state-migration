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

export const PERSONAL_MAP_MODE_PATTERN_IDS = [
  'pattern-01',
  'pattern-02',
  'pattern-03',
  'pattern-04',
  'pattern-05',
  'pattern-06',
  'pattern-07',
  'pattern-08',
  'pattern-09',
  'pattern-10',
] as const;

export type PersonalMapModePatternId = typeof PERSONAL_MAP_MODE_PATTERN_IDS[number];
export type PersonalMapModeKind = 'initial' | 'final' | 'custom';
export const DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN: PersonalMapModePatternId = 'pattern-05';
export const DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN: PersonalMapModePatternId = 'pattern-01';
const LEGACY_NO_PATTERN_ID = 'pattern-00';

export interface PersonalMapMode {
  id: string;
  kind: PersonalMapModeKind;
  name: string;
  patternId: PersonalMapModePatternId;
  startDate: string | null;
  endDate: string | null;
  order: number;
  assignmentsVersion: number;
  assignments: PersonalMapAssignment[];
  createdAt: string;
  updatedAt: string;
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
  modes: PersonalMapMode[];
  shareToken: string | null;
  shareSlug?: string | null;
  passwordProtected: boolean;
}

export interface PersonalMapRegistrationData {
  mapName: string;
  alliances: PersonalMapAllianceInput[];
  initialAssignments: Array<{ regionId: string; allianceTag: string }>;
  finalAssignments: Array<{ regionId: string; allianceTag: string }>;
  customModes: Array<Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'> & {
    assignments: Array<{ regionId: string; allianceTag: string }>;
  }>;
}

export function createPersonalMapRegistrationData(map: PersonalMapData): PersonalMapRegistrationData {
  const tagByAllianceId = new Map(map.alliances.map(({ id, tag }) => [id, tag]));
  const initialMode = map.modes.find(({ kind }) => kind === 'initial');
  const finalMode = map.modes.find(({ kind }) => kind === 'final');
  if (!initialMode || !finalMode) {
    throw new Error('The saved personal map is missing its built-in modes.');
  }
  const toTagAssignments = (assignments: PersonalMapAssignment[]) =>
    assignments.flatMap(({ regionId, allianceId }) => {
      const allianceTag = tagByAllianceId.get(allianceId);
      return allianceTag ? [{ regionId, allianceTag }] : [];
    });
  const customModes = map.modes
    .filter(({ kind }) => kind === 'custom')
    .map(({ name, patternId, startDate, endDate, assignments }) => ({
      name,
      patternId,
      startDate,
      endDate,
      assignments: toTagAssignments(assignments),
    }));

  return {
    mapName: map.mapName ?? 'My map',
    alliances: map.alliances.map(({ tag, name, color }) => ({ tag, name, color })),
    initialAssignments: toTagAssignments(initialMode.assignments),
    finalAssignments: toTagAssignments(finalMode.assignments),
    customModes,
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

type ParsedPersonalMapMode = Omit<PersonalMapMode, 'patternId'> & {
  patternId: PersonalMapModePatternId | typeof LEGACY_NO_PATTERN_ID;
};

function isStoredPatternId(
  value: unknown,
): value is PersonalMapModePatternId | typeof LEGACY_NO_PATTERN_ID {
  return value === LEGACY_NO_PATTERN_ID
    || (typeof value === 'string'
      && (PERSONAL_MAP_MODE_PATTERN_IDS as readonly string[]).includes(value));
}

function parsePersonalMapMode(value: unknown): ParsedPersonalMapMode {
  if (
    !isRecord(value)
    || typeof value.id !== 'string'
    || (value.kind !== 'initial' && value.kind !== 'final' && value.kind !== 'custom')
    || typeof value.name !== 'string'
    || !isStoredPatternId(value.patternId)
    || !isOptionalString(value.startDate)
    || !isOptionalString(value.endDate)
    || typeof value.order !== 'number'
    || !Number.isInteger(value.order)
    || typeof value.assignmentsVersion !== 'number'
    || !Number.isSafeInteger(value.assignmentsVersion)
    || value.assignmentsVersion < 0
    || typeof value.createdAt !== 'string'
    || typeof value.updatedAt !== 'string'
  ) {
    throw new Error('The saved personal map contains invalid mode data.');
  }
  const startDate = typeof value.startDate === 'string' ? value.startDate : null;
  const endDate = typeof value.endDate === 'string' ? value.endDate : null;
  const validDate = (date: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(`${date}T00:00:00.000Z`);
    return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === date;
  };
  if (
    (startDate !== null && !validDate(startDate))
    || (endDate !== null && !validDate(endDate))
    || (startDate !== null && endDate !== null && startDate > endDate)
  ) {
    throw new Error('The saved personal map contains invalid mode dates.');
  }
  return {
    id: value.id,
    kind: value.kind,
    name: value.name,
    patternId: value.patternId,
    startDate,
    endDate,
    order: value.order,
    assignmentsVersion: value.assignmentsVersion,
    assignments: parsePersonalMapAssignments(value.assignments),
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
  };
}

function parsePersonalMapModes(value: unknown): PersonalMapMode[] {
  if (!Array.isArray(value) || value.length < 2 || value.length > 10) {
    throw new Error('The personal map contains an invalid number of modes.');
  }
  const parsedModes = value.map(parsePersonalMapMode).sort((left, right) => left.order - right.order);
  const usedPatterns = new Set(
    parsedModes
      .filter(({ patternId }) => patternId !== LEGACY_NO_PATTERN_ID)
      .map(({ patternId }) => patternId),
  );
  const modes: PersonalMapMode[] = parsedModes.map((mode) => {
    if (mode.patternId !== LEGACY_NO_PATTERN_ID) {
      return { ...mode, patternId: mode.patternId };
    }
    const replacementPattern = usedPatterns.has('pattern-01')
      ? PERSONAL_MAP_MODE_PATTERN_IDS.find((pattern) => !usedPatterns.has(pattern))
      : 'pattern-01';
    if (!replacementPattern) {
      throw new Error('The saved personal map contains inconsistent modes.');
    }
    usedPatterns.add(replacementPattern);
    return { ...mode, patternId: replacementPattern };
  });
  if (
    modes.filter(({ kind }) => kind === 'initial').length !== 1
    || modes.filter(({ kind }) => kind === 'final').length !== 1
    || modes.some((mode, index) => mode.order !== index)
    || new Set(modes.map(({ id }) => id)).size !== modes.length
    || new Set(modes.map(({ patternId }) => patternId)).size !== modes.length
    || new Set(modes.map(({ name }) => name.normalize('NFKC').toLocaleLowerCase())).size !== modes.length
  ) {
    throw new Error('The personal map contains inconsistent modes.');
  }
  return modes;
}

export function parsePersonalMapResponse(value: unknown): PersonalMapResponse {
  if (!isRecord(value)) throw new Error('The personal map response is invalid.');
  if (value.exists === false) return { exists: false };
  if (
    value.exists !== true
    || !Array.isArray(value.alliances)
    || !Array.isArray(value.modes)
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
    modes: parsePersonalMapModes(value.modes),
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

export function updatePersonalMapName(
  mapId: string,
  mapName: string,
): Promise<PersonalMapData> {
  return requestPersonalMap(`/api/map/${encodeURIComponent(mapId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ mapName }),
  });
}

async function requestPersonalMapMode(path: string, options: RequestInit = {}): Promise<PersonalMapMode> {
  const value = await customFetch<unknown>(path, { ...options, responseType: 'json' });
  const mode = parsePersonalMapMode(value);
  return mode.patternId === LEGACY_NO_PATTERN_ID
    ? { ...mode, patternId: 'pattern-01' }
    : { ...mode, patternId: mode.patternId };
}

export function createPersonalMapMode(
  mapId: string,
  mode: Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>,
): Promise<PersonalMapMode> {
  return requestPersonalMapMode(`/api/map/${encodeURIComponent(mapId)}/modes`, {
    method: 'POST',
    body: JSON.stringify(mode),
  });
}

export function updatePersonalMapMode(
  mapId: string,
  modeId: string,
  update: Partial<Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>>,
): Promise<PersonalMapMode> {
  return requestPersonalMapMode(
    `/api/map/${encodeURIComponent(mapId)}/modes/${encodeURIComponent(modeId)}`,
    { method: 'PATCH', body: JSON.stringify(update) },
  );
}

export async function reorderPersonalMapModes(mapId: string, modeIds: string[]): Promise<PersonalMapMode[]> {
  const value = await customFetch<unknown>(`/api/map/${encodeURIComponent(mapId)}/modes/order`, {
    method: 'PUT',
    body: JSON.stringify({ modeIds }),
    responseType: 'json',
  });
  if (!isRecord(value) || !Array.isArray(value.modes)) {
    throw new Error('The saved personal map mode order response is invalid.');
  }
  return parsePersonalMapModes(value.modes);
}

export function savePersonalMapModeAssignments(
  mapId: string,
  modeId: string,
  expectedVersion: number,
  assignments: PersonalMapAssignment[],
): Promise<PersonalMapMode> {
  return requestPersonalMapMode(
    `/api/map/${encodeURIComponent(mapId)}/modes/${encodeURIComponent(modeId)}/assignments`,
    {
      method: 'PUT',
      body: JSON.stringify({ expectedVersion, assignments }),
    },
  );
}

export async function deletePersonalMapMode(mapId: string, modeId: string): Promise<void> {
  const value = await customFetch<unknown>(
    `/api/map/${encodeURIComponent(mapId)}/modes/${encodeURIComponent(modeId)}`,
    { method: 'DELETE', responseType: 'json' },
  );
  if (!isRecord(value) || value.deleted !== true) {
    throw new Error('The personal map mode deletion response is invalid.');
  }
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
