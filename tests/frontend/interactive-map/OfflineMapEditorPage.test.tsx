// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OfflineMapEditorPage } from '@/pages/OfflineMapEditorPage';
import {
  createLocalPersonalMapMode,
  createEmptyLocalPersonalMap,
  writeLocalPersonalMapCollection,
} from '@/lib/localPersonalMapStore';
import { deletePlayerImages } from '@/lib/playerImageStore';
import type { PersonalMapData } from '@/lib/personalMapApi';

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock('@/lib/playerImageStore', () => ({
  deletePlayerImages: vi.fn().mockResolvedValue(undefined),
  readPlayerImage: vi.fn().mockResolvedValue(null),
  savePlayerImage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('@/components/interactive-map/PersonalMapPageHeader', () => ({
  PersonalMapPageHeader: ({
    onCreateMap,
    onDeleteMap,
  }: {
    onCreateMap?: () => void;
    onDeleteMap?: (onProgress: (step: string) => void) => Promise<void>;
  }) =>
    React.createElement(
      React.Fragment,
      null,
      React.createElement('button', { type: 'button', onClick: onCreateMap }, 'Create map'),
      React.createElement(
        'button',
        {
          type: 'button',
          'data-testid': 'delete-map',
          onClick: () => { void onDeleteMap?.(() => {}); },
        },
        'Delete map',
      ),
    ),
}));

vi.mock('@/components/interactive-map/InteractiveMapEditor', () => ({
  InteractiveMapEditor: ({
    personalMap,
    onDeletePersonalAlliance,
    showMapModes,
    canManageModes,
  }: {
    personalMap: PersonalMapData;
    onDeletePersonalAlliance?: (allianceId: string) => Promise<void>;
    showMapModes?: boolean;
    canManageModes?: boolean;
  }) =>
    React.createElement(
      React.Fragment,
      null,
      React.createElement(
        'div',
        { 'data-testid': 'map-mode-names' },
        personalMap.modes.map(({ name }) => name).join('|'),
      ),
      React.createElement(
        'div',
        { 'data-testid': 'map-mode-controls' },
        `${String(showMapModes)}|${String(canManageModes)}`,
      ),
      React.createElement(
        'div',
        { 'data-testid': 'initial-mode-assignments' },
        JSON.stringify(personalMap.modes[0].assignments),
      ),
      React.createElement(
        'div',
        { 'data-testid': 'current-player-count' },
        String(personalMap.alliances.length),
      ),
      onDeletePersonalAlliance && React.createElement(
        'button',
        {
          type: 'button',
          'data-testid': 'delete-player',
          onClick: () => { void onDeletePersonalAlliance('player-1'); },
        },
        'Delete player',
      ),
    ),
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe('offline map creation', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    window.localStorage.clear();
    vi.clearAllMocks();
    root = null;
    container = null;
  });

  it('deletes only player images unused by the remaining Canyon maps', async () => {
    const mapKey = 'test.canyon-clash-map-delete';
    const mapToDelete = createEmptyLocalPersonalMap();
    mapToDelete.alliances = [
      { id: 'shared-player', tag: 'P001', name: 'Shared Player', color: '#718096' },
      { id: 'orphan-player', tag: 'P002', name: 'Orphan Player', color: '#718096' },
    ];
    const remainingMap = createEmptyLocalPersonalMap();
    remainingMap.alliances = [{
      id: 'shared-player',
      tag: 'P001',
      name: 'Shared Player',
      color: '#718096',
    }];
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-to-delete',
      maps: [
        { id: 'map-to-delete', map: mapToDelete },
        { id: 'remaining-map', map: remainingMap },
      ],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          playerCentric
          allowMultipleMaps
        />,
      );
    });

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('[data-testid="delete-map"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(deletePlayerImages).toHaveBeenCalledWith(['orphan-player']);
    const savedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { maps: Array<{ id: string }> };
    expect(savedCollection.maps.map(({ id }) => id)).toEqual(['remaining-map']);
  });

  it('creates a replacement map before deleting the last map', async () => {
    const mapKey = 'test.canyon-clash-last-map-delete';
    const mapToDelete = createEmptyLocalPersonalMap();
    mapToDelete.mapName = 'Last map';
    mapToDelete.alliances = [{
      id: 'last-map-player',
      tag: 'P001',
      name: 'Last Map Player',
      color: '#718096',
    }];
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-to-delete',
      maps: [{ id: 'map-to-delete', map: mapToDelete }],
    }, `${mapKey}.collection.v1`);
    const onMapCollectionChange = vi.fn();

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          playerCentric
          allowMultipleMaps
          onMapCollectionChange={onMapCollectionChange}
        />,
      );
    });

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('[data-testid="delete-map"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    const createdCollection = onMapCollectionChange.mock.calls[0][0] as {
      maps: Array<{ id: string; map: PersonalMapData }>;
    };
    const deletedCollection = onMapCollectionChange.mock.calls[1][0] as {
      selectedMapId: string;
      maps: Array<{ id: string }>;
    };
    expect(onMapCollectionChange.mock.calls.map(([, action]) => action))
      .toEqual(['create', 'delete']);
    expect(createdCollection.maps.map(({ id }) => id)).toContain('map-to-delete');
    expect(createdCollection.maps).toHaveLength(2);
    const replacementMap = createdCollection.maps.find(({ id }) => id !== 'map-to-delete')?.map;
    expect(replacementMap?.alliances).toEqual([]);
    expect(deletedCollection.maps.map(({ id }) => id)).toEqual(
      createdCollection.maps
        .map(({ id }) => id)
        .filter((id) => id !== 'map-to-delete'),
    );
    expect(deletedCollection.selectedMapId).toBe(deletedCollection.maps[0].id);
    const savedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { selectedMapId: string; maps: Array<{ id: string }> };
    expect(savedCollection.maps).toHaveLength(1);
    expect(savedCollection.maps[0].id).toBe(savedCollection.selectedMapId);
    expect(savedCollection.maps[0].id).not.toBe('map-to-delete');
    expect(deletePlayerImages).toHaveBeenCalledWith(['last-map-player']);
    expect(container?.querySelector('[data-testid="current-player-count"]')?.textContent)
      .toBe('0');
  });

  it('creates a player-centric map without copying players from the current map', async () => {
    const mapKey = 'test.canyon-clash';
    const firstMap = {
      ...createEmptyLocalPersonalMap(),
      mapName: 'Canyon Clash',
      alliances: [{
        id: 'player-1',
        tag: 'P001',
        name: 'Player One',
        color: '#718096',
      }],
    };
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-1',
      maps: [{ id: 'map-1', map: firstMap }],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          playerCentric
          allowMultipleMaps
        />,
      );
    });

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="current-player-count"]')?.textContent).toBe('0');
    const savedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { maps: Array<{ id: string; map: PersonalMapData }> };
    expect(savedCollection.maps.find(({ id }) => id === 'map-1')?.map.alliances)
      .toEqual(firstMap.alliances);
    expect(savedCollection.maps.find(({ id }) => id !== 'map-1')?.map.alliances).toEqual([]);
  });

  it('deletes a player and its map assignments from the offline collection', async () => {
    const mapKey = 'test.canyon-clash-delete';
    const map = createEmptyLocalPersonalMap();
    map.alliances = [{
      id: 'player-1',
      tag: 'P001',
      name: 'Player One',
      color: '#718096',
    }];
    map.modes[0].assignments = [{ regionId: 'region-001', allianceId: 'player-1' }];
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-1',
      maps: [{ id: 'map-1', map }],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          playerCentric
        />,
      );
    });

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('[data-testid="delete-player"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="current-player-count"]')?.textContent).toBe('0');
    const savedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { maps: Array<{ map: PersonalMapData }> };
    expect(savedCollection.maps[0].map.alliances).toEqual([]);
    expect(savedCollection.maps[0].map.modes[0].assignments).toEqual([]);
  });

  it('adds preset stages to existing and newly created maps without replacing assignments', async () => {
    const mapKey = 'test.canyon-clash-stages';
    const map = createEmptyLocalPersonalMap();
    map.modes[0].assignments = [{ regionId: 'region-a', allianceId: 'player-1' }];
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-1',
      maps: [{ id: 'map-1', map }],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          showMapModes
          canManageModes={false}
          presetModes={[
            { name: 'Minute 5', patternId: 'pattern-02' },
            { name: 'Minute 10', patternId: 'pattern-03' },
            { name: 'Minute 15', patternId: 'pattern-04' },
            { name: 'Minute 20', patternId: 'pattern-06' },
            { name: 'Minute 25', patternId: 'pattern-07' },
          ]}
        />,
      );
    });

    expect(container.querySelector('[data-testid="map-mode-names"]')?.textContent)
      .toBe('Initial|Minute 5|Minute 10|Minute 15|Minute 20|Minute 25|Final');
    expect(container.querySelector('[data-testid="map-mode-controls"]')?.textContent)
      .toBe('true|false');
    expect(container.querySelector('[data-testid="initial-mode-assignments"]')?.textContent)
      .toBe('[{"regionId":"region-a","allianceId":"player-1"}]');

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('button')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="map-mode-names"]')?.textContent)
      .toBe('Initial|Minute 5|Minute 10|Minute 15|Minute 20|Minute 25|Final');
  });

  it('repairs duplicate preset mode orders from previously saved Canyon maps', async () => {
    const mapKey = 'test.canyon-clash-order-migration';
    const presetModes = [
      { name: 'Minute 5', patternId: 'pattern-02' as const },
      { name: 'Minute 10', patternId: 'pattern-03' as const },
      { name: 'Minute 15', patternId: 'pattern-04' as const },
      { name: 'Minute 20', patternId: 'pattern-06' as const },
      { name: 'Minute 25', patternId: 'pattern-07' as const },
    ];
    let map = createEmptyLocalPersonalMap();
    map.modes[0].assignments = [{ regionId: 'region-a', allianceId: 'player-1' }];
    for (const preset of presetModes) {
      map = createLocalPersonalMapMode(map, {
        ...preset,
        startDate: null,
        endDate: null,
      }).map;
    }
    const initialMode = map.modes.find(({ kind }) => kind === 'initial');
    const finalMode = map.modes.find(({ kind }) => kind === 'final');
    const customModes = map.modes.filter(({ kind }) => kind === 'custom');
    if (!initialMode || !finalMode) throw new Error('The test map is missing built-in modes.');
    map.modes = [
      { ...initialMode, order: 0 },
      ...customModes.map((mode, order) => ({ ...mode, order })),
      { ...finalMode, order: 1 },
    ];
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-1',
      maps: [{ id: 'map-1', map }],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          presetModes={presetModes}
        />,
      );
    });

    expect(container.querySelector('[data-testid="map-mode-names"]')?.textContent)
      .toBe('Initial|Minute 5|Minute 10|Minute 15|Minute 20|Minute 25|Final');
    const storedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { maps: Array<{ map: PersonalMapData }> };
    expect(storedCollection.maps[0].map.modes.map(({ order }) => order))
      .toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(storedCollection.maps[0].map.modes[0].assignments)
      .toEqual([{ regionId: 'region-a', allianceId: 'player-1' }]);
  });

  it('removes a player and its assignments from the saved offline map', async () => {
    const mapKey = 'test.canyon-clash-delete';
    const map = {
      ...createEmptyLocalPersonalMap(),
      mapName: 'Canyon Clash',
      alliances: [{
        id: 'player-1',
        tag: 'P001',
        name: 'Player One',
        color: '#718096',
      }],
      modes: createEmptyLocalPersonalMap().modes.map((mode, index) => (
        index === 0
          ? {
            ...mode,
            assignments: [{ regionId: 'region-a', allianceId: 'player-1' }],
          }
          : mode
      )),
    };
    writeLocalPersonalMapCollection({
      selectedMapId: 'map-1',
      maps: [{ id: 'map-1', map }],
    }, `${mapKey}.collection.v1`);

    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    await act(async () => {
      root?.render(
        <OfflineMapEditorPage
          mapKey={mapKey}
          mapName="Canyon Clash"
          mapDefinition={{
            version: 1,
            mapWidth: 100,
            mapHeight: 100,
            alliances: [],
            regions: [],
            cities: [],
          }}
          playerCentric
          allowMultipleMaps
        />,
      );
    });

    await act(async () => {
      container?.querySelector<HTMLButtonElement>('[data-testid="delete-player"]')?.click();
      await new Promise((resolve) => setTimeout(resolve, 0));
    });

    expect(container.querySelector('[data-testid="current-player-count"]')?.textContent).toBe('0');
    const savedCollection = JSON.parse(
      window.localStorage.getItem(`${mapKey}.collection.v1`) ?? 'null',
    ) as { maps: Array<{ id: string; map: PersonalMapData }> };
    const savedMap = savedCollection.maps.find(({ id }) => id === 'map-1')?.map;
    expect(savedMap?.alliances).toEqual([]);
    expect(savedMap?.modes[0].assignments).toEqual([]);
  });
});
