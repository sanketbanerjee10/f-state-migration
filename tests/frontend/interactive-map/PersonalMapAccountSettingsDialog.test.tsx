// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toast } from 'sonner';
import { PersonalMapAccountSettingsDialog } from '@/components/interactive-map/PersonalMapAccountSettingsDialog';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

const authMocks = vi.hoisted(() => ({
  account: {
    status: 'authenticated',
    username: 'player',
    avatar: {
      style: 'micah',
      seed: 'profile-seed',
      appearance: 'full',
      color: 'ffeba4',
      accessory: true,
      backgroundColor: '2f1e3e',
    },
  },
  updateAvatar: vi.fn(),
  changePassword: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    success: vi.fn(),
  },
}));

vi.mock('@/components/game/GamePlayerAuthProvider', () => ({
  useGamePlayerAuth: () => authMocks,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children, open }: React.PropsWithChildren<{ open: boolean }>) => (
    open ? <div data-testid="account-dialog">{children}</div> : null
  ),
  DialogContent: ({ children }: React.PropsWithChildren) => <div role="dialog">{children}</div>,
  DialogDescription: ({ children }: React.PropsWithChildren) => <p>{children}</p>,
  DialogFooter: ({ children }: React.PropsWithChildren) => <footer>{children}</footer>,
  DialogHeader: ({ children }: React.PropsWithChildren) => <header>{children}</header>,
  DialogTitle: ({ children }: React.PropsWithChildren) => <h2>{children}</h2>,
}));

vi.mock('@/components/ui/alert-dialog', () => ({
  AlertDialog: ({ children, open }: React.PropsWithChildren<{ open: boolean }>) => (
    open ? <div data-testid="signout-dialog">{children}</div> : null
  ),
  AlertDialogAction: ({
    children,
    onClick,
  }: React.PropsWithChildren<{ onClick: (event: React.MouseEvent<HTMLButtonElement>) => void }>) => (
    <button type="button" onClick={onClick}>{children}</button>
  ),
  AlertDialogCancel: ({ children }: React.PropsWithChildren) => (
    <button type="button">{children}</button>
  ),
  AlertDialogContent: ({ children }: React.PropsWithChildren) => <div role="alertdialog">{children}</div>,
  AlertDialogDescription: ({ children }: React.PropsWithChildren) => <p>{children}</p>,
  AlertDialogFooter: ({ children }: React.PropsWithChildren) => <footer>{children}</footer>,
  AlertDialogHeader: ({ children }: React.PropsWithChildren) => <header>{children}</header>,
  AlertDialogTitle: ({ children }: React.PropsWithChildren) => <h2>{children}</h2>,
}));

vi.mock('@/components/game/GamePlayerAvatarPicker', () => ({
  GamePlayerAvatarPicker: ({
    avatar,
    onRandomize,
  }: {
    avatar: typeof authMocks.account.avatar;
    onRandomize: (avatar: typeof authMocks.account.avatar) => void;
  }) => (
    <button
      type="button"
      data-testid="randomize-avatar"
      onClick={() => onRandomize({ ...avatar, color: '009bbd' })}
    >
      Randomize avatar
    </button>
  ),
}));

describe('personal map account settings surfaces', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;
  const onSurfaceChange = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    authMocks.updateAvatar.mockReset().mockResolvedValue(undefined);
    authMocks.changePassword.mockReset().mockResolvedValue(undefined);
    authMocks.signOut.mockReset().mockResolvedValue(undefined);
    onSurfaceChange.mockReset();
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  const renderSurface = (surface: 'avatar' | 'password' | 'signout') => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => {
      root?.render(
        <PersonalMapAccountSettingsDialog
          surface={surface}
          onSurfaceChange={onSurfaceChange}
          returnFocusRef={React.createRef<HTMLButtonElement | null>()}
        />,
      );
    });
  };

  it('saves an avatar draft only after explicit confirmation', async () => {
    renderSurface('avatar');

    expect(container?.querySelector<HTMLButtonElement>('button.button-primary')?.disabled).toBe(true);
    act(() => container?.querySelector<HTMLButtonElement>('[data-testid="randomize-avatar"]')?.click());
    expect(container?.textContent).not.toContain('personalMap.avatarUnsavedChange');
    const saveButton = container?.querySelector<HTMLButtonElement>('button.button-primary');
    expect(saveButton?.disabled).toBe(false);

    await act(async () => {
      saveButton?.click();
      await Promise.resolve();
    });

    expect(authMocks.updateAvatar).toHaveBeenCalledWith({
      ...authMocks.account.avatar,
      color: '009bbd',
    });
    expect(container?.textContent).not.toContain('personalMap.avatarSaved');
    expect(toast.success).toHaveBeenCalledWith('personalMap.avatarSaved');
  });

  it('validates and changes the password in its own dialog', async () => {
    renderSurface('password');
    const setInputValue = (selector: string, value: string) => {
      const input = container?.querySelector<HTMLInputElement>(selector);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      act(() => {
        setter?.call(input, value);
        input?.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    setInputValue('#personal-map-current-password', 'old password');
    setInputValue('#personal-map-new-password', 'new secure password');
    setInputValue('#personal-map-confirm-password', 'new secure password');
    await act(async () => {
      container?.querySelector<HTMLFormElement>('form')?.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
      await Promise.resolve();
    });

    expect(authMocks.changePassword).toHaveBeenCalledWith('old password', 'new secure password');
    expect(container?.textContent).not.toContain('personalMap.passwordChanged');
    expect(toast.success).toHaveBeenCalledWith('personalMap.passwordChanged');
  });

  it('blocks short passwords and mismatched confirmations before making a request', () => {
    renderSurface('password');
    const setInputValue = (selector: string, value: string) => {
      const input = container?.querySelector<HTMLInputElement>(selector);
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      act(() => {
        setter?.call(input, value);
        input?.dispatchEvent(new Event('input', { bubbles: true }));
      });
    };

    setInputValue('#personal-map-current-password', 'old password');
    setInputValue('#personal-map-new-password', 'short');
    setInputValue('#personal-map-confirm-password', 'different');
    expect(container?.textContent).not.toContain('personalMap.newPasswordLengthError');

    act(() => {
      container?.querySelector<HTMLFormElement>('form')?.dispatchEvent(
        new Event('submit', { bubbles: true, cancelable: true }),
      );
    });

    expect(authMocks.changePassword).not.toHaveBeenCalled();
    expect(container?.textContent).toContain('personalMap.newPasswordLengthError');
    expect(container?.textContent).toContain('personalMap.passwordsDoNotMatch');
    expect(container?.querySelector('#personal-map-new-password')?.getAttribute('aria-invalid')).toBe('true');
  });

  it('keeps sign-out behind a confirmation and closes after success', async () => {
    renderSurface('signout');
    expect(container?.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(container?.textContent).toContain('personalMap.staySignedIn');

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('[role="alertdialog"] button:last-child')?.click();
      await Promise.resolve();
    });

    expect(authMocks.signOut).toHaveBeenCalledOnce();
    expect(onSurfaceChange).toHaveBeenCalledWith(null);
  });
});
