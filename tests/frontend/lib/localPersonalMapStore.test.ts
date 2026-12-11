import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearLocalPersonalMap,
  createEmptyLocalPersonalMap,
  hasLocalPersonalMapData,
  readLocalPersonalMap,
  updateLocalAssignmentStage,
  writeLocalPersonalMap,
} from '@/lib/localPersonalMapStore';

class MemoryStorage implements Storage {
  private readonly values = new Map<string, string>();
  get length() { return this.values.size; }
  clear() { this.values.clear(); }
  getItem(key: string) { return this.values.get(key) ?? null; }
  key(index: number) { return [...this.values.keys()][index] ?? null; }
  removeItem(key: string) { this.values.delete(key); }
  setItem(key: string, value: string) { this.values.set(key, String(value)); }
}

afterEach(() => vi.unstubAllGlobals());

describe('local personal map storage', () => {
  it('distinguishes an empty draft from a map with saved data', () => {
    const emptyMap = createEmptyLocalPersonalMap();

    expect(hasLocalPersonalMapData(emptyMap)).toBe(false);
    expect(hasLocalPersonalMapData({
      ...emptyMap,
      initialAssignments: [{ regionId: 'region-001', allianceId: 'local-a' }],
    })).toBe(true);
  });

  it('round-trips both assignment stages and can clear the local draft', () => {
    vi.stubGlobal('window', { localStorage: new MemoryStorage() });
    const map = {
      ...createEmptyLocalPersonalMap(),
      alliances: [{ id: 'local-a', tag: 'NORTH', name: 'North', color: '#123456' }],
      initialAssignments: [{ regionId: 'region-001', allianceId: 'local-a' }],
    };

    writeLocalPersonalMap(map);
    expect(readLocalPersonalMap()).toEqual(map);
    expect(updateLocalAssignmentStage(map, 'final', [
      { regionId: 'region-002', allianceId: 'local-a' },
    ]).finalAssignments).toEqual([{ regionId: 'region-002', allianceId: 'local-a' }]);

    clearLocalPersonalMap();
    expect(readLocalPersonalMap()).toEqual(createEmptyLocalPersonalMap());
  });

  it('rejects malformed saved drafts rather than replacing them silently', () => {
    const storage = new MemoryStorage();
    storage.setItem('state565.personalMapDraft.v1', '{');
    vi.stubGlobal('window', { localStorage: storage });

    expect(() => readLocalPersonalMap()).toThrow('saved map on this device is invalid');
  });
});
