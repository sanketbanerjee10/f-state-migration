// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InteractiveMapAssignmentPopup } from '@/components/interactive-map/InteractiveMapAssignmentPopup';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('interactive map alliance assignment popup', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('exposes multi-select state and emits the selected alliance to toggle', () => {
    const onAssign = vi.fn();
    const onTogglePin = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAssignmentPopup
          popupRef={React.createRef<HTMLDivElement>()}
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          isPinned={false}
          region={{
            id: 'region-001',
            name: 'Region 1',
            points: [],
            allianceId: null,
          }}
          regionLabel="Region 1"
          showCoordinates={false}
          selectedRegionCount={1}
          allianceTags={['NOVA']}
          isUnassigned={false}
          alliances={[
            { id: 1, tag: 'NOVA', name: 'Nova', color: '#E53935' },
            { id: 2, tag: 'WOLF', name: 'Wolves', color: '#336699' },
          ]}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          mapMode="final"
          stageAllianceTags={{ initial: [], final: [] }}
          stageAllianceUnassigned={{ initial: false, final: false }}
          isSaving={false}
          isPersonalMap={false}
          allianceLimitReached={false}
          onAssign={onAssign}
          onAddAlliance={vi.fn()}
          onDismiss={vi.fn()}
          onMove={vi.fn()}
          onTogglePin={onTogglePin}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('.map-assignment-popup-header strong')?.textContent).toBe('Region 1');
    const buttons = container.querySelectorAll<HTMLButtonElement>('.map-assignment-options button');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[2].getAttribute('aria-pressed')).toBe('false');

    act(() => buttons[2].click());
    expect(onAssign).toHaveBeenCalledWith('region-001', 'WOLF');
    act(() => buttons[0].click());
    expect(onAssign).toHaveBeenLastCalledWith('region-001', null);
    const pinButton = container.querySelector<HTMLButtonElement>('.map-assignment-pin');
    expect(pinButton?.getAttribute('aria-pressed')).toBe('false');
    act(() => pinButton?.click());
    expect(onTogglePin).toHaveBeenCalledOnce();
  });

  it('keeps Initial and Final assignment pickers independent in Compare', () => {
    const onAssign = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAssignmentPopup
          popupRef={React.createRef<HTMLDivElement>()}
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          isPinned={false}
          region={{
            id: 'region-001',
            name: 'Region 1',
            points: [],
            allianceId: null,
          }}
          regionLabel="Region 1"
          selectedRegionCount={1}
          allianceTags={[]}
          isUnassigned={false}
          stageAllianceTags={{ initial: ['NOVA'], final: ['WOLF'] }}
          stageAllianceUnassigned={{ initial: false, final: false }}
          alliances={[
            { id: 1, tag: 'NOVA', name: 'Nova', color: '#E53935' },
            { id: 2, tag: 'WOLF', name: 'Wolves', color: '#336699' },
          ]}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          mapMode="both"
          isSaving={false}
          isPersonalMap={false}
          allianceLimitReached={false}
          onAssign={onAssign}
          onAddAlliance={vi.fn()}
          onDismiss={vi.fn()}
          onMove={vi.fn()}
          onTogglePin={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    const rows = container.querySelectorAll('.map-assignment-stage-row');
    expect(rows).toHaveLength(2);
    const initialButtons = rows[0].querySelectorAll<HTMLButtonElement>('.map-assignment-options button');
    const finalButtons = rows[1].querySelectorAll<HTMLButtonElement>('.map-assignment-options button');
    expect(initialButtons[1].getAttribute('aria-pressed')).toBe('true');
    expect(finalButtons[2].getAttribute('aria-pressed')).toBe('true');

    act(() => initialButtons[2].click());
    act(() => finalButtons[1].click());
    expect(onAssign).toHaveBeenNthCalledWith(1, 'region-001', 'WOLF', 'initial');
    expect(onAssign).toHaveBeenNthCalledWith(2, 'region-001', 'NOVA', 'final');
  });

  it('shows the add-alliance empty state for personal maps', () => {
    const onAddAlliance = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAssignmentPopup
          popupRef={React.createRef<HTMLDivElement>()}
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          isPinned={false}
          region={{ id: 'region-001', name: 'Region 1', points: [], allianceId: null }}
          regionLabel="Region 1"
          selectedRegionCount={1}
          allianceTags={[]}
          isUnassigned
          alliances={[]}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          mapMode="final"
          stageAllianceTags={{ initial: [], final: [] }}
          stageAllianceUnassigned={{ initial: false, final: false }}
          isSaving={false}
          isPersonalMap
          allianceLimitReached={false}
          onAssign={vi.fn()}
          onAddAlliance={onAddAlliance}
          onDismiss={vi.fn()}
          onMove={vi.fn()}
          onTogglePin={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('[data-testid="map-alliance-empty"]')?.textContent)
      .toContain('personalMap.emptyAlliancePrompt');
    const addButton = Array.from(container.querySelectorAll('button'))
      .find((button) => button.textContent?.includes('personalMap.addAlliance'));
    expect(addButton).toBeDefined();
    act(() => addButton?.click());
    expect(onAddAlliance).toHaveBeenCalledOnce();
  });

  it('supports touch scrolling and long-press dragging from alliance options', () => {
    const onMove = vi.fn();
    const onAssign = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAssignmentPopup
          popupRef={React.createRef<HTMLDivElement>()}
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          isPinned={false}
          region={{ id: 'region-001', name: 'Region 1', points: [], allianceId: null }}
          regionLabel="Region 1"
          selectedRegionCount={1}
          allianceTags={[]}
          isUnassigned
          alliances={[{ id: 1, tag: 'NOVA', name: 'Nova', color: '#E53935' }]}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          mapMode="final"
          stageAllianceTags={{ initial: [], final: [] }}
          stageAllianceUnassigned={{ initial: false, final: false }}
          isSaving={false}
          isPersonalMap={false}
          allianceLimitReached={false}
          onAssign={onAssign}
          onAddAlliance={vi.fn()}
          onDismiss={vi.fn()}
          onMove={onMove}
          onTogglePin={vi.fn()}
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    const popup = container.querySelector<HTMLElement>('.map-assignment-popup');
    const assignmentButton = container.querySelector<HTMLButtonElement>('.map-assignment-options button');
    const options = container.querySelector<HTMLElement>('.map-assignment-options');
    if (!popup || !assignmentButton || !options) throw new Error('Assignment options were not rendered');
    Object.defineProperty(popup, 'setPointerCapture', { value: vi.fn() });
    Object.defineProperty(options, 'scrollHeight', { value: 400 });
    Object.defineProperty(options, 'clientHeight', { value: 100 });
    const now = vi.spyOn(Date, 'now').mockReturnValue(1000);
    const dispatchPointerEvent = (type: string, x: number, y: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true });
      Object.defineProperties(event, {
        pointerId: { value: 1 },
        pointerType: { value: 'touch' },
        clientX: { value: x },
        clientY: { value: y },
        button: { value: 0 },
      });
      act(() => {
        if (type === 'pointerdown') assignmentButton.dispatchEvent(event);
        else window.dispatchEvent(event);
      });
    };

    dispatchPointerEvent('pointerdown', 20, 30);
    dispatchPointerEvent('pointermove', 20, 0);
    expect(options.scrollTop).toBe(30);
    expect(onMove).not.toHaveBeenCalled();
    dispatchPointerEvent('pointerup', 20, 0);

    now.mockReturnValue(2000);
    dispatchPointerEvent('pointerdown', 20, 30);
    now.mockReturnValue(2400);
    dispatchPointerEvent('pointermove', 50, 70);
    expect(onMove).toHaveBeenCalledWith(40, 60);
    dispatchPointerEvent('pointerup', 50, 70);
    act(() => assignmentButton.click());
    expect(onAssign).not.toHaveBeenCalled();
    now.mockRestore();
  });
});
