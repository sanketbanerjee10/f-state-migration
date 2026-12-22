import { UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import { Spinner } from '@/components/ui/spinner';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { PersonalMapShareLinkSection } from '@/components/interactive-map/PersonalMapShareLinkSection';
import { PersonalMapSharePasswordManager } from '@/components/interactive-map/PersonalMapSharePasswordManager';

interface PersonalMapShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestMode: boolean;
  mapId: string | null;
  shareUrl: string | null;
  shareSlug: string | null;
  shareError: string | null;
  shareBusy: boolean;
  copied: boolean;
  passwordProtected: boolean;
  mapPending: boolean;
  onCopyLink: () => void;
  onSaveShareSlug: (slug: string) => Promise<void>;
  onSetSharePassword: (password: string) => Promise<void>;
  onRemoveSharePassword: () => Promise<void>;
  onSignUp: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
  mapName?: string;
}

export function PersonalMapShareDialog({
  open,
  onOpenChange,
  guestMode,
  mapId,
  shareUrl,
  shareSlug,
  shareError,
  shareBusy,
  copied,
  passwordProtected,
  mapPending,
  onCopyLink,
  onSaveShareSlug,
  onSetSharePassword,
  onRemoveSharePassword,
  onSignUp,
  canvasRef,
  legendRef,
  exportCanvasRef,
  mapName,
}: PersonalMapShareDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="personal-map-dialog personal-map-share-dialog">
        <DialogHeader className="personal-map-share-dialog-header">
          <DialogTitle>{t('personalMap.shareTitle')}</DialogTitle>
          {guestMode && (
            <DialogDescription>{t('personalMap.accountWelcomeCopy')}</DialogDescription>
          )}
        </DialogHeader>
        <div className="personal-map-share-choices">
          <MapImageDownloadButton
            canvasRef={canvasRef}
            legendRef={legendRef}
            exportCanvasRef={exportCanvasRef}
            mapName={mapName}
            defaultMapName="Personal Map"
            buttonLabel={t('pages.leadership.map.downloadImage')}
            className="personal-map-share-choice-button personal-map-share-download-button"
            onDownloaded={() => onOpenChange(false)}
          />
          {guestMode ? (
            <>
              <span className="personal-map-share-or" role="separator" aria-label={t('personalMap.or')}>
                {t('personalMap.or')}
              </span>
              <button
                type="button"
                className="button personal-map-share-choice-button personal-map-share-action-button"
                onClick={onSignUp}
              >
                <UserPlus size={16} aria-hidden="true" />
                <span>{t('game.account.createAccount')}</span>
              </button>
            </>
          ) : (
            <>
              <span className="personal-map-share-or" role="separator" aria-label={t('personalMap.or')}>
                {t('personalMap.or')}
              </span>
              {shareUrl ? (
                <PersonalMapSharePasswordManager
                  key={mapId ?? 'personal-map-share'}
                  open={open}
                  mapId={mapId}
                  passwordProtected={passwordProtected}
                  onSetPassword={onSetSharePassword}
                  onRemovePassword={onRemoveSharePassword}
                >
                  {({ statusIcon, editor, closeEditor }) => (
                    <PersonalMapShareLinkSection
                      open={open}
                      mapId={mapId}
                      shareUrl={shareUrl}
                      shareSlug={shareSlug}
                      shareBusy={shareBusy}
                      copied={copied}
                      mapPending={mapPending}
                      passwordStatusIcon={statusIcon}
                      passwordEditor={editor}
                      closePasswordEditor={closeEditor}
                      onCopyLink={onCopyLink}
                      onSaveShareSlug={onSaveShareSlug}
                    />
                  )}
                </PersonalMapSharePasswordManager>
              ) : shareBusy || mapPending ? (
                <div className="personal-map-share-link-note" aria-busy="true">
                  <Spinner className="personal-map-share-spinner" />
                </div>
              ) : null}
            </>
          )}
        </div>
        {shareError && !guestMode && <p className="personal-map-form-error" role="alert">{shareError}</p>}
      </DialogContent>
    </Dialog>
  );
}
