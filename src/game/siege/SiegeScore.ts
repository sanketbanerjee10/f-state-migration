export const IMPOSSIBLE_BEST_SCORE_STORAGE_KEY = 'siege.impossible.bestScore.v1';
export const MAX_IMPOSSIBLE_SCORE = 1_000_000_000;
export const IMPOSSIBLE_GATE_POINTS = 10;

export interface ImpossibleScoreBreakdown {
  readonly sectionsCompleted: number;
  readonly gatesCleared: number;
  readonly zombiesKilled: number;
  readonly survivingTroops?: number;
}

export interface ImpossibleScoreRecord {
  readonly bestScore: number;
  readonly isPersonalBest: boolean;
}

export function calculateImpossibleScore({
  sectionsCompleted,
  gatesCleared,
  zombiesKilled,
  survivingTroops = 0,
}: ImpossibleScoreBreakdown): number {
  for (const [name, value] of [
    ['sectionsCompleted', sectionsCompleted],
    ['gatesCleared', gatesCleared],
    ['zombiesKilled', zombiesKilled],
    ['survivingTroops', survivingTroops],
  ] as const) {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new RangeError(`Impossible score ${name} must be a non-negative safe integer.`);
    }
  }

  return Math.min(
    MAX_IMPOSSIBLE_SCORE,
    sectionsCompleted * 100 +
      gatesCleared * IMPOSSIBLE_GATE_POINTS +
      zombiesKilled * 10 +
    Math.floor(survivingTroops / 1_000),
  );
}

export function readImpossibleBestScore(
  storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage,
): number | null {
  if (!storage) return null;
  try {
    const stored = storage.getItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY);
    if (stored === null) return null;
    const score: unknown = JSON.parse(stored);
    return typeof score === 'number' &&
      Number.isSafeInteger(score) &&
      score >= 0 &&
      score <= MAX_IMPOSSIBLE_SCORE
      ? score
      : null;
  } catch (error) {
    console.error('Unable to read the Impossible best score from browser storage.', error);
    return null;
  }
}

export function recordImpossibleScore(
  score: number,
  storage: Pick<Storage, 'getItem' | 'setItem'> | undefined = globalThis.localStorage,
): ImpossibleScoreRecord {
  if (!Number.isSafeInteger(score) || score < 0 || score > MAX_IMPOSSIBLE_SCORE) {
    throw new RangeError('Impossible score must be a non-negative safe integer within the score cap.');
  }
  const previousBest = readImpossibleBestScore(storage);
  const isPersonalBest = previousBest === null || score > previousBest;
  const bestScore = isPersonalBest ? score : previousBest;
  if (storage && isPersonalBest) {
    try {
      storage.setItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY, JSON.stringify(bestScore));
    } catch (error) {
      console.error('Unable to save the Impossible best score in browser storage.', error);
    }
  }
  return { bestScore, isPersonalBest };
}

export function syncImpossibleBestScore(
  score: number | null,
  storage: Pick<Storage, 'removeItem' | 'setItem'> | undefined = globalThis.localStorage,
): void {
  if (score !== null && (!Number.isSafeInteger(score) || score < 0 || score > MAX_IMPOSSIBLE_SCORE)) {
    throw new RangeError('Impossible score must be a non-negative safe integer within the score cap.');
  }
  if (!storage) return;
  try {
    if (score === null) storage.removeItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY);
    else storage.setItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY, JSON.stringify(score));
  } catch (error) {
    console.error('Unable to synchronize the Impossible best score in browser storage.', error);
  }
}
