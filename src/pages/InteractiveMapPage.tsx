import { useCallback, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { GamePlayerAuthProvider, useGamePlayerAuth } from '@/components/game/GamePlayerAuthProvider';
import {
  InteractiveMapEditor,
  type PersonalMapToolbarSaveAction,
} from '@/components/interactive-map/InteractiveMapEditor';
import { PersonalMapAccountDialog } from '@/components/interactive-map/PersonalMapAccountDialog';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';
import { PersonalMapShareDialog } from '@/components/interactive-map/PersonalMapShareDialog';
import {
  createPersonalMap,
  createPersonalMapShare,
  deletePersonalMapAlliance,
  getPersonalMap,
  revokePersonalMapShare,
  savePersonalMapAssignments,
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
  markLocalMapUploadPending,
  readLocalPersonalMap,
  updateLocalAssignmentStage,
  writeLocalPersonalMap,
} from '@/lib/localPersonalMapStore';
import { normalizePersonalAllianceName } from '@/lib/personalMapValidation';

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
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);
  const [shareDialogOpen, setShareDialogOpen] = useState(false);
  const [shareAfterAuth, setShareAfterAuth] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareUrl, setShareUrl] = useState<string | null>(null);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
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
        && action.disabled === current.disabled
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
    updateMapCache(await deletePersonalMapAlliance(id));
  }, [deleteLocalAlliance, localOnly, updateMapCache]);

  const ensureAccountMap = async (): Promise<PersonalMapData> => {
    if (account.status !== 'authenticated') {
      throw new Error(t('personalMap.signInRequiredToShare'));
    }
    if (localDraftDirtyRef.current) await saveLocalDraft();
    const draft = localMapRef.current;
    const pendingUpload = getLocalMapUploadOwner() === account.username;
    const existing = await getPersonalMap();
    if (existing.exists && !pendingUpload) return existing;
    if (draft.alliances.length === 0) {
      throw new Error(t('personalMap.addAllianceBeforeSharing'));
    }

    if (!existing.exists) markLocalMapUploadPending(account.username);
    let map = existing.exists
      ? existing
      : await createPersonalMap(draft.alliances.map(({ tag, name, color }) => ({ tag, name, color })));
    if (pendingUpload) {
      const desiredNames = new Set(draft.alliances.map((alliance) =>
        normalizePersonalAllianceName(alliance.name).toLowerCase()));
      for (const alliance of map.alliances) {
        if (!desiredNames.has(normalizePersonalAllianceName(alliance.name).toLowerCase())) {
          map = await deletePersonalMapAlliance(alliance.id);
        }
      }
    }
    for (const alliance of draft.alliances) {
      const current = map.alliances.find((item) =>
        normalizePersonalAllianceName(item.name).toLowerCase()
          === normalizePersonalAllianceName(alliance.name).toLowerCase());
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
    const allianceIdsByName = new Map(map.alliances.map((alliance) => [
      normalizePersonalAllianceName(alliance.name).toLowerCase(),
      alliance.id,
    ]));
    for (const stage of ['initial', 'final'] as const) {
      const sourceAssignments = stage === 'initial' ? draft.initialAssignments : draft.finalAssignments;
      const assignments = sourceAssignments.flatMap(({ regionId, allianceId }) => {
        const accountAllianceId = draft.alliances.find((alliance) => alliance.id === allianceId);
        const mappedAllianceId = accountAllianceId
          ? allianceIdsByName.get(normalizePersonalAllianceName(accountAllianceId.name).toLowerCase())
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
  };

  const generateShareLink = async () => {
    setShareBusy(true);
    setShareError(null);
    setCopied(false);
    try {
      await ensureAccountMap();
      const share = await createPersonalMapShare();
      setShareUrl(share.url);
      const current = queryClient.getQueryData<PersonalMapData>(mapQueryKey);
      if (current?.exists) updateMapCache({ ...current, shared: true });
    } catch (error) {
      setShareError(error instanceof Error ? error.message : t('personalMap.shareFailed'));
    } finally {
      setShareBusy(false);
    }
  };

  const revokeShareLink = async () => {
    setShareBusy(true);
    setShareError(null);
    try {
      await revokePersonalMapShare();
      setShareUrl(null);
      const current = queryClient.getQueryData<PersonalMapData>(mapQueryKey);
      if (current?.exists) updateMapCache({ ...current, shared: false });
    } catch (error) {
      setShareError(error instanceof Error ? error.message : t('personalMap.shareFailed'));
    } finally {
      setShareBusy(false);
    }
  };

  const handleShare = () => {
    setShareError(null);
    setShareDialogOpen(true);
  };

  const handleSignUpFromShare = () => {
    setShareDialogOpen(false);
    setShareAfterAuth(true);
    setAccountDialogOpen(true);
  };

  const handleAccountAuthenticated = () => {
    if (shareAfterAuth) {
      setShareAfterAuth(false);
      setShareDialogOpen(true);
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

  const shared = accountMap?.shared ?? false;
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
        onSignOut={() => { void signOut(); }}
      />

      {localOnly && localState.error && (
        <div className="personal-map-local-badge is-error" role="status">
          {localState.error}
        </div>
      )}
      {account.status === 'authenticated' && mapQuery.isError && (
        <div className="personal-map-cloud-error" role="status">
          {t('personalMap.cloudLoadFailed')}
          <button type="button" onClick={() => void mapQuery.refetch()}>{t('common.actions.retry')}</button>
        </div>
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
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
      />

      <PersonalMapAccountDialog
        open={accountDialogOpen}
        onOpenChange={handleAccountDialogOpenChange}
        onAuthenticated={handleAccountAuthenticated}
      />
      <PersonalMapShareDialog
        open={shareDialogOpen}
        onOpenChange={setShareDialogOpen}
        guestMode={account.status !== 'authenticated'}
        localOnly={localOnly}
        shared={shared}
        shareUrl={shareUrl}
        shareError={shareError}
        shareBusy={shareBusy}
        copied={copied}
        mapPending={mapQuery.isPending}
        onCopyLink={() => { void copyShareUrl(); }}
        onCreateLink={() => { void generateShareLink(); }}
        onRevokeLink={() => { void revokeShareLink(); }}
        onSignUp={handleSignUpFromShare}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
      />
      <div className="sr-only" aria-live="polite">
        {account.status === 'loading' ? t('personalMap.checkingAccount') : ''}
      </div>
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
