import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Eye, EyeOff, LoaderCircle, LockKeyhole, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { useGamePlayerAuth } from '@/components/game/GamePlayerAuthProvider';
import { GamePlayerAvatarPicker } from '@/components/game/GamePlayerAvatarPicker';
import { ApiError } from '@/lib/api-client/custom-fetch';
import { checkGamePlayerUsernameAvailability } from '@/lib/gameApi';
import {
  createDefaultGamePlayerAvatar,
  type GamePlayerAvatar,
} from '@/lib/gamePlayerAvatar';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface PersonalMapAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onAuthenticated: () => void;
}

type AccountMode = 'sign-in' | 'sign-up';
type UsernameStatus = 'idle' | 'checking' | 'available' | 'unavailable' | 'error';

export function PersonalMapAccountDialog({
  open,
  onOpenChange,
  onAuthenticated,
}: PersonalMapAccountDialogProps) {
  const { t } = useTranslation();
  const { account, signIn, createAccount } = useGamePlayerAuth();
  const [mode, setMode] = useState<AccountMode>('sign-up');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [avatarDraft, setAvatarDraft] = useState<GamePlayerAvatar>(() =>
    createDefaultGamePlayerAvatar(globalThis.crypto?.randomUUID?.() ?? 'last-z-afterhours'),
  );
  const [usernameAvailability, setUsernameAvailability] = useState<{
    username: string;
    status: UsernameStatus;
  }>({ username: '', status: 'idle' });
  const normalizedUsername = username.trim().toLowerCase();

  useEffect(() => {
    if (
      !open
      || mode !== 'sign-up'
      || normalizedUsername.length < 3
      || normalizedUsername.length > 32
      || !/^[a-z0-9_-]+$/.test(normalizedUsername)
    ) {
      setUsernameAvailability({ username: normalizedUsername, status: 'idle' });
      return;
    }

    const controller = new AbortController();
    setUsernameAvailability({ username: normalizedUsername, status: 'checking' });
    const timeout = window.setTimeout(() => {
      void checkGamePlayerUsernameAvailability(username.trim(), { signal: controller.signal })
        .then(({ available }) => {
          if (!controller.signal.aborted) {
            setUsernameAvailability({
              username: normalizedUsername,
              status: available ? 'available' : 'unavailable',
            });
          }
        })
        .catch(() => {
          if (!controller.signal.aborted) {
            setUsernameAvailability({ username: normalizedUsername, status: 'error' });
          }
        });
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [mode, normalizedUsername, open, username]);

  const requestErrorMessage = (requestError: unknown) => {
    if (requestError instanceof ApiError) {
      if (requestError.status === 401 && mode === 'sign-in') return t('game.account.invalidCredentials');
      if (requestError.status === 409 && mode === 'sign-up') return t('game.account.usernameConflict');
      if (requestError.status === 400) return t('game.account.invalidInput');
      if (requestError.status === 429) return t('game.account.tooManyRequests');
      if (requestError.status >= 500) return t('game.account.serviceUnavailable');
    }
    return t('game.account.requestFailed');
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    try {
      if (mode === 'sign-up') {
        await createAccount(username.trim(), password, avatarDraft);
      } else {
        await signIn(username.trim(), password);
      }
      setPassword('');
      onOpenChange(false);
      onAuthenticated();
    } catch (requestError) {
      setError(requestErrorMessage(requestError));
    } finally {
      setPending(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(nextOpen) => !pending && onOpenChange(nextOpen)}>
      <DialogContent className="map-account-dialog">
        <aside className="map-account-welcome">
          <p className="map-account-eyebrow">{t('personalMap.accountEyebrow')}</p>
          <h2>{t('personalMap.accountWelcomeTitle')}</h2>
          <p className="map-account-welcome-copy">{t('personalMap.accountWelcomeCopy')}</p>
          <ul>
            <li><Check size={15} aria-hidden="true" />{t('personalMap.accountBenefitShare')}</li>
            <li><LockKeyhole size={15} aria-hidden="true" />{t('personalMap.accountBenefitPrivate')}</li>
          </ul>
        </aside>
        <section className="map-account-form-panel">
          <DialogHeader className="map-account-form-heading">
            <DialogTitle>
              {mode === 'sign-up' ? t('personalMap.createAccountTitle') : t('personalMap.signInTitle')}
            </DialogTitle>
            <DialogDescription>
              {mode === 'sign-up'
                ? t('personalMap.createAccountDescription')
                : t('personalMap.signInDescription')}
            </DialogDescription>
          </DialogHeader>
          <div className="map-account-mode-switch" role="group" aria-label={t('game.account.title')}>
            <button type="button" className={mode === 'sign-in' ? 'active' : ''} onClick={() => {
              setMode('sign-in');
              setError(null);
            }}>
              {t('game.account.signIn')}
            </button>
            <button type="button" className={mode === 'sign-up' ? 'active' : ''} onClick={() => {
              setMode('sign-up');
              setError(null);
              setAvatarDraft(createDefaultGamePlayerAvatar(
                globalThis.crypto?.randomUUID?.() ?? 'last-z-afterhours',
              ));
            }}>
              {t('game.account.createAccount')}
            </button>
          </div>
          <form className="map-account-form" onSubmit={(event) => void submit(event)}>
            {mode === 'sign-up' && (
              <div className="map-account-avatar">
                <GamePlayerAvatarPicker
                  avatar={avatarDraft}
                  disabled={pending}
                  onRandomize={setAvatarDraft}
                />
              </div>
            )}
            <label htmlFor="personal-map-username">{t('game.account.username')}</label>
            <div className="map-account-input-wrap">
              <input
                id="personal-map-username"
                name="username"
                type="text"
                autoComplete="username"
                minLength={3}
                maxLength={32}
                pattern="[A-Za-z0-9_\x2d]+"
                required
                value={username}
                onChange={(event) => setUsername(event.currentTarget.value)}
                disabled={pending}
                aria-invalid={
                  mode === 'sign-up'
                  && usernameAvailability.username === normalizedUsername
                  && usernameAvailability.status === 'unavailable'
                }
                aria-describedby={
                  mode === 'sign-up'
                  && usernameAvailability.username === normalizedUsername
                  && usernameAvailability.status === 'unavailable'
                    ? 'personal-map-username-unavailable'
                    : undefined
                }
              />
              {mode === 'sign-up'
                && usernameAvailability.username === normalizedUsername
                && usernameAvailability.status !== 'idle' && (
                <span
                  className={`map-account-username-status is-${usernameAvailability.status}`}
                  data-username-availability={usernameAvailability.status}
                  role="img"
                  aria-label={t(`game.account.username${usernameAvailability.status[0]!.toUpperCase()}${usernameAvailability.status.slice(1)}`)}
                  aria-live="polite"
                >
                  {usernameAvailability.status === 'checking'
                    ? <LoaderCircle size={17} className="map-account-spinner" aria-hidden="true" />
                    : usernameAvailability.status === 'available'
                      ? <Check size={17} aria-hidden="true" />
                      : usernameAvailability.status === 'unavailable'
                        ? <X size={17} aria-hidden="true" />
                        : <span aria-hidden="true">?</span>}
                </span>
              )}
              {mode === 'sign-up'
                && usernameAvailability.username === normalizedUsername
                && usernameAvailability.status === 'unavailable' && (
                <p className="map-account-field-hint" id="personal-map-username-unavailable" role="status">
                  {t('game.account.usernameTakenHint')}
                </p>
              )}
            </div>
            <label htmlFor="personal-map-password">{t('game.account.password')}</label>
            <div className="map-account-password-wrap">
              <input
                id="personal-map-password"
                name="password"
                type={passwordVisible ? 'text' : 'password'}
                autoComplete={mode === 'sign-up' ? 'new-password' : 'current-password'}
                required
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
                disabled={pending}
              />
              <button
                type="button"
                className="map-account-password-toggle"
                aria-label={t(passwordVisible ? 'game.account.hidePassword' : 'game.account.showPassword')}
                aria-pressed={passwordVisible}
                onClick={() => setPasswordVisible((visible) => !visible)}
              >
                {passwordVisible
                  ? <EyeOff size={18} aria-hidden="true" />
                  : <Eye size={18} aria-hidden="true" />}
              </button>
            </div>
            {mode === 'sign-up' && (
              <p className="map-account-field-hint">{t('personalMap.accountUsernameHint')}</p>
            )}
            {error && <p className="personal-map-form-error" role="alert">{error}</p>}
            <button
              type="submit"
              className="map-account-submit"
              disabled={
                pending
                || (mode === 'sign-up' && (
                  usernameAvailability.username === normalizedUsername
                  && (usernameAvailability.status === 'checking'
                    || usernameAvailability.status === 'unavailable')
                ))
              }
            >
              {pending
                ? t('game.account.working')
                : mode === 'sign-up'
                  ? t('personalMap.createAccountTitle')
                  : t('game.account.signIn')}
              {!pending && <ArrowRight size={17} aria-hidden="true" />}
            </button>
            {account.sessionError && (
              <p className="map-account-session-notice" role="status">{t('personalMap.sessionCheckFailed')}</p>
            )}
          </form>
        </section>
      </DialogContent>
    </Dialog>
  );
}
