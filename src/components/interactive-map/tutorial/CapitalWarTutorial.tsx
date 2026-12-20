import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { PersonalMapTutorialBridge } from '@/components/interactive-map/InteractiveMapEditor';
import type { CapitalWarMapSide } from '@/lib/personalMapFile';
import {
  type CapitalWarTourTopicId,
} from './CapitalWarTourPicker';
import { TourOverlay } from './TourOverlay';
import type { TourPlacement } from './tourSteps';
import { TOUR_TARGETS, type TourTargetHook } from './tourTargets';
import { useTargetRect } from './useTargetRect';

interface CapitalWarTutorialProps {
  activeMap: CapitalWarMapSide;
  open: boolean;
  topic: CapitalWarTourTopicId;
  bridge?: PersonalMapTutorialBridge | null;
  onClose: (status: 'completed' | 'dismissed') => void;
  onModeChange: (side: CapitalWarMapSide) => void;
}

type CapitalWarTourStepId =
  | 'capitalWelcome'
  | 'capitalNavigation'
  | 'capitalMapManagement'
  | 'capitalAlliances'
  | 'capitalManageAlliances'
  | 'capitalAddAlliance'
  | 'capitalAttackMode'
  | 'capitalAttackRegions'
  | 'capitalDefenceMode'
  | 'capitalDefenceRegions'
  | 'capitalStructures'
  | 'capitalReset'
  | 'capitalSave'
  | 'capitalDownload'
  | 'capitalMapDelete'
  | 'capitalTransfer'
  | 'capitalHelp';

interface CapitalTourStep {
  id: CapitalWarTourStepId;
  targets: readonly TourTargetHook[];
  placement: TourPlacement;
  mode?: CapitalWarMapSide;
}

const CAPITAL_TOUR_STEPS: readonly CapitalTourStep[] = [
  { id: 'capitalWelcome', targets: [TOUR_TARGETS.canvas], placement: 'inside' },
  { id: 'capitalNavigation', targets: [TOUR_TARGETS.canvas, TOUR_TARGETS.zoom], placement: 'inside' },
  {
    id: 'capitalMapManagement',
    targets: [
      TOUR_TARGETS.mapSelector,
      TOUR_TARGETS.mapCreate,
      TOUR_TARGETS.mapRename,
    ],
    placement: 'auto',
  },
  { id: 'capitalAlliances', targets: [TOUR_TARGETS.allianceList], placement: 'auto' },
  {
    id: 'capitalManageAlliances',
    targets: [TOUR_TARGETS.allianceAdd, TOUR_TARGETS.allianceEdit],
    placement: 'auto',
  },
  { id: 'capitalAddAlliance', targets: [], placement: 'auto' },
  { id: 'capitalAttackMode', targets: [TOUR_TARGETS.modes], placement: 'auto', mode: 'attack' },
  { id: 'capitalAttackRegions', targets: [TOUR_TARGETS.canvas], placement: 'inside' },
  { id: 'capitalDefenceMode', targets: [TOUR_TARGETS.modes], placement: 'auto', mode: 'defence' },
  { id: 'capitalDefenceRegions', targets: [TOUR_TARGETS.canvas], placement: 'inside' },
  { id: 'capitalStructures', targets: [TOUR_TARGETS.canvas], placement: 'inside' },
  { id: 'capitalReset', targets: [TOUR_TARGETS.capitalReset], placement: 'auto' },
  { id: 'capitalSave', targets: [TOUR_TARGETS.save], placement: 'auto' },
  { id: 'capitalDownload', targets: [TOUR_TARGETS.download], placement: 'auto' },
  { id: 'capitalMapDelete', targets: [TOUR_TARGETS.mapDelete], placement: 'auto' },
  { id: 'capitalTransfer', targets: [TOUR_TARGETS.capitalMapTransfer], placement: 'auto' },
  { id: 'capitalHelp', targets: [TOUR_TARGETS.help], placement: 'auto' },
];

