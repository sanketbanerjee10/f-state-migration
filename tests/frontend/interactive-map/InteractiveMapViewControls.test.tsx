// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InteractiveMapViewControls } from '@/components/interactive-map/InteractiveMapViewControls';
import type { PersonalMapMode } from '@/lib/personalMapApi';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const modes: PersonalMapMode[] = [
  {
    id: 'initial-mode-id',
    kind: 'initial',
    name: 'Initial',
    patternId: 'pattern-01',
    startDate: null,
    endDate: null,
    order: 0,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'custom-mode-id',
    kind: 'custom',
    name: 'Spring',
    patternId: 'pattern-03',
    startDate: null,
    endDate: null,
    order: 2,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: '',
    updatedAt: '',
  },
];

describe('interactive map view controls', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('selects saved modes by stable ID and keeps Both as a separate view', () => {
    const onPersonalModeChange = vi.fn();
    const onMapModeChange = vi.fn();
    const onManageModes = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapViewControls
          mapMode="final"
          personalModes={modes}
          selectedPersonalModeId="custom-mode-id"
          onPersonalModeChange={onPersonalModeChange}
          onManageModes={onManageModes}
          zoom={1}
          minZoom={0.5}
          maxZoom={2}
          zoomSliderId="zoom-slider"
          isZoomSliderOpen={false}
          onMapModeChange={onMapModeChange}
          onZoomSliderChange={vi.fn()}
          onOpenZoomSlider={vi.fn()}
          onZoomButtonClick={vi.fn()}
          onStartZoomButtonHold={vi.fn()}
          onClearZoomHold={vi.fn()}
          onCancelZoomHold={vi.fn()}
        />,
      );
    });

    const select = container.querySelector<HTMLSelectElement>('#personal-map-mode-select');
    expect(select?.value).toBe('custom-mode-id');
    expect([...select!.options].map(({ value }) => value)).toEqual([
      '',
      'initial-mode-id',
      'custom-mode-id',
    ]);

    act(() => {
      select!.value = 'initial-mode-id';
      select!.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onPersonalModeChange).toHaveBeenCalledWith('initial-mode-id');

    act(() => container!.querySelector<HTMLButtonElement>('.map-personal-mode-both')!.click());
    expect(onMapModeChange).toHaveBeenCalledWith('both');

    const manageButton = container!.querySelector<HTMLButtonElement>('.map-personal-mode-manage')!;
    expect(manageButton.getAttribute('aria-label')).toBe('personalMap.modeManager.manage');
    expect(manageButton.textContent?.trim()).toBe('');
    act(() => manageButton.click());
    expect(onManageModes).toHaveBeenCalledOnce();
  });

  it('keeps the fixed three-mode selector for public maps', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapViewControls
          mapMode="both"
          zoom={1}
          minZoom={0.5}
          maxZoom={2}
          zoomSliderId="zoom-slider"
          isZoomSliderOpen={false}
          onMapModeChange={vi.fn()}
          onZoomSliderChange={vi.fn()}
          onOpenZoomSlider={vi.fn()}
          onZoomButtonClick={vi.fn()}
          onStartZoomButtonHold={vi.fn()}
          onClearZoomHold={vi.fn()}
          onCancelZoomHold={vi.fn()}
        />,
      );
    });

    expect(container.querySelectorAll('.map-view-mode-controls button')).toHaveLength(3);
    expect(container.querySelector('#personal-map-mode-select')).toBeNull();
  });
});
