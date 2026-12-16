import type { TourMode, TourStepId } from './tourSteps';

export interface TourContext {
  mode: TourMode;
  isCompact: boolean;
  isTouch: boolean;
  isMobile: boolean;
  hasAlliances: boolean;
}

export type TourVariant =
  | 'desktop'
  | 'touch'
  | 'mobile'
  | 'empty'
  | 'noAlliances'
  | 'guest'
  | 'owner';

export function resolveTourMode(isAuthenticated: boolean): TourMode {
  return isAuthenticated ? 'editor-owner' : 'editor-guest';
}

export function isTouchInput(
  matchMedia: (query: string) => Pick<MediaQueryList, 'matches'> = (query) =>
    window.matchMedia(query),
): boolean {
  return matchMedia('(hover: none), (pointer: coarse)').matches;
}

export function resolveTourVariant(
  stepId: TourStepId,
  context: TourContext,
): TourVariant | undefined {
  if (stepId === 'navigate') return context.isTouch ? 'touch' : 'desktop';
  if (
    stepId === 'stageList'
    || stepId === 'stageDetails'
    || stepId === 'stageCompare'
    || stepId === 'stageAdd'
  ) return context.isMobile ? 'mobile' : 'desktop';
  if (stepId === 'alliances' && !context.hasAlliances) return 'empty';
  if (stepId === 'assign' && !context.hasAlliances) return 'noAlliances';
  if (
    stepId === 'saveChanges'
    || stepId === 'downloadMap'
    || stepId === 'shareMap'
  ) return context.mode === 'editor-owner' ? 'owner' : 'guest';
  return undefined;
}
