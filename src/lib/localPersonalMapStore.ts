import type {
  PersonalMapAssignment,
  PersonalMapAssignmentStage,
  PersonalMapData,
} from './personalMapApi';
import { parsePersonalMapResponse } from './personalMapApi';

export const LOCAL_PERSONAL_MAP_STORAGE_KEY = 'state565.personalMapDraft.v1';
const LOCAL_MAP_UPLOAD_OWNER_KEY = 'state565.personalMapDraftUploadOwner.v1';

export function createEmptyLocalPersonalMap(): PersonalMapData {
  return {
    exists: true,
    alliances: [],
    initialAssignments: [],
    finalAssignments: [],
    shareToken: null,
    passwordProtected: false,
  };
}

export function hasLocalPersonalMapData(map: PersonalMapData): boolean {
  return map.alliances.length > 0
    || map.initialAssignments.length > 0
    || map.finalAssignments.length > 0;
}

export function readLocalPersonalMap(): PersonalMapData {
  const saved = window.localStorage.getItem(LOCAL_PERSONAL_MAP_STORAGE_KEY);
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

export function writeLocalPersonalMap(map: PersonalMapData): void {
  window.localStorage.setItem(LOCAL_PERSONAL_MAP_STORAGE_KEY, JSON.stringify(map));
}

export function clearLocalPersonalMap(): void {
  window.localStorage.removeItem(LOCAL_PERSONAL_MAP_STORAGE_KEY);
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
  return {
    ...map,
    [stage === 'initial' ? 'initialAssignments' : 'finalAssignments']: assignments,
  };
}
