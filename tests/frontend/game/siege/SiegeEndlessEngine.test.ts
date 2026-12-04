// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  SiegeEngine,
  getSiegeBackgroundScrollSpeed,
  getSiegeGateBounds,
  getSiegeGateScrollSpeed,
  getSiegeTimedGateY,
  type SiegeRenderFrame,
  type SiegeRenderer,
  type SiegeRuntimeState,
} from '../../../../src/game/siege/SiegeEngine';
import { loadSiegeDifficultyData } from '../../../../src/game/siege/SiegeRules';
import { applySiegeGate } from '../../../../src/game/siege/SiegeRules';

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
  it('caps a gate reward at the troop limit instead of crashing the run', async () => {
    let scheduledFrame: FrameRequestCallback | null = null;
    let nextFrameId = 0;
    vi.stubGlobal('requestAnimationFrame', (callback: FrameRequestCallback) => {
      scheduledFrame = callback;
      nextFrameId += 1;
      return nextFrameId;
    });
    vi.stubGlobal('cancelAnimationFrame', () => undefined);

    const loadedData = await loadSiegeDifficultyData('medium');
    const data = {
      ...loadedData,
      rules: {
        ...loadedData.rules,
        gateSpawnIntervalSeconds: 0.65,
        gateScrollSpeedPerViewport: 5,
      },
    };
    const level = {
      ...data.levels[0]!,
      startTroops: 1_000_000_000,
      sections: [{
        elements: [{
          type: 'gateRow' as const,
          gates: [0, 1, 2].map((lane) => ({
            lane,
            op: 'add' as const,
            value: lane + 1,
          })),
        }],
        wall: { zombies: [{ kind: 'walker' as const, count: 1 }] },
      }],
    };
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
    const renderer = new SteeringRenderer();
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
      for (let timestamp = 0; timestamp < 5_000; timestamp += 50) {
        if (state?.rowIndex === 1) break;
        const frame = scheduledFrame;
        scheduledFrame = null;
        if (!frame) throw new Error('Siege engine did not schedule its next frame.');
        frame(timestamp);
      }

      expect(state?.rowIndex).toBe(1);
      expect(state?.troops).toBe(1_000_000_000);
    } finally {
      engine.dispose();
    }
  });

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
    const wallTankPositions: number[] = [];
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
      if (frame.phase === 'wall' && frame.hordeCount > 0) {
        wallTankPositions.push(frame.playerX);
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
      const stoppedX = wallTankPositions.at(-1)!;
      engine.movePlayerByTouch(45);
      const nextFrame = scheduledFrame;
      scheduledFrame = null;
      if (!nextFrame) throw new Error('Siege engine did not schedule its next frame.');
      nextFrame(60_050);
      expect(wallTankPositions.at(-1)).toBeGreaterThan(stoppedX);
    } finally {
      engine.dispose();
    }
  });

  it('continues through authored sections without declaring a win early', async () => {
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
    let sawWallWithZombies = false;
    let sawGateProgressDuringHorde = false;
    let sawHordeSpawnBeforeLastGate = false;
    let sawLargerGateGap = false;
    let sawWorldAnchoredHorde = false;
    const finalGateExitSamples: Array<{
      elapsedSeconds: number;
      scrollDistance: number;
      expectedScrollSpeed: number;
    }> = [];
    const postCombatAccelerationSamples: Array<{
      elapsedSeconds: number;
      scrollDistance: number;
      expectedScrollSpeed: number;
    }> = [];
    let previousPreviewGap: number | null = null;
    let lastWallProgress: {
      sectionIndex: number;
      rowIndex: number;
    } | null = null;
    const wallMovementSamples: Array<{
      playerX: number;
      playerY: number;
      scrollDistance: number;
      sectionElapsedSeconds: number;
      hordeDistance: number;
    }> = [];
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
          if (gap > gateSpacing * 2) sawLargerGateGap = true;
          if (
            previousPreviewGap !== null &&
            Math.abs(gap - previousPreviewGap) < 1
          ) {
            sawWorldAnchoredHorde = true;
          }
          previousPreviewGap = gap;
        }
      }
      if (
        frame.phase === 'running' &&
        frame.sectionIndex === 0 &&
        frame.rowIndex === frame.section.elements.length &&
        frame.hordeCount === 0
      ) {
        finalGateExitSamples.push({
          elapsedSeconds: frame.elapsedSeconds,
          scrollDistance: frame.scrollDistance,
          expectedScrollSpeed: getSiegeBackgroundScrollSpeed(
            frame.height,
            frame.gateScrollSpeedPerViewport,
          ),
        });
      }
      if (frame.phase === 'running' && frame.sectionIndex === 1) {
        postCombatAccelerationSamples.push({
          elapsedSeconds: frame.elapsedSeconds,
          scrollDistance: frame.scrollDistance,
          expectedScrollSpeed: getSiegeBackgroundScrollSpeed(
            frame.height,
            frame.gateScrollSpeedPerViewport,
          ),
        });
      }
      if (frame.hordeCount > 0 && firstHordeCount === null) {
        firstHordeCount = frame.hordeCount;
      }
      if (
        frame.phase === 'wall' &&
        frame.hordeCount > 0 &&
        frame.sectionIndex === 0
      ) {
        wallMovementSamples.push({
          playerX: frame.playerX,
          playerY: frame.playerY,
          scrollDistance: frame.scrollDistance,
          sectionElapsedSeconds: frame.sectionElapsedSeconds,
          hordeDistance: Math.hypot(
            frame.playerX - frame.hordeX,
            frame.playerY - frame.hordeY,
          ),
        });
      }
      renderFrame(frame);
    };
    const engine = new SiegeEngine({
      canvas,
      data,
      level,
      renderer,
      onState: (nextState) => {
        state = nextState;
        if (nextState.phase === 'wall' && nextState.zombiesRemaining > 0) {
          sawWallWithZombies = true;
        }
        if (nextState.phase === 'wall' && nextState.zombiesRemaining > 0) {
          if (
            lastWallProgress &&
            (
              nextState.sectionIndex > lastWallProgress.sectionIndex ||
              (
                nextState.sectionIndex === lastWallProgress.sectionIndex &&
                nextState.rowIndex > lastWallProgress.rowIndex
              )
            )
          ) {
            sawGateProgressDuringHorde = true;
          }
          lastWallProgress = {
            sectionIndex: nextState.sectionIndex,
            rowIndex: nextState.rowIndex,
          };
        } else {
          lastWallProgress = null;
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
      expect(sawHordeSpawnBeforeLastGate).toBe(true);
      expect(sawLargerGateGap).toBe(true);
      expect(sawWorldAnchoredHorde).toBe(true);
      expect(sawWallWithZombies).toBe(true);
      expect(sawGateProgressDuringHorde).toBe(false);
      expect(finalGateExitSamples.length).toBeGreaterThan(1);
      const exitSpeeds = finalGateExitSamples.slice(1).map(
        (sample, index) => (
          (sample.scrollDistance - finalGateExitSamples[index]!.scrollDistance) /
          (sample.elapsedSeconds - finalGateExitSamples[index]!.elapsedSeconds)
        ),
      );
      expect(exitSpeeds.length).toBeGreaterThan(1);
      expect(exitSpeeds[0]).toBeLessThan(
        finalGateExitSamples[0]!.expectedScrollSpeed * 0.95,
      );
      expect(exitSpeeds.at(-1)).toBeLessThan(exitSpeeds[0]!);
      const accelerationSpeeds = postCombatAccelerationSamples.slice(1).map(
        (sample, index) => (
          (sample.scrollDistance - postCombatAccelerationSamples[index]!.scrollDistance) /
          (sample.elapsedSeconds - postCombatAccelerationSamples[index]!.elapsedSeconds)
        ),
      );
      expect(accelerationSpeeds.length).toBeGreaterThan(3);
      expect(accelerationSpeeds[0]).toBeLessThan(
        postCombatAccelerationSamples[0]!.expectedScrollSpeed * 0.5,
      );
      expect(accelerationSpeeds.at(-1)).toBeGreaterThan(accelerationSpeeds[0]!);
      expect(wallMovementSamples.length).toBeGreaterThan(1);
      expect(new Set(wallMovementSamples.map(({ playerX }) => playerX)).size).toBe(1);
      expect(new Set(wallMovementSamples.map(({ playerY }) => playerY)).size).toBe(1);
      expect(new Set(wallMovementSamples.map(({ scrollDistance }) => scrollDistance)).size).toBe(1);
      expect(new Set(wallMovementSamples.map(({ sectionElapsedSeconds }) => sectionElapsedSeconds)).size).toBe(1);
      expect(wallMovementSamples.at(-1)!.hordeDistance)
        .toBeLessThan(wallMovementSamples[0]!.hordeDistance);
      expect(firstHordeCount).toBe(
        level.sections[0]!.wall.zombies.reduce(
          (total, group) => total + group.count,
          0,
        ),
      );
    } finally {
      engine.dispose();
    }
  });
});
