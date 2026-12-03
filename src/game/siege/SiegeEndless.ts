export {
  DEFAULT_IMPOSSIBLE_CONFIG,
  generateImpossibleSequence,
  ramp,
  validateImpossibleGenerationConfig,
  zombieCountForStage,
  type GeneratedSequence,
  type ImpossibleGeneratorConfig,
  type SequenceEvaluation,
  type SequenceInput,
} from './SiegeImpossibleSequence';
export { SeededRandom, hashSeed, stream } from './SiegeImpossibleRandom';

export const SPACING_GATES_PER_STEP = 8;

export function getImpossibleGateSpawnInterval(
  baseIntervalSeconds: number,
  gatesSurvived: number,
): number {
  if (!Number.isFinite(baseIntervalSeconds) || baseIntervalSeconds <= 0 ||
    !Number.isSafeInteger(gatesSurvived) || gatesSurvived < 0) {
    throw new RangeError('Impossible gate spacing inputs must be positive.');
  }
  const paceStage = Math.floor(gatesSurvived / SPACING_GATES_PER_STEP);
  return Math.max(0.65, baseIntervalSeconds * Math.max(0.3, 1 - paceStage * 0.045));
}
