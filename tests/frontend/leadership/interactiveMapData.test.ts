import { describe, expect, it } from 'vitest';
import {
  createInitialMap,
  parseMapData,
  validateMapData,
} from '../../../src/lib/interactiveMapData';

describe('interactive map data', () => {
  it('uses and validates alliance-map.json as the default', () => {
    const data = createInitialMap();

    expect(data.mapWidth).toBe(1000);
    expect(data.mapHeight).toBe(1000);
    expect(data.cities).toHaveLength(97);
    expect(data.regions).toHaveLength(87);
    expect(data.alliances.every((alliance) => !('name' in alliance))).toBe(true);
    expect(data.cities.every((city) => city.allianceId === null && city.level !== undefined)).toBe(true);
    expect(data.regions.every((region) => region.allianceId === null)).toBe(true);
    expect(data.meta).toBeDefined();
    expect(data.terrain).toBeDefined();
    expect(data.regions.every((region) =>
      data.cities.some((city) => city.id === region.cityId && city.type !== 'trade-hub'))).toBe(true);
    expect(data.cities.filter((city) => city.type === 'trade-hub').every((city) =>
      data.regions.find((region) => region.id === city.regionId)?.tradeHubIds?.includes(city.id))).toBe(true);
    expect(validateMapData(data)).toEqual([]);
  });

  it('preserves legacy dimensions and cities without a level', () => {
    const legacy = {
      version: 1,
      mapWidth: 1080,
      mapHeight: 833,
      alliances: [{ id: 'A', name: 'Alliance A', color: '#abcdef' }],
      regions: [{
        id: 'region-a',
        name: 'Region A',
        points: [{ x: 0, y: 0 }, { x: 1080, y: 0 }, { x: 1080, y: 833 }, { x: 0, y: 833 }],
        allianceId: null,
      }],
      cities: [{
        id: 'city-a',
        name: 'City A',
        type: 'small-town',
        x: 540,
        y: 416,
        width: 18,
        height: 16,
        allianceId: null,
        regionId: 'region-a',
      }],
    };

    const parsed = parseMapData(legacy);

    expect(parsed.mapWidth).toBe(1080);
    expect(parsed.mapHeight).toBe(833);
    expect(parsed.cities[0]).not.toHaveProperty('level');
    expect(parsed.alliances).toEqual([{ id: 'A', color: '#abcdef' }]);

    const unlabeled = parseMapData({
      ...legacy,
      alliances: [{ id: 'A', color: '#abcdef' }],
    });
    expect(unlabeled.alliances).toEqual([{ id: 'A', color: '#abcdef' }]);
  });

  it('rejects invalid dimensions and malformed rebuilt maps', () => {
    const legacy = {
      version: 1,
      mapWidth: -1,
      mapHeight: 833,
      alliances: [],
      regions: [],
      cities: [],
    };
    expect(() => parseMapData(legacy)).toThrow('finite positive numbers');

    const rebuilt = createInitialMap();
    rebuilt.cities.pop();
    expect(validateMapData(rebuilt)).toContain('The standard map must contain 97 cities and 87 regions.');
  });
});
