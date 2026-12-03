// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SiegeEngine,
  getSiegeGateBounds,
  getSiegeGateScrollSpeed,
  getSiegeTimedGateY,
  type SiegeRenderFrame,
  type SiegeRenderer,
  type SiegeRuntimeState,
} from '../../../../src/game/siege/SiegeEngine';
import { loadSiegeDifficultyData } from '../../../../src/game/siege/SiegeRules';
import { applySiegeGate } from '../../../../src/game/siege/SiegeRules';
import { DEFAULT_IMPOSSIBLE_CONFIG, zombieCountForStage } from '../../../../src/game/siege/SiegeEndless';

class SteeringRenderer implements SiegeRenderer {
  engine: SiegeEngine | null = null;

  resize(): void {}

  render(frame: SiegeRenderFrame): void {
    if (!this.engine || frame.phase !== 'running') return;
    const element = frame.section.elements[frame.rowIndex];
    if (!element || element.type !== 'gateRow') return;

    const bestGate = element.gates.reduce((best, gate) => (
      applySiegeGate(frame.troops, gate, true) >
        applySiegeGate(frame.troops, best, true)
        ? gate
        : best
    ));
    const targetX = getSiegeGateBounds(
      frame.width,
      frame.laneCount,
      bestGate,
    ).center;
    this.engine.movePlayerByTouch(targetX - frame.playerX);
  }

