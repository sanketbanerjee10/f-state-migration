import { describe, expect, it } from 'vitest';
import {
  advanceSiegeHordeSpawns,
  advanceSiegeHordeDeaths,
  applySiegeHordeDamage,
  createSiegeHordeVisuals,
  hasSiegeHordeDeathAnimation,
  synchronizeSiegeHordeVisuals,
  SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS,
} from '../../../../src/game/siege/SiegeHorde';

describe('Siege horde visuals', () => {
  it('advances newly spawned zombies into their full-size state', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 2 }]);
    expect(visuals.every(({ spawnElapsed }) => spawnElapsed === 0)).toBe(true);

    advanceSiegeHordeSpawns(visuals, SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS / 2);
    expect(visuals.every(({ spawnElapsed }) => spawnElapsed > 0)).toBe(true);
    expect(visuals.every(({ spawnElapsed }) => spawnElapsed < SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS))
      .toBe(true);

    advanceSiegeHordeSpawns(visuals, SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS);
    expect(visuals.every(({ spawnElapsed }) =>
      spawnElapsed === SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS,
    )).toBe(true);
  });

  it('resynchronizes visuals to a recalculated horde without restarting their spawn', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 3 }]);
    advanceSiegeHordeSpawns(visuals, 0.4);

    synchronizeSiegeHordeVisuals(visuals, [
      { kind: 'runner', count: 2 },
      { kind: 'brute', count: 5 },
    ]);

    expect(visuals.reduce((sum, visual) => sum + visual.remainingCount, 0)).toBe(7);
    expect(visuals.map(({ type }) => type)).toEqual(['runner', 'brute', 'brute']);
    expect(visuals.every(({ spawnElapsed }) => spawnElapsed === 0.4)).toBe(true);
  });

  it('keeps visible survivors synchronized with large logical hordes', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 48 }]);
    expect(visuals).toHaveLength(30);
    expect(visuals.reduce((sum, visual) => sum + visual.remainingCount, 0)).toBe(48);
    expect(new Set(visuals.map((visual) => visual.visualType)).size).toBeGreaterThan(1);

    expect(applySiegeHordeDamage(visuals, 47)).toBe(47);
    expect(visuals.reduce((sum, visual) => sum + visual.remainingCount, 0)).toBe(1);
    expect(visuals.some((visual) => visual.remainingCount > 0)).toBe(true);
  });

  it('varies zombie models and spreads them across a wider formation', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 30 }]);
    const widestOffset = Math.max(
      ...visuals.map((visual) => Math.hypot(visual.offsetX, visual.offsetY)),
    );

    expect(visuals.every((visual) => visual.type === 'walker')).toBe(true);
    expect(new Set(visuals.map((visual) => visual.visualType)).size).toBeGreaterThan(1);
    expect(widestOffset).toBeGreaterThan(200);
  });

  it('defeats outer horde visuals before moving inward', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 3 }]);

    applySiegeHordeDamage(visuals, 1);
    expect(visuals[2]?.remainingCount).toBe(0);
    expect(visuals[1]?.remainingCount).toBe(1);
    expect(visuals[0]?.remainingCount).toBe(1);

    applySiegeHordeDamage(visuals, 1);
    expect(visuals[1]?.remainingCount).toBe(0);
    expect(visuals[0]?.remainingCount).toBe(1);
  });

  it('animates defeated visuals before removing them from the scene', () => {
    const visuals = createSiegeHordeVisuals([{ kind: 'walker', count: 3 }]);
    applySiegeHordeDamage(visuals, 1);
    expect(hasSiegeHordeDeathAnimation(visuals)).toBe(true);

    advanceSiegeHordeDeaths(visuals, 0.2);
    expect(visuals.some((visual) => visual.deathElapsed !== null)).toBe(true);
    advanceSiegeHordeDeaths(visuals, 0.3);
    expect(visuals.some((visual) => visual.deathElapsed !== null)).toBe(false);
    expect(visuals.reduce((sum, visual) => sum + visual.remainingCount, 0)).toBe(2);
  });
});
