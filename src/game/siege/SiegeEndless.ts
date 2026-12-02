import {
  getSiegeCombatSpawnGroups,
  simulateSiegeHordeEncounter,
} from './SiegeCombat';
import {
  applySiegeGate,
  validateSiegeGate,
  type SiegeElement,
  type SiegeGate,
  type SiegeOperation,
  type SiegeSection,
  type SiegeZombieGroup,
} from './SiegeRules';
import {
  DEFAULT_IMPOSSIBLE_CONFIG,
  validateImpossibleGenerationConfig,
  type ImpossibleGenerationConfig,
} from './SiegeImpossibleConfig';
import { SeededRandom, hashSeed } from './SiegeImpossibleRandom';

export {
  DEFAULT_IMPOSSIBLE_CONFIG,
  validateImpossibleGenerationConfig,
} from './SiegeImpossibleConfig';
export { SeededRandom, hashSeed } from './SiegeImpossibleRandom';
export type { ImpossibleGenerationConfig } from './SiegeImpossibleConfig';

export interface ChoiceHistoryEntry {
  readonly operation: SiegeOperation;
  readonly wasMystery: boolean;
  readonly stage: number;
}

export interface ImpossibleGenerationInput {
  readonly runSeed: number;
  readonly encounterIndex: number;
  readonly currentTroops: number;
  readonly laneCount: number;
  readonly previousSequenceLengths: readonly number[];
  readonly recentOperations: readonly SiegeOperation[];
  readonly recentChoices: readonly ChoiceHistoryEntry[];
  readonly actualTroops?: number;
  readonly activeHordeRemaining?: number;
}

export interface GeneratedSiegeGate extends SiegeGate {
  readonly mystery?: boolean;
}

export interface GeneratedImpossibleRow {
  readonly gates: readonly GeneratedSiegeGate[];
}

export interface GeneratedImpossiblePlan {
  readonly stage: number;
  readonly sequenceLength: number;
  readonly rows: readonly GeneratedImpossibleRow[];
  readonly zombies: readonly SiegeZombieGroup[];
  readonly seed: number;
  readonly attempt: number;
  readonly diagnostics: {
    readonly viableNonMysteryRoutes: number;
    readonly recoveryRouteFound: boolean;
    readonly simpleOnlyVictory: boolean;
    readonly usedFallback: boolean;
    readonly planningTroops: number;
    readonly actualTroops?: number;
    readonly activeHordeRemaining?: number;
  };
}

export interface ImpossibleMathAdapter {
  apply(troops: number, op: SiegeOperation, value: number): number;
  validate(op: SiegeOperation, value: number): boolean;
}

export interface ImpossibleCombatAdapter {
  readonly supportsMonotonicTroopSearch?: boolean;
  simulate(
    playerTroops: number,
    zombies: readonly SiegeZombieGroup[],
  ): {
    readonly remainingTroops: number;
    readonly zombiesRemaining: number;
    readonly playerWins: boolean;
  };
}

export type CanReachGate = (
  previousLane: number | null,
  nextGate: GeneratedSiegeGate,
  rowIndex: number,
) => boolean;

export interface ImpossibleGeneratorAdapters {
  readonly math: ImpossibleMathAdapter;
  readonly combat: ImpossibleCombatAdapter;
  readonly canReachGate: CanReachGate;
  readonly toSiegeElement: (row: GeneratedImpossibleRow) => SiegeElement;
}

interface GateSpan {
  readonly lane: number;
  readonly span: number;
}

interface CombatAdapterResult {
  readonly remainingTroops: number;
  readonly zombiesRemaining: number;
  readonly playerWins: boolean;
}

interface SimulatedRouteState {
  readonly troops: number;
  readonly lastLane: number | null;
  readonly suboptimalChoices: number;
  readonly usedMystery: boolean;
  readonly allSimpleChoices: boolean;
  readonly path: readonly number[];
}

interface SequenceEvaluation {
  readonly accepted: boolean;
  readonly viableNonMysteryRoutes: number;
  readonly recoveryRouteFound: boolean;
  readonly simpleOnlyVictory: boolean;
}

const SIMPLE_OPERATIONS = new Set<SiegeOperation>(['add', 'mul', 'pct']);
const BASE_OPERATION_WEIGHTS: Readonly<Record<SiegeOperation, number>> = {
  add: 12,
  mul: 11,
  pct: 11,
  sub: 8,
  div: 8,
  pow: 5,
  sqrt: 6,
  mod: 6,
  fact: 5,
  log: 5,
  abs: 7,
  sin: 7,
  fib: 5,
};

