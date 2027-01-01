import {
  ArrowLeft,
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronRight,
  Dices,
  Download,
  KeyRound,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Share2,
  Trash2,
  Upload,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'wouter';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useRef, useState, type ReactNode } from 'react';
import { LanguageSelector } from '@/components/LanguageSelector';
import {
  MapImageDownloadButton,
  type MapImageLegendEntry,
} from '@/components/MapImageDownloadButton';
import type { MapImageDownloadMode } from '@/components/MapImageDownloadDialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TourHelpButton } from './tutorial/TourHelpButton';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Progress } from '@/components/ui/progress';
import { MapModePlaybackButton } from './MapModePlaybackButton';
import {
  getGamePlayerAvatarBackground,
  renderGamePlayerAvatar,
  type GamePlayerAvatar,
} from '@/lib/gamePlayerAvatar';
import { PersonalMapSelector } from './PersonalMapSelector';
import type {
  PersonalMapToolbarPlaybackAction,
  PersonalMapToolbarSaveAction,
} from './InteractiveMapEditor';
import type { PersonalMapSummary } from '@/lib/personalMapApi';
import type {
  PersonalMapAccountDialogSurface,
  PersonalMapAccountSurface,
} from './PersonalMapAccountSettingsDialog';

export type PersonalMapDeleteProgressStep =
  | 'saving'
  | 'creatingReplacement'
  | 'deleting'
  | 'updating';

interface PersonalMapPageHeaderProps {
  backHref?: string;
  username?: string;
  avatar?: GamePlayerAvatar;
  maps?: PersonalMapSummary[];
  selectedMapId?: string | null;
  mapName?: string;
  mapsLoading?: boolean;
  onMapChange?: (mapId: string) => void;
  onCreateMap?: () => void;
  onDeleteMap?: (
    onProgress: (step: PersonalMapDeleteProgressStep) => void,
  ) => Promise<void>;
  isRenamingMap?: boolean;
  renameMapValue?: string;
  renameMapBusy?: boolean;
  renameMapError?: string | null;
  onRenameMap?: () => void;
  onRenameMapValueChange?: (value: string) => void;
  onSaveMapName?: () => void;
  onCancelMapRename?: () => void;
  showRenameControls?: boolean;
  showMapControls?: boolean;
  showAccountControls?: boolean;
  showShare?: boolean;
  showImageDownload?: boolean;
  imageDownloadModes?: MapImageDownloadMode[];
  selectedDownloadModeId?: string;
  onDownloadModeChange?: (modeId: string) => void;
  onPreviewDownloadModeChange?: (modeId: string | null) => void;
  showSaveButton?: boolean;
  includeImageLegend?: boolean;
  defaultMapName?: string;
  onImportMap?: (file: File) => void;
  onExportMap?: () => void;
  mapFileBusy?: boolean;
  saveAction: PersonalMapToolbarSaveAction | null;
  playbackAction?: PersonalMapToolbarPlaybackAction | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  legendEntriesRef?: React.RefObject<MapImageLegendEntry[] | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
  onShare?: () => void;
  onResetAssignments?: () => void;
  headerActions?: ReactNode;
  onOpenTutorials?: () => void;
  onSignIn?: () => void;
  accountSurface?: PersonalMapAccountSurface;
  accountButtonRef?: React.RefObject<HTMLButtonElement | null>;
  onAccountMenuOpenChange?: (open: boolean) => void;
  onOpenAccountSurface?: (surface: PersonalMapAccountDialogSurface) => void;
}

