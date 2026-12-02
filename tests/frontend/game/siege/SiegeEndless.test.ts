import { describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_IMPOSSIBLE_CONFIG,
  SeededRandom,
  createImpossibleGeneratorAdapters,
  createImpossiblePlan,
  drawSequenceLength,
  generateGateLayout,
  getImpossibleGateSpawnInterval,
  getSimpleChoicePressure,
  hashSeed,
  mysteryGateChance,
  mysteryPositiveChance,
  planToSiegeSection,
  scaleZombieComposition,
  zombieCountForStage,
  type ImpossibleGenerationInput,
} from '../../../../src/game/siege/SiegeEndless';
import { applySiegeGate, validateSiegeGate } from '../../../../src/game/siege/SiegeRules';
import type {
  ImpossibleGeneratorAdapters,
} from '../../../../src/game/siege/SiegeEndless';

const template = {
  elements: [{
    type: 'gateRow' as const,
    gates: [
      { lane: 0, op: 'add' as const, value: 8 },
      { lane: 1, op: 'mul' as const, value: 1.5 },
      { lane: 2, op: 'sub' as const, value: 6 },
    ],
  }],
  wall: {
    theme: 'bunker',
    zombies: [
      { kind: 'walker' as const, count: 3 },
      { kind: 'runner' as const, count: 1 },
    ],
  },
};

function createInput(
  overrides: Partial<ImpossibleGenerationInput> = {},
): ImpossibleGenerationInput {
  return {
    runSeed: 7123,
    encounterIndex: 1,
    currentTroops: 100,
    laneCount: 3,
    previousSequenceLengths: [],
    recentOperations: [],
    recentChoices: [],
    ...overrides,
  };
}

const fastAdapters: ImpossibleGeneratorAdapters = {
  math: {
    apply: (troops, op, value) => applySiegeGate(
      troops,
      { lane: 0, op, value },
      true,
    ),
    validate: (op, value) => validateSiegeGate({ lane: 0, op, value }),
  },
  combat: {
    simulate: (playerTroops) => ({
      remainingTroops: playerTroops,
      zombiesRemaining: 0,
      playerWins: playerTroops > 0,
    }),
  },
  canReachGate: () => true,
  toSiegeElement: (row) => ({ type: 'gateRow', gates: row.gates }),
};

