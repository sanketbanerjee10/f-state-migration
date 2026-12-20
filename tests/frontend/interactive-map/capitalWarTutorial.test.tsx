// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CapitalWarTutorial } from '@/components/interactive-map/tutorial/CapitalWarTutorial';
import { CapitalWarTourPicker } from '@/components/interactive-map/tutorial/CapitalWarTourPicker';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/components/interactive-map/tutorial/useTargetRect', () => ({
  useTargetRect: (hooks: readonly string[], _enabled: boolean, root?: ParentNode) => hooks.flatMap((hook) =>
    Array.from((root ?? document).querySelectorAll<HTMLElement>(`[data-tour="${hook}"]`)).map((element) => ({
      hook,
      element,
      left: 20,
      top: 20,
      right: 180,
      bottom: 120,
      width: 160,
      height: 100,
    }))),
}));

describe('Capital War tutorial', () => {
  let root: Root | null = null;
  let host: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    document
      .querySelectorAll('[data-tour-ui], [data-capital-tour-target], [data-capital-map-side]')
      .forEach((element) => element.remove());
    host?.remove();
    root = null;
    host = null;
  });

  it('switches to defence during the walkthrough and explains its region placement', async () => {
    ['map-canvas', 'map-modes'].forEach((hook) => {
      const element = document.createElement('div');
      element.dataset.tour = hook;
      element.dataset.capitalTourTarget = 'true';
      document.body.appendChild(element);
    });

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    function TutorialHarness() {
      const [activeMap, setActiveMap] = React.useState<'attack' | 'defence'>('attack');
      return (
        <CapitalWarTutorial
          activeMap={activeMap}
          open
          topic="defence"
          onClose={vi.fn()}
          onModeChange={setActiveMap}
        />
      );
    }

    act(() => root?.render(<TutorialHarness />));
    const clickPrimary = () => {
      const button = document.body.querySelector<HTMLButtonElement>('.map-tour-primary');
      expect(button).toBeTruthy();
      act(() => button?.click());
    };

    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalDefenceMode.title');
    clickPrimary();
    await act(async () => Promise.resolve());
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalDefenceRegions.title');
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalDefenceRegions.body');
  });

  it('lets users select an individual guide section from the help modal', () => {
    const onSelect = vi.fn();
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root?.render(
      <CapitalWarTourPicker open onOpenChange={vi.fn()} onSelect={onSelect} />,
    ));

    const picker = document.body.querySelector<HTMLElement>('.capital-war-tour-picker');
    expect(picker?.getAttribute('role')).toBe('dialog');
    expect(picker?.textContent).toContain('capitalMapTutorial.topics.full.title');
    const topicIds = Array.from(
      picker?.querySelectorAll<HTMLButtonElement>('[data-capital-topic]') ?? [],
    ).map((button) => button.dataset.capitalTopic);
    expect(topicIds).toEqual([
      'full',
      'maps',
      'alliances',
      'attack',
      'defence',
      'structures',
      'toolbar',
      'download',
      'navigation',
    ]);

    act(() => picker?.querySelector<HTMLButtonElement>('[data-capital-topic="download"]')?.click());
    expect(onSelect).toHaveBeenCalledWith('download');
  });

  it('covers map deletion in the toolbar section, not map setup', () => {
    ['capital-reset', 'save', 'download', 'map-delete', 'capital-map-transfer'].forEach((hook) => {
      const element = document.createElement('div');
      element.dataset.tour = hook;
      element.dataset.capitalTourTarget = 'true';
      document.body.appendChild(element);
    });

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root?.render(
      <CapitalWarTutorial
        activeMap="attack"
        open
        topic="toolbar"
        onClose={vi.fn()}
        onModeChange={vi.fn()}
      />,
    ));

    const clickPrimary = () => {
      act(() => document.body.querySelector<HTMLButtonElement>('.map-tour-primary')?.click());
    };
    clickPrimary();
    clickPrimary();
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalMapDelete.title');
    expect(document.body.querySelectorAll('.map-tour-mask mask rect')).toHaveLength(2);
  });

  it('highlights the download control in the active capital mode only', () => {
    ['attack', 'defence'].forEach((side) => {
      const container = document.createElement('div');
      container.dataset.capitalMapSide = side;
      container.hidden = side !== 'attack';
      ['capital-reset', 'save', 'download', 'map-delete', 'capital-map-transfer'].forEach((hook) => {
        const element = document.createElement('button');
        element.dataset.tour = hook;
        container.appendChild(element);
      });
      document.body.appendChild(container);
    });

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    act(() => root?.render(
      <CapitalWarTutorial
        activeMap="attack"
        open
        topic="download"
        onClose={vi.fn()}
        onModeChange={vi.fn()}
      />,
    ));

    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalDownload.title');
    expect(document.body.querySelectorAll('.map-tour-mask mask rect')).toHaveLength(2);
  });

  it('closes a sidebar that was already open when the sidebar guide ends', () => {
    const setSidebarOpen = vi.fn();
    const bridge = {
      isCompact: true,
      isSidebarOpen: true,
      setSidebarOpen,
      isAllianceAddDialogOpen: false,
      openAddAllianceDialog: vi.fn(),
    };
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);

    act(() => root?.render(
      <CapitalWarTutorial
        activeMap="attack"
        open
        topic="maps"
        bridge={bridge}
        onClose={vi.fn()}
        onModeChange={vi.fn()}
      />,
    ));
    expect(setSidebarOpen).not.toHaveBeenCalled();

    act(() => root?.render(
      <CapitalWarTutorial
        activeMap="attack"
        open
        topic="attack"
        bridge={bridge}
        onClose={vi.fn()}
        onModeChange={vi.fn()}
      />,
    ));

    expect(setSidebarOpen).toHaveBeenLastCalledWith(false);
  });

  it('follows the City Map opening order and blocks clicks on dimmed alliance controls', async () => {
    [
      'map-canvas',
      'map-zoom',
      'map-selector',
      'map-create',
      'map-rename',
      'alliance-list',
      'alliance-add',
      'map-modes',
    ].forEach((hook) => {
      const element = document.createElement('div');
      element.dataset.tour = hook;
      element.dataset.capitalTourTarget = 'true';
      document.body.appendChild(element);
    });
    const editButton = document.createElement('button');
    editButton.dataset.tour = 'alliance-edit';
    editButton.dataset.capitalTourTarget = 'true';
    const editAlliance = vi.fn();
    editButton.addEventListener('click', editAlliance);
    document.body.appendChild(editButton);

    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
    let allianceDialog: HTMLDivElement | null = null;
    const openAddAllianceDialog = vi.fn(() => {
      allianceDialog = document.createElement('div');
      allianceDialog.setAttribute('role', 'dialog');
      allianceDialog.setAttribute('aria-modal', 'true');
      allianceDialog.setAttribute('data-tour-walkthrough', 'alliance-add');
      document.body.appendChild(allianceDialog);
    });
    const bridgeOptions = {
      isCompact: true,
      isAllianceAddDialogOpen: false,
      openAddAllianceDialog,
    };
    function TutorialHarness() {
      const [sidebarOpen, setSidebarOpen] = React.useState(false);
      const bridge = {
        ...bridgeOptions,
        isSidebarOpen: sidebarOpen,
        setSidebarOpen,
      };
      return (
        <>
          <span data-testid="capital-tutorial-sidebar-state">
            {sidebarOpen ? 'open' : 'closed'}
          </span>
          <CapitalWarTutorial
            activeMap="attack"
            open
            topic="full"
            bridge={bridge}
            onClose={vi.fn()}
            onModeChange={vi.fn()}
          />
        </>
      );
    }

    act(() => root?.render(<TutorialHarness />));
    const clickPrimary = () => {
      act(() => document.body.querySelector<HTMLButtonElement>('.map-tour-primary')?.click());
    };

    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalWelcome.title');
    expect(document.body.querySelector('.map-tour-click-shield')).not.toBeNull();
    act(() => editButton.click());
    expect(editAlliance).not.toHaveBeenCalled();

    clickPrimary();
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalNavigation.title');
    clickPrimary();
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalMapManagement.title');
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 270));
    });
    clickPrimary();
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalAlliances.title');
    clickPrimary();
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalManageAlliances.title');
    clickPrimary();

    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(openAddAllianceDialog).toHaveBeenCalledOnce();
    expect(document.body.querySelector('[data-tour-walkthrough="alliance-add"]')).not.toBeNull();
    expect(document.body.querySelector('.map-tour-card')).toBeNull();
    expect(document.body.querySelector('.map-tour-click-shield')).toBeNull();

    await act(async () => {
      allianceDialog?.remove();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(document.body.textContent).toContain('capitalMapTutorial.steps.capitalAttackMode.title');
    expect(document.body.querySelector('[data-testid="capital-tutorial-sidebar-state"]')?.textContent)
      .toBe('closed');
  });
});
