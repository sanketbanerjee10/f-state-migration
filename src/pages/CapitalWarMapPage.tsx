import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { Shield, Swords } from 'lucide-react';
import { toast } from 'sonner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { DismissibleToast } from '@/components/DismissibleToast';
import type { PersonalMapTutorialBridge } from '@/components/interactive-map/InteractiveMapEditor';
import { TourHelpButton } from '@/components/interactive-map/tutorial/TourHelpButton';
import { CapitalWarTutorial } from '@/components/interactive-map/tutorial/CapitalWarTutorial';
import { TourPrompt } from '@/components/interactive-map/tutorial/TourPrompt';
import {
  CapitalWarTourPicker,
  type CapitalWarTourTopicId,
} from '@/components/interactive-map/tutorial/CapitalWarTourPicker';
import {
  CAPITAL_WAR_TOUR_STORAGE_KEY,
  readTourStatus,
  writeTourStatus,
} from '@/components/interactive-map/tutorial/tourStorage';
import attackMapJson from '@/lib/attack_svs_map.json';
import defenceMapJson from '@/lib/defence_svs_map.json';
import { parseMapData, type MapExport } from '@/lib/interactiveMapData';
import {
  acknowledgeCapitalMapDisclaimer,
  hasAcknowledgedCapitalMapDisclaimer,
} from '@/lib/capitalMapDisclaimer';
import {
  getPersonalMapExportFilename,
  serializePersonalMapBundleFile,
  validatePersonalMapFileData,
  type CapitalWarMapSide,
  type PersonalMapFileBundle,
} from '@/lib/personalMapFile';
import { importPersonalMapIntoCollection } from '@/lib/personalMapImport';
import {
  readLocalPersonalMapAlliances,
  readLocalPersonalMapCollection,
  writeLocalPersonalMapAlliances,
  writeLocalPersonalMapCollection,
  type LocalPersonalMapCollection,
} from '@/lib/localPersonalMapStore';
import type { PersonalMapAlliance } from '@/lib/personalMapApi';
import { getAssignableMapRegions, getCentralStructureAssignmentTargets } from '@/lib/mapStructureTargets';
import { OfflineMapEditorPage, createInitialMapState } from './OfflineMapEditorPage';

const MAP_CONTENT_PADDING = 4;

function fitMapCanvasToContent(map: MapExport): MapExport {
  const contentPoints = [
    ...map.regions.flatMap(({ points }) => points),
    ...map.cities.flatMap(({ x, y, width, height }) => [
      { x: x - width / 2, y: y - height / 2 },
      { x: x + width / 2, y: y + height / 2 },
    ]),
  ];
  const minX = Math.min(...contentPoints.map(({ x }) => x)) - MAP_CONTENT_PADDING;
  const minY = Math.min(...contentPoints.map(({ y }) => y)) - MAP_CONTENT_PADDING;
  const maxX = Math.max(...contentPoints.map(({ x }) => x)) + MAP_CONTENT_PADDING;
  const maxY = Math.max(...contentPoints.map(({ y }) => y)) + MAP_CONTENT_PADDING;

  return {
    ...map,
    mapWidth: maxX - minX,
    mapHeight: maxY - minY,
    regions: map.regions.map((region) => ({
      ...region,
      points: region.points.map(({ x, y }) => ({ x: x - minX, y: y - minY })),
    })),
    cities: map.cities.map((city) => ({
      ...city,
      x: city.x - minX,
      y: city.y - minY,
    })),
  };
}

const capitalWarAttackMap = fitMapCanvasToContent(parseMapData(attackMapJson, 'generic'));
const capitalWarDefenceMap = parseMapData(defenceMapJson, 'generic');
const capitalWarAllianceStorageKey = 'state565.offlineMap.capitalWar.svs.alliances.v1';
const capitalWarMaps: Record<CapitalWarMapSide, {
  mapKey: string;
  mapName: string;
  mapDefinition: MapExport;
}> = {
  attack: {
    mapKey: 'state565.offlineMap.capitalWar.svs.v1',
    mapName: 'Capital War',
    mapDefinition: capitalWarAttackMap,
  },
  defence: {
    mapKey: 'state565.offlineMap.capitalWar.svs.defence.v1',
    mapName: 'Capital War',
    mapDefinition: capitalWarDefenceMap,
  },
};
const MAP_FADE_OUT_DURATION_MS = 220;
const MAP_FADE_IN_DURATION_MS = 280;
const CAPITAL_WAR_SIDES: CapitalWarMapSide[] = ['attack', 'defence'];

