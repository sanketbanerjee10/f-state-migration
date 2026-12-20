export const TOUR_STORAGE_KEY = 'state565.mapTutorial.v1.editor';
export const CAPITAL_WAR_TOUR_STORAGE_KEY = 'state565.mapTutorial.v1.capitalWar';
export const TOUR_STORAGE_VERSION = 1;

export type StoredTourStatus = 'completed' | 'dismissed';

export interface TourStorageRecord {
  version: number;
  status: StoredTourStatus;
  at: string;
}

interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function getStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  try {
    return typeof window === 'undefined' ? null : window.localStorage;
  } catch {
    return null;
  }
}

export function readTourStatus(
  storage?: StorageLike | null,
  key = TOUR_STORAGE_KEY,
): TourStorageRecord | null {
  try {
    const saved = getStorage(storage)?.getItem(key);
    if (!saved) return null;
    const value: unknown = JSON.parse(saved);
    if (
      typeof value !== 'object'
      || value === null
      || !('version' in value)
      || !('status' in value)
      || !('at' in value)
    ) {
      return null;
    }
    const record = value as Partial<TourStorageRecord>;
    if (
      record.version !== TOUR_STORAGE_VERSION
      || (record.status !== 'completed' && record.status !== 'dismissed')
      || typeof record.at !== 'string'
      || Number.isNaN(Date.parse(record.at))
    ) {
      return null;
    }
    return record as TourStorageRecord;
  } catch {
    return null;
  }
}

export function writeTourStatus(
  status: StoredTourStatus,
  storage?: StorageLike | null,
  key = TOUR_STORAGE_KEY,
): void {
  try {
    getStorage(storage)?.setItem(key, JSON.stringify({
      version: TOUR_STORAGE_VERSION,
      status,
      at: new Date().toISOString(),
    } satisfies TourStorageRecord));
  } catch {
    return;
  }
}
