import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Pencil, UserPlus, XCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import { isPersonalMapShareSlugAvailable } from '@/lib/personalMapApi';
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
  mapId: string | null;
  shareUrl: string | null;
  shareSlug: string | null;
  shareError: string | null;
  shareBusy: boolean;
  copied: boolean;
  mapPending: boolean;
  onCopyLink: () => void;
  onSaveShareSlug: (slug: string) => Promise<void>;
  onSignUp: () => void;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  legendRef: React.RefObject<HTMLElement | null>;
  exportCanvasRef: React.RefObject<(() => HTMLCanvasElement | null) | null>;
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
  mapPending,
  onCopyLink,
  onSaveShareSlug,
  onSignUp,
  canvasRef,
  legendRef,
  exportCanvasRef,
}: PersonalMapShareDialogProps) {
  const { t } = useTranslation();
  const [editorOpen, setEditorOpen] = useState(false);
  const [draftSlug, setDraftSlug] = useState('');
  const [slugStatus, setSlugStatus] = useState<
    'idle' | 'checking' | 'available' | 'taken' | 'invalid' | 'network' | 'save-error'
  >('idle');
  const [savingSlug, setSavingSlug] = useState(false);
  const [availabilityAttempt, setAvailabilityAttempt] = useState(0);
  const slugInputRef = useRef<HTMLInputElement | null>(null);
  const slugRequestIdRef = useRef(0);
  const shareUrlPrefix = shareUrl?.slice(0, shareUrl.lastIndexOf('/') + 1) ?? '';
  const isSlugValid = /^[a-z0-9](?:[a-z0-9-]{1,28}[a-z0-9])$/.test(draftSlug)
    && !draftSlug.includes('--');

  useEffect(() => {
    if (!open) {
      setEditorOpen(false);
      setDraftSlug(shareSlug ?? '');
      setSlugStatus('idle');
      setSavingSlug(false);
      return;
    }
    if (editorOpen) slugInputRef.current?.focus();
  }, [editorOpen, open, shareSlug]);

  useEffect(() => {
    if (!open || !editorOpen) return;
    if (!isSlugValid) {
      setSlugStatus(draftSlug.length === 0 ? 'idle' : 'invalid');
      return;
    }
    if (draftSlug === shareSlug) {
      setSlugStatus('available');
      return;
    }
    if (!mapId) {
      setSlugStatus('network');
      return;
    }

    const controller = new AbortController();
    const requestId = ++slugRequestIdRef.current;
    const timer = window.setTimeout(() => {
      setSlugStatus('checking');
      void isPersonalMapShareSlugAvailable(mapId, draftSlug, controller.signal)
        .then((available) => {
          if (!controller.signal.aborted && slugRequestIdRef.current === requestId) {
            setSlugStatus(available ? 'available' : 'taken');
          }
        })
        .catch((error: unknown) => {
          if (controller.signal.aborted || slugRequestIdRef.current !== requestId) return;
          console.error('Unable to check personal map share URL availability.', error);
          setSlugStatus('network');
        });
    }, 350);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
      if (slugRequestIdRef.current === requestId) slugRequestIdRef.current += 1;
    };
  }, [availabilityAttempt, draftSlug, editorOpen, isSlugValid, mapId, open, shareSlug]);

  const saveSlug = async () => {
    if (!isSlugValid || (slugStatus !== 'available' && slugStatus !== 'save-error') || savingSlug) return;
    setSavingSlug(true);
    try {
      await onSaveShareSlug(draftSlug);
      setSlugStatus('idle');
      setEditorOpen(false);
    } catch (error) {
      const isTaken = typeof error === 'object'
        && error !== null
        && 'status' in error
        && error.status === 409
        && 'data' in error
        && typeof error.data === 'object'
        && error.data !== null
        && 'code' in error.data
        && error.data.code === 'slug_taken';
      setSlugStatus(isTaken ? 'taken' : 'save-error');
      if (!isTaken) console.error('Unable to save personal map share URL.', error);
    } finally {
      setSavingSlug(false);
    }
  };

  const statusMessage = {
    idle: '',
    checking: t('personalMap.shareSlugChecking'),
    available: '',
    taken: t('personalMap.shareSlugTaken'),
    invalid: t('personalMap.shareSlugInvalid'),
    network: t('personalMap.shareSlugNetworkError'),
    'save-error': t('personalMap.shareSlugSaveError'),
  }[slugStatus];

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
                <section className="personal-map-share-link-section" aria-label={t('personalMap.shareLink')}>
                  <div className="personal-map-share-link-header">
                    <div className="personal-map-share-link-heading-copy">
                      <h3 className="personal-map-share-link-heading">{t('personalMap.shareLink')}</h3>
                      <p className="personal-map-share-link-subheading">
                        {t('personalMap.shareLinkExplanation')}
                      </p>
                    </div>
                    <button
                      type="button"
                      className="personal-map-share-edit-button"
                      disabled={savingSlug}
                      onClick={() => {
                        if (editorOpen) {
                          setDraftSlug(shareSlug ?? '');
                          setSlugStatus('idle');
                          setEditorOpen(false);
                        } else {
                          setDraftSlug(shareSlug ?? '');
                          setSlugStatus('idle');
                          setEditorOpen(true);
                        }
                      }}
                    >
                      {editorOpen
                        ? <ArrowLeft size={13} aria-hidden="true" />
                        : <Pencil size={13} aria-hidden="true" />}
                      {t(editorOpen ? 'personalMap.cancelShareUrlEdit' : 'personalMap.editShareUrl')}
                    </button>
                  </div>
                  {!editorOpen ? (
                    <div className="personal-map-share-link">
                      <div className="personal-map-share-link-value" title={shareUrl}>
                        <span>{shareUrlPrefix}</span><strong>{shareSlug ?? shareUrl.slice(shareUrl.lastIndexOf('/') + 1)}</strong>
                      </div>
                      <button
                        type="button"
                        className="button button-secondary"
                        aria-label={copied ? t('common.actions.copied') : t('personalMap.copyLink')}
                        disabled={shareBusy || mapPending || savingSlug}
                        onClick={onCopyLink}
                      >
                        {copied ? <Check size={16} aria-hidden="true" /> : <Copy size={16} aria-hidden="true" />}
                      </button>
                    </div>
                  ) : (
                    <div className="personal-map-share-slug-editor">
                      <div className="personal-map-share-slug-control">
                        <div className="personal-map-share-slug-field">
                          <span>{shareUrlPrefix}</span>
                          <input
                            id="personal-map-share-slug"
                            ref={slugInputRef}
                            aria-label={t('personalMap.shareLink')}
                            autoComplete="off"
                            autoCapitalize="none"
                            spellCheck={false}
                            disabled={savingSlug}
                            value={draftSlug}
                            aria-describedby="personal-map-share-slug-feedback"
                            aria-invalid={slugStatus === 'invalid' || slugStatus === 'taken' || slugStatus === 'network' || slugStatus === 'save-error'}
                            onKeyDown={(event) => {
                              if (event.key === 'Enter' && (
                                slugStatus === 'available' || slugStatus === 'save-error'
                              )) {
                                event.preventDefault();
                                void saveSlug();
                              }
                            }}
                            onChange={(event) => {
                              slugRequestIdRef.current += 1;
                              setDraftSlug(event.currentTarget.value.toLowerCase());
                              setSlugStatus('idle');
                            }}
                          />
                        </div>
                        <button
                          type="button"
                          className="personal-map-share-slug-confirm"
                          aria-label={savingSlug ? t('common.actions.saving') : t('personalMap.confirmShareUrl')}
                          title={savingSlug ? t('common.actions.saving') : t('personalMap.confirmShareUrl')}
                          disabled={savingSlug || (slugStatus !== 'available' && slugStatus !== 'save-error')}
                          onClick={() => { void saveSlug(); }}
                        >
                          <Check size={17} aria-hidden="true" />
                        </button>
                      </div>
                      <p
                        id="personal-map-share-slug-feedback"
                        className={`personal-map-share-slug-feedback is-${slugStatus}`}
                        role={slugStatus === 'taken' || slugStatus === 'invalid' || slugStatus === 'network' || slugStatus === 'save-error' ? 'alert' : 'status'}
                      >
                        {slugStatus === 'taken' && <XCircle size={14} aria-hidden="true" />}
                        {statusMessage}
                        {slugStatus === 'network' && (
                          <button
                            type="button"
                            className="personal-map-share-slug-retry"
                            onClick={() => {
                              setSlugStatus('checking');
                              setAvailabilityAttempt((attempt) => attempt + 1);
                            }}
                          >
                            {t('common.actions.retry')}
                          </button>
                        )}
                      </p>
                    </div>
                  )}
                </section>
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