function assertGenerationInput(
  input: ImpossibleGenerationInput,
  config: ImpossibleGenerationConfig,
): void {
  if (!Number.isSafeInteger(input.runSeed)) {
    throw new RangeError('Impossible run seed must be a safe integer.');
  }
  if (!Number.isSafeInteger(input.encounterIndex) || input.encounterIndex < 1) {
    throw new RangeError('Impossible encounter index must be a positive safe integer.');
  }
  if (
    !Number.isSafeInteger(input.currentTroops) ||
    input.currentTroops < 1 ||
    input.currentTroops > config.troopCap
  ) {
    throw new RangeError('Impossible starting troops must be within the configured troop cap.');
  }
  if (!Number.isSafeInteger(input.laneCount) || input.laneCount < 2 || input.laneCount > 6) {
    throw new RangeError('Impossible lane count must be between 2 and 6.');
  }
  for (const length of input.previousSequenceLengths) {
    if (!Number.isSafeInteger(length) || length < 1) {
      throw new RangeError('Previous Impossible sequence lengths must be positive integers.');
    }
    if (
      input.actualTroops !== undefined &&
      (!Number.isSafeInteger(input.actualTroops) || input.actualTroops < 1)
    ) {
      throw new RangeError('Impossible actual troop snapshot must be a positive safe integer.');
    }
    if (
      input.activeHordeRemaining !== undefined &&
      (!Number.isSafeInteger(input.activeHordeRemaining) || input.activeHordeRemaining < 0)
    ) {
      throw new RangeError('Impossible active horde snapshot must be a non-negative safe integer.');
    }
    if (input.recentOperations.some((operation) => !Object.hasOwn(BASE_OPERATION_WEIGHTS, operation))) {
      throw new RangeError('Impossible operation history contains an unsupported operation.');
    }
    if (input.recentChoices.some((entry) => (
      !Object.hasOwn(BASE_OPERATION_WEIGHTS, entry.operation) ||
      !Number.isSafeInteger(entry.stage) ||
      entry.stage < 1
    ))) {
      throw new RangeError('Impossible choice history contains invalid entries.');
    }
  }
}

export function clampTroops(value: number, cap: number): number {
  if (!Number.isFinite(value)) {
    throw new RangeError('Impossible route simulation produced a non-finite troop count.');
  }
  return Math.max(0, Math.min(cap, Math.floor(value)));
}

export function median(values: readonly number[]): number {
  if (values.length === 0) return 1;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)]!;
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

export function generateGateLayout(
  laneCount: number,
  rng: SeededRandom,
): GateSpan[] {
  if (!Number.isSafeInteger(laneCount) || laneCount < 2 || laneCount > 6) {
    throw new RangeError(`Unsupported Impossible lane count: ${laneCount}.`);
  }
  const possibleGateCounts = Array.from({ length: laneCount }, (_, index) => index + 1);
  const weights = possibleGateCounts.map((count) => {
    if (count === 1) return 1.2;
    if (count === 2) return 1.5;
    if (count === 3) return 1.4;
    return Math.max(0.7, 1.2 - (count - 3) * 0.15);
  });
  const gateCount = possibleGateCounts[rng.weightedIndex(weights)]!;
  const spans = rng.pick(compositions(laneCount, gateCount));
  let lane = 0;
  return spans.map((span) => {
    const gate = { lane, span };
    lane += span;
    return gate;
  });
}

function getIntervalWeights(
  stage: number,
  config: ImpossibleGenerationConfig,
): readonly [number, number, number] {
  if (stage <= 3) return config.intervalWeights.early;
  if (stage <= 8) return config.intervalWeights.middle;
  return config.intervalWeights.late;
}

export function drawSequenceLength(
  stage: number,
  rng: SeededRandom,
  previousLengths: readonly number[],
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): number {
  if (!Number.isSafeInteger(stage) || stage < 1) {
    throw new RangeError('Impossible stage must be a positive safe integer.');
  }
  let result = config.minRows;
  for (let attempt = 0; attempt < 9; attempt += 1) {
    const bucketIndex = rng.weightedIndex(getIntervalWeights(stage, config));
    const bucketName = (['short', 'medium', 'long'] as const)[bucketIndex]!;
    const [rawMin, rawMax] = config.intervalBuckets[bucketName];
    const min = Math.max(config.minRows, rawMin);
    const max = Math.min(config.maxRows, rawMax);
    if (min > max) {
      throw new RangeError(`Impossible ${bucketName} sequence bucket does not intersect row bounds.`);
    }
    result = rng.int(min, max);
    if (attempt === 8 || !previousLengths.slice(-2).includes(result)) return result;
  }
  return result;
}

export function mysteryGateChance(
  stage: number,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): number {
  return Math.min(
    config.mysteryChanceCap,
    config.mysteryBaseChance + Math.max(0, stage - 1) * config.mysteryChancePerStage,
  );
}

export function mysteryPositiveChance(
  stage: number,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): number {
  return Math.max(
    config.mysteryPositiveChanceFloor,
    config.mysteryPositiveBaseChance -
      Math.max(0, stage - 1) * config.mysteryPositiveFalloffPerStage,
  );
}

export function recoveryOpportunityChance(
  stage: number,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): number {
  if (stage < config.recoveryMinStage) return 0;
  return Math.max(0.1, 0.65 - Math.max(0, stage - 1) * 0.06);
}

export function zombieCountForStage(
  stage: number,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): number {
  if (!Number.isSafeInteger(stage) || stage < 1) {
    throw new RangeError('Impossible zombie stage must be a positive safe integer.');
  }
  const zeroBasedStage = stage - 1;
  const multiplier = 1
    + config.zombieLinearGrowth * zeroBasedStage
    + config.zombieQuadraticGrowth * zeroBasedStage * zeroBasedStage;
  if (!Number.isFinite(multiplier)) return config.zombieCountCap;
  return Math.max(
    1,
    Math.min(
      config.zombieCountCap,
      Math.floor(config.zombieBaseCount * multiplier + 1e-9),
    ),
  );
}

