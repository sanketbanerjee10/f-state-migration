import { useCallback, useEffect, useRef, useState } from 'react';
import { neighborAfterDelete, type MapStageMode } from '@/lib/mapStageLogic';

const MAP_MODE_QUERY_PARAM = 'mapMode';

export function getStageModeQueryValue(mode: MapStageMode): string {
  return mode.kind === 'initial' || mode.kind === 'final' ? mode.kind : mode.id;
}

function getInitialSelection(
  modes: MapStageMode[],
  defaultCompare: boolean,
): { selectedModeId: string | null; compare: boolean } {
  const requestedMode = new URLSearchParams(window.location.search).get(MAP_MODE_QUERY_PARAM);
  if (defaultCompare && (requestedMode === 'both' || requestedMode === 'compare')) {
    return { selectedModeId: null, compare: true };
  }
  if (requestedMode === 'both' || requestedMode === 'compare') {
    const initialMode = modes.find((mode) => mode.kind === 'initial') ?? modes[0];
    return { selectedModeId: initialMode?.id ?? null, compare: false };
  }
  const requestedById = modes.find((mode) => mode.id === requestedMode);
  const requestedByKind = modes.find((mode) => mode.kind === requestedMode);
  const initialMode = modes.find((mode) => mode.kind === 'initial') ?? modes[0];
  if (!requestedMode && defaultCompare) {
    return { selectedModeId: null, compare: true };
  }
  return {
    selectedModeId: requestedById?.id ?? requestedByKind?.id ?? initialMode?.id ?? null,
    compare: false,
  };
}

export interface StageViewState {
  selectedModeId: string | null;
  compare: boolean;
  selectMode: (modeId: string) => void;
  setCompare: (compare: boolean) => void;
}

export function useStageView(
  modes: MapStageMode[],
  { defaultCompare = false }: { defaultCompare?: boolean } = {},
): StageViewState {
  const [initialSelection] = useState(() => getInitialSelection(modes, defaultCompare));
  const [selectedModeId, setSelectedModeId] = useState<string | null>(initialSelection.selectedModeId);
  const [compare, setCompareState] = useState(initialSelection.compare);
  const lastSelectedModeIdRef = useRef(
    initialSelection.selectedModeId ?? modes.find((mode) => mode.kind === 'initial')?.id ?? null,
  );
  const pendingSelectionIdRef = useRef<string | null>(null);
  const previousModesRef = useRef(modes);

  const selectMode = useCallback((modeId: string) => {
    if (!modeId) return;
    lastSelectedModeIdRef.current = modeId;
    pendingSelectionIdRef.current = modes.some((mode) => mode.id === modeId) ? null : modeId;
    setSelectedModeId(modeId);
    setCompareState(false);
  }, [modes]);

  const setCompare = useCallback((nextCompare: boolean) => {
    if (nextCompare) {
      if (selectedModeId) lastSelectedModeIdRef.current = selectedModeId;
      pendingSelectionIdRef.current = null;
      setSelectedModeId(null);
      setCompareState(true);
      return;
    }

    const restoredModeId = modes.some((mode) => mode.id === lastSelectedModeIdRef.current)
      ? lastSelectedModeIdRef.current
      : modes.find((mode) => mode.kind === 'initial')?.id ?? modes[0]?.id ?? null;
    lastSelectedModeIdRef.current = restoredModeId;
    pendingSelectionIdRef.current = null;
    setSelectedModeId(restoredModeId);
    setCompareState(false);
  }, [modes, selectedModeId]);

  useEffect(() => {
    const previousModes = previousModesRef.current;
    const currentIds = new Set(modes.map((mode) => mode.id));

    if (pendingSelectionIdRef.current) {
      if (currentIds.has(pendingSelectionIdRef.current)) {
        pendingSelectionIdRef.current = null;
      } else {
        previousModesRef.current = modes;
        return;
      }
    }

    if (selectedModeId && !currentIds.has(selectedModeId)) {
      const neighborId = neighborAfterDelete(previousModes, selectedModeId);
      const previousSelection = previousModes.find((mode) => mode.id === selectedModeId);
      const sameKindMode = previousSelection
        ? modes.find((mode) => mode.kind === previousSelection.kind)
        : undefined;
      const fallbackId = sameKindMode?.id ?? (currentIds.has(neighborId)
        ? neighborId
        : modes.find((mode) => mode.kind === 'initial')?.id ?? modes[0]?.id ?? null);
      lastSelectedModeIdRef.current = fallbackId;
      setSelectedModeId(fallbackId);
      setCompareState(false);
    }

    if (lastSelectedModeIdRef.current && !currentIds.has(lastSelectedModeIdRef.current)) {
      const neighborId = neighborAfterDelete(previousModes, lastSelectedModeIdRef.current);
      lastSelectedModeIdRef.current = currentIds.has(neighborId)
        ? neighborId
        : modes.find((mode) => mode.kind === 'initial')?.id ?? modes[0]?.id ?? null;
    }

    previousModesRef.current = modes;
  }, [modes, selectedModeId]);

  return { selectedModeId: compare ? null : selectedModeId, compare, selectMode, setCompare };
}
