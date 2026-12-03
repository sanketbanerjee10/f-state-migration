import type { SiegeOperation } from './SiegeRules';

export interface Ramp {
  readonly from: number;
  readonly to: number;
  readonly over: number;
}

export interface ImpossibleGeneratorConfig {
  readonly troopCap: number;
  readonly sequence: {
    readonly minEncounters: number;
    readonly maxEncounters: number;
    readonly buckets: readonly {
      readonly min: number;
      readonly max: number;
      readonly weight: Ramp;
    }[];
  };
  readonly zombies: {
    readonly stageTable: readonly number[];
    readonly growthAfterTable: number;
    readonly variation: number;
    readonly maxCount: number;
  };
  readonly layout: {
    readonly gateCountWeights: Readonly<Record<number, Ramp>>;
    readonly openLaneChance: Ramp;
  };
  readonly gates: {
    readonly ops: Readonly<Record<SiegeOperation, {
      readonly unlockStage: number;
      readonly weight: Ramp;
    }>>;
    readonly maxMultiplier: Ramp;
    readonly baitChance: Ramp;
    readonly altGoodChance: number;
    readonly neutralChance: number;
    readonly mildLossChance: number;
    readonly severeLossChance: Ramp;
    readonly sacrificeRowChance: Ramp;
    readonly recoveryRowChance: Ramp;
    readonly crushChance: Ramp;
    readonly ceilingChance: Ramp;
    readonly overshootPerRow: number;
    readonly synthTolerance: number;
  };
  readonly mystery: {
    readonly ops: readonly SiegeOperation[];
    readonly densityOptions: readonly number[];
    readonly densityWeights: readonly Ramp[];
    readonly positiveChance: Ramp;
    readonly rewardMin: number;
    readonly rewardMax: Ramp;
    readonly penaltyMin: number;
    readonly penaltyMax: Ramp;
    readonly maxForcedRows: number;
  };
  readonly difficulty: {
    readonly oracleMargin: Ramp;
    readonly recoverySlackLn: Ramp;
    readonly aheadKeep: number;
    readonly targetBandLn: {
      readonly below: Ramp;
      readonly above: Ramp;
    };
    readonly trapRequiredChance: Ramp;
    readonly greedyGapLn: Ramp;
  };
  readonly validation: {
    readonly randomClearFrac: {
      readonly lo: Ramp;
      readonly hi: Ramp;
    };
    readonly recoveryScore: {
      readonly lo: Ramp;
      readonly hi: Ramp;
    };
    readonly altViableRowFrac: Ramp;
  };
  readonly generation: {
    readonly maxAttempts: number;
    readonly strictUntil: number;
    readonly relaxedUntil: number;
    readonly beamStates: number;
    readonly deviationBeamStates: number;
    readonly maxDeviations: number;
    readonly maxLaneShift: number | null;
  };
}

const R = (from: number, to: number, over = 40): Ramp => ({ from, to, over });

export const ramp = (value: Ramp, stage: number): number => (
  value.from + (value.to - value.from) *
  Math.min(1, Math.max(0, stage / value.over))
);