const TOPIC_STEP_IDS: Record<Exclude<CapitalWarTourTopicId, 'full'>, readonly CapitalWarTourStepId[]> = {
  maps: ['capitalMapManagement'],
  alliances: ['capitalAlliances', 'capitalManageAlliances', 'capitalAddAlliance'],
  attack: ['capitalAttackMode', 'capitalAttackRegions'],
  defence: ['capitalDefenceMode', 'capitalDefenceRegions'],
  structures: ['capitalStructures'],
  toolbar: ['capitalReset', 'capitalSave', 'capitalMapDelete', 'capitalTransfer'],
  download: ['capitalDownload'],
  navigation: ['capitalNavigation'],
};

function isAllianceWalkthroughOpen(): boolean {
  return document.querySelector('[data-tour-walkthrough="alliance-add"]') !== null;
}

export function CapitalWarTutorial({
  activeMap,
  open,
  topic,
  bridge = null,
  onClose,
  onModeChange,
}: CapitalWarTutorialProps) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const [pendingMode, setPendingMode] = useState<CapitalWarMapSide | null>(null);
  const [hasBlockingDialog, setHasBlockingDialog] = useState(false);
  const [sidebarReady, setSidebarReady] = useState(false);
  const [focusToken, setFocusToken] = useState(0);
  const allianceDialogWasOpened = useRef(false);
  const allianceStepOpened = useRef(false);
  const sidebarManagedByTour = useRef(false);
  const restoreSidebar = useRef<(() => void) | null>(null);
  const pendingModeRef = useRef(pendingMode);
  pendingModeRef.current = pendingMode;

  const steps = useMemo(() => {
    if (topic === 'full') return CAPITAL_TOUR_STEPS;
    const topicSteps = new Set(TOPIC_STEP_IDS[topic]);
    return CAPITAL_TOUR_STEPS.filter(({ id }) => topicSteps.has(id));
  }, [topic]);
  const step = steps[stepIndex];
  const targetRoot = typeof document === 'undefined'
    ? undefined
    : document.querySelector<HTMLElement>(`[data-capital-map-side="${activeMap}"]`) ?? document;
  const sidebarRequired = open
    && [
      'capitalMapManagement',
      'capitalAlliances',
      'capitalManageAlliances',
      'capitalAddAlliance',
    ].includes(step?.id ?? '');
  const sidebarOpen = bridge?.isSidebarOpen;
  const setSidebarOpen = bridge?.setSidebarOpen;
  const allianceAddDialogOpen = bridge?.isAllianceAddDialogOpen ?? false;
  const openAddAllianceDialog = bridge?.openAddAllianceDialog;
  const targets = useTargetRect(
    step?.targets ?? [],
    open && !hasBlockingDialog && (!sidebarRequired || sidebarReady),
    targetRoot,
  );
  const availableTargets = useMemo(
    () => targets.filter(({ hook }) => step?.targets.includes(hook)),
    [step, targets],
  );

  const closeTour = useCallback((status: 'completed' | 'dismissed') => {
    pendingModeRef.current = null;
    allianceDialogWasOpened.current = false;
    setPendingMode(null);
    setStepIndex(0);
    setFocusToken((current) => current + 1);
    onClose(status);
  }, [onClose]);

  const advance = useCallback(() => {
    if (pendingModeRef.current) return;
    if (stepIndex >= steps.length - 1) {
      closeTour('completed');
      return;
    }
    setStepIndex((current) => current + 1);
    setFocusToken((current) => current + 1);
  }, [closeTour, stepIndex, steps.length]);

  const goBack = useCallback(() => {
    if (pendingModeRef.current) return;
    setStepIndex((current) => Math.max(current - 1, 0));
    setFocusToken((current) => current + 1);
  }, []);

  const handlePrimary = useCallback(() => {
    if (step?.mode && activeMap !== step.mode) {
      setPendingMode(step.mode);
      onModeChange(step.mode);
      return;
    }
    advance();
  }, [activeMap, advance, onModeChange, step]);

  useEffect(() => {
    if (!open) return;
    setStepIndex(0);
    setPendingMode(null);
    pendingModeRef.current = null;
    allianceDialogWasOpened.current = false;
    setFocusToken((current) => current + 1);
  }, [open, topic]);

  useEffect(() => {
    if (!open) {
      setHasBlockingDialog(false);
      return undefined;
    }
    const updateDialogState = () => setHasBlockingDialog(isAllianceWalkthroughOpen());
    updateDialogState();
    const observer = new MutationObserver(updateDialogState);
    observer.observe(document.body, {
      attributes: true,
      attributeFilter: ['data-tour-walkthrough'],
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [open]);

  useEffect(() => {
    if (!sidebarRequired) {
      setSidebarReady(false);
      restoreSidebar.current?.();
      restoreSidebar.current = null;
      sidebarManagedByTour.current = false;
      return undefined;
    }
    if (!setSidebarOpen || sidebarOpen === undefined) {
      setSidebarReady(false);
      return undefined;
    }

    if (sidebarOpen) {
      if (!sidebarManagedByTour.current) {
        sidebarManagedByTour.current = true;
        restoreSidebar.current = () => setSidebarOpen(false);
        setSidebarReady(true);
        return undefined;
      }
    } else {
      sidebarManagedByTour.current = true;
      restoreSidebar.current = () => setSidebarOpen(false);
      setSidebarOpen(true);
    }

    setSidebarReady(false);
    const transitionTimer = window.setTimeout(() => setSidebarReady(true), 260);

    return () => {
      window.clearTimeout(transitionTimer);
    };
  }, [activeMap, setSidebarOpen, sidebarOpen, sidebarRequired]);

  useEffect(() => {
    if (open) return;
    restoreSidebar.current?.();
    restoreSidebar.current = null;
    sidebarManagedByTour.current = false;
  }, [open]);

  useEffect(() => {
    if (!open || step?.id !== 'capitalAddAlliance') {
      allianceStepOpened.current = false;
      return;
    }
    if (allianceAddDialogOpen) {
      allianceStepOpened.current = true;
      return;
    }
    if (allianceStepOpened.current || !openAddAllianceDialog) return;
    allianceStepOpened.current = true;
    openAddAllianceDialog();
  }, [allianceAddDialogOpen, open, openAddAllianceDialog, step?.id]);

  useEffect(() => {
    if (!open || !pendingMode || activeMap !== pendingMode) return;
    pendingModeRef.current = null;
    setPendingMode(null);
    setStepIndex((current) => Math.min(current + 1, steps.length - 1));
    setFocusToken((current) => current + 1);
  }, [activeMap, open, pendingMode, steps.length]);

  useEffect(() => {
    if (step?.id !== 'capitalAddAlliance' || !open) return;
    if (hasBlockingDialog) {
      allianceDialogWasOpened.current = true;
      return;
    }
    if (allianceDialogWasOpened.current) {
      allianceDialogWasOpened.current = false;
      advance();
    }
  }, [advance, hasBlockingDialog, open, step?.id]);

  if (!step) return null;

  const modeActionLabel = step.mode && activeMap !== step.mode
    ? t(`capitalMapTutorial.actions.switchTo${step.mode === 'attack' ? 'Attack' : 'Defence'}`)
    : null;

  return (
    <TourOverlay
      open={open && !hasBlockingDialog && availableTargets.length > 0}
      stepId={step.id}
      title={t(`capitalMapTutorial.steps.${step.id}.title`)}
      body={t(`capitalMapTutorial.steps.${step.id}.body`)}
      progress={t('mapTutorial.controls.progress', {
        current: stepIndex + 1,
        total: steps.length,
      })}
      announcement={t('mapTutorial.controls.stepAnnouncement', {
        current: stepIndex + 1,
        total: steps.length,
        title: t(`capitalMapTutorial.steps.${step.id}.title`),
      })}
      targets={availableTargets}
      placement={step.placement}
      blockBackgroundInteractions
      canGoBack={stepIndex > 0}
      primaryLabel={modeActionLabel ?? (
        stepIndex === steps.length - 1
          ? t('mapTutorial.controls.finish')
          : t('mapTutorial.controls.next')
      )}
      backLabel={t('mapTutorial.controls.back')}
      skipLabel={t('mapTutorial.controls.skipTour')}
      focusToken={focusToken}
      onBack={goBack}
      onPrimary={handlePrimary}
      onSkip={() => closeTour('dismissed')}
    />
  );
}
