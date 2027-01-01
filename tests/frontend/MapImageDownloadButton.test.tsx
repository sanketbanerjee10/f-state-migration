// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MapImageDownloadButton,
  type MapImageLegendEntry,
} from '@/components/MapImageDownloadButton';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as typeof globalThis & { React?: typeof React }).React = React;

describe('MapImageDownloadButton', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('includes editor legend entries in the downloaded image without a visible legend', () => {
    const context = {
      measureText: vi.fn((text: string) => ({ width: text.length * 5 })),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    let downloadedCanvas: HTMLCanvasElement | null = null;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
      downloadedCanvas = this;
      callback(new Blob(['image']));
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:map'),
      revokeObjectURL: vi.fn(),
    });

    const canvas = document.createElement('canvas');
    canvas.width = 100;
    Object.defineProperty(canvas, 'clientWidth', { value: 100 });
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 100;
    exportCanvas.height = 100;
    const legend = document.createElement('aside');
    const legendEntries: MapImageLegendEntry[] = [
      { tag: 'North', count: '3', color: 'rgb(1, 2, 3)' },
    ];
    const legendEntriesRef = { current: legendEntries };

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <MapImageDownloadButton
          canvasRef={{ current: canvas }}
          legendRef={{ current: legend }}
          legendEntriesRef={legendEntriesRef}
          exportCanvasRef={{ current: () => exportCanvas }}
        />,
      );
    });

    expect(legend.querySelector('.map-public-legend-alliance')).toBeNull();
    act(() => container?.querySelector<HTMLButtonElement>('button')?.click());

    expect(downloadedCanvas?.height).toBe(136);
    expect(context.fillText).toHaveBeenCalledWith('North  3', expect.any(Number), expect.any(Number));
  });

  it('omits the legend bar when requested', () => {
    const context = {
      measureText: vi.fn((text: string) => ({ width: text.length * 5 })),
      drawImage: vi.fn(),
      beginPath: vi.fn(),
      roundRect: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillRect: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    let downloadedCanvas: HTMLCanvasElement | null = null;
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation(function (callback) {
      downloadedCanvas = this;
      callback(new Blob(['image']));
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    vi.stubGlobal('URL', {
      createObjectURL: vi.fn(() => 'blob:map'),
      revokeObjectURL: vi.fn(),
    });

    const canvas = document.createElement('canvas');
    canvas.width = 100;
    Object.defineProperty(canvas, 'clientWidth', { value: 100 });
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 100;
    exportCanvas.height = 100;
    const legendEntries: MapImageLegendEntry[] = [
      { tag: 'North', count: '3', color: 'rgb(1, 2, 3)' },
    ];

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <MapImageDownloadButton
          canvasRef={{ current: canvas }}
          legendRef={{ current: null }}
          legendEntriesRef={{ current: legendEntries }}
          exportCanvasRef={{ current: () => exportCanvas }}
          includeLegend={false}
        />,
      );
    });
    act(() => container?.querySelector<HTMLButtonElement>('button')?.click());

    expect(downloadedCanvas?.height).toBe(exportCanvas.height);
    expect(context.fillText).not.toHaveBeenCalled();
  });

  it('opens the mode download dialog with a preview and allows stepping to the next mode', async () => {
    vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
      callback(performance.now());
      return 0;
    });
    const context = {
      measureText: vi.fn(() => ({ width: 10 })),
      drawImage: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);
    const toDataURL = vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL')
      .mockReturnValue('data:image/png;base64,preview');
    const canvas = document.createElement('canvas');
    canvas.width = 100;
    Object.defineProperty(canvas, 'clientWidth', { value: 100 });
    const exportCanvas = document.createElement('canvas');
    exportCanvas.width = 100;
    exportCanvas.height = 100;
    const onModeChange = vi.fn();
    const onPreviewModeChange = vi.fn();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <MapImageDownloadButton
          canvasRef={{ current: canvas }}
          legendRef={{ current: null }}
          exportCanvasRef={{ current: () => exportCanvas }}
          mapName="Canyon Clash"
          modes={[
            { id: 'minute-5', name: 'Minute 5' },
            { id: 'minute-10', name: 'Minute 10' },
          ]}
          selectedModeId="minute-5"
          onModeChange={onModeChange}
          onPreviewModeChange={onPreviewModeChange}
        />,
      );
    });

    act(() => container?.querySelector<HTMLButtonElement>('button')?.click());
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    expect(document.querySelector('img')?.getAttribute('src'))
      .toBe('data:image/png;base64,preview');
    expect(toDataURL).toHaveBeenCalledTimes(2);
    expect(document.querySelector<HTMLButtonElement>(
      '.personal-map-image-download-mode[aria-pressed="true"]',
    )?.textContent).toBe('Minute 5');
    expect(onPreviewModeChange).toHaveBeenCalledWith('minute-10');
    expect(onModeChange).not.toHaveBeenCalled();
    act(() => {
      document.querySelector<HTMLButtonElement>(
        'button[aria-label="pages.leadership.map.nextMode"]',
      )?.click();
    });
    expect(onModeChange).not.toHaveBeenCalled();
    expect(document.querySelector<HTMLButtonElement>(
      '.personal-map-image-download-mode[aria-pressed="true"]',
    )?.textContent).toBe('Minute 10');
    expect(onPreviewModeChange).toHaveBeenCalledWith(null);
    expect(toDataURL).toHaveBeenCalledTimes(2);
  });
});
