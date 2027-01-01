// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MapStageControl } from '@/components/interactive-map/MapStageControl';
import type { MapStageMode } from '@/lib/mapStageLogic';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string) => ({
      'pages.leadership.map.assignmentModes.startName': 'Start',
      'pages.leadership.map.assignmentModes.endName': 'End',
    }[key] ?? key),
    i18n: { language: 'en' },
  }),
}));

const modes: MapStageMode[] = [
  {
    id: 'initial',
    kind: 'initial',
    name: 'Initial',
    patternId: 'pattern-01',
    startDate: null,
    endDate: null,
    order: 0,
  },
  {
    id: 'custom',
    kind: 'custom',
    name: 'Spring',
    patternId: 'pattern-03',
    startDate: null,
    endDate: null,
    order: 1,
  },
  {
    id: 'final',
    kind: 'final',
    name: 'Final',
    patternId: 'pattern-02',
    startDate: null,
    endDate: null,
    order: 2,
  },
];

describe('MapStageControl', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    vi.unstubAllGlobals();
  });

  it('shows the compare icon in the mobile selector when Compare is active', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare
          canManage
          actions={{
            reorderModes: vi.fn().mockResolvedValue(undefined),
            deleteMode: vi.fn().mockResolvedValue(undefined),
          }}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.map-stage-mobile-trigger .lucide-arrow-left-right')).not.toBeNull();
    expect(container.querySelector('.map-stage-mobile-trigger .map-stage-pattern-dot')).toBeNull();
    expect(container.querySelector('[data-tour="map-stage-add"]')?.textContent)
      .toBe('personalMap.stageControl.compare');
    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(container.querySelector('.map-stage-sheet .map-stage-switch-thumb')).toBeNull();
    const comparePatterns = [...container.querySelectorAll('.map-stage-compare-legend .map-stage-pattern-dot')];
    expect(comparePatterns.map((pattern) => pattern.getAttribute('aria-label'))).toEqual([
      'personalMap.stageControl.initialPattern',
      'personalMap.stageControl.finalPattern',
    ]);
    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare={false}
          canManage
          actions={{
            reorderModes: vi.fn().mockResolvedValue(undefined),
            deleteMode: vi.fn().mockResolvedValue(undefined),
          }}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });
    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    const selectedRow = document.body.querySelector('.map-stage-mobile-row.is-selected');
    expect(selectedRow).not.toBeNull();
    expect(selectedRow?.textContent).toContain('Spring');
    expect(selectedRow?.querySelector('.map-stage-edit')).not.toBeNull();
    const stageRows = [...document.body.querySelectorAll('.map-stage-mobile-row')];
    expect(stageRows.map((row) =>
      row.querySelector<HTMLButtonElement>('.map-stage-drag-handle')?.disabled))
      .toEqual([true, false, true]);
  });

  it('shows mode descriptions in the stage picker and selected-mode tooltip', () => {
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare={false}
          canManage={false}
          modeDescriptions={{ Spring: 'Canyon Captain 1 · +50% building capture speed' }}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    const trigger = container.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger');
    expect(trigger?.title).toBe('Spring: Canyon Captain 1 · +50% building capture speed');
    act(() => trigger?.click());
    expect(document.body.querySelector('.map-stage-mobile-list')?.classList.contains('has-descriptions'))
      .toBe(true);
    expect(document.body.querySelector('.map-stage-mobile-row.has-description .map-stage-tab-description')
      ?.textContent).toBe('Canyon Captain 1 · +50% building capture speed');
  });

  it('uses the modal stage selector on desktop and switches to an Initial/Final-only Compare view', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const onSelectMode = vi.fn();
    const onCompareChange = vi.fn();

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare={false}
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={onSelectMode}
          onCompareChange={onCompareChange}
        />,
      );
    });

    expect(container.querySelector('.map-stage-pill')).toBeNull();
    expect(container.querySelector('[role="tab"]')).toBeNull();
    expect(container.querySelector('.map-stage-mobile-trigger')?.textContent).toContain('Spring');
    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());

    const rows = [...document.body.querySelectorAll('[role="radio"]')];
    expect(rows.map((row) => row.textContent?.trim())).toEqual(['Start', 'Spring', 'End']);
    const compare = document.body.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(compare).not.toBeNull();
    expect(container.querySelector('[data-tour="map-stage-list"]')).not.toBeNull();
    expect(container.querySelector('.map-stage-mobile-trigger')?.getAttribute('data-tour'))
      .toBe('map-stage-compare');
    expect(document.body.querySelector('.map-stage-sheet[role="dialog"]')).not.toBeNull();
    act(() => compare?.click());
    expect(onCompareChange).toHaveBeenCalledWith(true);

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={onSelectMode}
          onCompareChange={onCompareChange}
        />,
      );
    });
    expect(document.body.querySelector('.map-stage-compare .map-stage-switch-thumb')).toBeNull();
  });

  it('can hide stage patterns and Compare and use a map-specific dialog title', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare={false}
          canManage={false}
          showPatterns={false}
          showCompare={false}
          dialogTitle="Canyon Events"
          modeLabels={{ Spring: 'Spring translated' }}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.map-stage-mobile-trigger')?.textContent)
      .toContain('Spring translated');
    expect(container.querySelector('.map-stage-mobile-trigger .map-stage-pattern-dot')).toBeNull();
    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(document.body.querySelector('.map-stage-sheet-title')?.textContent)
      .toBe('Canyon Events');
    expect(document.body.querySelectorAll('.map-stage-pattern-dot')).toHaveLength(0);
    expect(document.body.querySelector('.map-stage-footer [role="switch"]')).toBeNull();
  });

  it('navigates adjacent stages and hides navigation at the list endpoints', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const onSelectMode = vi.fn();
    const onCompareChange = vi.fn();

    const renderSelector = (selectedModeId: string) => (
      <MapStageControl
        modes={modes}
        selectedModeId={selectedModeId}
        compare={false}
        canManage={false}
        onOpenModeEditor={vi.fn()}
        onSelectMode={onSelectMode}
        onCompareChange={onCompareChange}
      />
    );

    act(() => root?.render(renderSelector('custom')));
    const previous = container.querySelector<HTMLButtonElement>(
      '[data-stage-navigation="previous"]',
    );
    const next = container.querySelector<HTMLButtonElement>(
      '[data-stage-navigation="next"]',
    );
    expect(previous).not.toBeNull();
    expect(next).not.toBeNull();
    act(() => previous?.click());
    expect(onSelectMode).toHaveBeenLastCalledWith('initial');

    act(() => root?.render(renderSelector('initial')));
    expect(container.querySelector('[data-stage-navigation="previous"]')).toBeNull();
    const nextFromFirst = container.querySelector<HTMLButtonElement>(
      '[data-stage-navigation="next"]',
    );
    act(() => nextFromFirst?.click());
    expect(onSelectMode).toHaveBeenLastCalledWith('custom');

    act(() => root?.render(renderSelector('final')));
    expect(container.querySelector('[data-stage-navigation="next"]')).toBeNull();
    expect(container.querySelector('[data-stage-navigation="previous"]')).not.toBeNull();
  });

  it('shows edited names for built-in stages instead of their translated defaults', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const renamedModes = modes.map((mode) => ({
      ...mode,
      name: mode.kind === 'initial'
        ? 'Opening'
        : mode.kind === 'final'
          ? 'Closing'
          : mode.name,
    }));

    act(() => {
      root?.render(
        <MapStageControl
          modes={renamedModes}
          selectedModeId="custom"
          compare={false}
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    const stages = [...document.body.querySelectorAll('.map-stage-mobile-option')];
    expect(stages.map((stage) => stage.textContent?.trim())).toEqual(['Opening', 'Spring', 'Closing']);
  });

  it('keeps stage date ranges visible regardless of selection on desktop and mobile', () => {
    const datedModes = modes.map((mode) => mode.id === 'custom'
      ? { ...mode, startDate: '2030-03-01', endDate: '2030-03-10' }
      : mode);
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <MapStageControl
          modes={datedModes}
          selectedModeId="initial"
          compare={false}
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(document.body.querySelector('.map-stage-mobile-row .map-stage-tab-date')?.textContent)
      .toBe('Mar 1 - Mar 10');
    act(() => {
      root?.render(
        <MapStageControl
          modes={datedModes}
          selectedModeId="final"
          compare={false}
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });
    expect(document.body.querySelector('.map-stage-mobile-row .map-stage-tab-date')?.textContent)
      .toBe('Mar 1 - Mar 10');

    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })));
    act(() => root?.unmount());
    container.remove();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <MapStageControl
          modes={datedModes}
          selectedModeId="initial"
          compare={false}
          canManage={false}
          onOpenModeEditor={vi.fn()}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });
    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(document.body.querySelector('.map-stage-mobile-row .map-stage-tab-date')?.textContent)
      .toBe('Mar 1 - Mar 10');
  });

  it('routes add and edit actions to the existing mode editor', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const onOpenModeEditor = vi.fn();

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="custom"
          compare={false}
          canManage
          actions={{
            reorderModes: vi.fn().mockResolvedValue(undefined),
            deleteMode: vi.fn().mockResolvedValue(undefined),
          }}
          onOpenModeEditor={onOpenModeEditor}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(container.querySelector('[data-tour="map-stage-add"]')).not.toBeNull();
    act(() => document.body.querySelector<HTMLButtonElement>('.map-stage-add-row')?.click());
    expect(onOpenModeEditor).toHaveBeenCalledWith();

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    expect(document.body.querySelector('.map-stage-options')).toBeNull();
    const customEditButton = document.body.querySelector<HTMLButtonElement>(
      '.map-stage-mobile-row.is-selected .map-stage-edit',
    );
    expect(customEditButton).not.toBeNull();
    act(() => customEditButton?.click());
    expect(onOpenModeEditor).toHaveBeenLastCalledWith('custom', false);
  });

  it('uses a direct edit icon for Initial and Final stages', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    const onOpenModeEditor = vi.fn();

    act(() => {
      root?.render(
        <MapStageControl
          modes={modes}
          selectedModeId="initial"
          compare={false}
          canManage
          actions={{
            reorderModes: vi.fn().mockResolvedValue(undefined),
            deleteMode: vi.fn().mockResolvedValue(undefined),
          }}
          onOpenModeEditor={onOpenModeEditor}
          onSelectMode={vi.fn()}
          onCompareChange={vi.fn()}
        />,
      );
    });

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-mobile-trigger')?.click());
    const editButton = document.body.querySelector<HTMLButtonElement>(
      '.map-stage-mobile-row.is-selected .map-stage-edit',
    );
    expect(editButton).not.toBeNull();
    expect(editButton?.getAttribute('title')).toBe('personalMap.stageControl.editStage');
    expect(document.body.querySelector('.map-stage-options')).toBeNull();

    act(() => editButton?.click());
    expect(onOpenModeEditor).toHaveBeenCalledWith('initial', false);
  });
});
