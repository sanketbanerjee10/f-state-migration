import { Check, Copy, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PersonalMapShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestMode: boolean;
  localOnly: boolean;
  shared: boolean;
  shareUrl: string | null;
  shareError: string | null;
  shareBusy: boolean;
  copied: boolean;
  mapPending: boolean;
  onCopyLink: () => void;
  onCreateLink: () => void;
  onRevokeLink: () => void;
  onSignUp: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
}

export function PersonalMapShareDialog({
  open,
  onOpenChange,
  guestMode,
  localOnly,
  shared,
  shareUrl,
  shareError,
  shareBusy,
  copied,
  mapPending,
  onCopyLink,
  onCreateLink,
  onRevokeLink,
  onSignUp,
  canvasRef,
  legendRef,
  exportCanvasRef,
}: PersonalMapShareDialogProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="personal-map-dialog personal-map-share-dialog">
        <DialogHeader>
          <DialogTitle>{t('personalMap.shareTitle')}</DialogTitle>
          <DialogDescription>
            {guestMode || localOnly
              ? t('personalMap.shareDraftDescription')
              : t('personalMap.shareDescription')}
          </DialogDescription>
        </DialogHeader>
        {guestMode ? (
          <div className="personal-map-share-choices">
            <MapImageDownloadButton
              canvasRef={canvasRef}
              legendRef={legendRef}
              exportCanvasRef={exportCanvasRef}
              buttonLabel={t('pages.leadership.map.downloadImage')}
              className="personal-map-share-choice-button personal-map-share-download-button"
              onDownloaded={() => onOpenChange(false)}
            />
            <span className="personal-map-share-or" role="separator" aria-label={t('personalMap.or')}>
              {t('personalMap.or')}
            </span>
            <button
              type="button"
              className="button personal-map-share-choice-button personal-map-share-signup-button"
              onClick={onSignUp}
            >
              <UserPlus size={16} aria-hidden="true" />
              <span>{t('game.account.createAccount')}</span>
            </button>
          </div>
        ) : (
          <>
            <div className={`personal-map-share-status ${shared ? 'is-shared' : 'is-private'}`}>
              <span className="personal-map-share-status-dot" />
              {shared ? t('personalMap.sharedStatus') : t('personalMap.privateStatus')}
            </div>
            {shareUrl && (
              <div className="personal-map-share-link">
                <input
                  aria-label={t('personalMap.shareLink')}
                  readOnly
                  value={shareUrl}
                  onFocus={(event) => event.currentTarget.select()}
                />
                <button type="button" className="button button-secondary" onClick={onCopyLink}>
                  {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  {copied ? t('common.actions.copied') : t('personalMap.copyLink')}
                </button>
              </div>
            )}
            {shareError && <p className="personal-map-form-error" role="alert">{shareError}</p>}
            <DialogFooter className="personal-map-share-actions">
              {shared && (
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={shareBusy}
                  onClick={() => {
                    if (window.confirm(t('personalMap.revokeConfirm'))) onRevokeLink();
                  }}
                >
                  {t('personalMap.revokeLink')}
                </button>
              )}
              <button
                type="button"
                className="button button-primary"
                disabled={shareBusy || mapPending}
                onClick={() => {
                  if (shared && !window.confirm(t('personalMap.replaceLinkConfirm'))) return;
                  onCreateLink();
                }}
              >
                {shareBusy
                  ? t('common.actions.saving')
                  : shared
                    ? t('personalMap.replaceLink')
                    : t('personalMap.createShareLink')}
              </button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
