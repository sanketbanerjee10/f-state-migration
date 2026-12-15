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
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: 'en' } }),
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
  });

  it('shows ordered stages and switches to an Initial/Final-only Compare view', () => {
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

    const tabs = [...container.querySelectorAll('[role="tab"]')];
    expect(tabs.map((tab) => tab.textContent?.trim())).toEqual(['Initial', 'Spring', 'Final']);
    expect(container.querySelector('.map-stage-add')).toBeNull();
    expect(container.querySelector('.map-stage-options')).toBeNull();

    const compare = container.querySelector<HTMLButtonElement>('[role="switch"]');
    expect(compare).not.toBeNull();
    act(() => compare?.click());
    expect(onCompareChange).toHaveBeenCalledWith(true);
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

    act(() => container?.querySelector<HTMLButtonElement>('.map-stage-add')?.click());
    expect(onOpenModeEditor).toHaveBeenCalledWith();

    const customTab = container.querySelectorAll<HTMLButtonElement>('.map-stage-tab')[1];
    act(() => customTab?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    expect(onOpenModeEditor).toHaveBeenLastCalledWith('custom');

    expect(container.querySelector('.map-stage-options')).toBeNull();
    const customEditButton = container.querySelector<HTMLButtonElement>('.map-stage-edit');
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

    const editButton = container.querySelector<HTMLButtonElement>('.map-stage-edit');
    expect(editButton).not.toBeNull();
    expect(editButton?.getAttribute('title')).toBe('personalMap.stageControl.editStage');
    expect(container.querySelector('.map-stage-options')).toBeNull();

    act(() => editButton?.click());
    expect(onOpenModeEditor).toHaveBeenCalledWith('initial', false);
  });
});
