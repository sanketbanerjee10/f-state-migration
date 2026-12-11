import { useState, type ReactElement } from 'react';
import { useTranslation } from 'react-i18next';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';

interface LogoutConfirmationProps {
  children: ReactElement;
  confirmLabel: string;
  onConfirm: () => void;
}

export function LogoutConfirmation({
  children,
  confirmLabel,
  onConfirm,
}: LogoutConfirmationProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent onOverlayClick={() => setOpen(false)}>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('common.confirmations.signOutTitle')}</AlertDialogTitle>
          <AlertDialogDescription>
            {t('common.confirmations.signOutDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter className="flex-row gap-2 sm:space-x-0">
          <AlertDialogCancel className="button button-secondary mt-0" data-testid="cancel-logout">
            {t('common.actions.cancel')}
          </AlertDialogCancel>
          <AlertDialogAction
            className="button button-primary"
            data-testid="confirm-logout"
            onClick={onConfirm}
          >
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
