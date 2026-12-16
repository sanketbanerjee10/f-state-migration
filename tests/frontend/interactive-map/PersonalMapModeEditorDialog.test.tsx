// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { format } from 'date-fns';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalMapModeEditorDialog } from '@/components/interactive-map/PersonalMapModeEditorDialog';
import type { PersonalMapMode } from '@/lib/personalMapApi';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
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

describe('personal map mode editor dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  const renderEditor = (
    editorRequest: React.ComponentProps<typeof PersonalMapModeEditorDialog>['editorRequest'] = {
      requestId: 1,
    },
    modeList = modes,
    overrides: Partial<React.ComponentProps<typeof PersonalMapModeEditorDialog>> = {},
  ) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <PersonalMapModeEditorDialog
          modes={modeList}
          editorRequest={editorRequest}
          onEditorRequestHandled={vi.fn()}
          onCreateMode={vi.fn().mockResolvedValue(modes[0])}
          onUpdateMode={vi.fn().mockResolvedValue(modes[0])}
          onReorderModes={vi.fn().mockResolvedValue(undefined)}
          onModeCreated={vi.fn()}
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

  const setInputValue = (input: HTMLInputElement, value: string) => {
    const valueSetter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
    act(() => {
      valueSetter?.call(input, value);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
  };

  it('creates a stage mode with a selectable pattern', async () => {
    const newMode: PersonalMapMode = {
      ...modes[0],
      id: 'spring-id',
      kind: 'custom',
      name: 'Spring',
      patternId: 'pattern-04',
      order: 2,
    };
    const onCreateMode = vi.fn().mockResolvedValue(newMode);
    const onModeCreated = vi.fn();
    renderEditor(undefined, modes, { onCreateMode, onModeCreated });

    expect(document.body.querySelector('.personal-map-mode-pattern-slider')).not.toBeNull();
    expect(document.body.querySelector('.personal-map-mode-pattern-01')).toBeNull();
    expect(document.body.querySelector('.personal-map-mode-pattern-02')).toBeNull();
    const input = document.body.querySelector<HTMLInputElement>('.personal-map-mode-editor-form input')!;
    setInputValue(input, 'Spring');
    act(() => {
      document.body.querySelectorAll<HTMLButtonElement>('.personal-map-mode-pattern-option')[1]?.click();
    });

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.personal-map-mode-editor-form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(onCreateMode).toHaveBeenCalledWith({
      name: 'Spring',
      patternId: 'pattern-04',
      startDate: null,
      endDate: null,
    });
    expect(onModeCreated).toHaveBeenCalledWith(newMode);
  });

  it('opens the existing edit form and retains the range calendar and pattern choices', () => {
    const onEditorRequestHandled = vi.fn();
    renderEditor({ requestId: 2, modeId: 'final-id', focusPattern: true }, modes, {
      onEditorRequestHandled,
    });

    expect(document.body.querySelector('.personal-map-mode-pattern-slider')).not.toBeNull();
    expect(document.body.querySelector('.personal-map-mode-editor-date-range__trigger')).not.toBeNull();
    expect(document.body.querySelectorAll('.personal-map-mode-pattern-option')).toHaveLength(10);
    expect(document.body.querySelector('.personal-map-mode-pattern-01')).toBeNull();
    expect(document.body.querySelector('.personal-map-mode-pattern-02')).not.toBeNull();
    expect(onEditorRequestHandled).toHaveBeenCalledOnce();
  });

  it('creates a stage with no representation pattern', async () => {
    const onCreateMode = vi.fn().mockResolvedValue(modes[0]);
    renderEditor({ requestId: 5 }, modes, { onCreateMode });
    const input = document.body.querySelector<HTMLInputElement>('.personal-map-mode-editor-form input')!;
    setInputValue(input, 'Plain');

    act(() => {
      document.body.querySelector<HTMLSpanElement>('.personal-map-mode-pattern-preview.personal-map-mode-pattern-00')
        ?.click();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.personal-map-mode-editor-form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(onCreateMode).toHaveBeenCalledWith({
      name: 'Plain',
      patternId: 'pattern-00',
      startDate: null,
      endDate: null,
    });
  });

  it('uses the existing calendar to save a selected date range', async () => {
    const onCreateMode = vi.fn().mockResolvedValue(modes[0]);
    renderEditor(undefined, modes, { onCreateMode });
    const input = document.body.querySelector<HTMLInputElement>('.personal-map-mode-editor-form input')!;
    setInputValue(input, 'Summer');

    act(() => {
      document.body.querySelector<HTMLButtonElement>('.personal-map-mode-editor-date-range__trigger')?.click();
    });
    const days = document.body.querySelectorAll<HTMLButtonElement>('[data-day]');
    const firstDate = format(new Date(days[0].dataset.day!), 'yyyy-MM-dd');
    const secondDate = format(new Date(days[1].dataset.day!), 'yyyy-MM-dd');
    act(() => days[0].click());
    act(() => days[1].click());

    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.personal-map-mode-editor-form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(onCreateMode).toHaveBeenCalledWith({
      name: 'Summer',
      patternId: 'pattern-03',
      startDate: firstDate,
      endDate: secondDate,
    });
  });

  it('updates a mode when its date range is cleared', async () => {
    const datedModes = [
      modes[0],
      { ...modes[1], startDate: '2030-01-01', endDate: '2030-01-10' },
    ];
    const onUpdateMode = vi.fn().mockResolvedValue(datedModes[1]);
    renderEditor({ requestId: 3, modeId: 'final-id' }, datedModes, { onUpdateMode });

    act(() => {
      document.body.querySelector<HTMLButtonElement>(
        'button[aria-label="personalMap.modeManager.clearDateRange"]',
      )?.click();
    });
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>('.personal-map-mode-editor-form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(onUpdateMode).toHaveBeenCalledWith('final-id', {
      name: 'Final',
      patternId: 'pattern-02',
      startDate: null,
      endDate: null,
    });
  });

  it('shows a danger-zone delete section for custom stages and confirms deletion', async () => {
    const customMode: PersonalMapMode = {
      ...modes[0],
      id: 'custom-id',
      kind: 'custom',
      name: 'Spring',
      patternId: 'pattern-03',
      assignments: [],
    };
    const onDeleteMode = vi.fn().mockResolvedValue(undefined);
    renderEditor(
      { requestId: 4, modeId: 'custom-id' },
      [...modes, customMode],
      { onDeleteMode },
    );

    expect(document.body.querySelector('.personal-map-delete-warning')).not.toBeNull();
    act(() => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-delete-warning button',
      )?.click();
    });

    expect(document.body.querySelector('.personal-map-delete-confirm')).not.toBeNull();
    await act(async () => {
      document.body.querySelector<HTMLButtonElement>(
        '.personal-map-delete-confirm .button-danger',
      )?.click();
      await Promise.resolve();
    });

    expect(onDeleteMode).toHaveBeenCalledWith('custom-id');
  });
});
