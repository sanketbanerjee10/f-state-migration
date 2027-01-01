// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SelectedRegionPanel } from '@/components/interactive-map/InteractiveMapRegionPanels';

(globalThis as typeof globalThis & { React?: typeof React }).React = React;
(globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean })
  .IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, options?: { defaultValue?: string }) =>
      (key.endsWith('.waterRefinery.buffsGranted')
        || key.endsWith('.energyCell.buffsGranted')
        || key.endsWith('.note'))
        ? options?.defaultValue ?? key
        : key,
  }),
}));

describe('selected region panel', () => {
  let root: Root | null = null;
  let container: HTMLDivElement | null = null;

  afterEach(() => {
    if (root) act(() => root?.unmount());
    container?.remove();
    root = null;
    container = null;
  });

  it('can hide selected city coordinates without hiding region assignment details', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Energy Tower"
          city={{ id: 'energy', name: 'Energy Tower', type: 'energy-tower', x: 120, y: 240, width: 110, height: 110, allianceId: null }}
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName="VIES"
          showCityCoordinates={false}
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('[data-testid="map-selected-city-coordinates"]')).toBeNull();
    expect(container.textContent).toContain('VIES');
  });

  it('shows objective details in place of city-map assignment details', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Military 1"
          city={{ id: 'military', name: 'Military 1', type: 'command-tent', x: 120, y: 240, width: 110, height: 110, allianceId: null }}
          objectiveDetails="militaryBase"
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName="VIES"
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('h2')?.textContent)
      .toBe('canyonClashMap.structureDetails.objectives.militaryBase.name');
    expect(container.textContent).not.toContain('Structure / Objective');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.openTime');
    expect(container.textContent)
      .not.toContain('canyonClashMap.structureDetails.spawnTime');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.militaryBase.buffsGranted');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.militaryBase.firstCapturePoints');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.militaryBase.sustainedPoints');
    expect(container.textContent).toContain('canyonClashMap.structureDetails.firstCapture');
    expect(container.textContent).toContain('canyonClashMap.structureDetails.pointsPerMinute');
    expect(container.querySelectorAll('.map-selected-region-point-card')).toHaveLength(2);
    expect(container.textContent).not.toContain('VIES');
  });

  it('omits the buffs section when a structure has no buff', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Water 1"
          objectiveDetails="waterRefinery"
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName=""
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('h2')?.textContent)
      .toBe('canyonClashMap.structureDetails.objectives.waterRefinery.name');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.waterRefinery.firstCapturePoints');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.waterRefinery.sustainedPoints');
    expect(container.textContent)
      .not.toContain('canyonClashMap.structureDetails.objectives.waterRefinery.buffsGranted');
  });

  it('shows the Energy Cell return reward as a single point award', () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Energy Tower"
          city={{ id: 'energy', name: 'Energy Tower', type: 'power-furnace', x: 550, y: 539, width: 150, height: 150, allianceId: null }}
          objectiveDetails="energyCell"
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName=""
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.querySelector('h2')?.textContent)
      .toBe('canyonClashMap.structureDetails.objectives.energyCell.name');
    expect(container.querySelector('.map-selected-region-objective-note')).toBeNull();
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.openTime');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.energyCell.returnLabel');
    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.objectives.energyCell.returnPoints');
    expect(container.querySelectorAll('.map-selected-region-point-card')).toHaveLength(1);
    expect(container.textContent).not.toContain('Buffs Granted');
  });

  it.each([
    'canyonCaptainMinute5',
    'canyonCaptainMinute15',
    'canyonCaptainMinute25',
  ] as const)('shows selected boss event details for %s', (objective) => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);

    act(() => {
      root?.render(
        <SelectedRegionPanel
          regionName="Boss"
          objectiveDetails={objective}
          viewingAllianceTag={null}
          mapMode="final"
          initialAllianceName=""
          finalAllianceName=""
          currentAllianceName=""
          onClose={vi.fn()}
        />,
      );
    });

    expect(container.textContent)
      .toContain('canyonClashMap.structureDetails.spawnTime');
    expect(container.textContent)
      .not.toContain('canyonClashMap.structureDetails.openTime');
    expect(container.textContent)
      .toContain(`canyonClashMap.structureDetails.objectives.${objective}.buffsGranted`);
    expect(container.textContent).not.toContain('canyonClashMap.structureDetails.points');
  });
});
