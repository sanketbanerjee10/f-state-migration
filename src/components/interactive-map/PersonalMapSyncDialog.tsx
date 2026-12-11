import { LoaderCircle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type PersonalMapSyncMode = 'conflict' | 'syncing' | 'error';
type PersonalMapSyncAction = 'account' | 'local' | 'retry' | 'automatic' | null;

interface PersonalMapSyncDialogProps {
  open: boolean;
  mode: PersonalMapSyncMode;
  busy: boolean;
  busyAction: PersonalMapSyncAction;
  error: string | null;
  onOpenChange: (open: boolean) => void;
  onUseAccountMap: () => void;
  onUseLocalMap: () => void;
  onRetry: () => void;
}

export function PersonalMapSyncDialog({
  open,
  mode,
  busy,
  busyAction,
  error,
  onOpenChange,
  onUseAccountMap,
  onUseLocalMap,
  onRetry,
}: PersonalMapSyncDialogProps) {
  const { t } = useTranslation();
  const syncing = mode === 'syncing' || busy;
  const actionButton = (action: Exclude<PersonalMapSyncAction, 'automatic' | null>, label: string) => (
    <>
      <span>{t(label)}</span>
      {busyAction === action && (
        <>
          <LoaderCircle size={16} className="map-account-spinner" aria-hidden="true" />
          <span>{t('game.account.working')}</span>
        </>
      )}
    </>
  );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="personal-map-dialog personal-map-sync-dialog">
        <DialogHeader>
          <DialogTitle>
            {mode === 'conflict'
              ? t('personalMap.mapSyncConflictTitle')
              : mode === 'syncing'
                ? t('personalMap.mapSyncingTitle')
                : t('personalMap.mapSyncFailedTitle')}
          </DialogTitle>
          <DialogDescription>
            {mode === 'conflict'
              ? t('personalMap.mapSyncConflictDescription')
              : mode === 'syncing'
                ? t('personalMap.mapSyncingDescription')
                : t('personalMap.mapSyncFailedDescription')}
          </DialogDescription>
        </DialogHeader>
        {error && <p className="personal-map-form-error" role="alert">{error}</p>}
        {mode === 'conflict' ? (
          <div className="personal-map-share-choices">
            <button
              type="button"
              className="personal-map-share-choice-button personal-map-share-download-button"
              disabled={syncing}
              aria-busy={busyAction === 'account'}
              onClick={onUseAccountMap}
            >
              {actionButton('account', 'personalMap.useAccountMap')}
            </button>
            <button
              type="button"
              className="personal-map-share-choice-button personal-map-share-action-button"
              disabled={syncing}
              aria-busy={busyAction === 'local'}
              onClick={onUseLocalMap}
            >
              {actionButton('local', 'personalMap.useLocalMap')}
            </button>
          </div>
        ) : mode === 'syncing' ? (
          <p className="personal-map-sync-status" role="status">
            <LoaderCircle size={17} className="map-account-spinner" aria-hidden="true" />
            {t('personalMap.mapSyncingDescription')}
          </p>
        ) : (
          <button
            type="button"
            className="personal-map-share-choice-button personal-map-share-download-button"
            disabled={syncing}
            aria-busy={busyAction === 'retry'}
            onClick={onRetry}
          >
            {actionButton('retry', 'personalMap.retryMapSync')}
          </button>
        )}
      </DialogContent>
    </Dialog>
  );
}
