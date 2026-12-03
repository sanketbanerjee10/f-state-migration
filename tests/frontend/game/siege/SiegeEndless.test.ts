import { describe, expect, it } from 'vitest';
import {
  DEFAULT_IMPOSSIBLE_CONFIG,
  generateImpossibleSequence,
  getImpossibleGateSpawnInterval,
  zombieCountForStage,
} from '../../../../src/game/siege/SiegeEndless';
import { validateSiegeGate } from '../../../../src/game/siege/SiegeRules';
import type { SiegeSection } from '../../../../src/game/siege/SiegeRules';

const template: SiegeSection = {
  elements: [],
  wall: {
    zombies: [
      { kind: 'walker', count: 3 },
      { kind: 'runner', count: 1 },
    ],
  },
};

const generate = (
  seed: number,
  stage: number,
  entryTroops: number,
  laneCount = 3,
) => generateImpossibleSequence({
  runSeed: seed,
  sequenceIndex: stage,
  entryTroops,
  laneCount,
  template,
});

describe('Impossible sequence generation', () => {
  it('reproduces complete sequences for identical inputs and varies between run seeds', () => {
    const first = generate(7123, 0, 100);
    expect(generate(7123, 0, 100)).toEqual(first);
    expect(generate(7124, 0, 100).section).not.toEqual(first.section);
  });

  it('keeps encounter strength and length independent from entry troops', () => {
    const lowTroops = generate(55, 1, 50);
    const highTroops = generate(55, 1, 5_000_000);
    expect(highTroops.meta.zombies).toBe(lowTroops.meta.zombies);
    expect(highTroops.meta.length).toBe(lowTroops.meta.length);
    expect(zombieCountForStage(DEFAULT_IMPOSSIBLE_CONFIG, 55, 1))
      .toBe(lowTroops.meta.zombies);
  });

  it('uses the sequence generator output as the live variable-length section', () => {
    const generated = generate(4, 0, 100, 4);
    expect(generated.section.elements).toHaveLength(generated.meta.length);
    expect(generated.rows).toHaveLength(generated.meta.length);
    expect(generated.section.wall.zombies.reduce((sum, group) => sum + group.count, 0))
      .toBe(generated.meta.zombies);
    for (const [rowIndex, element] of generated.section.elements.entries()) {
      expect(element.type).toBe('gateRow');
      if (element.type !== 'gateRow') continue;
      expect(element.gates.length).toBeGreaterThan(0);
      for (const gate of element.gates) {
        expect(validateSiegeGate(gate)).toBe(true);
        expect(gate.lane + (gate.span ?? 1)).toBeLessThanOrEqual(4);
        if (gate.mystery) expect(gate.color).toBe('#7d5fff');
        else expect(gate.color).toBeTruthy();
      }
      const current = generated.rows[rowIndex]!;
      expect(current.length).toBe(element.gates.length);
    }
  });

  it('uses a bounded gate pacing curve without making section length fixed', () => {
    expect(getImpossibleGateSpawnInterval(2.125, 0)).toBe(2.125);
    expect(getImpossibleGateSpawnInterval(2.125, 8)).toBeCloseTo(2.029375);
    expect(getImpossibleGateSpawnInterval(2.125, 1000)).toBe(0.65);
  });

  it('rejects invalid entry and lane inputs explicitly', () => {
    expect(() => generate(1, 0, 0)).toThrow(RangeError);
    expect(() => generate(1, 0, 100, 1)).toThrow(RangeError);
  });
});
