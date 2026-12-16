import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  MAX_PERSONAL_ALLIANCE_NAME_LENGTH,
  MAX_PERSONAL_ALLIANCE_TAG_LENGTH,
  MAX_PERSONAL_MAP_ALLIANCES,
} from '@/lib/personalMapValidation';
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM } from '@/lib/mapConstants';
import type { PersonalMapTutorialBridge } from '../InteractiveMapEditor';
import { resolveTourMode, resolveTourVariant, isTouchInput } from './tourContext';
import {
  getCurrentTourStep,
  initialTourState,
  tourReducer,
  type TourDirection,
} from './tourReducer';
import {
  getTourStepsForMode,
  getTourStepsForTopic,
  TOUR_STEPS,
  type TourStepId,
  type TourTopicId,
} from './tourSteps';
import { TOUR_TARGETS, type TourTargetHook } from './tourTargets';
import { TourOverlay } from './TourOverlay';
import { TourPicker } from './TourPicker';
import { TourPrompt } from './TourPrompt';
import { useTargetRect } from './useTargetRect';
import { readTourStatus, writeTourStatus } from './tourStorage';

interface UseTourControllerOptions {
  isAuthenticated: boolean;
  hasOtherMaps: boolean;
  hasAlliances: boolean;
  canAddAlliance: boolean;
  editorReady: boolean;
  bridge: PersonalMapTutorialBridge | null;
}

function hasBlockingDialog(): boolean {
  return Array.from(document.querySelectorAll<HTMLElement>(
    '[role="dialog"], [role="alertdialog"], [aria-modal="true"]',
  )).some((element) => !element.closest('[data-tour-ui], [data-tour-nonblocking]'));
}

