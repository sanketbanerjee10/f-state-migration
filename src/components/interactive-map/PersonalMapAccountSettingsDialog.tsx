import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LogOut } from 'lucide-react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api-client/custom-fetch';
import { useGamePlayerAuth } from '@/components/game/GamePlayerAuthProvider';
import { GamePlayerAvatarPicker } from '@/components/game/GamePlayerAvatarPicker';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import type { GamePlayerAvatar } from '@/lib/gamePlayerAvatar';

export type PersonalMapAccountDialogSurface = 'avatar' | 'password' | 'signout';
export type PersonalMapAccountSurface = 'menu' | PersonalMapAccountDialogSurface | null;
type PendingAction = 'avatar' | 'password' | 'sign-out' | null;
type PasswordField = 'current' | 'new' | 'confirm';

interface PersonalMapAccountSettingsDialogProps {
  surface: PersonalMapAccountSurface;
  onSurfaceChange: (surface: PersonalMapAccountSurface) => void;
  returnFocusRef: React.RefObject<HTMLButtonElement | null>;
}

function isSameAvatar(left: GamePlayerAvatar, right: GamePlayerAvatar): boolean {
  return left.style === right.style
    && left.seed === right.seed
    && left.appearance === right.appearance
    && left.color === right.color
    && left.accessory === right.accessory
    && left.backgroundColor === right.backgroundColor;
}

