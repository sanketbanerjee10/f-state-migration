import { TOUR_TARGETS, type TourTargetHook } from './tourTargets';

export type TourMode = 'editor-guest' | 'editor-owner' | 'viewer';

export type TourStepId =
  | 'welcome'
  | 'navigate'
  | 'modes'
  | 'alliances'
  | 'manage'
  | 'addAlliance'
  | 'assign'
  | 'unassigned'
  | 'saveShare'
  | 'restartTutorial';

export type TourTopicId =
  | 'full'
  | 'navigate'
  | 'modes'
  | 'alliances'
  | 'addAlliance'
  | 'assign'
  | 'unassigned'
  | 'manage'
  | 'saveShare';

export interface TourTopicDef {
  id: TourTopicId;
  steps: readonly TourStepId[] | null;
  requiresAlliances?: boolean;
  requiresAllianceSlot?: boolean;
}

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
    id: 'manage',
    modes: EDITOR_MODES,
    targets: [{ hook: 'alliance-add' }, { hook: 'alliance-edit', optional: true }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  { id: 'addAlliance', modes: EDITOR_MODES, targets: [], placement: 'auto' },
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
    id: 'saveShare',
    modes: EDITOR_MODES,
    targets: [
      { hook: 'download', optional: true },
      { hook: 'share' },
      { hook: 'save', optional: true },
    ],
    placement: 'auto',
  },
  {
    id: 'restartTutorial',
    modes: EDITOR_MODES,
    targets: [{ hook: TOUR_TARGETS.help }],
    placement: 'auto',
  },
];

export const TOUR_TOPICS: readonly TourTopicDef[] = [
  { id: 'full', steps: null },
  { id: 'navigate', steps: ['navigate'] },
  { id: 'modes', steps: ['modes'] },
  { id: 'alliances', steps: ['alliances'] },
  {
    id: 'addAlliance',
    steps: ['manage', 'addAlliance'],
    requiresAllianceSlot: true,
  },
  { id: 'assign', steps: ['assign'], requiresAlliances: true },
  { id: 'unassigned', steps: ['unassigned'] },
  { id: 'manage', steps: ['manage'] },
  { id: 'saveShare', steps: ['saveShare'] },
];

export function getTourStepsForMode(mode: TourMode): TourStepDef[] {
  return TOUR_STEPS.filter((step) => step.modes.includes(mode));
}

export function getTourStepsForTopic(topicId: TourTopicId, mode: TourMode): TourStepId[] {
  const topic = TOUR_TOPICS.find(({ id }) => id === topicId);
  if (!topic) throw new Error(`Unknown map tutorial topic: ${topicId}`);

  const availableSteps = getTourStepsForMode(mode).map(({ id }) => id);
  return (topic.steps ?? availableSteps).filter((id) => availableSteps.includes(id));
}
