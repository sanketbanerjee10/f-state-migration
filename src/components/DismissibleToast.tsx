import { AlertTriangle, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { ReactNode } from 'react';

export function DismissibleToast({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  const [isDismissed, setIsDismissed] = useState(false);
  const { t } = useTranslation();

  useEffect(() => {
    setIsDismissed(false);
  }, [message]);

  if (!message || isDismissed) return null;

  return (
    <div className="dismissible-toast" role="alert" aria-live="assertive">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{message}</span>
      {action}
      <button
        type="button"
        className="dismissible-toast-close"
        aria-label={t('common.actions.close')}
        onClick={() => setIsDismissed(true)}
      >
        <X size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
