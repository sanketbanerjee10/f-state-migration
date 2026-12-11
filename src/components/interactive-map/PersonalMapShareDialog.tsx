import { Check, Copy, UserPlus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PersonalMapShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  guestMode: boolean;
  shareUrl: string | null;
  shareError: string | null;
  shareBusy: boolean;
  copied: boolean;
  mapPending: boolean;
  onCopyLink: () => void;
  onSignUp: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
}

export function PersonalMapShareDialog({
  open,
  onOpenChange,
  guestMode,
  shareUrl,
  shareError,
  shareBusy,
  copied,
  mapPending,
  onCopyLink,
  onSignUp,
  canvasRef,
  legendRef,
  exportCanvasRef,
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
                <div className="personal-map-share-link">
                  <input
                    aria-label={t('personalMap.shareLink')}
                    readOnly
                    value={shareUrl}
                    onFocus={(event) => event.currentTarget.select()}
                  />
                  <button
                    type="button"
                    className="button button-secondary"
                    aria-label={copied ? t('common.actions.copied') : t('personalMap.copyLink')}
                    disabled={shareBusy || mapPending}
                    onClick={onCopyLink}
                  >
                    {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                  </button>
                </div>
              ) : (shareBusy || mapPending) ? (
                <p className="personal-map-share-link-note" role="status">
                  {t('common.actions.loading')}
                </p>
              ) : null}
            </>
          )}
        </div>
        {shareError && !guestMode && <p className="personal-map-form-error" role="alert">{shareError}</p>}
      </DialogContent>
    </Dialog>
  );
}
