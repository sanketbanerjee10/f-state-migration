import { useCallback, useEffect, useRef, useState } from 'react';

const MODE_DURATION_MS = 5000;
const COMPLETED_DISPLAY_MS = 2000;
export const PLAYBACK_ZOOM_DURATION_MS = 1000;

interface UseMapModePlaybackOptions {
  modeIds: string[];
  resetView: () => boolean | void;
  selectMode: (modeId: string) => void;
  setCompare: (compare: boolean) => void;
}

export function useMapModePlayback({
  modeIds,
  resetView,
  selectMode,
  setCompare,
}: UseMapModePlaybackOptions) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [isCompleted, setIsCompleted] = useState(false);
  const [playbackDurationMs, setPlaybackDurationMs] = useState(0);
  const isPlayingRef = useRef(false);
  const isPausedRef = useRef(false);
  const timerRef = useRef<number | null>(null);
  const completionTimerRef = useRef<number | null>(null);
  const stageStartedAtRef = useRef(0);
  const remainingStageDurationRef = useRef(MODE_DURATION_MS);
  const sequenceRef = useRef<string[]>([]);
  const nextIndexRef = useRef(0);
  const isZoomingOutRef = useRef(false);
  const callbacksRef = useRef({ resetView, selectMode, setCompare });
  callbacksRef.current = { resetView, selectMode, setCompare };

  const advance = useCallback(() => {
    timerRef.current = null;
    if (nextIndexRef.current >= sequenceRef.current.length) {
      callbacksRef.current.setCompare(true);
      isPlayingRef.current = false;
      isPausedRef.current = false;
      setIsPlaying(false);
      setIsPaused(false);
      setIsCompleted(true);
      isZoomingOutRef.current = false;
      completionTimerRef.current = window.setTimeout(() => {
        completionTimerRef.current = null;
        setIsCompleted(false);
        setPlaybackDurationMs(0);
      }, COMPLETED_DISPLAY_MS);
      return;
    }

    callbacksRef.current.selectMode(sequenceRef.current[nextIndexRef.current]);
    nextIndexRef.current += 1;
    remainingStageDurationRef.current = MODE_DURATION_MS;
    stageStartedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(advance, MODE_DURATION_MS);
  }, []);

  const startFirstMode = useCallback(() => {
    isZoomingOutRef.current = false;
    callbacksRef.current.selectMode(sequenceRef.current[0]);
    nextIndexRef.current = 1;
    remainingStageDurationRef.current = MODE_DURATION_MS;
    stageStartedAtRef.current = Date.now();
    timerRef.current = window.setTimeout(advance, MODE_DURATION_MS);
  }, [advance]);

  const clearCompletionTimer = useCallback(() => {
    if (completionTimerRef.current !== null) {
      window.clearTimeout(completionTimerRef.current);
      completionTimerRef.current = null;
    }
  }, []);

  const stop = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    clearCompletionTimer();
    isPlayingRef.current = false;
    isPausedRef.current = false;
    isZoomingOutRef.current = false;
    setIsPlaying(false);
    setIsPaused(false);
    setIsCompleted(false);
    setPlaybackDurationMs(0);
  }, [clearCompletionTimer]);

  const toggle = useCallback(() => {
    if (isPlayingRef.current) {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      remainingStageDurationRef.current = Math.max(
        0,
        remainingStageDurationRef.current - (Date.now() - stageStartedAtRef.current),
      );
      isPlayingRef.current = false;
      isPausedRef.current = true;
      setIsPlaying(false);
      setIsPaused(true);
      return;
    }
    if (isPausedRef.current) {
      isPlayingRef.current = true;
      isPausedRef.current = false;
      setIsPlaying(true);
      setIsPaused(false);
      stageStartedAtRef.current = Date.now();
      timerRef.current = window.setTimeout(
        isZoomingOutRef.current ? startFirstMode : advance,
        remainingStageDurationRef.current,
      );
      return;
    }
    if (isCompleted) {
      clearCompletionTimer();
      setIsCompleted(false);
      setPlaybackDurationMs(0);
      return;
    }
    if (modeIds.length === 0) return;

    sequenceRef.current = [...modeIds];
    const shouldWaitForZoom = callbacksRef.current.resetView() === true;
    isZoomingOutRef.current = shouldWaitForZoom;
    setPlaybackDurationMs(
      sequenceRef.current.length * MODE_DURATION_MS
      + (shouldWaitForZoom ? PLAYBACK_ZOOM_DURATION_MS : 0),
    );
    remainingStageDurationRef.current = shouldWaitForZoom
      ? PLAYBACK_ZOOM_DURATION_MS
      : MODE_DURATION_MS;
    stageStartedAtRef.current = Date.now();
    isPlayingRef.current = true;
    isPausedRef.current = false;
    setIsPlaying(true);
    setIsPaused(false);
    if (shouldWaitForZoom) {
      timerRef.current = window.setTimeout(startFirstMode, PLAYBACK_ZOOM_DURATION_MS);
    } else {
      startFirstMode();
    }
  }, [advance, clearCompletionTimer, isCompleted, modeIds, startFirstMode]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (completionTimerRef.current !== null) window.clearTimeout(completionTimerRef.current);
  }, []);

  return { isPlaying, isPaused, isCompleted, playbackDurationMs, stop, toggle };
}
