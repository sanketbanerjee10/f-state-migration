// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

function TestAlertDialog() {
  const [open, setOpen] = React.useState(true);

  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent onOverlayClick={() => setOpen(false)}>
        <AlertDialogTitle>Confirm action</AlertDialogTitle>
        <AlertDialogDescription>This action cannot be undone.</AlertDialogDescription>
      </AlertDialogContent>
    </AlertDialog>
  );
}

describe('alert dialog overlay', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('closes the dialog when the overlay is clicked', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<TestAlertDialog />);
    });

    const overlay = document.body.querySelector('[data-state="open"].fixed.inset-0');
    expect(document.body.querySelector('[role="alertdialog"]')).not.toBeNull();
    expect(overlay).not.toBeNull();

    act(() => {
      overlay?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(document.body.querySelector('[role="alertdialog"]')).toBeNull();
  });
});