describe('Impossible sequence generation', () => {
  it('reproduces complete plans from an identical seeded input', () => {
    const first = createImpossiblePlan(createInput(), template, fastAdapters);
    const retry = createImpossiblePlan(createInput(), template, fastAdapters);

    expect(first).toEqual(retry);
    expect(first.sequenceLength).toBe(first.rows.length);
    expect(first.sequenceLength).toBeGreaterThanOrEqual(DEFAULT_IMPOSSIBLE_CONFIG.minRows);
    expect(first.sequenceLength).toBeLessThanOrEqual(DEFAULT_IMPOSSIBLE_CONFIG.maxRows);
    expect(first.diagnostics.usedFallback).toBe(false);
  });

  it('does not use ambient randomness while generating a plan', () => {
    const random = vi.spyOn(Math, 'random').mockImplementation(() => {
      throw new Error('Ambient random source was used.');
    });
    try {
      expect(() => createImpossiblePlan(createInput(), template, fastAdapters)).not.toThrow();
    } finally {
      random.mockRestore();
    }
  });

  it('draws variable sequence lengths, including the configured extremes', () => {
    const lengths = new Set<number>();
    for (let seed = 0; seed < 1000; seed += 1) {
      lengths.add(drawSequenceLength(
        1,
        new SeededRandom(seed),
        [],
      ));
    }
    expect(lengths.has(DEFAULT_IMPOSSIBLE_CONFIG.minRows)).toBe(true);
    expect(lengths.has(DEFAULT_IMPOSSIBLE_CONFIG.maxRows)).toBe(true);
    expect(lengths.size).toBeGreaterThan(10);
  });

  it('uses the scheduled encounter stage for gate spacing', () => {
    expect(getImpossibleGateSpawnInterval(2.125, 1)).toBe(2.125);
    expect(getImpossibleGateSpawnInterval(2.125, 2)).toBeCloseTo(2.029375);
    expect(getImpossibleGateSpawnInterval(2.125, 1000)).toBe(0.65);
  });

  it.each([2, 3, 4, 5, 6])(
    'partitions all %i lanes into contiguous non-overlapping gate spans',
    (laneCount) => {
      for (let seed = 0; seed < 40; seed += 1) {
        const layout = generateGateLayout(laneCount, new SeededRandom(seed));
        let nextLane = 0;
        for (const gate of layout) {
          expect(gate.lane).toBe(nextLane);
          expect(gate.span).toBeGreaterThan(0);
          nextLane += gate.span;
        }
        expect(nextLane).toBe(laneCount);
        expect(layout.length).toBeLessThanOrEqual(laneCount);
      }
    },
  );

  it('generates different lane partitions including full-width gates', () => {
    const signatures = new Set<string>();
    for (let seed = 0; seed < 100; seed += 1) {
      signatures.add(generateGateLayout(3, new SeededRandom(seed))
        .map(({ span }) => span)
        .join(','));
    }
    expect(signatures.has('3')).toBe(true);
    expect(signatures.size).toBeGreaterThan(3);
  });

  it('uses the configured stage-only zombie curve and preserves composition totals', () => {
    expect([1, 2, 3, 4, 5, 6].map((stage) => zombieCountForStage(stage)))
      .toEqual([500, 1000, 1600, 2300, 3100, 4000]);

    const scaled = scaleZombieComposition(template.wall.zombies, 1000);
    expect(scaled.reduce((sum, group) => sum + group.count, 0)).toBe(1000);
    expect(scaled.map(({ kind }) => kind)).toEqual(['walker', 'runner']);
    expect(zombieCountForStage(10)).toBeGreaterThan(zombieCountForStage(9));
  });

  it('increases mystery frequency and reduces positive outcomes by stage', () => {
    expect(mysteryGateChance(1)).toBe(0.08);
    expect(mysteryGateChance(100)).toBe(DEFAULT_IMPOSSIBLE_CONFIG.mysteryChanceCap);
    expect(mysteryPositiveChance(1)).toBe(0.55);
    expect(mysteryPositiveChance(100))
      .toBe(DEFAULT_IMPOSSIBLE_CONFIG.mysteryPositiveChanceFloor);
  });

  it('raises simple-choice pressure only after sustained simple-gate selection', () => {
    expect(getSimpleChoicePressure([])).toBe(0);
    expect(getSimpleChoicePressure(Array.from({ length: 8 }, (_, index) => ({
      operation: index < 2 ? 'sqrt' as const : 'add' as const,
      wasMystery: false,
      stage: 1,
    })))).toBe(2);
    expect(getSimpleChoicePressure(Array.from({ length: 12 }, () => ({
      operation: 'mul' as const,
      wasMystery: false,
      stage: 3,
    })))).toBe(3);
    expect(getSimpleChoicePressure(Array.from({ length: 12 }, () => ({
      operation: 'mul' as const,
      wasMystery: true,
      stage: 3,
    })))).toBe(0);
  });

  it('samples the full operation pool without repeating a fixed row template', () => {
    const observed = new Set<string>();
    const signatures = new Set<string>();
    for (let seed = 0; seed < 40; seed += 1) {
      const plan = createImpossiblePlan(
        createInput({ runSeed: seed + 100 }),
        template,
        fastAdapters,
      );
      for (const row of plan.rows) {
        const rowSignature = row.gates
          .map(({ op, value, lane, span }) => `${lane}:${span}:${op}:${value}`)
          .join('|');
        signatures.add(rowSignature);
        for (const gate of row.gates) {
          expect(validateSiegeGate(gate)).toBe(true);
          if (gate.op === 'pow') expect(gate.value).not.toBe(1);
          observed.add(gate.op);
        }
      }
    }
    expect(observed.size).toBe(13);
    expect(signatures.size).toBeGreaterThan(100);
  });

  it('converts a variable-length plan and preserves wall metadata', () => {
    const plan = createImpossiblePlan(createInput(), template, fastAdapters);
    const section = planToSiegeSection(plan, template, fastAdapters);

    expect(section.elements).toHaveLength(plan.sequenceLength);
    expect(section.wall.theme).toBe('bunker');
    expect(section.wall.zombies).toEqual(plan.zombies);
  });

  it('creates a viable first-stage plan against the real Siege combat simulator', () => {
    const plan = createImpossiblePlan(
      createInput(),
      template,
      createImpossibleGeneratorAdapters(),
    );
    expect(plan.stage).toBe(1);
    expect(plan.zombies.reduce((sum, group) => sum + group.count, 0)).toBe(500);
    expect(plan.diagnostics.viableNonMysteryRoutes).toBeGreaterThanOrEqual(1);
  });

  it('bounds real combat simulations while evaluating candidate routes', () => {
    const adapters = createImpossibleGeneratorAdapters();
    const simulate = vi.spyOn(adapters.combat, 'simulate');

    createImpossiblePlan(createInput(), template, adapters);

    expect(simulate.mock.calls.length).toBeLessThanOrEqual(64);
  });

  it('keeps independently sampled plan attempt streams deterministic', () => {
    expect(hashSeed(77, 3, 0)).not.toBe(hashSeed(77, 3, 1));
    expect(new SeededRandom(hashSeed(77, 3, 0)).next())
      .toBe(new SeededRandom(hashSeed(77, 3, 0)).next());
  });
});