export function PersonalMapPageHeader({
  backHref = '/map',
  username,
  avatar,
  maps = [],
  selectedMapId = null,
  mapName,
  mapsLoading = false,
  onMapChange,
  onCreateMap,
  onDeleteMap,
  isRenamingMap = false,
  renameMapValue = '',
  renameMapBusy = false,
  renameMapError,
  onRenameMap,
  onRenameMapValueChange,
  onSaveMapName,
  onCancelMapRename,
  showRenameControls = true,
  showMapControls = false,
  showAccountControls = true,
  showShare = true,
  showImageDownload = false,
  imageDownloadModes,
  selectedDownloadModeId,
  onDownloadModeChange,
  onPreviewDownloadModeChange,
  showSaveButton = true,
  includeImageLegend = true,
  defaultMapName,
  onImportMap,
  onExportMap,
  mapFileBusy = false,
  saveAction,
  playbackAction = null,
  canvasRef,
  legendRef,
  legendEntriesRef,
  exportCanvasRef,
  onShare,
  onResetAssignments,
  headerActions,
  onOpenTutorials,
  onSignIn,
  accountSurface,
  accountButtonRef,
  onAccountMenuOpenChange,
  onOpenAccountSurface,
}: PersonalMapPageHeaderProps) {
  const { t } = useTranslation();
  const [resetAssignmentsOpen, setResetAssignmentsOpen] = useState(false);
  const [deleteMapOpen, setDeleteMapOpen] = useState(false);
  const [isDeletingMap, setIsDeletingMap] = useState(false);
  const [deleteMapStep, setDeleteMapStep] = useState<PersonalMapDeleteProgressStep | null>(null);
  const [deleteMapNeedsReplacement, setDeleteMapNeedsReplacement] = useState(false);
  const [mapFileActionsOpen, setMapFileActionsOpen] = useState(false);
  const mapImportInputRef = useRef<HTMLInputElement | null>(null);
  const saveActionLabel = saveAction?.state === 'saving'
    ? saveAction.autoSaving
      ? t('personalMap.autoSavingMap')
      : t('pages.leadership.map.savingMap')
    : saveAction?.state === 'saved'
      ? t('pages.leadership.map.mapSaved')
      : saveAction?.state === 'error'
        ? t('pages.leadership.map.savedMapSaveFailed')
        : t('personalMap.save');
  const mapFileActionsLabel = onImportMap && onExportMap
    ? `${t('personalMap.importMap')} ${t('personalMap.or')} ${t('personalMap.exportMap')}`
    : onImportMap
      ? t('personalMap.importMap')
      : t('personalMap.exportMap');
  const confirmDeleteMap = async () => {
    if (!onDeleteMap) return;
    setIsDeletingMap(true);
    setDeleteMapStep('saving');
    setDeleteMapNeedsReplacement(maps.length <= 1);
    try {
      await onDeleteMap(setDeleteMapStep);
      setDeleteMapOpen(false);
    } catch (error) {
      console.error('Unable to delete the offline map.', error);
      toast.error(t('personalMap.deleteMapFailed'));
    } finally {
      setIsDeletingMap(false);
      setDeleteMapStep(null);
    }
  };
  const deleteMapSteps: {
    id: PersonalMapDeleteProgressStep;
    label: string;
  }[] = [
    { id: 'saving', label: t('personalMap.deleteMapProgressSaving') },
    ...(deleteMapNeedsReplacement
      ? [{
        id: 'creatingReplacement' as const,
        label: t('personalMap.deleteMapProgressReplacement'),
      }]
      : []),
    { id: 'deleting', label: t('personalMap.deleteMapProgressDeleting') },
    { id: 'updating', label: t('personalMap.deleteMapProgressUpdating') },
  ];
  const activeDeleteMapStepIndex = deleteMapSteps.findIndex(({ id }) => id === deleteMapStep);
  const deleteMapProgress = activeDeleteMapStepIndex < 0
    ? 0
    : ((activeDeleteMapStepIndex + 1) / deleteMapSteps.length) * 100;

  return (
    <header className="interactive-map-header">
      <div className="personal-map-header-leading">
        <Link
          href={backHref}
          className="button button-secondary language-selector-companion interactive-map-back"
          aria-label={t('common.actions.back')}
          title={t('common.actions.back')}
        >
          <ArrowLeft size={16} />
        </Link>
        {showAccountControls && username && avatar && accountButtonRef && onAccountMenuOpenChange && (
          <DropdownMenu
            open={accountSurface === 'menu'}
            onOpenChange={onAccountMenuOpenChange}
          >
            <DropdownMenuTrigger asChild>
              <button
                ref={accountButtonRef}
                type="button"
                className="personal-map-header-profile personal-map-header-account"
                aria-label={t('personalMap.accountSettings')}
                aria-haspopup="menu"
                aria-expanded={accountSurface === 'menu'}
                title={t('personalMap.accountSettings')}
              >
                <img
                  className="personal-map-header-avatar"
                  src={renderGamePlayerAvatar(avatar)}
                  alt=""
                  aria-hidden="true"
                  style={{ backgroundColor: getGamePlayerAvatarBackground(avatar) }}
                />
                <span className="personal-map-account-name">{username}</span>
                <ChevronDown size={14} aria-hidden="true" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              sideOffset={8}
              collisionPadding={12}
              className="personal-map-account-menu"
            >
              <div className="personal-map-account-menu-header">
                <img
                  className="personal-map-account-menu-avatar"
                  src={renderGamePlayerAvatar(avatar)}
                  alt=""
                  aria-hidden="true"
                  style={{ backgroundColor: getGamePlayerAvatarBackground(avatar) }}
                />
                <div className="personal-map-account-menu-identity">
                  <strong>{username}</strong>
                  <span>{t('personalMap.signedIn')}</span>
                </div>
              </div>
              <DropdownMenuSeparator className="personal-map-account-menu-separator" />
              <DropdownMenuItem
                asChild
                onSelect={() => onOpenAccountSurface?.('avatar')}
              >
                <button type="button" className="personal-map-account-menu-item">
                  <span className="personal-map-account-menu-icon"><Dices size={16} aria-hidden="true" /></span>
                  <span>{t('personalMap.changeAvatar')}</span>
                  <ChevronRight className="personal-map-account-menu-chevron" size={16} aria-hidden="true" />
                </button>
              </DropdownMenuItem>
              <DropdownMenuItem
                asChild
                onSelect={() => onOpenAccountSurface?.('password')}
              >
                <button type="button" className="personal-map-account-menu-item">
                  <span className="personal-map-account-menu-icon"><KeyRound size={16} aria-hidden="true" /></span>
                  <span>{t('personalMap.changePassword')}</span>
                  <ChevronRight className="personal-map-account-menu-chevron" size={16} aria-hidden="true" />
                </button>
              </DropdownMenuItem>
              <DropdownMenuSeparator className="personal-map-account-menu-separator" />
              <DropdownMenuItem
                asChild
                onSelect={() => onOpenAccountSurface?.('signout')}
              >
                <button type="button" className="personal-map-account-menu-item is-danger">
                  <span className="personal-map-account-menu-icon"><LogOut size={16} aria-hidden="true" /></span>
                  <span>{t('game.account.signOut')}</span>
                </button>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {(username || showMapControls) && onMapChange && onCreateMap && (
          <div className="personal-map-header-map-controls">
            <PersonalMapSelector
              maps={maps}
              selectedMapId={selectedMapId}
              mapsLoading={mapsLoading}
              onMapChange={onMapChange}
            />
            <button
              type="button"
              className="button button-secondary language-selector-companion personal-map-create-map-button"
              data-tour="map-create"
              onClick={onCreateMap}
              aria-label={t('personalMap.createMap')}
              title={t('personalMap.createMap')}
            >
              <Plus size={16} aria-hidden="true" />
              <span>{t('personalMap.createMap')}</span>
            </button>
          </div>
        )}
        {showAccountControls && !username && onSignIn && (
          <button
            type="button"
            className="button button-secondary language-selector-companion personal-map-header-action"
            onClick={onSignIn}
          >
            <UserRound size={16} aria-hidden="true" />
            <span>{t('game.account.signIn')}</span>
          </button>
        )}
      </div>
      {showRenameControls && (isRenamingMap ? (
        <form
          className="personal-map-title-group is-editing"
          onSubmit={(event) => {
            event.preventDefault();
            onSaveMapName?.();
          }}
        >
          <label className="sr-only" htmlFor="personal-map-rename-name">{t('personalMap.mapName')}</label>
          <input
            id="personal-map-rename-name"
            className="personal-map-title-input"
            autoFocus
            autoComplete="off"
            maxLength={80}
            required
            value={renameMapValue}
            disabled={renameMapBusy}
            onChange={(event) => onRenameMapValueChange?.(event.currentTarget.value)}
            aria-invalid={Boolean(renameMapError)}
            aria-describedby={renameMapError ? 'personal-map-rename-error' : undefined}
          />
          <button
            type="submit"
            className="personal-map-rename-button is-confirm"
            disabled={renameMapBusy || !renameMapValue.trim()}
            aria-label={t('common.actions.save')}
            title={t('common.actions.save')}
          >
            <Check size={16} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="personal-map-rename-button is-cancel"
            disabled={renameMapBusy}
            onClick={onCancelMapRename}
            aria-label={t('common.actions.cancel')}
            title={t('common.actions.cancel')}
          >
            <X size={16} aria-hidden="true" />
          </button>
          {renameMapError && (
            <span id="personal-map-rename-error" className="personal-map-rename-error" role="alert">
              {renameMapError}
            </span>
          )}
        </form>
      ) : (
        <div className="personal-map-title-group">
          <h1 className="personal-map-page-title">{mapName || t('personalMap.title')}</h1>
          {onRenameMap && (
            <button
              type="button"
              className="personal-map-rename-button"
              data-tour="map-rename"
              onClick={onRenameMap}
              aria-label={t('personalMap.renameMap')}
              title={t('personalMap.renameMap')}
            >
              <Pencil size={14} aria-hidden="true" />
            </button>
          )}
        </div>
      ))}
      <div className="interactive-map-header-actions">
        {onOpenTutorials && <TourHelpButton onOpenHelp={onOpenTutorials} />}
        {onResetAssignments && (
          <button
            type="button"
            className="button button-secondary language-selector-companion map-image-download"
            data-tour="capital-reset"
            data-testid="reset-map-assignments"
            onClick={() => setResetAssignmentsOpen(true)}
            aria-label={t('personalMap.resetAssignments')}
            title={t('personalMap.resetAssignments')}
          >
            <RotateCcw size={16} aria-hidden="true" />
          </button>
        )}
        {playbackAction && (
          <MapModePlaybackButton
            className="button button-secondary language-selector-companion map-image-download personal-map-playback-button"
            isPlaying={playbackAction.isPlaying}
            isPaused={playbackAction.isPaused}
            isCompleted={playbackAction.isCompleted}
            playbackDurationMs={playbackAction.playbackDurationMs}
            onClick={playbackAction.toggle}
          />
        )}
        {showImageDownload && (
          <MapImageDownloadButton
            canvasRef={canvasRef}
            legendRef={legendRef}
            legendEntriesRef={legendEntriesRef}
            exportCanvasRef={exportCanvasRef}
            includeLegend={includeImageLegend}
            mapName={mapName}
            defaultMapName={defaultMapName}
            modes={imageDownloadModes}
            selectedModeId={selectedDownloadModeId}
            onModeChange={onDownloadModeChange}
            onPreviewModeChange={onPreviewDownloadModeChange}
            className="map-image-download personal-map-header-download"
          />
        )}
        {showSaveButton && saveAction && (
          <button
            type="button"
            className="button button-secondary language-selector-companion map-image-download personal-map-toolbar-save"
            data-tour="save"
            data-save-state={saveAction.state}
            onClick={saveAction.save}
            aria-label={saveActionLabel}
            title={saveActionLabel}
          >
            {saveAction.state === 'saving' ? (
              <LoaderCircle size={16} className="map-save-icon-syncing" aria-hidden="true" />
            ) : saveAction.state === 'saved' ? (
              <Check className="map-save-icon-success" size={16} aria-hidden="true" />
            ) : saveAction.state === 'error' ? (
              <X className="map-save-icon-error" size={16} aria-hidden="true" />
            ) : (
              <Save size={16} aria-hidden="true" />
            )}
          </button>
        )}
        {headerActions}
        {(onImportMap || onExportMap) && (
          <>
            {onImportMap && (
              <input
                ref={mapImportInputRef}
                type="file"
                accept=".json,application/json"
                className="sr-only"
                aria-label={t('personalMap.importMap')}
                disabled={mapFileBusy}
                onChange={(event) => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = '';
                  if (file) onImportMap(file);
                }}
              />
            )}
            <button
              type="button"
              className="button button-secondary language-selector-companion map-image-download"
              data-tour="capital-map-transfer"
              data-testid="personal-map-file-actions"
              disabled={mapFileBusy}
              onClick={() => setMapFileActionsOpen(true)}
              aria-label={mapFileActionsLabel}
              title={mapFileActionsLabel}
            >
              <ArrowDownUp size={16} aria-hidden="true" />
            </button>
            <Dialog open={mapFileActionsOpen} onOpenChange={setMapFileActionsOpen}>
              <DialogContent className="personal-map-dialog personal-map-share-dialog">
                <DialogHeader className="personal-map-share-dialog-header">
                  <DialogTitle>{t('personalMap.mapTransfer')}</DialogTitle>
                </DialogHeader>
                <div className="personal-map-share-choices">
                  {onImportMap && (
                    <button
                      type="button"
                      className="button personal-map-share-choice-button personal-map-share-download-button"
                      disabled={mapFileBusy}
                      onClick={() => {
                        setMapFileActionsOpen(false);
                        mapImportInputRef.current?.click();
                      }}
                    >
                      <Upload size={16} aria-hidden="true" />
                      <span>{t('personalMap.importMap')}</span>
                    </button>
                  )}
                  {onImportMap && onExportMap && (
                    <span className="personal-map-share-or" role="separator" aria-label={t('personalMap.or')}>
                      {t('personalMap.or')}
                    </span>
                  )}
                  {onExportMap && (
                    <button
                      type="button"
                      className="button personal-map-share-choice-button personal-map-share-action-button"
                      disabled={mapFileBusy}
                      onClick={() => {
                        setMapFileActionsOpen(false);
                        onExportMap();
                      }}
                    >
                      <Download size={16} aria-hidden="true" />
                      <span>{t('personalMap.exportMap')}</span>
                    </button>
                  )}
                </div>
              </DialogContent>
            </Dialog>
          </>
        )}
        {onDeleteMap && (
          <button
            type="button"
            className="button button-secondary language-selector-companion map-image-download personal-map-header-delete-map"
            data-tour="map-delete"
            data-testid="delete-map"
            disabled={isDeletingMap}
            onClick={() => setDeleteMapOpen(true)}
            aria-label={t('personalMap.deleteMap')}
            title={t('personalMap.deleteMap')}
          >
            <Trash2 size={16} aria-hidden="true" />
          </button>
        )}
        {showShare && onShare && (
          <button
            type="button"
            className="button button-secondary language-selector-companion map-image-download"
            data-tour="share"
            onClick={onShare}
            aria-label={t('personalMap.share')}
            title={t('personalMap.share')}
          >
            <Share2 size={16} aria-hidden="true" />
          </button>
        )}
        <LanguageSelector />
      </div>
      {onResetAssignments && (
        <AlertDialog open={resetAssignmentsOpen} onOpenChange={setResetAssignmentsOpen}>
          <AlertDialogContent onOverlayClick={() => setResetAssignmentsOpen(false)}>
            <AlertDialogHeader>
              <AlertDialogTitle>{t('personalMap.resetAssignmentsTitle')}</AlertDialogTitle>
              <AlertDialogDescription>
                {t('personalMap.resetAssignmentsDescription')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter className="flex-row gap-2 sm:space-x-0">
              <AlertDialogCancel className="button button-secondary mt-0">
                {t('common.actions.cancel')}
              </AlertDialogCancel>
              <AlertDialogAction
                className="button button-primary"
                data-testid="confirm-reset-map-assignments"
                onClick={onResetAssignments}
              >
                {t('personalMap.resetAssignments')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
      {onDeleteMap && (
        <AlertDialog
          open={deleteMapOpen}
          onOpenChange={(open) => {
            if (!isDeletingMap) setDeleteMapOpen(open);
          }}
        >
          <AlertDialogContent
            className="personal-map-dialog personal-map-delete-confirm"
            onOverlayClick={() => {
              if (!isDeletingMap) setDeleteMapOpen(false);
            }}
          >
            <AlertDialogHeader className="personal-map-delete-confirm__header">
              <AlertDialogTitle className="personal-map-delete-confirm__title">
                {t('personalMap.deleteMapConfirmTitle', { name: mapName })}
              </AlertDialogTitle>
              <AlertDialogDescription className="personal-map-delete-confirm__description">
                {t('personalMap.deleteMapConfirmDescription')}
              </AlertDialogDescription>
            </AlertDialogHeader>
            {isDeletingMap && (
              <div
                className="personal-map-delete-progress"
                role="status"
                aria-live="polite"
                data-testid="delete-map-progress"
              >
                <Progress
                  aria-label={t('personalMap.deleteMapProgressLabel')}
                  value={deleteMapProgress}
                />
                <ol className="personal-map-delete-progress__steps">
                  {deleteMapSteps.map(({ id, label }, index) => {
                    const isComplete = index < activeDeleteMapStepIndex;
                    const isActive = id === deleteMapStep;
                    return (
                      <li
                        key={id}
                        className={isActive
                          ? 'personal-map-delete-progress__step is-active'
                          : isComplete
                            ? 'personal-map-delete-progress__step is-complete'
                            : 'personal-map-delete-progress__step'}
                        aria-current={isActive ? 'step' : undefined}
                      >
                        <span className="personal-map-delete-progress__indicator" aria-hidden="true">
                          {isComplete
                            ? <Check size={14} />
                            : isActive
                              ? <LoaderCircle size={14} className="spin" />
                              : index + 1}
                        </span>
                        <span>{label}</span>
                      </li>
                    );
                  })}
                </ol>
              </div>
            )}
            <AlertDialogFooter className="personal-map-delete-confirm__footer">
              <AlertDialogCancel className="button button-secondary" disabled={isDeletingMap}>
                {t('common.actions.cancel')}
              </AlertDialogCancel>
              <AlertDialogAction
                className="button button-danger"
                data-testid="confirm-delete-map"
                disabled={isDeletingMap}
                onClick={(event) => {
                  event.preventDefault();
                  void confirmDeleteMap();
                }}
              >
                {isDeletingMap ? t('common.actions.saving') : t('personalMap.deleteMap')}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </header>
  );
}
