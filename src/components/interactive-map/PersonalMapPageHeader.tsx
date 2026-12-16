import {
  ArrowLeft,
  Check,
  ChevronDown,
  ChevronRight,
  Dices,
  KeyRound,
  LoaderCircle,
  LogOut,
  Pencil,
  Plus,
  Save,
  Share2,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '@/components/LanguageSelector';
import {
  MapImageDownloadButton,
  type MapImageLegendEntry,
} from '@/components/MapImageDownloadButton';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { TourHelpButton } from './tutorial/TourHelpButton';
import { MapModePlaybackButton } from './MapModePlaybackButton';
import {
  getGamePlayerAvatarBackground,
  renderGamePlayerAvatar,
  type GamePlayerAvatar,
} from '@/lib/gamePlayerAvatar';
import type {
  PersonalMapToolbarPlaybackAction,
  PersonalMapToolbarSaveAction,
} from './InteractiveMapEditor';
import type { PersonalMapSummary } from '@/lib/personalMapApi';
import type {
  PersonalMapAccountDialogSurface,
  PersonalMapAccountSurface,
} from './PersonalMapAccountSettingsDialog';

interface PersonalMapPageHeaderProps {
  username?: string;
  avatar?: GamePlayerAvatar;
  maps?: PersonalMapSummary[];
  selectedMapId?: string | null;
  mapName?: string;
  mapsLoading?: boolean;
  onMapChange?: (mapId: string) => void;
  onCreateMap?: () => void;
  isRenamingMap?: boolean;
  renameMapValue?: string;
  renameMapBusy?: boolean;
  renameMapError?: string | null;
  onRenameMap?: () => void;
  onRenameMapValueChange?: (value: string) => void;
  onSaveMapName?: () => void;
  onCancelMapRename?: () => void;
  showRenameControls?: boolean;
  saveAction: PersonalMapToolbarSaveAction | null;
  playbackAction?: PersonalMapToolbarPlaybackAction | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  legendEntriesRef?: React.RefObject<MapImageLegendEntry[] | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
  onShare: () => void;
  onOpenTutorials?: () => void;
  onSignIn: () => void;
  accountSurface: PersonalMapAccountSurface;
  accountButtonRef: React.RefObject<HTMLButtonElement | null>;
  onAccountMenuOpenChange: (open: boolean) => void;
  onOpenAccountSurface: (surface: PersonalMapAccountDialogSurface) => void;
}

export function PersonalMapPageHeader({
  username,
  avatar,
  maps = [],
  selectedMapId = null,
  mapName,
  mapsLoading = false,
  onMapChange,
  onCreateMap,
  isRenamingMap = false,
  renameMapValue = '',
  renameMapBusy = false,
  renameMapError,
  onRenameMap,
  onRenameMapValueChange,
  onSaveMapName,
  onCancelMapRename,
  showRenameControls = true,
  saveAction,
  playbackAction = null,
  canvasRef,
  legendRef,
  legendEntriesRef,
  exportCanvasRef,
  onShare,
  onOpenTutorials,
  onSignIn,
  accountSurface,
  accountButtonRef,
  onAccountMenuOpenChange,
  onOpenAccountSurface,
}: PersonalMapPageHeaderProps) {
  const { t } = useTranslation();
  const saveActionLabel = saveAction?.state === 'saving'
    ? saveAction.autoSaving
      ? t('personalMap.autoSavingMap')
      : t('pages.leadership.map.savingMap')
    : saveAction?.state === 'saved'
      ? t('pages.leadership.map.mapSaved')
      : saveAction?.state === 'error'
        ? t('pages.leadership.map.savedMapSaveFailed')
        : t('personalMap.save');

  return (
    <header className="interactive-map-header">
      <div className="personal-map-header-leading">
        <Link
          href="/"
          className="button button-secondary language-selector-companion interactive-map-back"
          aria-label={t('common.actions.back')}
          title={t('common.actions.back')}
        >
          <ArrowLeft size={16} />
        </Link>
        {username && avatar && (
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
                onSelect={() => onOpenAccountSurface('avatar')}
              >
                <button type="button" className="personal-map-account-menu-item">
                  <span className="personal-map-account-menu-icon"><Dices size={16} aria-hidden="true" /></span>
                  <span>{t('personalMap.changeAvatar')}</span>
                  <ChevronRight className="personal-map-account-menu-chevron" size={16} aria-hidden="true" />
                </button>
              </DropdownMenuItem>
              <DropdownMenuItem
                asChild
                onSelect={() => onOpenAccountSurface('password')}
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
                onSelect={() => onOpenAccountSurface('signout')}
              >
                <button type="button" className="personal-map-account-menu-item is-danger">
                  <span className="personal-map-account-menu-icon"><LogOut size={16} aria-hidden="true" /></span>
                  <span>{t('game.account.signOut')}</span>
                </button>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
        {username && onMapChange && onCreateMap && (
          <div className="personal-map-header-map-controls">
            <label className="sr-only" htmlFor="personal-map-selector">
              {t('personalMap.selectMap')}
            </label>
            <select
              id="personal-map-selector"
              className="personal-map-map-selector"
              data-tour="map-selector"
              aria-label={t('personalMap.selectMap')}
              value={selectedMapId ?? ''}
              disabled={mapsLoading || maps.length === 0}
              onChange={(event) => onMapChange(event.currentTarget.value)}
            >
              {maps.length === 0
                ? <option value="">{t('personalMap.noMaps')}</option>
                : maps.map((map) => (
                  <option key={map.id} value={map.id}>{map.mapName}</option>
                ))}
            </select>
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
        {!username && (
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
        <MapImageDownloadButton
          canvasRef={canvasRef}
          legendRef={legendRef}
          legendEntriesRef={legendEntriesRef}
          exportCanvasRef={exportCanvasRef}
          className="map-image-download personal-map-header-download"
        />
        {saveAction && (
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
        {username ? (
          <>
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
          </>
        ) : (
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
    </header>
  );
}
