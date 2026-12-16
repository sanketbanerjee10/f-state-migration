// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTourController } from '@/components/interactive-map/tutorial/useTourController';
import { TOUR_STORAGE_KEY, readTourStatus } from '@/components/interactive-map/tutorial/tourStorage';
import type { PersonalMapTutorialBridge } from '@/components/interactive-map/InteractiveMapEditor';
import { InteractiveMapAllianceDialog } from '@/components/interactive-map/InteractiveMapAllianceDialogs';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string | number>) =>
      values ? `${key}:${Object.values(values).join('|')}` : key,
  }),
}));

interface HarnessProps {
  ready?: boolean;
  hasAlliances?: boolean;
  canAddAlliance?: boolean;
  isCompact?: boolean;
  isAuthenticated?: boolean;
  hasOtherMaps?: boolean;
  showSave?: boolean;
  showDownload?: boolean;
  onCanvasClick?: () => void;
}

function TourHarness({
  ready = true,
  hasAlliances = true,
  canAddAlliance = true,
  isCompact = false,
  isAuthenticated = false,
  hasOtherMaps = false,
  showSave = true,
  showDownload = true,
  onCanvasClick,
}: HarnessProps) {
  const [popupOpen, setPopupOpen] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
  const [allianceDialogOpen, setAllianceDialogOpen] = React.useState(false);
  React.useEffect(() => {
    if (!popupOpen) return undefined;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPopupOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [popupOpen]);

  const bridge: PersonalMapTutorialBridge = {
    isCompact,
    isSidebarOpen: sidebarOpen,
    setSidebarOpen,
    isAllianceAddDialogOpen: allianceDialogOpen,
    openAddAllianceDialog: () => setAllianceDialogOpen(true),
  };
  const tour = useTourController({
    isAuthenticated,
    hasOtherMaps,
    hasAlliances,
    canAddAlliance,
    editorReady: ready,
    bridge,
  });

  return (
    <>
      <button type="button" data-tour="tour-help" onClick={tour.openHelp}>Help</button>
      <span data-testid="assignment-region-highlight">
        {tour.highlightAssignmentRegion ? 'active' : 'inactive'}
      </span>
      <button type="button" data-testid="sidebar-toggle" onClick={() => setSidebarOpen((open) => !open)}>
        Toggle sidebar
      </button>
      <span data-testid="sidebar-state">{sidebarOpen ? 'open' : 'closed'}</span>
      <div
        data-tour="map-canvas"
        onClick={() => {
          onCanvasClick?.();
          setPopupOpen(true);
        }}
      />
      <div data-tour="map-zoom" />
      <div data-tour="map-modes" />
      <div data-tour="map-stage-list" />
      <div data-tour="map-stage-compare" />
      <div data-tour="map-stage-add" />
      {isAuthenticated && (
        <>
          <button data-tour="map-selector">Select map</button>
          <button data-tour="map-create">Create map</button>
          {hasOtherMaps && <button data-tour="alliance-import">Import alliances</button>}
        </>
      )}
      <section data-tour="alliance-list" />
      <div data-tour="unassigned-levels"><button>Level</button></div>
      <button data-tour="alliance-add">Add</button>
      <button data-tour="alliance-edit">Edit</button>
      {showSave && <button data-tour="save">Save</button>}
      {showDownload && <button data-tour="download">Download</button>}
      <button data-tour="share">Share</button>
      {popupOpen && (
        <div role="dialog" data-tour="assignment-popup" data-tour-nonblocking="true">
          <button type="button" onClick={() => setPopupOpen(false)}>Unassigned</button>
        </div>
      )}
      {tour.showAddAllianceGuide && allianceDialogOpen && (
        <div role="dialog" data-tour-walkthrough="alliance-add">
          <button
            type="button"
            data-testid="cancel-add-alliance"
            onClick={() => setAllianceDialogOpen(false)}
          >
            Cancel
          </button>
        </div>
      )}
      {tour.picker}
      {tour.prompt}
      {tour.overlay}
    </>
  );
}

describe('map tutorial controller', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  let originalRect: PropertyDescriptor | undefined;

  beforeEach(() => {
    window.localStorage.clear();
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      queueMicrotask(() => callback(0));
      return 1;
    });
    vi.stubGlobal('cancelAnimationFrame', vi.fn());
    vi.stubGlobal('ResizeObserver', class {
      observe() {}
      disconnect() {}
    });
    originalRect = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'getBoundingClientRect');
    Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', {
      configurable: true,
      value: function getBoundingClientRect(this: HTMLElement) {
        const hook = this.getAttribute('data-tour');
        if (hook === 'map-canvas') {
          return {
            left: 20, top: 40, right: 180, bottom: 400, width: 160, height: 360,
            toJSON: () => ({}),
          };
        }
        if (hook === 'map-modes') {
          return {
            left: 60, top: 50, right: 140, bottom: 90, width: 80, height: 40,
            toJSON: () => ({}),
          };
        }
        if (hook === 'map-zoom') {
          return {
            left: 150, top: 350, right: 180, bottom: 380, width: 30, height: 30,
            toJSON: () => ({}),
          };
        }
        return this.hasAttribute('data-tour')
          ? {
            left: 20, top: 40, right: 180, bottom: 100, width: 160, height: 60,
            toJSON: () => ({}),
          }
          : {
            left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0,
            toJSON: () => ({}),
          };
      },
    });
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    document.querySelectorAll('[data-tour-ui]').forEach((element) => element.remove());
    container?.remove();
    container = null;
    root = null;
    if (originalRect) {
      Object.defineProperty(HTMLElement.prototype, 'getBoundingClientRect', originalRect);
    } else {
      delete (HTMLElement.prototype as { getBoundingClientRect?: unknown }).getBoundingClientRect;
    }
    vi.unstubAllGlobals();
  });

  async function render(
    ready = true,
    hasAlliances = true,
    onCanvasClick?: () => void,
    isCompact = false,
    isAuthenticated = false,
    showSave = true,
    showDownload = true,
    canAddAlliance = true,
    hasOtherMaps = false,
  ) {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <TourHarness
          ready={ready}
          hasAlliances={hasAlliances}
          canAddAlliance={canAddAlliance}
          onCanvasClick={onCanvasClick}
          isCompact={isCompact}
          isAuthenticated={isAuthenticated}
          hasOtherMaps={hasOtherMaps}
          showSave={showSave}
          showDownload={showDownload}
        />,
      );
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
  }

  async function flushUI() {
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
  }

  function click(selector: string) {
    const button = document.body.querySelector<HTMLButtonElement>(selector);
    if (!button) throw new Error(`Missing button: ${selector}`);
    act(() => button.click());
  }

  it('waits for readiness, starts only after a prompt action, and persists dismissals', async () => {
    await render(false);
    expect(document.body.querySelector('.map-tour-prompt')).toBeNull();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();

    await act(async () => {
      root?.render(<TourHarness ready hasAlliances />);
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(document.body.querySelector('.map-tour-prompt')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();

    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.welcome.title');
    expect(readTourStatus()).toBeNull();

    click('.map-tour-skip');
    expect(readTourStatus()?.status).toBe('dismissed');
    expect(window.localStorage.getItem(TOUR_STORAGE_KEY)).not.toBeNull();
    await flushUI();
    expect(document.activeElement).toBe(document.querySelector('[data-tour="tour-help"]'));
    click('[data-tour="tour-help"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-picker')).not.toBeNull();
    click('[data-tour-topic="full"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')).not.toBeNull();
    expect(readTourStatus()?.status).toBe('dismissed');
  });

  it('runs only the selected Add alliance tutorial', async () => {
    await render(true, true, undefined, false, true);
    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="addAlliance"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.manage.title');
    expect(document.body.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|2');

    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).not.toBeNull();
    click('[data-testid="cancel-add-alliance"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();
    expect(document.body.querySelector('.map-tour-picker')).toBeNull();
    expect(readTourStatus()?.status).toBe('completed');
  });

  it('keeps the view-mode bar outside the navigation spotlight', async () => {
    await render();
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();

    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.navigate.title');
    const canvasCutout = document.body.querySelector<SVGRectElement>(
      '.map-tour-mask mask rect[fill="black"]',
    );
    expect(canvasCutout?.getAttribute('y')).toBe('98');
  });

  it('switches from a running tour to the selected Help topic', async () => {
    await render(true, true, undefined, false, true);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.welcome.title');

    click('[data-tour="tour-help"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-picker')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();
    click('[data-tour-topic="stageSelector"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.stageList.title');
    expect(document.body.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|4');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageList.bodyDesktop');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.stageDetails.title');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.stageCompare.title');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.stageAdd.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageAdd.bodyDesktop');
    expect(document.activeElement?.textContent)
      .toContain('mapTutorial.steps.stageAdd.title');
  });

  it('uses the mobile-specific stage selector walkthrough on narrow screens', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(max-width: 639px)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }));
    await render(true, true, undefined, false, true);
    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="stageSelector"]');
    await flushUI();

    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageList.bodyMobile');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageDetails.bodyMobile');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageCompare.bodyMobile');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.stageAdd.bodyMobile');
  });

  it('covers account map switching and importing alliances in owner tutorials', async () => {
    await render(true, true, undefined, false, true, true, true, true, true);
    click('[data-tour="tour-help"]');
    await flushUI();
    expect(document.body.querySelector('[data-tour-topic="mapManagement"]')).not.toBeNull();
    expect(document.body.querySelector('[data-tour-topic="importAlliances"]')).not.toBeNull();

    click('[data-tour-topic="mapManagement"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.mapManagement.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.mapManagement.body');
    expect(document.body.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|1');

    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="importAlliances"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.importAlliances.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.importAlliances.body');
  });

  it('completes the tour without dispatching map clicks or changing the URL', async () => {
    const mapClick = vi.fn();
    const originalSearch = window.location.search;
    await render(true, true, mapClick);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();

    expect(document.body.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|14');
    const expectedTitles = [
      'mapTutorial.steps.navigate.title',
      'mapTutorial.steps.stageList.title',
      'mapTutorial.steps.stageDetails.title',
      'mapTutorial.steps.stageCompare.title',
      'mapTutorial.steps.alliances.title',
      'mapTutorial.steps.manage.title',
    ];
    for (const title of expectedTitles) {
      click('.map-tour-primary');
      await flushUI();
      expect(document.body.querySelector('.map-tour-card')?.textContent).toContain(title);
      if (title === 'mapTutorial.steps.manage.title') {
        expect(document.body.querySelector('.map-tour-body')?.textContent)
          .toContain('mapTutorial.steps.manage.body:10|4|12');
      }
    }
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();
    click('[data-testid="cancel-add-alliance"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.assign.title');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.unassigned.title');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.saveChanges.guest');
    expect(document.body.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.next');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.body');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.shareMap.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.shareMap.guest');
    click('.map-tour-primary');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.restartTutorial.title');
    expect(document.body.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.restartTutorial.body');
    expect(document.body.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.finish');
    click('.map-tour-primary');

    expect(mapClick).not.toHaveBeenCalled();
    expect(window.location.search).toBe(originalSearch);
    expect(readTourStatus()?.status).toBe('completed');
    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="full"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.welcome.title');
  });

  it('guides through the real alliance form without filling or saving it', async () => {
    const onSave = vi.fn();
    const onOpenChange = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <InteractiveMapAllianceDialog
          open
          isEditing={false}
          tag=""
          name=""
          color="#718096"
          error={null}
          busy={false}
          onDelete={vi.fn()}
          onOpenChange={onOpenChange}
          onTagChange={vi.fn()}
          onNameChange={vi.fn()}
          onColorChange={vi.fn()}
          onSave={onSave}
          tutorialWalkthrough
        />,
      );
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    expect(document.body.querySelector('[data-tour-alliance-field="tag"]')?.className)
      .toContain('is-tour-highlighted');
    const guideNext = () => {
      const buttons = document.body.querySelectorAll<HTMLButtonElement>(
        '.personal-map-alliance-walkthrough__actions button',
      );
      const button = buttons[buttons.length - 1];
      if (!button) throw new Error('Missing Add alliance guide action');
      act(() => button.click());
    };
    guideNext();
    await flushUI();
    expect(document.body.querySelector('[data-tour-alliance-field="name"]')?.className)
      .toContain('is-tour-highlighted');
    guideNext();
    await flushUI();
    expect(document.body.querySelector('[data-tour-alliance-field="color"]')?.className)
      .toContain('is-tour-highlighted');
    guideNext();
    await flushUI();
    expect(document.body.querySelector('[data-tour-alliance-field="save"]')?.getAttribute('data-tour-highlighted'))
      .toBe('true');
    expect(onSave).not.toHaveBeenCalled();
    expect(document.body.querySelector<HTMLInputElement>(
      '[data-tour-alliance-field="tag"] input',
    )?.value).toBe('');
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).not.toBeNull();
  });

  it('waits for the assignment popup and advances after the real popup closes on Escape', async () => {
    const mapClick = vi.fn();
    await render(true, true, mapClick);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 7; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).not.toBeNull();
    click('[data-testid="cancel-add-alliance"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.skipStep');
    expect(document.querySelector('[data-testid="assignment-region-highlight"]')?.textContent)
      .toBe('active');
    click('[data-tour="map-canvas"]');
    await flushUI();
    expect(document.body.querySelector('[data-tour="assignment-popup"]')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.assign.bodyPopup');
    expect(document.querySelector('[data-testid="assignment-region-highlight"]')?.textContent)
      .toBe('inactive');

    const card = document.body.querySelector<HTMLElement>('.map-tour-card');
    act(() => card?.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    })));
    await flushUI();
    expect(document.body.querySelector('[data-tour="assignment-popup"]')).toBeNull();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.unassigned.title');
    expect(mapClick).toHaveBeenCalledOnce();
    expect(readTourStatus()).toBeNull();
  });

  it('uses the editor bridge for compact sidebar visibility and preserves user changes', async () => {
    await render(true, true, undefined, true);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 5; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('open');
    click('[data-testid="sidebar-toggle"]');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('open');
    click('[data-testid="sidebar-toggle"]');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('closed');
    click('[data-testid="cancel-add-alliance"]');
    await flushUI();
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('closed');
  });

  it('shows the no-alliance assignment explanation without waiting for a popup', async () => {
    await render(true, false);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 7; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    click('[data-testid="cancel-add-alliance"]');
    await flushUI();
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.assign.bodyNoAlliances');
    expect(document.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.next');
    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.unassigned.title');
  });

  it('omits the Add walkthrough at the alliance limit', async () => {
    await render(true, true, undefined, false, false, true, true, false);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 7; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).toBeNull();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.assign.title');
  });

  it('pauses over app dialogs and suppresses the prompt until they close', async () => {
    const dialog = document.createElement('div');
    dialog.setAttribute('role', 'dialog');
    document.body.appendChild(dialog);
    await render();
    expect(document.querySelector('.map-tour-prompt')).toBeNull();
    dialog.remove();
    await flushUI();
    expect(document.querySelector('.map-tour-prompt')).not.toBeNull();
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    expect(document.querySelector('.map-tour-card')).not.toBeNull();
    document.body.appendChild(dialog);
    await flushUI();
    expect(document.querySelector('.map-tour-card')).toBeNull();
    dialog.remove();
    await flushUI();
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.welcome.title');
  });

  it('splits saving, downloading, and sharing into three individual tutorial steps', async () => {
    await render(true, true, undefined, false, true);
    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="saveShare"]');
    await flushUI();

    expect(document.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|3');
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.saveChanges.title');
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.saveChanges.owner');
    expect(document.querySelectorAll('.map-tour-mask mask rect[fill="black"]'))
      .toHaveLength(1);

    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:2|3');
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.title');
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.body');
    expect(document.querySelectorAll('.map-tour-mask mask rect[fill="black"]'))
      .toHaveLength(1);

    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:3|3');
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.shareMap.title');
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.shareMap.owner');
    expect(document.querySelectorAll('.map-tour-mask mask rect[fill="black"]'))
      .toHaveLength(1);
  });

  it('selects the touch navigation variant', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query.includes('hover: none'),
    }));
    await render();
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();
    const body = document.querySelector('.map-tour-body')?.textContent ?? '';
    expect(body).toContain('mapTutorial.steps.navigate.bodyTouch');
  });

  it('uses Share as the download target when the header Download control is hidden', async () => {
    await render(true, true, undefined, false, false, true, false);
    click('[data-tour="tour-help"]');
    await flushUI();
    click('[data-tour-topic="saveShare"]');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();

    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.title');
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.downloadMap.bodyViaShare');
    expect(document.querySelectorAll('.map-tour-mask mask rect[fill="black"]'))
      .toHaveLength(1);
  });
});
