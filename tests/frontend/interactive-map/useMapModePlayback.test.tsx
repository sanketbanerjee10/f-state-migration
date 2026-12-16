// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PLAYBACK_ZOOM_DURATION_MS,
  useMapModePlayback,
} from '@/hooks/use-map-mode-playback';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('useMapModePlayback', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  let playback: ReturnType<typeof useMapModePlayback> | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
    playback = null;
    vi.useRealTimers();
  });

  const renderHook = (
    resetView: () => void,
    selectMode: (modeId: string) => void,
    setCompare: (compare: boolean) => void,
    modeIds = ['initial', 'custom', 'final'],
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(
      <HookProbe
        resetView={resetView}
        selectMode={selectMode}
        setCompare={setCompare}
        modeIds={modeIds}
        onPlayback={(value) => { playback = value; }}
      />,
    ));
  };

  it('resets the view, presents each mode for five seconds, then enables Compare', () => {
    vi.useFakeTimers();
    const resetView = vi.fn().mockReturnValue(true);
    const selectMode = vi.fn();
    const setCompare = vi.fn();
    renderHook(resetView, selectMode, setCompare);

    act(() => playback?.toggle());
    expect(resetView).toHaveBeenCalledOnce();
    expect(selectMode).not.toHaveBeenCalled();
    expect(playback?.isPlaying).toBe(true);
    expect(playback?.playbackDurationMs).toBe(16_000);

    act(() => vi.advanceTimersByTime(PLAYBACK_ZOOM_DURATION_MS - 1));
    expect(selectMode).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(1));
    expect(selectMode).toHaveBeenNthCalledWith(1, 'initial');

    act(() => vi.advanceTimersByTime(4999));
    expect(selectMode).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1));
    expect(selectMode).toHaveBeenNthCalledWith(2, 'custom');
    act(() => vi.advanceTimersByTime(5000));
    expect(selectMode).toHaveBeenNthCalledWith(3, 'final');
    expect(setCompare).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(5000));
    expect(setCompare).toHaveBeenCalledWith(true);
    expect(playback?.isPlaying).toBe(false);
    expect(playback?.isCompleted).toBe(true);

    act(() => vi.advanceTimersByTime(1999));
    expect(playback?.isCompleted).toBe(true);
    act(() => vi.advanceTimersByTime(1));
    expect(playback?.isCompleted).toBe(false);
    expect(playback?.playbackDurationMs).toBe(0);
    expect(selectMode).toHaveBeenCalledTimes(3);
  });

  it('uses one five-second half-fill per stage before completing on Compare', () => {
    vi.useFakeTimers();
    const selectMode = vi.fn();
    const setCompare = vi.fn();
    renderHook(vi.fn(), selectMode, setCompare, ['initial', 'final']);

    act(() => playback?.toggle());
    expect(playback?.playbackDurationMs).toBe(10_000);

    act(() => vi.advanceTimersByTime(4999));
    expect(selectMode).toHaveBeenCalledOnce();
    expect(setCompare).not.toHaveBeenCalled();

    act(() => vi.advanceTimersByTime(1));
    expect(selectMode).toHaveBeenNthCalledWith(2, 'final');
    expect(setCompare).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(5000));
    expect(setCompare).toHaveBeenCalledWith(true);
    expect(playback?.isCompleted).toBe(true);
  });

  it('pauses and resumes playback without losing the current stage time', () => {
    vi.useFakeTimers();
    const selectMode = vi.fn();
    const setCompare = vi.fn();
    renderHook(vi.fn(), selectMode, setCompare);

    act(() => playback?.toggle());
    act(() => vi.advanceTimersByTime(2000));
    act(() => playback?.toggle());
    expect(playback?.isPlaying).toBe(false);
    expect(playback?.isPaused).toBe(true);

    act(() => vi.advanceTimersByTime(10000));
    expect(selectMode).toHaveBeenCalledOnce();
    expect(setCompare).not.toHaveBeenCalled();

    act(() => playback?.toggle());
    expect(playback?.isPlaying).toBe(true);
    expect(playback?.isPaused).toBe(false);
    act(() => vi.advanceTimersByTime(2999));
    expect(selectMode).toHaveBeenCalledOnce();
    act(() => vi.advanceTimersByTime(1));
    expect(selectMode).toHaveBeenNthCalledWith(2, 'custom');
    act(() => vi.advanceTimersByTime(5000));
    expect(selectMode).toHaveBeenNthCalledWith(3, 'final');
    act(() => vi.advanceTimersByTime(5000));
    expect(setCompare).toHaveBeenCalledWith(true);

    expect(playback?.isPlaying).toBe(false);
    expect(playback?.isPaused).toBe(false);
    expect(playback?.isCompleted).toBe(true);
    expect(playback?.playbackDurationMs).toBe(15000);
  });
});

function HookProbe({
  resetView,
  selectMode,
  setCompare,
  modeIds,
  onPlayback,
}: {
  resetView: () => void;
  selectMode: (modeId: string) => void;
  setCompare: (compare: boolean) => void;
  modeIds: string[];
  onPlayback: (playback: ReturnType<typeof useMapModePlayback>) => void;
}) {
  const value = useMapModePlayback({
    modeIds,
    resetView,
    selectMode,
    setCompare,
  });
  onPlayback(value);
  return null;
}
