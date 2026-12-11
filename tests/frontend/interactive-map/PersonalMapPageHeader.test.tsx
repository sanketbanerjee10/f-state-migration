// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalMapPageHeader } from '@/components/interactive-map/PersonalMapPageHeader';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('wouter', () => ({
  Link: ({ children, href, ...props }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a href={typeof href === 'string' ? href : undefined} {...props}>{children}</a>
  ),
}));

vi.mock('@/components/LanguageSelector', () => ({ LanguageSelector: () => null }));
vi.mock('@/components/LogoutConfirmation', () => ({
  LogoutConfirmation: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
vi.mock('@/components/MapImageDownloadButton', () => ({ MapImageDownloadButton: () => null }));

describe('personal map page header save button', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('stays enabled and explains automatic syncing while the map is saving', () => {
    const save = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={{ state: 'saving', autoSaving: true, save }}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          onSignOut={vi.fn()}
        />,
      );
    });

    const button = container.querySelector<HTMLButtonElement>('.personal-map-toolbar-save');
    expect(button?.disabled).toBe(false);
    expect(button?.title).toBe('personalMap.autoSavingMap');

    act(() => button?.click());
    expect(save).toHaveBeenCalledOnce();
  });

  it('shows a sign-in action when no account is present', () => {
    const signIn = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={signIn}
          onSignOut={vi.fn()}
        />,
      );
    });

    const button = [...container.querySelectorAll('button')]
      .find((candidate) => candidate.textContent?.includes('game.account.signIn'));
    expect(button).toBeDefined();

    act(() => button?.click());
    expect(signIn).toHaveBeenCalledOnce();
  });
});
