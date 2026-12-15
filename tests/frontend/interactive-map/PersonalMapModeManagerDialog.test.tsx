// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { format } from 'date-fns';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { PersonalMapModeManagerDialog } from '@/components/interactive-map/PersonalMapModeManagerDialog';
import type { PersonalMapMode } from '@/lib/personalMapApi';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('sonner', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}));

const modes: PersonalMapMode[] = [
  {
    id: 'initial-id',
    kind: 'initial',
    name: 'Initial',
    patternId: 'pattern-01',
    startDate: null,
    endDate: null,
    order: 0,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: '',
    updatedAt: '',
  },
  {
    id: 'final-id',
    kind: 'final',
    name: 'Final',
    patternId: 'pattern-02',
    startDate: null,
    endDate: null,
    order: 1,
    assignmentsVersion: 0,
    assignments: [],
    createdAt: '',
    updatedAt: '',
  },
];

describe('personal map mode manager', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  const renderManager = (
    modeList = modes,
    overrides: Partial<React.ComponentProps<typeof PersonalMapModeManagerDialog>> = {},
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <PersonalMapModeManagerDialog
          open
          modes={modeList}
          onOpenChange={vi.fn()}
          onCreateMode={vi.fn().mockResolvedValue(modes[0])}
          onUpdateMode={vi.fn().mockResolvedValue(modes[0])}
          onReorderModes={vi.fn().mockResolvedValue(undefined)}
          onDeleteMode={vi.fn().mockResolvedValue(undefined)}
          onModeCreated={vi.fn()}
          onModeDeleted={vi.fn()}
          {...overrides}
        />,
      );
    });
  };

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('creates a new mode with an available pattern and reports the saved mode', async () => {
    const newMode: PersonalMapMode = {
      ...modes[0],
      id: 'spring-id',
      kind: 'custom',
      name: 'Spring',
      patternId: 'pattern-03',
      order: 2,
    };
    const onCreateMode = vi.fn().mockResolvedValue(newMode);
    const onModeCreated = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapModeManagerDialog
          open
          modes={modes}
          onOpenChange={vi.fn()}
          onCreateMode={onCreateMode}
          onUpdateMode={vi.fn()}
          onReorderModes={vi.fn()}
          onDeleteMode={vi.fn()}
          onModeCreated={onModeCreated}
          onModeDeleted={vi.fn()}
        />,
      );
    });

    const addButton = document.body.querySelector<HTMLButtonElement>(
      '.personal-map-mode-manager-footer button',
    )!;
    expect(addButton.classList.contains('button-primary')).toBe(true);
    act(() => addButton.click());

    const nameInput = document.body.querySelector<HTMLInputElement>(
      '.personal-map-mode-manager-form input:not([type="date"])',
    )!;
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      valueSetter?.call(nameInput, 'Spring');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const submitButton = document.body.querySelector<HTMLButtonElement>(
      '.personal-map-mode-manager-form button[type="submit"]',
    )!;
    await act(async () => {
      submitButton.click();
      await Promise.resolve();
    });

    expect(onCreateMode).toHaveBeenCalledWith({
      name: 'Spring',
      patternId: 'pattern-03',
      startDate: null,
      endDate: null,
    });
    expect(onModeCreated).toHaveBeenCalledWith(newMode);
    expect(toast.success).toHaveBeenCalledWith('personalMap.modeManager.modeAdded');
    expect(document.body.textContent).not.toContain('personalMap.modeManager.modeAdded');
    expect(document.body.querySelectorAll('.personal-map-mode-manager-row')).toHaveLength(2);
  });

  it('selects and saves a date range from the calendar popover', async () => {
    const onCreateMode = vi.fn().mockResolvedValue(modes[0]);
    renderManager(modes, { onCreateMode });

    act(() => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-mode-manager-footer button',
      )?.click();
    });

    const nameInput = document.body.querySelector<HTMLInputElement>(
      '.personal-map-mode-manager-form input:not([type="date"])',
    )!;
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      valueSetter?.call(nameInput, 'Summer');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    act(() => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-mode-manager-date-range__trigger',
      )?.click();
    });

    const firstDay = document.body.querySelector<HTMLButtonElement>('[data-day]')!;
    const firstDate = format(new Date(firstDay.dataset.day!), 'yyyy-MM-dd');
    act(() => firstDay.click());

    const secondDay = document.body.querySelectorAll<HTMLButtonElement>('[data-day]')[1];
    const secondDate = format(new Date(secondDay.dataset.day!), 'yyyy-MM-dd');
    act(() => secondDay.click());

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-mode-manager-form button[type="submit"]',
      )?.click();
      await Promise.resolve();
    });

    expect(onCreateMode).toHaveBeenCalledWith({
      name: 'Summer',
      patternId: 'pattern-03',
      startDate: firstDate,
      endDate: secondDate,
    });
  });

  it('clears the selected date range from the field control', async () => {
    const datedModes = [
      modes[0],
      { ...modes[1], startDate: '2030-01-01', endDate: '2030-01-10' },
    ];
    const onUpdateMode = vi.fn().mockResolvedValue(datedModes[1]);
    renderManager(datedModes, { onUpdateMode });

    const finalRow = document.body.querySelectorAll('.personal-map-mode-manager-row')[1];
    const editButton = finalRow.querySelector<HTMLButtonElement>(
      'button[aria-label="personalMap.modeManager.edit"]',
    )!;
    act(() => editButton.click());
    const clearButton = document.body.querySelector<HTMLButtonElement>(
      'button[aria-label="personalMap.modeManager.clearDateRange"]',
    )!;
    expect(clearButton.parentElement?.classList.contains(
      'personal-map-mode-manager-date-range__control',
    )).toBe(true);
    act(() => clearButton.click());
    expect(document.body.querySelector('.personal-map-mode-manager-date-range__selected')).toBeNull();

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-mode-manager-form button[type="submit"]',
      )?.click();
      await Promise.resolve();
    });

    expect(onUpdateMode).toHaveBeenCalledWith('final-id', {
      name: 'Final',
      patternId: 'pattern-02',
      startDate: null,
      endDate: null,
    });
  });

  it('shows each name once and hides the date separator when a mode has no dates', () => {
    const datedModes = [
      modes[0],
      { ...modes[1], startDate: '2030-01-01' },
    ];
    renderManager(datedModes);

    const rows = document.body.querySelectorAll('.personal-map-mode-manager-row');
    expect(rows[0].querySelectorAll('strong')).toHaveLength(1);
    expect(rows[0].querySelector('strong')?.textContent).toBe('Initial');
    expect(rows[0].querySelector('.personal-map-mode-manager-row__separator')).toBeNull();
    expect(rows[0].querySelector('.personal-map-mode-manager-row__date')).toBeNull();
    expect(rows[1].querySelectorAll('strong')).toHaveLength(1);
    expect(rows[1].querySelector('.personal-map-mode-manager-row__separator')?.textContent).toBe('·');
    expect(rows[1].querySelector('.personal-map-mode-manager-row__date')?.textContent)
      .toBe('personalMap.modeManager.startsOn');
  });

  it('opens editing in a separate dialog with visual pattern options', () => {
    renderManager();

    const finalRow = document.body.querySelectorAll('.personal-map-mode-manager-row')[1];
    const editButton = finalRow.querySelector<HTMLButtonElement>(
      'button[aria-label="personalMap.modeManager.edit"]',
    )!;
    act(() => editButton.click());

    const editor = document.body.querySelector('.personal-map-mode-editor-dialog');
    expect(editor).not.toBeNull();
    expect(editor?.querySelector('select')).toBeNull();
    expect(editor?.querySelectorAll('.personal-map-mode-pattern-option')).toHaveLength(9);
    expect(editor?.querySelector('.personal-map-mode-manager-form__actions .button-secondary'))
      .not.toBeNull();
    expect(editor?.querySelector('.personal-map-mode-manager-form__actions .button-primary'))
      .not.toBeNull();

    const patternOption = [...(editor?.querySelectorAll<HTMLButtonElement>(
      '.personal-map-mode-pattern-option',
    ) ?? [])].find((option) => option.getAttribute('aria-pressed') === 'false');
    expect(patternOption?.textContent).toBe('');
    expect(patternOption?.getAttribute('aria-label')).toContain('personalMap.modeManager.patternOption');
    expect(patternOption?.getAttribute('aria-pressed')).toBe('false');
    act(() => patternOption?.click());
    expect(patternOption?.getAttribute('aria-pressed')).toBe('true');
  });

  it('scrolls previews by pointer dragging without displaying pattern names', () => {
    renderManager();
    const finalRow = document.body.querySelectorAll('.personal-map-mode-manager-row')[1];
    act(() => {
      finalRow.querySelector<HTMLButtonElement>(
        'button[aria-label="personalMap.modeManager.edit"]',
      )?.click();
    });

    const track = document.body.querySelector<HTMLDivElement>(
      '.personal-map-mode-pattern-slider__track',
    )!;
    const setPointerCapture = vi.fn();
    Object.defineProperty(track, 'setPointerCapture', { value: setPointerCapture });
    const createPointerEvent = (type: string, clientX: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        pointerType: { value: 'mouse' },
        isPrimary: { value: true },
        clientX: { value: clientX },
        button: { value: 0 },
      });
      return event;
    };

    act(() => {
      track.dispatchEvent(createPointerEvent('pointerdown', 180));
      track.dispatchEvent(createPointerEvent('pointermove', 80));
      track.dispatchEvent(createPointerEvent('pointerup', 80));
    });

    expect(track.scrollLeft).toBe(100);
    expect(setPointerCapture).toHaveBeenCalledWith(1);
    expect(track.classList.contains('is-dragging')).toBe(false);
    expect(track.querySelector('.personal-map-mode-pattern-option')?.textContent).toBe('');

    const unselectedOption = [...track.querySelectorAll<HTMLButtonElement>(
      '.personal-map-mode-pattern-option',
    )].find((option) => option.getAttribute('aria-pressed') === 'false')!;
    act(() => unselectedOption.dispatchEvent(new MouseEvent('click', {
      bubbles: true,
      cancelable: true,
    })));
    expect(unselectedOption.getAttribute('aria-pressed')).toBe('false');
  });

  it('allows renaming an auto-created built-in mode', async () => {
    const renamedMode = { ...modes[0], name: 'Opening' };
    const onUpdateMode = vi.fn().mockResolvedValue(renamedMode);
    renderManager(modes, { onUpdateMode });

    const initialRow = document.body.querySelector('.personal-map-mode-manager-row')!;
    const editButton = initialRow.querySelector<HTMLButtonElement>(
      'button[aria-label="personalMap.modeManager.edit"]',
    )!;
    act(() => editButton.click());

    const nameInput = document.body.querySelector<HTMLInputElement>(
      '.personal-map-mode-manager-form input:not([type="date"])',
    )!;
    expect(nameInput.disabled).toBe(false);
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      valueSetter?.call(nameInput, 'Opening');
      nameInput.dispatchEvent(new Event('input', { bubbles: true }));
    });

    const submitButton = document.body.querySelector<HTMLButtonElement>(
      '.personal-map-mode-manager-form button[type="submit"]',
    )!;
    await act(async () => {
      submitButton.click();
      await Promise.resolve();
    });

    expect(onUpdateMode).toHaveBeenCalledWith('initial-id', {
      name: 'Opening',
      patternId: 'pattern-01',
      startDate: null,
      endDate: null,
    });
  });

  it('reorders modes with the sortable keyboard controls', async () => {
    const onReorderModes = vi.fn().mockResolvedValue(undefined);
    renderManager(modes, { onReorderModes });

    const rows = document.body.querySelectorAll<HTMLElement>('.personal-map-mode-manager-row');
    const dragHandle = rows[0].querySelector<HTMLButtonElement>('[data-mode-drag-handle]')!;
    await act(async () => {
      dragHandle.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        code: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }));
      await Promise.resolve();
    });

    expect(onReorderModes).toHaveBeenCalledWith(['final-id', 'initial-id']);
  });

  it('updates order immediately and does not show a success notice', async () => {
    let resolveReorder = () => {};
    const savePending = new Promise<void>((resolve) => {
      resolveReorder = resolve;
    });
    const onReorderModes = vi.fn(() => savePending);
    renderManager(modes, { onReorderModes });

    const dragHandle = document.querySelector<HTMLButtonElement>(
      '.personal-map-mode-manager-row [data-mode-drag-handle]',
    )!;
    act(() => dragHandle.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      cancelable: true,
    })));

    const modeNames = [...document.querySelectorAll('.personal-map-mode-manager-row strong')]
      .map((element) => element.textContent);
    expect(modeNames).toEqual(['Final', 'Initial']);
    expect(onReorderModes).toHaveBeenCalledWith(['final-id', 'initial-id']);
    expect(document.body.textContent).not.toContain('personalMap.modeManager.orderSaved');

    await act(async () => {
      resolveReorder();
      await savePending;
    });
  });

  it('restores the prior order and shows a toast when saving order fails', async () => {
    vi.mocked(toast.error).mockClear();
    const onReorderModes = vi.fn().mockRejectedValue(new Error('Order save failed'));
    renderManager(modes, { onReorderModes });

    const dragHandle = document.querySelector<HTMLButtonElement>(
      '.personal-map-mode-manager-row [data-mode-drag-handle]',
    )!;
    await act(async () => {
      dragHandle.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'ArrowDown',
        bubbles: true,
        cancelable: true,
      }));
      await Promise.resolve();
    });

    const modeNames = [...document.querySelectorAll('.personal-map-mode-manager-row strong')]
      .map((element) => element.textContent);
    expect(modeNames).toEqual(['Initial', 'Final']);
    expect(toast.error).toHaveBeenCalledWith('Order save failed');
  });
});
