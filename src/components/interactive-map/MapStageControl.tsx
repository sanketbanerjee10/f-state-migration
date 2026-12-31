import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeftRight,
  Circle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Pencil,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  canAddMode,
  formatDateSummary,
  neighborAfterDelete,
  reorderCustom,
  sortModes,
  type MapStageMode,
} from '@/lib/mapStageLogic';
import type { PersonalMapModePatternId } from '@/lib/personalMapApi';

type StageAction = 'edit' | 'pattern' | 'delete';

export interface ModesActions {
  reorderModes: (orderedCustomIds: string[]) => Promise<void>;
  deleteMode: (id: string) => Promise<void>;
}

interface MapStageControlProps {
  modes: MapStageMode[];
  selectedModeId: string | null;
  compare: boolean;
  canManage: boolean;
  actions?: ModesActions;
  showPatterns?: boolean;
  showCompare?: boolean;
  dialogTitle?: string;
  modeLabels?: Record<string, string>;
  modeDescriptions?: Record<string, string>;
  onOpenModeEditor: (modeId?: string, focusPattern?: boolean) => void;
  onSelectMode: (modeId: string) => void;
  onCompareChange: (compare: boolean) => void;
}

interface StageModeItemProps {
  mode: MapStageMode;
  displayName: string;
  selected: boolean;
  included: boolean;
  canManage: boolean;
  showPatterns: boolean;
  description?: string;
  dateSummary: string | null;
  includedDescriptionId: string;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onMenuAction: (action: StageAction, element: HTMLElement | null) => void;
}

export function PatternDot({
  patternId,
  label,
}: {
  patternId: PersonalMapModePatternId;
  label?: string;
}) {
  return (
    <span
      className={`map-stage-pattern-dot personal-map-mode-pattern-preview personal-map-mode-pattern-${patternId.slice(-2)}`}
      aria-hidden={label ? undefined : true}
      aria-label={label}
      role={label ? 'img' : undefined}
    />
  );
}
function StageModeItem({
  mode,
  displayName,
  selected,
  included,
  canManage,
  showPatterns,
  description,
  dateSummary,
  includedDescriptionId,
  buttonRef,
  onSelect,
  onKeyDown,
  onMenuAction,
}: StageModeItemProps) {
  const { t } = useTranslation();
  const sortable = useSortable({
    id: mode.id,
    disabled: !canManage || mode.kind !== 'custom',
  });
  const {
    attributes,
    isDragging,
    listeners,
    setActivatorNodeRef,
    setNodeRef,
    transform,
    transition,
  } = sortable;
  return (
    <div
      ref={setNodeRef}
      className={[
        'map-stage-mobile-row',
        selected ? 'is-selected' : '',
        isDragging ? 'is-dragging' : '',
        included ? 'is-included' : '',
        description ? 'has-description' : '',
      ].filter(Boolean).join(' ')}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      role="presentation"
    >
      <button
        ref={buttonRef}
        type="button"
        className={[
          'map-stage-mobile-option',
          selected ? 'is-selected' : '',
          included ? 'is-included' : '',
          description ? 'has-description' : '',
        ].filter(Boolean).join(' ')}
        role="radio"
        aria-checked={selected}
        aria-describedby={included ? includedDescriptionId : undefined}
        tabIndex={0}
        title={!selected && dateSummary ? `${displayName} · ${dateSummary}` : displayName}
        onClick={onSelect}
        onKeyDown={onKeyDown}
      >
        {showPatterns && <PatternDot patternId={mode.patternId} />}
        <span className={`map-stage-tab-copy${description ? ' has-description' : ''}`}>
          <span className="map-stage-tab-name">{displayName}</span>
          {dateSummary && (
            <>
              <span className="map-stage-tab-separator" aria-hidden="true">
                <Circle size={6} fill="currentColor" strokeWidth={0} />
              </span>
              <span className="map-stage-tab-date">{dateSummary}</span>
            </>
          )}
          {description && <span className="map-stage-tab-description">{description}</span>}
        </span>
      </button>
      {canManage && (
        <button
          type="button"
          className="map-stage-edit"
          aria-label={t('personalMap.stageControl.editStage')}
          title={t('personalMap.stageControl.editStage')}
          onClick={(event) => {
            event.stopPropagation();
            onMenuAction('edit', event.currentTarget);
          }}
        >
          <Pencil size={14} aria-hidden="true" />
        </button>
      )}
      {canManage && (
        <button
          {...attributes}
          {...listeners}
          ref={setActivatorNodeRef}
          type="button"
          className="map-stage-drag-handle"
          disabled={mode.kind !== 'custom'}
          aria-label={t('personalMap.stageControl.dragToReorder', { name: displayName })}
          title={t('personalMap.stageControl.dragToReorder', { name: displayName })}
        >
          <GripVertical size={16} aria-hidden="true" />
        </button>
      )}
    </div>
  );
}