export function scaleZombieComposition(
  template: readonly SiegeZombieGroup[],
  targetTotal: number,
): SiegeZombieGroup[] {
  if (template.length === 0) {
    throw new RangeError('Impossible template must define at least one zombie type.');
  }
  if (!Number.isSafeInteger(targetTotal) || targetTotal < 1) {
    throw new RangeError('Impossible target zombie count must be a positive safe integer.');
  }
  if (template.some(({ count }) => !Number.isSafeInteger(count) || count < 0)) {
    throw new RangeError('Impossible template zombie counts must be non-negative safe integers.');
  }
  const weights = template.map(({ count }) => Math.max(0, count));
  const weightTotal = weights.reduce((sum, count) => sum + count, 0);
  const normalized = weightTotal > 0
    ? weights.map((weight) => weight / weightTotal)
    : weights.map(() => 1 / weights.length);
  const exact = normalized.map((weight) => weight * targetTotal);
  const counts = exact.map(Math.floor);
  let remaining = targetTotal - counts.reduce((sum, count) => sum + count, 0);
  const remainderOrder = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((left, right) => right.fraction - left.fraction || left.index - right.index);
  for (let index = 0; index < remaining; index += 1) {
    counts[remainderOrder[index % remainderOrder.length]!.index]! += 1;
  }
  return template.flatMap(({ kind }, index) => (
    counts[index]! > 0 ? [{ kind, count: counts[index]! }] : []
  ));
}

function isMateriallySuboptimal(result: number, bestVisible: number): boolean {
  return bestVisible > 0 && result < bestVisible * 0.9;
}

export function getSimpleChoicePressure(
  history: readonly ChoiceHistoryEntry[],
): number {
  const recent = history.filter((entry) => !entry.wasMystery).slice(-12);
  if (recent.length < 8) return 0;
  const simpleCount = recent.filter(({ operation }) => SIMPLE_OPERATIONS.has(operation)).length;
  const ratio = simpleCount / recent.length;
  if (ratio >= 0.85) return 3;
  if (ratio >= 0.75) return 2;
  if (ratio >= 0.65) return 1;
  return 0;
}

function applyStrategyWeights(
  base: Readonly<Record<SiegeOperation, number>>,
  pressure: number,
): Record<SiegeOperation, number> {
  const simpleMultiplier = [1, 0.8, 0.6, 0.4][pressure]!;
  const complexMultiplier = [1, 1.1, 1.25, 1.4][pressure]!;
  const result = { ...base };
  for (const operation of Object.keys(result) as SiegeOperation[]) {
    result[operation] *= SIMPLE_OPERATIONS.has(operation)
      ? simpleMultiplier
      : complexMultiplier;
  }
  return result;
}

function getStageOperationWeights(
  stage: number,
  simplePressure: number,
  recentOperations: readonly SiegeOperation[],
): Record<SiegeOperation, number> {
  const result = applyStrategyWeights(BASE_OPERATION_WEIGHTS, simplePressure);
  const complexityBoost = Math.min(0.45, Math.max(0, stage - 1) * 0.025);
  for (const operation of Object.keys(result) as SiegeOperation[]) {
    if (!SIMPLE_OPERATIONS.has(operation)) result[operation] *= 1 + complexityBoost;
  }
  for (const operation of recentOperations.slice(-2)) {
    result[operation] = Math.max(0.5, result[operation] * 0.35);
  }
  return result;
}

function chooseOperation(
  weights: Readonly<Record<SiegeOperation, number>>,
  rng: SeededRandom,
): SiegeOperation {
  const operations = Object.keys(weights) as SiegeOperation[];
  return operations[rng.weightedIndex(operations.map((operation) => weights[operation]))]!;
}

function generateOperationValue(
  operation: SiegeOperation,
  referenceTroops: number,
  rng: SeededRandom,
  cap: number,
): number {
  const troops = Math.max(1, Math.min(cap, Math.floor(referenceTroops)));
  switch (operation) {
    case 'add':
      return Math.max(1, Math.min(cap, Math.round(
        troops * rng.pick([0.05, 0.1, 0.18, 0.3, 0.5]),
      )));
    case 'sub':
      return Math.max(1, Math.min(cap, Math.round(
        troops * rng.pick([0.05, 0.15, 0.3, 0.5, 0.8, 1.1]),
      )));
    case 'mul':
      return rng.pick([0.65, 0.8, 0.95, 1.1, 1.25, 1.5, 1.8]);
    case 'div':
      return rng.pick([1.25, 1.5, 2, 2.5, 3, 4]);
    case 'pow':
      return rng.pick(troops < 1_000 ? [2, 2, 3] : [2, 2, 2, 3]);
    case 'sqrt':
      return rng.int(1, 4);
    case 'mod':
      return Math.max(2, Math.min(cap, Math.round(
        troops * rng.pick([0.2, 0.35, 0.55, 0.8, 1.1, 1.4]),
      )));
    case 'pct':
      return rng.pick([-75, -50, -30, -15, 10, 20, 35, 60, 100, 150]);
    case 'fact':
      return rng.int(2, 8);
    case 'log':
      return rng.int(2, 10);
    case 'abs':
      return Math.max(1, Math.min(cap, Math.round(
        troops * rng.pick([0.2, 0.5, 0.8, 1.1, 1.5, 2]),
      )));
    case 'sin':
      return rng.pick([
        Math.PI / 6,
        Math.PI / 4,
        Math.PI / 3,
        Math.PI / 2,
        (2 * Math.PI) / 3,
        (5 * Math.PI) / 6,
      ]);
    case 'fib':
      return rng.int(2, 20);
    default: {
      const exhaustive: never = operation;
      throw new RangeError(`Unsupported Impossible operation: ${exhaustive}.`);
    }
  }
}

