// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import english from '@/i18n/locales/en.json';
import { resolveTourMode, resolveTourVariant } from '@/components/interactive-map/tutorial/tourContext';
import {
  getCurrentTourStep,
  initialTourState,
  tourReducer,
} from '@/components/interactive-map/tutorial/tourReducer';
import {
  TOUR_STEPS,
  getTourStepsForMode,
  getTourStepsForTopic,
} from '@/components/interactive-map/tutorial/tourSteps';
import { isTourTargetAvailable } from '@/components/interactive-map/tutorial/tourTargets';
import {
  CAPITAL_WAR_TOUR_STORAGE_KEY,
  readTourStatus,
  TOUR_STORAGE_KEY,
  TOUR_STORAGE_VERSION,
  writeTourStatus,
} from '@/components/interactive-map/tutorial/tourStorage';

describe('map tutorial steps and context', () => {
  it('has unique editor steps and no viewer steps in this pass', () => {
    expect(new Set(TOUR_STEPS.map(({ id }) => id)).size).toBe(TOUR_STEPS.length);
    for (const { id } of TOUR_STEPS) {
      expect(english.mapTutorial.steps[id].title).toBeTruthy();
    }
    expect(english.mapTutorial.steps.welcome.body)
      .not.toContain("You don't draw or move anything.");
    expect(english.mapTutorial.steps.navigate.bodyTouch.toLowerCase()).toContain('pinch');
    expect(english.mapTutorial.steps).not.toHaveProperty('modes');
    expect(english.mapTutorial.steps.stageList.bodyDesktop).toContain('saved assignment stages');
    expect(english.mapTutorial.steps.stageList.bodyMobile).toContain('Tap the current stage name');
    expect(english.mapTutorial.steps.stageDetails.bodyDesktop).toContain('pattern marker');
    expect(english.mapTutorial.steps.stageCompare.bodyMobile).toContain('Custom stages are not included');
    expect(english.mapTutorial.steps.stageAdd.bodyDesktop).toContain('unique stage name');
    expect(english.mapTutorial.steps.stageAdd.bodyMobile).toContain('tap Add stage');
    expect(english.mapTutorial.topics).not.toHaveProperty('modes');
    expect(english.mapTutorial.addAllianceGuide.steps.name.title).toBe('Add an alliance name');
    expect(english.mapTutorial.steps.assign.bodyWaiting.toLowerCase()).toContain('select any region');
    expect(english.mapTutorial.steps.shareMap.owner).toContain('Edit URL');
    expect(english.mapTutorial.steps.shareMap.owner).toContain('available slug');
    expect(english.mapTutorial.steps.restartTutorial.body).toContain('Help');
    const guestSteps = getTourStepsForMode('editor-guest', false).map(({ id }) => id);
    expect(guestSteps).toHaveLength(14);
    expect(getTourStepsForTopic('stageSelector', 'editor-guest')).toEqual([
      'stageList',
      'stageDetails',
      'stageCompare',
    ]);
    expect(getTourStepsForTopic('stageSelector', 'editor-owner')).toEqual([
      'stageList',
      'stageDetails',
      'stageCompare',
      'stageAdd',
    ]);
    expect(guestSteps.indexOf('addAlliance')).toBe(guestSteps.indexOf('assign') - 1);
    expect(guestSteps[guestSteps.length - 1]).toBe('restartTutorial');
    const ownerStepsWithoutOtherMaps = getTourStepsForMode('editor-owner', false).map(({ id }) => id);
    expect(ownerStepsWithoutOtherMaps).toContain('mapManagement');
    expect(ownerStepsWithoutOtherMaps).not.toContain('importAlliances');
    expect(getTourStepsForMode('editor-owner', true).map(({ id }) => id))
      .toContain('importAlliances');
    expect(getTourStepsForMode('editor-owner', true).map(({ id }) => id))
      .toContain('mapManagement');
    expect(getTourStepsForTopic('importAlliances', 'editor-owner', false)).toEqual([]);
    expect(getTourStepsForTopic('importAlliances', 'editor-owner', true)).toEqual(['importAlliances']);
    expect(getTourStepsForTopic('addAlliance', 'editor-owner')).toEqual(['manage', 'addAlliance']);
    expect(getTourStepsForTopic('saveShare', 'editor-owner')).toEqual([
      'saveChanges',
      'downloadMap',
      'shareMap',
    ]);
    expect(getTourStepsForMode('viewer')).toEqual([]);
  });

  it('resolves owner, guest, and step-specific variants', () => {
    expect(resolveTourMode(false)).toBe('editor-guest');
    expect(resolveTourMode(true)).toBe('editor-owner');
    const guest = {
      mode: 'editor-guest' as const,
      isCompact: false,
      isTouch: false,
      isMobile: false,
      hasAlliances: false,
    };
    expect(resolveTourVariant('navigate', guest)).toBe('desktop');
    expect(resolveTourVariant('alliances', guest)).toBe('empty');
    expect(resolveTourVariant('assign', guest)).toBe('noAlliances');
    expect(resolveTourVariant('saveChanges', guest)).toBe('guest');
    expect(resolveTourVariant('downloadMap', guest)).toBe('guest');
    expect(resolveTourVariant('shareMap', guest)).toBe('guest');
    expect(resolveTourVariant('navigate', { ...guest, isTouch: true })).toBe('touch');
    expect(resolveTourVariant('stageList', guest)).toBe('desktop');
    expect(resolveTourVariant('stageList', { ...guest, isMobile: true })).toBe('mobile');
    expect(resolveTourVariant('alliances', { ...guest, hasAlliances: true })).toBeUndefined();
    expect(resolveTourVariant('shareMap', { ...guest, mode: 'editor-owner' })).toBe('owner');
  });
});

