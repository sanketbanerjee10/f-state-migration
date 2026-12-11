// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TourHelpButton } from '@/components/interactive-map/tutorial/TourHelpButton';
import { TourOverlay } from '@/components/interactive-map/tutorial/TourOverlay';
import { TourPrompt } from '@/components/interactive-map/tutorial/TourPrompt';
import type { TargetRect } from '@/components/interactive-map/tutorial/useTargetRect';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

describe('map tutorial UI', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    document.querySelectorAll('[data-tour-ui]').forEach((element) => element.remove());
    container?.remove();
    root = null;
    container = null;
  });

  function mount(children: React.ReactNode): HTMLDivElement {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    act(() => root?.render(children));
    return container;
  }

  it('exposes an accessible Help button and invokes its restart action', () => {
    const onStart = vi.fn();
    const host = mount(<TourHelpButton onStart={onStart} />);
    const button = host.querySelector<HTMLButtonElement>('[data-tour="tour-help"]');
    expect(button?.getAttribute('aria-label')).toBe('mapTutorial.help.label');
    act(() => button?.click());
    expect(onStart).toHaveBeenCalledOnce();
  });

  it('shows a non-blocking first-visit prompt with explicit actions', () => {
    const onStart = vi.fn();
    const onSkip = vi.fn();
    mount(<TourPrompt open onStart={onStart} onSkip={onSkip} />);
    const prompt = document.body.querySelector('.map-tour-prompt');
    expect(prompt?.textContent).toContain('mapTutorial.prompt.title');
    const buttons = [...(prompt?.querySelectorAll('button') ?? [])];
    expect(buttons.map(({ textContent }) => textContent)).toEqual([
      'mapTutorial.prompt.start',
      'mapTutorial.prompt.skip',
    ]);
    act(() => buttons[0].click());
    act(() => buttons[1].click());
    expect(onStart).toHaveBeenCalledOnce();
    expect(onSkip).toHaveBeenCalledOnce();
  });

  it('labels the non-modal tour card, announces progress, and wires controls', () => {
    const element = document.createElement('div');
    document.body.appendChild(element);
    Object.defineProperty(element, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        left: 40, top: 50, right: 200, bottom: 200, width: 160, height: 150,
      }),
    });
    const target: TargetRect = {
      hook: 'map-canvas',
      element,
      left: 40,
      top: 50,
      right: 200,
      bottom: 200,
      width: 160,
      height: 150,
    };
    const onBack = vi.fn();
    const onPrimary = vi.fn();
    const onSkip = vi.fn();
    mount(
      <TourOverlay
        open
        stepId="navigate"
        title="Move around the map"
        body={<p>Pan and zoom.</p>}
        progress="2 of 8"
        announcement="Step 2 of 8: Move around the map"
        targets={[target]}
        placement="inside"
        canGoBack
        primaryLabel="Next"
        backLabel="Back"
        skipLabel="Skip tour"
        closeLabel="Close tour"
        focusToken={1}
        onBack={onBack}
        onPrimary={onPrimary}
        onSkip={onSkip}
      />,
    );
    const card = document.body.querySelector<HTMLElement>('.map-tour-card');
    expect(card?.getAttribute('role')).toBe('dialog');
    expect(card?.getAttribute('aria-modal')).toBe('false');
    expect(card?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(card?.getAttribute('aria-describedby')).toBeTruthy();
    expect(document.body.querySelector('[aria-live="polite"]')?.textContent)
      .toBe('Step 2 of 8: Move around the map');
    expect(document.activeElement?.textContent).toContain('Move around the map');

    const buttons = [...(card?.querySelectorAll('button') ?? [])];
    act(() => buttons[0].click());
    act(() => buttons[1].click());
    act(() => buttons[2].dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    })));
    expect(onBack).toHaveBeenCalledOnce();
    expect(onPrimary).toHaveBeenCalledOnce();
    expect(onSkip).toHaveBeenCalledOnce();
  });
});