function generateMysteryEffect(
  referenceTroops: number,
  stage: number,
  rng: SeededRandom,
  operationWeights: Readonly<Record<SiegeOperation, number>>,
  adapters: ImpossibleGeneratorAdapters,
  config: ImpossibleGenerationConfig,
): { readonly op: SiegeOperation; readonly value: number } {
  const baseline = Math.max(1, clampTroops(referenceTroops, config.troopCap));
  const wantsPositive = baseline < config.troopCap &&
    rng.next() < mysteryPositiveChance(stage, config);
  for (let attempt = 0; attempt < 24; attempt += 1) {
    const operation = chooseOperation(operationWeights, rng);
    const value = generateOperationValue(operation, baseline, rng, config.troopCap);
    if (!adapters.math.validate(operation, value)) continue;
    const result = clampTroops(
      adapters.math.apply(baseline, operation, value),
      config.troopCap,
    );
    if (wantsPositive ? result > baseline : result < baseline) {
      return { op: operation, value };
    }
  }
  if (wantsPositive) {
    return {
      op: 'add',
      value: Math.max(1, Math.min(config.troopCap, Math.ceil(baseline * 0.2))),
    };
  }
  return {
    op: 'sub',
    value: Math.max(1, Math.min(config.troopCap, Math.ceil(baseline * 0.4))),
  };
}

function gateCenterLane(gate: GeneratedSiegeGate): number {
  return gate.lane + ((gate.span ?? 1) - 1) / 2;
}

function comparePaths(left: readonly number[], right: readonly number[]): number {
  const length = Math.min(left.length, right.length);
  for (let index = 0; index < length; index += 1) {
    if (left[index] !== right[index]) return left[index]! - right[index]!;
  }
  return left.length - right.length;
}

function routeStateKey(state: SimulatedRouteState): string {
  return [
    state.troops,
    state.lastLane,
    state.suboptimalChoices,
    state.usedMystery ? 1 : 0,
    state.allSimpleChoices ? 1 : 0,
  ].join('|');
}

function pruneRouteStates(
  candidates: readonly SimulatedRouteState[],
  beamWidth: number,
): SimulatedRouteState[] {
  const deduplicated = new Map<string, SimulatedRouteState>();
  for (const candidate of candidates) {
    const key = routeStateKey(candidate);
    const previous = deduplicated.get(key);
    if (!previous || comparePaths(candidate.path, previous.path) < 0) {
      deduplicated.set(key, candidate);
    }
  }
  const groups = new Map<string, SimulatedRouteState[]>();
  for (const state of deduplicated.values()) {
    const groupKey = [
      state.suboptimalChoices,
      state.usedMystery ? 1 : 0,
      state.lastLane,
      state.allSimpleChoices ? 1 : 0,
    ].join('|');
    const group = groups.get(groupKey) ?? [];
    group.push(state);
    groups.set(groupKey, group);
  }
  for (const group of groups.values()) {
    group.sort((left, right) => (
      right.troops - left.troops || comparePaths(left.path, right.path)
    ));
  }
  const orderedGroups = [...groups.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, group]) => group);
  const result: SimulatedRouteState[] = [];
  for (let cursor = 0; result.length < beamWidth; cursor += 1) {
    let added = false;
    for (const group of orderedGroups) {
      const state = group[cursor];
      if (state && result.length < beamWidth) {
        result.push(state);
        added = true;
      }
    }
    if (!added) break;
  }
  return result;
}

function expandRouteStates(
  states: readonly SimulatedRouteState[],
  row: GeneratedImpossibleRow,
  rowIndex: number,
  adapters: ImpossibleGeneratorAdapters,
  config: ImpossibleGenerationConfig,
): SimulatedRouteState[] {
  const expanded: SimulatedRouteState[] = [];
  for (const state of states) {
    const reachable = row.gates.filter((gate) => (
      adapters.canReachGate(state.lastLane, gate, rowIndex)
    ));
    if (reachable.length === 0) continue;
    const visibleResults = reachable
      .filter((gate) => gate.mystery !== true)
      .map((gate) => clampTroops(
        adapters.math.apply(state.troops, gate.op, gate.value),
        config.troopCap,
      ));
    const bestVisible = visibleResults.length > 0 ? Math.max(...visibleResults) : 0;
    for (let gateIndex = 0; gateIndex < row.gates.length; gateIndex += 1) {
      const gate = row.gates[gateIndex]!;
      if (!adapters.canReachGate(state.lastLane, gate, rowIndex)) continue;
      const nextTroops = clampTroops(
        adapters.math.apply(state.troops, gate.op, gate.value),
        config.troopCap,
      );
      if (nextTroops <= 0) continue;
      const materiallySuboptimal = gate.mystery !== true &&
        isMateriallySuboptimal(nextTroops, bestVisible);
      expanded.push({
        troops: nextTroops,
        lastLane: gateCenterLane(gate),
        suboptimalChoices: state.suboptimalChoices + Number(materiallySuboptimal),
        usedMystery: state.usedMystery || gate.mystery === true,
        allSimpleChoices: state.allSimpleChoices &&
          gate.mystery !== true &&
          SIMPLE_OPERATIONS.has(gate.op),
        path: [...state.path, gateIndex],
      });
    }
  }
  return pruneRouteStates(expanded, config.beamWidth);
}

