import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { useIsMobile } from '@/hooks/use-mobile';
import { Map as MapIcon, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { DismissibleToast } from '@/components/DismissibleToast';
import { GamePlayerAuthProvider, useGamePlayerAuth } from '@/components/game/GamePlayerAuthProvider';
import type { MapImageLegendEntry } from '@/components/MapImageDownloadButton';
import {
  InteractiveMapEditor,
  type PersonalMapToolbarPlaybackAction,
  type PersonalMapTutorialBridge,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import { PersonalMapAccountDialog } from '@/components/interactive-map/PersonalMapAccountDialog';
import {
  PersonalMapAccountSettingsDialog,
  type PersonalMapAccountSurface,
} from '@/components/interactive-map/PersonalMapAccountSettingsDialog';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';
import { PersonalMapShareDialog } from '@/components/interactive-map/PersonalMapShareDialog';
import { PersonalMapSyncDialog } from '@/components/interactive-map/PersonalMapSyncDialog';
import { useTourController } from '@/components/interactive-map/tutorial/useTourController';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createPersonalMap,
  deletePersonalMapAlliance,
  getPersonalMaps,
  getPersonalMap,
  createPersonalMapRegistrationData,
  createPersonalMapMode,
  deletePersonalMapMode,
  reorderPersonalMapModes,
  savePersonalMapModeAssignments,
  setPersonalMapSharePassword,
  removePersonalMapSharePassword,
  updatePersonalMapShareSlug,
  updatePersonalMapAlliance,
  addPersonalMapAlliance,
  updatePersonalMapMode,
  updatePersonalMapName,
  type PersonalMapAllianceInput,
  type PersonalMapAssignment,
  type PersonalMapData,
  type PersonalMapMode,
  type PersonalMapSummary,
} from '@/lib/personalMapApi';
import {
  clearLocalMapUploadPending,
  clearLocalPersonalMap,
  createLocalPersonalMapMode,
  deleteLocalPersonalMapMode,
  createEmptyLocalPersonalMap,
  getLocalMapUploadOwner,
  hasLocalPersonalMapData,
  markLocalMapUploadPending,
  readLocalPersonalMap,
  updateLocalModeAssignments,
  updateLocalPersonalMapMode,
  reorderLocalPersonalMapModes,
  writeLocalPersonalMap,
} from '@/lib/localPersonalMapStore';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceTag,
} from '@/lib/personalMapValidation';

const PERSONAL_MAP_QUERY_KEY = ['personal-map'] as const;
type PersonalMapModeMetadata = Pick<
  PersonalMapMode,
  'name' | 'patternId' | 'startDate' | 'endDate'
>;

function preserveLatestModeAssignments(
  modes: PersonalMapMode[],
  currentModes: PersonalMapMode[],
): PersonalMapMode[] {
  const currentById = new Map(currentModes.map((mode) => [mode.id, mode]));
  return modes.map((mode) => {
    const current = currentById.get(mode.id);
    return current && current.assignmentsVersion > mode.assignmentsVersion
      ? {
        ...mode,
        assignments: current.assignments,
        assignmentsVersion: current.assignmentsVersion,
      }
      : mode;
  });
}

function getStoredPersonalMapId(username: string): string | null {
  try {
    return window.localStorage.getItem(`personal-map-selected:${username}`);
  } catch (error) {
    console.error('Unable to read the selected personal map.', error);
    return null;
  }
}

function storePersonalMapId(username: string, mapId: string): void {
  try {
    window.localStorage.setItem(`personal-map-selected:${username}`, mapId);
  } catch (error) {
    console.error('Unable to remember the selected personal map.', error);
  }
}

function getLocalMapState(): { map: PersonalMapData; error: string | null } {
  try {
    return { map: readLocalPersonalMap(), error: null };
  } catch (error) {
    console.error('Unable to read the local personal map draft.', error);
    return {
      map: createEmptyLocalPersonalMap(),
      error: error instanceof Error ? error.message : 'The local map draft could not be read.',
    };
  }
}

