import { ArrowLeft, Check, LoaderCircle, LogOut, Save, Share2, UserRound, X } from 'lucide-react';
import { Link } from 'wouter';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '@/components/LanguageSelector';
import { LogoutConfirmation } from '@/components/LogoutConfirmation';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import { TourHelpButton } from './tutorial/TourHelpButton';
import {
  getGamePlayerAvatarBackground,
  renderGamePlayerAvatar,
  type GamePlayerAvatar,
} from '@/lib/gamePlayerAvatar';
import type { PersonalMapToolbarSaveAction } from './InteractiveMapEditor';

interface PersonalMapPageHeaderProps {
  username?: string;
  avatar?: GamePlayerAvatar;
  saveAction: PersonalMapToolbarSaveAction | null;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
  onShare: () => void;
  onOpenTutorials?: () => void;
  onSignIn: () => void;
  onSignOut: () => void;
}

export function PersonalMapPageHeader({
  username,
  avatar,
  saveAction,
  canvasRef,
  legendRef,
  exportCanvasRef,
  onShare,
  onOpenTutorials,
  onSignIn,
  onSignOut,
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
          <div className="personal-map-header-profile">
            <img
              className="personal-map-header-avatar"
              src={renderGamePlayerAvatar(avatar)}
              alt=""
              aria-hidden="true"
              style={{ backgroundColor: getGamePlayerAvatarBackground(avatar) }}
            />
            <span className="personal-map-account-name">{username}</span>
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
      <h1 className="personal-map-page-title">{t('personalMap.title')}</h1>
      <div className="interactive-map-header-actions">
        {onOpenTutorials && <TourHelpButton onOpenHelp={onOpenTutorials} />}
        <MapImageDownloadButton
          canvasRef={canvasRef}
          legendRef={legendRef}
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
              <Check size={16} aria-hidden="true" />
            ) : saveAction.state === 'error' ? (
              <X size={16} aria-hidden="true" />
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
            <LogoutConfirmation
              confirmLabel={t('game.account.signOut')}
              onConfirm={onSignOut}
            >
              <button
                type="button"
                className="button button-secondary language-selector-companion map-image-download personal-map-sign-out"
                aria-label={t('game.account.signOut')}
                title={t('game.account.signOut')}
              >
                <LogOut size={16} aria-hidden="true" />
              </button>
            </LogoutConfirmation>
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
