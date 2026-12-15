// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InteractiveMapZoomControls } from '@/components/interactive-map/InteractiveMapZoomControls';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('interactive map zoom controls', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('updates zoom from the range control', () => {
    const onZoomSliderChange = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapZoomControls
          zoom={1}
          minZoom={0.5}
          maxZoom={2}
          zoomSliderId="zoom-slider"
          isZoomSliderOpen
          onZoomSliderChange={onZoomSliderChange}
          onOpenZoomSlider={vi.fn()}
          onZoomButtonClick={vi.fn()}
          onStartZoomButtonHold={vi.fn()}
          onClearZoomHold={vi.fn()}
          onCancelZoomHold={vi.fn()}
        />,
      );
    });

    const slider = container.querySelector<HTMLInputElement>('[type="range"]')!;
    act(() => {
      const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      valueSetter?.call(slider, '1.25');
      slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onZoomSliderChange).toHaveBeenCalledWith(1.25);
  });
});
