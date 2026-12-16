import { useState } from 'react';
import { CheckCircle2, Copy, Share2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type CopyState = 'idle' | 'copied' | 'failed';

export function MapShareButton() {
  const { t } = useTranslation();
  const [isOpen, setIsOpen] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [copyState, setCopyState] = useState<CopyState>('idle');

  const copyLink = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };

  const openShareDialog = () => {
    const url = `${window.location.origin}${window.location.pathname}`;
    setShareUrl(url);
    setCopyState('idle');
    setIsOpen(true);
    void copyLink(url);
  };

  return (
    <>
      <button
        type="button"
        className="button button-secondary language-selector-companion map-share-button"
        aria-label={t('pages.leadership.map.shareMap')}
        title={t('pages.leadership.map.shareMap')}
        onClick={openShareDialog}
      >
        <Share2 size={16} aria-hidden="true" />
      </button>
      <Dialog open={isOpen} onOpenChange={setIsOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('pages.leadership.map.shareMap')}</DialogTitle>
            <DialogDescription>
              {t('pages.leadership.map.shareMapDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="map-share-link-row">
            <span className="map-share-link-value" title={shareUrl}>
              {shareUrl}
            </span>
            <button
              type="button"
              className="map-share-link-copy"
              aria-label={t('common.actions.copy')}
              title={t('common.actions.copy')}
              onClick={() => { void copyLink(shareUrl); }}
            >
              <Copy size={16} aria-hidden="true" />
            </button>
          </div>
          {copyState === 'copied' && (
            <p className="map-share-status map-share-success" role="status">
              <CheckCircle2 size={16} aria-hidden="true" />
              {t('pages.leadership.map.shareLinkCopied')}
            </p>
          )}
          {copyState === 'failed' && (
            <p className="map-share-status map-share-error" role="alert">
              {t('pages.leadership.map.shareLinkCopyFailed')}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
