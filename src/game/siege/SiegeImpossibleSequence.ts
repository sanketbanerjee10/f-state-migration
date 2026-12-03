import {
  applySiegeGate,
  validateSiegeGate,
  type SiegeElement,
  type SiegeGate,
  type SiegeOperation,
  type SiegeSection,
  type SiegeZombieGroup,
} from './SiegeRules';
import { simulateSiegeHordeEncounter } from './SiegeCombat';
import {
  DEFAULT_IMPOSSIBLE_CONFIG,
  ramp,
  validateImpossibleGenerationConfig,
  type ImpossibleGeneratorConfig,
} from './SiegeImpossibleConfig';
import { SeededRandom, stream } from './SiegeImpossibleRandom';

const OPERATIONS: readonly SiegeOperation[] = [
  'add', 'sub', 'mul', 'div', 'pow', 'sqrt', 'mod', 'pct', 'fact', 'log',
  'abs', 'sin', 'fib',
];
const SIMPLE_OPERATIONS = new Set<SiegeOperation>(['add', 'mul', 'pct']);
const PALETTE = ['#e74c3c', '#3498db', '#2ecc71', '#f1c40f', '#e67e22', '#1abc9c'];
const MYSTERY_COLOR = '#7d5fff';
const PAR_CACHE = new Map<string, number>();
const SEQUENCE_LENGTH_CACHE = new Map<string, { stage: number; length: number }>();

export interface SequenceInput {
  readonly runSeed: number;
  readonly sequenceIndex: number;
  readonly entryTroops: number;
  readonly laneCount: number;
  readonly template: SiegeSection;
}

export interface SequenceEvaluation {
  readonly bestFinal: number;
  readonly bestPath: readonly number[];
  readonly cautiousFinal: number;
  readonly randomClearFrac: number;
  readonly greedyFinal: number;
  readonly simpleFinal: number;
  readonly greedyGapLn: number;
  readonly simpleGapLn: number;
  readonly greedyOptimalRows: number;
  readonly recoveryScore: number;
  readonly altViableRows: number;
  readonly distinctBestOps: number;
}

export interface GeneratedSequence {
  readonly section: SiegeSection;
  readonly rows: readonly (readonly SiegeGate[])[];
  readonly meta: {
    readonly stage: number;
    readonly length: number;
    readonly zombies: number;
    readonly par: number;
    readonly attempts: number;
    readonly tier: 'strict' | 'relaxed' | 'minimal' | 'fallback';
    readonly gTarget: number;
    readonly clippedLow: boolean;
    readonly trapRequired: boolean;
    readonly mysteryDensity: number;
    readonly evaluation: SequenceEvaluation;
  };
}

interface LayoutSlot {
  readonly lane: number;
  readonly span: number;
  readonly open: boolean;
}

interface Route {
  readonly troops: number;
  readonly mass: number;
  readonly path: readonly number[];
  readonly usedMystery: boolean;
}

interface Skeleton {
  readonly layouts: readonly (readonly LayoutSlot[])[];
  readonly mystery: readonly (readonly boolean[])[];
  readonly positive: readonly (readonly boolean[])[];
}

interface Candidate {
  readonly rows: readonly (readonly SiegeGate[])[];
  readonly skeleton: Skeleton;
  readonly evaluation: SequenceEvaluation;
  readonly penalty: number;
  readonly accepted: boolean;
  readonly tier: 'strict' | 'relaxed' | 'minimal';
  readonly attempt: number;
}

function clampTroops(value: number, cap: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError('Impossible generation produced a non-finite troop count.');
  }
  return Math.max(0, Math.min(cap, Math.floor(value)));
}

function apply(troops: number, op: SiegeOperation, value: number, cap: number): number {
  return clampTroops(applySiegeGate(
    troops,
    { lane: 0, op, value },
    true,
  ), cap);
}

function weightedIndex(rng: SeededRandom, weights: readonly number[]): number {
  return rng.weightedIndex(weights);
}

function exponential(rng: SeededRandom): number {
  return rng.exponential();
}

function layoutSignature(slots: readonly LayoutSlot[]): string {
  return slots.map((slot) => `${slot.open ? 'o' : 'g'}${slot.lane}:${slot.span}`).join('|');
}

function compositions(total: number, parts: number): number[][] {
  if (parts === 1) return [[total]];
  const result: number[][] = [];
  for (let first = 1; first <= total - parts + 1; first += 1) {
    for (const rest of compositions(total - first, parts - 1)) {
      result.push([first, ...rest]);
    }
  }
  return result;
}

function sampleLayout(
  rng: SeededRandom,
  laneCount: number,
  stage: number,
  config: ImpossibleGeneratorConfig,
  previousSignature?: string,
): LayoutSlot[] {
  let slots: LayoutSlot[] = [];
  for (let retry = 0; retry < 4; retry += 1) {
    const gateCounts = Array.from({ length: laneCount }, (_, index) => index + 1);
    const weights = gateCounts.map((count) => {
      const tuning = config.layout.gateCountWeights[Math.min(count, 6)];
      return tuning ? ramp(tuning, stage) : 0.01;
    });
    const count = gateCounts[weightedIndex(rng, weights)]!;
    const openRequested = laneCount > 1 &&
      rng.chance(ramp(config.layout.openLaneChance, stage));
    const segmentCount = Math.min(laneCount, count + Number(openRequested));
    const hasOpen = openRequested && segmentCount > count;
    const cuts: number[] = [];
    const positions = Array.from({ length: laneCount - 1 }, (_, index) => index + 1);
    for (let index = 0; index < segmentCount - 1; index += 1) {
      cuts.push(positions.splice(rng.int(0, positions.length - 1), 1)[0]!);
    }
    cuts.sort((left, right) => left - right);
    const bounds = [0, ...cuts, laneCount];
    slots = Array.from({ length: segmentCount }, (_, index) => ({
      lane: bounds[index]!,
      span: bounds[index + 1]! - bounds[index]!,
      open: false,
    }));
    if (hasOpen) {
      const openIndex = rng.int(0, slots.length - 1);
      slots[openIndex] = { ...slots[openIndex]!, open: true };
    }
    if (layoutSignature(slots) !== previousSignature) break;
  }
  return slots;
}

