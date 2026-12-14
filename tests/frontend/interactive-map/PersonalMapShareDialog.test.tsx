// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PersonalMapShareDialog } from '@/components/interactive-map/PersonalMapShareDialog';

const { isSlugAvailable } = vi.hoisted(() => ({
  isSlugAvailable: vi.fn(),
}));

vi.mock('@/lib/personalMapApi', () => ({
  isPersonalMapShareSlugAvailable: isSlugAvailable,
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('personal map share dialog', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    vi.useRealTimers();
    vi.clearAllMocks();
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  function renderDialog(
    shareUrl: string | null = 'https://example.test/map/shared/token',
    guestMode = false,
    shareBusy = false,
    onSaveShareSlug = vi.fn().mockResolvedValue(undefined),
    shareSlug: string | null = 'token',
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
          mapId="map-1"
          shareUrl={shareUrl}
          shareSlug={shareSlug}
          shareError={null}
          shareBusy={shareBusy}
          copied={false}
          mapPending={false}
          onCopyLink={vi.fn()}
          onSaveShareSlug={onSaveShareSlug}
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
    const dialog = renderDialog(
      'https://example.test/map/shared/c287d447-f970-47e7-943b-86a32fa1ae50',
      false,
      false,
      undefined,
      null,
    );

    const choices = dialog.querySelector('.personal-map-share-choices');
    const link = dialog.querySelector('.personal-map-share-link');
    expect(choices?.textContent).toContain('pages.leadership.map.downloadImage');
    expect(choices?.querySelector('.personal-map-share-link')).toBe(link);
    expect(dialog.querySelector('.personal-map-share-link-heading-copy')?.textContent)
      .toContain('personalMap.shareLinkExplanation');
    expect(dialog.querySelector('.personal-map-share-link-value')?.textContent)
      .toBe('https://example.test/map/shared/c287d447-f970-47e7-943b-86a32fa1ae50');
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

  it('lets the edit action return to the link and discard the draft', () => {
    const dialog = renderDialog();

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button')?.click();
    });

    const editButton = dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button');
    const input = dialog.querySelector<HTMLInputElement>('#personal-map-share-slug');
    expect(editButton?.textContent).toContain('personalMap.cancelShareUrlEdit');
    expect(input).not.toBeNull();

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'draft-map');
      input.dispatchEvent(new Event('input', { bubbles: true }));
      editButton?.click();
    });

    expect(dialog.querySelector('#personal-map-share-slug')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-link-value')?.textContent)
      .toBe('https://example.test/map/shared/token');
    expect(editButton?.textContent).toContain('personalMap.editShareUrl');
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

  it('checks a custom slug and saves it in the expanded editor', async () => {
    vi.useFakeTimers();
    isSlugAvailable.mockResolvedValue(true);
    const saveSlug = vi.fn().mockResolvedValue(undefined);
    const dialog = renderDialog(undefined, false, false, saveSlug);

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button')?.click();
    });
    const input = dialog.querySelector<HTMLInputElement>('#personal-map-share-slug');
    expect(input).not.toBeNull();
    expect(input?.value).toBe('token');
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();
    expect(dialog.textContent).not.toContain('personalMap.customizeShareUrl');
    expect(dialog.querySelector('.personal-map-share-slug-actions')).toBeNull();
    expect(dialog.querySelector('#personal-map-share-slug-feedback')).not.toBeNull();

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'custom-map');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });

    expect(isSlugAvailable).toHaveBeenCalledWith('map-1', 'custom-map', expect.any(AbortSignal));
    expect(dialog.querySelector<HTMLButtonElement>('.personal-map-share-slug-confirm')?.disabled).toBe(false);
    expect(dialog.querySelector('.personal-map-share-slug-confirm')?.getAttribute('aria-label'))
      .toBe('personalMap.confirmShareUrl');

    await act(async () => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-slug-confirm')?.click();
      await Promise.resolve();
    });
    expect(saveSlug).toHaveBeenCalledWith('custom-map');
    expect(dialog.querySelector('#personal-map-share-slug')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-slug-confirm')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-link')).not.toBeNull();
    expect(dialog.querySelector('.personal-map-share-link .button')?.getAttribute('aria-label'))
      .toBe('personalMap.copyLink');
  });

  it('shows a taken slug error and keeps the confirmation disabled', async () => {
    vi.useFakeTimers();
    isSlugAvailable.mockResolvedValue(false);
    const dialog = renderDialog();

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button')?.click();
    });
    const input = dialog.querySelector<HTMLInputElement>('#personal-map-share-slug');
    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'bad--slug');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(dialog.textContent).toContain('personalMap.shareSlugInvalid');
    expect(dialog.querySelector<HTMLButtonElement>('.personal-map-share-slug-confirm')?.disabled).toBe(true);

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'taken-map');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(350);
    });
    expect(dialog.textContent).toContain('personalMap.shareSlugTaken');
    expect(dialog.querySelector<HTMLButtonElement>('.personal-map-share-slug-confirm')?.disabled).toBe(true);
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();
  });
});
