// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TourHelpButton } from '@/components/interactive-map/tutorial/TourHelpButton';
import { TourOverlay } from '@/components/interactive-map/tutorial/TourOverlay';
import { TourPicker } from '@/components/interactive-map/tutorial/TourPicker';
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
    document.querySelectorAll('.map-tour-test-target').forEach((element) => element.remove());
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
    const onOpenHelp = vi.fn();
    const host = mount(<TourHelpButton onOpenHelp={onOpenHelp} />);
    const button = host.querySelector<HTMLButtonElement>('[data-tour="tour-help"]');
    expect(button?.getAttribute('aria-label')).toBe('mapTutorial.help.label');
    act(() => button?.click());
    expect(onOpenHelp).toHaveBeenCalledOnce();
  });

  it('lists feature tutorials in a modal and disables unavailable topics', () => {
    const onSelect = vi.fn();
    mount(
      <TourPicker
        open
        isAuthenticated
        hasOtherMaps={false}
        hasAlliances={false}
        canAddAlliance={false}
        onOpenChange={vi.fn()}
        onSelect={onSelect}
      />,
    );
    const dialog = document.body.querySelector<HTMLElement>('.map-tour-picker');
    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('data-tour-ui')).toBe('true');
    expect(dialog?.querySelector('.map-tour-picker-heading-icon')).toBeNull();
    expect(dialog?.textContent).toContain('mapTutorial.topics.addAlliance.title');
    expect(dialog?.textContent).toContain('mapTutorial.picker.categories.mapBasics');
    expect(dialog?.querySelector('[data-tour-topic="assign"]')).toHaveProperty('disabled', true);
    expect(dialog?.querySelector('[data-tour-topic="addAlliance"]')).toHaveProperty('disabled', true);
    expect(dialog?.querySelector('[data-tour-topic="mapManagement"]')).not.toBeNull();
    expect(dialog?.querySelector('[data-tour-topic="importAlliances"]')).toHaveProperty('disabled', true);
    expect(dialog?.querySelector('[data-tour-topic="manage"]')).toBeNull();

    const content = dialog?.querySelector('.map-tour-picker-content');
    const featured = dialog?.querySelector<HTMLButtonElement>('[data-tour-topic="full"]');
    const startAction = featured?.querySelector<HTMLSpanElement>('.map-tour-picker-featured-action');
    expect(dialog?.querySelector('.map-tour-picker-footer')).toBeNull();
    expect(content?.contains(featured ?? null)).toBe(true);
    expect(startAction?.textContent).toContain('mapTutorial.picker.startTour');

    act(() => featured?.click());
    act(() => startAction?.click());
    expect(onSelect).toHaveBeenCalledWith('full');
    expect(onSelect).toHaveBeenCalledTimes(2);
  });

  it('routes each feature card to its existing tutorial topic', () => {
    const onSelect = vi.fn();
    mount(
      <TourPicker
        open
        isAuthenticated
        hasOtherMaps
        hasAlliances
        canAddAlliance
        onOpenChange={vi.fn()}
        onSelect={onSelect}
      />,
    );
    const dialog = document.body.querySelector<HTMLElement>('.map-tour-picker');
    const topicIds = [
      'full',
      'navigate',
      'stageSelector',
      'mapManagement',
      'alliances',
      'importAlliances',
      'addAlliance',
      'assign',
      'unassigned',
      'saveShare',
    ] as const;

    topicIds.forEach((topicId) => {
      const button = dialog?.querySelector<HTMLButtonElement>(`[data-tour-topic="${topicId}"]`);
      expect(button).toBeTruthy();
      act(() => button?.click());
    });

    expect(onSelect.mock.calls.map(([topicId]) => topicId)).toEqual(topicIds);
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
    element.className = 'map-tour-test-target';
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
    expect(card?.querySelector('.map-tour-close')).toBeNull();
    expect(document.body.querySelector('[aria-live="polite"]')?.textContent)
      .toBe('Step 2 of 8: Move around the map');
    expect(document.activeElement?.textContent).toContain('Move around the map');

    const footer = card?.querySelector('.map-tour-footer');
    expect(footer?.firstElementChild).toBe(card?.querySelector('.map-tour-skip'));
    expect(footer?.lastElementChild).toBe(card?.querySelector('.map-tour-actions'));
    act(() => card?.querySelector<HTMLButtonElement>('.map-tour-secondary')?.click());
    act(() => card?.querySelector<HTMLButtonElement>('.map-tour-primary')?.click());
    act(() => card?.querySelector<HTMLButtonElement>('.map-tour-skip')?.click());
    act(() => card?.dispatchEvent(new KeyboardEvent('keydown', {
      key: 'Escape',
      bubbles: true,
    })));
    expect(onBack).toHaveBeenCalledOnce();
    expect(onPrimary).toHaveBeenCalledOnce();
    expect(onSkip).toHaveBeenCalledTimes(2);
  });
});
