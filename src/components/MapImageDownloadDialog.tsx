import { ChevronLeft, ChevronRight, Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export interface MapImageDownloadMode {
  id: string;
  name: string;
  label?: string;
}

export function MapImageDownloadDialog({
  open,
  onOpenChange,
  mapName,
  modes,
  selectedModeId,
  onModeChange,
  previewUrl,
  isPreparing = false,
  isPrefetching = false,
  isDownloading = false,
  onDownload,
  onDownloadAll,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mapName: string;
  modes: MapImageDownloadMode[];
  selectedModeId: string;
  onModeChange: (modeId: string) => void;
  previewUrl: string | null;
  isPreparing?: boolean;
  isPrefetching?: boolean;
  isDownloading?: boolean;
  onDownload: () => void;
  onDownloadAll: () => void;
}) {
  const { t } = useTranslation();
  const selectedIndex = modes.findIndex(({ id }) => id === selectedModeId);
  const selectedMode = modes[selectedIndex];

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="personal-map-mode-editor-dialog personal-map-image-download-dialog">
        <DialogHeader>
          <DialogTitle>{t('pages.leadership.map.downloadDialogTitle', { mapName })}</DialogTitle>
        </DialogHeader>
        <div className="personal-map-image-download-modes" role="group" aria-label={t('pages.leadership.map.downloadMode')}>
          {modes.map((mode) => (
            <button
              type="button"
              key={mode.id}
              className={`button ${mode.id === selectedModeId ? 'button-primary' : 'button-secondary'} personal-map-image-download-mode`}
              aria-pressed={mode.id === selectedModeId}
              disabled={isDownloading}
              onClick={() => onModeChange(mode.id)}
            >
              {mode.label ?? mode.name}
            </button>
          ))}
        </div>
        <div className="personal-map-image-download-preview">
          <button
            type="button"
            className="button button-secondary personal-map-image-download-preview-nav is-previous"
            aria-label={t('pages.leadership.map.previousMode')}
            disabled={selectedIndex <= 0 || isDownloading}
            onClick={() => onModeChange(modes[selectedIndex - 1].id)}
          >
            <ChevronLeft aria-hidden="true" />
          </button>
          <div className="personal-map-image-download-preview-image">
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={t('pages.leadership.map.imagePreviewAlt', {
                  mapName,
                  modeName: selectedMode?.label ?? selectedMode?.name ?? '',
                })}
                className="max-h-[55vh] w-full object-contain"
              />
            ) : (
              <p className="text-sm text-muted-foreground" role="status">
                {isPreparing
                  ? t('pages.leadership.map.preparingImage')
                  : t('pages.leadership.map.imagePreviewUnavailable')}
              </p>
            )}
          </div>
          <button
            type="button"
            className="button button-secondary personal-map-image-download-preview-nav is-next"
            aria-label={t('pages.leadership.map.nextMode')}
            disabled={selectedIndex < 0 || selectedIndex >= modes.length - 1 || isDownloading}
            onClick={() => onModeChange(modes[selectedIndex + 1].id)}
          >
            <ChevronRight aria-hidden="true" />
          </button>
        </div>
        <DialogFooter className="personal-map-alliance-dialog__footer personal-map-image-download-footer">
          <button
            type="button"
            className="button button-secondary"
            disabled={isDownloading || isPreparing || isPrefetching || modes.length === 0}
            onClick={onDownloadAll}
          >
            <Download size={16} aria-hidden="true" />
            {t('pages.leadership.map.downloadAllImages')}
          </button>
          <button
            type="button"
            className="button button-primary"
            disabled={isDownloading || isPreparing || !selectedMode}
            onClick={onDownload}
          >
            <Download size={16} aria-hidden="true" />
            {t('pages.leadership.map.downloadSelectedImage')}
          </button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
