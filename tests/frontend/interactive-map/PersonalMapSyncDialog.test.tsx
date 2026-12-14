// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalMapSyncDialog } from '@/components/interactive-map/PersonalMapSyncDialog';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('personal map sync dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('offers both conflict choices and invokes the selected action', () => {
    const onUseAccountMap = vi.fn();
    const onUseLocalMap = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapSyncDialog
          open
          mode="conflict"
          busy={false}
          busyAction={null}
          error={null}
          onOpenChange={vi.fn()}
          onUseAccountMap={onUseAccountMap}
          onUseLocalMap={onUseLocalMap}
          onRetry={vi.fn()}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLDivElement;
    const buttons = [...dialog.querySelectorAll('button')];
    expect(dialog.textContent).toContain('personalMap.mapSyncConflictDescription');
    expect(dialog.textContent).toContain('personalMap.or');
    expect(buttons.map((button) => button.textContent)).toContain('personalMap.mapSyncKeepAccount');
    expect(buttons.map((button) => button.textContent)).toContain('personalMap.mapSyncKeepDevice');

    act(() => buttons.find((button) => button.textContent === 'personalMap.mapSyncKeepDevice')?.click());
    expect(onUseLocalMap).toHaveBeenCalledOnce();
    expect(onUseAccountMap).not.toHaveBeenCalled();
  });

  it('shows a spinner and working label on the selected sync option', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapSyncDialog
          open
          mode="conflict"
          busy
          busyAction="local"
          error={null}
          onOpenChange={vi.fn()}
          onUseAccountMap={vi.fn()}
          onUseLocalMap={vi.fn()}
          onRetry={vi.fn()}
        />,
      );
    });

    const dialog = document.body.querySelector('[role="dialog"]') as HTMLDivElement;
    const localButton = [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('personalMap.mapSyncKeepDevice'));
    const accountButton = [...dialog.querySelectorAll('button')]
      .find((button) => button.textContent?.includes('personalMap.mapSyncKeepAccount'));

    expect(localButton?.disabled).toBe(true);
    expect(localButton?.getAttribute('aria-busy')).toBe('true');
    expect(localButton?.textContent).toContain('game.account.working');
    expect(localButton?.querySelector('.map-account-spinner')).not.toBeNull();
    expect(accountButton?.querySelector('.map-account-spinner')).toBeNull();
  });
});