function generateMysteryGate(
  span: GateSpan,
  referenceTroops: number,
  stage: number,
  rng: SeededRandom,
  weights: Readonly<Record<SiegeOperation, number>>,
  adapters: ImpossibleGeneratorAdapters,
  config: ImpossibleGenerationConfig,
): GeneratedSiegeGate {
  const effect = generateMysteryEffect(
    referenceTroops,
    stage,
    rng,
    weights,
    adapters,
    config,
  );
  return {
    ...span,
    ...effect,
    mystery: true,
  };
}

function createGeneratedGate(args: {
  readonly span: GateSpan;
  readonly referenceTroops: number;
  readonly stage: number;
  readonly mysteryAlreadyPlaced: boolean;
  readonly recentOperations: readonly SiegeOperation[];
  readonly rng: SeededRandom;
  readonly adapters: ImpossibleGeneratorAdapters;
  readonly config: ImpossibleGenerationConfig;
  readonly simplePressure: number;
}): GeneratedSiegeGate {
  const {
    span,
    referenceTroops,
    stage,
    mysteryAlreadyPlaced,
    recentOperations,
    rng,
    adapters,
    config,
    simplePressure,
  } = args;
  const weights = getStageOperationWeights(stage, simplePressure, recentOperations);
  const wantsMystery = !mysteryAlreadyPlaced &&
    rng.next() < mysteryGateChance(stage, config);
  if (wantsMystery) {
    return generateMysteryGate(
      span,
      referenceTroops,
      stage,
      rng,
      weights,
      adapters,
      config,
    );
  }
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const operation = chooseOperation(weights, rng);
    const value = generateOperationValue(
      operation,
      referenceTroops,
      rng,
      config.troopCap,
    );
    if (!adapters.math.validate(operation, value)) continue;
    return { ...span, op: operation, value };
  }
  return {
    ...span,
    op: 'add',
    value: Math.max(1, Math.min(
      config.troopCap,
      Math.ceil(referenceTroops * 0.1),
    )),
  };
}

function generateCandidateRows(args: {
  readonly input: ImpossibleGenerationInput;
  readonly stage: number;
  readonly length: number;
  readonly rng: SeededRandom;
  readonly adapters: ImpossibleGeneratorAdapters;
  readonly config: ImpossibleGenerationConfig;
  readonly simplePressure: number;
}): GeneratedImpossibleRow[] | null {
  const {
    input,
    stage,
    length,
    rng,
    adapters,
    config,
    simplePressure,
  } = args;
  const rows: GeneratedImpossibleRow[] = [];
  const recentOperations = [...input.recentOperations].slice(-2);
  let frontier: SimulatedRouteState[] = [{
    troops: clampTroops(input.currentTroops, config.troopCap),
    lastLane: null,
    suboptimalChoices: 0,
    usedMystery: false,
    allSimpleChoices: true,
    path: [],
  }];
  for (let rowIndex = 0; rowIndex < length; rowIndex += 1) {
    const layout = generateGateLayout(input.laneCount, rng);
    const referenceTroops = Math.max(
      1,
      median(frontier.map((state) => state.troops)),
    );
    const gates: GeneratedSiegeGate[] = [];
    let mysteryPlaced = false;
    for (const span of layout) {
      const gate = createGeneratedGate({
        span,
        referenceTroops,
        stage,
        mysteryAlreadyPlaced: mysteryPlaced,
        recentOperations,
        rng,
        adapters,
        config,
        simplePressure,
      });
      gates.push(gate);
      mysteryPlaced ||= gate.mystery === true;
      recentOperations.push(gate.op);
      if (recentOperations.length > 2) recentOperations.shift();
    }
    const row = { gates };
    rows.push(row);
    frontier = expandRouteStates(frontier, row, rowIndex, adapters, config);
    if (frontier.length === 0) return null;
  }
  return rows;
}

