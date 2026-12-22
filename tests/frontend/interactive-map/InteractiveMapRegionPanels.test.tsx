// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SelectedRegionPanel } from '@/components/interactive-map/InteractiveMapRegionPanels';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('selected region panel', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('can hide selected city coordinates without hiding region assignment details', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Energy Tower"
          city={{ id: 'energy', name: 'Energy Tower', type: 'energy-tower', x: 120, y: 240, width: 110, height: 110, allianceId: null }}
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName="VIES"
          showCityCoordinates={false}
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('[data-testid="map-selected-city-coordinates"]')).toBeNull();
    expect(container.textContent).toContain('VIES');
  });
});
