import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  clearLocalPersonalMap,
  createLocalPersonalMapMode,
  createEmptyLocalPersonalMap,
  deleteLocalPersonalMapMode,
  hasLocalPersonalMapData,
  readLocalPersonalMap,
  reorderLocalPersonalMapModes,
  updateLocalAssignmentStage,
  updateLocalPersonalMapMode,
  writeLocalPersonalMap,
} from '@/lib/localPersonalMapStore';
import type { PersonalMapModePatternId } from '@/lib/personalMapApi';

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

    expect(emptyMap.modes.find(({ kind }) => kind === 'initial')?.patternId).toBe('pattern-05');
    expect(emptyMap.modes.find(({ kind }) => kind === 'final')?.patternId).toBe('pattern-01');
    expect(hasLocalPersonalMapData(emptyMap)).toBe(false);
    expect(hasLocalPersonalMapData({
      ...emptyMap,
      modes: [...emptyMap.modes, {
        ...emptyMap.modes[1]!,
        id: 'custom-mode',
        kind: 'custom' as const,
        name: 'Spring',
        order: 2,
      }],
    })).toBe(true);
    expect(hasLocalPersonalMapData({
      ...emptyMap,
      modes: emptyMap.modes.map((mode) => mode.kind === 'initial'
        ? { ...mode, assignments: [{ regionId: 'region-001', allianceId: 'local-a' }] }
        : mode),
    })).toBe(true);
  });

  it('round-trips both assignment stages and can clear the local draft', () => {
    vi.stubGlobal('window', { localStorage: new MemoryStorage() });
    const emptyMap = createEmptyLocalPersonalMap();
    const customMode = {
      ...emptyMap.modes[1],
      id: 'custom-mode',
      kind: 'custom' as const,
      name: 'Spring',
      patternId: 'pattern-03' as const,
      startDate: '2027-03-01',
      endDate: '2027-03-31',
      order: 2,
      assignments: [{ regionId: 'region-003', allianceId: 'local-a' }],
    };
    const map = {
      ...emptyMap,
      alliances: [{ id: 'local-a', tag: 'NORTH', name: 'North', color: '#123456' }],
      modes: [
        ...emptyMap.modes.map((mode) => mode.kind === 'initial'
          ? { ...mode, assignments: [{ regionId: 'region-001', allianceId: 'local-a' }] }
          : mode),
        customMode,
      ],
    };

    writeLocalPersonalMap(map);
    expect(readLocalPersonalMap()).toEqual(map);
    const updatedMap = updateLocalAssignmentStage(map, 'final', [
      { regionId: 'region-002', allianceId: 'local-a' },
    ]);
    expect(updatedMap.modes.find(({ kind }) => kind === 'final')?.assignments)
      .toEqual([{ regionId: 'region-002', allianceId: 'local-a' }]);
    expect(updatedMap.modes.find(({ kind }) => kind === 'initial')?.assignments)
      .toEqual([{ regionId: 'region-001', allianceId: 'local-a' }]);
    expect(updatedMap.modes.find(({ kind }) => kind === 'custom')).toEqual(customMode);

    clearLocalPersonalMap();
    expect(readLocalPersonalMap()).toMatchObject({
      exists: true,
      alliances: [],
      modes: [
        { kind: 'initial', assignments: [] },
        { kind: 'final', assignments: [] },
      ],
    });
  });

  it('rejects malformed saved drafts rather than replacing them silently', () => {
    const storage = new MemoryStorage();
    storage.setItem('state565.personalMapDraft.v1', '{');
    vi.stubGlobal('window', { localStorage: storage });

    expect(() => readLocalPersonalMap()).toThrow('saved map on this device is invalid');
  });

  it('creates, updates, reorders, and deletes custom modes within the saved-mode rules', () => {
    let id = 0;
    vi.stubGlobal('crypto', { randomUUID: () => `mode-${++id}` });
    let map = createEmptyLocalPersonalMap();
    const newMode = createLocalPersonalMapMode(map, {
      name: 'Spring',
      patternId: 'pattern-03',
      startDate: '2027-03-01',
      endDate: '2027-03-31',
    });
    map = newMode.map;
    expect(newMode.mode).toMatchObject({
      kind: 'custom',
      name: 'Spring',
      patternId: 'pattern-03',
      assignments: [],
      assignmentsVersion: 0,
    });

    const updated = updateLocalPersonalMapMode(map, newMode.mode.id, {
      name: 'Spring II',
      patternId: 'pattern-04',
      startDate: null,
      endDate: null,
    });
    map = updated.map;
    expect(updated.mode).toMatchObject({
      name: 'Spring II',
      patternId: 'pattern-04',
      startDate: null,
      endDate: null,
    });
    expect(() => updateLocalPersonalMapMode(map, newMode.mode.id, {
      name: 'Final',
      patternId: 'pattern-06',
      startDate: null,
      endDate: null,
    })).toThrow('unique name');
    const anotherMode = createLocalPersonalMapMode(map, {
      name: 'Winter',
      patternId: 'pattern-06',
      startDate: null,
      endDate: null,
    });
    expect(() => updateLocalPersonalMapMode(anotherMode.map, newMode.mode.id, {
      name: 'Winter',
      patternId: 'pattern-07',
      startDate: null,
      endDate: null,
    })).toThrow('unique name');
    expect(() => updateLocalPersonalMapMode(map, newMode.mode.id, {
      name: 'Winter',
      patternId: 'pattern-05',
      startDate: null,
      endDate: null,
    })).toThrow('different pattern');
    expect(() => createLocalPersonalMapMode(map, {
      name: 'Winter',
      patternId: 'pattern-06',
      startDate: '2027-04-02',
      endDate: '2027-04-01',
    })).toThrow('end date');
    expect(() => createLocalPersonalMapMode(map, {
      name: 'Both',
      patternId: 'pattern-06',
      startDate: null,
      endDate: null,
    })).toThrow('reserved');
    const renamedInitial = updateLocalPersonalMapMode(map, map.modes[0].id, {
      name: 'Opening',
      patternId: 'pattern-02',
      startDate: null,
      endDate: null,
    });
    const finalMode = renamedInitial.map.modes.find(({ kind }) => kind === 'final')!;
    const renamedFinal = updateLocalPersonalMapMode(renamedInitial.map, finalMode.id, {
      name: 'Closing',
      patternId: 'pattern-03',
      startDate: null,
      endDate: null,
    });
    expect(renamedInitial.mode.name).toBe('Opening');
    expect(renamedFinal.mode.name).toBe('Closing');
    expect(createLocalPersonalMapMode(renamedFinal.map, {
      name: 'Initial',
      patternId: 'pattern-05',
      startDate: null,
      endDate: null,
    }).mode.name).toBe('Initial');

    const reordered = reorderLocalPersonalMapModes(map, [
      newMode.mode.id,
      ...map.modes.filter((mode) => mode.id !== newMode.mode.id).map((mode) => mode.id),
    ]);
    expect(reordered.modes[0].id).toBe(newMode.mode.id);
    expect(reordered.modes.map(({ order }) => order)).toEqual([0, 1, 2]);

    expect(() => deleteLocalPersonalMapMode(map, map.modes[0].id)).toThrow('cannot be deleted');
    const deleted = deleteLocalPersonalMapMode(map, newMode.mode.id);
    expect(deleted.modes.map(({ kind }) => kind)).toEqual(['initial', 'final']);
  });

  it('allows at most ten modes and requires every pattern to be distinct', () => {
    let id = 0;
    vi.stubGlobal('crypto', { randomUUID: () => `mode-${++id}` });
    let map = createEmptyLocalPersonalMap();
    const patterns = [
      'pattern-02', 'pattern-03', 'pattern-04', 'pattern-06',
      'pattern-07', 'pattern-08', 'pattern-09', 'pattern-10',
    ] as const satisfies readonly PersonalMapModePatternId[];
    patterns.forEach((patternId, index) => {
      map = createLocalPersonalMapMode(map, {
        name: `Custom ${index + 1}`,
        patternId,
        startDate: null,
        endDate: null,
      }).map;
    });
    expect(map.modes).toHaveLength(10);
    expect(() => createLocalPersonalMapMode(map, {
      name: 'Eleventh',
      patternId: 'pattern-03',
      startDate: null,
      endDate: null,
    })).toThrow('at most 10');
  });
});
