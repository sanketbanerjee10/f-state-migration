import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DismissibleToast } from '@/components/DismissibleToast';
import {
  InteractiveMapEditor,
  type PersonalMapTutorialBridge,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';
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
import type { MapExport } from '@/lib/interactiveMapData';
import type { MapImageLegendEntry } from '@/components/MapImageDownloadButton';
import {
  getPersonalMapExportFilename,
  parsePersonalMapBundleFile,
  parsePersonalMapFile,
  serializePersonalMapFile,
  type PersonalMapFileBundle,
} from '@/lib/personalMapFile';
import { importPersonalMapIntoCollection } from '@/lib/personalMapImport';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
} from '@/lib/mapStructureTargets';

interface OfflineMapEditorPageProps {
  mapKey: string;
  mapName: string;
  mapDefinition: MapExport;
  sharedAllianceStorageKey?: string;
  initialZoom?: number;
  showMapFrame?: boolean;
  showRegionBorders?: boolean;
  structureOnlyAssignment?: boolean;
  playerCentric?: boolean;
  draggableStructures?: boolean;
  showStructureCoordinates?: boolean;
  regionHighlights?: Array<{
    regionId: string;
    fill?: string;
    box: { left: number; top: number; right: number; bottom: number };
    border: string;
  }>;
  showAssignmentPatterns?: boolean;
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
  sharedAllianceStorageKey?: string,
): { collection: LocalPersonalMapCollection; error: string | null } {
  const initialMap = createInitialMapState(mapDefinition, mapName);
  try {
    const collection = readLocalPersonalMapCollection(
      collectionStorageKey,
      mapKey,
      initialMap,
    );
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
      error: error instanceof Error ? error.message : 'The offline map could not be read.',
    };
  }
}

function createOfflineMapId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-map-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createOfflineAllianceId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getOfflineMapSummary(id: string, map: PersonalMapData): PersonalMapSummary {
  const timestamp = map.updatedAt
    ?? map.createdAt
    ?? map.modes[0]?.updatedAt
    ?? new Date(0).toISOString();
  return {
    id,
    mapName: map.mapName ?? 'Offline map',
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
  playerCentric = false,
  draggableStructures = false,
  showStructureCoordinates = true,
  regionHighlights,
  showAssignmentPatterns = true,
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
  const collectionStorageKey = `${mapKey}.collection.v1`;
  const [storedState, setStoredState] = useState(() =>
    readMapState(collectionStorageKey, mapKey, mapDefinition, mapName, sharedAllianceStorageKey));
  const { t } = useTranslation();
  const collectionRef = useRef(storedState.collection);
  const selectedMapEntry = storedState.collection.maps.find(
    ({ id }) => id === storedState.collection.selectedMapId,
  ) ?? storedState.collection.maps[0];
  if (!selectedMapEntry) {
    throw new Error('The offline map collection does not contain a map.');
  }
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
        : 'The offline map collection could not be saved on this device.';
      setStoredState((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, [collectionStorageKey, sharedAllianceStorageKey]);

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
  }, [commitMap]);

  const saveMapCollection = useCallback(async (
    collection: LocalPersonalMapCollection,
  ) => {
    try {
      writeLocalPersonalMapCollection(collection, collectionStorageKey);
    } catch (error) {
      const message = error instanceof Error
        ? error.message
        : 'The offline map collection could not be saved on this device.';
      setStoredState((current) => ({ ...current, error: message }));
      throw error;
    }
  }, [collectionStorageKey]);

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
        ...createInitialMapState(mapDefinition, newMapName),
        alliances: mapRef.current.alliances,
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
  }, [mapDefinition, mapName, onMapCollectionChange, reportMapActionError, saveLocalDraft, saveMapCollection]);

  const handleDeleteMap = useCallback(async () => {
    try {
      await saveLocalDraft();
      const current = collectionRef.current;
      const deletedMapId = current.selectedMapId;
      const deletedMapIndex = current.maps.findIndex(({ id }) => id === current.selectedMapId);
      if (deletedMapIndex < 0) throw new Error('The selected offline map no longer exists.');

      const remainingMaps = current.maps.filter(({ id }) => id !== current.selectedMapId);
      const collection: LocalPersonalMapCollection = remainingMaps.length > 0
        ? {
          selectedMapId: remainingMaps[Math.min(deletedMapIndex, remainingMaps.length - 1)].id,
          maps: remainingMaps,
        }
        : {
          selectedMapId: 'default',
          maps: [{
            id: 'default',
            map: {
              ...createInitialMapState(mapDefinition, mapName),
              alliances: mapRef.current.alliances,
            },
          }],
        };

      await saveMapCollection(collection);
      await onMapCollectionChange?.(collection, 'delete', deletedMapId);
      const nextSelectedMap = collection.maps.find(({ id }) => id === collection.selectedMapId);
      if (!nextSelectedMap) throw new Error('The offline map collection has no selected map.');
      collectionRef.current = collection;
      mapRef.current = nextSelectedMap.map;
      setStoredState({ collection, error: null });
      setLocalDraftDirty(false);
    } catch (error) {
      reportMapActionError(error, 'Unable to delete the offline map.');
    }
  }, [
    mapDefinition,
    mapName,
    onMapCollectionChange,
    reportMapActionError,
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

  const handleExportMap = useCallback(() => {
    try {
      const contents = serializePersonalMapFile(mapRef.current);
      const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = getPersonalMapExportFilename(mapRef.current.mapName);
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
      toast.success(t('personalMap.mapExportSuccess'));
    } catch (error) {
      reportMapActionError(error, 'Unable to export the current map.');
    }
  }, [reportMapActionError, t]);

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
      const importedMapData = parsePersonalMapFile(contents, validRegionIds);
      const current = collectionRef.current;
      const sharedAlliances = sharedAllianceStorageKey
        ? current.maps[0]?.map.alliances ?? []
        : undefined;
      const imported = importPersonalMapIntoCollection(
        importedMapData,
        current,
        file.name.replace(/\.json$/i, ''),
        sharedAlliances,
      );
      const collection: LocalPersonalMapCollection = {
        ...imported.collection,
      };
      const importedMap = collection.maps.find(({ id }) => id === collection.selectedMapId)?.map;
      if (!importedMap) throw new Error('The imported map could not be selected.');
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
    onSharedAlliancesChange,
    reportMapActionError,
    saveMapCollection,
    sharedAllianceStorageKey,
    t,
  ]);

  const mapSummaries = storedState.collection.maps.map(({ id, map }) =>
    getOfflineMapSummary(id, map));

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
        includeImageLegend={includeImageLegend}
        defaultMapName={mapName}
        headerActions={headerActions}
        onResetAssignments={showResetAssignments ? handleResetAssignments : undefined}
        saveAction={saveAction}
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
      <InteractiveMapEditor
        key={selectedMapEntry.id}
        personalMap={selectedMapEntry.map}
        mapDefinition={mapDefinition}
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
        playerCentric={playerCentric}
        draggableStructures={draggableStructures}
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
        showMapModes={false}
        showUnassignedCities={false}
        mapStageActions={mapStageActions}
        onSavePersonalAssignments={saveAssignments}
        onSaveLocalDraft={saveLocalDraft}
        onLocalDraftChange={() => setLocalDraftDirty(true)}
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
