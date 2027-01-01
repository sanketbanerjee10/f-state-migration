// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { getStageModeQueryValue, useStageView } from '@/hooks/use-stage-view';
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

  const renderHook = (
    availableModes: MapStageMode[],
    options?: { defaultCompare?: boolean },
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(
      <HookProbe
        modes={availableModes}
        options={options}
        onView={nextView => { view = nextView; }}
      />,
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

  it('uses stable query values for built-in modes and mode IDs for custom modes', () => {
    expect(getStageModeQueryValue({ ...modes[0], id: 'initial-uuid' })).toBe('initial');
    expect(getStageModeQueryValue({
      ...modes[1],
      id: 'offline-preset-minute-5',
    })).toBe('offline-preset-minute-5');
    expect(getStageModeQueryValue({ ...modes[2], id: 'final-uuid' })).toBe('final');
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

  it('uses the route default for compare while keeping the editor on the initial mode', () => {
    renderHook(modes, { defaultCompare: true });
    expect(view?.compare).toBe(true);
    expect(view?.selectedModeId).toBeNull();
  });

  it('ignores a compare query mode when the route defaults to the initial stage', () => {
    window.history.replaceState({}, '', '/map/city/editor?mapMode=both');
    renderHook(modes);
    expect(view?.compare).toBe(false);
    expect(view?.selectedModeId).toBe('initial');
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
  options,
  onView,
}: {
  modes: MapStageMode[];
  options?: { defaultCompare?: boolean };
  onView: (view: ReturnType<typeof useStageView>) => void;
}) {
  onView(useStageView(availableModes, options));
  return null;
}
