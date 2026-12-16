// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MapLookupPage } from '@/pages/MapLookupPage';

const mocks = vi.hoisted(() => ({
  setLocation: vi.fn(),
}));

vi.mock('wouter', () => ({
  useLocation: () => ['/map', mocks.setLocation],
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/components/LanguageSelector', () => ({
  LanguageSelector: () => null,
}));

vi.mock('@/components/ui/dialog', () => ({
  Dialog: ({ children }: { children: React.ReactNode }) => <>{children}</>,
  DialogContent: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <div role="dialog" {...props}>{children}</div>
  ),
  DialogDescription: ({ children, ...props }: React.HTMLAttributes<HTMLParagraphElement>) => (
    <p {...props}>{children}</p>
  ),
  DialogHeader: ({ children, ...props }: React.HTMLAttributes<HTMLDivElement>) => (
    <header {...props}>{children}</header>
  ),
  DialogTitle: ({ children, ...props }: React.HTMLAttributes<HTMLHeadingElement>) => (
    <h2 {...props}>{children}</h2>
  ),
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('map lookup page', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  beforeEach(() => {
    mocks.setLocation.mockClear();
  });

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('shows the reference lookup dialog over the empty map display', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<MapLookupPage />));

    expect(container.querySelector('[data-testid="map-lookup-page"]')).not.toBeNull();
    expect(container.querySelector('.map-lookup-empty-display')).not.toBeNull();
    expect(container.querySelector('[role="dialog"]')).not.toBeNull();
    expect(container.querySelector('#map-lookup-reference')).not.toBeNull();
  });

  it('opens the shared map route using the trimmed and encoded reference', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(<MapLookupPage />));

    const input = container.querySelector<HTMLInputElement>('#map-lookup-reference');
    const form = container.querySelector<HTMLFormElement>('form');
    act(() => {
      if (!input) return;
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set?.call(
        input,
        '  map slug  ',
      );
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    act(() => {
      form?.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });

    expect(mocks.setLocation).toHaveBeenCalledWith('/map/shared/map%20slug');
  });
});
