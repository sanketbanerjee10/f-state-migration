import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { LockKeyhole, UnlockKeyhole } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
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
  MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH,
  MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH,
} from '@/lib/personalMapApi';

const SHARE_PASSWORD_PROMPT_DISMISSED_KEY = 'personal-map-share-password-prompt-dismissed:';

function hasDismissedPrompt(mapId: string | null): boolean {
  if (!mapId) return false;
  try {
    return window.localStorage.getItem(`${SHARE_PASSWORD_PROMPT_DISMISSED_KEY}${mapId}`) === 'true';
  } catch (error) {
    console.error('Unable to read the personal map password prompt preference.', error);
    return false;
  }
}

function rememberPromptDismissal(mapId: string | null): void {
  if (!mapId) return;
  try {
    window.localStorage.setItem(`${SHARE_PASSWORD_PROMPT_DISMISSED_KEY}${mapId}`, 'true');
  } catch (error) {
    console.error('Unable to save the personal map password prompt preference.', error);
  }
}

interface PasswordFlowState {
  statusIcon: ReactNode;
  editor: ReactNode;
  closeEditor: () => void;
}

interface PersonalMapSharePasswordManagerProps {
  open: boolean;
  mapId: string | null;
  passwordProtected: boolean;
  onSetPassword: (password: string) => Promise<void>;
  onRemovePassword: () => Promise<void>;
  children: (state: PasswordFlowState) => ReactNode;
}