  dispose(): void {}
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('Impossible Siege engine', () => {
  it('pre-spawns campaign zombies before the final gate and activates them after it', async () => {
    let scheduledFrame: FrameRequestCallback | null = null;
    let nextFrameId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      scheduledFrame = callback;
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);

    const loadedData = await loadSiegeDifficultyData('easy');
    const data = {
      ...loadedData,
      rules: {
        ...loadedData.rules,
        gateSpawnIntervalSeconds: 0.65,
        gateScrollSpeedPerViewport: 5,
      },
    };
    const level = { ...data.levels[0]!, startTroops: 1_000_000_000 };
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 900,
      bottom: 600,
      width: 900,
      height: 600,
      toJSON: () => ({}),
    });
    let state: SiegeRuntimeState | null = null;
    let sawPreSpawn = false;
    const renderer = new SteeringRenderer();
    const renderFrame = renderer.render.bind(renderer);
    renderer.render = (frame) => {
      if (
        frame.phase === 'running' &&
        frame.rowIndex === frame.section.elements.length - 1 &&
        frame.hordeCount === 0 &&
        frame.zombies.length > 0
      ) {
        sawPreSpawn = true;
      }
      renderFrame(frame);
    };
    const engine = new SiegeEngine({
      canvas,
      data,
      level,
      renderer,
      onState: (nextState) => { state = nextState; },
      onComplete: () => undefined,
      onPauseRequest: () => undefined,
    });
    renderer.engine = engine;

    try {
      for (let timestamp = 0; timestamp < 60_000; timestamp += 50) {
        if (state?.phase === 'wall') break;
        const frame = scheduledFrame;
        scheduledFrame = null;
        if (!frame) throw new Error('Siege engine did not schedule its next frame.');
        frame(timestamp);
      }

      expect(sawPreSpawn).toBe(true);
      expect(state?.phase).toBe('wall');
      expect(state?.zombiesRemaining).toBeGreaterThan(0);
    } finally {
      engine.dispose();
    }
  });

  it('continues past multiple generated sections without declaring a win', async () => {
    let scheduledFrame: FrameRequestCallback | null = null;
    let nextFrameId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      scheduledFrame = callback;
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);

    const loadedData = await loadSiegeDifficultyData('impossible');
    const data = {
      ...loadedData,
      rules: {
        ...loadedData.rules,
        gateSpawnIntervalSeconds: 0.65,
        gateScrollSpeedPerViewport: 5,
      },
    };
    const level = { ...data.levels[0]!, startTroops: 1_000_000_000 };
    const canvas = document.createElement('canvas');
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      x: 0,
      y: 0,
      left: 0,
      top: 0,
      right: 900,
      bottom: 600,
      width: 900,
      height: 600,
      toJSON: () => ({}),
    });
    let state: SiegeRuntimeState | null = null;
    let firstHordeCount: number | null = null;
    let sawRunningHorde = false;
    let sawWallWithZombies = false;
    let sawGateProgressDuringHorde = false;
    let sawHordeSpawnBeforeLastGate = false;
    let sawLargerGateGap = false;
    let sawWorldAnchoredHorde = false;
    let previousPreviewGap: number | null = null;
    let lastConcurrentGateProgress: {
      sectionIndex: number;
      rowIndex: number;
    } | null = null;
    const renderer = new SteeringRenderer();
    const renderFrame = renderer.render.bind(renderer);
    renderer.render = (frame) => {
      if (
        frame.phase === 'running' &&
        frame.rowIndex === frame.section.elements.length - 1 &&
        frame.hordeCount === 0 &&
        frame.zombies.length > 0
      ) {
        sawHordeSpawnBeforeLastGate = true;
        const scrollSpeed = getSiegeGateScrollSpeed(
          frame.height,
          frame.gateScrollSpeedPerViewport,
        );
        const finalGateY = getSiegeTimedGateY(
          -56,
          frame.sectionElapsedSeconds,
          frame.rowIndex,
          frame.gateSpawnIntervalSeconds,
          scrollSpeed,
        );
        if (finalGateY !== null) {
          const gap = finalGateY - frame.hordeY;
          const gateSpacing = scrollSpeed * frame.gateSpawnIntervalSeconds;
          if (gap > gateSpacing) sawLargerGateGap = true;
          if (
            previousPreviewGap !== null &&
            Math.abs(gap - previousPreviewGap) < 1
          ) {
            sawWorldAnchoredHorde = true;
          }
          previousPreviewGap = gap;
        }
      }
      if (frame.hordeCount > 0 && firstHordeCount === null) {
        firstHordeCount = frame.hordeCount;
      }
      renderFrame(frame);
    };
    const engine = new SiegeEngine({
      canvas,
      data,
      level,
      renderer,
      runSeed: 129,
      onState: (nextState) => {
        state = nextState;
        if (nextState.phase === 'wall' && nextState.zombiesRemaining > 0) {
          sawWallWithZombies = true;
        }
        if (nextState.phase === 'running' && nextState.zombiesRemaining > 0) {
          sawRunningHorde = true;
          if (
            lastConcurrentGateProgress &&
            (
              nextState.sectionIndex > lastConcurrentGateProgress.sectionIndex ||
              (
                nextState.sectionIndex === lastConcurrentGateProgress.sectionIndex &&
                nextState.rowIndex > lastConcurrentGateProgress.rowIndex
              )
            )
          ) {
            sawGateProgressDuringHorde = true;
          }
          lastConcurrentGateProgress = {
            sectionIndex: nextState.sectionIndex,
            rowIndex: nextState.rowIndex,
          };
        }
      },
      onComplete: () => { throw new Error('Impossible mode must not declare a win.'); },
      onPauseRequest: () => undefined,
    });
    renderer.engine = engine;

    try {
      for (let timestamp = 0; timestamp < 120_000; timestamp += 50) {
        if (state?.sectionIndex && state.sectionIndex >= 2) break;
        const frame = scheduledFrame;
        scheduledFrame = null;
        if (!frame) throw new Error('Siege engine did not schedule its next frame.');
        frame(timestamp);
      }

      expect(state?.phase).toBe('running');
      expect(state?.sectionIndex).toBeGreaterThanOrEqual(2);
      expect(state?.sectionsCompleted).toBeGreaterThanOrEqual(2);
      expect(state?.score).toBeGreaterThanOrEqual(200);
      expect(state?.gatesCleared).toBeGreaterThan(0);
      expect(state?.score).toBe(
        100 * state!.sectionsCompleted +
        10 * state!.gatesCleared +
        10 * state!.zombiesKilled,
      );
      expect(sawRunningHorde).toBe(true);
      expect(sawHordeSpawnBeforeLastGate).toBe(true);
      expect(sawLargerGateGap).toBe(true);
      expect(sawWorldAnchoredHorde).toBe(true);
      expect(sawWallWithZombies).toBe(false);
      expect(sawGateProgressDuringHorde).toBe(true);
      expect(firstHordeCount).toBe(
        zombieCountForStage(DEFAULT_IMPOSSIBLE_CONFIG, 129, 0),
      );
    } finally {
      engine.dispose();
    }
  });
});