function sequenceLength(
  config: ImpossibleGeneratorConfig,
  runSeed: number,
  stage: number,
): number {
  const cacheKey = `${runSeed}:${JSON.stringify(config.sequence)}`;
  const cached = SEQUENCE_LENGTH_CACHE.get(cacheKey);
  let startStage = 0;
  let previous = -1;
  if (cached?.stage === stage) return cached.length;
  if (cached?.stage === stage - 1) {
    startStage = stage;
    previous = cached.length;
  }
  let length = config.sequence.minEncounters;
  for (let index = startStage; index <= stage; index += 1) {
    const rng = stream(runSeed, 'sequence-length', index);
    const weights = config.sequence.buckets.map(({ weight }) => ramp(weight, index));
    const bucket = config.sequence.buckets[weightedIndex(rng, weights)]!;
    length = rng.int(bucket.min, bucket.max);
    if (length === previous && config.sequence.minEncounters < config.sequence.maxEncounters) {
      const alternate = stream(runSeed, 'sequence-length-alternate', index);
      for (let retry = 0; retry < 100 && length === previous; retry += 1) {
        length = alternate.int(
          config.sequence.minEncounters,
          config.sequence.maxEncounters,
        );
      }
      if (length === previous) {
        length = previous < config.sequence.maxEncounters
          ? previous + 1
          : previous - 1;
      }
    }
    previous = length;
  }
  SEQUENCE_LENGTH_CACHE.set(cacheKey, { stage, length });
  if (SEQUENCE_LENGTH_CACHE.size > 128) {
    const oldestSeed = SEQUENCE_LENGTH_CACHE.keys().next().value;
    if (oldestSeed !== undefined) SEQUENCE_LENGTH_CACHE.delete(oldestSeed);
  }
  return length;
}

export function zombieCountForStage(
  config: ImpossibleGeneratorConfig,
  runSeed: number,
  stage: number,
): number {
  if (!Number.isSafeInteger(stage) || stage < 0) {
    throw new RangeError('Impossible sequence stage must be a non-negative safe integer.');
  }
  const last = config.zombies.stageTable.length - 1;
  const base = stage <= last
    ? config.zombies.stageTable[stage]!
    : config.zombies.stageTable[last]! *
      Math.pow(config.zombies.growthAfterTable, stage - last);
  const variation = stream(runSeed, 'zombies', stage)
    .range(-config.zombies.variation, config.zombies.variation);
  return Math.max(
    1,
    Math.min(config.zombies.maxCount, Math.round(base * (1 + variation))),
  );
}