function createLocalAllianceId(): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `local-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function PersonalMapPageContent() {
  const { t } = useTranslation();
  const isCompactMapLayout = useIsMobile(850);
  const queryClient = useQueryClient();
  const { account } = useGamePlayerAuth();
  const [localState, setLocalState] = useState(getLocalMapState);
  const localMapRef = useRef(localState.map);
  const [localDraftDirty, setLocalDraftDirty] = useState(false);
  const localDraftDirtyRef = useRef(false);
  const [saveAction, setSaveAction] = useState<PersonalMapToolbarSaveAction | null>(null);
  const [playbackAction, setPlaybackAction] = useState<PersonalMapToolbarPlaybackAction | null>(null);
  const [tutorialBridge, setTutorialBridge] = useState<PersonalMapTutorialBridge | null>(null);
  const [mapEditorReady, setMapEditorReady] = useState(false);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [accountSurface, setAccountSurface] = useState<PersonalMapAccountSurface>(null);
  const accountButtonRef = useRef<HTMLButtonElement | null>(null);
  const [accountDialogInitialMode, setAccountDialogInitialMode] = useState<'sign-in' | 'sign-up'>('sign-up');
  const [mapSyncMode, setMapSyncMode] = useState<'conflict' | 'syncing' | 'error' | null>(null);
  const [mapSyncBusy, setMapSyncBusy] = useState(false);
  const [mapSyncBusyAction, setMapSyncBusyAction] = useState<
    'account' | 'local' | 'retry' | 'automatic' | null
  >(null);
  const [mapSyncError, setMapSyncError] = useState<string | null>(null);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareAfterAuth, setShareAfterAuth] = useState(false);
  const [shareLinkAfterAuth, setShareLinkAfterAuth] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timeout = window.setTimeout(() => setCopied(false), 2000);
    return () => window.clearTimeout(timeout);
  }, [copied]);
  const [selectedMapId, setSelectedMapId] = useState<string | null>(null);
  const [createMapDialogOpen, setCreateMapDialogOpen] = useState(false);
  const [newMapName, setNewMapName] = useState('');
  const [createMapBusy, setCreateMapBusy] = useState(false);
  const [createMapError, setCreateMapError] = useState<string | null>(null);
  const [isRenamingMap, setIsRenamingMap] = useState(false);
  const [renameMapName, setRenameMapName] = useState('');
  const [renameMapBusy, setRenameMapBusy] = useState(false);
  const [renameMapError, setRenameMapError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const legendEntriesRef = useRef<MapImageLegendEntry[] | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const mapSyncHandledUsernameRef = useRef<string | null>(null);
  const mapSyncRetryModeRef = useRef<'create-only' | 'local-wins'>('create-only');
  const accountUsername = account.status === 'authenticated' ? account.username : null;
  const mapListQueryKey = useMemo(
    () => [...PERSONAL_MAP_QUERY_KEY, accountUsername, 'list'],
    [accountUsername],
  );
  const mapsQuery = useQuery({
    queryKey: mapListQueryKey,
    queryFn: ({ signal }) => getPersonalMaps(signal),
    enabled: account.status === 'authenticated',
    retry: false,
    staleTime: 0,
  });
  const mapQueryKey = useMemo(
    () => [...PERSONAL_MAP_QUERY_KEY, accountUsername, selectedMapId],
    [accountUsername, selectedMapId],
  );
  const mapQuery = useQuery({
    queryKey: mapQueryKey,
    queryFn: ({ signal }) => getPersonalMap(selectedMapId!, signal),
    enabled: account.status === 'authenticated' && !!selectedMapId,
    retry: false,
    staleTime: 0,
  });
  const maps = mapsQuery.data ?? [];
  const accountMap = account.status === 'authenticated'
    && selectedMapId
    && mapQuery.data?.id === selectedMapId
    ? mapQuery.data
    : null;
  const activeMap = accountMap ?? localState.map;
  const accountMapLoading = account.status === 'loading'
    || (
      account.status === 'authenticated'
      && !mapsQuery.isError
      && (
        mapsQuery.isPending
        || (
          mapsQuery.isSuccess
          && maps.length > 0
          && (!selectedMapId || (mapQuery.isPending && !mapQuery.isError))
        )
      )
    );
  const localOnly = accountMap === null && (
    account.status !== 'authenticated'
    || mapsQuery.isError
    || mapQuery.isError
    || (mapsQuery.isSuccess && maps.length === 0)
  );
  const localMapHasData = hasLocalPersonalMapData(localState.map);
  const shareIdentifier = accountMap?.shareSlug ?? accountMap?.id ?? accountMap?.shareToken;
  const shareUrl = shareIdentifier
    ? `${window.location.origin}/map/city/share/${encodeURIComponent(shareIdentifier)}`
    : null;
  const tutorial = useTourController({
    isAuthenticated: account.status === 'authenticated',
    hasOtherMaps: account.status === 'authenticated' && maps.length > 1,
    hasAlliances: activeMap.alliances.length > 0,
    canAddAlliance: activeMap.alliances.length < MAX_PERSONAL_MAP_ALLIANCES,
    editorReady: mapEditorReady
      && !accountMapLoading
      && !localState.error
      && !(account.status === 'authenticated' && (mapsQuery.isError || mapQuery.isError)),
    bridge: tutorialBridge,
  });

  useEffect(() => {
    if (account.status !== 'authenticated' || !mapsQuery.isSuccess) return;
    const storedMapId = getStoredPersonalMapId(account.username);
    const nextMapId = maps.some((map) => map.id === selectedMapId)
      ? selectedMapId
      : maps.some((map) => map.id === storedMapId)
        ? storedMapId
        : maps[0]?.id ?? null;
    if (nextMapId !== selectedMapId) setSelectedMapId(nextMapId);
    if (nextMapId) storePersonalMapId(account.username, nextMapId);
  }, [account, maps, mapsQuery.isSuccess, selectedMapId]);

  const markLocalDraftDirty = useCallback(() => {
    localDraftDirtyRef.current = true;
    setLocalDraftDirty(true);
  }, []);
  const handleSaveActionChange = useCallback((action: PersonalMapToolbarSaveAction | null) => {
    setSaveAction((current) => {
      if (
        action
        && current
        && action.state === current.state
        && action.autoSaving === current.autoSaving
      ) {
        return current;
      }
      return action;
    });
  }, []);

  const updateMapCache = useCallback((map: PersonalMapData) => {
    if (!accountUsername || !map.id) return;
    const mapId = map.id;
    void queryClient.cancelQueries({ queryKey: mapListQueryKey, exact: true });
    queryClient.setQueryData([...PERSONAL_MAP_QUERY_KEY, accountUsername, mapId], map);
    queryClient.setQueryData<PersonalMapSummary[]>(mapListQueryKey, (current) => {
      const currentSummary = current?.find((item) => item.id === mapId);
      if (!currentSummary && (!map.mapName || !map.createdAt || !map.updatedAt)) return current;
      const updatedSummary: PersonalMapSummary = {
        id: mapId,
        mapName: map.mapName ?? currentSummary?.mapName ?? t('personalMap.defaultMapName'),
        createdAt: map.createdAt ?? currentSummary?.createdAt ?? '',
        updatedAt: map.updatedAt ?? currentSummary?.updatedAt ?? '',
        shareSlug: map.shareSlug ?? null,
        passwordProtected: map.passwordProtected,
      };
      return current
        ? current.some((item) => item.id === mapId)
          ? current.map((item) => item.id === mapId ? updatedSummary : item)
          : [...current, updatedSummary]
        : [updatedSummary];
    });
  }, [accountUsername, mapListQueryKey, queryClient, t]);

  const commitLocalMap = useCallback((
    update: (current: PersonalMapData) => PersonalMapData,
  ) => {
    const next = update(localMapRef.current);
    localMapRef.current = next;
    setLocalState({ map: next, error: null });
    markLocalDraftDirty();
  }, [markLocalDraftDirty]);

  const saveLocalDraft = useCallback(async () => {
    try {
      writeLocalPersonalMap(localMapRef.current);
      localDraftDirtyRef.current = false;
      setLocalDraftDirty(false);
      setLocalState((current) => ({ ...current, error: null }));
    } catch (error) {
      console.error('Unable to save the local personal map draft.', error);
      const message = error instanceof Error ? error.message : 'The map could not be saved on this device.';
      setLocalState((current) => ({ ...current, error: message }));
      throw new Error(message);
    }
  }, []);

  const saveLocalAssignments = useCallback(async (
    modeId: string,
    assignments: PersonalMapAssignment[],
  ): Promise<PersonalMapMode> => {
    commitLocalMap((current) => updateLocalModeAssignments(current, modeId, assignments));
    const savedMode = localMapRef.current.modes.find(({ id }) => id === modeId);
    if (!savedMode) throw new Error('The local personal map mode no longer exists.');
    return savedMode;
  }, [commitLocalMap]);
  const addLocalAlliance = useCallback(async (alliance: PersonalMapAllianceInput) => {
    const id = createLocalAllianceId();
    commitLocalMap((current) => ({
      ...current,
      alliances: [...current.alliances, { ...alliance, id }],
    }));
    return id;
  }, [commitLocalMap]);
  const updateLocalAlliance = useCallback(async (id: string, alliance: PersonalMapAllianceInput) => {
    commitLocalMap((current) => ({
      ...current,
      alliances: current.alliances.map((item) => item.id === id ? { ...item, ...alliance } : item),
    }));
  }, [commitLocalMap]);
  const deleteLocalAlliance = useCallback(async (id: string) => {
    commitLocalMap((current) => ({
      ...current,
      alliances: current.alliances.filter((item) => item.id !== id),
      modes: current.modes.map((mode) => {
        const assignments = mode.assignments.filter((item) => item.allianceId !== id);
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
  }, [commitLocalMap]);

  const saveAssignments = useCallback(async (
    modeId: string,
    assignments: PersonalMapAssignment[],
    expectedVersion: number,
  ): Promise<PersonalMapMode> => {
    if (localOnly) {
      return saveLocalAssignments(modeId, assignments);
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const mode = accountMap.modes.find(({ id }) => id === modeId);
    if (!mode) throw new Error('The personal map mode no longer exists.');
    const savedMode = await savePersonalMapModeAssignments(
      accountMap.id,
      mode.id,
      expectedVersion,
      assignments,
    );
    const cachedMap = accountUsername
      ? queryClient.getQueryData<PersonalMapData>([...PERSONAL_MAP_QUERY_KEY, accountUsername, accountMap.id])
      : undefined;
    const currentMap = cachedMap ?? accountMap;
    updateMapCache({
      ...currentMap,
      modes: currentMap.modes.map((item) => item.id === savedMode.id ? savedMode : item),
    });
    return savedMode;
  }, [accountMap, accountUsername, localOnly, queryClient, saveLocalAssignments, t, updateMapCache]);

  const createMapMode = useCallback(async (input: PersonalMapModeMetadata) => {
    if (localOnly) {
      let createdMode: PersonalMapMode | null = null;
      commitLocalMap((current) => {
        const result = createLocalPersonalMapMode(current, input);
        createdMode = result.mode;
        return result.map;
      });
      await saveLocalDraft();
      if (!createdMode) throw new Error(t('personalMap.modeManager.saveFailed'));
      return createdMode;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const mode = await createPersonalMapMode(accountMap.id, input);
    const cachedMap = accountUsername
      ? queryClient.getQueryData<PersonalMapData>([...PERSONAL_MAP_QUERY_KEY, accountUsername, accountMap.id])
      : undefined;
    const currentMap = cachedMap ?? accountMap;
    updateMapCache({ ...currentMap, modes: [...currentMap.modes, mode] });
    return mode;
  }, [accountMap, accountUsername, commitLocalMap, localOnly, queryClient, saveLocalDraft, t, updateMapCache]);

  const editMapMode = useCallback(async (modeId: string, input: PersonalMapModeMetadata) => {
    if (localOnly) {
      let updatedMode: PersonalMapMode | null = null;
      commitLocalMap((current) => {
        const result = updateLocalPersonalMapMode(current, modeId, input);
        updatedMode = result.mode;
        return result.map;
      });
      await saveLocalDraft();
      if (!updatedMode) throw new Error(t('personalMap.modeManager.saveFailed'));
      return updatedMode;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const mode = await updatePersonalMapMode(accountMap.id, modeId, input);
    const cachedMap = accountUsername
      ? queryClient.getQueryData<PersonalMapData>([...PERSONAL_MAP_QUERY_KEY, accountUsername, accountMap.id])
      : undefined;
    const currentMap = cachedMap ?? accountMap;
    updateMapCache({
      ...currentMap,
      modes: preserveLatestModeAssignments(
        currentMap.modes.map((item) => item.id === mode.id ? mode : item),
        currentMap.modes,
      ),
    });
    return mode;
  }, [accountMap, accountUsername, commitLocalMap, localOnly, queryClient, saveLocalDraft, t, updateMapCache]);

  const reorderMapModes = useCallback(async (modeIds: string[]) => {
    if (localOnly) {
      commitLocalMap((current) => reorderLocalPersonalMapModes(current, modeIds));
      await saveLocalDraft();
      return;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const modes = await reorderPersonalMapModes(accountMap.id, modeIds);
    const cachedMap = accountUsername
      ? queryClient.getQueryData<PersonalMapData>([...PERSONAL_MAP_QUERY_KEY, accountUsername, accountMap.id])
      : undefined;
    const currentMap = cachedMap ?? accountMap;
    const reorderedIds = new Map(modes.map((mode) => [mode.id, mode.order]));
    const mergedModes = currentMap.modes
      .map((mode) => {
        const order = reorderedIds.get(mode.id);
        return order === undefined ? mode : { ...mode, order };
      })
      .sort((first, second) => first.order - second.order);
    updateMapCache({
      ...currentMap,
      modes: mergedModes,
    });
  }, [accountMap, accountUsername, commitLocalMap, localOnly, queryClient, saveLocalDraft, t, updateMapCache]);

  const removeMapMode = useCallback(async (modeId: string) => {
    if (localOnly) {
      commitLocalMap((current) => deleteLocalPersonalMapMode(current, modeId));
      await saveLocalDraft();
      return;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    await deletePersonalMapMode(accountMap.id, modeId);
    const cachedMap = accountUsername
      ? queryClient.getQueryData<PersonalMapData>([...PERSONAL_MAP_QUERY_KEY, accountUsername, accountMap.id])
      : undefined;
    const currentMap = cachedMap ?? accountMap;
    updateMapCache({
      ...currentMap,
      modes: currentMap.modes
        .filter((mode) => mode.id !== modeId)
        .map((mode, order) => ({ ...mode, order })),
    });
  }, [accountMap, accountUsername, commitLocalMap, localOnly, queryClient, saveLocalDraft, t, updateMapCache]);

  const addAlliance = useCallback(async (alliance: PersonalMapAllianceInput) => {
    if (localOnly) {
      return addLocalAlliance(alliance);
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const updatedMap = await addPersonalMapAlliance(accountMap.id, alliance);
    updateMapCache(updatedMap);
    const createdAlliance = updatedMap.alliances.find((item) =>
      item.tag.toUpperCase() === alliance.tag.toUpperCase());
    if (!createdAlliance) throw new Error('The saved map does not include the new player.');
    return createdAlliance.id;
  }, [accountMap, addLocalAlliance, localOnly, t, updateMapCache]);
  const editAlliance = useCallback(async (id: string, alliance: PersonalMapAllianceInput) => {
    if (localOnly) {
      await updateLocalAlliance(id, alliance);
      return;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    updateMapCache(await updatePersonalMapAlliance(accountMap.id, id, alliance));
  }, [accountMap, localOnly, t, updateLocalAlliance, updateMapCache]);
  const removeAlliance = useCallback(async (id: string) => {
    if (localOnly) {
      await deleteLocalAlliance(id);
      return;
    }
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const accountAlliance = accountMap?.alliances.find((alliance) => alliance.id === id);
    const localAlliance = accountAlliance
      ? localMapRef.current.alliances.find((alliance) =>
        normalizePersonalAllianceTag(alliance.tag) === normalizePersonalAllianceTag(accountAlliance.tag))
      : undefined;
    if (localAlliance) {
      await deleteLocalAlliance(localAlliance.id);
      await saveLocalDraft();
    }
    updateMapCache(await deletePersonalMapAlliance(accountMap.id, id));
  }, [accountMap, deleteLocalAlliance, localOnly, saveLocalDraft, t, updateMapCache]);

  const ensureAccountMap = useCallback(async (
    forceLocalDraft = false,
    onlyCreateWhenMissing = false,
  ): Promise<PersonalMapData> => {
    if (account.status !== 'authenticated') {
      throw new Error(t('personalMap.signInRequiredToShare'));
    }
    const localDraftWasDirty = localDraftDirtyRef.current;
    if (localDraftWasDirty) await saveLocalDraft();
    const draft = localMapRef.current;
    const availableMaps = await getPersonalMaps();
    const selectedMap = availableMaps.find((map) => map.id === selectedMapId) ?? availableMaps[0];
    if (selectedMap) {
      setSelectedMapId(selectedMap.id);
      storePersonalMapId(account.username, selectedMap.id);
    }
    const existing = selectedMap
      ? await getPersonalMap(selectedMap.id)
      : { exists: false as const };
    if (existing.exists && onlyCreateWhenMissing) {
      updateMapCache(existing);
      return existing;
    }
    const shouldTransferLocalDraft =
      forceLocalDraft
      || localDraftWasDirty
      || getLocalMapUploadOwner() === account.username
      || (!existing.exists && hasLocalPersonalMapData(draft));
    if (existing.exists && !shouldTransferLocalDraft) return existing;
    if (!existing.exists) markLocalMapUploadPending(account.username);
    let map = existing.exists
      ? existing
      : await createPersonalMap(
        draft.mapName ?? t('personalMap.defaultMapName'),
        draft.alliances.map(({ tag, name, color }) => ({ tag, name, color })),
      );
    if (map.id) {
      setSelectedMapId(map.id);
      storePersonalMapId(account.username, map.id);
    }
    if (shouldTransferLocalDraft) {
      const desiredTags = new Set(draft.alliances.map((alliance) =>
        normalizePersonalAllianceTag(alliance.tag)));
      for (const alliance of map.alliances) {
        if (!desiredTags.has(normalizePersonalAllianceTag(alliance.tag))) {
          if (!map.id) throw new Error(t('personalMap.mapNotSelected'));
          map = await deletePersonalMapAlliance(map.id, alliance.id);
        }
      }
    }
    for (const alliance of draft.alliances) {
      if (!map.id) throw new Error(t('personalMap.mapNotSelected'));
      const current = map.alliances.find((item) =>
        normalizePersonalAllianceTag(item.tag) === normalizePersonalAllianceTag(alliance.tag));
      if (!current) {
        map = await addPersonalMapAlliance(map.id, {
          tag: alliance.tag,
          name: alliance.name,
          color: alliance.color,
        });
      } else if (current.name !== alliance.name || current.color !== alliance.color) {
        map = await updatePersonalMapAlliance(map.id, current.id, {
          tag: alliance.tag,
          name: alliance.name,
          color: alliance.color,
        });
      }
    }
    const allianceIdsByTag = new Map(map.alliances.map((alliance) => [
      normalizePersonalAllianceTag(alliance.tag),
      alliance.id,
    ]));
    const mapDraftAssignments = (sourceMode: PersonalMapMode): PersonalMapAssignment[] =>
      sourceMode.assignments.flatMap(({ regionId, allianceId }) => {
        const accountAllianceId = draft.alliances.find((alliance) => alliance.id === allianceId);
        const mappedAllianceId = accountAllianceId
          ? allianceIdsByTag.get(normalizePersonalAllianceTag(accountAllianceId.tag))
          : undefined;
        return mappedAllianceId ? [{ regionId, allianceId: mappedAllianceId }] : [];
      });

    const mapId = map.id;
    if (!mapId) throw new Error(t('personalMap.mapNotSelected'));
    for (const mode of map.modes.filter(({ kind }) => kind === 'custom')) {
      await deletePersonalMapMode(mapId, mode.id);
    }
    map = { ...map, modes: map.modes.filter(({ kind }) => kind !== 'custom') };

    const targetModeIdsByLocalId = new Map<string, string>();
    for (const sourceMode of draft.modes.filter(({ kind }) => kind === 'custom')) {
      const targetMode = await createPersonalMapMode(mapId, {
        name: sourceMode.name,
        patternId: sourceMode.patternId,
        startDate: sourceMode.startDate,
        endDate: sourceMode.endDate,
      });
      map = { ...map, modes: [...map.modes, targetMode] };
      targetModeIdsByLocalId.set(sourceMode.id, targetMode.id);
      const savedMode = await savePersonalMapModeAssignments(
        mapId,
        targetMode.id,
        targetMode.assignmentsVersion,
        mapDraftAssignments(sourceMode),
      );
      map = {
        ...map,
        modes: map.modes.map((mode) => mode.id === savedMode.id ? savedMode : mode),
      };
    }

    for (const stage of ['initial', 'final'] as const) {
      const sourceMode = draft.modes.find(({ kind }) => kind === stage);
      const targetMode = map.modes.find(({ kind }) => kind === stage);
      if (!sourceMode || !targetMode) {
        throw new Error(`The map is missing its ${stage} mode.`);
      }
      const savedMode = await savePersonalMapModeAssignments(
        mapId,
        targetMode.id,
        targetMode.assignmentsVersion,
        mapDraftAssignments(sourceMode),
      );
      map = {
        ...map,
        modes: map.modes.map((mode) => mode.id === savedMode.id ? savedMode : mode),
      };
    }
    const initialSourceMode = draft.modes.find(({ kind }) => kind === 'initial');
    const finalSourceMode = draft.modes.find(({ kind }) => kind === 'final');
    if (!initialSourceMode || !finalSourceMode) {
      throw new Error('The saved personal map is missing its built-in modes.');
    }
    const orderedSourceModes = [
      initialSourceMode,
      ...draft.modes
        .filter(({ kind }) => kind === 'custom')
        .sort((first, second) => first.order - second.order),
      finalSourceMode,
    ];
    const orderedModeIds = orderedSourceModes.map((sourceMode) => {
      if (sourceMode.kind === 'custom') {
        const targetModeId = targetModeIdsByLocalId.get(sourceMode.id);
        if (!targetModeId) throw new Error('The saved personal map mode was not transferred.');
        return targetModeId;
      }
      const targetMode = map.modes.find(({ kind }) => kind === sourceMode.kind);
      if (!targetMode) throw new Error(`The map is missing its ${sourceMode.kind} mode.`);
      return targetMode.id;
    });
    const orderedModes = await reorderPersonalMapModes(mapId, orderedModeIds);
    map = { ...map, modes: orderedModes };
    updateMapCache(map);
    clearLocalMapUploadPending();
    clearLocalPersonalMap();
    const emptyDraft = createEmptyLocalPersonalMap();
    localMapRef.current = emptyDraft;
    setLocalState({ map: emptyDraft, error: null });
    localDraftDirtyRef.current = false;
    setLocalDraftDirty(false);
    return map;
  }, [account, saveLocalDraft, selectedMapId, t, updateMapCache]);

  const reportMapSyncFailure = useCallback(() => {
    const message = t('personalMap.mapSyncFailedDescription');
    setMapSyncError(message);
    toast.error(t('personalMap.mapSyncFailedTitle'), { description: message });
  }, [t]);

  useEffect(() => {
    if (account.status !== 'authenticated') {
      mapSyncHandledUsernameRef.current = null;
    }
  }, [account.status]);

  useEffect(() => {
    const mapSelectionReady = mapsQuery.isSuccess
      && (maps.length === 0 || (!!selectedMapId && mapQuery.isSuccess));
    if (
      account.status !== 'authenticated'
      || !mapSelectionReady
      || !localMapHasData
      || mapSyncHandledUsernameRef.current === account.username
    ) {
      return;
    }

    mapSyncHandledUsernameRef.current = account.username;
    setMapSyncError(null);
    if (accountMap) {
      setMapSyncMode('conflict');
      return;
    }

    mapSyncRetryModeRef.current = 'create-only';
    setMapSyncMode('syncing');
    setMapSyncBusy(true);
    setMapSyncBusyAction('automatic');
    void ensureAccountMap(true, true)
      .then(() => {
        setMapSyncMode(hasLocalPersonalMapData(localMapRef.current) ? 'conflict' : null);
      })
      .catch(() => {
        reportMapSyncFailure();
        setMapSyncMode('error');
      })
      .finally(() => {
        setMapSyncBusy(false);
        setMapSyncBusyAction(null);
      });
  }, [
    account,
    accountMap,
    ensureAccountMap,
    localMapHasData,
    mapQuery.isSuccess,
    maps.length,
    mapsQuery.isSuccess,
    reportMapSyncFailure,
    selectedMapId,
    t,
  ]);

  const useAccountMap = () => {
    clearLocalPersonalMap();
    clearLocalMapUploadPending();
    const emptyDraft = createEmptyLocalPersonalMap();
    localMapRef.current = emptyDraft;
    setLocalState({ map: emptyDraft, error: null });
    localDraftDirtyRef.current = false;
    setLocalDraftDirty(false);
    setMapSyncError(null);
    setMapSyncMode(null);
  };

  const useLocalMap = async () => {
    setMapSyncBusy(true);
    setMapSyncBusyAction('local');
    setMapSyncError(null);
    mapSyncRetryModeRef.current = 'local-wins';
    try {
      await ensureAccountMap(true);
      setMapSyncMode(null);
    } catch {
      reportMapSyncFailure();
    } finally {
      setMapSyncBusy(false);
      setMapSyncBusyAction(null);
    }
  };

  const retryMapSync = async () => {
    setMapSyncBusy(true);
    setMapSyncBusyAction('retry');
    setMapSyncError(null);
    try {
      await ensureAccountMap(
        true,
        mapSyncRetryModeRef.current === 'create-only',
      );
      setMapSyncMode(hasLocalPersonalMapData(localMapRef.current) ? 'conflict' : null);
    } catch {
      reportMapSyncFailure();
      setMapSyncMode('error');
    } finally {
      setMapSyncBusy(false);
      setMapSyncBusyAction(null);
    }
  };

  const handleMapSyncDialogOpenChange = (open: boolean) => {
    if (!open && (mapSyncMode === 'conflict' || mapSyncBusy)) return;
    if (!open) {
      setMapSyncMode(null);
      setMapSyncError(null);
    }
  };

  const prepareShare = async () => {
    if (account.status !== 'authenticated') return;
    if (localMapHasData) {
      setShareError(t('personalMap.mapSyncPending'));
      return;
    }
    setShareBusy(true);
    setShareError(null);
    setCopied(false);
    try {
      await ensureAccountMap();
    } catch {
      setShareError(null);
      toast.error(t('personalMap.shareFailed'));
    } finally {
      setShareBusy(false);
    }
  };

  useEffect(() => {
    if (!shareLinkAfterAuth || account.status !== 'authenticated') return;
    if (
      !mapsQuery.isSuccess
      || (maps.length > 0 && !accountMap)
      || (
        localMapHasData
        && (
          mapSyncMode !== null
          || mapSyncHandledUsernameRef.current === account.username
        )
      )
    ) {
      return;
    }
    setShareLinkAfterAuth(false);
    void prepareShare();
  }, [
    account,
    accountMap,
    localMapHasData,
    maps.length,
    mapsQuery.isSuccess,
    mapSyncMode,
    prepareShare,
    shareLinkAfterAuth,
  ]);

  const handleShare = () => {
    setShareError(null);
    setCopied(false);
    setShareDialogOpen(true);
    if (account.status === 'authenticated') void prepareShare();
  };

  const handleSignUpFromShare = () => {
    setShareDialogOpen(false);
    setShareAfterAuth(true);
    setAccountDialogInitialMode('sign-up');
    setAccountDialogOpen(true);
  };

  const handleSignIn = () => {
    setAccountDialogInitialMode('sign-in');
    setAccountDialogOpen(true);
  };

  const handleAccountAuthenticated = (createdAccount: boolean) => {
    if (createdAccount && localMapHasData) {
      clearLocalPersonalMap();
      clearLocalMapUploadPending();
      const emptyDraft = createEmptyLocalPersonalMap();
      localMapRef.current = emptyDraft;
      setLocalState({ map: emptyDraft, error: null });
      localDraftDirtyRef.current = false;
      setLocalDraftDirty(false);
    }
    if (shareAfterAuth) {
      setShareAfterAuth(false);
      setShareDialogOpen(true);
      setShareLinkAfterAuth(true);
    }
  };
  const handleAccountDialogOpenChange = (open: boolean) => {
    setAccountDialogOpen(open);
    if (!open && account.status !== 'authenticated') setShareAfterAuth(false);
  };

  const copyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
    } catch (error) {
      console.error('Unable to copy the personal map share link.', error);
      setShareError(t('personalMap.copyFailed'));
    }
  };

  const saveShareSlug = async (slug: string) => {
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const updatedMap = await updatePersonalMapShareSlug(accountMap.id, slug);
    updateMapCache(updatedMap);
    setCopied(false);
  };

  const updatePasswordProtectedCache = (passwordProtected: boolean) => {
    if (!accountMap?.id) return;
    queryClient.setQueryData<PersonalMapData>(mapQueryKey, (current) =>
      current ? { ...current, passwordProtected } : current);
    queryClient.setQueryData<PersonalMapSummary[]>(mapListQueryKey, (current) =>
      current?.map((map) => map.id === accountMap.id ? { ...map, passwordProtected } : map));
  };
  const saveSharePassword = async (password: string) => {
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const passwordProtected = await setPersonalMapSharePassword(accountMap.id, password);
    updatePasswordProtectedCache(passwordProtected);
  };
  const removeSharePassword = async () => {
    if (!accountMap?.id) throw new Error(t('personalMap.mapNotSelected'));
    const passwordProtected = await removePersonalMapSharePassword(accountMap.id);
    updatePasswordProtectedCache(passwordProtected);
  };

  const createMap = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const mapName = newMapName.trim();
    if (!mapName || createMapBusy) return;
    setCreateMapBusy(true);
    setCreateMapError(null);
    try {
      const map = await createPersonalMap(mapName);
      updateMapCache(map);
      if (!map.id) throw new Error(t('personalMap.mapNotSelected'));
      setSelectedMapId(map.id);
      if (account.status === 'authenticated') storePersonalMapId(account.username, map.id);
      setNewMapName('');
      setCreateMapDialogOpen(false);
    } catch {
      setCreateMapError(null);
      toast.error(t('personalMap.createMapFailed'));
    } finally {
      setCreateMapBusy(false);
    }
  };

  const handleOpenRenameMap = () => {
    setRenameMapName(activeMap.mapName ?? t('personalMap.defaultMapName'));
    setRenameMapError(null);
    setIsRenamingMap(true);
  };

  const renameMap = async () => {
    const mapName = renameMapName.trim();
    if (!mapName || renameMapBusy) return;
    setRenameMapBusy(true);
    setRenameMapError(null);
    try {
      if (accountMap?.id) {
        const updatedMap = await updatePersonalMapName(accountMap.id, mapName);
        updateMapCache(updatedMap);
      } else {
        const updatedMap = { ...localState.map, mapName, updatedAt: new Date().toISOString() };
        writeLocalPersonalMap(updatedMap);
        localMapRef.current = updatedMap;
        setLocalState({ map: updatedMap, error: null });
        markLocalDraftDirty();
      }
      setIsRenamingMap(false);
    } catch {
      setRenameMapError(null);
      toast.error(t('personalMap.renameMapFailed'));
    } finally {
      setRenameMapBusy(false);
    }
  };

  const handleMapChange = (mapId: string) => {
    setSelectedMapId(mapId);
    if (account.status === 'authenticated') storePersonalMapId(account.username, mapId);
  };
  const handleOpenCreateMap = () => {
    if (localMapHasData) {
      toast.error(t('personalMap.mapSyncConflictTitle'), {
        description: t('personalMap.mapSyncBeforeCreate'),
      });
      return;
    }
    setNewMapName('');
    setCreateMapError(null);
    setCreateMapDialogOpen(true);
  };

  return (
    <main className="interactive-map-page personal-map-page" data-testid="personal-map-page">
      <PersonalMapPageHeader
        username={account.status === 'authenticated' ? account.username : undefined}
        avatar={account.status === 'authenticated' ? account.avatar : undefined}
        maps={maps}
        selectedMapId={selectedMapId}
        mapName={accountMap?.mapName}
        mapsLoading={mapsQuery.isPending}
        onMapChange={handleMapChange}
        onCreateMap={handleOpenCreateMap}
        isRenamingMap={isRenamingMap}
        renameMapValue={renameMapName}
        renameMapBusy={renameMapBusy}
        renameMapError={renameMapError}
        onRenameMap={handleOpenRenameMap}
        onRenameMapValueChange={setRenameMapName}
        onSaveMapName={() => { void renameMap(); }}
        onCancelMapRename={() => {
          setIsRenamingMap(false);
          setRenameMapError(null);
        }}
        showRenameControls={!isCompactMapLayout}
        saveAction={saveAction}
        playbackAction={playbackAction}
        canvasRef={canvasRef}
        legendRef={legendRef}
        legendEntriesRef={legendEntriesRef}
        exportCanvasRef={exportCanvasRef}
        onShare={handleShare}
        onOpenTutorials={tutorial.openHelp}
        onSignIn={handleSignIn}
        accountSurface={accountSurface}
        accountButtonRef={accountButtonRef}
        onAccountMenuOpenChange={(open) => {
          setAccountSurface((current) => {
            if (open) return 'menu';
            return current === 'menu' ? null : current;
          });
        }}
        onOpenAccountSurface={setAccountSurface}
      />

      {localOnly && localState.error && (
        <DismissibleToast message={localState.error} />
      )}
      {account.status === 'authenticated' && (mapsQuery.isError || mapQuery.isError) && (
        <DismissibleToast
          message={t('personalMap.cloudLoadFailed')}
          action={(
            <button
              type="button"
              className="dismissible-toast-action"
              onClick={() => {
                void (mapsQuery.isError ? mapsQuery.refetch() : mapQuery.refetch());
              }}
            >
              {t('common.actions.retry')}
            </button>
          )}
        />
      )}

      {accountMapLoading ? (
        <div
          className="personal-map-full-state"
          role="status"
          aria-live="polite"
          aria-label={t('common.status.loadingEllipsis')}
        >
          <div className="personal-map-swap-loader" aria-hidden="true">
            <MapIcon className="personal-map-swap-loader-icon" size={64} strokeWidth={1.75} />
            <div className="personal-map-swap-loader-indicator">
              <span className="personal-map-swap-loader-dot" />
              <span className="personal-map-swap-loader-pulse" />
            </div>
          </div>
        </div>
      ) : (
        <InteractiveMapEditor
          key={localOnly
            ? 'local-personal-map'
            : `account-personal-map-${account.username}-${selectedMapId}`}
          personalMap={activeMap}
          availablePersonalMaps={accountMap ? maps : []}
          selectedMapId={selectedMapId}
          mapsLoading={mapsQuery.isPending}
          onMapChange={handleMapChange}
          onCreateMap={handleOpenCreateMap}
          mapName={activeMap.mapName}
          isRenamingMap={isRenamingMap}
          renameMapValue={renameMapName}
          renameMapBusy={renameMapBusy}
          renameMapError={renameMapError}
          onRenameMap={handleOpenRenameMap}
          onRenameMapValueChange={setRenameMapName}
          onSaveMapName={() => { void renameMap(); }}
          onCancelMapRename={() => {
            setIsRenamingMap(false);
            setRenameMapError(null);
          }}
          localOnly={localOnly}
          localDraftDirty={localDraftDirty}
          onSavePersonalAssignments={saveAssignments}
          onCreatePersonalMapMode={createMapMode}
          onUpdatePersonalMapMode={editMapMode}
          onReorderPersonalMapModes={reorderMapModes}
          onDeletePersonalMapMode={removeMapMode}
          onSaveActionChange={handleSaveActionChange}
          onPlaybackActionChange={setPlaybackAction}
          onSaveLocalDraft={saveLocalDraft}
          onLocalDraftChange={markLocalDraftDirty}
          onAddPersonalAlliance={addAlliance}
          onUpdatePersonalAlliance={editAlliance}
          onDeletePersonalAlliance={removeAlliance}
          onTutorialBridgeChange={setTutorialBridge}
          onTutorialReadyChange={setMapEditorReady}
          tutorialAddAllianceGuide={tutorial.showAddAllianceGuide}
          tutorialHighlightAssignmentRegion={tutorial.highlightAssignmentRegion}
          canvasRef={canvasRef}
          legendRef={legendRef}
          legendEntriesRef={legendEntriesRef}
          exportCanvasRef={exportCanvasRef}
        />
      )}

      <PersonalMapAccountDialog
        open={accountDialogOpen}
        onOpenChange={handleAccountDialogOpenChange}
        onAuthenticated={handleAccountAuthenticated}
        initialMode={accountDialogInitialMode}
        initialMap={localMapHasData
          ? createPersonalMapRegistrationData(localState.map)
          : undefined}
      />
      <PersonalMapAccountSettingsDialog
        surface={accountSurface}
        onSurfaceChange={setAccountSurface}
        returnFocusRef={accountButtonRef}
      />
      <Dialog
        open={createMapDialogOpen}
        onOpenChange={(open) => {
          if (!createMapBusy) setCreateMapDialogOpen(open);
        }}
      >
        <DialogContent className="personal-map-dialog personal-map-create-dialog">
          <DialogHeader>
            <DialogTitle>{t('personalMap.createMapTitle')}</DialogTitle>
            <DialogDescription>{t('personalMap.createMapDescription')}</DialogDescription>
          </DialogHeader>
          <form className="personal-map-create-form" onSubmit={(event) => { void createMap(event); }}>
            <label className="personal-map-field-label" htmlFor="personal-map-name">
              {t('personalMap.mapName')}
            </label>
            <input
              id="personal-map-name"
              className="personal-map-create-name"
              autoFocus
              autoComplete="off"
              maxLength={80}
              required
              value={newMapName}
              onChange={(event) => setNewMapName(event.currentTarget.value)}
            />
            {createMapError && <p className="personal-map-form-error" role="alert">{createMapError}</p>}
            <div className="personal-map-create-actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={createMapBusy}
                onClick={() => setCreateMapDialogOpen(false)}
              >
                {t('common.actions.cancel')}
              </button>
              <button type="submit" className="button" disabled={createMapBusy || !newMapName.trim()}>
                <Plus size={16} aria-hidden="true" />
                {createMapBusy
                  ? t('common.status.loadingEllipsis')
                  : t('personalMap.createMap')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
      <PersonalMapSyncDialog
        open={mapSyncMode !== null}
        mode={mapSyncMode ?? 'syncing'}
        busy={mapSyncBusy}
        busyAction={mapSyncBusyAction}
        error={mapSyncError}
        onOpenChange={handleMapSyncDialogOpenChange}
        onUseAccountMap={useAccountMap}
        onUseLocalMap={() => { void useLocalMap(); }}
        onRetry={() => { void retryMapSync(); }}
      />
      <PersonalMapShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        guestMode={account.status !== 'authenticated'}
        shareUrl={shareUrl}
        shareSlug={accountMap?.shareSlug ?? null}
        shareError={shareError}
        shareBusy={shareBusy}
        copied={copied}
        passwordProtected={accountMap?.passwordProtected ?? false}
        mapId={accountMap?.id ?? null}
        mapPending={
          mapsQuery.isPending
          || mapQuery.isPending
          || (!accountMap && !mapsQuery.isError && !mapQuery.isError)
        }
        onCopyLink={() => { void copyShareUrl(); }}
        onSaveShareSlug={saveShareSlug}
        onSetSharePassword={saveSharePassword}
        onRemoveSharePassword={removeSharePassword}
        onSignUp={handleSignUpFromShare}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
        mapName={accountMap?.mapName ?? undefined}
      />
      <div className="sr-only" aria-live="polite">
        {account.status === 'loading' ? t('personalMap.checkingAccount') : ''}
      </div>
      {tutorial.picker}
      {tutorial.prompt}
      {tutorial.overlay}
    </main>
  );
}

export function InteractiveMapPage() {
  return (
    <GamePlayerAuthProvider includeGameData={false}>
      <PersonalMapPageContent />
    </GamePlayerAuthProvider>
  );
}
