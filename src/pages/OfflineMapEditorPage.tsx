import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DismissibleToast } from '@/components/DismissibleToast';
import {
  InteractiveMapEditor,
  type PersonalMapTutorialBridge,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import {
  PersonalMapPageHeader,
  type PersonalMapDeleteProgressStep,
} from '@/components/interactive-map/PersonalMapPageHeader';
import type {
  PersonalMapAllianceInput,
  PersonalMapAlliance,
  PersonalMapData,
  PersonalMapMode,
  PersonalMapModePatternId,
  PersonalMapSummary,
} from '@/lib/personalMapApi';
import {
  createEmptyLocalPersonalMap,
  readLocalPersonalMapAlliances,
  readLocalPersonalMapCollection,
  updateLocalModeAssignments,
  writeLocalPersonalMapAlliances,
  writeLocalPersonalMapCollection,
  type LocalPersonalMapCollection,
} from '@/lib/localPersonalMapStore';
import type { City, MapExport } from '@/lib/interactiveMapData';
import {
  applyCanyonStructurePositions,
  readCanyonStructurePositions,
  readCanyonStructureModePositions,
  resolveCanyonStructurePositions,
  saveCanyonStructureModePositions,
  saveCanyonStructurePosition,
  saveCanyonStructurePositionExport,
  type CanyonStructurePositionExport,
  type CanyonStructurePositions,
} from '@/lib/canyonStructurePositions';
import type { MapImageDownloadMode } from '@/components/MapImageDownloadDialog';
import type { MapImageLegendEntry } from '@/components/MapImageDownloadButton';
import {
  getPersonalMapExportFilename,
  parsePersonalMapBundleFile,
  parsePersonalMapFile,
  serializePersonalMapFile,
  type PersonalMapFileBundle,
  type PersonalMapPlayerImages,
} from '@/lib/personalMapFile';
import { importPersonalMapIntoCollection } from '@/lib/personalMapImport';
import { deletePlayerImages, readPlayerImage, savePlayerImage } from '@/lib/playerImageStore';
import {
  MAX_PERSONAL_MAP_PLAYERS,
  normalizePersonalAllianceTag,
} from '@/lib/personalMapValidation';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
} from '@/lib/mapStructureTargets';

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  if (!blob.type.startsWith('image/')) {
    return Promise.reject(new Error('A saved player picture is not a valid image.'));
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Unable to read a player image for map export.'));
        return;
      }
      resolve(reader.result);
    };
    reader.onerror = () => reject(
      reader.error ?? new Error('Unable to read a player image for map export.'),
    );
    reader.readAsDataURL(blob);
  });
}

function playerImageFromDataUrl(dataUrl: string): Blob {
  const commaIndex = dataUrl.indexOf(',');
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(';'));
  const binary = window.atob(dataUrl.slice(commaIndex + 1));
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new Blob([bytes], { type: mimeType });
}

type OfflinePresetMode = Pick<PersonalMapMode, 'name' | 'patternId'> & {
  description?: string;
};

interface OfflineMapEditorPageProps {
  mapKey: string;
  mapName: string;
  mapDefinition: MapExport;
  sharedAllianceStorageKey?: string;
  initialZoom?: number;
  showMapFrame?: boolean;
  showRegionBorders?: boolean;
  structureOnlyAssignment?: boolean;
  hideStructureNameLabelsForTypes?: readonly City['type'][];
  showCanyonStructureDetails?: boolean;
  showStructureAssignmentPopup?: boolean;
  playerCentric?: boolean;
  draggableStructures?: boolean;
  showCanyonBeacons?: boolean;
  persistStructurePositions?: boolean;
  showStructureCoordinates?: boolean;
  regionHighlights?: Array<{
    regionId: string;
    fill?: string;
    box: { left: number; top: number; right: number; bottom: number };
    border: string;
  }>;
  showAssignmentPatterns?: boolean;
  showMapModes?: boolean;
  canManageModes?: boolean;
  showStagePatterns?: boolean;
  showStageCompare?: boolean;
  stageDialogTitle?: string;
  modeLabels?: Record<string, string>;
  presetModes?: OfflinePresetMode[];
  showRegionAllianceLabels?: boolean;
  curvedAllianceLabels?: boolean;
  showAllianceOverlays?: boolean;
  showCursorCoordinates?: boolean;
  showSelectedCityCoordinates?: boolean;
  showAssignmentPopupCoordinates?: boolean;
  assignmentPopupGap?: number;
  allowMultiRegionAssignment?: boolean;
  separateAllianceGroupsByRegionBand?: boolean;
  fixedOuterRegionPatternId?: PersonalMapModePatternId;
  showResetAssignments?: boolean;
  showImageDownload?: boolean;
  imageDownloadModes?: MapImageDownloadMode[];
  includeImageLegend?: boolean;
  allowMultipleMaps?: boolean;
  tutorialAddAllianceGuide?: boolean;
  onTutorialBridgeChange?: (bridge: PersonalMapTutorialBridge | null) => void;
  onMapCollectionChange?: (
    collection: LocalPersonalMapCollection,
    action: 'select' | 'create' | 'delete' | 'rename',
    deletedMapId?: string,
  ) => void | Promise<void>;
  sharedAlliances?: PersonalMapAlliance[];
  mapStageActions?: ReactNode;
  headerActions?: ReactNode;
  onSaveDraftReady?: (saveDraft: (() => Promise<void>) | null) => void;
  onStructuresReady?: () => void;
  mapStructuresLoading?: boolean;
  onSharedAlliancesChange?: (alliances: PersonalMapAlliance[]) => void;
  onExportMapRequest?: () => void;
  onImportMapBundle?: (bundle: PersonalMapFileBundle) => void | Promise<void>;
}

