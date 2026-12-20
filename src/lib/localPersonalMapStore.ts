import type {
  PersonalMapAssignment,
  PersonalMapAssignmentStage,
  PersonalMapAlliance,
  PersonalMapData,
  PersonalMapMode,
} from './personalMapApi';
import {
  DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN,
  DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN,
  PERSONAL_MAP_MODE_PATTERN_IDS,
  parsePersonalMapResponse,
} from './personalMapApi';
import { v4 as uuidv4 } from 'uuid';

export const LOCAL_PERSONAL_MAP_STORAGE_KEY = 'state565.personalMapDraft.v1';
const LOCAL_MAP_UPLOAD_OWNER_KEY = 'state565.personalMapDraftUploadOwner.v1';

function createLocalId(): string {
  return uuidv4();
}

export function createEmptyLocalPersonalMap(): PersonalMapData {
  const now = new Date().toISOString();
  const createBuiltInMode = (
    kind: 'initial' | 'final',
    name: string,
    patternId: PersonalMapMode['patternId'],
    order: number,
  ): PersonalMapMode => ({
    id: createLocalId(),
    kind,
    name,
    patternId,
    startDate: null,
    endDate: null,
    order,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: now,
    updatedAt: now,
  });
  return {
    exists: true,
    alliances: [],
    modes: [
      createBuiltInMode('initial', 'Initial', DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN, 0),
      createBuiltInMode('final', 'Final', DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN, 1),
    ],
    shareToken: null,
    passwordProtected: false,
  };
}

export function hasLocalPersonalMapData(map: PersonalMapData): boolean {
  return map.alliances.length > 0
    || map.modes.some(({ kind, assignments }) => kind === 'custom' || assignments.length > 0);
}

export function readLocalPersonalMap(
  storageKey = LOCAL_PERSONAL_MAP_STORAGE_KEY,
): PersonalMapData {
  const saved = window.localStorage.getItem(storageKey);
  if (!saved) return createEmptyLocalPersonalMap();

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw new Error('The saved map on this device is invalid. Clear the saved draft to continue.');
  }
  const parsed = parsePersonalMapResponse(value);
  if (!parsed.exists) {
    throw new Error('The saved map on this device is invalid. Clear the saved draft to continue.');
  }
  return parsed;
}

export function writeLocalPersonalMap(
  map: PersonalMapData,
  storageKey = LOCAL_PERSONAL_MAP_STORAGE_KEY,
): void {
  window.localStorage.setItem(storageKey, JSON.stringify(map));
}

export interface LocalPersonalMapCollectionEntry {
  id: string;
  map: PersonalMapData;
}