export function PersonalMapAccountSettingsDialog({
  surface,
  onSurfaceChange,
  returnFocusRef,
}: PersonalMapAccountSettingsDialogProps) {
  const { t } = useTranslation();
  const { account, updateAvatar, changePassword, signOut } = useGamePlayerAuth();
  const [avatarDraft, setAvatarDraft] = useState<GamePlayerAvatar | null>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Record<PasswordField, boolean>>({
    current: false,
    new: false,
    confirm: false,
  });
  const [passwordAttempted, setPasswordAttempted] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const serverErrorRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (account.status !== 'authenticated') return;
    if (surface === 'avatar') {
      setAvatarDraft(account.avatar);
      setError(null);
      setStatus(null);
    }
    if (surface === 'password') {
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTouched({ current: false, new: false, confirm: false });
      setPasswordAttempted(false);
      setError(null);
      setStatus(null);
    }
    if (surface === 'signout') {
      setError(null);
      setStatus(null);
    }
  }, [account.status, surface]);

  useEffect(() => {
    if (error && surface === 'password') serverErrorRef.current?.focus();
  }, [error, surface]);

  const getRequestErrorMessage = (requestError: unknown, invalidInputMessage?: string) => {
    if (requestError instanceof ApiError) {
      if (requestError.status === 400 && invalidInputMessage) return t(invalidInputMessage);
      if (requestError.status === 429) return t('game.account.tooManyRequests');
      if (requestError.status >= 500) return t('game.account.serviceUnavailable');
    }
    return t('game.account.requestFailed');
  };

  const avatarIsDirty = account.status === 'authenticated'
    && avatarDraft !== null
    && !isSameAvatar(avatarDraft, account.avatar);

  const passwordErrors = {
    current: (passwordAttempted || touched.current) && !currentPassword
      ? t('personalMap.currentPasswordRequired')
      : null,
    new: passwordAttempted || touched.new
      ? newPassword.length < 8 || newPassword.length > 128
        ? t('personalMap.newPasswordLengthError')
        : null
      : null,
    confirm: passwordAttempted || touched.confirm
      ? !confirmPassword
        ? t('personalMap.confirmPasswordRequired')
        : newPassword !== confirmPassword
          ? t('personalMap.passwordsDoNotMatch')
          : null
      : null,
  };

  const saveAvatar = async () => {
    if (!avatarDraft || !avatarIsDirty) return;
    setPending('avatar');
    setError(null);
    setStatus(null);
    try {
      await updateAvatar(avatarDraft);
      toast.success(t('personalMap.avatarSaved'));
    } catch (requestError) {
      toast.error(getRequestErrorMessage(requestError));
    } finally {
      setPending(null);
    }
  };

  const submitPassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPasswordAttempted(true);
    setError(null);
    setStatus(null);

    if (
      !currentPassword
      || newPassword.length < 8
      || newPassword.length > 128
      || !confirmPassword
      || newPassword !== confirmPassword
    ) {
      return;
    }

    setPending('password');
    try {
      await changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTouched({ current: false, new: false, confirm: false });
      setPasswordAttempted(false);
      toast.success(t('personalMap.passwordChanged'));
    } catch (requestError) {
      toast.error(getRequestErrorMessage(requestError, 'personalMap.currentPasswordIncorrect'));
    } finally {
      setPending(null);
    }
  };

  const logout = async () => {
    setPending('sign-out');
    setError(null);
    try {
      await signOut();
      onSurfaceChange(null);
    } catch (requestError) {
      toast.error(getRequestErrorMessage(requestError));
    } finally {
      setPending(null);
    }
  };

  const changeSurface = (nextSurface: PersonalMapAccountSurface) => {
    if (pending === null) onSurfaceChange(nextSurface);
  };

  return (
    <>
      <Dialog
        open={surface === 'avatar'}
        onOpenChange={(open) => !pending && onSurfaceChange(open ? 'avatar' : null)}
      >
        <DialogContent
          className="personal-map-account-dialog personal-map-account-avatar-dialog"
          overlayClassName="personal-map-dialog-overlay"
          showCloseButton={!pending}
          onCloseAutoFocus={(event) => {
            if (returnFocusRef.current) {
              event.preventDefault();
              returnFocusRef.current.focus();
            }
          }}
        >
          <DialogHeader className="personal-map-account-dialog-header">
            <DialogTitle>{t('personalMap.accountAvatar')}</DialogTitle>
            <DialogDescription>{t('personalMap.avatarChangeHelper')}</DialogDescription>
          </DialogHeader>
          {account.status === 'authenticated' && avatarDraft && (
            <>
              <div className="personal-map-account-avatar-preview">
                <GamePlayerAvatarPicker
                  avatar={avatarDraft}
                  disabled={pending !== null}
                  onRandomize={(avatar) => {
                    setAvatarDraft(avatar);
                    setError(null);
                    setStatus(null);
                  }}
                />
              </div>
              {error && <div className="personal-map-account-alert" role="alert">{error}</div>}
              {status && <p className="personal-map-account-success" role="status">{status}</p>}
              <DialogFooter className="personal-map-account-dialog-footer">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={pending !== null}
                  onClick={() => changeSurface(null)}
                >
                  {t('common.actions.cancel')}
                </button>
                <button
                  type="button"
                  className="button button-primary"
                  disabled={pending !== null || !avatarIsDirty}
                  onClick={() => { void saveAvatar(); }}
                >
                  {pending === 'avatar' ? t('game.account.working') : t('personalMap.saveAvatar')}
                </button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>

      <Dialog
        open={surface === 'password'}
        onOpenChange={(open) => !pending && onSurfaceChange(open ? 'password' : null)}
      >
        <DialogContent
          className="personal-map-account-dialog personal-map-account-password-dialog"
          overlayClassName="personal-map-dialog-overlay"
          showCloseButton={!pending}
          onCloseAutoFocus={(event) => {
            if (returnFocusRef.current) {
              event.preventDefault();
              returnFocusRef.current.focus();
            }
          }}
        >
          <DialogHeader className="personal-map-account-dialog-header">
            <DialogTitle>{t('personalMap.changePassword')}</DialogTitle>
            <DialogDescription>{t('personalMap.changePasswordDescription')}</DialogDescription>
          </DialogHeader>
          {account.status === 'authenticated' && (
            <form
              className="personal-map-account-password-form"
              noValidate
              onSubmit={(event) => void submitPassword(event)}
            >
              {error && (
                <div
                  className="personal-map-account-alert"
                  role="alert"
                  tabIndex={-1}
                  ref={serverErrorRef}
                >
                  {error}
                </div>
              )}
              <div className="personal-map-account-field">
                <label htmlFor="personal-map-current-password">{t('personalMap.currentPassword')}</label>
                <input
                  id="personal-map-current-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={currentPassword}
                  disabled={pending !== null}
                  aria-invalid={Boolean(passwordErrors.current)}
                  aria-describedby={passwordErrors.current ? 'personal-map-current-password-error' : undefined}
                  onBlur={() => setTouched((value) => ({ ...value, current: true }))}
                  onChange={(event) => {
                    setCurrentPassword(event.currentTarget.value);
                    setError(null);
                  }}
                />
                {passwordErrors.current && (
                  <p className="personal-map-account-field-error" id="personal-map-current-password-error">
                    {passwordErrors.current}
                  </p>
                )}
              </div>
              <div className="personal-map-account-field">
                <label htmlFor="personal-map-new-password">{t('personalMap.newPassword')}</label>
                <input
                  id="personal-map-new-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={newPassword}
                  disabled={pending !== null}
                  aria-invalid={Boolean(passwordErrors.new)}
                  aria-describedby={passwordErrors.new
                    ? 'personal-map-new-password-error'
                    : 'personal-map-new-password-hint'}
                  onBlur={() => setTouched((value) => ({ ...value, new: true }))}
                  onChange={(event) => {
                    setNewPassword(event.currentTarget.value);
                    setError(null);
                  }}
                />
                <p className="personal-map-account-field-hint" id="personal-map-new-password-hint">
                  {t('personalMap.newPasswordHint')}
                </p>
                {passwordErrors.new && (
                  <p className="personal-map-account-field-error" id="personal-map-new-password-error">
                    {passwordErrors.new}
                  </p>
                )}
              </div>
              <div className="personal-map-account-field">
                <label htmlFor="personal-map-confirm-password">{t('personalMap.confirmNewPassword')}</label>
                <input
                  id="personal-map-confirm-password"
                  type="password"
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  disabled={pending !== null}
                  aria-invalid={Boolean(passwordErrors.confirm)}
                  aria-describedby={passwordErrors.confirm
                    ? 'personal-map-confirm-password-error'
                    : undefined}
                  onBlur={() => setTouched((value) => ({ ...value, confirm: true }))}
                  onChange={(event) => {
                    setConfirmPassword(event.currentTarget.value);
                    setError(null);
                  }}
                />
                {passwordErrors.confirm && (
                  <p className="personal-map-account-field-error" id="personal-map-confirm-password-error">
                    {passwordErrors.confirm}
                  </p>
                )}
              </div>
              {status && <p className="personal-map-account-success" role="status">{status}</p>}
              <DialogFooter className="personal-map-account-dialog-footer">
                <button
                  type="button"
                  className="button button-secondary"
                  disabled={pending !== null}
                  onClick={() => changeSurface(null)}
                >
                  {t('common.actions.cancel')}
                </button>
                <button
                  type="submit"
                  className="button button-primary"
                  disabled={pending !== null}
                >
                  {pending === 'password' ? t('game.account.working') : t('personalMap.updatePassword')}
                </button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog
        open={surface === 'signout'}
        onOpenChange={(open) => !pending && onSurfaceChange(open ? 'signout' : null)}
      >
        <AlertDialogContent
          className="personal-map-signout-dialog"
          overlayClassName="personal-map-dialog-overlay"
          onOverlayClick={() => !pending && onSurfaceChange(null)}
          onCloseAutoFocus={(event) => {
            if (returnFocusRef.current) {
              event.preventDefault();
              returnFocusRef.current.focus();
            }
          }}
        >
          <div className="personal-map-signout-icon"><LogOut size={20} aria-hidden="true" /></div>
          <AlertDialogHeader className="personal-map-signout-header">
            <AlertDialogTitle>{t('common.confirmations.signOutTitle')}</AlertDialogTitle>
            <AlertDialogDescription>{t('personalMap.signOutDescription')}</AlertDialogDescription>
          </AlertDialogHeader>
          {error && <div className="personal-map-account-alert" role="alert">{error}</div>}
          <AlertDialogFooter className="personal-map-signout-footer">
            <AlertDialogCancel
              className="button button-secondary"
              disabled={pending !== null}
            >
              {t('personalMap.staySignedIn')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="button button-danger"
              disabled={pending !== null}
              onClick={(event) => {
                event.preventDefault();
                void logout();
              }}
            >
              {pending === 'sign-out' ? t('game.account.signingOut') : t('game.account.signOut')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
