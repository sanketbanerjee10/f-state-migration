export interface ImpossibleGenerationConfig {
  readonly troopCap: number;
  readonly minRows: number;
  readonly maxRows: number;
  readonly maxGenerationAttempts: number;
  readonly beamWidth: number;
  readonly minViableRoutes: number;
  readonly recoveryMinStage: number;
  readonly mysteryBaseChance: number;
  readonly mysteryChancePerStage: number;
  readonly mysteryChanceCap: number;
  readonly mysteryPositiveBaseChance: number;
  readonly mysteryPositiveFalloffPerStage: number;
  readonly mysteryPositiveChanceFloor: number;
  readonly zombieBaseCount: number;
  readonly zombieLinearGrowth: number;
  readonly zombieQuadraticGrowth: number;
  readonly zombieCountCap: number;
  readonly intervalWeights: {
    readonly early: readonly [number, number, number];
    readonly middle: readonly [number, number, number];
    readonly late: readonly [number, number, number];
  };
  readonly intervalBuckets: {
    readonly short: readonly [number, number];
    readonly medium: readonly [number, number];
    readonly long: readonly [number, number];
  };
}

export const DEFAULT_IMPOSSIBLE_CONFIG: ImpossibleGenerationConfig = {
  troopCap: 1_000_000_000,
  minRows: 2,
  maxRows: 30,
  maxGenerationAttempts: 32,
  beamWidth: 128,
  minViableRoutes: 1,
  recoveryMinStage: 1,
  mysteryBaseChance: 0.08,
  mysteryChancePerStage: 0.008,
  mysteryChanceCap: 0.22,
  mysteryPositiveBaseChance: 0.55,
  mysteryPositiveFalloffPerStage: 0.025,
  mysteryPositiveChanceFloor: 0.25,
  zombieBaseCount: 500,
  zombieLinearGrowth: 0.9,
  zombieQuadraticGrowth: 0.1,
  zombieCountCap: 1_000_000_000,
  intervalWeights: {
    early: [0.45, 0.4, 0.15],
    middle: [0.3, 0.45, 0.25],
    late: [0.2, 0.4, 0.4],
  },
  intervalBuckets: {
    short: [2, 6],
    medium: [7, 14],
    long: [15, 30],
  },
};

export function validateImpossibleGenerationConfig(
  config: ImpossibleGenerationConfig,
): void {
  const positiveIntegers: Array<[string, number]> = [
    ['troopCap', config.troopCap],
    ['minRows', config.minRows],
    ['maxRows', config.maxRows],
    ['maxGenerationAttempts', config.maxGenerationAttempts],
    ['beamWidth', config.beamWidth],
    ['minViableRoutes', config.minViableRoutes],
    ['zombieBaseCount', config.zombieBaseCount],
    ['zombieCountCap', config.zombieCountCap],
  ];
  for (const [name, value] of positiveIntegers) {
    if (!Number.isSafeInteger(value) || value < 1) {
      throw new RangeError(`Impossible generation ${name} must be a positive safe integer.`);
    }
  }
  if (config.minRows > config.maxRows) {
    throw new RangeError('Impossible generation minRows must not exceed maxRows.');
  }
  if (config.minViableRoutes > config.beamWidth) {
    throw new RangeError('Impossible minimum viable route count cannot exceed beamWidth.');
  }
  if (!Number.isSafeInteger(config.recoveryMinStage) || config.recoveryMinStage < 1) {
    throw new RangeError('Impossible recoveryMinStage must be a positive safe integer.');
  }
  if (config.troopCap > 1_000_000_000 || config.zombieCountCap > 1_000_000_000) {
    throw new RangeError('Impossible generation caps cannot exceed the Siege troop limit.');
  }
  for (const [name, value] of [
    ['zombieLinearGrowth', config.zombieLinearGrowth],
    ['zombieQuadraticGrowth', config.zombieQuadraticGrowth],
  ] as const) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError(`Impossible generation ${name} must be finite and non-negative.`);
    }
  }
  for (const [name, value] of [
    ['mysteryBaseChance', config.mysteryBaseChance],
    ['mysteryChancePerStage', config.mysteryChancePerStage],
    ['mysteryChanceCap', config.mysteryChanceCap],
    ['mysteryPositiveBaseChance', config.mysteryPositiveBaseChance],
    ['mysteryPositiveFalloffPerStage', config.mysteryPositiveFalloffPerStage],
    ['mysteryPositiveChanceFloor', config.mysteryPositiveChanceFloor],
  ] as const) {
    if (!Number.isFinite(value) || value < 0 || value > 1) {
      throw new RangeError(`Impossible generation ${name} must be between zero and one.`);
    }
  }
  if (config.mysteryPositiveChanceFloor > config.mysteryPositiveBaseChance) {
    throw new RangeError('Impossible mystery positive chance floor cannot exceed its base chance.');
  }
  for (const [name, weights] of Object.entries(config.intervalWeights)) {
    const total = weights.reduce((sum, weight) => sum + weight, 0);
    if (weights.some((weight) => !Number.isFinite(weight) || weight <= 0) ||
      !Number.isFinite(total) || total <= 0) {
      throw new RangeError(`Impossible ${name} interval weights must have a positive finite sum.`);
    }
  }
  for (const [name, bounds] of Object.entries(config.intervalBuckets)) {
    const [min, max] = bounds;
    if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max) ||
      min < 1 || max < min ||
      Math.max(min, config.minRows) > Math.min(max, config.maxRows)) {
      throw new RangeError(`Impossible ${name} interval bucket bounds are invalid.`);
    }
  }
}