function evaluateCompleteSequence(args: {
  readonly rows: readonly GeneratedImpossibleRow[];
  readonly startingTroops: number;
  readonly stage: number;
  readonly rng: SeededRandom;
  readonly adapters: ImpossibleGeneratorAdapters;
  readonly config: ImpossibleGenerationConfig;
  readonly simplePressure: number;
  readonly minimumTroopsToWin?: number;
  readonly simulateCombat: (troops: number) => CombatAdapterResult;
  readonly requireRecovery?: boolean;
  readonly enforceAntiSimple?: boolean;
}): SequenceEvaluation {
  const {
    rows,
    startingTroops,
    stage,
    rng,
    adapters,
    config,
    simplePressure,
  } = args;
  const start = clampTroops(startingTroops, config.troopCap);
  let states: SimulatedRouteState[] = [{
    troops: start,
    lastLane: null,
    suboptimalChoices: 0,
    usedMystery: false,
    allSimpleChoices: true,
    path: [],
  }];
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex += 1) {
    states = expandRouteStates(states, rows[rowIndex]!, rowIndex, adapters, config);
    if (states.length === 0) {
      return {
        accepted: false,
        viableNonMysteryRoutes: 0,
        recoveryRouteFound: false,
        simpleOnlyVictory: false,
      };
    }
  }
  const surviving: Array<{
    route: SimulatedRouteState;
    remaining: number | null;
  }> = [];
  for (const route of states) {
    if (args.minimumTroopsToWin !== undefined) {
      if (route.troops >= args.minimumTroopsToWin) {
        surviving.push({ route, remaining: null });
      }
      continue;
    }
    const combat = args.simulateCombat(route.troops);
    const remaining = clampTroops(combat.remainingTroops, config.troopCap);
    if (remaining > 0 && combat.playerWins) {
      surviving.push({ route, remaining });
    }
  }
  const nonMysterySurvivors = surviving.filter(({ route }) => !route.usedMystery);
  const viableNonMysteryRoutes = nonMysterySurvivors.length;
  const recoveryRouteFound = nonMysterySurvivors.some(
    ({ route }) => route.suboptimalChoices >= 1,
  );
  const simpleOnlyVictory = nonMysterySurvivors.some(
    ({ route }) => route.allSimpleChoices,
  );
  if (viableNonMysteryRoutes < config.minViableRoutes) {
    return {
      accepted: false,
      viableNonMysteryRoutes,
      recoveryRouteFound,
      simpleOnlyVictory,
    };
  }
  const recoveryRequested = args.requireRecovery !== false &&
    rng.next() < recoveryOpportunityChance(stage, config);
  if (recoveryRequested && !recoveryRouteFound) {
    return {
      accepted: false,
      viableNonMysteryRoutes,
      recoveryRouteFound,
      simpleOnlyVictory,
    };
  }
  const excessiveSimpleSurplus = args.minimumTroopsToWin !== undefined
    ? (() => {
      const strongestSimpleRoute = nonMysterySurvivors.reduce<SimulatedRouteState | null>(
        (strongest, { route }) => (
          route.allSimpleChoices &&
          (strongest === null || route.troops > strongest.troops)
            ? route
            : strongest
        ),
        null,
      );
      return strongestSimpleRoute !== null &&
        clampTroops(
          args.simulateCombat(strongestSimpleRoute.troops).remainingTroops,
          config.troopCap,
        ) > Math.max(5, start * 0.25);
    })()
    : nonMysterySurvivors.some(({ route, remaining }) => (
      route.allSimpleChoices &&
      remaining !== null &&
      remaining > Math.max(5, start * 0.25)
    ));
  const antiSimpleRejected = args.enforceAntiSimple !== false &&
    simplePressure >= 2 &&
    excessiveSimpleSurplus;
  const hasMeaningfulChoice = rows.some(({ gates }) => gates.length >= 2);
  const layoutSignatures = new Set(rows.map(({ gates }) => (
    gates.map((gate) => gate.span ?? 1).join(',')
  )));
  const lacksStructuralVariety = rows.length >= 4 && layoutSignatures.size < 2;
  const lacksChoice = rows.length >= 3 && !hasMeaningfulChoice;
  return {
    accepted: !antiSimpleRejected && !lacksStructuralVariety && !lacksChoice,
    viableNonMysteryRoutes,
    recoveryRouteFound,
    simpleOnlyVictory,
  };
}

function minimumWinningTroops(
  cap: number,
  context: string,
  simulateCombat: (troops: number) => CombatAdapterResult,
): number {
  // Volley damage is non-decreasing and shot intervals do not increase with troops.
  const wins = (troops: number) => simulateCombat(troops).playerWins;
  if (!wins(cap)) {
    throw new Error(
      `Stage zombie count cannot be defeated even at the troop cap. ${context}`,
    );
  }
  let low = 1;
  let high = cap;
  while (low < high) {
    const midpoint = Math.floor((low + high) / 2);
    if (wins(midpoint)) high = midpoint;
    else low = midpoint + 1;
  }
  return low;
}