type MapTransferDialog =
  | { kind: 'export' }
  | { kind: 'import'; bundle: PersonalMapFileBundle };

function readCapitalWarCollection(side: CapitalWarMapSide): LocalPersonalMapCollection {
  const { mapKey, mapName, mapDefinition } = capitalWarMaps[side];
  return readLocalPersonalMapCollection(
    `${mapKey}.collection.v1`,
    mapKey,
    createInitialMapState(mapDefinition, mapName),
  );
}

export function alignCapitalWarCollections(
  attack: LocalPersonalMapCollection,
  defence: LocalPersonalMapCollection,
  selectedSide: CapitalWarMapSide = 'attack',
  sharedAlliances = attack.maps[0]?.map.alliances ?? defence.maps[0]?.map.alliances ?? [],
): Record<CapitalWarMapSide, LocalPersonalMapCollection> {
  const collections = { attack, defence };
  const count = Math.max(attack.maps.length, defence.maps.length);
  const namingCollection = collections[selectedSide];
  const selectedIndex = Math.max(0, namingCollection.maps.findIndex(
    ({ id }) => id === namingCollection.selectedMapId,
  ));
  const maps: Record<CapitalWarMapSide, LocalPersonalMapCollection['maps']> = {
    attack: [],
    defence: [],
  };

  for (let index = 0; index < count; index += 1) {
    const attackEntry = attack.maps[index];
    const defenceEntry = defence.maps[index];
    const namingEntry = namingCollection.maps[index];
    const id = attackEntry?.id ?? defenceEntry?.id ?? `capital-war-map-${index + 1}`;
    const mapName = namingEntry?.map.mapName
      ?? attackEntry?.map.mapName
      ?? defenceEntry?.map.mapName
      ?? capitalWarMaps.attack.mapName;

    for (const side of CAPITAL_WAR_SIDES) {
      const existing = side === 'attack' ? attackEntry : defenceEntry;
      const map = existing?.map ?? createInitialMapState(capitalWarMaps[side].mapDefinition, mapName);
      maps[side].push({
        id,
        map: {
          ...map,
          mapName,
          alliances: sharedAlliances,
        },
      });
    }
  }

  const selectedId = maps.attack[Math.min(selectedIndex, maps.attack.length - 1)]?.id ?? 'default';
  return {
    attack: { selectedMapId: selectedId, maps: maps.attack },
    defence: { selectedMapId: selectedId, maps: maps.defence },
  };
}

function mirrorCapitalWarMapCollection(
  side: CapitalWarMapSide,
  source: LocalPersonalMapCollection,
  action: 'select' | 'create' | 'delete' | 'rename',
  deletedMapId?: string,
): void {
  const otherSide: CapitalWarMapSide = side === 'attack' ? 'defence' : 'attack';
  const storedTarget = readCapitalWarCollection(otherSide);
  const target = action === 'delete' && deletedMapId
    ? {
      ...storedTarget,
      maps: storedTarget.maps.filter(({ id }) => id !== deletedMapId),
    }
    : storedTarget;
  const sharedAlliances = source.maps[0]?.map.alliances ?? [];
  const maps = source.maps.map((entry, index) => {
    const existing = target.maps.find(({ id }) => id === entry.id)
      ?? (action === 'delete' ? undefined : target.maps[index]);
    const map = existing?.map
      ?? createInitialMapState(capitalWarMaps[otherSide].mapDefinition, entry.map.mapName ?? 'Capital War');
    return {
      id: entry.id,
      map: {
        ...map,
        mapName: entry.map.mapName ?? 'Capital War',
        alliances: sharedAlliances,
      },
    };
  });
  writeLocalPersonalMapAlliances(sharedAlliances, capitalWarAllianceStorageKey);
  writeLocalPersonalMapCollection({
    selectedMapId: source.selectedMapId,
    maps,
  }, `${capitalWarMaps[otherSide].mapKey}.collection.v1`);
}

