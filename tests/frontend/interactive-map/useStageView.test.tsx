// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { useStageView } from '@/hooks/use-stage-view';
import type { MapStageMode } from '@/lib/mapStageLogic';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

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
    name: 'Season',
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

describe('useStageView', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  let view: ReturnType<typeof useStageView> | null = null;

  const renderHook = (availableModes: MapStageMode[]) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(
      <HookProbe modes={availableModes} onView={nextView => { view = nextView; }} />,
    ));
  };

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    view = null;
    window.history.replaceState({}, '', '/');
  });

  it('switches Compare on and restores the last selected mode when it turns off', () => {
    renderHook(modes);
    expect(view?.selectedModeId).toBe('initial');
    act(() => view?.selectMode('custom'));
    expect(view?.selectedModeId).toBe('custom');
    act(() => view?.setCompare(true));
    expect(view?.compare).toBe(true);
    expect(view?.selectedModeId).toBeNull();
    act(() => view?.setCompare(false));
    expect(view?.compare).toBe(false);
    expect(view?.selectedModeId).toBe('custom');
  });

  it('falls back to the previous custom stage when the selected stage is deleted', () => {
    renderHook(modes);
    act(() => view?.selectMode('custom'));
    act(() => root?.render(
      <HookProbe
        modes={modes.filter((mode) => mode.id !== 'custom')}
        onView={nextView => { view = nextView; }}
      />,
    ));
    expect(view?.selectedModeId).toBe('initial');
  });
});

function HookProbe({
  modes: availableModes,
  onView,
}: {
  modes: MapStageMode[];
  onView: (view: ReturnType<typeof useStageView>) => void;
}) {
  onView(useStageView(availableModes));
  return null;
}