function splitZombieGroups(
  total: number,
  template: readonly SiegeZombieGroup[],
): SiegeZombieGroup[] {
  if (template.length === 0) {
    throw new RangeError('Impossible mode template requires at least one zombie type.');
  }
  const weightTotal = template.reduce((sum, group) => sum + group.count, 0);
  const weights = template.map((group) => group.count / (weightTotal || template.length));
  const exact = weights.map((weight) => weight * total);
  const counts = exact.map(Math.floor);
  let remainder = total - counts.reduce((sum, count) => sum + count, 0);
  const order = exact
    .map((count, index) => ({ index, fraction: count - Math.floor(count) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);
  for (let index = 0; index < remainder; index += 1) {
    counts[order[index % order.length]!.index]! += 1;
  }
  return template.flatMap(({ kind }, index) => (
    counts[index]! > 0 ? [{ kind, count: counts[index]! }] : []
  ));
}

function makeCombat(
  groups: readonly SiegeZombieGroup[],
  zombies: number,
  cap: number,
): (troops: number) => {
  readonly remaining: number;
  readonly wins: boolean;
  readonly clears: boolean;
} {
  const cache = new Map<number, {
    readonly remaining: number;
    readonly wins: boolean;
    readonly clears: boolean;
  }>();
  return (troops) => {
    const count = clampTroops(troops, cap);
    const cached = cache.get(count);
    if (cached) return cached;
    if (count < 1) return { remaining: 0, wins: false, clears: false };
    const encounter = simulateSiegeHordeEncounter(count, groups, zombies, 'impossible');
    const remaining = Math.max(0, count - encounter.remainingHorde);
    const result = {
      remaining,
      wins: remaining > 0,
      clears: encounter.remainingHorde === 0,
    };
    cache.set(count, result);
    return result;
  };
}

function parTroops(
  simulate: (troops: number) => {
    readonly remaining: number;
    readonly wins: boolean;
    readonly clears: boolean;
  },
  cap: number,
  cacheKey: string,
): number {
  const key = `${cap}:${cacheKey}`;
  const cached = PAR_CACHE.get(key);
  if (cached !== undefined) return cached;
  if (!simulate(cap).clears) {
    PAR_CACHE.set(key, cap);
    return cap;
  }
  let low = 1;
  let high = cap;
  while (low < high) {
    const middle = Math.floor((low + high) / 2);
    if (simulate(middle).clears) high = middle;
    else low = middle + 1;
  }
  PAR_CACHE.set(key, low);
  if (PAR_CACHE.size > 256) {
    const oldestKey = PAR_CACHE.keys().next().value;
    if (oldestKey !== undefined) PAR_CACHE.delete(oldestKey);
  }
  return low;
}

function operationWeight(
  config: ImpossibleGeneratorConfig,
  operation: SiegeOperation,
  stage: number,
): number {
  const tuning = config.gates.ops[operation];
  return stage < tuning.unlockStage ? 0 : ramp(tuning.weight, stage);
}

function significant2(value: number): number {
  if (value < 100) return Math.round(value);
  const magnitude = 10 ** (Math.floor(Math.log10(value)) - 1);
  return Math.round(value / magnitude) * magnitude;
}

function niceMultiplier(value: number): number {
  const grid = value < 2 ? 0.05 : value < 5 ? 0.25 : 0.5;
  return Math.max(0.05, Number((Math.round(value / grid) * grid).toFixed(2)));
}

function nearestInteger(
  min: number,
  max: number,
  score: (value: number) => number,
): number {
  let best = min;
  let bestScore = Number.POSITIVE_INFINITY;
  for (let value = min; value <= max; value += 1) {
    const nextScore = score(value);
    if (nextScore < bestScore) {
      best = value;
      bestScore = nextScore;
    }
  }
  return best;
}

function synthesizeGate(
  rng: SeededRandom,
  config: ImpossibleGeneratorConfig,
  stage: number,
  anchor: number,
  desired: number,
  allowedOperations: readonly SiegeOperation[] = OPERATIONS,
): { readonly op: SiegeOperation; readonly value: number; readonly result: number } {
  const target = Math.max(0, Math.round(desired));
  const candidates: Array<{ op: SiegeOperation; value: number; result: number }> = [];
  const weights: number[] = [];
  const fibonacci = (index: number): number => {
    let previous = 0;
    let current = 1;
    for (let i = 0; i < index; i += 1) [previous, current] = [current, previous + current];
    return previous;
  };
  for (const op of allowedOperations) {
    const weight = operationWeight(config, op, stage);
    if (weight <= 0) continue;
    let value: number | null;
    switch (op) {
      case 'add': value = target > anchor ? Math.max(1, significant2(target - anchor)) : null; break;
      case 'sub': value = target < anchor ? Math.max(1, significant2(anchor - target)) : null; break;
      case 'mul': value = anchor > 0 && target > 0 ? niceMultiplier(target / anchor) : null; break;
      case 'div': value = anchor > 0 && target > 0 ? niceMultiplier(anchor / target) : null; break;
      case 'pct': value = anchor > 0
        ? Math.max(-95, Math.min(1000, Math.round((target / anchor - 1) * 100)))
        : null;
        if (value === 0) value = null;
        break;
      case 'pow': value = anchor >= 2 && target > anchor
        ? nearestInteger(2, 4, (power) => Math.abs(
          Math.log(Math.max(1, anchor ** power)) - Math.log(Math.max(1, target)),
        ))
        : null;
        break;
      case 'sqrt': value = 2; break;
      case 'log': value = anchor >= 2
        ? nearestInteger(2, 10, (base) => Math.abs(
          Math.floor(Math.log(anchor) / Math.log(base)) - target,
        ))
        : null;
        break;
      case 'mod': {
        const divisor = anchor - target;
        value = target < anchor / 2 && divisor > target && divisor >= 2 ? divisor : null;
        break;
      }
      case 'fact': value = nearestInteger(2, 12, (factor) => Math.abs(
        Math.log(apply(anchor, 'fact', factor, config.troopCap) + 1) -
        Math.log(target + 1),
      ));
        break;
      case 'abs':
        value = target >= anchor || anchor - target < 1 || rng.chance(0.55)
          ? Math.max(1, anchor + target)
          : anchor - target;
        break;
      case 'sin': value = anchor > 0 && target > 0 && target < anchor
        ? Math.round(Math.asin(target / anchor) * 1000) / 1000
        : null;
        break;
      case 'fib': value = target > anchor
        ? nearestInteger(2, 46, (index) => Math.abs(fibonacci(index) - (target - anchor)))
        : null;
        break;
    }
    if (value === null || !Number.isFinite(value) ||
      !validateSiegeGate({ lane: 0, op, value })) continue;
    const result = apply(anchor, op, value, config.troopCap);
    if (anchor >= 20 && result === anchor) continue;
    const error = Math.abs(Math.log((result + 1) / (target + 1)));
    if (error > config.gates.synthTolerance) continue;
    candidates.push({ op, value, result });
    weights.push(weight * Math.exp(-error / 0.12));
  }
  if (candidates.length > 0) {
    return candidates[rng.weightedIndex(weights)]!;
  }
  if (target >= anchor) {
    const value = Math.max(1, target - anchor);
    return { op: 'add', value, result: apply(anchor, 'add', value, config.troopCap) };
  }
  const value = Math.max(0.05, Math.round(target / Math.max(1, anchor) * 20) / 20);
  return { op: 'mul', value, result: apply(anchor, 'mul', value, config.troopCap) };
}

function buildSkeleton(
  input: SequenceInput,
  stage: number,
  length: number,
  density: number,
  epoch: number,
  config: ImpossibleGeneratorConfig,
): Skeleton {
  const layouts: LayoutSlot[][] = [];
  const mysteries: boolean[][] = [];
  const positives: boolean[][] = [];
  let previousSignature: string | undefined;
  let forcedRows = 0;
  const signSeed = stream(input.runSeed, 'mystery-sign', stage).next();
  let signIndex = 0;
  for (let rowIndex = 0; rowIndex < length; rowIndex += 1) {
    const slots = sampleLayout(
      stream(input.runSeed, 'layout', stage, rowIndex, epoch),
      input.laneCount,
      stage,
      config,
      previousSignature,
    );
    previousSignature = layoutSignature(slots);
    const rng = stream(input.runSeed, 'mystery-placement', stage, rowIndex, epoch);
    const mystery = slots.map((slot) => !slot.open && rng.chance(density));
    const gateIndices = slots.map((slot, index) => !slot.open ? index : -1)
      .filter((index) => index >= 0);
    if (!slots.some((slot) => slot.open) && gateIndices.every((index) => mystery[index])) {
      if (forcedRows >= config.mystery.maxForcedRows) {
        mystery[gateIndices[rng.int(0, gateIndices.length - 1)]!] = false;
      } else {
        forcedRows += 1;
      }
    }
    const positive = mystery.map((isMystery) => (
      isMystery &&
      ((signSeed + 0.6180339887 * signIndex++) % 1) <
        ramp(config.mystery.positiveChance, stage)
    ));
    layouts.push(slots);
    mysteries.push(mystery);
    positives.push(positive);
  }
  return { layouts, mystery: mysteries, positive: positives };
}

function sampleAlternative(
  rng: SeededRandom,
  planMultiplier: number,
  stage: number,
  risk: number,
  config: ImpossibleGeneratorConfig,
): number {
  const gates = config.gates;
  const type = rng.weightedIndex([
    ramp(gates.baitChance, stage),
    gates.altGoodChance,
    gates.neutralChance,
    gates.mildLossChance,
    ramp(gates.severeLossChance, stage) * risk,
  ]);
  let multiplier: number;
  switch (type) {
    case 0: multiplier = Math.max(planMultiplier, 1) * Math.exp(rng.range(0.1, 0.6)); break;
    case 1: multiplier = Math.max(1.03, planMultiplier * rng.range(0.6, 0.95)); break;
    case 2: multiplier = rng.chance(0.5) ? rng.range(0.88, 0.97) : rng.range(1.03, 1.12); break;
    case 3: multiplier = rng.range(0.55, 0.9); break;
    default: multiplier = rng.range(0.08, 0.5);
  }
  return Math.min(ramp(gates.maxMultiplier, stage), multiplier);
}

function sampleMysteryMultiplier(
  rng: SeededRandom,
  stage: number,
  targetGain: number,
  positive: boolean,
  config: ImpossibleGeneratorConfig,
): number {
  const mystery = config.mystery;
  if (positive) {
    const high = Math.max(
      mystery.rewardMin * 1.05,
      Math.min(ramp(mystery.rewardMax, stage), Math.exp(Math.max(0.55, targetGain * 1.1))),
    );
    return Math.exp(rng.range(Math.log(mystery.rewardMin), Math.log(high)));
  }
  return Math.exp(-rng.range(
    Math.log(mystery.penaltyMin),
    Math.log(ramp(mystery.penaltyMax, stage)),
  ));
}

function planShares(
  rng: SeededRandom,
  length: number,
  targetGain: number,
  stage: number,
  config: ImpossibleGeneratorConfig,
): number[] {
  const shares = new Array<number>(length).fill(0);
  const sacrifices: number[] = [];
  if (length >= 3 && targetGain > 0.2) {
    for (let row = 0; row < length; row += 1) {
      if (sacrifices.length >= Math.floor(length / 3)) break;
      if (rng.chance(ramp(config.gates.sacrificeRowChance, stage))) {
        shares[row] = -rng.range(0.08, 0.4);
        sacrifices.push(row);
      }
    }
  }
  const remaining = Array.from({ length }, (_, index) => index)
    .filter((index) => !sacrifices.includes(index));
  const weights = remaining.map(() => exponential(rng) ** 1.2 + 0.02);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  const gainToSplit = targetGain - sacrifices.reduce((sum, index) => sum + shares[index]!, 0);
  remaining.forEach((index, weightIndex) => {
    shares[index] = gainToSplit * weights[weightIndex]! / total;
  });
  return shares;
}

function buildCandidate(
  input: SequenceInput,
  stage: number,
  length: number,
  targetGain: number,
  attempt: number,
  skeleton: Skeleton,
  risk: number,
  config: ImpossibleGeneratorConfig,
): SiegeGate[][] {
  const rng = stream(input.runSeed, 'candidate', stage, attempt);
  const shares = planShares(rng, length, targetGain, stage, config);
  const rows: SiegeGate[][] = [];
  let planTroops = input.entryTroops;
  for (let rowIndex = 0; rowIndex < length; rowIndex += 1) {
    const slots = skeleton.layouts[rowIndex]!;
    const gateIndices = slots.map((slot, index) => !slot.open ? index : -1)
      .filter((index) => index >= 0);
    const planSlot = gateIndices[rng.int(0, gateIndices.length - 1)]!;
    const rawMultiplier = Math.min(
      ramp(config.gates.maxMultiplier, stage),
      Math.exp(shares[rowIndex]!),
    );
    const planMultiplier = Math.abs(Math.log(rawMultiplier)) < 0.04
      ? (shares[rowIndex]! < 0 ? 0.96 : 1.04)
      : rawMultiplier;
    const gates: SiegeGate[] = [];
    let planResult = planTroops;
    for (const slotIndex of gateIndices) {
      const slot = slots[slotIndex]!;
      const mystery = skeleton.mystery[rowIndex]![slotIndex]!;
      let anchor = planTroops;
      let multiplier: number;
      if (slotIndex === planSlot) {
        multiplier = planMultiplier;
      } else if (mystery) {
        multiplier = sampleMysteryMultiplier(
          rng,
          stage,
          targetGain,
          skeleton.positive[rowIndex]![slotIndex]!,
          config,
        );
      } else {
        if (!rng.chance(0.7)) {
          anchor = Math.max(
            1,
            Math.min(
              config.troopCap,
              Math.round(planTroops * Math.exp(rng.range(-0.7, 0.7))),
            ),
          );
        }
        multiplier = sampleAlternative(rng, planMultiplier, stage, risk, config);
      }
      const synthesized = synthesizeGate(
        rng,
        config,
        stage,
        anchor,
        Math.max(1, anchor * multiplier),
        mystery ? config.mystery.ops : undefined,
      );
      if (slotIndex === planSlot) {
        planResult = apply(planTroops, synthesized.op, synthesized.value, config.troopCap);
      }
      gates.push({
        lane: slot.lane,
        span: slot.span,
        op: synthesized.op,
        value: synthesized.value,
        ...(mystery ? { mystery: true } : {}),
      });
    }

    const alternateIndices = gates.map((gate, index) => ({ gate, index }))
      .filter(({ gate, index }) => index !== gateIndices.indexOf(planSlot) &&
        gate.mystery !== true);
    if (rowIndex > 0 && operationWeight(config, 'abs', stage) > 0 &&
      alternateIndices.length > 0 &&
      rng.chance(ramp(config.gates.recoveryRowChance, stage))) {
      const low = Math.max(1, Math.round(planTroops * Math.exp(-rng.range(0.4, 1.1))));
      const value = Math.max(1, low + Math.round(planTroops * rng.range(0.9, 1.2)));
      const target = alternateIndices[rng.int(0, alternateIndices.length - 1)]!.gate;
      Object.assign(target, { op: 'abs', value });
    }
    const crushAlternates = alternateIndices.filter(({ gate }) =>
      gate.op !== 'abs' && gate.op !== 'mod');
    if (crushAlternates.length > 0 && planTroops >= 30 &&
      rng.chance(ramp(config.gates.crushChance, stage))) {
      const target = crushAlternates[rng.int(0, crushAlternates.length - 1)]!.gate;
      const op = rng.pick(['sqrt', 'log'] as const);
      if (operationWeight(config, op, stage) > 0) {
        Object.assign(target, { op, value: op === 'sqrt' ? 2 : rng.int(2, 10) });
      }
    }
    const ceilingAlternates = alternateIndices.filter(({ gate }) =>
      gate.op !== 'abs');
    if (operationWeight(config, 'mod', stage) > 0 &&
      ceilingAlternates.length > 0 && planTroops >= 8 &&
      rng.chance(ramp(config.gates.ceilingChance, stage))) {
      const target = ceilingAlternates[rng.int(0, ceilingAlternates.length - 1)]!.gate;
      Object.assign(target, {
        op: 'mod',
        value: Math.max(2, Math.ceil(planTroops * rng.range(1.04, 1.3))),
      });
    }
    rows.push(gates);
    planTroops = planResult;
  }
  return rows;
}

function routeOptions(
  gates: readonly SiegeGate[],
  slots: readonly LayoutSlot[],
  troops: number,
  includeMystery: boolean,
  cap: number,
): Array<{ readonly index: number; readonly troops: number; readonly mystery: boolean }> {
  const options = gates.map((gate, index) => ({
    index,
    troops: apply(troops, gate.op, gate.value, cap),
    mystery: gate.mystery === true,
  }));
  for (const slot of slots) {
    if (slot.open) {
      options.push({ index: -1, troops, mystery: false });
    }
  }
  if (includeMystery) return options;
  const safe = options.filter((option) => !option.mystery);
  return safe.length > 0 ? safe : options;
}

function compactRoutes(routes: readonly Route[], limit: number): Route[] {
  const byTroop = new Map<string, Route>();
  for (const route of routes) {
    const key = `${route.troops}:${route.usedMystery ? 1 : 0}`;
    const previous = byTroop.get(key);
    if (previous) {
      byTroop.set(key, {
        ...previous,
        mass: previous.mass + route.mass,
        path: route.path,
      });
    } else {
      byTroop.set(key, route);
    }
  }
  const sorted = [...byTroop.values()].sort((left, right) => right.troops - left.troops);
  if (sorted.length <= limit) return sorted;
  const buckets = new Map<number, Route>();
  for (const route of sorted) {
    const key = Math.floor(Math.log(route.troops + 1) * 12);
    const previous = buckets.get(key);
    if (previous) {
      buckets.set(key, {
        ...previous,
        mass: previous.mass + route.mass,
        troops: Math.max(previous.troops, route.troops),
      });
    } else {
      buckets.set(key, route);
    }
  }
  return [...buckets.values()].sort((left, right) => right.troops - left.troops).slice(0, limit);
}

function evaluate(
  rows: readonly (readonly SiegeGate[])[],
  skeleton: Skeleton,
  entry: number,
  stage: number,
  par: number,
  config: ImpossibleGeneratorConfig,
): SequenceEvaluation {
  const expandFrom = (
    startRow: number,
    startTroops: number,
    initialPath: readonly number[],
    includeMystery: boolean,
    beamWidth = config.generation.beamStates,
  ): Route[] => {
    let active: Route[] = [{
      troops: startTroops,
      mass: 1,
      path: initialPath,
      usedMystery: false,
    }];
    for (let rowIndex = startRow; rowIndex < rows.length; rowIndex += 1) {
      const next: Route[] = [];
      for (const route of active) {
        if (route.troops < 1) {
          next.push({
            ...route,
            path: [...route.path, -1],
          });
          continue;
        }
        const options = routeOptions(
          rows[rowIndex]!,
          skeleton.layouts[rowIndex]!,
          route.troops,
          includeMystery,
          config.troopCap,
        );
        for (const option of options) {
          next.push({
            troops: option.troops,
            mass: route.mass / options.length,
            path: [...route.path, option.index],
            usedMystery: route.usedMystery || option.mystery,
          });
        }
      }
      active = compactRoutes(next, beamWidth);
    }
    return active;
  };
  const routes = expandFrom(0, entry, [], true);
  const cautiousRoutes = expandFrom(0, entry, [], false);
  const best = routes.reduce((current, route) =>
    route.troops > current.troops ? route : current, routes[0]!);
  const cautious = cautiousRoutes.reduce((current, route) =>
    route.troops > current.troops ? route : current, cautiousRoutes[0]!);
  const greedy = policyRoute(rows, skeleton, entry, false, config);
  const simple = policyRoute(rows, skeleton, entry, true, config);
  const totalMass = routes.reduce((sum, route) => sum + route.mass, 0) || 1;
  const randomClearFrac = routes.reduce((sum, route) =>
    sum + (route.troops >= par ? route.mass : 0), 0) / totalMass;
  const troopsBefore: number[] = [entry];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    const choiceIndex = best.path[rowIndex]!;
    const selected = choiceIndex < 0
      ? troopsBefore[rowIndex]!
      : apply(
        troopsBefore[rowIndex]!,
        rows[rowIndex]![choiceIndex]!.op,
        rows[rowIndex]![choiceIndex]!.value,
        config.troopCap,
      );
    troopsBefore.push(selected);
  }
  const deviations: Array<{ row: number; choice: number }> = [];
  rows.forEach((row, rowIndex) => {
    const options = routeOptions(
      row,
      skeleton.layouts[rowIndex]!,
      troopsBefore[rowIndex]!,
      true,
      config.troopCap,
    );
    for (const option of options) {
      if (option.index !== best.path[rowIndex]) {
        deviations.push({ row: rowIndex, choice: option.index });
      }
    }
  });
  const stride = Math.max(1, Math.ceil(deviations.length / config.generation.maxDeviations));
  let recoverable = 0;
  let tried = 0;
  const viableAlternativeRows = new Set<number>();
  const distinctBestOps = new Set<string>();
  best.path.forEach((choice, rowIndex) => {
    distinctBestOps.add(choice < 0 ? 'open' : rows[rowIndex]![choice]!.op);
  });
  for (let index = 0; index < deviations.length; index += stride) {
    const deviation = deviations[index]!;
    const startingTroops = troopsBefore[deviation.row]!;
    if (startingTroops < 1) continue;
    const slot = skeleton.layouts[deviation.row]!;
    const alternative = routeOptions(
      rows[deviation.row]!,
      slot,
      startingTroops,
      true,
      config.troopCap,
    ).find((option) => option.index === deviation.choice);
    if (!alternative) continue;
    const continuation = expandFrom(
      deviation.row + 1,
      alternative.troops,
      [...best.path.slice(0, deviation.row), deviation.choice],
      true,
      config.generation.deviationBeamStates,
    );
    const finalTroops = continuation.reduce(
      (maximum, route) => Math.max(maximum, route.troops),
      alternative.troops,
    );
    tried += 1;
    if (finalTroops >= par) {
      recoverable += 1;
      viableAlternativeRows.add(deviation.row);
    }
  }
  const greedyOptimalRows = greedy.path.reduce(
    (count, choice, rowIndex) => count + Number(choice === best.path[rowIndex]),
    0,
  );
  return {
    bestFinal: best.troops,
    bestPath: best.path,
    cautiousFinal: cautious.troops,
    randomClearFrac,
    greedyFinal: greedy.final,
    simpleFinal: simple.final,
    greedyGapLn: Math.log((best.troops + 1) / (greedy.final + 1)),
    simpleGapLn: Math.log((best.troops + 1) / (simple.final + 1)),
    greedyOptimalRows,
    recoveryScore: tried ? recoverable / tried : 0,
    altViableRows: viableAlternativeRows.size,
    distinctBestOps: distinctBestOps.size,
  };
}

function policyRoute(
  rows: readonly (readonly SiegeGate[])[],
  skeleton: Skeleton,
  entry: number,
  simpleOnly: boolean,
  config: ImpossibleGeneratorConfig,
): { readonly final: number; readonly path: readonly number[] } {
  let troops = entry;
  const path: number[] = [];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    if (troops < 1) {
      path.push(-1);
      continue;
    }
    const candidates = rows[rowIndex]!
      .map((gate, index) => ({ gate, index }))
      .filter(({ gate }) => gate.mystery !== true);
    const pool = candidates.length > 0 ? candidates : rows[rowIndex]!.map((gate, index) => ({ gate, index }));
    const simple = simpleOnly
      ? pool.filter(({ gate }) => SIMPLE_OPERATIONS.has(gate.op))
      : pool;
    const allowed = simple.length > 0 ? simple : pool;
    const open = skeleton.layouts[rowIndex]!.some((slot) => slot.open);
    let best = troops;
    let bestIndex = -1;
    for (const { gate, index } of allowed) {
      const result = apply(troops, gate.op, gate.value, config.troopCap);
      if (result > best) {
        best = result;
        bestIndex = index;
      }
    }
    if (open && troops > best) {
      best = troops;
      bestIndex = -1;
    }
    path.push(bestIndex);
    troops = best;
  }
  return { final: troops, path };
}

