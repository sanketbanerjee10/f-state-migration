import type {
  SiegeGate,
  SiegeOperation,
  SiegeSection,
} from './SiegeRules';
import { applySiegeGate } from './SiegeRules';

export const IMPOSSIBLE_SECTION_SIZE = 8;

const IMPOSSIBLE_OPERATIONS: readonly SiegeOperation[] = [
  'add', 'sub', 'mul', 'div', 'pow', 'sqrt', 'mod',
  'pct', 'fact', 'log', 'abs', 'sin', 'fib',
];
const IMPOSSIBLE_GATE_COLORS = [
  '#00D1FF',
  '#FF6B35',
  '#C084FC',
  '#E5E7EB',
  '#F472B6',
  '#A3E635',
  '#38BDF8',
  '#FB7185',
];

const STRONG_ROUTE_OPERATIONS: readonly SiegeOperation[] = [
  'mul', 'pct', 'add', 'mul', 'pct', 'add', 'mul', 'pct',
];
const DECOY_OPERATIONS: readonly SiegeOperation[] = [
  'add', 'mul', 'pct', 'fib', 'pow', 'mod', 'sin', 'add',
];
const PUNISHMENT_OPERATIONS: readonly SiegeOperation[] = [
  'sub', 'div', 'sqrt', 'fact', 'log', 'sin', 'mod', 'abs',
];

export function getImpossibleDifficultyStage(gatesSurvived: number): number {
  if (!Number.isSafeInteger(gatesSurvived) || gatesSurvived < 0) {
    throw new RangeError('Impossible gate progress must be a non-negative safe integer.');
  }
  return Math.floor(gatesSurvived / IMPOSSIBLE_SECTION_SIZE);
}

export function getImpossibleOperations(gatesSurvived: number): readonly SiegeOperation[] {
  getImpossibleDifficultyStage(gatesSurvived);
  return IMPOSSIBLE_OPERATIONS;
}

export function getImpossibleGateSpawnInterval(
  baseIntervalSeconds: number,
  gatesSurvived: number,
): number {
  if (!Number.isFinite(baseIntervalSeconds) || baseIntervalSeconds <= 0) {
    throw new RangeError('Impossible gate interval must be finite and positive.');
  }
  const stage = getImpossibleDifficultyStage(gatesSurvived);
  return Math.max(0.65, baseIntervalSeconds * Math.max(0.3, 1 - stage * 0.045));
}

function createRandom(seed: number): () => number {
  let state = (seed ^ 0x9e3779b9) >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296;
  };
}

function getRoleGateValue(
  operation: SiegeOperation,
  role: 'strong' | 'decoy' | 'punishment',
  troops: number,
): number {
  const halfTroops = Math.max(1, Math.ceil(troops / 2));
  if (role === 'strong') {
    switch (operation) {
      case 'add':
        return Math.max(2, halfTroops);
      case 'mul':
        return 1.5;
      case 'pct':
        return 50;
      default:
        throw new RangeError(`Unsupported strong-route operation: ${operation}.`);
    }
  }
  if (role === 'decoy') {
    switch (operation) {
      case 'add':
        return Math.max(1, Math.ceil(troops * 0.05));
      case 'mul':
        return 1.05;
      case 'pct':
        return 5;
      case 'fib':
        return 2;
      case 'mod':
        return troops + 1;
      case 'sin':
        return Math.PI / 2;
      case 'pow':
        return 1;
      default:
        throw new RangeError(`Unsupported decoy operation: ${operation}.`);
    }
  }
  switch (operation) {
    case 'sub':
      return halfTroops;
    case 'div':
      return 2;
    case 'sqrt':
      return 2;
    case 'fact':
      return 2;
    case 'log':
      return 2;
    case 'sin':
      return Math.PI / 8;
    case 'mod':
      return 2;
    case 'abs':
      return Math.max(1, troops - halfTroops);
    default:
      throw new RangeError(`Unsupported punishment operation: ${operation}.`);
  }
}

export function createImpossibleSection(
  gatesSurvived: number,
  template: SiegeSection,
  laneCount = 3,
  startingTroops = 5,
): SiegeSection {
  const stage = getImpossibleDifficultyStage(gatesSurvived);
  if (!Number.isSafeInteger(laneCount) || laneCount < 2 || laneCount > 6) {
    throw new RangeError('Impossible gate lane count must be between 2 and 6.');
  }
  if (!Number.isSafeInteger(startingTroops) || startingTroops < 1 || startingTroops > 1_000_000_000) {
    throw new RangeError('Impossible starting troops must be a positive Siege troop count.');
  }
  let strongRouteTroops = startingTroops;
  const elements = Array.from({ length: IMPOSSIBLE_SECTION_SIZE }, (_, offset) => {
    const gateIndex = gatesSurvived + offset;
    const random = createRandom(gateIndex + stage * 7919);
    const colorRandom = createRandom((gateIndex + stage * 7919) ^ 0xa5a5a5a5);
    const colors = [...IMPOSSIBLE_GATE_COLORS];
    for (let index = colors.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(colorRandom() * (index + 1));
      [colors[index], colors[swapIndex]] = [colors[swapIndex]!, colors[index]!];
    }
    const roles: Array<{
      op: SiegeOperation;
      role: 'strong' | 'decoy' | 'punishment';
    }> = [
      {
        op: STRONG_ROUTE_OPERATIONS[offset]!,
        role: 'strong' as const,
      },
      {
        op: DECOY_OPERATIONS[offset]!,
        role: 'decoy' as const,
      },
      {
        op: PUNISHMENT_OPERATIONS[offset]!,
        role: 'punishment' as const,
      },
    ];
    while (roles.length > laneCount) roles.pop();
    for (let candidateOffset = 1; roles.length < laneCount; candidateOffset += 1) {
      const operation = PUNISHMENT_OPERATIONS[
        (offset + candidateOffset) % PUNISHMENT_OPERATIONS.length
      ]!;
      if (roles.some(({ op }) => op === operation)) continue;
      roles.push({ op: operation, role: 'punishment' });
    }
    for (let index = roles.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [roles[index], roles[swapIndex]] = [roles[swapIndex]!, roles[index]!];
    }
    const gates = Array.from({ length: laneCount }, (_, lane) => {
      const { op: operation, role } = roles[lane]!;
      return {
        lane,
        op: operation,
        value: getRoleGateValue(operation, role, strongRouteTroops),
        color: colors[lane]!,
      };
    });
    const strongGate = gates.find(({ op }) => (
      op === STRONG_ROUTE_OPERATIONS[offset]
    ));
    if (!strongGate) throw new Error('Impossible gate row is missing its strong route.');
    strongRouteTroops = applySiegeGate(strongRouteTroops, strongGate, true);
    return { type: 'gateRow' as const, gates };
  });
  return { elements, wall: template.wall };
}
