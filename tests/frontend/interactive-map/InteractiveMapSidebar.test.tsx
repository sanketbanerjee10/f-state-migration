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

  it('places Canyon beacons above player controls and marks used beacons unavailable', () => {
    const onPlaceCanyonBeacon = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap
          playerCentric
          showCanyonBeacons
          placedCanyonBeacons={['A']}
          onPlaceCanyonBeacon={onPlaceCanyonBeacon}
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

    const beaconSection = container.querySelector('[aria-label="Canyon Clash beacons"]');
    const playersSection = container.querySelector('[data-tour="alliance-list"]');
    expect(beaconSection?.compareDocumentPosition(playersSection!))
      .toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(container.querySelectorAll('[data-testid^="place-canyon-beacon-"]')).toHaveLength(4);
    expect(container.querySelector<HTMLButtonElement>('[data-testid="place-canyon-beacon-a"]')?.disabled)
      .toBe(true);

    act(() => {
      container?.querySelector<HTMLButtonElement>('[data-testid="place-canyon-beacon-b"]')?.click();
    });
    expect(onPlaceCanyonBeacon).toHaveBeenCalledWith('B');
  });

  it('closes the mobile sidebar when the backdrop is clicked', () => {
    const onCloseMobile = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen
          onCloseMobile={onCloseMobile}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap={false}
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

    const backdrop = container.querySelector<HTMLButtonElement>('.map-mobile-sidebar-backdrop');
    expect(backdrop?.getAttribute('aria-label')).toBe('common.actions.close');
    act(() => backdrop?.click());
    expect(onCloseMobile).toHaveBeenCalledOnce();
  });

  it('can hide unassigned-city controls for maps that do not use them', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap={true}
          showUnassignedCities={false}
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

    expect(container.textContent).not.toContain('pages.leadership.map.unassigned');
  });

  it('closes the mobile sidebar when a header control is clicked outside it', () => {
    const onCloseMobile = vi.fn();
    const outsideButton = document.createElement('button');
    outsideButton.className = 'personal-map-header-account';
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen
          onCloseMobile={onCloseMobile}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap={false}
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

    container.appendChild(outsideButton);
    act(() => {
      outsideButton.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    });
    expect(onCloseMobile).toHaveBeenCalledOnce();
  });

  it('keeps the mobile sidebar open while interacting with tutorial portals', () => {
    const onCloseMobile = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen
          onCloseMobile={onCloseMobile}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap={false}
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

    const tourCard = document.createElement('button');
    tourCard.dataset.tourUi = 'true';
    const allianceWalkthrough = document.createElement('button');
    allianceWalkthrough.dataset.tourWalkthrough = 'alliance-add';
    container.append(tourCard, allianceWalkthrough);

    act(() => {
      [tourCard, allianceWalkthrough].forEach((target) => {
        target.dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
      });
    });

    expect(onCloseMobile).not.toHaveBeenCalled();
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
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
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

    const selector = container.querySelector<HTMLButtonElement>('.personal-map-map-selector');
    expect(selector?.textContent).toContain('Spring campaign');
    act(() => {
      selector?.dispatchEvent(new MouseEvent('pointerdown', {
        bubbles: true,
        button: 0,
        ctrlKey: false,
      }));
    });
    const secondMap = [...document.body.querySelectorAll('[role="menuitemradio"]')]
      .find((item) => item.textContent?.trim() === 'Fall campaign');
    expect(secondMap).not.toBeNull();
    act(() => secondMap?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onCloseMobile).toHaveBeenCalledOnce();
    expect(onMapChange).toHaveBeenCalledWith('map-2');

    const createButton = container.querySelector<HTMLButtonElement>('[data-tour="map-create"]');
    act(() => createButton?.click());
    expect(onCloseMobile).toHaveBeenCalledTimes(2);
    expect(onCreateMap).toHaveBeenCalledOnce();
  });

  it('renames a personal map from its sidebar controls', () => {
    const onRenameMap = vi.fn();
    const onSaveMapName = vi.fn();
    const onCancelMapRename = vi.fn();
    const sharedProps = {
      isMobileOpen: true,
      onCloseMobile: vi.fn(),
      isCollapsed: false,
      isDesktopCollapsed: false,
      onToggleDesktop: vi.fn(),
      mapName: 'Spring campaign',
      onRenameMap,
      alliances: [],
      isPersonalMap: true,
      allianceLimitReached: false,
      viewingAllianceTag: null,
      allianceRegionCounts: new Map<string, number>(),
      isSaving: false,
      isAllianceLoading: false,
      isAllianceError: false,
      hasAllianceData: true,
      allianceActionError: null,
      unassignedRegionsByLevel: [],
      highlightedUnassignedLevel: null,
      onSelectAlliance: vi.fn(),
      onAddAlliance: vi.fn(),
      onEditAlliance: vi.fn(),
      onToggleUnassignedLevel: vi.fn(),
      onRetryAlliances: vi.fn(),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<InteractiveMapSidebar {...sharedProps} />);
    });

    expect(container.querySelector('.personal-map-sidebar-map-name-text')?.textContent)
      .toBe('personalMap.mapName: Spring campaign');
    act(() => {
      container
        ?.querySelector<HTMLButtonElement>('.personal-map-sidebar-map-name .personal-map-rename-button')
        ?.click();
    });
    expect(onRenameMap).toHaveBeenCalledOnce();

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          {...sharedProps}
          isRenamingMap
          renameMapValue="Spring campaign"
          renameMapError="Could not save"
          onRenameMapValueChange={vi.fn()}
          onSaveMapName={onSaveMapName}
          onCancelMapRename={onCancelMapRename}
        />,
      );
    });

    expect(container.querySelector<HTMLInputElement>('#personal-map-sidebar-rename-name')?.value)
      .toBe('Spring campaign');
    expect(container.querySelector('[role="alert"]')?.textContent).toBe('Could not save');
    act(() => {
      container
        ?.querySelector<HTMLFormElement>('.personal-map-sidebar-rename-form')
        ?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(onSaveMapName).toHaveBeenCalledOnce();
    act(() => {
      container
        ?.querySelector<HTMLButtonElement>('.personal-map-sidebar-rename-form .is-cancel')
        ?.click();
    });
    expect(onCancelMapRename).toHaveBeenCalledOnce();
  });

  it('toggles the sidebar from its attached edge control', () => {
    const onToggleDesktop = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={onToggleDesktop}
          alliances={[]}
          isPersonalMap={false}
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

    const toggleButton = container.querySelector<HTMLButtonElement>('.map-desktop-sidebar-toggle');
    expect(toggleButton?.getAttribute('aria-expanded')).toBe('true');
    expect(toggleButton?.classList.contains('is-collapsed')).toBe(false);
    expect(toggleButton?.getAttribute('data-tour')).toBe('sidebar-toggle');
    act(() => toggleButton?.click());
    expect(onToggleDesktop).toHaveBeenCalledOnce();

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed
          isDesktopCollapsed
          onToggleDesktop={onToggleDesktop}
          alliances={[]}
          isPersonalMap={false}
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

    expect(toggleButton?.classList.contains('is-collapsed')).toBe(true);
    expect(toggleButton?.getAttribute('aria-expanded')).toBe('false');
  });

  it('shows an add-alliance empty state for a personal map and opens the add flow', () => {
    const onAddAlliance = vi.fn();
    const onImportAlliances = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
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
          onAddAlliance={onAddAlliance}
          onImportAlliances={onImportAlliances}
          onEditAlliance={vi.fn()}
          onToggleUnassignedLevel={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    expect(
      [...container.querySelectorAll('.map-alliance-heading-actions button')]
        .map((button) => button.getAttribute('data-tour')),
    ).toEqual(['alliance-import', 'alliance-add']);
    expect(container.querySelector('[data-testid="map-alliance-empty"]')?.textContent)
      .toContain('personalMap.emptyAlliancePrompt');
    const addButton = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('personalMap.addAlliance'));
    expect(addButton).toBeDefined();
    expect(addButton?.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    act(() => addButton?.click());
    expect(onAddAlliance).toHaveBeenCalledOnce();
  });

  it('places player import before bulk and single-player add actions', () => {
    const onBulkAddPlayers = vi.fn();
    const onImportAlliances = vi.fn();
    const onAddAlliance = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          isMobileOpen={false}
          onCloseMobile={vi.fn()}
          isCollapsed={false}
          isDesktopCollapsed={false}
          onToggleDesktop={vi.fn()}
          alliances={[]}
          isPersonalMap
          playerCentric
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
          onAddAlliance={onAddAlliance}
          onBulkAddPlayers={onBulkAddPlayers}
          onImportAlliances={onImportAlliances}
          onEditAlliance={vi.fn()}
          onToggleUnassignedLevel={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    const actions = [...container.querySelectorAll('.map-alliance-heading-actions button')];
    expect(actions.map((button) => button.getAttribute('aria-label')))
      .toEqual([
        'personalMap.importPlayers',
        'personalMap.bulkPlayersDialog.title',
        'personalMap.addPlayer',
      ]);
    act(() => actions[1]?.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(onBulkAddPlayers).toHaveBeenCalledOnce();
    expect(onImportAlliances).not.toHaveBeenCalled();
    expect(onAddAlliance).not.toHaveBeenCalled();
  });

  it('hides the region count for players but keeps it for alliances', () => {
    const sharedProps = {
      isMobileOpen: false,
      onCloseMobile: vi.fn(),
      isCollapsed: false,
      isDesktopCollapsed: false,
      onToggleDesktop: vi.fn(),
      alliances: [{ id: 1, tag: 'player-1', name: 'Player One', color: '#718096' }],
      isPersonalMap: true,
      allianceLimitReached: false,
      viewingAllianceTag: null,
      allianceRegionCounts: new Map([['player-1', 3]]),
      isSaving: false,
      isAllianceLoading: false,
      isAllianceError: false,
      hasAllianceData: true,
      allianceActionError: null,
      unassignedRegionsByLevel: [],
      highlightedUnassignedLevel: null,
      onSelectAlliance: vi.fn(),
      onAddAlliance: vi.fn(),
      onEditAlliance: vi.fn(),
      onToggleUnassignedLevel: vi.fn(),
      onRetryAlliances: vi.fn(),
    };
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<InteractiveMapSidebar {...sharedProps} playerCentric />);
    });
    expect(container.querySelector('.map-region-count')).toBeNull();
    expect(container.querySelector('.map-alliance-list')?.classList.contains('map-player-list'))
      .toBe(true);
    expect(container.querySelector('.map-personal-alliance-row')?.classList.contains('map-player-row'))
      .toBe(true);
    expect(container.querySelector('.map-player-sidebar-placeholder svg')).not.toBeNull();
    expect(container.querySelector('.map-player-edit-overlay [data-tour="alliance-edit"]'))
      .not.toBeNull();

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          {...sharedProps}
          playerCentric
          playerImageUrls={new Map([['player-1', 'blob:player-image']])}
        />,
      );
    });
    expect(container.querySelector<HTMLImageElement>('.map-player-sidebar-image')?.src)
      .toBe('blob:player-image');
    const playerCard = container.querySelector('.map-player-card');
    expect(playerCard?.firstElementChild?.classList.contains('map-player-sidebar-image'))
      .toBe(true);
    expect(playerCard?.lastElementChild?.textContent).toBe('Player One');

    act(() => {
      root?.render(
        <InteractiveMapSidebar
          {...sharedProps}
          alliances={[{ ...sharedProps.alliances[0], name: '' }]}
          playerCentric
        />,
      );
    });
    expect(container.querySelector('.map-player-sidebar-placeholder')).not.toBeNull();
    expect(container.querySelector('.map-player-card .map-alliance-details')).toBeNull();

    act(() => {
      root?.render(<InteractiveMapSidebar {...sharedProps} />);
    });
    expect(container.querySelector('.map-personal-alliance-row')?.classList.contains('map-player-row'))
      .toBe(false);
    expect(container.querySelector('.map-region-count')?.textContent).toBe('3');
  });
});
