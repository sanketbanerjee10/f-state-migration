import {
  isGamePlayerLeaderboardRecords,
  type GamePlayerLeaderboardRecords,
} from './gameApi';

const CACHE_KEY_PREFIX = 'state565.gamePlayerRecords.v1.';
export const GAME_PLAYER_RECORDS_CACHE_TTL_MS = 5 * 60 * 1000;

export interface CachedGamePlayerRecords {
  records: GamePlayerLeaderboardRecords;
  fetchedAt: number;
}

const memoryCache = new Map<string, CachedGamePlayerRecords>();

function getStorageKey(username: string): string {
  return `${CACHE_KEY_PREFIX}${encodeURIComponent(username.trim().toLowerCase())}`;
}

export function readGamePlayerRecordsCache(username: string): CachedGamePlayerRecords | null {
  const key = getStorageKey(username);
  if (typeof localStorage === 'undefined') return memoryCache.get(key) ?? null;

  try {
    const raw = localStorage.getItem(key);
    if (!raw) return memoryCache.get(key) ?? null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      localStorage.removeItem(key);
      return null;
    }
    const stored = value as { fetchedAt?: unknown; records?: unknown };
    if (
      typeof stored.fetchedAt !== 'number'
      || !Number.isFinite(stored.fetchedAt)
      || !isGamePlayerLeaderboardRecords(stored.records)
    ) {
      localStorage.removeItem(key);
      return null;
    }
    const cached = { records: stored.records, fetchedAt: stored.fetchedAt };
    memoryCache.set(key, cached);
    return cached;
  } catch (error) {
    console.error('Unable to read cached player leaderboard records.', error);
    return memoryCache.get(key) ?? null;
  }
}

export function writeGamePlayerRecordsCache(
  username: string,
  records: GamePlayerLeaderboardRecords,
  fetchedAt = Date.now(),
): void {
  const key = getStorageKey(username);
  const cached = { records, fetchedAt };
  memoryCache.set(key, cached);
  if (typeof localStorage === 'undefined') return;

  try {
    localStorage.setItem(key, JSON.stringify(cached));
  } catch (error) {
    console.error('Unable to persist cached player leaderboard records.', error);
  }
}

export function isGamePlayerRecordsCacheFresh(
  cached: CachedGamePlayerRecords,
  now = Date.now(),
): boolean {
  return now - cached.fetchedAt < GAME_PLAYER_RECORDS_CACHE_TTL_MS;
}
