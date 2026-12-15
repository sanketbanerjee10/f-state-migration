import {
  useCallback,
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
  horizontalListSortingStrategy,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  ArrowLeftRight,
  ChevronDown,
  Ellipsis,
  Pencil,
  Plus,
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Popover,
  PopoverAnchor,
  PopoverContent,
} from '@/components/ui/popover';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {
  canAddMode,
  COUNTER_VISIBLE_FROM,
  formatDateSummary,
  MAX_MODES,
  neighborAfterDelete,
  reorderCustom,
  sortModes,
  type MapStageMode,
} from '@/lib/mapStageLogic';
import type { PersonalMapModePatternId } from '@/lib/personalMapApi';

type StagePopover = { type: 'delete'; modeId: string };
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
  onOpenModeEditor: (modeId?: string, focusPattern?: boolean) => void;
  onSelectMode: (modeId: string) => void;
  onCompareChange: (compare: boolean) => void;
}

interface StageModeItemProps {
  mode: MapStageMode;
  selected: boolean;
  compare: boolean;
  included: boolean;
  canManage: boolean;
  mobile: boolean;
  tabIndex: number;
  dateSummary: string | null;
  includedDescriptionId: string;
  buttonRef: (node: HTMLButtonElement | null) => void;
  onSelect: () => void;
  onFocus: () => void;
  onDoubleClick: (element: HTMLElement) => void;
  onKeyDown: (event: KeyboardEvent<HTMLButtonElement>) => void;
  onMenuAction: (action: StageAction, element: HTMLElement | null) => void;
  onMenuOpen: (element: HTMLElement | null) => void;
}

