import type { PersonalMapData, SharedPersonalMapData } from './personalMapApi';
import { parseSharedPersonalMapResponse } from './personalMapApi';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  validatePersonalAllianceDrafts,
} from './personalMapValidation';
import {
  parseCanyonStructurePositionExport,
  type CanyonStructurePositionExport,
} from './canyonStructurePositions';

const PERSONAL_MAP_FILE_FORMAT = 'state565-personal-map';
const PERSONAL_MAP_FILE_VERSION = 1;
const PERSONAL_MAP_BUNDLE_FORMAT = 'state565-capital-war-map';
const PERSONAL_MAP_BUNDLE_VERSION = 1;
const MAX_PERSONAL_MAP_FILE_LENGTH = 64_000_000;

export type CapitalWarMapSide = 'attack' | 'defence';
export type PersonalMapPlayerImages = Record<string, string>;

export interface PersonalMapFileBundle {
  maps: Partial<Record<CapitalWarMapSide, SharedPersonalMapData>>;
}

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

export function serializePersonalMapFile(
  map: PersonalMapData,
  canyonStructurePositions?: CanyonStructurePositionExport,
  playerImages?: PersonalMapPlayerImages,
): string {
  const contents = JSON.stringify({
    format: PERSONAL_MAP_FILE_FORMAT,
    version: PERSONAL_MAP_FILE_VERSION,
    map: toPortableMap(map),
    ...(canyonStructurePositions ? { canyonStructurePositions } : {}),
    ...(playerImages ? { playerImages } : {}),
  }, null, 2);
  if (contents.length > MAX_PERSONAL_MAP_FILE_LENGTH) {
    throw new Error('The map file is too large to export.');
  }
  return contents;
}

export function serializePersonalMapBundleFile(
  maps: Partial<Record<CapitalWarMapSide, PersonalMapData>>,
): string {
  return JSON.stringify({
    format: PERSONAL_MAP_BUNDLE_FORMAT,
    version: PERSONAL_MAP_BUNDLE_VERSION,
    maps: Object.fromEntries(
      Object.entries(maps).map(([side, map]) => [
        side,
        map ? toPortableMap(map) : undefined,
      ]).filter((entry) => entry[1] !== undefined),
    ),
  }, null, 2);
}

export function validatePersonalMapFileData(
  map: SharedPersonalMapData,
  validRegionIds?: ReadonlySet<string>,
  maxCount = MAX_PERSONAL_MAP_ALLIANCES,
  entryType: 'alliance' | 'player' = 'alliance',
): void {
  if (
    map.alliances.some(({ id }) => !id.trim())
    || new Set(map.alliances.map(({ id }) => id)).size !== map.alliances.length
  ) {
    throw new Error('The map file contains invalid alliance data.');
  }
  if (map.alliances.length > maxCount) {
    throw new Error(entryType === 'player'
      ? 'The map file exceeds the player limit.'
      : 'The map file exceeds the alliance limit.');
  }
  const allianceError = map.alliances.length > 0
    ? validatePersonalAllianceDrafts(map.alliances, maxCount)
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
}

function parsePersonalMapPlayerImages(value: unknown): PersonalMapPlayerImages {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('The map file contains invalid player images.');
  }

  const images: PersonalMapPlayerImages = {};
  for (const [playerId, dataUrl] of Object.entries(value)) {
    if (
      !playerId
      || typeof dataUrl !== 'string'
      || dataUrl.endsWith(',')
      || !/^data:image\/[a-zA-Z0-9.+-]+;base64,(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(dataUrl)
    ) {
      throw new Error('The map file contains invalid player images.');
    }
    images[playerId] = dataUrl;
  }
  return images;
}

export function parsePersonalMapBundleFile(contents: string): PersonalMapFileBundle | null {
  if (contents.length > MAX_PERSONAL_MAP_FILE_LENGTH) {
    throw new Error('The map file is too large to import.');
  }

  let value: unknown;
  try {
    value = JSON.parse(contents);
  } catch {
    throw new Error('The map file is not valid JSON.');
  }
  if (!isRecord(value) || value.format !== PERSONAL_MAP_BUNDLE_FORMAT) return null;
  if (
    value.version !== PERSONAL_MAP_BUNDLE_VERSION
    || !isRecord(value.maps)
  ) {
    throw new Error('The file is not a supported Capital War map export.');
  }

  const maps: PersonalMapFileBundle['maps'] = {};
  for (const side of ['attack', 'defence'] as const) {
    if (value.maps[side] === undefined) continue;
    const map = parseSharedPersonalMapResponse(value.maps[side]);
    validatePersonalMapFileData(map);
    maps[side] = map;
  }
  if (!maps.attack && !maps.defence) {
    throw new Error('The Capital War map export does not contain any maps.');
  }
  if (Object.keys(value.maps).some((key) => key !== 'attack' && key !== 'defence')) {
    throw new Error('The Capital War map export contains an unknown map.');
  }
  return { maps };
}

export function parsePersonalMapFile(
  contents: string,
  validRegionIds?: ReadonlySet<string>,
  maxCount = MAX_PERSONAL_MAP_ALLIANCES,
  entryType: 'alliance' | 'player' = 'alliance',
): SharedPersonalMapData & {
  canyonStructurePositions?: CanyonStructurePositionExport;
  playerImages?: PersonalMapPlayerImages;
} {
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
  validatePersonalMapFileData(map, validRegionIds, maxCount, entryType);
  const playerImages = value.playerImages === undefined
    ? undefined
    : parsePersonalMapPlayerImages(value.playerImages);
  if (playerImages && Object.keys(playerImages).some((playerId) =>
    !map.alliances.some(({ id }) => id === playerId))) {
    throw new Error('The map file contains player images for unknown players.');
  }
  return {
    ...map,
    ...(value.canyonStructurePositions === undefined
      ? {}
      : { canyonStructurePositions: parseCanyonStructurePositionExport(value.canyonStructurePositions) }),
    ...(playerImages ? { playerImages } : {}),
  };
}

export function getPersonalMapExportFilename(
  mapName: string | undefined,
  exportedAt = new Date(),
): string {
  const safeName = (mapName ?? 'map')
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  const timestamp = [
    exportedAt.getFullYear(),
    String(exportedAt.getMonth() + 1).padStart(2, '0'),
    String(exportedAt.getDate()).padStart(2, '0'),
  ].join('-') + '_' + [
    String(exportedAt.getHours()).padStart(2, '0'),
    String(exportedAt.getMinutes()).padStart(2, '0'),
    String(exportedAt.getSeconds()).padStart(2, '0'),
  ].join('-');
  return `${safeName || 'map'}_${timestamp}.json`;
}

export function getPersonalMapImageExportFilename(
  mapName: string | undefined,
  defaultMapName: string = 'Map',
): string {
  const safeName = (mapName?.trim() || defaultMapName)
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  return `${safeName || 'Map'}.png`;
}

export function getMapModeImageExportFilename(
  mapName: string | undefined,
  modeName: string,
  exportedAt = new Date(),
  defaultMapName = 'Map',
): string {
  const mapFilename = getPersonalMapImageExportFilename(mapName, defaultMapName)
    .replace(/\.png$/i, '');
  const safeModeName = modeName
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);
  const date = [
    exportedAt.getFullYear(),
    String(exportedAt.getMonth() + 1).padStart(2, '0'),
    String(exportedAt.getDate()).padStart(2, '0'),
  ].join('-');
  return `${mapFilename}-${date}-${safeModeName || 'Mode'}.png`;
}
