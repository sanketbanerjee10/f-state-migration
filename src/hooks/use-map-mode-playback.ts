import { useCallback, useEffect, useRef, useState } from 'react';

const MODE_DURATION_MS = 5000;
const COMPLETED_DISPLAY_MS = 2000;

interface UseMapModePlaybackOptions {
  modeIds: string[];
  resetView: () => void;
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
      timerRef.current = window.setTimeout(advance, remainingStageDurationRef.current);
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
    nextIndexRef.current = 1;
    setPlaybackDurationMs(sequenceRef.current.length * MODE_DURATION_MS);
    remainingStageDurationRef.current = MODE_DURATION_MS;
    stageStartedAtRef.current = Date.now();
    callbacksRef.current.resetView();
    callbacksRef.current.selectMode(sequenceRef.current[0]);
    isPlayingRef.current = true;
    isPausedRef.current = false;
    setIsPlaying(true);
    setIsPaused(false);
    timerRef.current = window.setTimeout(advance, MODE_DURATION_MS);
  }, [advance, clearCompletionTimer, isCompleted, modeIds]);

  useEffect(() => () => {
    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    if (completionTimerRef.current !== null) window.clearTimeout(completionTimerRef.current);
  }, []);

  return { isPlaying, isPaused, isCompleted, playbackDurationMs, stop, toggle };
}
