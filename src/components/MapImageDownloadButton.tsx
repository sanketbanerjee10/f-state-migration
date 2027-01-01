import { useCallback, useEffect, useRef, useState, type RefObject } from 'react';
import { Download } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { MapImageDownloadDialog, type MapImageDownloadMode } from '@/components/MapImageDownloadDialog';
import {
  getMapModeImageExportFilename,
  getPersonalMapImageExportFilename,
} from '@/lib/personalMapFile';

export interface MapImageLegendEntry {
  tag: string;
  count: string;
  color: string;
}

function triggerImageDownload(
  blob: Blob,
  modeName: string | undefined,
  mapName: string | undefined,
  defaultMapName: string | undefined,
) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = modeName
    ? getMapModeImageExportFilename(mapName, modeName, new Date(), defaultMapName)
    : getPersonalMapImageExportFilename(mapName, defaultMapName);
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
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
  modes = [],
  selectedModeId,
  onModeChange,
  onPreviewModeChange,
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
  modes?: MapImageDownloadMode[];
  selectedModeId?: string;
  onModeChange?: (modeId: string) => void;
  onPreviewModeChange?: (modeId: string | null) => void;
}) {
  const { t } = useTranslation();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [internalModeId, setInternalModeId] = useState(modes[0]?.id ?? '');
  const [dialogModeId, setDialogModeId] = useState('');
  const [previewByMode, setPreviewByMode] = useState<Record<string, string>>({});
  const [isPrefetching, setIsPrefetching] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [prefetchEpoch, setPrefetchEpoch] = useState(0);
  const activeModeId = selectedModeId ?? internalModeId;
  const activeModeIdRef = useRef(activeModeId);
  activeModeIdRef.current = activeModeId;
  const dialogModeIdRef = useRef(dialogModeId);
  dialogModeIdRef.current = dialogModeId;
  const previewCacheRef = useRef(new Map<string, string>());
  const onModeChangeRef = useRef(onModeChange);
  const onPreviewModeChangeRef = useRef(onPreviewModeChange);
  const translationRef = useRef(t);
  const modesRef = useRef(modes);
  const isModeControlledRef = useRef(selectedModeId !== undefined);
  onModeChangeRef.current = onModeChange;
  onPreviewModeChangeRef.current = onPreviewModeChange;
  translationRef.current = t;
  modesRef.current = modes;
  const selectedMode = modes.find(({ id }) => id === dialogModeId)
    ?? modes.find(({ id }) => id === activeModeId)
    ?? modes[0];
  const previewUrl = selectedMode ? previewByMode[selectedMode.id] ?? null : null;
  const isPreparing = dialogOpen && Boolean(selectedMode) && !previewUrl;
  const modeIdsKey = modes.map(({ id }) => id).join('|');

  const buildImageCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) throw new Error('The map canvas is unavailable.');
    const exportCanvas = exportCanvasRef.current?.();
    if (!exportCanvas) throw new Error('The map image could not be rendered.');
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
    if (!measureContext) throw new Error('Unable to prepare the map image.');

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
    if (!context) throw new Error('Unable to prepare the map image.');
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
    return output;
  }, [canvasRef, exportCanvasRef, includeLegend, legendEntriesRef, legendRef]);

  const cachePreview = useCallback((modeId: string, preview: string) => {
    previewCacheRef.current.set(modeId, preview);
    setPreviewByMode((current) => current[modeId] === preview
      ? current
      : { ...current, [modeId]: preview });
  }, []);

  const changeEditorMode = useCallback((modeId: string) => {
    if (!isModeControlledRef.current) setInternalModeId(modeId);
    onModeChangeRef.current?.(modeId);
  }, []);

  const changePreviewMode = useCallback((modeId: string | null) => {
    if (modeId) {
      if (onPreviewModeChangeRef.current) {
        onPreviewModeChangeRef.current(modeId);
      } else {
        changeEditorMode(modeId);
      }
      return;
    }

    if (onPreviewModeChangeRef.current) {
      onPreviewModeChangeRef.current(null);
    } else {
      const restoreModeId = dialogModeIdRef.current || activeModeIdRef.current;
      if (restoreModeId) changeEditorMode(restoreModeId);
    }
  }, [changeEditorMode]);

  const waitForRender = () => new Promise<void>((resolve) => {
    window.requestAnimationFrame(() => {
      window.requestAnimationFrame(() => resolve());
    });
  });

  const downloadImage = useCallback((modeName?: string, cachedPreview?: string) => new Promise<void>((resolve, reject) => {
    if (cachedPreview) {
      try {
        const [header, encoded] = cachedPreview.split(',');
        if (!header || !encoded) throw new Error('The cached map preview is invalid.');
        const mimeType = header.match(/^data:([^;]+)/)?.[1] ?? 'image/png';
        const binary = window.atob(encoded);
        const bytes = new Uint8Array(binary.length);
        for (let index = 0; index < binary.length; index += 1) {
          bytes[index] = binary.charCodeAt(index);
        }
        triggerImageDownload(
          new Blob([bytes], { type: mimeType }),
          modeName,
          mapName,
          defaultMapName,
        );
        resolve();
      } catch (error) {
        reject(error);
      }
      return;
    }

    let output: HTMLCanvasElement;
    try {
      output = buildImageCanvas();
    } catch (error) {
      reject(error);
      return;
    }
    output.toBlob((blob) => {
      if (!blob) {
        reject(new Error('Unable to create a PNG image.'));
        return;
      }

      try {
        triggerImageDownload(blob, modeName, mapName, defaultMapName);
        resolve();
      } catch (error) {
        reject(error);
      }
    }, 'image/png');
  }), [buildImageCanvas, defaultMapName, mapName]);

  useEffect(() => {
    if (!dialogOpen || modes.length === 0 || !selectedMode) return undefined;
    let cancelled = false;
    const prefetch = async () => {
      setIsPrefetching(true);
      try {
        const currentModes = modesRef.current;
        const startingModeId = dialogModeIdRef.current || activeModeIdRef.current;
        const startingIndex = Math.max(0, currentModes.findIndex(({ id }) => id === startingModeId));
        const orderedModes = [...currentModes].sort((left, right) =>
          Math.abs(currentModes.findIndex(({ id }) => id === left.id) - startingIndex)
          - Math.abs(currentModes.findIndex(({ id }) => id === right.id) - startingIndex));

        for (const mode of orderedModes) {
          if (cancelled) return;
          if (previewCacheRef.current.has(mode.id)) continue;
          if (onPreviewModeChangeRef.current) {
            changePreviewMode(mode.id);
          } else if (activeModeIdRef.current !== mode.id) {
            changeEditorMode(mode.id);
          }
          await waitForRender();
          if (cancelled) return;
          cachePreview(mode.id, buildImageCanvas().toDataURL('image/png'));
        }

        if (!cancelled && onPreviewModeChangeRef.current) {
          changePreviewMode(null);
          await waitForRender();
        }
      } catch {
        if (!cancelled) {
          toast.error(translationRef.current('pages.leadership.map.downloadImageFailed'));
          if (onPreviewModeChangeRef.current) changePreviewMode(null);
        }
      } finally {
        if (!cancelled) setIsPrefetching(false);
      }
    };
    void prefetch();
    return () => {
      cancelled = true;
      if (onPreviewModeChangeRef.current) changePreviewMode(null);
    };
  }, [
    buildImageCanvas,
    cachePreview,
    changeEditorMode,
    changePreviewMode,
    dialogOpen,
    modeIdsKey,
    prefetchEpoch,
  ]);

  const handleDownload = async (modeName?: string, cachedPreview?: string) => {
    setIsDownloading(true);
    try {
      await downloadImage(modeName, cachedPreview);
      toast.success(t('pages.leadership.map.downloadImageSuccess'));
      onDownloaded?.();
      if (modeName) setDialogOpen(false);
    } catch {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
    } finally {
      setIsDownloading(false);
    }
  };

  const handleDownloadAll = async () => {
    if (modes.length === 0) return;
    setIsDownloading(true);
    try {
      for (const mode of modes) {
        const cachedPreview = previewCacheRef.current.get(mode.id);
        if (!cachedPreview) throw new Error('A map mode preview is not ready.');
        await downloadImage(mode.name, cachedPreview);
      }
      toast.success(t('pages.leadership.map.downloadImageSuccess'));
      onDownloaded?.();
      setDialogOpen(false);
    } catch {
      toast.error(t('pages.leadership.map.downloadImageFailed'));
    } finally {
      setIsDownloading(false);
    }
  };

  const handleClick = () => {
    if (modes.length > 0) {
      const currentModeId = modes.some(({ id }) => id === activeModeId)
        ? activeModeId
        : modes[0].id;
      dialogModeIdRef.current = currentModeId;
      setDialogModeId(currentModeId);
      setPreviewByMode({});
      previewCacheRef.current.clear();
      if (currentModeId !== activeModeId && !onPreviewModeChangeRef.current) {
        changeEditorMode(currentModeId);
      }
      setDialogOpen(true);
      return;
    }
    void handleDownload();
  };

  return (
    <>
      <button
        type="button"
        className={className
          ? `button button-secondary ${className}`
          : 'button button-secondary language-selector-companion map-image-download'}
        data-tour="download"
        aria-label={t('pages.leadership.map.downloadImage')}
        title={t('pages.leadership.map.downloadImage')}
        onClick={handleClick}
      >
        <Download size={16} aria-hidden="true" />
        {buttonLabel && <span>{buttonLabel}</span>}
      </button>
      {modes.length > 0 && (
        <MapImageDownloadDialog
          open={dialogOpen}
          onOpenChange={(open) => {
            setDialogOpen(open);
            if (!open && dialogModeIdRef.current) {
              if (onPreviewModeChangeRef.current) {
                changePreviewMode(null);
              } else {
                changeEditorMode(dialogModeIdRef.current);
              }
            }
          }}
          mapName={mapName ?? defaultMapName ?? 'Map'}
          modes={modes}
          selectedModeId={selectedMode?.id ?? ''}
          onModeChange={(modeId) => {
            dialogModeIdRef.current = modeId;
            setDialogModeId(modeId);
            if (!onPreviewModeChangeRef.current) {
              changeEditorMode(modeId);
            }
            setPrefetchEpoch((epoch) => epoch + 1);
          }}
          previewUrl={previewUrl}
          isPreparing={isPreparing}
          isPrefetching={isPrefetching}
          isDownloading={isDownloading}
          onDownload={() => {
            void handleDownload(
              selectedMode?.name,
              selectedMode ? previewCacheRef.current.get(selectedMode.id) : undefined,
            );
          }}
          onDownloadAll={() => { void handleDownloadAll(); }}
        />
      )}
    </>
  );
}