function assignColors(rows: SiegeGate[][], runSeed: number, stage: number): void {
  rows.forEach((row, rowIndex) => {
    const rng = stream(runSeed, 'color', stage, rowIndex);
    const palette = [...PALETTE];
    row.forEach((gate) => {
      if (gate.mystery) {
        Object.assign(gate, { color: MYSTERY_COLOR });
        return;
      }
      if (palette.length === 0) palette.push(...PALETTE);
      Object.assign(gate, {
        color: palette.splice(rng.int(0, palette.length - 1), 1)[0]!,
      });
    });
  });
}

function evaluateCandidate(
  rows: readonly SiegeGate[][],
  skeleton: Skeleton,
  input: SequenceInput,
  stage: number,
  zombies: number,
  par: number,
  targetFinal: number,
  trapRequired: boolean,
  clippedLow: boolean,
  ahead: boolean,
  tier: Candidate['tier'],
  config: ImpossibleGeneratorConfig,
  simulate: (troops: number) => { readonly remaining: number; readonly wins: boolean },
): { readonly evaluation: SequenceEvaluation; readonly accepted: boolean; readonly penalty: number } {
  const evaluation = evaluate(
    rows,
    skeleton,
    input.entryTroops,
    stage,
    par,
    config,
  );
  const survives = simulate(evaluation.bestFinal).wins;
  let penalty = survives ? 0 : 10;
  let accepted = survives;
  if (tier === 'minimal') return { evaluation, accepted, penalty };

  const offTarget = Math.log((evaluation.cautiousFinal + 1) / (targetFinal + 1));
  const bandMultiplier = tier === 'relaxed' ? 1.8 : 1;
  const below = ramp(config.difficulty.targetBandLn.below, stage) * bandMultiplier;
  const above = ramp(config.difficulty.targetBandLn.above, stage) * bandMultiplier;
  {
    const targetPenalty = Math.max(0, -below - offTarget) +
      (ahead ? 0 : Math.max(0, offTarget - above));
    penalty += targetPenalty;
    if (targetPenalty > 0) accepted = false;
  }
  const randomClearLow = clippedLow || rows.length > 8
    ? 0
    : ramp(config.validation.randomClearFrac.lo, stage) *
      (tier === 'relaxed' ? 0.5 : 1);
  const randomClearHigh = Math.min(
    1,
    ramp(config.validation.randomClearFrac.hi, stage) +
      (tier === 'relaxed' ? 0.1 : 0),
  );
  if (evaluation.randomClearFrac < randomClearLow) {
    penalty += randomClearLow - evaluation.randomClearFrac;
    accepted = false;
  }
  if (evaluation.randomClearFrac > randomClearHigh && !ahead) {
    penalty += evaluation.randomClearFrac - randomClearHigh;
    accepted = false;
  }
  if (!clippedLow && tier === 'strict' && evaluation.cautiousFinal < par * 0.6) {
    penalty += Math.log((par * 0.6 + 1) / (evaluation.cautiousFinal + 1));
    accepted = false;
  }
  if (rows.length >= 3) {
    const gapNeeded = ramp(config.difficulty.greedyGapLn, stage);
    if (trapRequired && tier === 'strict' && rows.length >= 4) {
      if (evaluation.greedyGapLn < gapNeeded) {
        penalty += gapNeeded - evaluation.greedyGapLn;
        accepted = false;
      }
      if (evaluation.simpleGapLn < gapNeeded) {
        penalty += gapNeeded - evaluation.simpleGapLn;
        accepted = false;
      }
    } else if (evaluation.greedyGapLn <= 0 && evaluation.simpleGapLn <= 0) {
      penalty += 0.5;
      if (tier === 'strict') accepted = false;
    }
    if (rows.length >= 5 && evaluation.greedyOptimalRows === rows.length) {
      penalty += 0.5;
      if (tier === 'strict') accepted = false;
    }
    if (evaluation.distinctBestOps < 2) {
      penalty += 0.3;
      if (tier === 'strict') accepted = false;
    }
  }
  if (tier === 'strict' && rows.length >= 2) {
    const requiredAlternatives = Math.max(
      1,
      Math.ceil(ramp(config.validation.altViableRowFrac, stage) * rows.length),
    );
    if (evaluation.altViableRows < requiredAlternatives) {
      penalty += (requiredAlternatives - evaluation.altViableRows) / rows.length;
      accepted = false;
    }
    const recoveryLow = ramp(config.validation.recoveryScore.lo, stage);
    const recoveryHigh = ramp(config.validation.recoveryScore.hi, stage);
    if (evaluation.recoveryScore < recoveryLow) {
      penalty += recoveryLow - evaluation.recoveryScore;
      accepted = false;
    }
    if (evaluation.recoveryScore > recoveryHigh && !ahead) {
      penalty += evaluation.recoveryScore - recoveryHigh;
      accepted = false;
    }
  }
  if (clippedLow && !survives) accepted = false;
  return { evaluation, accepted, penalty };
}

