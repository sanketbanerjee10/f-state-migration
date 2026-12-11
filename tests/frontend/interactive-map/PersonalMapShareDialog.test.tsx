// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalMapShareDialog } from '@/components/interactive-map/PersonalMapShareDialog';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('personal map share dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  function renderDialog(
    shareUrl: string | null = 'https://example.test/map/shared/token',
    guestMode = false,
    shareBusy = false,
  ) {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <PersonalMapShareDialog
          open
          onOpenChange={vi.fn()}
          guestMode={guestMode}
          shareUrl={shareUrl}
          shareError={null}
          shareBusy={shareBusy}
          copied={false}
          mapPending={false}
          onCopyLink={vi.fn()}
          onSignUp={vi.fn()}
          canvasRef={React.createRef<HTMLCanvasElement>()}
          legendRef={React.createRef<HTMLElement>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null)>()}
        />,
      );
    });
    return document.body.querySelector('[role="dialog"]') as HTMLDivElement;
  }

  it('shows and allows copying the map link without a sharing toggle', () => {
    const dialog = renderDialog();

    const choices = dialog.querySelector('.personal-map-share-choices');
    const link = dialog.querySelector('.personal-map-share-link');
    expect(choices?.textContent).toContain('pages.leadership.map.downloadImage');
    expect(choices?.querySelector('.personal-map-share-link')).toBe(link);
    expect(dialog.querySelector('input')?.value).toBe('https://example.test/map/shared/token');
    expect(dialog.querySelector('.personal-map-share-link .button')?.getAttribute('aria-label'))
      .toBe('personalMap.copyLink');
    expect(dialog.querySelector('.personal-map-share-link .button svg')).not.toBeNull();
    expect(dialog.textContent).not.toContain('not-found');
    expect(dialog.querySelector('[data-slot="dialog-description"]')).toBeNull();
    expect(dialog.querySelector('button.button-secondary')?.disabled).toBe(false);
    expect(dialog.textContent).not.toContain('enableSharing');
    expect(dialog.textContent).not.toContain('disableSharing');
  });

  it('shows loading while an older map link is being prepared', () => {
    const dialog = renderDialog(null, false, true);

    expect(dialog.textContent).toContain('common.actions.loading');
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();
  });

  it('keeps the create-account choice for guests', () => {
    const dialog = renderDialog(null, true);
    const choices = dialog.querySelector('.personal-map-share-choices');

    expect(choices?.textContent).toContain('pages.leadership.map.downloadImage');
    expect(choices?.textContent).toContain('personalMap.or');
    expect(choices?.textContent).toContain('game.account.createAccount');
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();
    expect(dialog.textContent).toContain('personalMap.accountWelcomeCopy');
  });
});
