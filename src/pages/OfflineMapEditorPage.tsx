import { useCallback, useRef, useState } from 'react';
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
  readLocalPersonalMapCollection,
  updateLocalModeAssignments,
  writeLocalPersonalMapCollection,
  type LocalPersonalMapCollection,
} from '@/lib/localPersonalMapStore';
import type { MapExport } from '@/lib/interactiveMapData';
import type { MapImageLegendEntry } from '@/components/MapImageDownloadButton';

interface OfflineMapEditorPageProps {
  mapKey: string;
  mapName: string;
  mapDefinition: MapExport;
  showMapFrame?: boolean;
  showAssignmentPatterns?: boolean;
  showRegionAllianceLabels?: boolean;
  showResetAssignments?: boolean;
  allowMultipleMaps?: boolean;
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
): { collection: LocalPersonalMapCollection; error: string | null } {
  const initialMap = createInitialMapState(mapDefinition, mapName);
  try {
    return {
      collection: readLocalPersonalMapCollection(
        collectionStorageKey,
        mapKey,
        initialMap,
      ),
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
  showMapFrame = true,
  showAssignmentPatterns = true,
  showRegionAllianceLabels = false,
  showResetAssignments = false,
  allowMultipleMaps = false,
}: OfflineMapEditorPageProps) {
  const collectionStorageKey = `${mapKey}.collection.v1`;
  const [storedState, setStoredState] = useState(() =>
    readMapState(collectionStorageKey, mapKey, mapDefinition, mapName));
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
        entry.id === selectedMapEntry.id ? { ...entry, map } : entry),
    };
    collectionRef.current = collection;
    setStoredState({ collection, error: null });
    setLocalDraftDirty(true);
    return map;
  }, [selectedMapEntry.id]);

  const saveLocalDraft = useCallback(async () => {
    try {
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
  }, [collectionStorageKey]);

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

      const map = createInitialMapState(mapDefinition, newMapName);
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

  const mapSummaries = storedState.collection.maps.map(({ id, map }) =>
    getOfflineMapSummary(id, map));

  return (
    <main className="interactive-map-page personal-map-page" data-testid="offline-map-editor-page">
      <PersonalMapPageHeader
        maps={allowMultipleMaps ? mapSummaries : undefined}
        selectedMapId={allowMultipleMaps ? selectedMapEntry.id : null}
        onMapChange={allowMultipleMaps ? handleMapChange : undefined}
        onCreateMap={allowMultipleMaps ? handleCreateMap : undefined}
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
        onResetAssignments={showResetAssignments ? handleResetAssignments : undefined}
        saveAction={saveAction}
        canvasRef={canvasRef}
        legendRef={legendRef}
        legendEntriesRef={legendEntriesRef}
        exportCanvasRef={exportCanvasRef}
        showAccountControls={false}
        showShare={false}
      />
      {storedState.error && <DismissibleToast message={storedState.error} />}
      <InteractiveMapEditor
        key={selectedMapEntry.id}
        personalMap={selectedMapEntry.map}
        mapDefinition={mapDefinition}
        showMapFrame={showMapFrame}
        showAssignmentPatterns={showAssignmentPatterns}
        showRegionAllianceLabels={showRegionAllianceLabels}
        localOnly
        localDraftDirty={localDraftDirty}
        showMapModes={false}
        showUnassignedCities={false}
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
