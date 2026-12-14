import { useCallback, useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DismissibleToast } from '@/components/DismissibleToast';
import { GamePlayerAuthProvider, useGamePlayerAuth } from '@/components/game/GamePlayerAuthProvider';
import {
  InteractiveMapEditor,
  type PersonalMapTutorialBridge,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import { PersonalMapAccountDialog } from '@/components/interactive-map/PersonalMapAccountDialog';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';
import { PersonalMapShareDialog } from '@/components/interactive-map/PersonalMapShareDialog';
import { PersonalMapSyncDialog } from '@/components/interactive-map/PersonalMapSyncDialog';
import { useTourController } from '@/components/interactive-map/tutorial/useTourController';
import {
  createPersonalMap,
  deletePersonalMapAlliance,
  getPersonalMap,
  createPersonalMapRegistrationData,
  savePersonalMapAssignments,
  updatePersonalMapShareSlug,
  updatePersonalMapAlliance,
  addPersonalMapAlliance,
  type PersonalMapAllianceInput,
  type PersonalMapAssignment,
  type PersonalMapAssignmentStage,
  type PersonalMapData,
} from '@/lib/personalMapApi';
import {
  clearLocalMapUploadPending,
  clearLocalPersonalMap,
  createEmptyLocalPersonalMap,
  getLocalMapUploadOwner,
  hasLocalPersonalMapData,
  markLocalMapUploadPending,
  readLocalPersonalMap,
  updateLocalAssignmentStage,
  writeLocalPersonalMap,
} from '@/lib/localPersonalMapStore';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceTag,
} from '@/lib/personalMapValidation';

