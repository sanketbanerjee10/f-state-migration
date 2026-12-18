import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { DismissibleToast } from '@/components/DismissibleToast';
import {
  InteractiveMapEditor,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';
import type {
  PersonalMapAllianceInput,
  PersonalMapData,
  PersonalMapMode,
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
  parsePersonalMapFile,
  serializePersonalMapFile,
} from '@/lib/personalMapFile';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceTag,
} from '@/lib/personalMapValidation';

interface OfflineMapEditorPageProps {
  mapKey: string;
  mapName: string;
  mapDefinition: MapExport;
  sharedAllianceStorageKey?: string;
  initialZoom?: number;
  showMapFrame?: boolean;
  showAssignmentPatterns?: boolean;
  showRegionAllianceLabels?: boolean;
  showCursorCoordinates?: boolean;
  showResetAssignments?: boolean;
  showImageDownload?: boolean;
  includeImageLegend?: boolean;
  allowMultipleMaps?: boolean;
  mapStageActions?: ReactNode;
  headerActions?: ReactNode;
  onSaveDraftReady?: (saveDraft: (() => Promise<void>) | null) => void;
}

function createInitialMapState(mapDefinition: MapExport, mapName: string): PersonalMapData {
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

function createOfflineAllianceId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createOfflineMapId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `offline-map-${Date.now()}-${Math.random().toString(36).slice(2)}`;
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
  showAssignmentPatterns = true,
  showRegionAllianceLabels = false,
  showCursorCoordinates = true,
  showResetAssignments = false,
  showImageDownload = false,
  includeImageLegend = true,
  allowMultipleMaps = false,
  mapStageActions,
  headerActions,
  sharedAllianceStorageKey,
  onSaveDraftReady,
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
    return map;
  }, [selectedMapEntry.id]);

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
    commitMap((current) => ({
      ...current,
      alliances: [...current.alliances, { ...alliance, id: createOfflineAllianceId() }],
    }));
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
    collectionRef.current = collection;
    mapRef.current = mapEntry.map;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(false);
  }, [saveLocalDraft, saveMapCollection]);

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
      collectionRef.current = collection;
      mapRef.current = map;
      setStoredState({ collection, error: null });
      setLocalDraftDirty(false);
      setIsRenamingMap(false);
    };

    void createMap().catch((error: unknown) => {
      reportMapActionError(error, 'Unable to create an offline map.');
    });
  }, [mapDefinition, mapName, reportMapActionError, saveLocalDraft, saveMapCollection]);

  const handleDeleteMap = useCallback(async () => {
    await saveLocalDraft();
    const current = collectionRef.current;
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
    const nextSelectedMap = collection.maps.find(({ id }) => id === collection.selectedMapId);
    if (!nextSelectedMap) throw new Error('The offline map collection has no selected map.');
    collectionRef.current = collection;
    mapRef.current = nextSelectedMap.map;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(false);
  }, [mapDefinition, mapName, saveLocalDraft, saveMapCollection]);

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
    } catch (error) {
      reportMapActionError(error, 'Unable to export the current map.');
    }
  }, [reportMapActionError]);

  const handleImportMap = useCallback(async (file: File) => {
    setMapFileBusy(true);
    try {
      const validRegionIds = new Set(mapDefinition.regions.map(({ id }) => id));
      const importedMapData = parsePersonalMapFile(await file.text(), validRegionIds);
      const now = new Date().toISOString();
      const current = collectionRef.current;
      const currentAlliances = current.maps[0]?.map.alliances ?? [];
      const importedAllianceByTag = new Map(importedMapData.alliances.map((alliance) => [
        normalizePersonalAllianceTag(alliance.tag),
        alliance,
      ]));
      let sharedAlliances = importedMapData.alliances;
      if (sharedAllianceStorageKey) {
        sharedAlliances = currentAlliances.map((alliance) => {
          const imported = importedAllianceByTag.get(normalizePersonalAllianceTag(alliance.tag));
          if (!imported) return alliance;
          importedAllianceByTag.delete(normalizePersonalAllianceTag(imported.tag));
          return { ...alliance, ...imported, id: alliance.id };
        });
        for (const alliance of importedAllianceByTag.values()) {
          sharedAlliances.push({ ...alliance, id: createOfflineAllianceId() });
        }
      }
      if (sharedAlliances.length > MAX_PERSONAL_MAP_ALLIANCES) {
        throw new Error('The imported map would exceed the alliance limit for this map collection.');
      }
      const importedAllianceIds = new Map(importedMapData.alliances.map((alliance) => {
        const sharedAlliance = sharedAlliances.find((item) =>
          normalizePersonalAllianceTag(item.tag) === normalizePersonalAllianceTag(alliance.tag));
        if (!sharedAlliance) throw new Error('An imported alliance could not be matched.');
        return [alliance.id, sharedAlliance.id];
      }));
      const importedMap: PersonalMapData = {
        ...importedMapData,
        exists: true,
        id: undefined,
        mapName: importedMapData.mapName?.trim() || file.name.replace(/\.json$/i, ''),
        createdAt: now,
        updatedAt: now,
        shareToken: null,
        passwordProtected: false,
        alliances: sharedAlliances,
        modes: importedMapData.modes.map((mode) => ({
          ...mode,
          assignments: mode.assignments.map((assignment) => {
            const allianceId = importedAllianceIds.get(assignment.allianceId);
            if (!allianceId) throw new Error('An imported assignment could not be matched to its alliance.');
            return { ...assignment, allianceId };
          }),
        })),
      };
      const mapEntry = { id: createOfflineMapId(), map: importedMap };
      const collection: LocalPersonalMapCollection = {
        selectedMapId: mapEntry.id,
        maps: [
          ...current.maps.map((entry) => sharedAllianceStorageKey
            ? { ...entry, map: { ...entry.map, alliances: importedMap.alliances } }
            : entry),
          mapEntry,
        ],
      };
      if (sharedAllianceStorageKey) {
        writeLocalPersonalMapAlliances(sharedAlliances, sharedAllianceStorageKey);
      }
      await saveMapCollection(collection);
      collectionRef.current = collection;
      mapRef.current = importedMap;
      setStoredState({ collection, error: null });
      setLocalDraftDirty(false);
    } catch (error) {
      reportMapActionError(error, 'Unable to import the map file.');
    } finally {
      setMapFileBusy(false);
    }
  }, [mapDefinition.regions, reportMapActionError, saveMapCollection, sharedAllianceStorageKey]);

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
        onExportMap={handleExportMap}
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
        showAssignmentPatterns={showAssignmentPatterns}
        showRegionAllianceLabels={showRegionAllianceLabels}
        showCursorCoordinates={showCursorCoordinates}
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
        onSaveActionChange={setSaveAction}
        canvasRef={canvasRef}
        legendRef={legendRef}
        legendEntriesRef={legendEntriesRef}
        exportCanvasRef={exportCanvasRef}
      />
    </main>
  );
}
