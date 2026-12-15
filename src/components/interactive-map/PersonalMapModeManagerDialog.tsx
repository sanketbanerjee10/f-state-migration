import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { format, parseISO } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { toast } from 'sonner';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  PERSONAL_MAP_MODE_PATTERN_IDS,
  type PersonalMapMode,
  type PersonalMapModePatternId,
} from '@/lib/personalMapApi';

const MAX_PERSONAL_MAP_MODES = 10;

type ModeInput = Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>;

interface PersonalMapModeManagerDialogProps {
  open: boolean;
  modes: PersonalMapMode[];
  onOpenChange: (open: boolean) => void;
  onCreateMode: (input: ModeInput) => Promise<PersonalMapMode>;
  onUpdateMode: (modeId: string, input: ModeInput) => Promise<PersonalMapMode>;
  onReorderModes: (modeIds: string[]) => Promise<void>;
  onDeleteMode: (modeId: string) => Promise<void>;
  onModeCreated: (mode: PersonalMapMode) => void;
  onModeDeleted: (modeId: string) => void;
}

function getPatternNumber(patternId: PersonalMapModePatternId): string {
  return patternId.slice(-2);
}

function canonicalizeModeName(name: string): string {
  return name.normalize('NFKC').trim().toUpperCase().toLowerCase().normalize('NFKC');
}

function getPatternName(patternId: PersonalMapModePatternId, t: TFunction): string {
  return t(`personalMap.modeManager.patternNames.${patternId}`);
}

function modeDateSummary(mode: PersonalMapMode, t: TFunction): string {
  if (!mode.startDate && !mode.endDate) return '';
  if (mode.startDate && mode.endDate) {
    return t('personalMap.modeManager.dateRange', {
      start: mode.startDate,
      end: mode.endDate,
    });
  }
  return mode.startDate
    ? t('personalMap.modeManager.startsOn', { date: mode.startDate })
    : t('personalMap.modeManager.endsOn', { date: mode.endDate });
}

interface SortableModeRowProps {
  mode: PersonalMapMode;
  index: number;
  t: TFunction;
  isOrdering: boolean;
  isSaving: boolean;
  isDeleting: boolean;
  onDragKeyDown: (event: KeyboardEvent<HTMLButtonElement>, index: number) => void;
  onEdit: (mode: PersonalMapMode) => void;
  onDelete: (mode: PersonalMapMode) => void;
}

function SortableModeRow({
  mode,
  index,
  t,
  isOrdering,
  isSaving,
  isDeleting,
  onDragKeyDown,
  onEdit,
  onDelete,
}: SortableModeRowProps) {
  const {
    attributes,
    isDragging,
    isOver,
    listeners,
    setNodeRef,
    transform,
    transition,
  } = useSortable({ id: mode.id, disabled: isOrdering });

  return (
    <div
      ref={setNodeRef}
      className={[
        'personal-map-mode-manager-row',
        isDragging ? 'is-dragging' : '',
        isOver && !isDragging ? 'is-drop-target' : '',
      ].filter(Boolean).join(' ')}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
      }}
    >
      <span
        className={`personal-map-mode-pattern-preview personal-map-mode-pattern-${getPatternNumber(mode.patternId)}`}
        aria-label={t('personalMap.modeManager.patternLabel', {
          number: getPatternNumber(mode.patternId),
          name: getPatternName(mode.patternId, t),
        })}
        role="img"
      />
      <div className="personal-map-mode-manager-row__details">
        <strong>{mode.name}</strong>
        {modeDateSummary(mode, t) && (
          <>
            <span className="personal-map-mode-manager-row__separator" aria-hidden="true">·</span>
            <span className="personal-map-mode-manager-row__date">{modeDateSummary(mode, t)}</span>
          </>
        )}
      </div>
      <div className="personal-map-mode-manager-row__actions">
        <Button
          {...attributes}
          {...listeners}
          type="button"
          variant="ghost"
          size="icon"
          className="personal-map-mode-manager-drag-handle"
          aria-label={t('personalMap.modeManager.dragMode', { name: mode.name })}
          title={t('personalMap.modeManager.dragKeyboardHint')}
          disabled={isOrdering}
          style={{ touchAction: 'none' }}
          data-mode-drag-handle
          onKeyDown={(event) => onDragKeyDown(event, index)}
        >
          <GripVertical size={18} aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={t('personalMap.modeManager.edit', { name: mode.name })}
          disabled={isSaving || isOrdering || isDeleting}
          onClick={() => onEdit(mode)}
        >
          <Pencil size={16} aria-hidden="true" />
        </Button>
        {mode.kind === 'custom' && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            aria-label={t('personalMap.modeManager.delete', { name: mode.name })}
            disabled={isSaving || isOrdering || isDeleting}
            onClick={() => onDelete(mode)}
          >
            <Trash2 size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
    </div>
  );
}

