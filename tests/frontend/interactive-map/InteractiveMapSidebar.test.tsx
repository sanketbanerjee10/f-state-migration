// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InteractiveMapSidebar } from '@/components/interactive-map/InteractiveMapSidebar';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('interactive map sidebar map controls', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('switches maps and opens the create-map flow from the sidebar', () => {
    const onCloseMobile = vi.fn();
    const onMapChange = vi.fn();
    const onCreateMap = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen
          onCloseMobile={onCloseMobile}
          personalMaps={[
            {
              id: 'map-1',
              mapName: 'Spring campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
            {
              id: 'map-2',
              mapName: 'Fall campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
          ]}
          selectedMapId="map-1"
          onMapChange={onMapChange}
          onCreateMap={onCreateMap}
          alliances={[]}
          isPersonalMap
          allianceLimitReached={false}
          viewingAllianceTag={null}
          allianceRegionCounts={new Map()}
          isSaving={false}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          allianceActionError={null}
          unassignedRegionsByLevel={[]}
          highlightedUnassignedLevel={null}
          onSelectAlliance={vi.fn()}
          onAddAlliance={vi.fn()}
          onEditAlliance={vi.fn()}
          onToggleUnassignedLevel={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    const selector = container.querySelector<HTMLSelectElement>('#personal-map-sidebar-selector');
    expect(container.querySelector('#map-sidebar')?.firstElementChild?.classList.contains(
      'map-mobile-sidebar-close-row',
    )).toBe(true);
    expect(selector?.value).toBe('map-1');
    act(() => {
      if (selector) selector.value = 'map-2';
      selector?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onCloseMobile).toHaveBeenCalledOnce();
    expect(onMapChange).toHaveBeenCalledWith('map-2');

    const createButton = container.querySelector<HTMLButtonElement>('[data-tour="map-create"]');
    act(() => createButton?.click());
    expect(onCloseMobile).toHaveBeenCalledTimes(2);
    expect(onCreateMap).toHaveBeenCalledOnce();
  });
});
