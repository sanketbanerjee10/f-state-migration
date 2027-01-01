// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { InteractiveMapAllianceDeleteConfirmation } from '@/components/interactive-map/InteractiveMapAllianceDialogs';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { name?: string; locationCount?: number; regionCount?: number }) => {
      if (key === 'personalMap.deletePlayerFallbackName') return 'player';
      if (key === 'personalMap.deletePlayerConfirmTitle') return `Delete ${options?.name}?`;
      if (key === 'personalMap.deletePlayerConfirm') {
        return `This player has ${options?.locationCount} map locations assigned.`;
      }
      if (key === 'personalMap.deletePlayerAction') return 'Delete';
      if (key === 'personalMap.deleteAllianceConfirmTitle') {
        return `Delete alliance ${options?.name}?`;
      }
      if (key === 'personalMap.deleteAllianceConfirm') {
        return `This alliance is assigned to ${options?.regionCount} regions.`;
      }
      return key;
    },
  }),
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('interactive map alliance deletion confirmation', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('uses player-specific confirmation copy and a fallback for unnamed players', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAllianceDeleteConfirmation
          open
          allianceName=""
          assignedRegionCount={0}
          playerCentric
          error={null}
          busy={false}
          onOpenChange={vi.fn()}
          onConfirm={vi.fn()}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="alertdialog"]');
    expect(dialog?.textContent).toContain('Delete player?');
    expect(dialog?.textContent).toContain('This player has 0 map locations assigned.');
    expect(dialog?.querySelectorAll('button')[1]?.textContent).toBe('Delete');
    expect(dialog?.textContent).not.toContain('alliance');
  });

  it('runs the confirmed delete action without letting the alert auto-close early', () => {
    const onConfirm = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <InteractiveMapAllianceDeleteConfirmation
          open
          allianceName="Player One"
          assignedRegionCount={0}
          playerCentric
          error={null}
          busy={false}
          onOpenChange={vi.fn()}
          onConfirm={onConfirm}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="alertdialog"]');
    act(() => {
      dialog?.querySelectorAll('button')[1]
        ?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(onConfirm).toHaveBeenCalledOnce();
  });
});
