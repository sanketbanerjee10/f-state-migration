import type { RefObject } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';

export function MapImageDownloadButton({
  canvasRef,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
}) {
  const { t } = useTranslation();
  const downloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
      return;
    }

    try {
      canvas.toBlob((blob) => {
        if (!blob) {
          toast.error(t('pages.leadership.map.downloadImageFailed'));
          return;
        }

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = 'state-565-map.png';
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        toast.success(t('pages.leadership.map.downloadImageSuccess'));
      }, 'image/png');
    } catch {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
    }
  };

  return (
    <button
      type="button"
      className="button button-secondary language-selector-companion map-image-download"
      aria-label={t('pages.leadership.map.downloadImage')}
      title={t('pages.leadership.map.downloadImage')}
      onClick={downloadImage}
    >
      <Download size={16} aria-hidden="true" />
    </button>
  );
}
