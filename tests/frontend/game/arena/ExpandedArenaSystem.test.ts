import { describe, expect, it } from 'vitest';
import {
  createArenaObstacleEntities,
  createMilitaryOutpostObjects,
  getArenaLayoutPool,
} from '@/game/arena/ArenaSystem';
import {
  BIG_ARENA_SIZE,
  createArenaLayoutForMapSize,
} from '@/game/arena/ExpandedArenaSystem';
import {
  createGameState,
  resizeGameStateArenaMap,
} from '@/game/core/GameState';

describe('expanded arena layouts', () => {
  it('keeps the canonical core centered and adds the documented military sectors', () => {
    const core = getArenaLayoutPool('military')[0]!;
    const expanded = createArenaLayoutForMapSize(core, 'big');

    expect(expanded.coreObstacleCount).toBe(7);
    expect(expanded.obstacles).toHaveLength(41);
    expect(expanded.obstacles[0]).toMatchObject({
      width: 62,
      height: 74,
    });
    expect(expanded.obstacles[0]!.xFraction).toBeCloseTo(0.4232, 12);
    expect(expanded.obstacles[0]!.yFraction).toBeCloseTo(0.44886363636363635, 12);
    expect(expanded.obstacles[7]).toMatchObject({
      xFraction: 0.38,
      yFraction: 0.18181818181818182,
      width: 120,
      height: 24,
    });
    expect(expanded.barrels).toHaveLength(6);
  });

  it('adds the industrial gas and contaminated hazard positions without changing core footprints', () => {
    const industrial = createArenaLayoutForMapSize(
      getArenaLayoutPool('industrial')[0]!,
      'big',
    );
    const contaminated = createArenaLayoutForMapSize(
      getArenaLayoutPool('contaminated')[0]!,
      'big',
    );

    expect(industrial.coreObstacleCount).toBe(9);
    expect(industrial.obstacles).toHaveLength(42);
    expect(industrial.gasCylinders).toHaveLength(3);
    const industrialObstacles = createArenaObstacleEntities(
      industrial.obstacles,
      industrial.theme,
      industrial.coreObstacleCount,
    );
    expect(
      industrialObstacles.slice(industrial.coreObstacleCount).filter(
        (obstacle) => obstacle.kind === 'wall',
      ).every((obstacle) => obstacle.industrialMotion === undefined),
    ).toBe(true);
    expect(contaminated.coreObstacleCount).toBe(7);
    expect(contaminated.obstacles).toHaveLength(38);
    expect(contaminated.barrels).toHaveLength(7);
  });

  it('adds twelve collision-safe obstacles distributed across the expanded map for every theme layout', () => {
    for (const theme of ['military', 'industrial', 'contaminated', 'urban', 'bunker'] as const) {
      for (const core of getArenaLayoutPool(theme)) {
        const layout = createArenaLayoutForMapSize(core, 'big');
        const generated = layout.obstacles.slice(-12);

        expect(generated).toHaveLength(12);
        for (let index = 0; index < generated.length; index += 1) {
          const obstacle = generated[index]!;
          const x = obstacle.xFraction * BIG_ARENA_SIZE.width;
          const y = obstacle.yFraction * BIG_ARENA_SIZE.height;
          for (const other of layout.obstacles.slice(0, layout.obstacles.length - 12 + index)) {
            const dx = Math.abs(x - other.xFraction * BIG_ARENA_SIZE.width);
            const dy = Math.abs(y - other.yFraction * BIG_ARENA_SIZE.height);
            expect(
              dx >= (obstacle.width + other.width) / 2 ||
              dy >= (obstacle.height + other.height) / 2,
            ).toBe(true);
          }
        }
      }
    }

    const generated = createArenaLayoutForMapSize(
      getArenaLayoutPool('urban')[0]!,
      'big',
    ).obstacles.slice(-12);
    const quadrantCounts = [0, 0, 0, 0];
    for (const obstacle of generated) {
      const right = obstacle.xFraction >= 0.5 ? 1 : 0;
      const bottom = obstacle.yFraction >= 0.5 ? 1 : 0;
      quadrantCounts[bottom * 2 + right] += 1;
    }
    expect(quadrantCounts.every((count) => count >= 2)).toBe(true);
  });

  it('creates a playable 200 by 132 metre world and returns cleanly to the classic arena', () => {
    const state = createGameState(
      BIG_ARENA_SIZE.width,
      BIG_ARENA_SIZE.height,
      'standard',
      null,
      0,
      true,
      undefined,
      0,
      'big',
    );
    expect(state.arenaMapSize).toBe('big');
    expect(state.arenaWidth).toBe(4000);
    expect(state.arenaHeight).toBe(2640);
    expect(state.player.x).toBe(2000);
    expect(state.player.y).toBe(1380);
    expect(state.arenaObstacles.length).toBeGreaterThan(7);
    const turretXFractions = state.militaryObjects
      .filter((object) => object.kind === 'abandoned-turret')
      .map((object) => object.xFraction)
      .sort((left, right) => left - right);
    expect(turretXFractions).toHaveLength(2);
    expect(turretXFractions[0]).toBeLessThanOrEqual(0.2);
    expect(turretXFractions[1]).toBeGreaterThanOrEqual(0.8);

    resizeGameStateArenaMap(state, 'classic', 960, 540);
    expect(state.arenaMapSize).toBe('classic');
    expect(state.arenaWidth).toBe(960);
    expect(state.arenaHeight).toBe(540);
    expect(state.arenaObstacles).toHaveLength(7);
    expect(state.barrels).toHaveLength(2);
  });

  it('creates expanded campaign arenas when the 3D renderer is selected', () => {
    const state = createGameState(
      BIG_ARENA_SIZE.width,
      BIG_ARENA_SIZE.height,
      'level',
      1,
      0,
      true,
      undefined,
      0,
      'big',
    );

    expect(state.arenaMapSize).toBe('big');
    expect(state.arenaObstacles.length).toBeGreaterThan(7);
  });

  it('supports expanded bounds for all five existing themes', () => {
    for (const theme of ['military', 'industrial', 'contaminated', 'urban', 'bunker'] as const) {
      const layout = createArenaLayoutForMapSize(
        getArenaLayoutPool(theme)[0]!,
        'big',
      );
      for (const obstacle of layout.obstacles) {
        const x = obstacle.xFraction * BIG_ARENA_SIZE.width;
        const y = obstacle.yFraction * BIG_ARENA_SIZE.height;
        expect(x - obstacle.width / 2).toBeGreaterThanOrEqual(0);
        expect(x + obstacle.width / 2).toBeLessThanOrEqual(BIG_ARENA_SIZE.width);
        expect(y - obstacle.height / 2).toBeGreaterThanOrEqual(0);
        expect(y + obstacle.height / 2).toBeLessThanOrEqual(BIG_ARENA_SIZE.height);
      }
    }
  });

  it('places military turrets at opposite map ends for every expanded military layout', () => {
    for (const core of getArenaLayoutPool('military')) {
      const layout = createArenaLayoutForMapSize(core, 'big');
      const turrets = createMilitaryOutpostObjects(
        'military',
        `expanded-${core.id}`,
        layout,
        BIG_ARENA_SIZE,
      ).filter((object) => object.kind === 'abandoned-turret');
      const xFractions = turrets
        .map((turret) => turret.xFraction)
        .sort((left, right) => left - right);

      expect(xFractions).toHaveLength(2);
      expect(xFractions[0]).toBeLessThanOrEqual(0.2);
      expect(xFractions[1]).toBeGreaterThanOrEqual(0.8);
    }
  });
});
