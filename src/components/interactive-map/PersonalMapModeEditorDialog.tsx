import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { format, parseISO } from 'date-fns';
import type { DateRange } from 'react-day-picker';
import { toast } from 'sonner';
import { AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Calendar } from '@/components/ui/calendar';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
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
import {
  PERSONAL_MAP_MODE_PATTERN_IDS,
  type PersonalMapMode,
  type PersonalMapModePatternId,
} from '@/lib/personalMapApi';
import { placeByDate, sortModes } from '@/lib/mapStageLogic';

type ModeInput = Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>;

interface PersonalMapModeEditorDialogProps {
  modes: PersonalMapMode[];
  editorRequest: {
    requestId: number;
    modeId?: string;
    focusPattern?: boolean;
    hidePatternPicker?: boolean;
  } | null;
  onEditorRequestHandled: () => void;
  onCreateMode: (input: ModeInput) => Promise<PersonalMapMode>;
  onUpdateMode: (modeId: string, input: ModeInput) => Promise<PersonalMapMode>;
  onDeleteMode?: (modeId: string) => Promise<void>;
  onReorderModes: (modeIds: string[]) => Promise<void>;
  onModeCreated: (mode: PersonalMapMode) => void;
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

export function PersonalMapModeEditorDialog({
  modes,
  editorRequest,
  onEditorRequestHandled,
  onCreateMode,
  onUpdateMode,
  onDeleteMode,
  onReorderModes,
  onModeCreated,
}: PersonalMapModeEditorDialogProps) {
  const { t } = useTranslation();
  const translationRef = useRef(t);
  translationRef.current = t;
  const [editingMode, setEditingMode] = useState<PersonalMapMode | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [modeName, setModeName] = useState('');
  const [patternId, setPatternId] = useState<PersonalMapModePatternId>('pattern-01');
  const [hidePatternPicker, setHidePatternPicker] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const selectedDateRange = useMemo<DateRange>(() => ({
    from: startDate ? parseISO(startDate) : undefined,
    to: endDate ? parseISO(endDate) : undefined,
  }), [startDate, endDate]);
  const [formError, setFormError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [isPatternDragging, setIsPatternDragging] = useState(false);
  const patternSliderRef = useRef<HTMLDivElement>(null);
  const focusPatternOnOpenRef = useRef(false);
  const patternDragRef = useRef<{
    pointerId: number;
    startX: number;
    startScrollLeft: number;
    moved: boolean;
  } | null>(null);
  const suppressPatternClickRef = useRef(false);

  const availablePatterns = useMemo(
    () => PERSONAL_MAP_MODE_PATTERN_IDS.filter((pattern) =>
      !modes.some((mode) => mode.id !== editingMode?.id && mode.patternId === pattern)),
    [editingMode?.id, modes],
  );

  useEffect(() => {
    if (!isOpen || !focusPatternOnOpenRef.current) return;
    patternSliderRef.current?.focus();
    focusPatternOnOpenRef.current = false;
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const selectedPattern = patternSliderRef.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    selectedPattern?.scrollIntoView?.({ block: 'nearest', inline: 'nearest', behavior: 'smooth' });
  }, [availablePatterns, isOpen, patternId]);

  const resetForm = () => {
    setDeleteConfirmOpen(false);
    setEditingMode(null);
    setIsOpen(false);
    setHidePatternPicker(false);
    setModeName('');
    setStartDate('');
    setEndDate('');
    setFormError(null);
  };

  const startAddingMode = useCallback((hidePicker = false) => {
    const firstAvailablePattern = PERSONAL_MAP_MODE_PATTERN_IDS.find((pattern) =>
      !modes.some((mode) => mode.patternId === pattern));
    if (!firstAvailablePattern) {
      toast.error(translationRef.current('personalMap.stageControl.noPatterns'));
      return;
    }
    setEditingMode(null);
    setHidePatternPicker(hidePicker);
    setIsOpen(true);
    setModeName('');
    setPatternId(firstAvailablePattern);
    setStartDate('');
    setEndDate('');
    setFormError(null);
  }, [modes]);

  const startEditingMode = useCallback((mode: PersonalMapMode) => {
    setEditingMode(mode);
    setHidePatternPicker(false);
    setIsOpen(true);
    setModeName(mode.name);
    setPatternId(mode.patternId);
    setStartDate(mode.startDate ?? '');
    setEndDate(mode.endDate ?? '');
    setFormError(null);
  }, []);

  useEffect(() => {
    if (!editorRequest) return;
    focusPatternOnOpenRef.current = Boolean(editorRequest.focusPattern);
    if (editorRequest.modeId) {
      const mode = modes.find(({ id }) => id === editorRequest.modeId);
      if (mode) startEditingMode(mode);
      else toast.error(translationRef.current('personalMap.modeManager.modeUnavailable'));
    } else {
      startAddingMode(Boolean(editorRequest.hidePatternPicker));
    }
    onEditorRequestHandled();
  }, [editorRequest, modes, onEditorRequestHandled, startAddingMode, startEditingMode]);

  const saveModeOrder = async (modeIds: string[]) => {
    try {
      await onReorderModes(modeIds);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : t('personalMap.modeManager.orderFailed'));
    }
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
      ['both', 'compare'].includes(normalizedName)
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
    const input: ModeInput = {
      name,
      patternId,
      startDate: startDate || null,
      endDate: endDate || null,
    };
    try {
      if (editingMode) {
        const updatedMode = await onUpdateMode(editingMode.id, input);
        if (editingMode.startDate !== updatedMode.startDate) {
          const updatedModes = modes.map((mode) =>
            mode.id === updatedMode.id ? { ...mode, ...updatedMode } : mode);
          const nextModes = updatedMode.startDate
            ? placeByDate(updatedModes, updatedMode.id)
            : sortModes(updatedModes);
          const nextOrder = nextModes.map((mode) => mode.id);
          const currentOrder = sortModes(updatedModes).map((mode) => mode.id);
          if (nextOrder.some((modeId, index) => modeId !== currentOrder[index])) {
            await saveModeOrder(nextOrder);
          }
        }
      } else {
        const mode = await onCreateMode(input);
        onModeCreated(mode);
        if (mode.startDate) {
          const modesAfterAdd = sortModes([...modes, mode]);
          const nextModes = placeByDate(modesAfterAdd, mode.id);
          const nextOrder = nextModes.map((item) => item.id);
          if (nextOrder.some((modeId, index) => modeId !== modesAfterAdd[index]?.id)) {
            await saveModeOrder(nextOrder);
          }
        }
      }
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error ? error.message : t('personalMap.modeManager.saveFailed'));
    } finally {
      setIsSaving(false);
    }
  };