export function generateImpossibleSequence(
  input: SequenceInput,
  config: ImpossibleGeneratorConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): GeneratedSequence {
  validateImpossibleGenerationConfig(config);
  if (!Number.isSafeInteger(input.runSeed) ||
    !Number.isSafeInteger(input.sequenceIndex) || input.sequenceIndex < 0 ||
    !Number.isSafeInteger(input.entryTroops) || input.entryTroops < 1 ||
    input.entryTroops > config.troopCap ||
    !Number.isSafeInteger(input.laneCount) || input.laneCount < 2 || input.laneCount > 6 ||
    input.template.wall.zombies.length === 0) {
    throw new RangeError('Impossible sequence input is invalid.');
  }
  const stage = input.sequenceIndex;
  const entryTroops = clampTroops(input.entryTroops, config.troopCap);
  const normalizedInput = { ...input, entryTroops };
  const zombies = zombieCountForStage(config, input.runSeed, stage);
  const zombieGroups = splitZombieGroups(zombies, input.template.wall.zombies);
  const simulate = makeCombat(zombieGroups, zombies, config.troopCap);
  const par = parTroops(
    simulate,
    config.troopCap,
    `${zombies}:${zombieGroups.map(({ kind, count }) => `${kind}=${count}`).join(',')}`,
  );
  const length = sequenceLength(config, input.runSeed, stage);
  const sequenceRng = stream(input.runSeed, 'sequence-facts', stage);
  const density = sequenceRng.weightedIndex(
    config.mystery.densityWeights.map((weight) => ramp(weight, stage)),
  );
  const mysteryDensity = config.mystery.densityOptions[density]!;
  const trapRequired = sequenceRng.chance(ramp(config.difficulty.trapRequiredChance, stage));
  const risk = sequenceRng.range(0.6, 1.5);
  const targetFinal = Math.min(
    config.troopCap,
    par * ramp(config.difficulty.oracleMargin, stage),
  );
  const previousPar = stage === 0
    ? entryTroops
    : Math.min(
      config.troopCap,
      parTroops(
        makeCombat(
          splitZombieGroups(
            zombieCountForStage(config, input.runSeed, stage - 1),
            input.template.wall.zombies,
          ),
          zombieCountForStage(config, input.runSeed, stage - 1),
          config.troopCap,
        ),
        config.troopCap,
        `${zombieCountForStage(config, input.runSeed, stage - 1)}:` +
          splitZombieGroups(
            zombieCountForStage(config, input.runSeed, stage - 1),
            input.template.wall.zombies,
          ).map(({ kind, count }) => `${kind}=${count}`).join(','),
      ) * ramp(config.difficulty.oracleMargin, stage - 1),
    );
  const minimumGain = Math.log(config.difficulty.aheadKeep);
  const desiredGain = Math.log((targetFinal + 1) / (entryTroops + 1));
  const maxGain = Math.max(minimumGain, Math.min(
    Math.log((targetFinal + 1) / (previousPar + 1)) +
      ramp(config.difficulty.recoverySlackLn, stage),
    length * Math.log(ramp(config.gates.maxMultiplier, stage)) * 0.85,
  ));
  const targetGain = Math.max(minimumGain, Math.min(maxGain, desiredGain));
  const clippedLow = desiredGain > maxGain;
  const ahead = entryTroops > targetFinal * 1.15;
  let adjustedGain = targetGain - config.gates.overshootPerRow * length;
  let best: Candidate | null = null;
  let accepted: Candidate | null = null;
  const skeletons = new Map<number, Skeleton>();

  for (let attempt = 0; attempt < config.generation.maxAttempts; attempt += 1) {
    const tier: Candidate['tier'] = attempt < config.generation.strictUntil
      ? 'strict'
      : attempt < config.generation.relaxedUntil
        ? 'relaxed'
        : 'minimal';
    const epoch = Math.floor(attempt / 8);
    let skeleton = skeletons.get(epoch);
    if (!skeleton) {
      skeleton = buildSkeleton(
        normalizedInput,
        stage,
        length,
        mysteryDensity,
        epoch,
        config,
      );
      skeletons.set(epoch, skeleton);
    }
    const rows = buildCandidate(
      normalizedInput,
      stage,
      length,
      adjustedGain,
      attempt,
      skeleton,
      risk,
      config,
    );
    const checked = evaluateCandidate(
      rows,
      skeleton,
      normalizedInput,
      stage,
      zombies,
      par,
      targetFinal,
      trapRequired,
      clippedLow,
      ahead,
      tier,
      config,
      simulate,
    );
    const candidate: Candidate = {
      rows,
      skeleton,
      evaluation: checked.evaluation,
      penalty: checked.penalty,
      accepted: checked.accepted,
      tier,
      attempt,
    };
    if (!best || candidate.penalty < best.penalty) best = candidate;
    if (checked.accepted) {
      accepted = candidate;
      break;
    }
    const measuredGain = Math.log(
      (checked.evaluation.cautiousFinal + 1) / (entryTroops + 1),
    );
    adjustedGain = Math.max(
      minimumGain - 0.5,
      Math.min(
        maxGain + 0.5,
        adjustedGain + 0.8 * (targetGain - measuredGain),
      ),
    );
  }

  const selected = accepted ?? best;
  if (!selected) {
    throw new Error('Impossible sequence generation produced no candidate.');
  }
  const coloredRows = selected.rows.map((row) => row.map((gate) => ({ ...gate })));
  assignColors(coloredRows, input.runSeed, stage);
  const elements: SiegeElement[] = coloredRows.map((gates) => ({
    type: 'gateRow',
    gates,
  }));
  const selectedTier = accepted?.tier ?? 'fallback';
  return {
    section: {
      elements,
      wall: {
        ...input.template.wall,
        zombies: zombieGroups,
      },
    },
    rows: coloredRows,
    meta: {
      stage,
      length,
      zombies,
      par,
      attempts: selected.attempt + 1,
      tier: selectedTier,
      gTarget: targetGain,
      clippedLow,
      trapRequired,
      mysteryDensity,
      evaluation: selected.evaluation,
    },
  };
}

export { DEFAULT_IMPOSSIBLE_CONFIG, ramp, validateImpossibleGenerationConfig };
export type { ImpossibleGeneratorConfig };
