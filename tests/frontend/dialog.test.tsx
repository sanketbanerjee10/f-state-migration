// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AlertDialogHeader } from '@/components/ui/alert-dialog';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { DrawerHeader } from '@/components/ui/drawer';
import { SheetHeader } from '@/components/ui/sheet';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

function TestDialog({ showCloseButton }: { showCloseButton?: boolean }) {
  return (
    <Dialog open>
      <DialogContent showCloseButton={showCloseButton}>
        <DialogTitle>Dialog title</DialogTitle>
      </DialogContent>
    </Dialog>
  );
}

describe('dialog components', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('can hide the close button and shows it by default', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(<TestDialog showCloseButton={false} />);
    });
    expect(document.body.querySelector('.map-assignment-close')).toBeNull();

    act(() => {
      root?.render(<TestDialog />);
    });
    expect(document.body.querySelector('.map-assignment-close')).not.toBeNull();
  });

  it('keeps modal headers left-aligned at every viewport size', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <>
          <DialogHeader>Dialog header</DialogHeader>
          <AlertDialogHeader>Alert dialog header</AlertDialogHeader>
          <SheetHeader>Sheet header</SheetHeader>
          <DrawerHeader>Drawer header</DrawerHeader>
        </>,
      );
    });

    const headers = container.querySelectorAll('div');
    expect(headers).toHaveLength(4);
    headers.forEach((header) => {
      expect(header.classList.contains('text-left')).toBe(true);
      expect(header.classList.contains('text-center')).toBe(false);
    });
  });
});
