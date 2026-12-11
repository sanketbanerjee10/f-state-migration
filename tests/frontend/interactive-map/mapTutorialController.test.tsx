// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useTourController } from '@/components/interactive-map/tutorial/useTourController';
import { TOUR_STORAGE_KEY, readTourStatus } from '@/components/interactive-map/tutorial/tourStorage';
import type { PersonalMapTutorialBridge } from '@/components/interactive-map/InteractiveMapEditor';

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
  isCompact?: boolean;
  isAuthenticated?: boolean;
  showSave?: boolean;
  onCanvasClick?: () => void;
}

function TourHarness({
  ready = true,
  hasAlliances = true,
  isCompact = false,
  isAuthenticated = false,
  showSave = true,
  onCanvasClick,
}: HarnessProps) {
  const [popupOpen, setPopupOpen] = React.useState(false);
  const [sidebarOpen, setSidebarOpen] = React.useState(false);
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
  };
  const tour = useTourController({
    isAuthenticated,
    hasAlliances,
    editorReady: ready,
    bridge,
  });

  return (
    <>
      <button type="button" data-tour="tour-help" onClick={tour.startTour}>Help</button>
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
      <section data-tour="alliance-list" />
      <div data-tour="unassigned-levels"><button>Level</button></div>
      <button data-tour="alliance-add">Add</button>
      <button data-tour="alliance-edit">Edit</button>
      {showSave && <button data-tour="save">Save</button>}
      <button data-tour="download">Download</button>
      <button data-tour="share">Share</button>
      {popupOpen && (
        <div role="dialog" data-tour="assignment-popup" data-tour-nonblocking="true">
          <button type="button" onClick={() => setPopupOpen(false)}>Unassigned</button>
        </div>
      )}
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
  ) {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    await act(async () => {
      root?.render(
        <TourHarness
          ready={ready}
          hasAlliances={hasAlliances}
          onCanvasClick={onCanvasClick}
          isCompact={isCompact}
          isAuthenticated={isAuthenticated}
          showSave={showSave}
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
    click('[data-tour="tour-help"]');
    await flushUI();
    expect(document.body.querySelector('.map-tour-card')).not.toBeNull();
    expect(readTourStatus()?.status).toBe('dismissed');
  });

  it('completes the tour without dispatching map clicks or changing the URL', async () => {
    const mapClick = vi.fn();
    const originalSearch = window.location.search;
    await render(true, true, mapClick);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();

    expect(document.body.querySelector('.map-tour-progress')?.textContent)
      .toBe('mapTutorial.controls.progress:1|8');
    const expectedTitles = [
      'mapTutorial.steps.navigate.title',
      'mapTutorial.steps.modes.title',
      'mapTutorial.steps.alliances.title',
      'mapTutorial.steps.assign.title',
      'mapTutorial.steps.unassigned.title',
      'mapTutorial.steps.manage.title',
      'mapTutorial.steps.saveShare.title',
    ];
    for (const title of expectedTitles) {
      click('.map-tour-primary');
      await flushUI();
      expect(document.body.querySelector('.map-tour-card')?.textContent).toContain(title);
      if (title === 'mapTutorial.steps.manage.title') {
        expect(document.body.querySelector('.map-tour-body')?.textContent)
          .toContain('mapTutorial.steps.manage.body:10|4|12');
      }
      if (title === 'mapTutorial.steps.saveShare.title') {
        expect(document.body.querySelector('.map-tour-body')?.textContent)
          .toContain('mapTutorial.steps.saveShare.saveGuest');
      }
    }
    expect(document.body.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.finish');
    click('.map-tour-primary');

    expect(mapClick).not.toHaveBeenCalled();
    expect(window.location.search).toBe(originalSearch);
    expect(readTourStatus()?.status).toBe('completed');
  });

  it('waits for the assignment popup and advances after the real popup closes on Escape', async () => {
    const mapClick = vi.fn();
    await render(true, true, mapClick);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 4; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.body.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.skipStep');
    click('[data-tour="map-canvas"]');
    await flushUI();
    expect(document.body.querySelector('[data-tour="assignment-popup"]')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.assign.bodyPopup');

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
    for (let index = 0; index < 3; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('open');
    click('[data-testid="sidebar-toggle"]');
    await flushUI();
    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('[data-testid="sidebar-state"]')?.textContent).toBe('closed');
  });

  it('shows the no-alliance assignment explanation without waiting for a popup', async () => {
    await render(true, false);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 4; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    expect(document.querySelector('.map-tour-body')?.textContent)
      .toContain('mapTutorial.steps.assign.bodyNoAlliances');
    expect(document.querySelector('.map-tour-primary')?.textContent)
      .toBe('mapTutorial.controls.next');
    click('.map-tour-primary');
    await flushUI();
    expect(document.querySelector('.map-tour-card')?.textContent)
      .toContain('mapTutorial.steps.unassigned.title');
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

  it('uses owner copy and omits the Save paragraph when no Save control is rendered', async () => {
    await render(true, true, undefined, false, true, false);
    click('.map-tour-prompt .map-tour-primary');
    await flushUI();
    for (let index = 0; index < 7; index += 1) {
      click('.map-tour-primary');
      await flushUI();
    }
    const body = document.querySelector('.map-tour-body')?.textContent ?? '';
    expect(body).toContain('mapTutorial.steps.saveShare.shareOwner');
    expect(body).not.toContain('mapTutorial.steps.saveShare.saveOwner');
  });
});