export interface LocalPersonalMapCollection {
  selectedMapId: string;
  maps: LocalPersonalMapCollectionEntry[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPersonalMapAlliance(value: unknown): value is PersonalMapAlliance {
  return isRecord(value)
    && typeof value.id === 'string'
    && value.id.length > 0
    && typeof value.tag === 'string'
    && typeof value.name === 'string'
    && typeof value.color === 'string';
}

function parseLocalPersonalMapAlliances(value: unknown): PersonalMapAlliance[] {
  if (
    !Array.isArray(value)
    || !value.every(isPersonalMapAlliance)
  ) {
    throw new Error('The saved shared alliance list is invalid.');
  }
  if (new Set(value.map(({ id }) => id)).size !== value.length) {
    throw new Error('The saved shared alliance list is invalid.');
  }
  return value;
}

export function readLocalPersonalMapAlliances(
  storageKey: string,
): PersonalMapAlliance[] | null {
  const saved = window.localStorage.getItem(storageKey);
  if (saved === null) return null;
  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw new Error('The saved shared alliance list is invalid.');
  }
  return parseLocalPersonalMapAlliances(value);
}

export function writeLocalPersonalMapAlliances(
  alliances: PersonalMapAlliance[],
  storageKey: string,
): void {
  window.localStorage.setItem(storageKey, JSON.stringify(alliances));
}

function parseLocalPersonalMapCollection(value: unknown): LocalPersonalMapCollection {
  if (
    !isRecord(value)
    || value.version !== 1
    || typeof value.selectedMapId !== 'string'
    || !Array.isArray(value.maps)
    || value.maps.length === 0
  ) {
    throw new Error('The saved offline map collection is invalid.');
  }

  const maps = value.maps.map((item): LocalPersonalMapCollectionEntry => {
    if (!isRecord(item) || typeof item.id !== 'string' || !item.id) {
      throw new Error('The saved offline map collection is invalid.');
    }
    const map = parsePersonalMapResponse(item.map);
    if (!map.exists) throw new Error('The saved offline map collection is invalid.');
    return { id: item.id, map };
  });
  const ids = new Set(maps.map(({ id }) => id));
  if (
    ids.size !== maps.length
    || !ids.has(value.selectedMapId)
  ) {
    throw new Error('The saved offline map collection is invalid.');
  }
  return { selectedMapId: value.selectedMapId, maps };
}

export function readLocalPersonalMapCollection(
  collectionStorageKey: string,
  legacyMapStorageKey: string,
  initialMap: PersonalMapData,
): LocalPersonalMapCollection {
  const savedCollection = window.localStorage.getItem(collectionStorageKey);
  if (savedCollection !== null) {
    let value: unknown;
    try {
      value = JSON.parse(savedCollection);
    } catch {
      throw new Error('The saved offline map collection is invalid.');
    }
    return parseLocalPersonalMapCollection(value);
  }

  const hasLegacyMap = window.localStorage.getItem(legacyMapStorageKey) !== null;
  const legacyMap = hasLegacyMap
    ? readLocalPersonalMap(legacyMapStorageKey)
    : initialMap;
  const map = legacyMap.mapName
    ? legacyMap
    : { ...legacyMap, mapName: initialMap.mapName };
  const collection = {
    selectedMapId: 'default',
    maps: [{ id: 'default', map }],
  };
  writeLocalPersonalMapCollection(collection, collectionStorageKey);
  return collection;
}

export function writeLocalPersonalMapCollection(
  collection: LocalPersonalMapCollection,
  storageKey: string,
): void {
  window.localStorage.setItem(storageKey, JSON.stringify({
    version: 1,
    ...collection,
  }));
}

export function clearLocalPersonalMap(storageKey = LOCAL_PERSONAL_MAP_STORAGE_KEY): void {
  window.localStorage.removeItem(storageKey);
}

export function getLocalMapUploadOwner(): string | null {
  return window.localStorage.getItem(LOCAL_MAP_UPLOAD_OWNER_KEY);
}

export function markLocalMapUploadPending(username: string): void {
  window.localStorage.setItem(LOCAL_MAP_UPLOAD_OWNER_KEY, username);
}

export function clearLocalMapUploadPending(): void {
  window.localStorage.removeItem(LOCAL_MAP_UPLOAD_OWNER_KEY);
}

export function updateLocalAssignmentStage(
  map: PersonalMapData,
  stage: PersonalMapAssignmentStage,
  assignments: PersonalMapAssignment[],
): PersonalMapData {
  const mode = map.modes.find((item) => item.kind === stage);
  if (!mode) throw new Error(`The local personal map is missing its ${stage} mode.`);
  return updateLocalModeAssignments(map, mode.id, assignments);
}

export function updateLocalModeAssignments(
  map: PersonalMapData,
  modeId: string,
  assignments: PersonalMapAssignment[],
): PersonalMapData {
  if (!map.modes.some((mode) => mode.id === modeId)) {
    throw new Error('The local personal map mode no longer exists.');
  }
  return {
    ...map,
    modes: map.modes.map((mode) => mode.id === modeId
      ? {
        ...mode,
        assignments,
        assignmentsVersion: mode.assignmentsVersion + 1,
        updatedAt: new Date().toISOString(),
      }
      : mode),
  };
}

export type LocalPersonalMapModeInput = Pick<
  PersonalMapMode,
  'name' | 'patternId' | 'startDate' | 'endDate'
>;

const MAX_LOCAL_PERSONAL_MAP_MODES = 10;

function canonicalizeModeName(name: string): string {
  return name.normalize('NFKC').trim().toUpperCase().toLowerCase().normalize('NFKC');
}

function validateLocalModeInput(
  modes: PersonalMapMode[],
  input: LocalPersonalMapModeInput,
  excludedModeId?: string,
): LocalPersonalMapModeInput {
  const name = input.name.trim();
  const normalizedName = canonicalizeModeName(name);
  const excludedMode = modes.find((mode) => mode.id === excludedModeId);
  if (!name || [...name].length > 16 || /[\u0000-\u001f\u007f]/u.test(name)) {
    throw new Error('Mode names must contain 1-16 characters.');
  }
  if (
    normalizedName === 'both'
    && (!excludedMode || normalizedName !== canonicalizeModeName(excludedMode.name))
  ) {
    throw new Error('Both is a reserved mode name.');
  }
  if (modes.some((mode) =>
    mode.id !== excludedModeId &&
    canonicalizeModeName(mode.name) === normalizedName)) {
    throw new Error('Each map mode must have a unique name.');
  }
  if (!PERSONAL_MAP_MODE_PATTERN_IDS.includes(input.patternId)) {
    throw new Error('Choose a valid map mode pattern.');
  }
  if (modes.some((mode) => mode.id !== excludedModeId && mode.patternId === input.patternId)) {
    throw new Error('Each map mode must use a different pattern.');
  }
  const isValidDate = (value: string | null) => {
    if (value === null) return true;
    if (!/^\d{4}-\d{2}-\d{2}$/u.test(value)) return false;
    const [year, month, day] = value.split('-').map(Number);
    const date = new Date(Date.UTC(year, month - 1, day));
    return date.getUTCFullYear() === year
      && date.getUTCMonth() === month - 1
      && date.getUTCDate() === day;
  };
  if (!isValidDate(input.startDate) || !isValidDate(input.endDate)) {
    throw new Error('Enter valid mode dates.');
  }
  if (input.startDate && input.endDate && input.startDate > input.endDate) {
    throw new Error('The mode end date must be on or after the start date.');
  }
  return { ...input, name };
}

export function createLocalPersonalMapMode(
  map: PersonalMapData,
  input: LocalPersonalMapModeInput,
): { map: PersonalMapData; mode: PersonalMapMode } {
  if (map.modes.length >= MAX_LOCAL_PERSONAL_MAP_MODES) {
    throw new Error('A map can have at most 10 modes.');
  }
  const modeInput = validateLocalModeInput(map.modes, input);
  const now = new Date().toISOString();
  const mode: PersonalMapMode = {
    id: createLocalId(),
    kind: 'custom',
    ...modeInput,
    order: map.modes.length,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: now,
    updatedAt: now,
  };
  return { map: { ...map, modes: [...map.modes, mode] }, mode };
}

export function updateLocalPersonalMapMode(
  map: PersonalMapData,
  modeId: string,
  input: LocalPersonalMapModeInput,
): { map: PersonalMapData; mode: PersonalMapMode } {
  const existing = map.modes.find((mode) => mode.id === modeId);
  if (!existing) throw new Error('The local personal map mode no longer exists.');
  const modeInput = validateLocalModeInput(map.modes, input, modeId);
  const mode = { ...existing, ...modeInput, updatedAt: new Date().toISOString() };
  return {
    map: { ...map, modes: map.modes.map((item) => item.id === modeId ? mode : item) },
    mode,
  };
}

export function reorderLocalPersonalMapModes(
  map: PersonalMapData,
  modeIds: string[],
): PersonalMapData {
  if (
    modeIds.length !== map.modes.length
    || new Set(modeIds).size !== modeIds.length
    || modeIds.some((id) => !map.modes.some((mode) => mode.id === id))
  ) {
    throw new Error('The requested map mode order is invalid.');
  }
  const modeById = new Map(map.modes.map((mode) => [mode.id, mode]));
  return {
    ...map,
    modes: modeIds.map((id, order) => ({ ...modeById.get(id)!, order })),
  };
}

export function deleteLocalPersonalMapMode(
  map: PersonalMapData,
  modeId: string,
): PersonalMapData {
  const mode = map.modes.find((item) => item.id === modeId);
  if (!mode) throw new Error('The local personal map mode no longer exists.');
  if (mode.kind !== 'custom') throw new Error('Built-in map modes cannot be deleted.');
  return {
    ...map,
    modes: map.modes
      .filter((item) => item.id !== modeId)
      .map((item, order) => ({ ...item, order })),
  };
}