export function createInitialMapState(mapDefinition: MapExport, mapName: string): PersonalMapData {
  const personalMap = createEmptyLocalPersonalMap();
  return {
    ...personalMap,
    mapName,
    alliances: mapDefinition.alliances.map(({ id, color }) => ({
      id,
      tag: id,
      name: id,
      color,
    })),
  };
}

function readMapState(
  collectionStorageKey: string,
  mapKey: string,
  mapDefinition: MapExport,
  mapName: string,
  readFailureMessage: string,
  sharedAllianceStorageKey?: string,
  presetModes: OfflinePresetMode[] = [],
): { collection: LocalPersonalMapCollection; error: string | null } {
  const defaultMap = createInitialMapState(mapDefinition, mapName);
  const initialMap = presetModes.length > 0
    ? ensurePresetModes(defaultMap, presetModes)
    : defaultMap;
  try {
    if (presetModes.length > 0) {
      repairPresetModeOrdering(collectionStorageKey, mapKey, presetModes);
    }
    const storedCollection = readLocalPersonalMapCollection(
      collectionStorageKey,
      mapKey,
      initialMap,
    );
    const collection = presetModes.length === 0
      ? storedCollection
      : {
        ...storedCollection,
        maps: storedCollection.maps.map((entry) => ({
          ...entry,
          map: ensurePresetModes(entry.map, presetModes),
        })),
      };
    const sharedAlliances = sharedAllianceStorageKey
      ? readLocalPersonalMapAlliances(sharedAllianceStorageKey)
      : null;
    return {
      collection: sharedAlliances
        ? {
          ...collection,
          maps: collection.maps.map((entry) => ({
            ...entry,
            map: { ...entry.map, alliances: sharedAlliances },
          })),
        }
        : collection,
      error: null,
    };
  } catch (error) {
    console.error('Unable to read the offline map collection from local storage.', error);
    return {
      collection: {
        selectedMapId: 'default',
        maps: [{ id: 'default', map: initialMap }],
      },
      error: error instanceof Error ? error.message : readFailureMessage,
    };
  }
}

function repairPresetModeOrdering(
  collectionStorageKey: string,
  legacyMapStorageKey: string,
  presetModes: OfflinePresetMode[],
): void {
  const storageKeys = new Set([collectionStorageKey, legacyMapStorageKey]);
  for (const storageKey of storageKeys) {
    const saved = window.localStorage.getItem(storageKey);
    if (saved === null) continue;

    let value: unknown;
    try {
      value = JSON.parse(saved);
    } catch {
      continue;
    }

    const maps: unknown[] = typeof value === 'object' && value !== null && 'maps' in value
      && Array.isArray(value.maps)
      ? value.maps.flatMap((entry) =>
        typeof entry === 'object' && entry !== null && 'map' in entry
          ? [entry.map]
          : [])
      : [value];
    let repaired = false;
    for (const map of maps) {
      if (
        typeof map !== 'object'
        || map === null
        || !('modes' in map)
        || !Array.isArray(map.modes)
      ) {
        continue;
      }
      const modes: unknown[] = map.modes;
      const customModeNames = new Set(modes.flatMap((mode) =>
        typeof mode === 'object' && mode !== null && 'kind' in mode && mode.kind === 'custom'
          && 'name' in mode && typeof mode.name === 'string'
          ? [mode.name]
          : []));
      if (!presetModes.every(({ name }) => customModeNames.has(name))) continue;

      const orders = modes.flatMap((mode) =>
        typeof mode === 'object' && mode !== null && 'order' in mode
          && typeof mode.order === 'number'
          ? [mode.order]
          : []);
      if (orders.length !== modes.length || new Set(orders).size === modes.length) continue;

      modes.forEach((mode, order) => {
        if (typeof mode === 'object' && mode !== null && 'order' in mode) {
          mode.order = order;
        }
      });
      repaired = true;
    }
    if (repaired) window.localStorage.setItem(storageKey, JSON.stringify(value));
  }
}

function ensurePresetModes(
  map: PersonalMapData,
  presetModes: OfflinePresetMode[],
): PersonalMapData {
  if (presetModes.length === 0) return map;
  const customModes = map.modes.filter((mode) => mode.kind === 'custom');
  const now = new Date().toISOString();
  const stages = presetModes.map((preset, order) => {
    const existing = customModes.find((mode) => mode.name === preset.name);
    return existing
      ? { ...existing, order }
      : {
        id: `offline-preset-${preset.name.toLowerCase().replace(/[^a-z0-9]+/gu, '-')}`,
        kind: 'custom' as const,
        ...preset,
        startDate: null,
        endDate: null,
        order,
        assignmentsVersion: 0,
        assignments: [],
        createdAt: now,
        updatedAt: now,
      };
  });
  const presetNames = new Set(presetModes.map(({ name }) => name));
  const otherModes = customModes
    .filter((mode) => !presetNames.has(mode.name))
    .map((mode, index) => ({ ...mode, order: presetModes.length + index }));
  const modes = [
    ...map.modes.filter((mode) => mode.kind === 'initial'),
    ...stages,
    ...otherModes,
    ...map.modes.filter((mode) => mode.kind === 'final'),
  ].map((mode, order) => ({ ...mode, order }));

  return {
    ...map,
    modes,
  };
}