export const DEFAULT_IMPOSSIBLE_CONFIG: ImpossibleGeneratorConfig = {
  troopCap: 1_000_000_000,
  sequence: {
    minEncounters: 2,
    maxEncounters: 30,
    buckets: [
      { min: 2, max: 4, weight: R(0.3, 0.18) },
      { min: 5, max: 11, weight: R(0.4, 0.34) },
      { min: 12, max: 20, weight: R(0.22, 0.32) },
      { min: 21, max: 30, weight: R(0.08, 0.16) },
    ],
  },
  zombies: {
    stageTable: [320, 760, 1500, 2500, 4000],
    growthAfterTable: 1.25,
    variation: 0.08,
    maxCount: 2_000_000_000,
  },
  layout: {
    gateCountWeights: {
      1: R(0.1, 0.14),
      2: R(0.34, 0.26),
      3: R(0.42, 0.28),
      4: R(0.08, 0.16),
      5: R(0.04, 0.1),
      6: R(0.02, 0.06),
    },
    openLaneChance: R(0.04, 0.12),
  },
  gates: {
    ops: {
      add: { unlockStage: 0, weight: R(1, 0.8) },
      sub: { unlockStage: 0, weight: R(0.8, 0.8) },
      mul: { unlockStage: 0, weight: R(1, 1) },
      div: { unlockStage: 0, weight: R(0.5, 0.8) },
      pct: { unlockStage: 0, weight: R(1, 1) },
      fib: { unlockStage: 0, weight: R(0.4, 0.5) },
      abs: { unlockStage: 1, weight: R(0.4, 0.9) },
      sin: { unlockStage: 1, weight: R(0.3, 0.6) },
      mod: { unlockStage: 2, weight: R(0.3, 0.7) },
      fact: { unlockStage: 2, weight: R(0.2, 0.5) },
      sqrt: { unlockStage: 2, weight: R(0.2, 0.5) },
      log: { unlockStage: 3, weight: R(0.2, 0.5) },
      pow: { unlockStage: 3, weight: R(0.3, 0.5) },
    },
    maxMultiplier: R(5, 2.6),
    baitChance: R(0.3, 0.45),
    altGoodChance: 0.22,
    neutralChance: 0.14,
    mildLossChance: 0.24,
    severeLossChance: R(0.1, 0.24),
    sacrificeRowChance: R(0.05, 0.16),
    recoveryRowChance: R(0.35, 0.06),
    crushChance: R(0, 0.08),
    ceilingChance: R(0.18, 0.3),
    overshootPerRow: 0.07,
    synthTolerance: 0.22,
  },
  mystery: {
    ops: ['add', 'mul', 'div', 'pct', 'fib', 'pow', 'sin'],
    densityOptions: [0, 0.12, 0.25, 0.45],
    densityWeights: [R(0.45, 0.15), R(0.35, 0.3), R(0.18, 0.35), R(0.02, 0.2)],
    positiveChance: R(0.55, 0.45),
    rewardMin: 1.6,
    rewardMax: R(3.5, 5),
    penaltyMin: 1.6,
    penaltyMax: R(4, 6),
    maxForcedRows: 1,
  },
  difficulty: {
    oracleMargin: R(1.22, 1.03, 30),
    recoverySlackLn: R(0.95, 0.15, 30),
    aheadKeep: 0.8,
    targetBandLn: {
      below: R(0.3, 0.12, 30),
      above: R(0.75, 0.35, 30),
    },
    trapRequiredChance: R(0.6, 0.9, 30),
    greedyGapLn: R(0.08, 0.16, 30),
  },
  validation: {
    randomClearFrac: { lo: R(0.1, 0.02, 30), hi: R(0.9, 0.55, 30) },
    recoveryScore: { lo: R(0.35, 0, 30), hi: R(0.95, 0.55, 30) },
    altViableRowFrac: R(0.4, 0.15, 30),
  },
  generation: {
    maxAttempts: 24,
    strictUntil: 12,
    relaxedUntil: 20,
    beamStates: 96,
    deviationBeamStates: 32,
    maxDeviations: 16,
    maxLaneShift: null,
  },
};

export function validateImpossibleGenerationConfig(
  config: ImpossibleGeneratorConfig,
): void {
  const positiveIntegers = [
    config.troopCap,
    config.sequence.minEncounters,
    config.sequence.maxEncounters,
    config.zombies.maxCount,
    config.generation.maxAttempts,
    config.generation.beamStates,
    config.generation.maxDeviations,
  ];
  if (positiveIntegers.some((value) => !Number.isSafeInteger(value) || value < 1)) {
    throw new RangeError('Impossible generation integer settings must be positive safe integers.');
  }
  if (config.sequence.minEncounters > config.sequence.maxEncounters ||
    config.sequence.maxEncounters > 30 ||
    config.troopCap > 1_000_000_000 ||
    config.zombies.maxCount > 2_000_000_000 ||
    config.zombies.stageTable.length === 0 ||
    config.zombies.stageTable.some((value) => !Number.isSafeInteger(value) || value < 1) ||
    !Number.isFinite(config.zombies.growthAfterTable) ||
    config.zombies.growthAfterTable <= 1 ||
    !Number.isFinite(config.zombies.variation) ||
    config.zombies.variation < 0 ||
    config.zombies.variation >= 1) {
    throw new RangeError('Impossible generation progression settings are invalid.');
  }
  if (config.generation.strictUntil > config.generation.relaxedUntil ||
    config.generation.relaxedUntil > config.generation.maxAttempts) {
    throw new RangeError('Impossible generation attempt tiers are invalid.');
  }
  if (config.mystery.densityOptions.length === 0 ||
    config.mystery.densityOptions.length !== config.mystery.densityWeights.length ||
    config.mystery.densityOptions.some((value) => !Number.isFinite(value) || value < 0 || value > 1) ||
    config.mystery.densityWeights.some((value) => !Number.isFinite(value.from) || !Number.isFinite(value.to) ||
      value.from < 0 || value.to < 0 || value.over <= 0)) {
    throw new RangeError('Impossible mystery settings are invalid.');
  }
}