function createViableFallbackRows(args: {
  readonly input: ImpossibleGenerationInput;
  readonly length: number;
  readonly rng: SeededRandom;
  readonly adapters: ImpossibleGeneratorAdapters;
  readonly config: ImpossibleGenerationConfig;
  readonly context: string;
  readonly minimumTroopsToWin?: number;
  readonly simulateCombat: (troops: number) => CombatAdapterResult;
}): GeneratedImpossibleRow[] {
  const { input, length, rng, adapters, config, context, simulateCombat } = args;
  const requiredBeforeFight = args.minimumTroopsToWin ??
    minimumWinningTroops(config.troopCap, context, simulateCombat);
  let routeTroops = clampTroops(input.currentTroops, config.troopCap);
  if (routeTroops <= 0) {
    throw new Error(`Cannot create an Impossible fallback route from zero troops. ${context}`);
  }
  const rows: GeneratedImpossibleRow[] = [];
  const layoutSignatures: string[] = [];
  let lastLane: number | null = null;
  for (let rowIndex = 0; rowIndex < length; rowIndex += 1) {
    let layout = generateGateLayout(input.laneCount, rng);
    if (rowIndex === 0 && length >= 2 && layout.length < 2) {
      layout = [{ lane: 0, span: 1 }, { lane: 1, span: input.laneCount - 1 }];
    }
    if (rowIndex === 1 && length >= 4) {
      const signature = layout.map(({ span }) => span).join(',');
      if (signature === layoutSignatures[0]) {
        layout = layoutSignatures[0] === String(input.laneCount)
          ? [{ lane: 0, span: 1 }, { lane: 1, span: input.laneCount - 1 }]
          : [{ lane: 0, span: input.laneCount }];
      }
    }
    layoutSignatures.push(layout.map(({ span }) => span).join(','));
    const referenceTroops = Math.max(1, routeTroops);
    const gates: GeneratedSiegeGate[] = layout.map((span) => {
      const operation = chooseOperation(BASE_OPERATION_WEIGHTS, rng);
      const value = generateOperationValue(
        operation,
        referenceTroops,
        rng,
        config.troopCap,
      );
      if (!adapters.math.validate(operation, value)) {
        throw new Error(
          `Impossible fallback generated invalid ${operation} gate. ${context}`,
        );
      }
      return { ...span, op: operation, value };
    });
    const reachableGateIndices = gates
      .map((gate, index) => ({ gate, index }))
      .filter(({ gate }) => adapters.canReachGate(
        lastLane,
        gate,
        rowIndex,
      ))
      .map(({ index }) => index);
    if (reachableGateIndices.length === 0) {
      throw new Error(`Impossible fallback has no reachable route gate. ${context}`);
    }
    const selectedIndex = rng.pick(reachableGateIndices);
    lastLane = gateCenterLane(gates[selectedIndex]!);
    const rowsLeft = length - rowIndex;
    const requiredGain = Math.max(1, requiredBeforeFight - routeTroops);
    const addValue = Math.max(1, Math.ceil(requiredGain / rowsLeft));
    gates[selectedIndex] = {
      ...gates[selectedIndex]!,
      op: 'add',
      value: Math.min(config.troopCap, addValue),
      mystery: false,
    };
    routeTroops = clampTroops(
      adapters.math.apply(
        routeTroops,
        'add',
        Math.min(config.troopCap, addValue),
      ),
      config.troopCap,
    );
    rows.push({ gates });
  }
  if (!simulateCombat(routeTroops).playerWins) {
    throw new Error(
      `Impossible constructive fallback failed its combat viability check. ${context}`,
    );
  }
  return rows;
}

export function createImpossibleGeneratorAdapters(): ImpossibleGeneratorAdapters {
  return {
    math: {
      apply: (troops, operation, value) => applySiegeGate(
        troops,
        { lane: 0, op: operation, value },
        true,
      ),
      validate: (operation, value) => validateSiegeGate({
        lane: 0,
        op: operation,
        value,
      }),
    },
    combat: {
      supportsMonotonicTroopSearch: true,
      simulate: (playerTroops, zombies) => {
        const targetZombieCount = zombies.reduce((sum, group) => sum + group.count, 0);
        const encounter = simulateSiegeHordeEncounter(
          playerTroops,
          zombies,
          targetZombieCount,
          'impossible',
        );
        const remainingTroops = Math.max(0, playerTroops - encounter.remainingHorde);
        return {
          remainingTroops,
          zombiesRemaining: encounter.remainingHorde,
          playerWins: remainingTroops > 0,
        };
      },
    },
    canReachGate: () => true,
    toSiegeElement: (row) => ({
      type: 'gateRow',
      gates: row.gates,
    }),
  };
}

