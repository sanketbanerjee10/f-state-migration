import { AlertTriangle } from 'lucide-react';
import type { ReactNode } from 'react';

export function DismissibleToast({
  message,
  action,
}: {
  message: string;
  action?: ReactNode;
}) {
  if (!message) return null;

  return (
    <div className="dismissible-toast" role="alert" aria-live="assertive">
      <AlertTriangle size={18} aria-hidden="true" />
      <span>{message}</span>
      {action}
    </div>
  );
}
