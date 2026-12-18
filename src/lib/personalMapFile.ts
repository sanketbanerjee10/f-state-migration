import type { PersonalMapData, SharedPersonalMapData } from './personalMapApi';
import { parseSharedPersonalMapResponse } from './personalMapApi';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  validatePersonalAllianceDrafts,
} from './personalMapValidation';

const PERSONAL_MAP_FILE_FORMAT = 'state565-personal-map';
const PERSONAL_MAP_FILE_VERSION = 1;
const MAX_PERSONAL_MAP_FILE_LENGTH = 2_000_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function toPortableMap(map: PersonalMapData): SharedPersonalMapData {
  return {
    exists: true,
    ...(map.id ? { id: map.id } : {}),
    ...(map.mapName ? { mapName: map.mapName } : {}),
    ...(map.createdAt ? { createdAt: map.createdAt } : {}),
    ...(map.updatedAt ? { updatedAt: map.updatedAt } : {}),
    alliances: map.alliances,
    modes: map.modes,
  };
}

export function serializePersonalMapFile(map: PersonalMapData): string {
  return JSON.stringify({
    format: PERSONAL_MAP_FILE_FORMAT,
    version: PERSONAL_MAP_FILE_VERSION,
    map: toPortableMap(map),
  }, null, 2);
}

export function parsePersonalMapFile(
  contents: string,
  validRegionIds?: ReadonlySet<string>,
): SharedPersonalMapData {
  if (contents.length > MAX_PERSONAL_MAP_FILE_LENGTH) {
    throw new Error('The map file is too large to import.');
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    throw new Error('The map file is not valid JSON.');
  }

  if (
    !isRecord(value)
    || value.format !== PERSONAL_MAP_FILE_FORMAT
    || value.version !== PERSONAL_MAP_FILE_VERSION
    || !isRecord(value.map)
  ) {
    throw new Error('The file is not a supported State 565 map export.');
  }

  const map = parseSharedPersonalMapResponse(value.map);
  if (
    map.alliances.some(({ id }) => !id.trim())
    || new Set(map.alliances.map(({ id }) => id)).size !== map.alliances.length
  ) {
    throw new Error('The map file contains invalid alliance data.');
  }
  if (map.alliances.length > MAX_PERSONAL_MAP_ALLIANCES) {
    throw new Error('The map file exceeds the alliance limit.');
  }
  const allianceError = map.alliances.length > 0
    ? validatePersonalAllianceDrafts(map.alliances)
    : null;
  if (allianceError) {
    throw new Error('The map file contains invalid alliance data.');
  }

  const allianceIds = new Set(map.alliances.map(({ id }) => id));
  for (const mode of map.modes) {
    const assignedRegionIds = new Set<string>();
    for (const assignment of mode.assignments) {
      if (!allianceIds.has(assignment.allianceId)) {
        throw new Error('The map file assigns a region to an unknown alliance.');
      }
      if (assignedRegionIds.has(assignment.regionId)) {
        throw new Error('The map file assigns a region more than once in one map mode.');
      }
      if (validRegionIds && !validRegionIds.has(assignment.regionId)) {
        throw new Error('The map file contains regions that do not belong to this map.');
      }
      assignedRegionIds.add(assignment.regionId);
    }
  }

  return map;
}

export function getPersonalMapExportFilename(mapName: string | undefined): string {
  const safeName = (mapName ?? 'map')
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${safeName || 'map'}.state565-map.json`;
}