const PERSONAL_MAP_QUERY_KEY = ['personal-map'] as const;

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
  const queryClient = useQueryClient();
  const { account, signOut } = useGamePlayerAuth();
  const [localState, setLocalState] = useState(getLocalMapState);
  const localMapRef = useRef(localState.map);
  const [localDraftDirty, setLocalDraftDirty] = useState(false);
  const localDraftDirtyRef = useRef(false);
  const [saveAction, setSaveAction] = useState<PersonalMapToolbarSaveAction | null>(null);
  const [tutorialBridge, setTutorialBridge] = useState<PersonalMapTutorialBridge | null>(null);
  const [mapEditorReady, setMapEditorReady] = useState(false);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const mapSyncHandledUsernameRef = useRef<string | null>(null);
  const mapSyncRetryModeRef = useRef<'create-only' | 'local-wins'>('create-only');
  const mapQueryKey = [...PERSONAL_MAP_QUERY_KEY, account.status === 'authenticated' ? account.username : null];
  const mapQuery = useQuery({
    queryKey: mapQueryKey,
    queryFn: ({ signal }) => getPersonalMap(signal),
    enabled: account.status === 'authenticated',
    retry: false,
    staleTime: 0,
  });
  const accountMap = account.status === 'authenticated' && mapQuery.data?.exists
    ? mapQuery.data
    : null;
  const activeMap = accountMap ?? localState.map;
  const localOnly = accountMap === null;
  const localMapHasData = hasLocalPersonalMapData(localState.map);
  const shareUrl = accountMap?.shareToken
    ? `${window.location.origin}/map/shared/${encodeURIComponent(accountMap.shareSlug || accountMap.shareToken)}`
    : null;
  const tutorial = useTourController({
    isAuthenticated: account.status === 'authenticated',
    hasAlliances: activeMap.alliances.length > 0,
    canAddAlliance: activeMap.alliances.length < MAX_PERSONAL_MAP_ALLIANCES,
    editorReady: mapEditorReady
      && account.status !== 'loading'
      && !localState.error
      && !(account.status === 'authenticated' && mapQuery.isError),
    bridge: tutorialBridge,
  });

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
    queryClient.setQueryData(mapQueryKey, map);
  }, [mapQueryKey, queryClient]);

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
    stage: PersonalMapAssignmentStage,
    assignments: PersonalMapAssignment[],
  ) => {
    commitLocalMap((current) => updateLocalAssignmentStage(current, stage, assignments));
  }, [commitLocalMap]);
  const addLocalAlliance = useCallback(async (alliance: PersonalMapAllianceInput) => {
    commitLocalMap((current) => ({
      ...current,
      alliances: [...current.alliances, { ...alliance, id: createLocalAllianceId() }],
    }));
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
      initialAssignments: current.initialAssignments.filter((item) => item.allianceId !== id),
      finalAssignments: current.finalAssignments.filter((item) => item.allianceId !== id),
    }));
  }, [commitLocalMap]);

  const saveAssignments = useCallback(async (
    stage: PersonalMapAssignmentStage,
    assignments: PersonalMapAssignment[],
  ) => {
    if (localOnly) {
      await saveLocalAssignments(stage, assignments);
      return;
    }
    updateMapCache(await savePersonalMapAssignments(stage, assignments));
  }, [localOnly, saveLocalAssignments, updateMapCache]);
  const addAlliance = useCallback(async (alliance: PersonalMapAllianceInput) => {
    if (localOnly) {
      await addLocalAlliance(alliance);
      return;
    }
    updateMapCache(await addPersonalMapAlliance(alliance));
  }, [addLocalAlliance, localOnly, updateMapCache]);
  const editAlliance = useCallback(async (id: string, alliance: PersonalMapAllianceInput) => {
    if (localOnly) {
      await updateLocalAlliance(id, alliance);
      return;
    }
    updateMapCache(await updatePersonalMapAlliance(id, alliance));
  }, [localOnly, updateLocalAlliance, updateMapCache]);
  const removeAlliance = useCallback(async (id: string) => {
    if (localOnly) {
      await deleteLocalAlliance(id);
      return;
    }
    const accountAlliance = accountMap?.alliances.find((alliance) => alliance.id === id);
    const localAlliance = accountAlliance
      ? localMapRef.current.alliances.find((alliance) =>
        normalizePersonalAllianceTag(alliance.tag) === normalizePersonalAllianceTag(accountAlliance.tag))
      : undefined;
    if (localAlliance) {
      await deleteLocalAlliance(localAlliance.id);
      await saveLocalDraft();
    }
    updateMapCache(await deletePersonalMapAlliance(id));
  }, [accountMap, deleteLocalAlliance, localOnly, saveLocalDraft, updateMapCache]);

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
    const existing = await getPersonalMap();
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
      : await createPersonalMap(draft.alliances.map(({ tag, name, color }) => ({ tag, name, color })));
    if (shouldTransferLocalDraft) {
      const desiredTags = new Set(draft.alliances.map((alliance) =>
        normalizePersonalAllianceTag(alliance.tag)));
      for (const alliance of map.alliances) {
        if (!desiredTags.has(normalizePersonalAllianceTag(alliance.tag))) {
          map = await deletePersonalMapAlliance(alliance.id);
        }
      }
    }
    for (const alliance of draft.alliances) {
      const current = map.alliances.find((item) =>
        normalizePersonalAllianceTag(item.tag) === normalizePersonalAllianceTag(alliance.tag));
      if (!current) {
        map = await addPersonalMapAlliance({ tag: alliance.tag, name: alliance.name, color: alliance.color });
      } else if (current.name !== alliance.name || current.color !== alliance.color) {
        map = await updatePersonalMapAlliance(current.id, {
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
    for (const stage of ['initial', 'final'] as const) {
      const sourceAssignments = stage === 'initial' ? draft.initialAssignments : draft.finalAssignments;
      const assignments = sourceAssignments.flatMap(({ regionId, allianceId }) => {
        const accountAllianceId = draft.alliances.find((alliance) => alliance.id === allianceId);
        const mappedAllianceId = accountAllianceId
          ? allianceIdsByTag.get(normalizePersonalAllianceTag(accountAllianceId.tag))
          : undefined;
        return mappedAllianceId ? [{ regionId, allianceId: mappedAllianceId }] : [];
      });
      map = await savePersonalMapAssignments(stage, assignments);
    }
    updateMapCache(map);
    clearLocalMapUploadPending();
    clearLocalPersonalMap();
    const emptyDraft = createEmptyLocalPersonalMap();
    localMapRef.current = emptyDraft;
    setLocalState({ map: emptyDraft, error: null });
    localDraftDirtyRef.current = false;
    setLocalDraftDirty(false);
    return map;
  }, [account, saveLocalDraft, t, updateMapCache]);

  const reportMapSyncFailure = useCallback((error: unknown) => {
    const message = error instanceof Error ? error.message : t('personalMap.mapSyncFailedDescription');
    setMapSyncError(message);
    toast.error(t('personalMap.mapSyncFailedTitle'), { description: message });
  }, [t]);

  useEffect(() => {
    if (account.status !== 'authenticated') {
      mapSyncHandledUsernameRef.current = null;
    }
  }, [account.status]);

  useEffect(() => {
    if (
      account.status !== 'authenticated'
      || !mapQuery.isSuccess
      || !mapQuery.data
      || !localMapHasData
      || mapSyncHandledUsernameRef.current === account.username
    ) {
      return;
    }

    mapSyncHandledUsernameRef.current = account.username;
    setMapSyncError(null);
    if (mapQuery.data.exists) {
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
      .catch((error: unknown) => {
        reportMapSyncFailure(error);
        setMapSyncMode('error');
      })
      .finally(() => {
        setMapSyncBusy(false);
        setMapSyncBusyAction(null);
      });
  }, [
    account,
    ensureAccountMap,
    localMapHasData,
    mapQuery.data,
    mapQuery.isSuccess,
    reportMapSyncFailure,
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
    } catch (error) {
      reportMapSyncFailure(error);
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
    } catch (error) {
      reportMapSyncFailure(error);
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
    } catch (error) {
      setShareError(error instanceof Error ? error.message : t('personalMap.shareFailed'));
    } finally {
      setShareBusy(false);
    }
  };

  useEffect(() => {
    if (!shareLinkAfterAuth || account.status !== 'authenticated') return;
    if (
      !mapQuery.isSuccess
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
    localMapHasData,
    mapQuery.isSuccess,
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
    const updatedMap = await updatePersonalMapShareSlug(slug);
    updateMapCache(updatedMap);
    setCopied(false);
  };

  return (
    <main className="interactive-map-page personal-map-page" data-testid="personal-map-page">
      <PersonalMapPageHeader
        username={account.status === 'authenticated' ? account.username : undefined}
        avatar={account.status === 'authenticated' ? account.avatar : undefined}
        saveAction={saveAction}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
        onShare={handleShare}
        onOpenTutorials={tutorial.openHelp}
        onSignIn={handleSignIn}
        onSignOut={() => { void signOut(); }}
      />

      {localOnly && localState.error && (
        <DismissibleToast message={localState.error} />
      )}
      {account.status === 'authenticated' && mapQuery.isError && (
        <DismissibleToast
          message={t('personalMap.cloudLoadFailed')}
          action={(
            <button
              type="button"
              className="dismissible-toast-action"
              onClick={() => {
                void mapQuery.refetch();
              }}
            >
              {t('common.actions.retry')}
            </button>
          )}
        />
      )}

      <InteractiveMapEditor
        key={localOnly ? 'local-personal-map' : `account-personal-map-${account.username}`}
        personalMap={activeMap}
        localOnly={localOnly}
        localDraftDirty={localDraftDirty}
        onSavePersonalAssignments={saveAssignments}
        onSaveActionChange={handleSaveActionChange}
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
        exportCanvasRef={exportCanvasRef}
      />

      <PersonalMapAccountDialog
        open={accountDialogOpen}
        onOpenChange={handleAccountDialogOpenChange}
        onAuthenticated={handleAccountAuthenticated}
        initialMode={accountDialogInitialMode}
        initialMap={localMapHasData
          ? createPersonalMapRegistrationData(localState.map)
          : undefined}
      />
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
        mapPending={mapQuery.isPending || (!accountMap && !mapQuery.isError)}
        onCopyLink={() => { void copyShareUrl(); }}
        onSaveShareSlug={saveShareSlug}
        onSignUp={handleSignUpFromShare}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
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