function createOfflineMapId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-map-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createOfflineAllianceId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getOfflineMapSummary(
  id: string,
  map: PersonalMapData,
  fallbackName: string,
): PersonalMapSummary {
  const timestamp = map.updatedAt
    ?? map.createdAt
    ?? map.modes[0]?.updatedAt
    ?? new Date(0).toISOString();
  return {
    id,
    mapName: map.mapName ?? fallbackName,
    createdAt: map.createdAt ?? map.modes[0]?.createdAt ?? timestamp,
    updatedAt: timestamp,
    shareSlug: null,
    passwordProtected: false,
  };
}

export function OfflineMapEditorPage({
  mapKey,
  mapName,
  mapDefinition,
  initialZoom,
  showMapFrame = true,
  showRegionBorders = true,
  structureOnlyAssignment = false,
  hideStructureNameLabelsForTypes,
  showCanyonStructureDetails = false,
  showStructureAssignmentPopup = true,
  playerCentric = false,
  draggableStructures = false,
  showCanyonBeacons = false,
  persistStructurePositions = false,
  showStructureCoordinates = true,
  regionHighlights,
  showAssignmentPatterns = true,
  showMapModes = false,
  canManageModes = true,
  showStagePatterns = true,
  showStageCompare = true,
  stageDialogTitle,
  modeLabels,
  presetModes = [],
  showRegionAllianceLabels = false,
  curvedAllianceLabels = false,
  showAllianceOverlays = true,
  showCursorCoordinates = true,
  showSelectedCityCoordinates = true,
  showAssignmentPopupCoordinates = true,
  assignmentPopupGap = 12,
  allowMultiRegionAssignment = true,
  separateAllianceGroupsByRegionBand,
  fixedOuterRegionPatternId,
  showResetAssignments = false,
  showImageDownload = false,
  imageDownloadModes,
  includeImageLegend = true,
  allowMultipleMaps = false,
  tutorialAddAllianceGuide = false,
  onTutorialBridgeChange,
  onMapCollectionChange,
  sharedAlliances,
  mapStageActions,
  headerActions,
  sharedAllianceStorageKey,
  onSaveDraftReady,
  onStructuresReady,
  mapStructuresLoading = false,
  onSharedAlliancesChange,
  onExportMapRequest,
  onImportMapBundle,
}: OfflineMapEditorPageProps) {
  const { t } = useTranslation();
  const collectionStorageKey = `${mapKey}.collection.v1`;
  const [storedState, setStoredState] = useState(() =>
    readMapState(
      collectionStorageKey,
      mapKey,
      mapDefinition,
      mapName,
      t('personalMap.offlineMapReadFailed'),
      sharedAllianceStorageKey,
      presetModes,
    ));
  const collectionRef = useRef(storedState.collection);
  const selectedMapEntry = storedState.collection.maps.find(
    ({ id }) => id === storedState.collection.selectedMapId,
  ) ?? storedState.collection.maps[0];
  if (!selectedMapEntry) {
    throw new Error('The offline map collection does not contain a map.');
  }
  const [selectedCanyonMode, setSelectedCanyonMode] = useState<{
    mapId: string;
    modeId: string;
  } | null>(null);
  const [previewModeId, setPreviewModeId] = useState<string | null>(null);
  const defaultCanyonModeId = selectedMapEntry.map.modes.find(({ kind }) => kind === 'initial')?.id
    ?? selectedMapEntry.map.modes[0]?.id
    ?? null;
  const selectedCanyonModeId = selectedCanyonMode?.mapId === selectedMapEntry.id
    ? selectedCanyonMode.modeId
    : defaultCanyonModeId;
  const [structurePositionRevision, setStructurePositionRevision] = useState(0);
  const structurePositionState = useMemo(() => {
    if (!persistStructurePositions) {
      return { positions: {} as CanyonStructurePositions, beaconIds: [] as string[], error: null };
    }
    try {
      const defaultPositions = readCanyonStructurePositions(selectedMapEntry.id);
      for (const city of mapDefinition.cities) {
        defaultPositions[city.id] ??= { x: city.x, y: city.y };
      }
      const modePositions = readCanyonStructureModePositions(selectedMapEntry.id);
      return {
        positions: resolveCanyonStructurePositions(
          selectedMapEntry.map.modes,
          selectedCanyonModeId,
          defaultPositions,
          modePositions,
        ),
        beaconIds: showCanyonBeacons
          ? Object.keys(defaultPositions).filter((id) => /^canyon-beacon-[ABCD]$/.test(id))
          : [],
        error: null,
      };
    } catch (error) {
      console.error('Unable to read Canyon Clash structure positions.', error);
      return {
        positions: {} as CanyonStructurePositions,
        beaconIds: [],
        error: error instanceof Error
          ? error.message
          : t('canyonClashMap.structurePositionsReadFailed'),
      };
    }
  }, [
    mapDefinition.cities,
    persistStructurePositions,
    showCanyonBeacons,
    selectedCanyonModeId,
    selectedMapEntry.id,
    selectedMapEntry.map.modes,
    structurePositionRevision,
    t,
  ]);
  const positionedMapDefinition = useMemo(() => {
    const positioned = applyCanyonStructurePositions(mapDefinition, structurePositionState.positions);
    if (structurePositionState.beaconIds.length === 0) return positioned;
    const beaconSize = mapDefinition.cities.find((city) => city.name === 'Energy Tower')?.width ?? 150;
    return {
      ...positioned,
      cities: [
        ...positioned.cities,
        ...structurePositionState.beaconIds.map((id): City => {
          const letter = id.slice('canyon-beacon-'.length);
          const position = structurePositionState.positions[id];
          return {
            id,
            name: letter,
            type: 'canyon-beacon',
            x: position?.x ?? mapDefinition.mapWidth / 2,
            y: position?.y ?? mapDefinition.mapHeight / 2,
            width: beaconSize,
            height: beaconSize,
            allianceId: null,
            regionId: null,
          };
        }),
      ],
    };
  }, [mapDefinition, structurePositionState.beaconIds, structurePositionState.positions]);
  const [structurePositionSaveError, setStructurePositionSaveError] = useState<string | null>(null);
  const mapRef = useRef(selectedMapEntry.map);
  const [localDraftDirty, setLocalDraftDirty] = useState(false);
  const [isRenamingMap, setIsRenamingMap] = useState(false);
  const [renameMapValue, setRenameMapValue] = useState('');
  const [renameMapError, setRenameMapError] = useState<string | null>(null);
  const [saveAction, setSaveAction] = useState<PersonalMapToolbarSaveAction | null>(null);
  const [mapFileBusy, setMapFileBusy] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const legendEntriesRef = useRef<MapImageLegendEntry[] | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

  const commitMap = useCallback((update: (current: PersonalMapData) => PersonalMapData) => {
    const map = update(mapRef.current);
    mapRef.current = map;
    const collection = {
      ...collectionRef.current,
      maps: collectionRef.current.maps.map((entry) =>
        entry.id === selectedMapEntry.id
          ? { ...entry, map }
          : sharedAllianceStorageKey
            ? { ...entry, map: { ...entry.map, alliances: map.alliances } }
            : entry),
    };
    collectionRef.current = collection;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(true);
    if (sharedAllianceStorageKey) onSharedAlliancesChange?.(map.alliances);
    return map;
  }, [onSharedAlliancesChange, selectedMapEntry.id, sharedAllianceStorageKey]);

  const saveLocalDraft = useCallback(async () => {
    try {
      if (sharedAllianceStorageKey) {
        writeLocalPersonalMapAlliances(mapRef.current.alliances, sharedAllianceStorageKey);
      }
      writeLocalPersonalMapCollection(collectionRef.current, collectionStorageKey);
      setStoredState((current) => ({ ...current, error: null }));
      setLocalDraftDirty(false);
    } catch (error) {
      console.error('Unable to save the offline map collection to local storage.', error);
      const message = error instanceof Error
        ? error.message
        : t('personalMap.offlineMapSaveFailed');
      setStoredState((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, [collectionStorageKey, sharedAllianceStorageKey, t]);

  useEffect(() => {
    onSaveDraftReady?.(saveLocalDraft);
    return () => onSaveDraftReady?.(null);
  }, [onSaveDraftReady, saveLocalDraft]);

  useEffect(() => {
    if (!sharedAllianceStorageKey || !sharedAlliances) return;
    const collection = {
      ...collectionRef.current,
      maps: collectionRef.current.maps.map((entry) => ({
        ...entry,
        map: { ...entry.map, alliances: sharedAlliances },
      })),
    };
    const selectedMap = collection.maps.find(({ id }) => id === collection.selectedMapId);
    if (!selectedMap) throw new Error('The offline map collection has no selected map.');
    collectionRef.current = collection;
    mapRef.current = selectedMap.map;
    setStoredState((current) => ({ ...current, collection }));
  }, [sharedAlliances, sharedAllianceStorageKey]);

  const saveAssignments = useCallback(async (
    modeId: string,
    assignments: PersonalMapMode['assignments'],
  ): Promise<PersonalMapMode> => {
    const map = commitMap((current) => updateLocalModeAssignments(current, modeId, assignments));
    const mode = map.modes.find((item) => item.id === modeId);
    if (!mode) throw new Error('The offline map mode no longer exists.');
    return mode;
  }, [commitMap]);

  const addAlliance = useCallback(async (alliance: PersonalMapAllianceInput) => {
    const id = createOfflineAllianceId();
    commitMap((current) => ({
      ...current,
      alliances: [...current.alliances, { ...alliance, id }],
    }));
    return id;
  }, [commitMap]);

  const updateAlliance = useCallback(async (
    allianceId: string,
    alliance: PersonalMapAllianceInput,
  ) => {
    commitMap((current) => ({
      ...current,
      alliances: current.alliances.map((item) =>
        item.id === allianceId ? { ...item, ...alliance } : item),
    }));
  }, [commitMap]);

  const deleteAlliance = useCallback(async (allianceId: string) => {
    commitMap((current) => ({
      ...current,
      alliances: current.alliances.filter((item) => item.id !== allianceId),
      modes: current.modes.map((mode) => {
        const assignments = mode.assignments.filter((item) => item.allianceId !== allianceId);
        return assignments.length === mode.assignments.length
          ? mode
          : {
            ...mode,
            assignments,
            assignmentsVersion: mode.assignmentsVersion + 1,
            updatedAt: new Date().toISOString(),
          };
      }),
    }));
    await saveLocalDraft();
  }, [commitMap, saveLocalDraft]);

  const saveMapCollection = useCallback(async (
    collection: LocalPersonalMapCollection,
  ) => {
    try {
      writeLocalPersonalMapCollection(collection, collectionStorageKey);
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : t('personalMap.offlineMapSaveFailed');
      setStoredState((current) => ({ ...current, error: message }));
      throw error;
    }
  }, [collectionStorageKey, t]);

  const selectMap = useCallback(async (mapId: string) => {
    if (mapId === collectionRef.current.selectedMapId) return;
    await saveLocalDraft();
    const mapEntry = collectionRef.current.maps.find(({ id }) => id === mapId);
    if (!mapEntry) throw new Error('The selected offline map no longer exists.');
    const collection = { ...collectionRef.current, selectedMapId: mapId };
    await saveMapCollection(collection);
    await onMapCollectionChange?.(collection, 'select');
    collectionRef.current = collection;
    mapRef.current = mapEntry.map;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(false);
  }, [onMapCollectionChange, saveLocalDraft, saveMapCollection]);

  const reportMapActionError = useCallback((error: unknown, fallback: string) => {
    console.error(fallback, error);
    const message = error instanceof Error ? error.message : fallback;
    setStoredState((current) => ({ ...current, error: message }));
  }, []);

  const handleStructurePositionChange = useCallback((
    cityId: string,
    position: { x: number; y: number },
    currentPositions: CanyonStructurePositions,
  ) => {
    if (!persistStructurePositions || !selectedCanyonModeId) return;
    try {
      const modePositions = readCanyonStructureModePositions(selectedMapEntry.id);
      saveCanyonStructureModePositions(
        selectedMapEntry.id,
        modePositions,
        selectedCanyonModeId,
        { ...currentPositions, [cityId]: position },
      );
      setStructurePositionRevision((revision) => revision + 1);
      setStructurePositionSaveError(null);
    } catch (error) {
      console.error('Unable to save Canyon Clash structure positions.', error);
      setStructurePositionSaveError(error instanceof Error
        ? error.message
        : t('canyonClashMap.structurePositionsSaveFailed'));
    }
  }, [persistStructurePositions, selectedCanyonModeId, selectedMapEntry.id, t]);

  const handleCanyonBeaconPlace = useCallback((
    beaconId: string,
    position: { x: number; y: number },
  ) => {
    if (!persistStructurePositions) return;
    try {
      const positions = readCanyonStructurePositions(selectedMapEntry.id);
      saveCanyonStructurePosition(selectedMapEntry.id, positions, beaconId, position);
      setStructurePositionRevision((revision) => revision + 1);
      setStructurePositionSaveError(null);
    } catch (error) {
      console.error('Unable to save Canyon Clash beacon placement.', error);
      setStructurePositionSaveError(error instanceof Error
        ? error.message
        : t('canyonClashMap.structurePositionsSaveFailed'));
    }
  }, [persistStructurePositions, selectedMapEntry.id, t]);

  const handleSelectedCanyonModeChange = useCallback((modeId: string) => {
    setSelectedCanyonMode({ mapId: selectedMapEntry.id, modeId });
  }, [selectedMapEntry.id]);

  const handleMapChange = useCallback((mapId: string) => {
    void selectMap(mapId).catch((error: unknown) => {
      reportMapActionError(error, 'Unable to open the selected offline map.');
    });
  }, [reportMapActionError, selectMap]);

  const handleCreateMap = useCallback(() => {
    const createMap = async () => {
      await saveLocalDraft();
      const current = collectionRef.current;
      const existingNames = new Set(current.maps.map(({ map }) =>
        (map.mapName ?? '').trim().toLocaleLowerCase()));
      let suffix = 2;
      let newMapName = `${mapName} ${suffix}`;
      while (existingNames.has(newMapName.toLocaleLowerCase())) {
        suffix += 1;
        newMapName = `${mapName} ${suffix}`;
      }

      const map = {
        ...ensurePresetModes(
          createInitialMapState(mapDefinition, newMapName),
          presetModes,
        ),
        alliances: playerCentric ? [] : mapRef.current.alliances,
      };
      const mapEntry = { id: createOfflineMapId(), map };
      const collection = {
        selectedMapId: mapEntry.id,
        maps: [...current.maps, mapEntry],
      };
      await saveMapCollection(collection);
      await onMapCollectionChange?.(collection, 'create');
      collectionRef.current = collection;
      mapRef.current = map;
      setStoredState({ collection, error: null });
      setLocalDraftDirty(false);
      setIsRenamingMap(false);
    };

    void createMap().catch((error: unknown) => {
      reportMapActionError(error, 'Unable to create an offline map.');
    });
  }, [
    mapDefinition,
    mapName,
    onMapCollectionChange,
    playerCentric,
    presetModes,
    reportMapActionError,
    saveLocalDraft,
    saveMapCollection,
  ]);

  const handleDeleteMap = useCallback(async (
    onProgress: (step: PersonalMapDeleteProgressStep) => void,
  ) => {
    onProgress('saving');
    await saveLocalDraft();
    const current = collectionRef.current;
    const deletedMapId = current.selectedMapId;
    const deletedMapIndex = current.maps.findIndex(({ id }) => id === deletedMapId);
    if (deletedMapIndex < 0) throw new Error('The selected offline map no longer exists.');

    if (current.maps.length === 1) {
      onProgress('creatingReplacement');
      const replacementMap = {
        ...ensurePresetModes(
          createInitialMapState(mapDefinition, mapName),
          presetModes,
        ),
        alliances: playerCentric ? [] : mapRef.current.alliances,
      };
      const replacementEntry = { id: createOfflineMapId(), map: replacementMap };
      const collectionWithReplacement: LocalPersonalMapCollection = {
        selectedMapId: current.selectedMapId,
        maps: [...current.maps, replacementEntry],
      };
      await saveMapCollection(collectionWithReplacement);
      collectionRef.current = collectionWithReplacement;
      setStoredState({ collection: collectionWithReplacement, error: null });
      await onMapCollectionChange?.(collectionWithReplacement, 'create');
    }

    onProgress('deleting');
    const collectionBeforeDelete = collectionRef.current;
    const deletedMap = collectionBeforeDelete.maps.find(({ id }) => id === deletedMapId)?.map;
    if (!deletedMap) throw new Error('The selected offline map no longer exists.');
    const remainingMaps = collectionBeforeDelete.maps.filter(({ id }) => id !== deletedMapId);
    if (remainingMaps.length === 0) {
      throw new Error('A replacement map must exist before deleting the last offline map.');
    }
    const nextSelectedMap = remainingMaps[
      Math.min(deletedMapIndex, remainingMaps.length - 1)
    ];
    const collection: LocalPersonalMapCollection = {
      selectedMapId: nextSelectedMap.id,
      maps: remainingMaps,
    };

    await saveMapCollection(collection);
    if (playerCentric) {
      const remainingPlayerIds = new Set(
        remainingMaps.flatMap(({ map }) => map.alliances.map(({ id }) => id)),
      );
      const orphanedPlayerIds = [...new Set(deletedMap.alliances.map(({ id }) => id))]
        .filter((id) => !remainingPlayerIds.has(id));
      await deletePlayerImages(orphanedPlayerIds);
    }
    onProgress('updating');
    await onMapCollectionChange?.(collection, 'delete', deletedMapId);
    collectionRef.current = collection;
    mapRef.current = nextSelectedMap.map;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(false);
  }, [
    mapDefinition,
    mapName,
    onMapCollectionChange,
    playerCentric,
    presetModes,
    saveLocalDraft,
    saveMapCollection,
  ]);

  const handleOpenRenameMap = () => {
    setRenameMapValue(selectedMapEntry.map.mapName ?? mapName);
    setRenameMapError(null);
    setIsRenamingMap(true);
  };

  const handleSaveMapName = () => {
    const nextMapName = renameMapValue.trim();
    if (!nextMapName || [...nextMapName].length > 80) {
      setRenameMapError(t('personalMap.renameMapFailed'));
      return;
    }
    commitMap((current) => ({
      ...current,
      mapName: nextMapName,
      updatedAt: new Date().toISOString(),
    }));
    setRenameMapError(null);
    setIsRenamingMap(false);
    void saveLocalDraft()
      .then(() => onMapCollectionChange?.(collectionRef.current, 'rename'))
      .catch((error: unknown) => {
        reportMapActionError(error, 'Unable to rename the offline map.');
      });
  };

  const handleResetAssignments = useCallback(() => {
    const updatedAt = new Date().toISOString();
    commitMap((current) => ({
      ...current,
      modes: current.modes.map((mode) => mode.assignments.length === 0
        ? mode
        : {
          ...mode,
          assignments: [],
          assignmentsVersion: mode.assignmentsVersion + 1,
          updatedAt,
        }),
    }));
  }, [commitMap]);

  const handleExportMap = useCallback(async () => {
    setMapFileBusy(true);
    try {
      let canyonStructurePositionExport: CanyonStructurePositionExport | undefined;
      if (persistStructurePositions) {
        const defaultPositions = readCanyonStructurePositions(selectedMapEntry.id);
        for (const city of mapDefinition.cities) {
          defaultPositions[city.id] ??= { x: city.x, y: city.y };
        }
        const savedModePositions = readCanyonStructureModePositions(selectedMapEntry.id);
        const modePositions = Object.fromEntries(mapRef.current.modes.map((mode) => [
          mode.id,
          {
            edited: true as const,
            positions: resolveCanyonStructurePositions(
              mapRef.current.modes,
              mode.id,
              defaultPositions,
              savedModePositions,
            ),
          },
        ]));
        canyonStructurePositionExport = { defaultPositions, modePositions };
      }
      let playerImages: PersonalMapPlayerImages | undefined;
      if (playerCentric) {
        const entries = await Promise.all(mapRef.current.alliances.map(async ({ id }) => {
          const image = await readPlayerImage(id);
          return image ? [id, await readBlobAsDataUrl(image)] as const : null;
        }));
        playerImages = Object.fromEntries(
          entries.filter((entry): entry is readonly [string, string] => entry !== null),
        );
      }
      const contents = serializePersonalMapFile(
        mapRef.current,
        canyonStructurePositionExport,
        playerImages,
      );
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = getPersonalMapExportFilename(mapRef.current.mapName);
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success(t('personalMap.mapExportSuccess'));
    } catch (error) {
      reportMapActionError(error, 'Unable to export the current map.');
    } finally {
      setMapFileBusy(false);
    }
  }, [
    mapDefinition.cities,
    persistStructurePositions,
    playerCentric,
    reportMapActionError,
    selectedMapEntry.id,
    t,
  ]);

  const handleImportMap = useCallback(async (file: File) => {
    setMapFileBusy(true);
    try {
      const contents = await file.text();
      const bundle = parsePersonalMapBundleFile(contents);
      if (bundle) {
        if (!onImportMapBundle) {
          throw new Error('This Capital War map bundle cannot be imported here.');
        }
        await onImportMapBundle(bundle);
        return;
      }
      const structureTargets = getCentralStructureAssignmentTargets(
        mapDefinition.regions,
        mapDefinition.cities,
      );
      const validRegionIds = new Set(getAssignableMapRegions(
        mapDefinition.regions,
        structureTargets,
      ).map(({ id }) => id));
      const maxEntries = playerCentric ? MAX_PERSONAL_MAP_PLAYERS : undefined;
      const entryType = playerCentric ? 'player' : undefined;
      const parsedMapData = parsePersonalMapFile(
        contents,
        validRegionIds,
        maxEntries,
        entryType,
      );
      const {
        canyonStructurePositions: importedCanyonStructurePositions,
        playerImages: importedPlayerImages,
        ...importedMapData
      } = parsedMapData;
      const current = collectionRef.current;
      const sharedAlliances = sharedAllianceStorageKey
        ? current.maps[0]?.map.alliances ?? []
        : undefined;
      const imported = importPersonalMapIntoCollection(
        importedMapData,
        current,
        file.name.replace(/\.json$/i, ''),
        sharedAlliances,
        maxEntries,
        entryType,
      );
      const collection: LocalPersonalMapCollection = {
        ...imported.collection,
      };
      const importedMap = collection.maps.find(({ id }) => id === collection.selectedMapId)?.map;
      if (!importedMap) throw new Error('The imported map could not be selected.');
      if (persistStructurePositions && importedCanyonStructurePositions) {
        saveCanyonStructurePositionExport(
          collection.selectedMapId,
          importedCanyonStructurePositions,
        );
        setStructurePositionRevision((revision) => revision + 1);
      }
      if (playerCentric && importedPlayerImages) {
        for (const [sourcePlayerId, dataUrl] of Object.entries(importedPlayerImages)) {
          const sourcePlayer = importedMapData.alliances.find(({ id }) => id === sourcePlayerId);
          const importedPlayer = sourcePlayer && importedMap.alliances.find(({ tag }) =>
            normalizePersonalAllianceTag(tag) === normalizePersonalAllianceTag(sourcePlayer.tag));
          if (!importedPlayer) {
            throw new Error('An imported player image could not be matched to its player.');
          }
          await savePlayerImage(importedPlayer.id, playerImageFromDataUrl(dataUrl));
        }
      }
      if (imported.sharedAlliances && sharedAllianceStorageKey) {
        writeLocalPersonalMapAlliances(imported.sharedAlliances, sharedAllianceStorageKey);
        onSharedAlliancesChange?.(imported.sharedAlliances);
      }
      await saveMapCollection(collection);
      collectionRef.current = collection;
      mapRef.current = importedMap;
      setStoredState({ collection, error: null });
      setLocalDraftDirty(false);
      toast.success(t('personalMap.mapImportSuccess'));
    } catch (error) {
      reportMapActionError(error, 'Unable to import the map file.');
    } finally {
      setMapFileBusy(false);
    }
  }, [
    mapDefinition.cities,
    mapDefinition.regions,
    onImportMapBundle,
    onMapCollectionChange,
    persistStructurePositions,
    playerCentric,
    onSharedAlliancesChange,
    reportMapActionError,
    saveMapCollection,
    sharedAllianceStorageKey,
    t,
  ]);

  const mapSummaries = storedState.collection.maps.map(({ id, map }) =>
    getOfflineMapSummary(id, map, t('personalMap.offlineMapName')));
  const loadPersonalMapAlliances = useCallback(async (mapId: string) => {
    const sourceMap = collectionRef.current.maps.find(({ id }) => id === mapId);
    if (!sourceMap) throw new Error('The selected offline map no longer exists.');
    return sourceMap.map.alliances;
  }, []);

  return (
    <main
      className="interactive-map-page personal-map-page"
      data-testid="offline-map-editor-page"
    >
      <PersonalMapPageHeader
        maps={allowMultipleMaps ? mapSummaries : undefined}
        selectedMapId={allowMultipleMaps ? selectedMapEntry.id : null}
        onMapChange={allowMultipleMaps ? handleMapChange : undefined}
        onCreateMap={allowMultipleMaps ? handleCreateMap : undefined}
        onDeleteMap={allowMultipleMaps ? handleDeleteMap : undefined}
        mapName={selectedMapEntry.map.mapName ?? mapName}
        isRenamingMap={allowMultipleMaps && isRenamingMap}
        renameMapValue={renameMapValue}
        renameMapError={renameMapError}
        onRenameMap={allowMultipleMaps ? handleOpenRenameMap : undefined}
        onRenameMapValueChange={setRenameMapValue}
        onSaveMapName={handleSaveMapName}
        onCancelMapRename={() => {
          setIsRenamingMap(false);
          setRenameMapError(null);
        }}
        showRenameControls={allowMultipleMaps}
        showMapControls={allowMultipleMaps}
        showImageDownload={showImageDownload}
        imageDownloadModes={imageDownloadModes?.map((mode) => ({
          ...mode,
          id: selectedMapEntry.map.modes.find(({ name }) => name === mode.name)?.id ?? mode.id,
        }))}
        selectedDownloadModeId={selectedCanyonModeId ?? undefined}
        onDownloadModeChange={(modeId) => {
          setSelectedCanyonMode({ mapId: selectedMapEntry.id, modeId });
        }}
        onPreviewDownloadModeChange={setPreviewModeId}
        includeImageLegend={includeImageLegend}
        defaultMapName={mapName}
        headerActions={headerActions}
        onResetAssignments={showResetAssignments ? handleResetAssignments : undefined}
        saveAction={saveAction}
        showSaveButton={false}
        canvasRef={canvasRef}
        legendRef={legendRef}
        legendEntriesRef={legendEntriesRef}
        exportCanvasRef={exportCanvasRef}
        showAccountControls={false}
        showShare={false}
        onImportMap={(file) => { void handleImportMap(file); }}
        onExportMap={onExportMapRequest ?? handleExportMap}
        mapFileBusy={mapFileBusy}
      />
      {storedState.error && <DismissibleToast message={storedState.error} />}
      {structurePositionState.error && <DismissibleToast message={structurePositionState.error} />}
      {structurePositionSaveError && <DismissibleToast message={structurePositionSaveError} />}
      <InteractiveMapEditor
        key={selectedMapEntry.id}
        personalMap={selectedMapEntry.map}
        mapDefinition={positionedMapDefinition}
        savedStructurePositions={
          persistStructurePositions ? structurePositionState.positions : undefined
        }
        initialZoom={initialZoom}
        availablePersonalMaps={allowMultipleMaps ? mapSummaries : undefined}
        selectedMapId={allowMultipleMaps ? selectedMapEntry.id : undefined}
        onMapChange={allowMultipleMaps ? handleMapChange : undefined}
        onCreateMap={allowMultipleMaps ? handleCreateMap : undefined}
        mapName={selectedMapEntry.map.mapName ?? mapName}
        isRenamingMap={allowMultipleMaps && isRenamingMap}
        renameMapValue={renameMapValue}
        renameMapError={renameMapError}
        onRenameMap={allowMultipleMaps ? handleOpenRenameMap : undefined}
        onRenameMapValueChange={setRenameMapValue}
        onSaveMapName={allowMultipleMaps ? handleSaveMapName : undefined}
        onCancelMapRename={() => {
          setIsRenamingMap(false);
          setRenameMapError(null);
        }}
        showMapFrame={showMapFrame}
        showRegionBorders={showRegionBorders}
        structureOnlyAssignment={structureOnlyAssignment}
        hideStructureNameLabelsForTypes={hideStructureNameLabelsForTypes}
        showCanyonStructureDetails={showCanyonStructureDetails}
        showStructureAssignmentPopup={showStructureAssignmentPopup}
        playerCentric={playerCentric}
        draggableStructures={draggableStructures}
        showCanyonBeacons={showCanyonBeacons}
        onCanyonBeaconPlace={showCanyonBeacons ? handleCanyonBeaconPlace : undefined}
        onStructurePositionChange={persistStructurePositions ? handleStructurePositionChange : undefined}
        requestedModeId={selectedCanyonMode?.mapId === selectedMapEntry.id
          ? selectedCanyonMode.modeId
          : undefined}
        previewModeId={previewModeId ?? undefined}
        onSelectedModeChange={handleSelectedCanyonModeChange}
        showStructureCoordinates={showStructureCoordinates}
        regionHighlights={regionHighlights}
        showAssignmentPatterns={showAssignmentPatterns}
        showRegionAllianceLabels={showRegionAllianceLabels}
        curvedAllianceLabels={curvedAllianceLabels}
        showAllianceOverlays={showAllianceOverlays}
        showCursorCoordinates={showCursorCoordinates}
        showSelectedCityCoordinates={showSelectedCityCoordinates}
        showAssignmentPopupCoordinates={showAssignmentPopupCoordinates}
        assignmentPopupGap={assignmentPopupGap}
        allowMultiRegionAssignment={allowMultiRegionAssignment}
        separateAllianceGroupsByRegionBand={
          separateAllianceGroupsByRegionBand
          ?? mapKey === 'state565.offlineMap.capitalWar.svs.defence.v1'
        }
        fixedOuterRegionPatternId={
          fixedOuterRegionPatternId
          ?? (mapKey === 'state565.offlineMap.capitalWar.svs.defence.v1'
            ? 'pattern-06'
            : undefined)
        }
        localOnly
        localDraftDirty={localDraftDirty}
        showMapModes={showMapModes}
        canManageModes={canManageModes}
        showStagePatterns={showStagePatterns}
        showStageCompare={showStageCompare}
        stageDialogTitle={stageDialogTitle}
        modeLabels={modeLabels}
        modeDescriptions={presetModes.reduce<Record<string, string>>((descriptions, mode) => {
          if (mode.description) descriptions[mode.name] = mode.description;
          return descriptions;
        }, {})}
        showUnassignedCities={false}
        mapStageActions={mapStageActions}
        onSavePersonalAssignments={saveAssignments}
        onSaveLocalDraft={saveLocalDraft}
        onLocalDraftChange={() => setLocalDraftDirty(true)}
        loadPersonalMapAlliances={loadPersonalMapAlliances}
        onAddPersonalAlliance={addAlliance}
        onUpdatePersonalAlliance={updateAlliance}
        onDeletePersonalAlliance={deleteAlliance}
        tutorialAddAllianceGuide={tutorialAddAllianceGuide}
        onTutorialBridgeChange={onTutorialBridgeChange}
        onSaveActionChange={setSaveAction}
        onStructuresReady={onStructuresReady}
        mapStructuresLoading={mapStructuresLoading}
        canvasRef={canvasRef}
        legendRef={legendRef}
        legendEntriesRef={legendEntriesRef}
        exportCanvasRef={exportCanvasRef}
      />
    </main>
  );
}