function getCapitalWarAssignableRegionIds(side: CapitalWarMapSide): ReadonlySet<string> {
  const { mapDefinition } = capitalWarMaps[side];
  const structures = getCentralStructureAssignmentTargets(
    mapDefinition.regions,
    mapDefinition.cities,
  );
  return new Set(getAssignableMapRegions(mapDefinition.regions, structures).map(({ id }) => id));
}

function waitForMapTransition(duration: number): Promise<void> {
  const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration;
  return new Promise((resolve) => window.setTimeout(resolve, delay));
}

export function CapitalWarMapPage() {
  const [hasAcknowledgedDisclaimer, setHasAcknowledgedDisclaimer] = useState(
    () => hasAcknowledgedCapitalMapDisclaimer(),
  );
  const [activeMap, setActiveMap] = useState<'attack' | 'defence'>('attack');
  const [hasSwitchedMaps, setHasSwitchedMaps] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [isTutorialOpen, setIsTutorialOpen] = useState(false);
  const [isTutorialPickerOpen, setIsTutorialPickerOpen] = useState(false);
  const [isTutorialPromptOpen, setIsTutorialPromptOpen] = useState(false);
  const [tutorialPromptWasShown, setTutorialPromptWasShown] = useState(false);
  const [tutorialTopic, setTutorialTopic] = useState<CapitalWarTourTopicId>('full');
  const [mapTransition, setMapTransition] = useState<'idle' | 'fade-out' | 'fade-in'>('idle');
  const [editorReloadKey, setEditorReloadKey] = useState(0);
  const [mapTransferDialog, setMapTransferDialog] = useState<MapTransferDialog | null>(null);
  const [selectedTransferMaps, setSelectedTransferMaps] = useState<Set<CapitalWarMapSide>>(
    () => new Set(CAPITAL_WAR_SIDES),
  );
  const [isMapTransferBusy, setIsMapTransferBusy] = useState(false);
  const [mapTransferError, setMapTransferError] = useState<string | null>(null);
  const [sharedAllianceSnapshot, setSharedAllianceSnapshot] = useState<PersonalMapAlliance[]>();
  const [tutorialBridges, setTutorialBridges] = useState<
    Partial<Record<CapitalWarMapSide, PersonalMapTutorialBridge>>
  >({});
  const saveDraftRefs = useRef<Partial<Record<CapitalWarMapSide, () => Promise<void>>>>({});
  const registerTutorialBridge = useCallback((
    side: CapitalWarMapSide,
    bridge: PersonalMapTutorialBridge | null,
  ) => {
    setTutorialBridges((current) => {
      const next = { ...current };
      if (bridge) next[side] = bridge;
      else delete next[side];
      return next;
    });
  }, []);
  const registerAttackTutorialBridge = useCallback(
    (bridge: PersonalMapTutorialBridge | null) => registerTutorialBridge('attack', bridge),
    [registerTutorialBridge],
  );
  const registerDefenceTutorialBridge = useCallback(
    (bridge: PersonalMapTutorialBridge | null) => registerTutorialBridge('defence', bridge),
    [registerTutorialBridge],
  );
  const handleMapCollectionChange = useCallback(async (
    side: CapitalWarMapSide,
    collection: LocalPersonalMapCollection,
    action: 'select' | 'create' | 'delete' | 'rename',
    deletedMapId?: string,
  ) => {
    const otherSide: CapitalWarMapSide = side === 'attack' ? 'defence' : 'attack';
    const saveOtherDraft = saveDraftRefs.current[otherSide];
    if (!saveOtherDraft) {
      throw new Error('The other Capital War mode is not ready to save.');
    }
    await saveOtherDraft();
    mirrorCapitalWarMapCollection(side, collection, action, deletedMapId);
    setEditorReloadKey((key) => key + 1);
  }, []);
  const { t } = useTranslation();
  const [, navigate] = useLocation();
  const registerSaveDraft = useCallback((
    side: CapitalWarMapSide,
    saveDraft: (() => Promise<void>) | null,
  ) => {
    if (saveDraft) saveDraftRefs.current[side] = saveDraft;
    else delete saveDraftRefs.current[side];
  }, []);
  const registerAttackSaveDraft = useCallback(
    (saveDraft: (() => Promise<void>) | null) => registerSaveDraft('attack', saveDraft),
    [registerSaveDraft],
  );
  const registerDefenceSaveDraft = useCallback(
    (saveDraft: (() => Promise<void>) | null) => registerSaveDraft('defence', saveDraft),
    [registerSaveDraft],
  );

  useEffect(() => {
    try {
      const alliances = readLocalPersonalMapAlliances(capitalWarAllianceStorageKey)
        ?? readCapitalWarCollection('attack').maps[0]?.map.alliances
        ?? readCapitalWarCollection('defence').maps[0]?.map.alliances
        ?? [];
      const aligned = alignCapitalWarCollections(
        readCapitalWarCollection('attack'),
        readCapitalWarCollection('defence'),
        'attack',
        alliances,
      );
      writeLocalPersonalMapAlliances(alliances, capitalWarAllianceStorageKey);
      writeLocalPersonalMapCollection(aligned.attack, `${capitalWarMaps.attack.mapKey}.collection.v1`);
      writeLocalPersonalMapCollection(aligned.defence, `${capitalWarMaps.defence.mapKey}.collection.v1`);
      setSharedAllianceSnapshot(alliances);
      setEditorReloadKey((key) => key + 1);
    } catch (error) {
      console.error('Unable to synchronize Capital War map names and selections.', error);
      setMapTransferError(
        error instanceof Error ? error.message : 'Unable to synchronize Capital War maps.',
      );
    }
  }, []);

  useEffect(() => {
    if (
      tutorialPromptWasShown
      || !hasAcknowledgedDisclaimer
      || !tutorialBridges[activeMap]
      || isTutorialOpen
      || isTutorialPickerOpen
    ) return;
    setTutorialPromptWasShown(true);
    if (readTourStatus(undefined, CAPITAL_WAR_TOUR_STORAGE_KEY)) return;
    setIsTutorialPromptOpen(true);
  }, [
    activeMap,
    hasAcknowledgedDisclaimer,
    isTutorialOpen,
    isTutorialPickerOpen,
    tutorialBridges,
    tutorialPromptWasShown,
  ]);

  if (!hasAcknowledgedDisclaimer) {
    return (
      <Dialog open>
        <DialogContent
          className="max-w-2xl gap-5"
          showCloseButton={false}
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <DialogHeader className="space-y-2">
            <DialogTitle>{t('capitalMapDisclaimer.title')}</DialogTitle>
            <DialogDescription>{t('capitalMapDisclaimer.intro')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-sm leading-6">
            <p>{t('capitalMapDisclaimer.sensitivity')}</p>
            <p>
              {t('capitalMapDisclaimer.securityLead')}{' '}
              <strong>{t('capitalMapDisclaimer.localData')}</strong>
            </p>
            <p>{t('capitalMapDisclaimer.responsibility')}</p>
            <p>{t('capitalMapDisclaimer.recovery')}</p>
            <p><strong>{t('capitalMapDisclaimer.acknowledgment')}</strong></p>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => navigate('/map')}
            >
              {t('capitalMapDisclaimer.goBack')}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                acknowledgeCapitalMapDisclaimer();
                setHasAcknowledgedDisclaimer(true);
              }}
            >
              {t('capitalMapDisclaimer.continue')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  const handleModeChange = (nextMap: 'attack' | 'defence') => {
    if (nextMap === activeMap || isSwitching) return;
    const saveDraft = saveDraftRefs.current[activeMap];
    if (!saveDraft) {
      console.error('Unable to switch the Capital War map before its save handler is ready.');
      return;
    }

    setIsSwitching(true);
    void saveDraft()
      .then(async () => {
        setMapTransition('fade-out');
        await waitForMapTransition(MAP_FADE_OUT_DURATION_MS);
        setHasSwitchedMaps(true);
        setActiveMap(nextMap);
        setMapTransition('fade-in');
        await waitForMapTransition(MAP_FADE_IN_DURATION_MS);
        setMapTransition('idle');
      })
      .catch((error: unknown) => {
        console.error('Unable to save the current Capital War map before switching.', error);
      })
      .finally(() => setIsSwitching(false));
  };

  const renderModeSelector = () => (
    <div
      className="capital-war-mode-selector"
      data-active-map={activeMap}
      data-has-switched={hasSwitchedMaps}
      data-tour="map-modes"
      role="group"
      aria-label="Capital War map mode"
    >
      <span className="capital-war-mode-selector-indicator" aria-hidden="true" />
      <button
        type="button"
        className="button capital-war-mode-option"
        data-map-side="attack"
        aria-label="Attack map"
        aria-pressed={activeMap === 'attack'}
        data-testid="capital-war-attack-mode"
        disabled={isSwitching}
        onClick={() => handleModeChange('attack')}
      >
        <Swords size={17} aria-hidden="true" />
        <span>Attack</span>
      </button>
      <button
        type="button"
        className="button capital-war-mode-option"
        data-map-side="defence"
        aria-label="Defence map"
        aria-pressed={activeMap === 'defence'}
        data-testid="capital-war-defence-mode"
        disabled={isSwitching}
        onClick={() => handleModeChange('defence')}
      >
        <Shield size={17} fill="currentColor" strokeWidth={1.7} aria-hidden="true" />
        <span>Defence</span>
      </button>
    </div>
  );

  const openTutorialPicker = () => {
    setIsTutorialPromptOpen(false);
    setTutorialPromptWasShown(true);
    setIsTutorialOpen(false);
    setIsTutorialPickerOpen(true);
  };

  const startFullTutorial = () => {
    setIsTutorialPromptOpen(false);
    setTutorialPromptWasShown(true);
    setTutorialTopic('full');
    setIsTutorialOpen(true);
  };

  const confirmMapTransfer = async () => {
    if (!mapTransferDialog || selectedTransferMaps.size === 0 || isMapTransferBusy) return;
    setIsMapTransferBusy(true);
    setMapTransferError(null);
    try {
      const saveDraft = saveDraftRefs.current[activeMap];
      if (!saveDraft) throw new Error('The active map is not ready to save.');
      await saveDraft();

      if (mapTransferDialog.kind === 'export') {
        const maps: Partial<Record<CapitalWarMapSide, ReturnType<typeof createInitialMapState>>> = {};
        for (const side of CAPITAL_WAR_SIDES) {
          if (!selectedTransferMaps.has(side)) continue;
          const collection = readCapitalWarCollection(side);
          const selectedMap = collection.maps.find(({ id }) => id === collection.selectedMapId);
          if (!selectedMap) throw new Error(`The selected ${side} map could not be found.`);
          maps[side] = selectedMap.map;
        }
        const contents = serializePersonalMapBundleFile(maps);
        const url = URL.createObjectURL(new Blob([contents], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = getPersonalMapExportFilename('Capital War');
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        toast.success(t('personalMap.mapExportSuccess'));
      } else {
        const collections: Record<CapitalWarMapSide, LocalPersonalMapCollection> = {
          attack: readCapitalWarCollection('attack'),
          defence: readCapitalWarCollection('defence'),
        };
        const firstSelectedSide = CAPITAL_WAR_SIDES.find((side) =>
          selectedTransferMaps.has(side) && mapTransferDialog.bundle.maps[side]);
        if (!firstSelectedSide) throw new Error('Choose at least one map to import.');
        let sharedAlliances = readLocalPersonalMapAlliances(capitalWarAllianceStorageKey)
          ?? collections[firstSelectedSide].maps[0].map.alliances;

        const importedSides: CapitalWarMapSide[] = [];
        for (const side of CAPITAL_WAR_SIDES) {
          const importedMap = mapTransferDialog.bundle.maps[side];
          if (!selectedTransferMaps.has(side) || !importedMap) continue;
          validatePersonalMapFileData(importedMap, getCapitalWarAssignableRegionIds(side));
          const result = importPersonalMapIntoCollection(
            importedMap,
            collections[side],
            capitalWarMaps[side].mapName,
            sharedAlliances,
          );
          collections[side] = result.collection;
          if (result.sharedAlliances) sharedAlliances = result.sharedAlliances;
          importedSides.push(side);
        }

        const alignedCollections = alignCapitalWarCollections(
          collections.attack,
          collections.defence,
          firstSelectedSide,
          sharedAlliances,
        );
        collections.attack = alignedCollections.attack;
        collections.defence = alignedCollections.defence;
        writeLocalPersonalMapAlliances(sharedAlliances, capitalWarAllianceStorageKey);
        setSharedAllianceSnapshot(sharedAlliances);
        for (const side of CAPITAL_WAR_SIDES) {
          const collection = {
            ...collections[side],
            maps: collections[side].maps.map((entry) => ({
              ...entry,
              map: { ...entry.map, alliances: sharedAlliances },
            })),
          };
          writeLocalPersonalMapCollection(collection, `${capitalWarMaps[side].mapKey}.collection.v1`);
        }
        setEditorReloadKey((key) => key + 1);
        if (importedSides.length === 1 && importedSides[0] !== activeMap) {
          setIsSwitching(true);
          try {
            setMapTransition('fade-out');
            await waitForMapTransition(MAP_FADE_OUT_DURATION_MS);
            setHasSwitchedMaps(true);
            setActiveMap(importedSides[0]);
            setMapTransition('fade-in');
            await waitForMapTransition(MAP_FADE_IN_DURATION_MS);
            setMapTransition('idle');
          } finally {
            setIsSwitching(false);
          }
        }
        toast.success(t('personalMap.mapImportSuccess'));
      }

      setMapTransferDialog(null);
    } catch (error) {
      console.error('Unable to complete the Capital War map transfer.', error);
      setMapTransferError(error instanceof Error ? error.message : 'Unable to complete the map transfer.');
    } finally {
      setIsMapTransferBusy(false);
    }
  };

  return (
    <div className="capital-war-map-transition" data-transition={mapTransition}>
      {mapTransferError && <DismissibleToast message={mapTransferError} />}
      {CAPITAL_WAR_SIDES.map((side) => (
        <div
          key={`${side}-${editorReloadKey}`}
          data-capital-map-side={side}
          hidden={activeMap !== side}
        >
          <OfflineMapEditorPage
            mapKey={capitalWarMaps[side].mapKey}
            mapName={capitalWarMaps[side].mapName}
            mapDefinition={capitalWarMaps[side].mapDefinition}
            initialZoom={side === 'attack' ? 1 : undefined}
            sharedAllianceStorageKey={capitalWarAllianceStorageKey}
            sharedAlliances={sharedAllianceSnapshot}
            onSharedAlliancesChange={setSharedAllianceSnapshot}
            onTutorialBridgeChange={side === 'attack'
              ? registerAttackTutorialBridge
              : registerDefenceTutorialBridge}
            showMapFrame={false}
            showAssignmentPatterns={false}
            showRegionAllianceLabels
            showAllianceOverlays={false}
            showCursorCoordinates={false}
            assignmentPopupGap={100}
            showResetAssignments
            showImageDownload
            includeImageLegend={false}
            allowMultipleMaps
            tutorialAddAllianceGuide={isTutorialOpen
              && (tutorialTopic === 'full' || tutorialTopic === 'alliances')}
            mapStageActions={renderModeSelector()}
            headerActions={
              <TourHelpButton onOpenHelp={openTutorialPicker} />
            }
            onSaveDraftReady={side === 'attack'
              ? registerAttackSaveDraft
              : registerDefenceSaveDraft}
            onMapCollectionChange={(collection, action, deletedMapId) =>
              handleMapCollectionChange(side, collection, action, deletedMapId)}
            onExportMapRequest={() => {
              setSelectedTransferMaps(new Set(CAPITAL_WAR_SIDES));
              setMapTransferDialog({ kind: 'export' });
            }}
            onImportMapBundle={(bundle) => {
              const availableSides = CAPITAL_WAR_SIDES.filter((mapSide) => bundle.maps[mapSide]);
              setSelectedTransferMaps(new Set(availableSides));
              setMapTransferDialog({ kind: 'import', bundle });
            }}
          />
        </div>
      ))}
      <CapitalWarTourPicker
        open={isTutorialPickerOpen}
        onOpenChange={setIsTutorialPickerOpen}
        onSelect={(topic) => {
          setIsTutorialPromptOpen(false);
          setTutorialPromptWasShown(true);
          setTutorialTopic(topic);
          setIsTutorialPickerOpen(false);
          setIsTutorialOpen(true);
        }}
      />
      <TourPrompt
        open={isTutorialPromptOpen}
        copy={{
          title: t('capitalMapTutorial.prompt.title'),
          body: t('capitalMapTutorial.prompt.body'),
          start: t('capitalMapTutorial.prompt.start'),
          skip: t('capitalMapTutorial.prompt.skip'),
        }}
        onStart={startFullTutorial}
        onSkip={() => {
          setIsTutorialPromptOpen(false);
          writeTourStatus('dismissed', undefined, CAPITAL_WAR_TOUR_STORAGE_KEY);
        }}
      />
      <CapitalWarTutorial
        activeMap={activeMap}
        bridge={tutorialBridges[activeMap] ?? null}
        open={isTutorialOpen}
        topic={tutorialTopic}
        onClose={(status) => {
          setIsTutorialOpen(false);
          writeTourStatus(status, undefined, CAPITAL_WAR_TOUR_STORAGE_KEY);
        }}
        onModeChange={handleModeChange}
      />
      <Dialog
        open={mapTransferDialog !== null}
        onOpenChange={(open) => {
          if (!open && !isMapTransferBusy) setMapTransferDialog(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {mapTransferDialog?.kind === 'import'
                ? t('personalMap.importMap')
                : t('personalMap.exportMap')}
            </DialogTitle>
            <DialogDescription>
              {t('personalMap.mapTransfer')}
            </DialogDescription>
          </DialogHeader>
          <div
            className={`capital-war-map-transfer-options${
              mapTransferDialog?.kind === 'import'
                && CAPITAL_WAR_SIDES.filter((side) => mapTransferDialog.bundle.maps[side]).length === 1
                ? ' is-single-option'
                : ''
            }`}
          >
            {CAPITAL_WAR_SIDES.map((side) => {
              const isAvailable = mapTransferDialog?.kind !== 'import'
                || Boolean(mapTransferDialog.bundle.maps[side]);
              if (!isAvailable) return null;
              const isSelected = selectedTransferMaps.has(side);
              const MapSideIcon = side === 'attack' ? Swords : Shield;
              return (
                <label
                  key={side}
                  className={`capital-war-map-transfer-option${isSelected ? ' is-selected' : ''}`}
                  data-map-side={side}
                  data-selected={isSelected}
                >
                  <Checkbox
                    className="capital-war-map-transfer-checkbox"
                    checked={isSelected}
                    disabled={isMapTransferBusy}
                    onCheckedChange={(checked) => {
                      setSelectedTransferMaps((current) => {
                        const next = new Set(current);
                        if (checked === true) next.add(side);
                        else next.delete(side);
                        return next;
                      });
                    }}
                  />
                  <span className="capital-war-map-transfer-icon" aria-hidden="true">
                    <MapSideIcon
                      size={22}
                      fill={side === 'defence' ? 'currentColor' : 'none'}
                      strokeWidth={side === 'defence' ? 1.7 : 2}
                    />
                  </span>
                  <span className="capital-war-map-transfer-copy">
                    <span className="capital-war-map-transfer-title">
                      {side === 'attack' ? 'Attack' : 'Defence'}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          <DialogFooter>
            <button
              type="button"
              className="button button-secondary"
              disabled={isMapTransferBusy}
              onClick={() => setMapTransferDialog(null)}
            >
              {t('common.actions.cancel')}
            </button>
            <button
              type="button"
              className="button button-primary"
              disabled={selectedTransferMaps.size === 0 || isMapTransferBusy}
              onClick={() => { void confirmMapTransfer(); }}
            >
              {mapTransferDialog?.kind === 'import'
                ? t('personalMap.importMap')
                : t('personalMap.exportMap')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