export function useTourController({
  isAuthenticated,
  hasOtherMaps,
  hasAlliances,
  canAddAlliance,
  editorReady,
  bridge,
}: UseTourControllerOptions) {
  const { t } = useTranslation();
  const [state, dispatch] = useReducer(tourReducer, initialTourState);
  const [hasDialog, setHasDialog] = useState(false);
  const [focusToken, setFocusToken] = useState(0);
  const [promptWasShown, setPromptWasShown] = useState(false);
  const [isPickerOpen, setPickerOpen] = useState(false);
  const [isMobileViewport, setIsMobileViewport] = useState(false);
  const bridgeRef = useRef(bridge);
  const sidebarRestoreRef = useRef<{ wasOpen: boolean; lastSetValue: boolean } | null>(null);
  const preparedSidebarStepRef = useRef<TourStepId | null>(null);
  const phaseBWasOpenRef = useRef(false);
  const scrolledTargetKeyRef = useRef<string | null>(null);
  const stateRef = useRef(state);
  const currentStepId = getCurrentTourStep(state);
  const mode = resolveTourMode(isAuthenticated);
  const step = currentStepId ? TOUR_STEPS.find((item) => item.id === currentStepId) : undefined;
  const variant = currentStepId
    ? resolveTourVariant(currentStepId, {
      mode,
      isCompact: bridge?.isCompact ?? false,
      isTouch: isTouchInput(),
      isMobile: isMobileViewport,
      hasAlliances,
    })
    : undefined;

  bridgeRef.current = bridge;
  stateRef.current = state;

  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const mobileQuery = window.matchMedia('(max-width: 639px)');
    const updateMobileViewport = () => setIsMobileViewport(mobileQuery.matches);
    updateMobileViewport();
    mobileQuery.addEventListener?.('change', updateMobileViewport);
    return () => mobileQuery.removeEventListener?.('change', updateMobileViewport);
  }, []);

  const targetHooks = useMemo<TourTargetHook[]>(() => {
    if (!step) return [];
    const hooks = step.targets.map(({ hook }) => hook);
    if (step.id === 'assign') hooks.push(TOUR_TARGETS.assignmentPopup);
    if (step.id === 'navigate') hooks.push(TOUR_TARGETS.modes);
    return [...new Set(hooks)];
  }, [step]);
  const allTargetRects = useTargetRect(targetHooks, state.status === 'running');
  const popupRects = allTargetRects.filter(({ hook }) => hook === TOUR_TARGETS.assignmentPopup);
  const phaseB = currentStepId === 'assign' && popupRects.length > 0;
  const visibleTargetRects = allTargetRects.filter(({ hook }) => {
    if (currentStepId === 'assign') {
      return hook === (phaseB ? TOUR_TARGETS.assignmentPopup : TOUR_TARGETS.canvas);
    }
    if (currentStepId === 'downloadMap') {
      const downloadTargetAvailable = allTargetRects.some((target) => target.hook === TOUR_TARGETS.download);
      return hook === (downloadTargetAvailable ? TOUR_TARGETS.download : TOUR_TARGETS.share);
    }
    return step?.targets.some((target) => target.hook === hook);
  }).filter((target, index, targets) =>
    target.hook !== TOUR_TARGETS.allianceEdit
    || targets.findIndex((item) => item.hook === target.hook) === index);
  const spotlightTargetRects = visibleTargetRects.map((target) => {
    if (currentStepId !== 'navigate' || target.hook !== TOUR_TARGETS.canvas) return target;

    const viewModes = allTargetRects.find(({ hook }) => hook === TOUR_TARGETS.modes);
    if (!viewModes || viewModes.bottom + 16 >= target.bottom) return target;

    const top = Math.max(target.top, viewModes.bottom + 16);
    return { ...target, top, height: target.bottom - top };
  });

  const requiredHooks: TourTargetHook[] = currentStepId === 'assign'
    ? [phaseB ? TOUR_TARGETS.assignmentPopup : TOUR_TARGETS.canvas]
    : currentStepId === 'downloadMap'
      ? [
        allTargetRects.some((target) => target.hook === TOUR_TARGETS.download)
          ? TOUR_TARGETS.download
          : TOUR_TARGETS.share,
      ]
      : (step?.targets.filter(({ optional }) => !optional).map(({ hook }) => hook) ?? []);
  const stepReady = Boolean(step)
    && requiredHooks.every((hook) => visibleTargetRects.some((target) => target.hook === hook));
  const promptEligible = readTourStatus() === null;

  const startTour = useCallback((requestedSteps?: readonly TourStepId[]) => {
    const nextMode = resolveTourMode(isAuthenticated);
    const availableSteps = getTourStepsForMode(nextMode, hasOtherMaps).map(({ id }) => id);
    const steps = (requestedSteps ?? availableSteps).filter((id) =>
      availableSteps.includes(id) && (id !== 'addAlliance' || canAddAlliance));
    dispatch({
      type: 'START',
      steps,
    });
    setPromptWasShown(true);
    setFocusToken((value) => value + 1);
    phaseBWasOpenRef.current = false;
  }, [canAddAlliance, hasOtherMaps, isAuthenticated]);

  const openHelp = useCallback(() => {
    setPromptWasShown(true);
    setPickerOpen(true);
    if (stateRef.current.status === 'prompting' || stateRef.current.status === 'running') {
      dispatch({ type: 'CLOSE' });
    }
  }, []);

  const startTopic = useCallback((topicId: TourTopicId) => {
    const nextMode = resolveTourMode(isAuthenticated);
    setPickerOpen(false);
    startTour(getTourStepsForTopic(topicId, nextMode, hasOtherMaps));
  }, [hasOtherMaps, isAuthenticated, startTour]);

  const returnFocusToHelp = useCallback(() => {
    window.requestAnimationFrame(() => {
      const helpButton = document.querySelector<HTMLButtonElement>(
        `[data-tour="${TOUR_TARGETS.help}"]`,
      );
      if (helpButton && !helpButton.disabled) helpButton.focus();
    });
  }, []);

  const dismissTour = useCallback((eventType: 'SKIP' | 'CLOSE' | 'ESCAPE' = 'SKIP') => {
    if (stateRef.current.status === 'closed') return;
    writeTourStatus('dismissed');
    dispatch({ type: eventType });
    returnFocusToHelp();
  }, [returnFocusToHelp]);

  const finishTour = useCallback(() => {
    if (stateRef.current.status !== 'running') return;
    writeTourStatus('completed');
    dispatch({ type: 'FINISH' });
    returnFocusToHelp();
  }, [returnFocusToHelp]);

  const restoreSidebar = useCallback(() => {
    const saved = sidebarRestoreRef.current;
    const currentBridge = bridgeRef.current;
    if (saved && currentBridge?.isSidebarOpen === saved.lastSetValue) {
      currentBridge.setSidebarOpen(saved.wasOpen);
    }
    sidebarRestoreRef.current = null;
    preparedSidebarStepRef.current = null;
  }, []);

  useEffect(() => {
    const updateDialogState = () => setHasDialog(hasBlockingDialog());
    updateDialogState();
    const observer = new MutationObserver(updateDialogState);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['aria-hidden', 'aria-modal', 'role'],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (hasDialog && state.status === 'running') {
      dispatch({ type: 'DIALOG_OPENED' });
    } else if (!hasDialog && state.status === 'paused') {
      const resumeAddAlliance = state.resumeStepId === 'addAlliance';
      dispatch({ type: 'DIALOG_CLOSED' });
      if (resumeAddAlliance && state.stepIndex === state.steps.length - 1) {
        writeTourStatus('completed');
        dispatch({ type: 'FINISH' });
        returnFocusToHelp();
      } else if (resumeAddAlliance) {
        dispatch({ type: 'NEXT' });
      }
    }
  }, [hasDialog, returnFocusToHelp, state.resumeStepId, state.stepIndex, state.steps.length, state.status]);

  useEffect(() => {
    if (state.status === 'running' && currentStepId === 'addAlliance' && !canAddAlliance) {
      dispatch({ type: 'STEP_UNAVAILABLE', direction: state.direction });
    }
  }, [canAddAlliance, currentStepId, state.direction, state.status]);

  useEffect(() => {
    if (
      state.status === 'running'
      && currentStepId === 'addAlliance'
      && canAddAlliance
      && bridge
      && !bridge.isAllianceAddDialogOpen
    ) {
      bridge.openAddAllianceDialog();
    }
  }, [bridge, canAddAlliance, currentStepId, state.status]);

  useEffect(() => {
    if (state.status !== 'idle' || !editorReady || hasDialog || !promptEligible || promptWasShown) {
      return;
    }
    setPromptWasShown(true);
    dispatch({ type: 'PROMPT_SHOW' });
  }, [editorReady, hasDialog, promptEligible, promptWasShown, state.status]);

  useEffect(() => {
    const current = getCurrentTourStep(state);
    const needsSidebar = state.status === 'running'
      && Boolean(current && TOUR_STEPS.find((item) => item.id === current)?.needsSidebarOnCompact)
      && Boolean(bridge?.isCompact);
    if (needsSidebar && current && bridge) {
      if (preparedSidebarStepRef.current !== current) {
        preparedSidebarStepRef.current = current;
        if (!bridge.isSidebarOpen) {
          sidebarRestoreRef.current = { wasOpen: false, lastSetValue: true };
          bridge.setSidebarOpen(true);
        }
      } else {
        const saved = sidebarRestoreRef.current;
        if (saved && bridge.isSidebarOpen !== saved.lastSetValue) {
          sidebarRestoreRef.current = null;
        }
      }
    } else {
      restoreSidebar();
    }
  }, [bridge, restoreSidebar, state.status, currentStepId]);

  useEffect(() => {
    if (state.status !== 'running' || !step || stepReady) return;
    const timeout = window.setTimeout(() => {
      const direction: TourDirection = stateRef.current.direction;
      dispatch({ type: 'STEP_UNAVAILABLE', direction });
    }, 1500);
    return () => window.clearTimeout(timeout);
  }, [state.direction, state.status, step, stepReady]);

  useEffect(() => {
    if (currentStepId !== 'assign') {
      phaseBWasOpenRef.current = false;
      return;
    }
    if (phaseB) {
      phaseBWasOpenRef.current = true;
    } else if (phaseBWasOpenRef.current && state.status === 'running') {
      phaseBWasOpenRef.current = false;
      if (state.stepIndex === state.steps.length - 1) {
        writeTourStatus('completed');
        dispatch({ type: 'FINISH' });
        returnFocusToHelp();
      } else {
        dispatch({ type: 'NEXT' });
      }
    }
  }, [currentStepId, phaseB, returnFocusToHelp, state.stepIndex, state.steps.length, state.status]);

  useEffect(() => {
    if (!stepReady || visibleTargetRects.length === 0 || !currentStepId) return;
    const target = visibleTargetRects.find(({ hook }) => hook !== TOUR_TARGETS.canvas);
    if (!target || target.element === document.activeElement) return;
    const key = `${currentStepId}:${target.hook}`;
    if (scrolledTargetKeyRef.current === key) return;
    scrolledTargetKeyRef.current = key;
    if (typeof target.element.scrollIntoView === 'function') {
      const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      target.element.scrollIntoView({
        block: 'nearest',
        inline: 'nearest',
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    }
  }, [currentStepId, stepReady, visibleTargetRects]);

  useEffect(() => {
    if (state.status !== 'running' && state.status !== 'prompting') return undefined;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      if (document.querySelector(`[data-tour="${TOUR_TARGETS.assignmentPopup}"]`)) return;
      if (hasBlockingDialog()) return;
      event.preventDefault();
      dismissTour('ESCAPE');
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [dismissTour, state.status]);

  useEffect(() => () => {
    restoreSidebar();
    if (stateRef.current.status === 'running' || stateRef.current.status === 'paused') {
      const helpButton = document.querySelector<HTMLButtonElement>(
        `[data-tour="${TOUR_TARGETS.help}"]`,
      );
      helpButton?.focus();
    }
  }, [restoreSidebar]);

  const isPromptOpen = state.status === 'prompting' && !hasDialog;
  const isOverlayOpen = state.status === 'running'
    && currentStepId !== 'addAlliance'
    && stepReady
    && !hasDialog;
  const showAddAllianceGuide = (state.status === 'running' || state.status === 'paused')
    && (currentStepId === 'addAlliance' || state.resumeStepId === 'addAlliance');
  const isLastStep = state.stepIndex === state.steps.length - 1;
  const body: Record<TourStepId, string> | null = currentStepId
    ? {
      welcome: t('mapTutorial.steps.welcome.body'),
      navigate: t(
        `mapTutorial.steps.navigate.${variant === 'touch' ? 'bodyTouch' : 'bodyDesktop'}`,
        { min: Math.round(MIN_MAP_ZOOM * 100), max: Math.round(MAX_MAP_ZOOM * 100) },
      ),
      stageList: t(`mapTutorial.steps.stageList.${variant === 'mobile' ? 'bodyMobile' : 'bodyDesktop'}`),
      stageDetails: t(`mapTutorial.steps.stageDetails.${variant === 'mobile' ? 'bodyMobile' : 'bodyDesktop'}`),
      stageCompare: t(`mapTutorial.steps.stageCompare.${variant === 'mobile' ? 'bodyMobile' : 'bodyDesktop'}`),
      stageAdd: t(`mapTutorial.steps.stageAdd.${variant === 'mobile' ? 'bodyMobile' : 'bodyDesktop'}`),
      mapManagement: t('mapTutorial.steps.mapManagement.body'),
      alliances: t(`mapTutorial.steps.alliances.${variant === 'empty' ? 'bodyEmpty' : 'body'}`),
      importAlliances: t('mapTutorial.steps.importAlliances.body'),
      addAlliance: '',
      assign: t(`mapTutorial.steps.assign.${phaseB ? 'bodyPopup' : variant === 'noAlliances' ? 'bodyNoAlliances' : 'bodyWaiting'}`),
      unassigned: t('mapTutorial.steps.unassigned.body'),
      manage: t('mapTutorial.steps.manage.body', {
        max: MAX_PERSONAL_MAP_ALLIANCES,
        tagMax: MAX_PERSONAL_ALLIANCE_TAG_LENGTH,
        nameMax: MAX_PERSONAL_ALLIANCE_NAME_LENGTH,
      }),
      saveChanges: '',
      downloadMap: '',
      shareMap: '',
      restartTutorial: t('mapTutorial.steps.restartTutorial.body'),
    }
    : null;

  const bodyContent = currentStepId === 'manage'
    ? (
      <>
        <p>{body?.manage}</p>
        {allTargetRects.some(({ hook }) => hook === TOUR_TARGETS.allianceEdit) && (
          <p>{t('mapTutorial.steps.manage.bodyEdit')}</p>
        )}
        <p>{t('mapTutorial.steps.manage.bodyDelete')}</p>
      </>
    )
    : currentStepId === 'saveChanges'
      ? (
        <p>{t(mode === 'editor-owner'
          ? 'mapTutorial.steps.saveChanges.owner'
          : 'mapTutorial.steps.saveChanges.guest')}</p>
      )
      : currentStepId === 'downloadMap'
        ? (
          <p>{t(allTargetRects.some(({ hook }) => hook === TOUR_TARGETS.download)
            ? 'mapTutorial.steps.downloadMap.body'
            : 'mapTutorial.steps.downloadMap.bodyViaShare')}</p>
        )
        : currentStepId === 'shareMap'
          ? (
            <p>{t(mode === 'editor-owner'
              ? 'mapTutorial.steps.shareMap.owner'
              : 'mapTutorial.steps.shareMap.guest')}</p>
          )
      : currentStepId
        ? body?.[currentStepId]
        : undefined;

  const primaryLabel = currentStepId === 'assign' && hasAlliances && !phaseB
    ? t('mapTutorial.controls.skipStep')
    : isLastStep
      ? t('mapTutorial.controls.finish')
      : t('mapTutorial.controls.next');
  const primaryAction = isLastStep ? finishTour : () => dispatch({ type: 'NEXT' });
  const currentStepTitle = currentStepId
    ? t(`mapTutorial.steps.${currentStepId}.title`)
    : '';
  const progress = t('mapTutorial.controls.progress', {
    current: state.stepIndex + 1,
    total: state.steps.length,
  });
  const announcement = t('mapTutorial.controls.stepAnnouncement', {
    current: state.stepIndex + 1,
    total: state.steps.length,
    title: currentStepTitle,
  });

  return {
    startTour,
    openHelp,
    picker: (
      <TourPicker
        open={isPickerOpen}
        isAuthenticated={isAuthenticated}
        hasOtherMaps={hasOtherMaps}
        hasAlliances={hasAlliances}
        canAddAlliance={canAddAlliance}
        onOpenChange={setPickerOpen}
        onSelect={startTopic}
      />
    ),
    prompt: (
      <TourPrompt
        open={isPromptOpen}
        onStart={() => startTour()}
        onSkip={() => dismissTour('SKIP')}
      />
    ),
    showAddAllianceGuide,
    highlightAssignmentRegion: state.status === 'running'
      && currentStepId === 'assign'
      && !phaseB,
    overlay: currentStepId && currentStepId !== 'addAlliance' && step ? (
      <TourOverlay
        open={isOverlayOpen}
        stepId={currentStepId}
        title={currentStepTitle}
        body={bodyContent}
        progress={progress}
        announcement={announcement}
        targets={spotlightTargetRects}
        placement={step.placement}
        canGoBack={state.stepIndex > 0}
        primaryLabel={primaryLabel}
        backLabel={t('mapTutorial.controls.back')}
        skipLabel={t('mapTutorial.controls.skipTour')}
        focusToken={focusToken}
        onBack={() => dispatch({ type: 'BACK' })}
        onPrimary={primaryAction}
        onSkip={() => dismissTour('CLOSE')}
      />
    ) : null,
  };
}