export function PersonalMapModeManagerDialog({
  open,
  modes,
  onOpenChange,
  onCreateMode,
  onUpdateMode,
  onReorderModes,
  onDeleteMode,
  onModeCreated,
  onModeDeleted,
}: PersonalMapModeManagerDialogProps) {
  const { t } = useTranslation();
  const persistedModes = useMemo(() => [...modes].sort((a, b) => a.order - b.order), [modes]);
  const [optimisticOrder, setOptimisticOrder] = useState<string[] | null>(null);
  const orderedModes = useMemo(() => {
    if (!optimisticOrder) return persistedModes;
    const modesById = new Map(persistedModes.map((mode) => [mode.id, mode]));
    const orderedIds = new Set(optimisticOrder);
    return [
      ...optimisticOrder.flatMap((modeId) => {
        const mode = modesById.get(modeId);
        return mode ? [mode] : [];
      }),
      ...persistedModes.filter((mode) => !orderedIds.has(mode.id)),
    ];
  }, [optimisticOrder, persistedModes]);
  const [editingMode, setEditingMode] = useState<PersonalMapMode | null>(null);
  const [isModeEditorOpen, setIsModeEditorOpen] = useState(false);
  const [modeName, setModeName] = useState('');
  const [patternId, setPatternId] = useState<PersonalMapModePatternId>('pattern-01');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const selectedDateRange = useMemo<DateRange>(() => ({
    from: startDate ? parseISO(startDate) : undefined,
    to: endDate ? parseISO(endDate) : undefined,
  }), [startDate, endDate]);
  const [formError, setFormError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isOrdering, setIsOrdering] = useState(false);
  const [deletingMode, setDeletingMode] = useState<PersonalMapMode | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const activeDragModeIdRef = useRef<string | null>(null);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  const [isPatternDragging, setIsPatternDragging] = useState(false);
  const patternSliderRef = useRef<HTMLDivElement>(null);
  const patternDragRef = useRef<{
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressPatternClickRef = useRef(false);

  useEffect(() => {
    if (!open) {
      setEditingMode(null);
      setIsModeEditorOpen(false);
      setFormError(null);
      setActionError(null);
      setDeletingMode(null);
      setOptimisticOrder(null);
      return;
    }
  }, [open]);

  useEffect(() => {
    if (
      optimisticOrder
      && persistedModes.length === optimisticOrder.length
      && persistedModes.every((mode, index) => mode.id === optimisticOrder[index])
    ) {
      setOptimisticOrder(null);
    }
  }, [optimisticOrder, persistedModes]);

  const availablePatterns = PERSONAL_MAP_MODE_PATTERN_IDS.filter((pattern) =>
    !modes.some((mode) => mode.id !== editingMode?.id && mode.patternId === pattern));

  useEffect(() => {
    if (!isModeEditorOpen) return;
    const selectedPattern = patternSliderRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    selectedPattern?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [availablePatterns, isModeEditorOpen, patternId]);

  const resetForm = () => {
    setEditingMode(null);
    setIsModeEditorOpen(false);
    setModeName('');
    setStartDate('');
    setEndDate('');
    setFormError(null);
  };

  const startAddingMode = () => {
    const firstAvailablePattern = availablePatterns[0];
    if (!firstAvailablePattern) return;
    setEditingMode(null);
    setIsModeEditorOpen(true);
    setModeName('');
    setPatternId(firstAvailablePattern);
    setStartDate('');
    setEndDate('');
    setFormError(null);
    setActionError(null);
  };

  const startEditingMode = (mode: PersonalMapMode) => {
    setEditingMode(mode);
    setIsModeEditorOpen(true);
    setModeName(mode.name);
    setPatternId(mode.patternId);
    setStartDate(mode.startDate ?? '');
    setEndDate(mode.endDate ?? '');
    setFormError(null);
    setActionError(null);
  };

  const submitMode = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = modeName.trim();
    if (!name || [...name].length > 16 || /[\u0000-\u001f\u007f]/u.test(name)) {
      setFormError(t('personalMap.modeManager.nameLengthError'));
      return;
    }
    const normalizedName = canonicalizeModeName(name);
    if (
      normalizedName === 'both'
      && (!editingMode || normalizedName !== canonicalizeModeName(editingMode.name))
    ) {
      setFormError(t('personalMap.modeManager.reservedNameError'));
      return;
    }
    if (modes.some((mode) =>
      mode.id !== editingMode?.id
      && canonicalizeModeName(mode.name) === normalizedName)) {
      setFormError(t('personalMap.modeManager.duplicateNameError'));
      return;
    }
    if (modes.some((mode) => mode.id !== editingMode?.id && mode.patternId === patternId)) {
      setFormError(t('personalMap.modeManager.duplicatePatternError'));
      return;
    }
    if (startDate && endDate && startDate > endDate) {
      setFormError(t('personalMap.modeManager.dateRangeError'));
      return;
    }

    setIsSaving(true);
    setFormError(null);
    setActionError(null);
    const input: ModeInput = {
      name,
      patternId,
      startDate: startDate || null,
      endDate: endDate || null,
    };
    try {
      if (editingMode) {
        const mode = await onUpdateMode(editingMode.id, input);
        toast.success(t('personalMap.modeManager.modeSaved', { name: mode.name }));
      } else {
        const mode = await onCreateMode(input);
        onModeCreated(mode);
        toast.success(t('personalMap.modeManager.modeAdded', { name: mode.name }));
      }
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('personalMap.modeManager.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const saveModeOrder = async (modeIds: string[]) => {
    if (isOrdering) return;
    const previousOrder = orderedModes.map((mode) => mode.id);
    setOptimisticOrder(modeIds);
    setIsOrdering(true);
    setActionError(null);
    try {
      await onReorderModes(modeIds);
    } catch (error) {
      setOptimisticOrder(previousOrder);
      toast.error(error instanceof Error ? error.message : t('personalMap.modeManager.orderFailed'));
    } finally {
      setIsOrdering(false);
    }
  };

  const reorderMode = (index: number, offset: -1 | 1) => {
    const targetIndex = index + offset;
    if (targetIndex < 0 || targetIndex >= orderedModes.length || isOrdering) return;
    const modeIds = orderedModes.map((mode) => mode.id);
    [modeIds[index], modeIds[targetIndex]] = [modeIds[targetIndex], modeIds[index]];
    void saveModeOrder(modeIds);
  };

  const handleDragKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    if (activeDragModeIdRef.current || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown')) return;
    event.preventDefault();
    reorderMode(index, event.key === 'ArrowUp' ? -1 : 1);
  };

  const handleDragEnd = ({ active, over }: DragEndEvent) => {
    activeDragModeIdRef.current = null;
    if (!over || active.id === over.id || isOrdering) return;
    const sourceIndex = orderedModes.findIndex((mode) => mode.id === active.id);
    const targetIndex = orderedModes.findIndex((mode) => mode.id === over.id);
    if (sourceIndex < 0 || targetIndex < 0) return;
    void saveModeOrder(arrayMove(orderedModes, sourceIndex, targetIndex).map((mode) => mode.id));
  };

  const handlePatternPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (!event.isPrimary || event.button !== 0) return;
    patternDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startScrollLeft: event.currentTarget.scrollLeft,
      moved: false,
    };
    suppressPatternClickRef.current = false;
  };

  const handlePatternPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = patternDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const distance = event.clientX - drag.startX;
    if (!drag.moved && Math.abs(distance) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      setIsPatternDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    event.preventDefault();
    event.currentTarget.scrollLeft = drag.startScrollLeft - distance;
  };

  const finishPatternPointer = (event: ReactPointerEvent<HTMLDivElement>) => {
    const drag = patternDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    patternDragRef.current = null;
    if (drag.moved) suppressPatternClickRef.current = true;
    setIsPatternDragging(false);
  };

  const handlePatternClickCapture = (event: ReactMouseEvent<HTMLDivElement>) => {
    if (!suppressPatternClickRef.current) return;
    event.preventDefault();
    event.stopPropagation();
    suppressPatternClickRef.current = false;
  };

  const confirmDeleteMode = async () => {
    if (!deletingMode || isDeleting) return;
    setIsDeleting(true);
    setActionError(null);
    try {
      await onDeleteMode(deletingMode.id);
      onModeDeleted(deletingMode.id);
      toast.success(t('personalMap.modeManager.modeDeleted', { name: deletingMode.name }));
      setDeletingMode(null);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : t('personalMap.modeManager.deleteFailed'));
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(nextOpen) => {
          if (!isSaving && !isOrdering && !isDeleting) onOpenChange(nextOpen);
        }}
      >
        <DialogContent className="personal-map-mode-manager-dialog">
          <DialogHeader>
            <DialogTitle>{t('personalMap.modeManager.title')}</DialogTitle>
            <DialogDescription>{t('personalMap.modeManager.description')}</DialogDescription>
          </DialogHeader>

          <DndContext
            sensors={sensors}
            collisionDetection={closestCenter}
            onDragStart={({ active }) => {
              activeDragModeIdRef.current = String(active.id);
            }}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              activeDragModeIdRef.current = null;
            }}
          >
            <SortableContext
              items={orderedModes.map((mode) => mode.id)}
              strategy={verticalListSortingStrategy}
            >
              <div className="personal-map-mode-manager-list">
                {orderedModes.map((mode, index) => (
                  <SortableModeRow
                    key={mode.id}
                    mode={mode}
                    index={index}
                    t={t}
                    isOrdering={isOrdering}
                    isSaving={isSaving}
                    isDeleting={isDeleting}
                    onDragKeyDown={handleDragKeyDown}
                    onEdit={startEditingMode}
                    onDelete={(selectedMode) => {
                      setDeletingMode(selectedMode);
                      setActionError(null);
                    }}
                  />
                ))}
              </div>
            </SortableContext>
          </DndContext>

          {actionError && <p className="personal-map-mode-manager-error" role="alert">{actionError}</p>}

          <div className="personal-map-mode-manager-footer">
            <span>{t('personalMap.modeManager.modeCount', { count: modes.length, max: MAX_PERSONAL_MAP_MODES })}</span>
            <button
              type="button"
              className="button button-primary"
              onClick={startAddingMode}
              disabled={modes.length >= MAX_PERSONAL_MAP_MODES || availablePatterns.length === 0 || isOrdering}
            >
              <Plus size={16} aria-hidden="true" />
              {t('personalMap.modeManager.addMode')}
            </button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog
        open={isModeEditorOpen}
        onOpenChange={(nextOpen) => {
          if (isSaving) return;
          if (nextOpen) setIsModeEditorOpen(true);
          else resetForm();
        }}
      >
        <DialogContent className="personal-map-mode-editor-dialog">
          <DialogHeader>
            <DialogTitle>
              {editingMode
                ? t('personalMap.modeManager.editMode', { name: editingMode.name })
                : t('personalMap.modeManager.addMode')}
            </DialogTitle>
            <DialogDescription>{t('personalMap.modeManager.editorDescription')}</DialogDescription>
          </DialogHeader>
          <form className="personal-map-mode-manager-form" onSubmit={(event) => { void submitMode(event); }}>
            <label>
              <span>{t('personalMap.modeManager.name')}</span>
              <Input
                autoFocus
                maxLength={32}
                value={modeName}
                onChange={(event) => {
                  setModeName(event.currentTarget.value);
                  setFormError(null);
                }}
                aria-describedby="personal-map-mode-name-hint"
                required
              />
              <small id="personal-map-mode-name-hint">
                {t('personalMap.modeManager.nameHint')}
              </small>
            </label>
            <div className="personal-map-mode-manager-pattern-label">
              {t('personalMap.modeManager.pattern')}
            </div>
            <div
              className="personal-map-mode-pattern-slider"
              role="group"
              aria-label={t('personalMap.modeManager.pattern')}
            >
              <button
                type="button"
                className="personal-map-mode-pattern-slider__scroll"
                aria-label={t('personalMap.modeManager.previousPatterns')}
                onClick={() => patternSliderRef.current?.scrollBy({ left: -180, behavior: 'smooth' })}
              >
                <ChevronLeft size={17} aria-hidden="true" />
              </button>
              <div
                ref={patternSliderRef}
                className={`personal-map-mode-pattern-slider__track${isPatternDragging ? ' is-dragging' : ''}`}
                role="group"
                aria-label={t('personalMap.modeManager.availablePatterns')}
                onPointerDown={handlePatternPointerDown}
                onPointerMove={handlePatternPointerMove}
                onPointerUp={finishPatternPointer}
                onPointerCancel={finishPatternPointer}
                onClickCapture={handlePatternClickCapture}
              >
                {availablePatterns.map((pattern) => (
                  <button
                    type="button"
                    key={pattern}
                    className={`personal-map-mode-pattern-option${patternId === pattern ? ' selected' : ''}`}
                    aria-label={t('personalMap.modeManager.patternOption', {
                      number: getPatternNumber(pattern),
                      name: getPatternName(pattern, t),
                    })}
                    aria-pressed={patternId === pattern}
                    onClick={() => {
                      setPatternId(pattern);
                      setFormError(null);
                    }}
                  >
                    <span
                      className={`personal-map-mode-pattern-preview personal-map-mode-pattern-${getPatternNumber(pattern)}`}
                      aria-hidden="true"
                    />
                  </button>
                ))}
              </div>
              <button
                type="button"
                className="personal-map-mode-pattern-slider__scroll"
                aria-label={t('personalMap.modeManager.nextPatterns')}
                onClick={() => patternSliderRef.current?.scrollBy({ left: 180, behavior: 'smooth' })}
              >
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </div>
            <div className="personal-map-mode-manager-date-range">
              <span className="personal-map-mode-manager-date-range__label">
                {t('personalMap.modeManager.dateRangePicker')}
              </span>
              <Popover>
                <div
                  className={`personal-map-mode-manager-date-range__control${startDate || endDate ? ' has-clear' : ''}`}
                >
                  <PopoverTrigger asChild>
                    <Button
                      type="button"
                      variant="outline"
                      className="personal-map-mode-manager-date-range__trigger"
                      aria-label={t('personalMap.modeManager.chooseDateRange')}
                    >
                      <span>
                        {startDate || endDate
                          ? t('personalMap.modeManager.dateRange', {
                            start: startDate ? format(parseISO(startDate), 'MMM d, yyyy') : '--',
                            end: endDate ? format(parseISO(endDate), 'MMM d, yyyy') : '--',
                          })
                          : t('personalMap.modeManager.chooseDateRange')}
                      </span>
                      <CalendarDays
                        className="personal-map-mode-manager-date-range__calendar-icon"
                        size={16}
                        aria-hidden="true"
                      />
                    </Button>
                  </PopoverTrigger>
                  {(startDate || endDate) && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="personal-map-mode-manager-date-range__clear"
                      aria-label={t('personalMap.modeManager.clearDateRange')}
                      onClick={() => {
                        setStartDate('');
                        setEndDate('');
                        setFormError(null);
                      }}
                    >
                      <X size={15} aria-hidden="true" />
                    </Button>
                  )}
                </div>
                <PopoverContent
                  align="end"
                  className="personal-map-mode-manager-date-range__popover p-0"
                  sideOffset={8}
                >
                  <Calendar
                    mode="range"
                    selected={selectedDateRange}
                    defaultMonth={selectedDateRange.from ?? selectedDateRange.to}
                    numberOfMonths={1}
                    onSelect={(range) => {
                      setStartDate(range?.from ? format(range.from, 'yyyy-MM-dd') : '');
                      setEndDate(range?.to ? format(range.to, 'yyyy-MM-dd') : '');
                      setFormError(null);
                    }}
                  />
                </PopoverContent>
              </Popover>
            </div>
            {formError && <p className="personal-map-mode-manager-error" role="alert">{formError}</p>}
            <div className="personal-map-mode-manager-form__actions">
              <button
                type="button"
                className="button button-secondary"
                disabled={isSaving}
                onClick={resetForm}
              >
                {t('common.actions.cancel')}
              </button>
              <button type="submit" className="button button-primary" disabled={isSaving}>
                {isSaving
                  ? t('common.actions.saving')
                  : editingMode
                    ? t('personalMap.modeManager.saveMode')
                    : t('personalMap.modeManager.addMode')}
              </button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={Boolean(deletingMode)}
        onOpenChange={(nextOpen) => {
          if (!isDeleting && !nextOpen) setDeletingMode(null);
        }}
      >
        <AlertDialogContent
          className="personal-map-mode-delete-dialog"
          onOverlayClick={() => {
            if (!isDeleting) setDeletingMode(null);
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t('personalMap.modeManager.deleteTitle', { name: deletingMode?.name ?? '' })}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t('personalMap.modeManager.deleteWarning', { name: deletingMode?.name ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError && <p className="personal-map-mode-manager-error" role="alert">{actionError}</p>}
          <AlertDialogFooter>
            <AlertDialogCancel disabled={isDeleting}>
              {t('common.actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="button-danger"
              disabled={isDeleting}
              onClick={(event) => {
                event.preventDefault();
                void confirmDeleteMode();
              }}
            >
              {isDeleting
                ? t('personalMap.modeManager.deleting')
                : t('personalMap.modeManager.deleteConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