export function MapStageControl({
  modes,
  selectedModeId,
  compare,
  canManage,
  actions,
  showPatterns = true,
  showCompare = true,
  dialogTitle,
  modeLabels = {},
  modeDescriptions = {},
  onOpenModeEditor,
  onSelectMode,
  onCompareChange,
}: MapStageControlProps) {
  const { t, i18n } = useTranslation();
  const persistedModes = useMemo(() => sortModes(modes), [modes]);
  const [optimisticModes, setOptimisticModes] = useState<MapStageMode[] | null>(null);
  const visibleModes = optimisticModes ?? persistedModes;
  const initialMode = visibleModes.find((mode) => mode.kind === 'initial') ?? visibleModes[0];
  const finalMode = visibleModes.find((mode) => mode.kind === 'final') ?? visibleModes.at(-1);
  const getModeDisplayName = (mode: MapStageMode) => {
    if (
      mode.kind === 'initial'
      && [t('pages.leadership.map.assignmentModes.initial'), 'Initial'].includes(mode.name)
    ) {
      return t('pages.leadership.map.assignmentModes.startName');
    }
    if (
      mode.kind === 'final'
      && [t('pages.leadership.map.assignmentModes.final'), 'Final'].includes(mode.name)
    ) {
      return t('pages.leadership.map.assignmentModes.endName');
    }
    return modeLabels[mode.name] ?? mode.name;
  };
  const customModes = visibleModes.filter((mode) => mode.kind === 'custom');
  const [announcement, setAnnouncement] = useState('');
  const [stageDialogOpen, setStageDialogOpen] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingModeId, setDeletingModeId] = useState<string | null>(null);
  const tabsRef = useRef(new Map<string, HTMLButtonElement>());
  const pendingDeletesRef = useRef(new Map<string, {
    mode: MapStageMode;
    index: number;
    timer: ReturnType<typeof setTimeout>;
    toastId: string | number;
    selected: boolean;
  }>());
  const actionsRef = useRef(actions);
  actionsRef.current = actions;
  const translationRef = useRef(t);
  translationRef.current = t;
  const mountedRef = useRef(true);
  const deleteModeId = deletingModeId;
  const modeToDelete = visibleModes.find((mode) => mode.id === deleteModeId);
  const modesCanAdd = canAddMode(visibleModes);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 200, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      const pending = [...pendingDeletesRef.current.entries()];
      pendingDeletesRef.current.clear();
      pending.forEach(([modeId, deletion]) => {
        clearTimeout(deletion.timer);
        void actionsRef.current?.deleteMode(modeId).catch(() => {
          toast.error(translationRef.current('personalMap.stageControl.deleteFailed'));
        });
      });
    };
  }, []);

  useEffect(() => {
    const flushPendingDeletes = () => {
      const pending = [...pendingDeletesRef.current.entries()];
      pendingDeletesRef.current.clear();
      pending.forEach(([modeId, deletion]) => {
        clearTimeout(deletion.timer);
        void actionsRef.current?.deleteMode(modeId).catch(() => {
          toast.error(translationRef.current('personalMap.stageControl.deleteFailed'));
        });
      });
    };
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') flushPendingDeletes();
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pagehide', flushPendingDeletes);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pagehide', flushPendingDeletes);
    };
  }, []);

  useEffect(() => {
    if (!optimisticModes) return;
    const localSignature = optimisticModes.map((mode) =>
      [mode.id, mode.order, mode.name, mode.patternId, mode.startDate ?? '', mode.endDate ?? ''].join(':'));
    const savedSignature = persistedModes.map((mode) =>
      [mode.id, mode.order, mode.name, mode.patternId, mode.startDate ?? '', mode.endDate ?? ''].join(':'));
    if (
      localSignature.length === savedSignature.length
      && localSignature.every((signature, index) => signature === savedSignature[index])
    ) {
      setOptimisticModes(null);
    }
  }, [optimisticModes, persistedModes]);

  useEffect(() => {
    if (!selectedModeId) return;
    const selectedTab = tabsRef.current.get(selectedModeId);
    selectedTab?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [selectedModeId]);

  const currentModes = () => optimisticModes ?? persistedModes;

  const openDeleteConfirmation = (modeId: string) => {
    setOperationError('');
    setDeletingModeId(modeId);
  };

  const restoreDeleteConfirmation = () => {
    setDeletingModeId(null);
    setOperationError('');
  };

  const persistCustomOrder = async (
    nextModes: MapStageMode[],
    previousModes: MapStageMode[],
  ) => {
    if (!actions || isSaving) return;
    setOptimisticModes(nextModes);
    setIsSaving(true);
    setOperationError('');
    try {
      await actions.reorderModes(nextModes
        .filter((mode) => mode.kind === 'custom')
        .map((mode) => mode.id));
      setAnnouncement(t('personalMap.stageControl.reorderComplete'));
    } catch {
      setOptimisticModes(previousModes);
      toast.error(t('personalMap.stageControl.reorderFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const moveCustomMode = (modeId: string, direction: -1 | 1) => {
    const modesNow = currentModes();
    const customIndex = modesNow.filter((mode) => mode.kind === 'custom')
      .findIndex((mode) => mode.id === modeId);
    if (customIndex < 0) return;
    const nextIndex = Math.max(0, Math.min(customIndex + direction, customModes.length - 1));
    if (nextIndex === customIndex) return;
    void persistCustomOrder(
      reorderCustom(modesNow, modeId, nextIndex),
      modesNow,
    );
    const movedMode = modesNow.find((mode) => mode.id === modeId);
    setAnnouncement(t('personalMap.stageControl.reorderAnnouncement', {
      name: movedMode ? getModeDisplayName(movedMode) : '',
      position: nextIndex + 1,
      count: customModes.length,
    }));
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id || isSaving) return;
    const modeId = String(active.id);
    const modesNow = currentModes();
    const custom = modesNow.filter((mode) => mode.kind === 'custom');
    const fromIndex = custom.findIndex((mode) => mode.id === modeId);
    const toIndex = custom.findIndex((mode) => mode.id === String(over.id));
    if (fromIndex < 0 || toIndex < 0) return;
    void persistCustomOrder(reorderCustom(modesNow, modeId, toIndex), modesNow);
  };

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    mode: MapStageMode,
  ) => {
    if (event.key === 'F2' && canManage) {
      event.preventDefault();
      onOpenModeEditor(mode.id);
      return;
    }
    if (canManage && mode.kind === 'custom' && event.altKey
      && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      event.preventDefault();
      moveCustomMode(mode.id, event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectMode(mode.id);
      return;
    }
    const tabIndex = visibleModes.findIndex((item) => item.id === mode.id);
    let nextIndex: number | null = null;
    if (event.key === 'ArrowLeft') nextIndex = Math.max(0, tabIndex - 1);
    if (event.key === 'ArrowRight') nextIndex = Math.min(visibleModes.length - 1, tabIndex + 1);
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = visibleModes.length - 1;
    if (nextIndex !== null) {
      event.preventDefault();
      tabsRef.current.get(visibleModes[nextIndex]?.id)?.focus();
    }
  };

  const removeModeFromView = (modeId: string, modeList = currentModes()) => {
    const next = modeList
      .filter((mode) => mode.id !== modeId)
      .map((mode, order) => ({ ...mode, order }));
    setOptimisticModes(sortModes(next));
    if (selectedModeId === modeId) {
      onSelectMode(neighborAfterDelete(modeList, modeId));
    }
  };

  const completeDelete = async (
    modeId: string,
    restoreOnFailure: boolean,
    mode: MapStageMode,
  ) => {
    const currentActions = actionsRef.current;
    if (!currentActions) {
      toast.error(t('personalMap.stageControl.deleteFailed'));
      return;
    }
    try {
      await currentActions.deleteMode(modeId);
    } catch {
      if (restoreOnFailure && mountedRef.current) {
        setOptimisticModes((current) => sortModes([
          ...(current ?? persistedModes).filter((item) => item.id !== modeId),
          mode,
        ]));
      }
      toast.error(t('personalMap.stageControl.deleteFailed'));
    }
  };

  const undoDelete = (modeId: string) => {
    const pending = pendingDeletesRef.current.get(modeId);
    if (!pending) return;
    clearTimeout(pending.timer);
    pendingDeletesRef.current.delete(modeId);
    const next = currentModes().filter((mode) => mode.id !== modeId);
    next.splice(Math.min(pending.index, next.length), 0, pending.mode);
    setOptimisticModes(sortModes(next.map((mode, order) => ({ ...mode, order }))));
    if (pending.selected) onSelectMode(modeId);
    toast.dismiss(pending.toastId);
  };

  const deleteMode = async (mode: MapStageMode, requireConfirmation = false) => {
    if (!actions || isSaving) return;
    const assignmentCount = mode.assignments?.length ?? 0;
    if (assignmentCount > 0 && !requireConfirmation) {
      setDeletingModeId(mode.id);
      return;
    }
    if (assignmentCount > 0) {
      const before = currentModes();
      removeModeFromView(mode.id, before);
      setIsSaving(true);
      setOperationError('');
      try {
        await actions.deleteMode(mode.id);
        restoreDeleteConfirmation();
      } catch {
        setOptimisticModes(before);
        setOperationError('');
        toast.error(t('personalMap.stageControl.deleteFailed'));
      } finally {
        setIsSaving(false);
      }
      return;
    }

    const before = currentModes();
    const index = before.findIndex((item) => item.id === mode.id);
    removeModeFromView(mode.id, before);
    const toastId = toast(t('personalMap.stageControl.deleted', { name: mode.name }), {
      duration: 6000,
      action: {
        label: t('personalMap.stageControl.undo'),
        onClick: () => undoDelete(mode.id),
      },
    });
    const timer = setTimeout(() => {
      pendingDeletesRef.current.delete(mode.id);
      void completeDelete(mode.id, true, mode);
    }, 6000);
    pendingDeletesRef.current.set(mode.id, {
      mode,
      index,
      timer,
      toastId,
      selected: selectedModeId === mode.id,
    });
    restoreDeleteConfirmation();
    setStageDialogOpen(false);
  };

  const openStageAction = (action: StageAction, modeId: string) => {
    if (!canManage) return;
    if (action === 'delete') {
      openDeleteConfirmation(modeId);
      return;
    }
    onOpenModeEditor(modeId, action === 'pattern');
    setStageDialogOpen(false);
  };

  const compareControl = (
    <button
      type="button"
      className={`map-stage-compare${compare ? ' is-on' : ''}`}
      role="switch"
      aria-checked={compare}
      onClick={() => onCompareChange(!compare)}
      title={t('personalMap.stageControl.compare')}
    >
      <ArrowLeftRight size={15} aria-hidden="true" />
      <span>{t('personalMap.stageControl.compare')}</span>
    </button>
  );

  const renderDeleteConfirmation = () => modeToDelete && (
    <div className="map-stage-delete-confirmation">
      <p>{t('personalMap.stageControl.deleteAssignments', {
        name: modeToDelete.name,
        count: modeToDelete.assignments?.length ?? 0,
      })}</p>
      {operationError && <p className="map-stage-inline-error" role="alert">{operationError}</p>}
      <div className="map-stage-delete-actions">
        <button type="button" className="map-stage-secondary" disabled={isSaving} onClick={restoreDeleteConfirmation}>
          {t('common.actions.cancel')}
        </button>
        <button
          type="button"
          className="map-stage-danger"
          disabled={isSaving}
          onClick={() => { void deleteMode(modeToDelete, true); }}
        >
          {isSaving ? t('personalMap.modeManager.deleting') : t('personalMap.stageControl.delete')}
        </button>
      </div>
    </div>
  );

  const stageList = () => (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={customModes.map((mode) => mode.id)}
        strategy={verticalListSortingStrategy}
      >
        <div
          className={`map-stage-mobile-list${visibleModes.some((mode) => modeDescriptions[mode.name]) ? ' has-descriptions' : ''}`}
          role="radiogroup"
          aria-label={t('personalMap.stageControl.mapStages')}
        >
          {visibleModes.map((mode) => (
            <StageModeItem
              key={mode.id}
              mode={mode}
              displayName={getModeDisplayName(mode)}
              description={modeDescriptions[mode.name]}
              selected={!compare && selectedModeId === mode.id}
              included={compare && (mode.kind === 'initial' || mode.kind === 'final')}
              canManage={canManage}
              showPatterns={showPatterns}
              dateSummary={formatDateSummary(mode.startDate, mode.endDate, i18n.language)}
              includedDescriptionId="map-stage-included-description"
              buttonRef={(node) => {
                if (node) tabsRef.current.set(mode.id, node);
                else tabsRef.current.delete(mode.id);
              }}
              onSelect={() => {
                onSelectMode(mode.id);
                setStageDialogOpen(false);
              }}
              onKeyDown={(event) => handleTabKeyDown(event, mode)}
              onMenuAction={(action) => openStageAction(action, mode.id)}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );

  const selectedMode = visibleModes.find((mode) => mode.id === selectedModeId) ?? initialMode;
  const currentStageName = compare
    ? t('personalMap.stageControl.compare')
    : selectedMode ? getModeDisplayName(selectedMode) : '';
  const currentStageDescription = compare || !selectedMode
    ? undefined
    : modeDescriptions[selectedMode.name];
  const currentStagePattern = compare
    ? null
    : visibleModes.find((mode) => mode.id === selectedModeId)?.patternId ?? initialMode?.patternId;
  const selectedStageIndex = Math.max(
    0,
    visibleModes.findIndex((mode) => mode.id === selectedModeId),
  );
  const navigateStage = (offset: -1 | 1) => {
    const mode = visibleModes[selectedStageIndex + offset];
    if (!mode) return;
    if (compare) onCompareChange(false);
    onSelectMode(mode.id);
  };
  const compareLegend = showCompare && compare && initialMode && finalMode && (
    <div
      className="map-stage-compare-legend"
      aria-label={t('personalMap.stageControl.compareLegend')}
    >
      <PatternDot patternId={initialMode.patternId} label={t('personalMap.stageControl.initialPattern')} />
      <span>{getModeDisplayName(initialMode)}</span>
      <span aria-hidden="true">·</span>
      <PatternDot patternId={finalMode.patternId} label={t('personalMap.stageControl.finalPattern')} />
      <span>{getModeDisplayName(finalMode)}</span>
    </div>
  );

  return (
    <div className="map-stage-control map-stage-control-mobile" data-tour="map-modes">
      <div className="map-stage-selector-controls">
        {selectedStageIndex > 0
          ? (
            <button
              type="button"
              className="map-stage-navigation-button"
              data-stage-navigation="previous"
              aria-label={t('personalMap.stageControl.previousStage')}
              title={t('personalMap.stageControl.previousStage')}
              onClick={() => navigateStage(-1)}
            >
              <ChevronLeft size={17} aria-hidden="true" />
            </button>
          )
          : <span className="map-stage-navigation-spacer" aria-hidden="true" />}
        <div data-tour="map-stage-list">
          <button
            type="button"
            className="map-stage-mobile-trigger"
            data-tour="map-stage-compare"
            aria-haspopup="dialog"
            aria-expanded={stageDialogOpen}
            title={currentStageDescription
              ? `${currentStageName}: ${currentStageDescription}`
              : currentStageName}
            onClick={() => setStageDialogOpen(true)}
          >
            {compare
              ? <ArrowLeftRight size={15} aria-hidden="true" />
              : showPatterns && currentStagePattern && <PatternDot patternId={currentStagePattern} />}
            <span data-tour="map-stage-add">{currentStageName}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
        </div>
        {selectedStageIndex < visibleModes.length - 1
          ? (
            <button
              type="button"
              className="map-stage-navigation-button"
              data-stage-navigation="next"
              aria-label={t('personalMap.stageControl.nextStage')}
              title={t('personalMap.stageControl.nextStage')}
              onClick={() => navigateStage(1)}
            >
              <ChevronRight size={17} aria-hidden="true" />
            </button>
          )
          : <span className="map-stage-navigation-spacer" aria-hidden="true" />}
      </div>
      <Dialog open={stageDialogOpen} onOpenChange={(open) => {
        if (!isSaving) setStageDialogOpen(open);
      }}>
        <DialogContent className="map-stage-sheet">
          <DialogHeader>
            <DialogTitle className="map-stage-sheet-title">
              {dialogTitle ?? t('personalMap.stageControl.mapStages')}
            </DialogTitle>
          </DialogHeader>
          <span id="map-stage-included-description" className="sr-only">
            {t('personalMap.stageControl.includedInCompare')}
          </span>
          {stageList()}
          <div className="map-stage-footer">
            {showCompare && compareControl}
            {canManage && (
              <div className="map-stage-mobile-add">
                <button
                  type="button"
                  className="map-stage-add-row"
                  disabled={!modesCanAdd.ok}
                  title={!modesCanAdd.ok
                    ? t(modesCanAdd.reason === 'limit'
                      ? 'personalMap.stageControl.limitReached'
                      : 'personalMap.stageControl.noPatterns')
                    : undefined}
                  onClick={() => {
                    onOpenModeEditor();
                    setStageDialogOpen(false);
                  }}
                >
                  <Plus size={18} aria-hidden="true" />
                  {t('personalMap.stageControl.addStage')}
                </button>
                {modeToDelete && renderDeleteConfirmation()}
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>
      {announcement && (
        <span className="sr-only" aria-live="polite">{announcement}</span>
      )}
      {compareLegend}
    </div>
  );
}
