import { describe, expect, it } from 'vitest';
import {
  IMPOSSIBLE_SECTION_SIZE,
  createImpossibleSection,
  getImpossibleDifficultyStage,
  getImpossibleGateSpawnInterval,
  getImpossibleOperations,
} from '../../../../src/game/siege/SiegeEndless';
import { applySiegeGate } from '../../../../src/game/siege/SiegeRules';

const template = {
  elements: [{
    type: 'gateRow' as const,
    gates: [
      { lane: 0, op: 'add' as const, value: 8 },
      { lane: 1, op: 'mul' as const, value: 1.5 },
      { lane: 2, op: 'sub' as const, value: 6 },
    ],
  }],
  wall: { zombies: [{ kind: 'walker' as const, count: 1 }] },
};

describe('Impossible endless gates', () => {
  it('creates deterministic eight-gate segments with every operation available immediately', () => {
    const first = createImpossibleSection(0, template);
    const retry = createImpossibleSection(0, template);

    expect(first).toEqual(retry);
    expect(first.elements).toHaveLength(IMPOSSIBLE_SECTION_SIZE);
    const generatedOperations = new Set(first.elements.flatMap((element) => (
      element.type === 'gateRow' ? element.gates.map(({ op }) => op) : []
    )));
    expect(generatedOperations).toEqual(new Set([
      'add', 'sub', 'mul', 'div', 'pow', 'sqrt', 'mod',
      'pct', 'fact', 'log', 'abs', 'sin', 'fib',
    ]));
    const colorsByOperation = new Map<string, Set<string>>();
    for (const element of first.elements) {
      if (element.type !== 'gateRow') continue;
      expect(new Set(element.gates.map(({ color }) => color)).size)
        .toBe(element.gates.length);
      for (const gate of element.gates) {
        const colors = colorsByOperation.get(gate.op) ?? new Set<string>();
        colors.add(gate.color!);
        colorsByOperation.set(gate.op, colors);
      }
    }
    expect([...colorsByOperation.values()].some((colors) => colors.size > 1))
      .toBe(true);
    expect(getImpossibleDifficultyStage(7)).toBe(0);
    expect(getImpossibleDifficultyStage(8)).toBe(1);
    expect(getImpossibleOperations(0)).toEqual(getImpossibleOperations(40));
    expect(getImpossibleOperations(0)).toEqual([
      'add', 'sub', 'mul', 'div', 'pow', 'sqrt', 'mod',
      'pct', 'fact', 'log', 'abs', 'sin', 'fib',
    ]);
    expect(getImpossibleOperations(40)).toContain('fib');
    expect(getImpossibleOperations(40)).toContain('sin');
    expect(getImpossibleGateSpawnInterval(2.125, 80))
      .toBeLessThan(getImpossibleGateSpawnInterval(2.125, 0));
    expect(getImpossibleGateSpawnInterval(2.125, 1000)).toBe(0.65);
  });

  it('provides one strong route, one positive bait, and one punishing gate per row', () => {
    const section = createImpossibleSection(0, template);
    let routeTroops = 5;

    for (const element of section.elements) {
      if (element.type !== 'gateRow') throw new Error('Expected only gate rows.');
      const outcomes = element.gates
        .map((gate) => applySiegeGate(routeTroops, gate, true))
        .sort((left, right) => right - left);
      expect(outcomes[0]).toBeGreaterThan(outcomes[1]!);
      expect(outcomes[1]).toBeGreaterThanOrEqual(routeTroops);
      expect(outcomes[2]).toBeLessThan(routeTroops);
      routeTroops = outcomes[0]!;
    }
  });

  it('keeps generated gates valid and troop results bounded as stages escalate', () => {
    for (const gatesSurvived of [0, 8, 16, 24, 32, 40, 400]) {
      const section = createImpossibleSection(gatesSurvived, template);
      for (const element of section.elements) {
        if (element.type !== 'gateRow') continue;
        for (const gate of element.gates) {
          const troops = applySiegeGate(100, gate, true);
          expect(Number.isSafeInteger(troops)).toBe(true);
          expect(troops).toBeGreaterThanOrEqual(0);
          expect(troops).toBeLessThanOrEqual(1_000_000_000);
        }
      }
    }
  });
});
