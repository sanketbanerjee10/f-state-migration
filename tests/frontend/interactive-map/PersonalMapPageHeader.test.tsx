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

vi.mock('@/components/LanguageSelector', () => ({
  LanguageSelector: () => <button type="button" data-testid="language-selector" />,
}));
vi.mock('@/components/LogoutConfirmation', () => ({
  LogoutConfirmation: ({ children }: React.PropsWithChildren) => <>{children}</>,
}));
vi.mock('@/components/MapImageDownloadButton', () => ({
  MapImageDownloadButton: ({ className }: { className?: string }) => (
    <button type="button" className={className} data-tour="download" />
  ),
}));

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

  it.each([
    ['saved', 'svg.map-save-icon-success'],
    ['error', 'svg.map-save-icon-error'],
  ] as const)('shows the expected icon for %s save state', (state, iconSelector) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          saveAction={{ state, autoSaving: false, save: vi.fn() }}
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
    expect(button?.dataset.saveState).toBe(state);
    expect(button?.querySelector(iconSelector)).not.toBeNull();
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

  it('marks the header download action for mobile hiding and keeps Share available', () => {
    const onShare = vi.fn();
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
          onShare={onShare}
          onSignIn={vi.fn()}
          onSignOut={vi.fn()}
        />,
      );
    });

    expect(container.querySelector(
      '.map-image-download.personal-map-header-download[data-tour="download"]',
    ))
      .not.toBeNull();
    const share = container.querySelector<HTMLButtonElement>('[data-tour="share"]');
    expect(share).not.toBeNull();
    act(() => share?.click());
    expect(onShare).toHaveBeenCalledOnce();
  });

  it('lets account holders switch maps and open the create-map flow', () => {
    const onMapChange = vi.fn();
    const onCreateMap = vi.fn();
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          username="player"
          maps={[
            {
              id: 'map-1',
              mapName: 'Spring campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
            {
              id: 'map-2',
              mapName: 'Fall campaign',
              createdAt: '2026-12-14T00:00:00.000Z',
              updatedAt: '2026-12-14T00:00:00.000Z',
              shareSlug: null,
            },
          ]}
          selectedMapId="map-1"
          onMapChange={onMapChange}
          onCreateMap={onCreateMap}
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          onSignOut={vi.fn()}
        />,
      );
    });

    const selector = container.querySelector<HTMLSelectElement>('#personal-map-selector');
    expect(selector?.value).toBe('map-1');
    expect(selector?.options[0]?.textContent).toBe('Spring campaign');
    act(() => {
      if (selector) selector.value = 'map-2';
      selector?.dispatchEvent(new Event('change', { bubbles: true }));
    });
    expect(onMapChange).toHaveBeenCalledWith('map-2');

    const createButton = container.querySelector<HTMLButtonElement>('.personal-map-create-map-button');
    act(() => createButton?.click());
    expect(onCreateMap).toHaveBeenCalledOnce();
  });

  it('places the language selector before the sign-out action', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <PersonalMapPageHeader
          username="player"
          saveAction={null}
          canvasRef={React.createRef<HTMLCanvasElement | null>()}
          legendRef={React.createRef<HTMLElement | null>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null) | null>()}
          onShare={vi.fn()}
          onSignIn={vi.fn()}
          onSignOut={vi.fn()}
        />,
      );
    });

    const actions = container.querySelector('.interactive-map-header-actions');
    const languageSelector = container.querySelector('[data-testid="language-selector"]');
    const signOut = container.querySelector('.personal-map-sign-out');
    expect(actions).not.toBeNull();
    expect(languageSelector).not.toBeNull();
    expect(signOut).not.toBeNull();
    const actionOrder = Array.from(actions?.children ?? []);
    expect(actionOrder.indexOf(languageSelector!)).toBeLessThan(actionOrder.indexOf(signOut!));
  });
});
