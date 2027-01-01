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
  MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH: 4,
  MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH: 32,
  PERSONAL_MAP_MODE_PATTERN_IDS: [
    'pattern-01',
    'pattern-02',
    'pattern-03',
    'pattern-04',
    'pattern-05',
    'pattern-06',
    'pattern-07',
    'pattern-08',
    'pattern-09',
    'pattern-10',
  ],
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
    window.localStorage.removeItem('personal-map-share-password-prompt-dismissed:map-1');
    root = null;
    container = null;
  });

  function renderDialog(
    shareUrl: string | null = 'https://example.test/map/city/share/token',
    guestMode = false,
    shareBusy = false,
    onSaveShareSlug = vi.fn().mockResolvedValue(undefined),
    shareSlug: string | null = 'token',
    showLink = true,
    onSetSharePassword = vi.fn().mockResolvedValue(undefined),
    onRemoveSharePassword = vi.fn().mockResolvedValue(undefined),
    passwordProtected = false,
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
          passwordProtected={passwordProtected}
          mapPending={false}
          onCopyLink={vi.fn()}
          onSaveShareSlug={onSaveShareSlug}
          onSetSharePassword={onSetSharePassword}
          onRemoveSharePassword={onRemoveSharePassword}
          onSignUp={vi.fn()}
          canvasRef={React.createRef<HTMLCanvasElement>()}
          legendRef={React.createRef<HTMLElement>()}
          exportCanvasRef={React.createRef<(() => HTMLCanvasElement | null)>()}
        />,
      );
    });
    const dialog = document.body.querySelector('[role="dialog"]') as HTMLDivElement;
    if (showLink) {
      act(() => {
        dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-no')?.click();
      });
    }
    return dialog;
  }

  it('asks whether to add a password before showing a map link', () => {
    const dialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
    );

    expect(dialog.textContent).toContain('personalMap.sharePasswordPrompt');
    expect(dialog.textContent).not.toContain('personalMap.sharePasswordPromptDescription');
    const buttons = dialog.querySelectorAll('.personal-map-share-password-prompt .personal-map-share-password-actions button');
    expect(buttons).toHaveLength(2);
    expect(buttons[0].classList).toContain('personal-map-share-choice-button');
    expect(buttons[1].classList).toContain('personal-map-share-choice-button');
    expect(buttons[0].classList).not.toContain('button-secondary');
    expect(dialog.querySelector('#personal-map-share-password')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();
  });

  it('remembers No and skips the password prompt when the share dialog is reopened', () => {
    const dialog = renderDialog();

    expect(dialog.querySelector('.personal-map-share-link')).not.toBeNull();
    expect(window.localStorage.getItem('personal-map-share-password-prompt-dismissed:map-1'))
      .toBe('true');

    act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;

    const reopenedDialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
    );
    expect(reopenedDialog.querySelector('.personal-map-share-password-prompt')).toBeNull();
    expect(reopenedDialog.querySelector('.personal-map-share-link')).not.toBeNull();
  });

  it('shows the link immediately when its password is already set', () => {
    const dialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
      undefined,
      undefined,
      true,
    );

    expect(dialog.querySelector('.personal-map-share-password-prompt')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-link')).not.toBeNull();
    expect(dialog.querySelector('.personal-map-share-password-status')?.classList)
      .toContain('is-protected');
  });

  it('shows the password input after Yes and marks the link protected when submitted', async () => {
    const setPassword = vi.fn().mockResolvedValue(undefined);
    const dialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
      setPassword,
    );

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-yes')?.click();
    });
    const input = dialog.querySelector<HTMLInputElement>('#personal-map-share-password');
    expect(input?.type).toBe('password');
    expect(input?.minLength).toBe(4);
    expect(input?.maxLength).toBe(32);
    expect(dialog.querySelector('.personal-map-share-link')).toBeNull();

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'abc');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-form button[type="submit"]')?.disabled)
      .toBe(true);

    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(input, 'abcd');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-form button[type="submit"]')?.disabled)
      .toBe(false);
    await act(async () => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-form button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(setPassword).toHaveBeenCalledWith('abcd');
    expect(dialog.querySelector('#personal-map-share-password')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-link')).not.toBeNull();
    expect(dialog.querySelector('.personal-map-share-password-status')?.textContent).toBe('');
    expect(dialog.querySelector('.personal-map-share-password-status')?.getAttribute('aria-label'))
      .toBe('personalMap.sharePasswordSet');
    expect(dialog.querySelector('.personal-map-share-password-status')?.classList)
      .toContain('is-protected');
    expect(dialog.querySelector('.personal-map-share-password-status svg')?.getAttribute('class'))
      .toContain('lucide-lock-keyhole');
  });

  it('allows changing the password from the Edit URL view', async () => {
    const dialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
    );

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-yes')?.click();
    });
    const initialPassword = dialog.querySelector<HTMLInputElement>('#personal-map-share-password');
    await act(async () => {
      if (!initialPassword) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(initialPassword, 'first-secret');
      initialPassword.dispatchEvent(new Event('input', { bubbles: true }));
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-form button[type="submit"]')?.click();
      await Promise.resolve();
    });
    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button')?.click();
    });
    expect(dialog.querySelector('.personal-map-share-password-edit-toggle')?.textContent)
      .toBe('personalMap.sharePasswordChange');

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-edit-toggle')?.click();
    });
    const updatedPassword = dialog.querySelector<HTMLInputElement>('#personal-map-share-password-edit');
    expect(updatedPassword?.type).toBe('password');
    await act(async () => {
      if (!updatedPassword) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(updatedPassword, 'updated-secret');
      updatedPassword.dispatchEvent(new Event('input', { bubbles: true }));
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-editor button[type="submit"]')?.click();
      await Promise.resolve();
    });

    expect(dialog.querySelector('#personal-map-share-password-edit')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-password-status')?.classList)
      .toContain('is-protected');
  });

  it('allows disabling the password from the Edit URL view', async () => {
    const dialog = renderDialog(
      'https://example.test/map/city/share/token',
      false,
      false,
      undefined,
      'token',
      false,
    );

    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-yes')?.click();
    });
    const password = dialog.querySelector<HTMLInputElement>('#personal-map-share-password');
    await act(async () => {
      if (!password) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(password, 'map-secret-1234');
      password.dispatchEvent(new Event('input', { bubbles: true }));
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-form button[type="submit"]')?.click();
      await Promise.resolve();
    });
    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-edit-button')?.click();
    });
    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-remove')?.click();
    });

    let confirmation = document.body.querySelector('[role="alertdialog"]') as HTMLDivElement;
    expect(confirmation.textContent).toContain('personalMap.sharePasswordRemoveDescription');
    expect(dialog.querySelector('.personal-map-share-password-status')?.classList)
      .toContain('is-protected');
    act(() => {
      Array.from(confirmation.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('common.actions.cancel'))
        ?.click();
    });
    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
    act(() => {
      dialog.querySelector<HTMLButtonElement>('.personal-map-share-password-remove')?.click();
    });
    confirmation = document.body.querySelector('[role="alertdialog"]') as HTMLDivElement;
    await act(async () => {
      Array.from(confirmation.querySelectorAll('button'))
        .find((button) => button.textContent?.includes('personalMap.sharePasswordRemoveConfirm'))
        ?.click();
      await Promise.resolve();
    });

    const status = dialog.querySelector('.personal-map-share-password-status');
    expect(dialog.querySelector('.personal-map-share-password-remove')).toBeNull();
    expect(dialog.querySelector('.personal-map-share-password-edit-toggle')?.textContent)
      .toBe('personalMap.sharePasswordAdd');
    expect(status?.getAttribute('aria-label')).toBe('personalMap.sharePasswordNotSet');
    expect(status?.classList).toContain('is-unprotected');
    expect(status?.querySelector('svg')?.getAttribute('class')).toContain('lucide-lock-keyhole-open');
  });

  it('shows and allows copying the map link without a sharing toggle', () => {
    const dialog = renderDialog(
      'https://example.test/map/city/share/c287d447-f970-47e7-943b-86a32fa1ae50',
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
      .toBe('https://example.test/map/city/share/c287d447-f970-47e7-943b-86a32fa1ae50');
    expect(dialog.querySelector('.personal-map-share-password-status')?.textContent).toBe('');
    expect(dialog.querySelector('.personal-map-share-password-status')?.getAttribute('aria-label'))
      .toBe('personalMap.sharePasswordNotSet');
    expect(dialog.querySelector('.personal-map-share-password-status')?.parentElement)
      .toBe(dialog.querySelector('.personal-map-share-link-heading-copy'));
    expect(dialog.querySelector('.personal-map-share-link-heading-text')?.textContent)
      .toContain('personalMap.shareLinkExplanation');
    expect(dialog.querySelector('.personal-map-share-password-status')?.classList)
      .toContain('is-unprotected');
    expect(dialog.querySelector('.personal-map-share-password-status svg')?.getAttribute('class'))
      .toContain('lucide-lock-keyhole-open');
    expect(dialog.querySelector('.personal-map-share-link .button')?.getAttribute('aria-label'))
      .toBe('personalMap.copyLink');
    expect(dialog.querySelector('.personal-map-share-link .button svg')).not.toBeNull();
    expect(dialog.textContent).not.toContain('not-found');
    expect(dialog.querySelector('[data-slot="dialog-description"]')).toBeNull();
    expect(dialog.querySelector('button.button-secondary')?.disabled).toBe(false);
    expect(dialog.textContent).not.toContain('enableSharing');
    expect(dialog.textContent).not.toContain('disableSharing');
  });

  it('shows a centered spinner while an older map link is being prepared', () => {
    const dialog = renderDialog(null, false, true);

    expect(dialog.querySelector('.personal-map-share-link-note')?.getAttribute('aria-busy')).toBe('true');
    expect(dialog.querySelector('.personal-map-share-spinner[role="status"]')).not.toBeNull();
    expect(dialog.textContent).not.toContain('common.actions.loading');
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
      .toBe('https://example.test/map/city/share/token');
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
