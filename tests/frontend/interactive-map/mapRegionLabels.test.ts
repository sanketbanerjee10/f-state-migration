import { describe, expect, it } from 'vitest';
import type { Region } from '../../../src/lib/interactiveMapData';
import {
  getAllianceGroupBoundarySegments,
  getRegionAdjacencies,
  groupAdjacentAllianceRegions,
} from '../../../src/lib/mapRegionLabels';

function rectangleRegion(id: string, left: number, right: number): Region {
  return {
    id,
    name: id,
    points: [
      { x: left, y: 0 },
      { x: right, y: 0 },
      { x: right, y: 10 },
      { x: left, y: 10 },
    ],
    allianceId: null,
  };
}

describe('adjacent alliance region labels', () => {
  it('returns exposed perimeter edges without shared internal edges', () => {
    const regions = [
      rectangleRegion('west', 0, 10),
      rectangleRegion('east', 10, 20),
      rectangleRegion('other', 20, 30),
    ];
    const boundaries = getAllianceGroupBoundarySegments(
      regions,
      getRegionAdjacencies(regions),
      ['west', 'east'],
    );

    expect(boundaries).toHaveLength(6);
    expect(boundaries.some(({ start, end }) => start.x === 10 && end.x === 10)).toBe(false);
    expect(boundaries.some(({ start, end }) => start.x === 20 && end.x === 20)).toBe(true);
  });

  it('omits a shared edge when adjacent regions split it into smaller segments', () => {
    const regions = [
      rectangleRegion('west', 0, 10),
      {
        ...rectangleRegion('east-top', 10, 20),
        points: [
          { x: 10, y: 0 },
          { x: 20, y: 0 },
          { x: 20, y: 5 },
          { x: 10, y: 5 },
        ],
      },
      {
        ...rectangleRegion('east-bottom', 10, 20),
        points: [
          { x: 10, y: 5 },
          { x: 20, y: 5 },
          { x: 20, y: 10 },
          { x: 10, y: 10 },
        ],
      },
    ];
    const boundaries = getAllianceGroupBoundarySegments(
      regions,
      getRegionAdjacencies(regions),
      ['west', 'east-top', 'east-bottom'],
    );

    expect(boundaries.some(({ start, end }) => start.x === 10 && end.x === 10)).toBe(false);
  });

  it('groups touching regions assigned to the same alliance and centers the label across them', () => {
    const regions = [
      rectangleRegion('west', 0, 10),
      rectangleRegion('east', 10, 20),
    ];
    const groups = groupAdjacentAllianceRegions(
      regions,
      getRegionAdjacencies(regions),
      new Map([
        ['west', ['ALLY']],
        ['east', ['ALLY']],
      ]),
    );

    expect(groups).toEqual([{
      regionIds: ['west', 'east'],
      allianceTags: ['ALLY'],
      center: { x: 10, y: 5 },
    }]);
  });

  it('keeps regions with different assignments as separate labels', () => {
    const regions = [
      rectangleRegion('west', 0, 10),
      rectangleRegion('east', 10, 20),
    ];
    const groups = groupAdjacentAllianceRegions(
      regions,
      getRegionAdjacencies(regions),
      new Map([
        ['west', ['ALLY-A']],
        ['east', ['ALLY-B']],
      ]),
    );

    expect(groups.map(({ regionIds, allianceTags }) => ({ regionIds, allianceTags }))).toEqual([
      { regionIds: ['west'], allianceTags: ['ALLY-A'] },
      { regionIds: ['east'], allianceTags: ['ALLY-B'] },
    ]);
  });

  it('keeps the label center inside assigned regions when their combined shape is concave', () => {
    const regions = [
      {
        ...rectangleRegion('left', 0, 10),
        points: [
          { x: 0, y: 0 },
          { x: 10, y: 0 },
          { x: 10, y: 30 },
          { x: 0, y: 30 },
        ],
      },
      {
        ...rectangleRegion('top', 10, 30),
        points: [
          { x: 10, y: 0 },
          { x: 30, y: 0 },
          { x: 30, y: 10 },
          { x: 10, y: 10 },
        ],
      },
      {
        ...rectangleRegion('bottom', 10, 30),
        points: [
          { x: 10, y: 20 },
          { x: 30, y: 20 },
          { x: 30, y: 30 },
          { x: 10, y: 30 },
        ],
      },
    ];
    const [group] = groupAdjacentAllianceRegions(
      regions,
      getRegionAdjacencies(regions),
      new Map(regions.map(({ id }) => [id, ['ALLY']])),
    );

    expect(group.regionIds).toHaveLength(3);
    expect(group.center.x < 10 || group.center.y < 10 || group.center.y > 20).toBe(true);
  });
});