export function PersonalMapSharePasswordManager({
  open,
  mapId,
  passwordProtected,
  onSetPassword,
  onRemovePassword,
  children,
}: PersonalMapSharePasswordManagerProps) {
  const { t } = useTranslation();
  const [step, setStep] = useState<'prompt' | 'password' | 'link'>(
    () => passwordProtected || hasDismissedPrompt(mapId) ? 'link' : 'prompt',
  );
  const [skipPrompt, setSkipPrompt] = useState(() => hasDismissedPrompt(mapId));
  const [password, setPassword] = useState('');
  const [passwordEditorOpen, setPasswordEditorOpen] = useState(false);
  const [isProtected, setIsProtected] = useState(passwordProtected);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmRemovalOpen, setConfirmRemovalOpen] = useState(false);
  const previousMapId = useRef(mapId);

  useEffect(() => {
    if (previousMapId.current === mapId) return;
    previousMapId.current = mapId;
    const dismissed = hasDismissedPrompt(mapId);
    setSkipPrompt(dismissed);
    setStep(passwordProtected || dismissed ? 'link' : 'prompt');
    setIsProtected(passwordProtected);
  }, [mapId, passwordProtected]);

  useEffect(() => {
    setIsProtected(passwordProtected);
    if (passwordProtected) setStep('link');
  }, [passwordProtected]);

  useEffect(() => {
    if (open) return;
    setStep(isProtected || skipPrompt ? 'link' : 'prompt');
    setPassword('');
    setError(null);
    setPasswordEditorOpen(false);
    setConfirmRemovalOpen(false);
  }, [isProtected, open, skipPrompt]);

  const closePasswordEditor = useCallback(() => {
    setPasswordEditorOpen(false);
    setPassword('');
    setError(null);
  }, []);

  const savePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSetPassword(password);
      setIsProtected(true);
      setPassword('');
      setPasswordEditorOpen(false);
      setStep('link');
    } catch (cause) {
      console.error('Unable to set the personal map share password.', cause);
      toast.error(t('personalMap.sharePasswordSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const updatePassword = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (password.length < MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH || busy) return;
    setBusy(true);
    setError(null);
    try {
      await onSetPassword(password);
      setIsProtected(true);
      setPassword('');
      setPasswordEditorOpen(false);
    } catch (cause) {
      console.error('Unable to update the personal map share password.', cause);
      toast.error(t('personalMap.sharePasswordSaveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const removePassword = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await onRemovePassword();
      rememberPromptDismissal(mapId);
      setSkipPrompt(true);
      setIsProtected(false);
      setPassword('');
      setPasswordEditorOpen(false);
      setConfirmRemovalOpen(false);
    } catch (cause) {
      console.error('Unable to remove the personal map share password.', cause);
      toast.error(t('personalMap.sharePasswordRemoveFailed'));
    } finally {
      setBusy(false);
    }
  };

  const statusText = t(isProtected ? 'personalMap.sharePasswordSet' : 'personalMap.sharePasswordNotSet');
  const statusIcon = (
    <span
      className={`personal-map-share-password-status${isProtected ? ' is-protected' : ' is-unprotected'}`}
      role="img"
      aria-label={statusText}
      title={statusText}
    >
      {isProtected
        ? <LockKeyhole size={15} aria-hidden="true" />
        : <UnlockKeyhole size={15} aria-hidden="true" />}
    </span>
  );
  const passwordEditor = (
    <div className="personal-map-share-password-editor">
      <div className="personal-map-share-password-edit-actions">
        <button
          type="button"
          className="personal-map-share-password-edit-toggle"
          onClick={() => {
            setPassword('');
            setError(null);
            setPasswordEditorOpen((isOpen) => !isOpen);
          }}
        >
          {t(passwordEditorOpen
            ? 'personalMap.sharePasswordCancel'
            : isProtected
              ? 'personalMap.sharePasswordChange'
              : 'personalMap.sharePasswordAdd')}
        </button>
        {isProtected && !passwordEditorOpen && (
          <button
            type="button"
            className="personal-map-share-password-remove"
            disabled={busy}
            onClick={() => {
              setError(null);
              setConfirmRemovalOpen(true);
            }}
          >
            {t('personalMap.sharePasswordRemove')}
          </button>
        )}
      </div>
      {passwordEditorOpen && (
        <form className="personal-map-share-password-form" onSubmit={updatePassword}>
          <label htmlFor="personal-map-share-password-edit">
            {t('personalMap.sharePasswordLabel')}
          </label>
          <input
            id="personal-map-share-password-edit"
            type="password"
            autoComplete="new-password"
            minLength={MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
            maxLength={MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
            value={password}
            placeholder={t('personalMap.sharePasswordPlaceholder')}
            onChange={(event) => {
              setPassword(event.currentTarget.value);
              setError(null);
            }}
            required
          />
          <p className="personal-map-share-password-hint">
            {t('personalMap.sharePasswordRequirements')}
          </p>
          {error && <p className="personal-map-form-error" role="alert">{error}</p>}
          <button
            type="submit"
            className="button personal-map-share-choice-button personal-map-share-password-yes"
            disabled={busy || password.length < MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
          >
            {busy ? t('common.actions.saving') : t('personalMap.sharePasswordUpdate')}
          </button>
        </form>
      )}
    </div>
  );

  if (step === 'prompt') {
    return (
      <section className="personal-map-share-password-prompt" aria-labelledby="personal-map-share-password-prompt-title">
        <div className="personal-map-share-password-prompt-heading">
          <UnlockKeyhole size={18} aria-hidden="true" />
          <h3 id="personal-map-share-password-prompt-title">
            {t('personalMap.sharePasswordPrompt')}
          </h3>
        </div>
        <div className="personal-map-share-password-actions">
          <button
            type="button"
            className="button personal-map-share-choice-button personal-map-share-password-no"
            onClick={() => {
              rememberPromptDismissal(mapId);
              setSkipPrompt(true);
              setStep('link');
            }}
          >
            {t('personalMap.sharePasswordNo')}
          </button>
          <button
            type="button"
            className="button personal-map-share-choice-button personal-map-share-password-yes"
            onClick={() => {
              setError(null);
              setStep('password');
            }}
          >
            {t('personalMap.sharePasswordYes')}
          </button>
        </div>
      </section>
    );
  }

  if (step === 'password') {
    return (
      <form className="personal-map-share-password-form" onSubmit={savePassword}>
        <label htmlFor="personal-map-share-password">
          {t('personalMap.sharePasswordLabel')}
        </label>
        <input
          id="personal-map-share-password"
          type="password"
          autoComplete="new-password"
          minLength={MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
          maxLength={MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
          value={password}
          placeholder={t('personalMap.sharePasswordPlaceholder')}
          onChange={(event) => {
            setPassword(event.currentTarget.value);
            setError(null);
          }}
          required
        />
        <p className="personal-map-share-password-hint">
          {t('personalMap.sharePasswordRequirements')}
        </p>
        {error && <p className="personal-map-form-error" role="alert">{error}</p>}
        <div className="personal-map-share-password-actions">
          <button
            type="button"
            className="button button-secondary personal-map-share-password-no"
            onClick={() => {
              setPassword('');
              setError(null);
              setStep('link');
            }}
          >
            {t('personalMap.sharePasswordNo')}
          </button>
          <button
            type="submit"
            className="button personal-map-share-choice-button personal-map-share-password-yes"
            disabled={busy || password.length < MIN_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
          >
            {busy ? t('common.actions.saving') : t('personalMap.sharePasswordSave')}
          </button>
        </div>
      </form>
    );
  }

  return (
    <>
      {children({
        statusIcon,
        editor: passwordEditor,
        closeEditor: closePasswordEditor,
      })}
      <AlertDialog open={confirmRemovalOpen} onOpenChange={setConfirmRemovalOpen}>
        <AlertDialogContent
          className="personal-map-dialog personal-map-delete-confirm"
          onOverlayClick={() => {
            if (!busy) setConfirmRemovalOpen(false);
          }}
        >
          <AlertDialogHeader className="personal-map-delete-confirm__header">
            <AlertDialogTitle className="personal-map-delete-confirm__title">
              {t('personalMap.sharePasswordRemoveTitle')}
            </AlertDialogTitle>
            <AlertDialogDescription className="personal-map-delete-confirm__description">
              {t('personalMap.sharePasswordRemoveDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {error && <p className="personal-map-form-error" role="alert">{error}</p>}
          <AlertDialogFooter className="personal-map-delete-confirm__footer">
            <AlertDialogCancel className="button button-secondary" disabled={busy}>
              {t('common.actions.cancel')}
            </AlertDialogCancel>
            <AlertDialogAction
              className="button button-danger"
              disabled={busy}
              onClick={(event) => {
                event.preventDefault();
                void removePassword();
              }}
            >
              {busy
                ? t('common.actions.saving')
                : t('personalMap.sharePasswordRemoveConfirm')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
