import type { TourTargetHook } from './tourTargets';

export type TourMode = 'editor-guest' | 'editor-owner' | 'viewer';

export type TourStepId =
  | 'welcome'
  | 'navigate'
  | 'modes'
  | 'alliances'
  | 'assign'
  | 'unassigned'
  | 'manage'
  | 'saveShare';

export type TourPlacement = 'top' | 'bottom' | 'left' | 'right' | 'auto' | 'inside';

export interface TourTargetRef {
  hook: TourTargetHook;
  optional?: boolean;
}

export interface TourStepDef {
  id: TourStepId;
  modes: readonly TourMode[];
  targets: readonly TourTargetRef[];
  placement: TourPlacement;
  needsSidebarOnCompact?: boolean;
  gate?: { waitFor: TourTargetHook };
}

const EDITOR_MODES: readonly TourMode[] = ['editor-guest', 'editor-owner'];

export const TOUR_STEPS: readonly TourStepDef[] = [
  { id: 'welcome', modes: EDITOR_MODES, targets: [{ hook: 'map-canvas' }], placement: 'inside' },
  {
    id: 'navigate',
    modes: EDITOR_MODES,
    targets: [{ hook: 'map-canvas' }, { hook: 'map-zoom', optional: true }],
    placement: 'inside',
  },
  { id: 'modes', modes: EDITOR_MODES, targets: [{ hook: 'map-modes' }], placement: 'auto' },
  {
    id: 'alliances',
    modes: EDITOR_MODES,
    targets: [{ hook: 'alliance-list' }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  {
    id: 'assign',
    modes: EDITOR_MODES,
    targets: [{ hook: 'map-canvas' }],
    placement: 'inside',
    gate: { waitFor: 'assignment-popup' },
  },
  {
    id: 'unassigned',
    modes: EDITOR_MODES,
    targets: [{ hook: 'unassigned-levels' }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  {
    id: 'manage',
    modes: EDITOR_MODES,
    targets: [{ hook: 'alliance-add' }, { hook: 'alliance-edit', optional: true }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  {
    id: 'saveShare',
    modes: EDITOR_MODES,
    targets: [
      { hook: 'download' },
      { hook: 'share' },
      { hook: 'save', optional: true },
    ],
    placement: 'auto',
  },
];

export function getTourStepsForMode(mode: TourMode): TourStepDef[] {
  return TOUR_STEPS.filter((step) => step.modes.includes(mode));
}
