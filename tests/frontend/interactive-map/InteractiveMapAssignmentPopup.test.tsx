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
          position={{ x: 10, y: 20, mapPoint: { x: 100, y: 200 } }}
          region={{
            id: 'region-001',
            name: 'Region 1',
            points: [],
            allianceId: null,
          }}
          regionLabel="Region 1"
          allianceTags={['NOVA']}
          alliances={[
            { id: 1, tag: 'NOVA', name: 'Nova', color: '#E53935' },
            { id: 2, tag: 'WOLF', name: 'Wolves', color: '#336699' },
          ]}
          isAllianceLoading={false}
          isAllianceError={false}
          hasAllianceData
          mapMode="final"
          assignmentStage="final"
          isSaving={false}
          isPersonalMap={false}
          onStageChange={vi.fn()}
          onAssign={onAssign}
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
});