function useStageMobile(): boolean {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    if (!window.matchMedia) return;
    const query = window.matchMedia('(max-width: 639px)');
    const update = () => setIsMobile(query.matches);
    update();
    query.addEventListener?.('change', update);
    return () => query.removeEventListener?.('change', update);
  }, []);

  return isMobile;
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
  selected,
  compare,
  included,
  canManage,
  mobile,
  tabIndex,
  dateSummary,
  includedDescriptionId,
  buttonRef,
  onSelect,
  onFocus,
  onDoubleClick,
  onKeyDown,
  onMenuAction,
  onMenuOpen,
}: StageModeItemProps) {
  const { t } = useTranslation();
  const sortable = useSortable({
    id: mode.id,
    disabled: !canManage || mode.kind !== 'custom',
  });
  const { attributes, isDragging, listeners, setNodeRef, transform, transition } = sortable;
  const descriptionIds = [
    included ? includedDescriptionId : '',
    dateSummary && !selected && !mobile ? `${includedDescriptionId}-date-${mode.id}` : '',
  ].filter(Boolean).join(' ') || undefined;

  return (
    <div
      ref={setNodeRef}
      className={[
        mobile ? 'map-stage-mobile-row' : 'map-stage-tab-item',
        isDragging ? 'is-dragging' : '',
        included ? 'is-included' : '',
      ].filter(Boolean).join(' ')}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
      role="presentation"
    >
      <button
        {...attributes}
        {...listeners}
        ref={buttonRef}
        type="button"
        className={[
          mobile ? 'map-stage-mobile-option' : 'map-stage-tab',
          selected ? 'is-selected' : '',
          included ? 'is-included' : '',
        ].filter(Boolean).join(' ')}
        role={mobile ? 'radio' : 'tab'}
        aria-selected={mobile ? undefined : selected}
        aria-checked={mobile ? selected : undefined}
        aria-describedby={descriptionIds}
        aria-label={mobile ? undefined : mode.name}
        tabIndex={tabIndex}
        title={!selected && dateSummary ? `${mode.name} · ${dateSummary}` : mode.name}
        onClick={onSelect}
        onFocus={onFocus}
        onDoubleClick={(event) => onDoubleClick(event.currentTarget)}
        onKeyDown={onKeyDown}
        style={{ touchAction: mobile ? 'pan-x' : 'pan-y' }}
      >
        <PatternDot patternId={mode.patternId} />
        <span className="map-stage-tab-copy">
          <span className="map-stage-tab-name">{mode.name}</span>
          {selected && dateSummary && (
            <span className="map-stage-tab-date">{dateSummary}</span>
          )}
        </span>
      </button>
      {canManage && (mobile || selected) && mode.kind !== 'custom' && (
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
      {canManage && (mobile || selected) && mode.kind === 'custom' && (
        <StageMenu
          mode={mode}
          onAction={onMenuAction}
          onOpen={onMenuOpen}
        />
      )}
      {!selected && dateSummary && !mobile && (
        <span
          className="sr-only"
          id={`${includedDescriptionId}-date-${mode.id}`}
        >
          {dateSummary}
        </span>
      )}
    </div>
  );
}

function StageMenu({
  mode,
  onAction,
  onOpen,
}: {
  mode: MapStageMode;
  onAction: (action: StageAction, element: HTMLElement | null) => void;
  onOpen: (element: HTMLElement | null) => void;
}) {
  const { t } = useTranslation();
  const triggerRef = useRef<HTMLButtonElement>(null);

  return (
    <DropdownMenu onOpenChange={(open) => {
      if (open) onOpen(triggerRef.current);
    }}>
      <DropdownMenuTrigger asChild>
        <button
          ref={triggerRef}
          type="button"
          className="map-stage-options"
          aria-label={t('personalMap.stageControl.optionsFor', { name: mode.name })}
          title={t('personalMap.stageControl.options')}
          onClick={(event) => event.stopPropagation()}
        >
          <Ellipsis size={17} aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="map-stage-menu">
        <DropdownMenuItem onSelect={() => onAction('edit', triggerRef.current)}>
          {t('personalMap.stageControl.editMode', { name: mode.name })}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onAction('pattern', triggerRef.current)}>
          {t('personalMap.stageControl.changePatternFor', { name: mode.name })}
        </DropdownMenuItem>
        {mode.kind === 'custom' && (
          <DropdownMenuItem
            className="map-stage-menu-delete"
            onSelect={() => onAction('delete', triggerRef.current)}
          >
            {t('personalMap.stageControl.deleteMode', { name: mode.name })}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function MapStageControl({
  modes,
  selectedModeId,
  compare,
  canManage,
  actions,
  onOpenModeEditor,
  onSelectMode,
  onCompareChange,
}: MapStageControlProps) {
  const { t, i18n } = useTranslation();
  const isMobile = useStageMobile();
  const persistedModes = useMemo(() => sortModes(modes), [modes]);
  const [optimisticModes, setOptimisticModes] = useState<MapStageMode[] | null>(null);
  const visibleModes = optimisticModes ?? persistedModes;
  const initialMode = visibleModes.find((mode) => mode.kind === 'initial') ?? visibleModes[0];
  const finalMode = visibleModes.find((mode) => mode.kind === 'final') ?? visibleModes.at(-1);
  const customModes = visibleModes.filter((mode) => mode.kind === 'custom');
  const focusedModeId = selectedModeId ?? initialMode?.id ?? '';
  const [lastFocusedModeId, setLastFocusedModeId] = useState(focusedModeId);
  const [announcement, setAnnouncement] = useState('');
  const [activePopover, setActivePopover] = useState<StagePopover | null>(null);
  const [popoverAnchor, setPopoverAnchor] = useState<{ left: number; top: number } | null>(null);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [operationError, setOperationError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [deletingModeId, setDeletingModeId] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const tabsRef = useRef(new Map<string, HTMLButtonElement>());
  const highlightTrackRef = useRef<HTMLDivElement>(null);
  const [highlight, setHighlight] = useState<{ x: number; width: number } | null>(null);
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
  const deleteModeId = activePopover?.type === 'delete'
    ? activePopover.modeId
    : deletingModeId;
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
        void actionsRef.current?.deleteMode(modeId).catch((error: unknown) => {
          toast.error(error instanceof Error
            ? error.message
            : translationRef.current('personalMap.stageControl.deleteFailed'));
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
        void actionsRef.current?.deleteMode(modeId).catch((error: unknown) => {
          toast.error(error instanceof Error
            ? error.message
            : translationRef.current('personalMap.stageControl.deleteFailed'));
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
    setLastFocusedModeId(selectedModeId);
    const selectedTab = tabsRef.current.get(selectedModeId);
    selectedTab?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }, [selectedModeId]);

  useEffect(() => {
    const updateHighlight = () => {
      if (compare || !selectedModeId || isMobile) {
        setHighlight(null);
        return;
      }
      const tab = tabsRef.current.get(selectedModeId);
      const track = highlightTrackRef.current;
      if (!tab || !track) return;
      const tabRect = tab.getBoundingClientRect();
      const trackRect = track.getBoundingClientRect();
      setHighlight({ x: tabRect.left - trackRect.left + track.scrollLeft, width: tabRect.width });
    };
    updateHighlight();
    const track = highlightTrackRef.current;
    const selectedTab = selectedModeId ? tabsRef.current.get(selectedModeId) : null;
    if (!track || !window.ResizeObserver) return;
    const observer = new ResizeObserver(updateHighlight);
    observer.observe(track);
    if (selectedTab) observer.observe(selectedTab);
    return () => observer.disconnect();
  }, [compare, isMobile, selectedModeId, visibleModes]);

  const closePopover = useCallback(() => {
    if (isSaving) return;
    setActivePopover(null);
    setPopoverAnchor(null);
    setOperationError('');
  }, [isSaving]);

  const currentModes = () => optimisticModes ?? persistedModes;
  const measureAnchor = (element: HTMLElement | null) => {
    if (!element) return;
    const rect = element.getBoundingClientRect();
    setPopoverAnchor({ left: rect.left, top: rect.bottom });
  };

  const openDeletePopover = (modeId: string, element: HTMLElement | null) => {
    measureAnchor(element);
    setOperationError('');
    if (isMobile) {
      setDeletingModeId(modeId);
      return;
    }
    setActivePopover({ type: 'delete', modeId });
  };

  const restorePopover = () => {
    setActivePopover(null);
    setPopoverAnchor(null);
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
    } catch (error) {
      setOptimisticModes(previousModes);
      toast.error(error instanceof Error ? error.message : t('personalMap.stageControl.reorderFailed'));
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
    setAnnouncement(t('personalMap.stageControl.reorderAnnouncement', {
      name: modesNow.find((mode) => mode.id === modeId)?.name ?? '',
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
    } catch (error) {
      if (restoreOnFailure && mountedRef.current) {
        setOptimisticModes((current) => sortModes([
          ...(current ?? persistedModes).filter((item) => item.id !== modeId),
          mode,
        ]));
      }
      toast.error(error instanceof Error ? error.message : t('personalMap.stageControl.deleteFailed'));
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
        restorePopover();
      } catch (error) {
        setOptimisticModes(before);
        setOperationError(error instanceof Error ? error.message : t('personalMap.stageControl.deleteFailed'));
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
    restorePopover();
    setMobileSheetOpen(false);
  };

  const openStageAction = (action: StageAction, modeId: string, element: HTMLElement | null) => {
    if (!canManage) return;
    if (action === 'delete') {
      openDeletePopover(modeId, element);
      return;
    }
    onOpenModeEditor(modeId, action === 'pattern');
    if (isMobile) setMobileSheetOpen(false);
  };

  const compareControl = (
    <button
      type="button"
      className={`map-stage-compare${compare ? ' is-on' : ''}`}
      role="switch"
      aria-checked={compare}
      aria-describedby="map-stage-compare-help"
      onClick={() => onCompareChange(!compare)}
      title={t('personalMap.stageControl.compareHelp')}
    >
      <ArrowLeftRight size={15} aria-hidden="true" />
      <span>{t('personalMap.stageControl.compare')}</span>
      <span className="map-stage-switch-thumb" aria-hidden="true" />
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
        <button type="button" className="map-stage-secondary" disabled={isSaving} onClick={restorePopover}>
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

  const stageList = (mobile: boolean) => (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
      <SortableContext
        items={customModes.map((mode) => mode.id)}
        strategy={mobile ? verticalListSortingStrategy : horizontalListSortingStrategy}
      >
        <div
          ref={mobile ? undefined : listRef}
          className={mobile ? 'map-stage-mobile-list' : 'map-stage-tab-scroll'}
          role={mobile ? 'radiogroup' : 'tablist'}
          aria-label={t('personalMap.stageControl.mapStages')}
        >
          {!mobile && (
            <div className="map-stage-tab-track" ref={highlightTrackRef}>
              {highlight && !compare && (
                <span
                  className="map-stage-active-highlight"
                  aria-hidden="true"
                  style={{
                    width: highlight.width,
                    transform: `translateX(${highlight.x}px)`,
                  }}
                />
              )}
              {visibleModes.map((mode) => (
                <StageModeItem
                  key={mode.id}
                  mode={mode}
                  selected={!compare && selectedModeId === mode.id}
                  compare={compare}
                  included={compare && (mode.kind === 'initial' || mode.kind === 'final')}
                  canManage={canManage}
                  mobile={false}
                  tabIndex={lastFocusedModeId === mode.id || (!selectedModeId && mode.id === initialMode?.id)
                    ? 0
                    : -1}
                  dateSummary={formatDateSummary(mode.startDate, mode.endDate, i18n.language)}
                  includedDescriptionId="map-stage-included-description"
                  buttonRef={(node) => {
                    if (node) tabsRef.current.set(mode.id, node);
                    else tabsRef.current.delete(mode.id);
                  }}
                  onSelect={() => {
                    setLastFocusedModeId(mode.id);
                    onSelectMode(mode.id);
                  }}
                  onFocus={() => {
                    setLastFocusedModeId(mode.id);
                    onSelectMode(mode.id);
                  }}
                  onDoubleClick={() => onOpenModeEditor(mode.id)}
                  onKeyDown={(event) => handleTabKeyDown(event, mode)}
                  onMenuOpen={measureAnchor}
                  onMenuAction={(action, element) => openStageAction(action, mode.id, element)}
                />
              ))}
            </div>
          )}
          {mobile && visibleModes.map((mode) => (
            <StageModeItem
              key={mode.id}
              mode={mode}
              selected={!compare && selectedModeId === mode.id}
              compare={compare}
              included={compare && (mode.kind === 'initial' || mode.kind === 'final')}
              canManage={canManage}
              mobile
              tabIndex={0}
              dateSummary={formatDateSummary(mode.startDate, mode.endDate, i18n.language)}
              includedDescriptionId="map-stage-included-description"
              buttonRef={(node) => {
                if (node) tabsRef.current.set(mode.id, node);
                else tabsRef.current.delete(mode.id);
              }}
              onSelect={() => {
                onSelectMode(mode.id);
                setLastFocusedModeId(mode.id);
                setMobileSheetOpen(false);
              }}
              onFocus={() => {}}
              onDoubleClick={() => {}}
              onKeyDown={(event) => handleTabKeyDown(event, mode)}
              onMenuOpen={measureAnchor}
              onMenuAction={(action, element) => openStageAction(action, mode.id, element)}
            />
          ))}
        </div>
      </SortableContext>
    </DndContext>
  );

  const currentStageName = compare
    ? t('personalMap.stageControl.compare')
    : visibleModes.find((mode) => mode.id === selectedModeId)?.name ?? initialMode?.name ?? '';
  const currentStagePattern = compare
    ? null
    : visibleModes.find((mode) => mode.id === selectedModeId)?.patternId ?? initialMode?.patternId;
  const compareLegend = compare && initialMode && finalMode && (
    <div
      className="map-stage-compare-legend"
      aria-label={t('personalMap.stageControl.compareLegend')}
    >
      <PatternDot patternId={initialMode.patternId} label={t('personalMap.stageControl.initialStriped')} />
      <span>{t('pages.leadership.map.assignmentModes.initial')}</span>
      <span aria-hidden="true">·</span>
      <PatternDot patternId={finalMode.patternId} label={t('personalMap.stageControl.finalSolid')} />
      <span>{t('pages.leadership.map.assignmentModes.final')}</span>
    </div>
  );

  return (
    <>
      {isMobile ? (
        <div className="map-stage-control map-stage-control-mobile" data-tour="map-modes">
          <button
            type="button"
            className="map-stage-mobile-trigger"
            aria-haspopup="dialog"
            aria-expanded={mobileSheetOpen}
            onClick={() => setMobileSheetOpen(true)}
          >
            {currentStagePattern && <PatternDot patternId={currentStagePattern} />}
            <span>{currentStageName}</span>
            <ChevronDown size={16} aria-hidden="true" />
          </button>
          <Sheet open={mobileSheetOpen} onOpenChange={(open) => {
            if (!isSaving) setMobileSheetOpen(open);
          }}>
            <SheetContent side="bottom" className="map-stage-sheet">
              <SheetHeader>
                <SheetTitle>{t('personalMap.stageControl.mapStages')}</SheetTitle>
                <SheetDescription>{t('personalMap.stageControl.compareHelp')}</SheetDescription>
              </SheetHeader>
                <span id="map-stage-included-description" className="sr-only">
                  {t('personalMap.stageControl.includedInCompare')}
                </span>
              {stageList(true)}
              {compareControl}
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
                      setMobileSheetOpen(false);
                    }}
                  >
                    <Plus size={18} aria-hidden="true" />
                    {t('personalMap.stageControl.addStage')}
                  </button>
                  {modeToDelete && renderDeleteConfirmation()}
                </div>
              )}
            </SheetContent>
          </Sheet>
          <span id="map-stage-compare-help" className="sr-only">
            {t('personalMap.stageControl.compareHelp')}
          </span>
          {compareLegend}
        </div>
      ) : (
        <div className="map-stage-control" data-tour="map-modes">
          <div className="map-stage-pill">
            <span id="map-stage-included-description" className="sr-only">
              {t('personalMap.stageControl.includedInCompare')}
            </span>
            <div className="map-stage-scroll-edge">
              {stageList(false)}
            </div>
            {canManage && (
              <div className="map-stage-add-wrap">
                <button
                  type="button"
                  className="map-stage-add"
                  aria-label={t('personalMap.stageControl.addStage')}
                  disabled={!modesCanAdd.ok}
                  title={!modesCanAdd.ok
                    ? t(modesCanAdd.reason === 'limit'
                      ? 'personalMap.stageControl.limitReached'
                      : 'personalMap.stageControl.noPatterns')
                    : t('personalMap.stageControl.addStage')}
                  onClick={() => {
                    if (modesCanAdd.ok) onOpenModeEditor();
                  }}
                >
                  <Plus size={17} aria-hidden="true" />
                </button>
                {visibleModes.length >= COUNTER_VISIBLE_FROM && (
                  <span className="map-stage-count">{visibleModes.length}/{MAX_MODES}</span>
                )}
              </div>
            )}
            <span className="map-stage-divider" aria-hidden="true" />
            {compareControl}
          </div>
          <span id="map-stage-compare-help" className="sr-only">
            {t('personalMap.stageControl.compareHelp')}
          </span>
          {announcement && (
            <span className="sr-only" aria-live="polite">{announcement}</span>
          )}
          {compareLegend}
          <Popover open={Boolean(activePopover)} onOpenChange={(open) => {
            if (!open) closePopover();
          }}>
            {popoverAnchor && (
              <PopoverAnchor asChild>
                <span
                  className="map-stage-popover-anchor"
                  style={{ left: popoverAnchor.left, top: popoverAnchor.top }}
                  aria-hidden="true"
                />
              </PopoverAnchor>
            )}
            <PopoverContent
              className="map-stage-popover"
              align="start"
              side="bottom"
              onEscapeKeyDown={(event) => {
                if (isSaving) event.preventDefault();
              }}
              onInteractOutside={(event) => {
                if (isSaving) event.preventDefault();
              }}
            >
              {activePopover?.type === 'delete' ? renderDeleteConfirmation() : null}
            </PopoverContent>
          </Popover>
        </div>
      )}
    </>
  );
}