  const confirmDeleteMode = async () => {
    if (!editingMode || editingMode.kind !== 'custom' || !onDeleteMode) return;
    setIsSaving(true);
    setFormError(null);
    try {
      await onDeleteMode(editingMode.id);
      resetForm();
    } catch (error) {
      setFormError(error instanceof Error
        ? error.message
        : t('personalMap.modeManager.deleteFailed'));
    } finally {
      setIsSaving(false);
      setDeleteConfirmOpen(false);
    }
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

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(nextOpen) => {
        if (isSaving) return;
        if (nextOpen) setIsOpen(true);
        else resetForm();
      }}
    >
      <DialogContent className="personal-map-mode-editor-dialog">
        <DialogHeader>
          <DialogTitle>
            {editingMode
              ? t('personalMap.modeManager.editMode')
              : t('personalMap.modeManager.addMode')}
          </DialogTitle>
          <DialogDescription>{t('personalMap.modeManager.editorDescription')}</DialogDescription>
        </DialogHeader>
        <form className="personal-map-mode-editor-form" onSubmit={(event) => { void submitMode(event); }}>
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
          {!hidePatternPicker && (
            <>
              <div className="personal-map-mode-editor-pattern-label">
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
                  tabIndex={-1}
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
            </>
          )}
          <div className="personal-map-mode-editor-date-range">
            <span className="personal-map-mode-editor-date-range__label">
              {t('personalMap.modeManager.dateRangePicker')}
            </span>
            <Popover>
              <div
                className={`personal-map-mode-editor-date-range__control${startDate || endDate ? ' has-clear' : ''}`}
              >
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    className="personal-map-mode-editor-date-range__trigger"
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
                      className="personal-map-mode-editor-date-range__calendar-icon"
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
                    className="personal-map-mode-editor-date-range__clear"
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
                className="personal-map-mode-editor-date-range__popover p-0"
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
          {formError && <p className="personal-map-mode-editor-error" role="alert">{formError}</p>}
          <div className="personal-map-mode-editor-form__actions">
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
        {editingMode?.kind === 'custom' && onDeleteMode && (
          <section className="personal-map-delete-warning">
            <div className="personal-map-delete-warning__content">
              <div className="personal-map-delete-warning__heading">
                <AlertTriangle className="personal-map-delete-warning__icon" size={18} aria-hidden="true" />
                <strong>{t('personalMap.modeManager.deleteWarningTitle')}</strong>
              </div>
              <p>{t('personalMap.modeManager.deleteWarning', { name: editingMode.name })}</p>
            </div>
            <button
              type="button"
              className="button button-danger"
              onClick={() => setDeleteConfirmOpen(true)}
              disabled={isSaving}
            >
              {t('common.actions.remove')}
            </button>
          </section>
        )}
        {editingMode?.kind === 'custom' && (
          <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
            <AlertDialogContent
              className="personal-map-dialog personal-map-delete-confirm"
              onOverlayClick={() => {
                if (!isSaving) setDeleteConfirmOpen(false);
              }}
            >
              <AlertDialogHeader className="personal-map-delete-confirm__header">
                <AlertDialogTitle className="personal-map-delete-confirm__title">
                  {t('personalMap.modeManager.deleteConfirmTitle', { name: editingMode.name })}
                </AlertDialogTitle>
                <AlertDialogDescription className="personal-map-delete-confirm__description">
                  {t('personalMap.modeManager.deleteConfirm', {
                    count: editingMode.assignments?.length ?? 0,
                  })}
                </AlertDialogDescription>
              </AlertDialogHeader>
              {formError && <p className="personal-map-form-error" role="alert">{formError}</p>}
              <AlertDialogFooter className="personal-map-delete-confirm__footer">
                <AlertDialogCancel className="button button-secondary" disabled={isSaving}>
                  {t('common.actions.cancel')}
                </AlertDialogCancel>
                <AlertDialogAction
                  className="button button-danger"
                  disabled={isSaving}
                  onClick={(event) => {
                    event.preventDefault();
                    void confirmDeleteMode();
                  }}
                >
                  {isSaving ? t('common.actions.saving') : t('common.actions.remove')}
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </DialogContent>
    </Dialog>
  );
}
