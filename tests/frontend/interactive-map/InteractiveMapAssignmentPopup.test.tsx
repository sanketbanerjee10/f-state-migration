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
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAssignmentPopup
          popupRef={React.createRef<HTMLDivElement>()}
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          region={{
            id: 'region-001',
            name: 'Region 1',
            points: [],
            allianceId: null,
          }}
          regionLabel="Region 1"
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
          onRetryAlliances={vi.fn()}
        />,
      );
    });

    const buttons = container.querySelectorAll<HTMLButtonElement>('.map-assignment-options button');
    expect(buttons[0].getAttribute('aria-pressed')).toBe('false');
    expect(buttons[1].getAttribute('aria-pressed')).toBe('true');
    expect(buttons[2].getAttribute('aria-pressed')).toBe('false');

    act(() => buttons[2].click());
    expect(onAssign).toHaveBeenCalledWith('region-001', 'WOLF');
    act(() => buttons[0].click());
    expect(onAssign).toHaveBeenLastCalledWith('region-001', null);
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
});
