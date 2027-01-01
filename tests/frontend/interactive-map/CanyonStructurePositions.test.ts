// @vitest-environment jsdom

import { beforeEach, describe, expect, it } from 'vitest';
import {
  applyCanyonStructurePositions,
  CANYON_STRUCTURE_POSITIONS_STORAGE_KEY,
  getCanyonStructureModePositionsStorageKey,
  getCanyonStructurePositionsStorageKey,
  readCanyonStructureModePositions,
  readCanyonStructurePositions,
  resolveCanyonStructurePositions,
  saveCanyonStructureModePositions,
  saveCanyonStructurePosition,
  saveCanyonStructurePositionExport,
} from '@/lib/canyonStructurePositions';
import { parseMapData } from '@/lib/interactiveMapData';
import canyonClashMapJson from '@/lib/maps/canyon-clash-map.json';

const map = parseMapData({
  ...canyonClashMapJson,
  alliances: [],
  cities: canyonClashMapJson.cities.map((city) => ({ ...city, allianceId: null })),
}, 'generic');

describe('Canyon Clash structure positions', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('restores saved positions over the bundled map defaults', () => {
    localStorage.setItem(
      getCanyonStructurePositionsStorageKey('map-one'),
      JSON.stringify({ 'city-002': { x: 123, y: 456 } }),
    );

    const positions = readCanyonStructurePositions('map-one');
    const restoredMap = applyCanyonStructurePositions(map, positions);

    expect(restoredMap.cities.find(({ id }) => id === 'city-002')).toMatchObject({
      x: 123,
      y: 456,
    });
    expect(restoredMap.cities.find(({ id }) => id === 'city-003')).toMatchObject({
      x: 1010.5,
      y: 995,
    });
  });

  it('keeps positions separate between offline maps', () => {
    saveCanyonStructurePosition('map-one', {}, 'city-002', { x: 140, y: 220 });

    expect(readCanyonStructurePositions('map-one')).toEqual({
      'city-002': { x: 140, y: 220 },
    });
    expect(readCanyonStructurePositions('map-two')).toEqual({});
  });

  it('rejects malformed saved position data', () => {
    localStorage.setItem(getCanyonStructurePositionsStorageKey('map-one'), '{bad json');

    expect(() => readCanyonStructurePositions('map-one')).toThrow(
      'Saved Canyon Clash structure positions are invalid.',
    );
  });

  it('migrates the previous shared layout only into the first map that loads it', () => {
    localStorage.setItem(
      CANYON_STRUCTURE_POSITIONS_STORAGE_KEY,
      JSON.stringify({ 'city-002': { x: 321, y: 654 } }),
    );

    expect(readCanyonStructurePositions('map-one')).toEqual({
      'city-002': { x: 321, y: 654 },
    });
    expect(readCanyonStructurePositions('map-two')).toEqual({});
    expect(localStorage.getItem(CANYON_STRUCTURE_POSITIONS_STORAGE_KEY)).toBeNull();
  });

  it('retains saved positions for dynamically created player structures', () => {
    saveCanyonStructurePosition(
      'map-one',
      {},
      'player-structure-player-1',
      { x: 275, y: 840 },
    );

    expect(readCanyonStructurePositions('map-one')).toEqual({
      'player-structure-player-1': { x: 275, y: 840 },
    });
  });

  it('restores imported default and per-mode structure positions', () => {
    const positionExport = {
      defaultPositions: { 'city-002': { x: 100, y: 200 } },
      modePositions: {
        'minute-5': {
          edited: true as const,
          positions: { 'city-002': { x: 150, y: 250 } },
        },
        'minute-10': {
          edited: true as const,
          positions: { 'city-002': { x: 180, y: 280 } },
        },
      },
    };

    saveCanyonStructurePositionExport('imported-map', positionExport);

    expect(readCanyonStructurePositions('imported-map')).toEqual(positionExport.defaultPositions);
    expect(readCanyonStructureModePositions('imported-map')).toEqual(positionExport.modePositions);
  });

  it('inherits unedited mode positions and isolates edited mode snapshots', () => {
    const modes = [
      { id: 'initial', kind: 'initial' as const, name: 'Initial', patternId: 'pattern-01' as const, startDate: null, endDate: null, order: 0 },
      { id: 'minute-5', kind: 'custom' as const, name: 'Minute 5', patternId: 'pattern-02' as const, startDate: null, endDate: null, order: 0 },
      { id: 'minute-10', kind: 'custom' as const, name: 'Minute 10', patternId: 'pattern-03' as const, startDate: null, endDate: null, order: 1 },
    ];
    const defaults = { 'city-002': { x: 100, y: 200 } };
    const firstEdit = { 'city-002': { x: 150, y: 250 } };
    const secondEdit = { 'city-002': { x: 180, y: 280 } };
    const modePositions = saveCanyonStructureModePositions(
      'map-one',
      {},
      'minute-5',
      firstEdit,
    );

    expect(resolveCanyonStructurePositions(modes, 'initial', defaults, modePositions)).toEqual(defaults);
    expect(resolveCanyonStructurePositions(modes, 'minute-5', defaults, modePositions)).toEqual(firstEdit);
    expect(resolveCanyonStructurePositions(modes, 'minute-10', defaults, modePositions)).toEqual(firstEdit);

    saveCanyonStructureModePositions('map-one', modePositions, 'minute-10', secondEdit);
    const storedModePositions = readCanyonStructureModePositions('map-one');
    expect(storedModePositions['minute-5']).toEqual({ edited: true, positions: firstEdit });
    expect(storedModePositions['minute-10']).toEqual({ edited: true, positions: secondEdit });
    expect(localStorage.getItem(getCanyonStructureModePositionsStorageKey('map-one'))).not.toBeNull();
    expect(resolveCanyonStructurePositions(modes, 'minute-10', defaults, storedModePositions)).toEqual(secondEdit);
  });

  it('adds newly placed structures to modes with older saved position snapshots', () => {
    const modes = [
      { id: 'initial', kind: 'initial' as const, name: 'Initial', patternId: 'pattern-01' as const, startDate: null, endDate: null, order: 0 },
      { id: 'minute-5', kind: 'custom' as const, name: 'Minute 5', patternId: 'pattern-02' as const, startDate: null, endDate: null, order: 0 },
    ];
    const defaults = {
      'city-002': { x: 100, y: 200 },
      'canyon-beacon-A': { x: 540, y: 416 },
    };
    const modePositions = {
      'minute-5': { edited: true as const, positions: { 'city-002': { x: 150, y: 250 } } },
    };

    expect(resolveCanyonStructurePositions(modes, 'minute-5', defaults, modePositions)).toEqual({
      'city-002': { x: 150, y: 250 },
      'canyon-beacon-A': { x: 540, y: 416 },
    });
  });
});