describe('map tutorial reducer', () => {
  it('starts, navigates, pauses/resumes, skips, and finishes', () => {
    let state = tourReducer(initialTourState, { type: 'PROMPT_SHOW' });
    expect(state.status).toBe('prompting');
    state = tourReducer(state, { type: 'START', steps: ['welcome', 'navigate', 'modes'] });
    expect(getCurrentTourStep(state)).toBe('welcome');
    state = tourReducer(state, { type: 'NEXT' });
    expect(getCurrentTourStep(state)).toBe('navigate');
    state = tourReducer(state, { type: 'DIALOG_OPENED' });
    expect(state.status).toBe('paused');
    state = tourReducer(state, { type: 'DIALOG_CLOSED' });
    expect(getCurrentTourStep(state)).toBe('navigate');
    state = tourReducer(state, { type: 'STEP_UNAVAILABLE', direction: 'forward' });
    expect(state.steps).toEqual(['welcome', 'modes']);
    expect(state.skippedSteps).toEqual(['navigate']);
    expect(getCurrentTourStep(state)).toBe('modes');
    state = tourReducer(state, { type: 'FINISH' });
    expect(state.status).toBe('closed');
  });

  it('backs over unavailable steps and closes without persisting on unmount', () => {
    let state = tourReducer(initialTourState, { type: 'START', steps: ['welcome', 'navigate', 'modes'] });
    state = tourReducer(state, { type: 'NEXT' });
    state = tourReducer(state, { type: 'NEXT' });
    state = tourReducer(state, { type: 'STEP_UNAVAILABLE', direction: 'backward' });
    expect(getCurrentTourStep(state)).toBe('navigate');
    expect(state.steps).toEqual(['welcome', 'navigate']);
    state = tourReducer(state, { type: 'BACK' });
    expect(getCurrentTourStep(state)).toBe('welcome');
    expect(tourReducer(state, { type: 'UNMOUNT' }).status).toBe('closed');
  });

  it('restarts from closed state and closes on skip/escape', () => {
    const closed = tourReducer(initialTourState, { type: 'SKIP' });
    expect(tourReducer(closed, { type: 'START', steps: ['welcome'] }).status).toBe('running');
    expect(tourReducer(initialTourState, { type: 'ESCAPE' }).status).toBe('closed');
  });
});

describe('map tutorial storage', () => {
  it('round-trips completed and dismissed status, and rejects invalid records', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    };
    writeTourStatus('completed', storage);
    expect(readTourStatus(storage)).toMatchObject({
      version: TOUR_STORAGE_VERSION,
      status: 'completed',
    });
    expect(memory.has(TOUR_STORAGE_KEY)).toBe(true);
    memory.set(TOUR_STORAGE_KEY, '{bad json');
    expect(readTourStatus(storage)).toBeNull();
    memory.set(TOUR_STORAGE_KEY, JSON.stringify({ version: -1, status: 'dismissed', at: 'now' }));
    expect(readTourStatus(storage)).toBeNull();
    memory.clear();
    writeTourStatus('dismissed', storage);
    expect(readTourStatus(storage)?.status).toBe('dismissed');
  });

  it('stores the Capital tutorial status separately from the City Map tutorial', () => {
    const memory = new Map<string, string>();
    const storage = {
      getItem: (key: string) => memory.get(key) ?? null,
      setItem: (key: string, value: string) => memory.set(key, value),
    };
    writeTourStatus('completed', storage, CAPITAL_WAR_TOUR_STORAGE_KEY);
    expect(readTourStatus(storage)).toBeNull();
    expect(readTourStatus(storage, CAPITAL_WAR_TOUR_STORAGE_KEY)?.status).toBe('completed');
  });

  it('treats inaccessible storage as empty and does not throw on writes', () => {
    const unavailable = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
    };
    expect(readTourStatus(unavailable)).toBeNull();
    expect(() => writeTourStatus('dismissed', unavailable)).not.toThrow();
  });
});

describe('map tutorial target visibility', () => {
  function visibleElement(): HTMLDivElement {
    const element = document.createElement('div');
    document.body.appendChild(element);
    Object.defineProperty(element, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({
        x: 10, y: 10, left: 10, top: 10, right: 30, bottom: 30,
        width: 20, height: 20, toJSON: () => ({}),
      }),
    });
    return element;
  }

  it('rejects disconnected, zero-size, offscreen, and hidden targets', () => {
    const element = visibleElement();
    expect(isTourTargetAvailable(element, { width: 100, height: 100 })).toBe(true);
    element.remove();
    expect(isTourTargetAvailable(element, { width: 100, height: 100 })).toBe(false);

    const zero = visibleElement();
    Object.defineProperty(zero, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 }),
    });
    expect(isTourTargetAvailable(zero, { width: 100, height: 100 })).toBe(false);

    const offscreen = visibleElement();
    Object.defineProperty(offscreen, 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 120, top: 10, right: 140, bottom: 30, width: 20, height: 20 }),
    });
    expect(isTourTargetAvailable(offscreen, { width: 100, height: 100 })).toBe(false);

    const hiddenParent = document.createElement('div');
    hiddenParent.setAttribute('aria-hidden', 'true');
    const child = visibleElement();
    hiddenParent.appendChild(child);
    expect(isTourTargetAvailable(child, { width: 100, height: 100 })).toBe(false);
  });

  it('rejects hidden and inert ancestors', () => {
    const hidden = visibleElement();
    hidden.hidden = true;
    expect(isTourTargetAvailable(hidden, { width: 100, height: 100 })).toBe(false);

    const inertParent = document.createElement('div');
    inertParent.setAttribute('inert', '');
    const child = visibleElement();
    inertParent.appendChild(child);
    expect(isTourTargetAvailable(child, { width: 100, height: 100 })).toBe(false);
  });
});
