import type { TourStepId } from './tourSteps';

export type TourStatus = 'idle' | 'prompting' | 'running' | 'paused' | 'closed';
export type TourDirection = 'forward' | 'backward';

export interface TourState {
  status: TourStatus;
  steps: TourStepId[];
  stepIndex: number;
  skippedSteps: TourStepId[];
  direction: TourDirection;
  resumeStepId?: TourStepId;
}

export type TourEvent =
  | { type: 'PROMPT_SHOW' }
  | { type: 'START'; steps: TourStepId[] }
  | { type: 'NEXT' }
  | { type: 'BACK' }
  | { type: 'STEP_UNAVAILABLE'; direction: TourDirection }
  | { type: 'DIALOG_OPENED' }
  | { type: 'DIALOG_CLOSED' }
  | { type: 'FINISH' }
  | { type: 'SKIP' | 'CLOSE' | 'ESCAPE' | 'UNMOUNT' };

export const initialTourState: TourState = {
  status: 'idle',
  steps: [],
  stepIndex: 0,
  skippedSteps: [],
  direction: 'forward',
};

function closeTour(state: TourState): TourState {
  return { ...state, status: 'closed', resumeStepId: undefined };
}

export function tourReducer(state: TourState, event: TourEvent): TourState {
  switch (event.type) {
    case 'PROMPT_SHOW':
      return state.status === 'idle' ? { ...state, status: 'prompting' } : state;
    case 'START':
      return event.steps.length
        ? {
          status: 'running',
          steps: [...event.steps],
          stepIndex: 0,
          skippedSteps: [],
          direction: 'forward',
        }
        : closeTour({ ...state, steps: [], stepIndex: 0 });
    case 'NEXT':
      if (state.status !== 'running' || state.stepIndex >= state.steps.length - 1) return state;
      return { ...state, stepIndex: state.stepIndex + 1, direction: 'forward' };
    case 'BACK':
      if (state.status !== 'running' || state.stepIndex <= 0) return state;
      return { ...state, stepIndex: state.stepIndex - 1, direction: 'backward' };
    case 'STEP_UNAVAILABLE': {
      if (state.status !== 'running') return state;
      const currentStep = state.steps[state.stepIndex];
      const steps = state.steps.filter((step) => step !== currentStep);
      if (steps.length === 0) return closeTour({ ...state, steps, skippedSteps: [...state.skippedSteps, currentStep] });
      const stepIndex = event.direction === 'backward'
        ? Math.max(0, state.stepIndex - 1)
        : Math.min(state.stepIndex, steps.length - 1);
      return {
        ...state,
        steps,
        stepIndex,
        skippedSteps: [...state.skippedSteps, currentStep],
        direction: event.direction,
      };
    }
    case 'DIALOG_OPENED':
      return state.status === 'running'
        ? { ...state, status: 'paused', resumeStepId: state.steps[state.stepIndex] }
        : state;
    case 'DIALOG_CLOSED': {
      if (state.status !== 'paused') return state;
      const resumedIndex = state.resumeStepId === undefined
        ? -1
        : state.steps.indexOf(state.resumeStepId);
      return {
        ...state,
        status: 'running',
        stepIndex: resumedIndex >= 0 ? resumedIndex : Math.min(state.stepIndex, state.steps.length - 1),
        resumeStepId: undefined,
      };
    }
    case 'FINISH':
      return state.status === 'running' && state.stepIndex === state.steps.length - 1
        ? closeTour(state)
        : state;
    case 'SKIP':
    case 'CLOSE':
    case 'ESCAPE':
    case 'UNMOUNT':
      return state.status === 'closed' ? state : closeTour(state);
    default: {
      const exhaustiveEvent: never = event;
      return exhaustiveEvent;
    }
  }
}

export function getCurrentTourStep(state: TourState): TourStepId | undefined {
  return state.status === 'running' ? state.steps[state.stepIndex] : undefined;
}
