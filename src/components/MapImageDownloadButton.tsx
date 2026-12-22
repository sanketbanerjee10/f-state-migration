import type { RefObject } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { getPersonalMapImageExportFilename } from '@/lib/personalMapFile';

export interface MapImageLegendEntry {
  tag: string;
  count: string;
  color: string;
}

export function MapImageDownloadButton({
  canvasRef,
  legendRef,
  legendEntriesRef,
  exportCanvasRef,
  includeLegend = true,
  buttonLabel,
  className,
  onDownloaded,
  mapName,
  defaultMapName,
}: {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  legendRef: RefObject<HTMLElement | null>;
  legendEntriesRef?: RefObject<MapImageLegendEntry[] | null>;
  exportCanvasRef: RefObject<(() => HTMLCanvasElement | null) | null>;
  includeLegend?: boolean;
  buttonLabel?: string;
  className?: string;
  onDownloaded?: () => void;
  mapName?: string;
  defaultMapName?: string;
}) {
  const { t } = useTranslation();
  const downloadImage = () => {
    const canvas = canvasRef.current;
    if (!canvas) {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
      return;
    }

    try {
      const exportCanvas = exportCanvasRef.current?.();
      if (!exportCanvas) {
        toast.error(t('pages.leadership.map.downloadImageFailed'));
        return;
      }
      const legend = legendRef.current;
      const domEntries = Array.from(
        legend?.querySelectorAll('.map-public-legend-alliance') ?? [],
      ).map((item) => {
        const colorDot = item.querySelector('.map-color-dot');
        return {
          tag: item.querySelector('.map-public-legend-tag')?.textContent?.trim() ?? '',
          count: item.querySelector('.map-region-count')?.textContent?.trim() ?? '',
          color: colorDot ? window.getComputedStyle(colorDot).backgroundColor : '#718096',
        };
      });
      const entries = includeLegend ? legendEntriesRef?.current ?? domEntries : [];
      const scale = canvas.width / Math.max(canvas.clientWidth, 1);
      const horizontalPadding = 10 * scale;
      const verticalPadding = 6 * scale;
      const mapLegendGap = 6 * scale;
      const gap = 4 * scale;
      const output = document.createElement('canvas');
      output.width = exportCanvas.width;
      const measureContext = output.getContext('2d');
      if (!measureContext) {
        toast.error(t('pages.leadership.map.downloadImageFailed'));
        return;
      }

      measureContext.font = `${11 * scale}px sans-serif`;
      const legendItems = entries.map((entry) => ({
        ...entry,
        label: `${entry.tag}  ${entry.count}`,
        width: 29 * scale + measureContext.measureText(`${entry.tag}  ${entry.count}`).width,
      }));
      const legendItemsWidth = legendItems.reduce(
        (width, item) => width + item.width + (width ? gap : 0),
        0,
      );
      const panelWidth = legendItems.length
        ? legendItemsWidth + horizontalPadding * 2
        : 0;
      output.width = Math.max(exportCanvas.width, panelWidth);
      const panelX = (output.width - panelWidth) / 2;
      const legendHeight = legendItems.length ? verticalPadding * 2 + 18 * scale : 0;
      output.height = exportCanvas.height + (legendItems.length ? mapLegendGap + legendHeight : 0);
      const context = output.getContext('2d');
      if (!context) {
        toast.error(t('pages.leadership.map.downloadImageFailed'));
        return;
      }
      context.drawImage(exportCanvas, (output.width - exportCanvas.width) / 2, 0);
      if (legendItems.length) {
        context.fillStyle = '#101821';
        context.beginPath();
        const panelY = exportCanvas.height + mapLegendGap;
        context.roundRect(panelX, panelY, panelWidth, legendHeight, 8 * scale);
        context.fill();
        context.strokeStyle = 'rgba(144, 175, 207, 0.24)';
        context.lineWidth = scale;
        context.stroke();
        context.font = `${11 * scale}px sans-serif`;
        context.textBaseline = 'middle';
        const y = panelY + verticalPadding + 9 * scale;
        let x = panelX + horizontalPadding;
        legendItems.forEach((item) => {
          const swatchSize = 9 * scale;
          context.fillStyle = item.color;
          context.fillRect(x + 7 * scale, y - swatchSize / 2, swatchSize, swatchSize);
          context.fillStyle = '#dce8f4';
          context.fillText(item.label, x + 22 * scale, y);
          x += item.width + gap;
        });
      }

      output.toBlob((blob) => {
        if (!blob) {
          toast.error(t('pages.leadership.map.downloadImageFailed'));
          return;
        }

        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = getPersonalMapImageExportFilename(mapName, defaultMapName);
        anchor.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 0);
        toast.success(t('pages.leadership.map.downloadImageSuccess'));
        onDownloaded?.();
      }, 'image/png');
    } catch {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
    }
  };

  return (
    <button
      type="button"
      className={className
        ? `button button-secondary ${className}`
        : 'button button-secondary language-selector-companion map-image-download'}
      data-tour="download"
      aria-label={t('pages.leadership.map.downloadImage')}
      title={t('pages.leadership.map.downloadImage')}
      onClick={downloadImage}
    >
      <Download size={16} aria-hidden="true" />
      {buttonLabel && <span>{buttonLabel}</span>}
    </button>
  );
}
