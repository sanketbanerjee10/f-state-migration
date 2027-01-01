import type { MapExport, Point } from './interactiveMapData';
import { sortModes, type MapStageMode } from './mapStageLogic';

export const CANYON_STRUCTURE_POSITIONS_STORAGE_KEY =
  'state565.offlineMap.canyonClash.structurePositions.v1';

export type CanyonStructurePositions = Record<string, Point>;
export type CanyonStructureModePositions = Record<
  string,
  { edited: true; positions: CanyonStructurePositions }
>;
export interface CanyonStructurePositionExport {
  defaultPositions: CanyonStructurePositions;
  modePositions: CanyonStructureModePositions;
}

export function getCanyonStructurePositionsStorageKey(mapId: string): string {
  return `${CANYON_STRUCTURE_POSITIONS_STORAGE_KEY}.${encodeURIComponent(mapId)}`;
}

export function getCanyonStructureModePositionsStorageKey(mapId: string): string {
  return `${getCanyonStructurePositionsStorageKey(mapId)}.modes`;
}

function parseStructurePositions(value: unknown): CanyonStructurePositions {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Saved Canyon Clash structure positions are invalid.');
  }

  const positions: CanyonStructurePositions = {};
  for (const [cityId, position] of Object.entries(value)) {
    if (
      typeof position !== 'object'
      || position === null
      || !('x' in position)
      || !('y' in position)
      || typeof position.x !== 'number'
      || !Number.isFinite(position.x)
      || typeof position.y !== 'number'
      || !Number.isFinite(position.y)
    ) {
      throw new Error('Saved Canyon Clash structure positions are invalid.');
    }
    positions[cityId] = { x: position.x, y: position.y };
  }
  return positions;
}

export function readCanyonStructurePositions(
  mapId: string,
  storage: Storage = window.localStorage,
): CanyonStructurePositions {
  const storageKey = getCanyonStructurePositionsStorageKey(mapId);
  let saved = storage.getItem(storageKey);
  const isLegacyData = saved === null;
  if (isLegacyData) saved = storage.getItem(CANYON_STRUCTURE_POSITIONS_STORAGE_KEY);
  if (saved === null) return {};

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw new Error('Saved Canyon Clash structure positions are invalid.');
  }
  const positions = parseStructurePositions(value);
  if (isLegacyData) {
    storage.setItem(storageKey, JSON.stringify(positions));
    storage.removeItem(CANYON_STRUCTURE_POSITIONS_STORAGE_KEY);
  }
  return positions;
}

export function saveCanyonStructurePosition(
  mapId: string,
  positions: CanyonStructurePositions,
  cityId: string,
  position: Point,
  storage: Storage = window.localStorage,
): CanyonStructurePositions {
  const nextPositions = { ...positions, [cityId]: position };
  storage.setItem(getCanyonStructurePositionsStorageKey(mapId), JSON.stringify(nextPositions));
  return nextPositions;
}

export function saveCanyonStructurePositions(
  mapId: string,
  positions: CanyonStructurePositions,
  storage: Storage = window.localStorage,
): void {
  storage.setItem(getCanyonStructurePositionsStorageKey(mapId), JSON.stringify(positions));
}

export function readCanyonStructureModePositions(
  mapId: string,
  storage: Storage = window.localStorage,
): CanyonStructureModePositions {
  const saved = storage.getItem(getCanyonStructureModePositionsStorageKey(mapId));
  if (saved === null) return {};

  let value: unknown;
  try {
    value = JSON.parse(saved);
  } catch {
    throw new Error('Saved Canyon Clash mode positions are invalid.');
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new Error('Saved Canyon Clash mode positions are invalid.');
  }

  const modePositions: CanyonStructureModePositions = {};
  for (const [modeId, modeState] of Object.entries(value)) {
    if (
      typeof modeState !== 'object'
      || modeState === null
      || !('edited' in modeState)
      || modeState.edited !== true
      || !('positions' in modeState)
    ) {
      throw new Error('Saved Canyon Clash mode positions are invalid.');
    }
    try {
      modePositions[modeId] = {
        edited: true,
        positions: parseStructurePositions(modeState.positions),
      };
    } catch {
      throw new Error('Saved Canyon Clash mode positions are invalid.');
    }
  }
  return modePositions;
}

export function saveCanyonStructureModePositions(
  mapId: string,
  modePositions: CanyonStructureModePositions,
  modeId: string,
  positions: CanyonStructurePositions,
  storage: Storage = window.localStorage,
): CanyonStructureModePositions {
  const nextModePositions = {
    ...modePositions,
    [modeId]: { edited: true as const, positions },
  };
  storage.setItem(
    getCanyonStructureModePositionsStorageKey(mapId),
    JSON.stringify(nextModePositions),
  );
  return nextModePositions;
}

export function saveCanyonStructurePositionExport(
  mapId: string,
  positionExport: CanyonStructurePositionExport,
  storage: Storage = window.localStorage,
): void {
  saveCanyonStructurePositions(mapId, positionExport.defaultPositions, storage);
  storage.setItem(
    getCanyonStructureModePositionsStorageKey(mapId),
    JSON.stringify(positionExport.modePositions),
  );
}

export function parseCanyonStructurePositionExport(
  value: unknown,
): CanyonStructurePositionExport {
  if (
    typeof value !== 'object'
    || value === null
    || Array.isArray(value)
    || !('defaultPositions' in value)
    || !('modePositions' in value)
    || typeof value.modePositions !== 'object'
    || value.modePositions === null
    || Array.isArray(value.modePositions)
  ) {
    throw new Error('The map file contains invalid Canyon Clash structure positions.');
  }

  let defaultPositions: CanyonStructurePositions;
  try {
    defaultPositions = parseStructurePositions(value.defaultPositions);
  } catch {
    throw new Error('The map file contains invalid Canyon Clash structure positions.');
  }
  const modePositions: CanyonStructureModePositions = {};
  for (const [modeId, modeState] of Object.entries(value.modePositions)) {
    if (
      typeof modeState !== 'object'
      || modeState === null
      || !('edited' in modeState)
      || modeState.edited !== true
      || !('positions' in modeState)
    ) {
      throw new Error('The map file contains invalid Canyon Clash structure positions.');
    }
    try {
      modePositions[modeId] = {
        edited: true,
        positions: parseStructurePositions(modeState.positions),
      };
    } catch {
      throw new Error('The map file contains invalid Canyon Clash structure positions.');
    }
  }
  return { defaultPositions, modePositions };
}

export function resolveCanyonStructurePositions(
  modes: MapStageMode[],
  selectedModeId: string | null,
  defaultPositions: CanyonStructurePositions,
  modePositions: CanyonStructureModePositions,
): CanyonStructurePositions {
  let positions = defaultPositions;
  for (const mode of sortModes(modes)) {
    const savedMode = modePositions[mode.id];
    if (savedMode?.edited) positions = { ...defaultPositions, ...savedMode.positions };
    if (mode.id === selectedModeId) return positions;
  }
  return defaultPositions;
}

export function applyCanyonStructurePositions(
  map: MapExport,
  positions: CanyonStructurePositions,
): MapExport {
  return {
    ...map,
    cities: map.cities.map((city) => {
      const position = positions[city.id];
      return position ? { ...city, ...position } : city;
    }),
  };
}
