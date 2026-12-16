import { TOUR_TARGETS, type TourTargetHook } from './tourTargets';

export type TourMode = 'editor-guest' | 'editor-owner' | 'viewer';

export type TourStepId =
  | 'welcome'
  | 'navigate'
  | 'stageList'
  | 'stageDetails'
  | 'stageCompare'
  | 'stageAdd'
  | 'mapManagement'
  | 'alliances'
  | 'importAlliances'
  | 'manage'
  | 'addAlliance'
  | 'assign'
  | 'unassigned'
  | 'saveChanges'
  | 'downloadMap'
  | 'shareMap'
  | 'restartTutorial';

export type TourTopicId =
  | 'full'
  | 'navigate'
  | 'stageSelector'
  | 'mapManagement'
  | 'alliances'
  | 'importAlliances'
  | 'addAlliance'
  | 'assign'
  | 'unassigned'
  | 'saveShare';

export interface TourTopicDef {
  id: TourTopicId;
  steps: readonly TourStepId[] | null;
  requiresAlliances?: boolean;
  requiresAllianceSlot?: boolean;
  requiresOwner?: boolean;
  requiresOtherMaps?: boolean;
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
  requiresOtherMaps?: boolean;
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
  {
    id: 'stageList',
    modes: EDITOR_MODES,
    targets: [{ hook: TOUR_TARGETS.stageList }],
    placement: 'auto',
  },
  {
    id: 'stageDetails',
    modes: EDITOR_MODES,
    targets: [{ hook: TOUR_TARGETS.stageList }],
    placement: 'auto',
  },
  {
    id: 'stageCompare',
    modes: EDITOR_MODES,
    targets: [{ hook: TOUR_TARGETS.stageCompare }],
    placement: 'auto',
  },
  {
    id: 'stageAdd',
    modes: ['editor-owner'],
    targets: [{ hook: TOUR_TARGETS.stageAdd }],
    placement: 'auto',
  },
  {
    id: 'mapManagement',
    modes: ['editor-owner'],
    targets: [{ hook: 'map-selector' }, { hook: 'map-create' }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  {
    id: 'alliances',
    modes: EDITOR_MODES,
    targets: [{ hook: 'alliance-list' }],
    placement: 'auto',
    needsSidebarOnCompact: true,
  },
  {
    id: 'importAlliances',
    modes: ['editor-owner'],
    targets: [{ hook: 'alliance-import' }],
    placement: 'auto',
    needsSidebarOnCompact: true,
    requiresOtherMaps: true,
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
  { id: 'saveChanges', modes: EDITOR_MODES, targets: [{ hook: 'save' }], placement: 'auto' },
  {
    id: 'downloadMap',
    modes: EDITOR_MODES,
    targets: [
      { hook: 'download', optional: true },
      { hook: 'share', optional: true },
    ],
    placement: 'auto',
  },
  { id: 'shareMap', modes: EDITOR_MODES, targets: [{ hook: 'share' }], placement: 'auto' },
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
  { id: 'stageSelector', steps: ['stageList', 'stageDetails', 'stageCompare', 'stageAdd'] },
  { id: 'mapManagement', steps: ['mapManagement'], requiresOwner: true },
  { id: 'alliances', steps: ['alliances'] },
  {
    id: 'addAlliance',
    steps: ['manage', 'addAlliance'],
    requiresAllianceSlot: true,
  },
  {
    id: 'importAlliances',
    steps: ['importAlliances'],
    requiresOwner: true,
    requiresOtherMaps: true,
  },
  { id: 'assign', steps: ['assign'], requiresAlliances: true },
  { id: 'unassigned', steps: ['unassigned'] },
  { id: 'saveShare', steps: ['saveChanges', 'downloadMap', 'shareMap'] },
];

export function getTourStepsForMode(mode: TourMode, hasOtherMaps = true): TourStepDef[] {
  return TOUR_STEPS.filter((step) =>
    step.modes.includes(mode) && (!step.requiresOtherMaps || hasOtherMaps));
}

export function getTourStepsForTopic(
  topicId: TourTopicId,
  mode: TourMode,
  hasOtherMaps = true,
): TourStepId[] {
  const topic = TOUR_TOPICS.find(({ id }) => id === topicId);
  if (!topic) throw new Error(`Unknown map tutorial topic: ${topicId}`);

  const availableSteps = getTourStepsForMode(mode, hasOtherMaps).map(({ id }) => id);
  return (topic.steps ?? availableSteps).filter((id) => availableSteps.includes(id));
}