export function createImpossiblePlan(
  input: ImpossibleGenerationInput,
  template: SiegeSection,
  adapters: ImpossibleGeneratorAdapters,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): GeneratedImpossiblePlan {
  validateImpossibleGenerationConfig(config);
  assertGenerationInput(input, config);
  if (template.wall.zombies.length === 0) {
    throw new RangeError('Impossible template wall must contain at least one zombie group.');
  }
  const stage = input.encounterIndex;
  const targetZombieCount = zombieCountForStage(stage, config);
  const zombies = scaleZombieComposition(template.wall.zombies, targetZombieCount);
  const simplePressure = getSimpleChoicePressure(input.recentChoices);
  const combatByTroops = new Map<number, CombatAdapterResult>();
  const simulateCombat = (troops: number): CombatAdapterResult => {
    let result = combatByTroops.get(troops);
    if (!result) {
      result = adapters.combat.simulate(troops, zombies);
      combatByTroops.set(troops, result);
    }
    return result;
  };
  let minimumTroopsToWin: number | undefined;

  for (let attempt = 0; attempt < config.maxGenerationAttempts; attempt += 1) {
    const seed = hashSeed(input.runSeed, stage, attempt);
    const rng = new SeededRandom(seed);
    const length = drawSequenceLength(
      stage,
      rng,
      input.previousSequenceLengths,
      config,
    );
    const rows = generateCandidateRows({
      input,
      stage,
      length,
      rng,
      adapters,
      config,
      simplePressure,
    });
    if (!rows) continue;
    if (
      adapters.combat.supportsMonotonicTroopSearch &&
      minimumTroopsToWin === undefined
    ) {
      minimumTroopsToWin = minimumWinningTroops(
        config.troopCap,
        `runSeed=${input.runSeed}, stage=${stage}`,
        simulateCombat,
      );
    }
    const evaluation = evaluateCompleteSequence({
      rows,
      startingTroops: input.currentTroops,
      stage,
      rng,
      adapters,
      config,
      simplePressure,
      ...(minimumTroopsToWin !== undefined
        ? { minimumTroopsToWin }
        : {}),
      simulateCombat,
    });
    if (!evaluation.accepted) continue;
    return {
      stage,
      sequenceLength: length,
      rows,
      zombies,
      seed,
      attempt,
      diagnostics: {
        viableNonMysteryRoutes: evaluation.viableNonMysteryRoutes,
        recoveryRouteFound: evaluation.recoveryRouteFound,
        simpleOnlyVictory: evaluation.simpleOnlyVictory,
        usedFallback: false,
        planningTroops: input.currentTroops,
        ...(input.actualTroops !== undefined
          ? { actualTroops: input.actualTroops }
          : {}),
        ...(input.activeHordeRemaining !== undefined
          ? { activeHordeRemaining: input.activeHordeRemaining }
          : {}),
      },
    };
  }

  const fallbackAttempt = config.maxGenerationAttempts;
  const fallbackSeed = hashSeed(input.runSeed, stage, fallbackAttempt);
  const fallbackRng = new SeededRandom(fallbackSeed);
  const fallbackLength = drawSequenceLength(
    stage,
    fallbackRng,
    input.previousSequenceLengths,
    config,
  );
  const fallbackContext = [
    `runSeed=${input.runSeed}`,
    `stage=${stage}`,
    `attempts=${config.maxGenerationAttempts}`,
    `fallbackSeed=${fallbackSeed}`,
    `startingTroops=${input.currentTroops}`,
    `laneCount=${input.laneCount}`,
  ].join(', ');
  if (
    adapters.combat.supportsMonotonicTroopSearch &&
    minimumTroopsToWin === undefined
  ) {
    minimumTroopsToWin = minimumWinningTroops(
      config.troopCap,
      fallbackContext,
      simulateCombat,
    );
  }
  const fallbackRows = createViableFallbackRows({
    input,
    length: fallbackLength,
    rng: fallbackRng,
    adapters,
    config,
    context: fallbackContext,
    ...(minimumTroopsToWin !== undefined
      ? { minimumTroopsToWin }
      : {}),
    simulateCombat,
  });
  const fallbackEvaluation = evaluateCompleteSequence({
    rows: fallbackRows,
    startingTroops: input.currentTroops,
    stage,
    rng: fallbackRng,
    adapters,
    config,
    simplePressure,
    ...(minimumTroopsToWin !== undefined
      ? { minimumTroopsToWin }
      : {}),
    simulateCombat,
    requireRecovery: false,
    enforceAntiSimple: false,
  });
  if (!fallbackEvaluation.accepted) {
    throw new Error(
      `Impossible generator could not create a viable stage ${stage} sequence. ` +
      `Review zombie progression, gate generation and combat adapter. ${fallbackContext}`,
    );
  }
  return {
    stage,
    sequenceLength: fallbackLength,
    rows: fallbackRows,
    zombies,
    seed: fallbackSeed,
    attempt: fallbackAttempt,
    diagnostics: {
      viableNonMysteryRoutes: fallbackEvaluation.viableNonMysteryRoutes,
      recoveryRouteFound: fallbackEvaluation.recoveryRouteFound,
      simpleOnlyVictory: fallbackEvaluation.simpleOnlyVictory,
      usedFallback: true,
      planningTroops: input.currentTroops,
      ...(input.actualTroops !== undefined
        ? { actualTroops: input.actualTroops }
        : {}),
      ...(input.activeHordeRemaining !== undefined
        ? { activeHordeRemaining: input.activeHordeRemaining }
        : {}),
    },
  };
}

export function planToSiegeSection(
  plan: GeneratedImpossiblePlan,
  template: SiegeSection,
  adapters: Pick<ImpossibleGeneratorAdapters, 'toSiegeElement'>,
): SiegeSection {
  return {
    elements: plan.rows.map((row) => adapters.toSiegeElement(row)),
    wall: {
      ...template.wall,
      zombies: plan.zombies.map((zombie) => ({ ...zombie })),
    },
  };
}

export function createImpossibleSection(
  input: ImpossibleGenerationInput,
  template: SiegeSection,
  adapters: ImpossibleGeneratorAdapters,
  config: ImpossibleGenerationConfig = DEFAULT_IMPOSSIBLE_CONFIG,
): SiegeSection {
  const plan = createImpossiblePlan(input, template, adapters, config);
  return planToSiegeSection(plan, template, adapters);
}

export function getImpossibleGateSpawnInterval(
  baseIntervalSeconds: number,
  stage: number,
): number {
  if (!Number.isFinite(baseIntervalSeconds) || baseIntervalSeconds <= 0) {
    throw new RangeError('Impossible gate interval must be finite and positive.');
  }
  if (!Number.isSafeInteger(stage) || stage < 1) {
    throw new RangeError('Impossible stage must be a positive safe integer.');
  }
  return Math.max(
    0.65,
    baseIntervalSeconds * Math.max(0.3, 1 - Math.max(0, stage - 1) * 0.045),
  );
}
