import mapJson from './maps/alliance-map.json';

export const VOLCANO_STRUCTURE_TYPES = [
  'volcano',
  'energy-tower',
  'lava-furnace',
  'radiation-warehouse',
  'lava-pool',
] as const;

export type VolcanoStructureType = typeof VOLCANO_STRUCTURE_TYPES[number];

export const CANYON_THREE_STRUCTURE_TYPES = [
  'radome-tower',
  'water-plant',
  'field-hospital',
  'power-furnace',
  'command-tent',
  'mutant-brute',
  'command-base',
  'canyon-beacon',
] as const;

export type CanyonThreeStructureType = typeof CANYON_THREE_STRUCTURE_TYPES[number];

export const CANYON_ENERGY_TOWER_HEIGHT = 86;
export const CANYON_BEACON_TILT = 0.72;
export const CANYON_MAP_ELEVATION_DEGREES = 35.264;

export function isCanyonThreeStructureType(type: string): type is CanyonThreeStructureType {
  return (CANYON_THREE_STRUCTURE_TYPES as readonly string[]).includes(type);
}

const volcanoStructureTypeSet: ReadonlySet<string> = new Set(VOLCANO_STRUCTURE_TYPES);

export function isVolcanoStructureType(type: CityType): type is VolcanoStructureType {
  return volcanoStructureTypeSet.has(type);
}

export const CANYON_STRUCTURE_TYPES = [
  'center',
  'base',
  'skull',
  'hospital',
  'outpost',
  'water',
] as const;

export type CanyonStructureType = typeof CANYON_STRUCTURE_TYPES[number];

const canyonStructureTypeSet: ReadonlySet<string> = new Set(CANYON_STRUCTURE_TYPES);

export function isCanyonStructureType(type: CityType): type is CanyonStructureType {
  return canyonStructureTypeSet.has(type);
}

export type CityType =
  | 'small-town'
  | 'midsize-town'
  | 'big-town'
  | 'big-city'
  | 'mega-city'
  | 'trade-hub'
  | 'capital'
  | 'turret'
  | VolcanoStructureType
  | CanyonStructureType
  | CanyonThreeStructureType;

export interface Alliance {
  id: string;
  color: string;
}

export interface Point {
  x: number;
  y: number;
  z?: number;
}

export interface Region {
  id: string;
  name: string;
  level?: number;
  points: Point[];
  allianceId: string | null;
  visible?: boolean;
  cityId?: string | null;
  tradeHubIds?: string[];
}

export interface City {
  id: string;
  name: string;
  type: CityType;
  level?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  allianceId: string | null;
  regionId: string | null;
  representation?: 'placeholder' | 'circle';
  labelOffset?: Point;
  regionLabelOffset?: Point;
  labelPoint?: Point;
  playerImageUrl?: string;
}

export interface MapExport {
  version: 1;
  mapWidth: number;
  mapHeight: number;
  alliances: Alliance[];
  regions: Region[];
  cities: City[];
  meta?: unknown;
  terrain?: unknown;
}

const MAP_CONTENT_PADDING = 4;

export function fitMapCanvasToContent(map: MapExport): MapExport {
  const contentPoints = [
    ...map.regions.flatMap(({ points }) => points),
    ...map.cities.flatMap(({ x, y, width, height }) => [
      { x: x - width / 2, y: y - height / 2 },
      { x: x + width / 2, y: y + height / 2 },
    ]),
  ];
  const minX = Math.min(...contentPoints.map(({ x }) => x)) - MAP_CONTENT_PADDING;
  const minY = Math.min(...contentPoints.map(({ y }) => y)) - MAP_CONTENT_PADDING;
  const maxX = Math.max(...contentPoints.map(({ x }) => x)) + MAP_CONTENT_PADDING;
  const maxY = Math.max(...contentPoints.map(({ y }) => y)) + MAP_CONTENT_PADDING;

  return {
    ...map,
    mapWidth: maxX - minX,
    mapHeight: maxY - minY,
    regions: map.regions.map((region) => ({
      ...region,
      points: region.points.map(({ x, y }) => ({ x: x - minX, y: y - minY })),
    })),
    cities: map.cities.map((city) => ({
      ...city,
      x: city.x - minX,
      y: city.y - minY,
    })),
  };
}

export type MapValidationProfile = 'city' | 'generic';

export const MAP_WIDTH = 1080;
export const MAP_HEIGHT = 833;

const STANDARD_MAP_WIDTH = 1000;
const STANDARD_MAP_HEIGHT = 1000;
const VALID_CITY_TYPES: CityType[] = [
  'small-town',
  'midsize-town',
  'big-town',
  'big-city',
  'mega-city',
  'trade-hub',
  'capital',
  'turret',
  ...VOLCANO_STRUCTURE_TYPES,
  ...CANYON_STRUCTURE_TYPES,
  ...CANYON_THREE_STRUCTURE_TYPES,
];
const LEVEL_TYPES: Record<number, CityType[]> = {
  1: ['small-town', 'trade-hub'],
  2: ['small-town', 'trade-hub'],
  3: ['midsize-town', 'trade-hub'],
  4: ['big-town'],
  5: ['big-city'],
  6: ['mega-city'],
  7: ['capital'],
};
const LEVEL_COUNTS: Record<number, number> = {
  1: 47,
  2: 23,
  3: 12,
  4: 7,
  5: 4,
  6: 3,
  7: 1,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function pointOnSegment(point: Point, a: Point, b: Point): boolean {
  const cross = (point.y - a.y) * (b.x - a.x) - (point.x - a.x) * (b.y - a.y);
  if (Math.abs(cross) > 1e-7) return false;
  return point.x >= Math.min(a.x, b.x) - 1e-7 &&
    point.x <= Math.max(a.x, b.x) + 1e-7 &&
    point.y >= Math.min(a.y, b.y) - 1e-7 &&
    point.y <= Math.max(a.y, b.y) + 1e-7;
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if (pointOnSegment(point, a, b)) return true;
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonArea(points: Point[]): number {
  return Math.abs(points.reduce((area, point, index) => {
    const next = points[(index + 1) % points.length];
    return area + point.x * next.y - next.x * point.y;
  }, 0)) / 2;
}

function orientation(a: Point, b: Point, c: Point): number {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point): boolean {
  const abC = orientation(a, b, c);
  const abD = orientation(a, b, d);
  const cdA = orientation(c, d, a);
  const cdB = orientation(c, d, b);
  if (abC * abD < -1e-9 && cdA * cdB < -1e-9) return true;
  return (Math.abs(abC) < 1e-9 && pointOnSegment(c, a, b)) ||
    (Math.abs(abD) < 1e-9 && pointOnSegment(d, a, b)) ||
    (Math.abs(cdA) < 1e-9 && pointOnSegment(a, c, d)) ||
    (Math.abs(cdB) < 1e-9 && pointOnSegment(b, c, d));
}

function hasSelfIntersection(points: Point[]): boolean {
  for (let i = 0; i < points.length; i += 1) {
    const a = points[i];
    const b = points[(i + 1) % points.length];
    for (let j = i + 1; j < points.length; j += 1) {
      if (j === i || j === (i + 1) % points.length || (j + 1) % points.length === i) continue;
      if (segmentsIntersect(a, b, points[j], points[(j + 1) % points.length])) return true;
    }
  }
  return false;
}

export function validateMapData(
  data: MapExport,
  profile: MapValidationProfile = 'city',
): string[] {
  const errors: string[] = [];
  const allianceIds = new Set<string>();
  const regionIds = new Set<string>();
  const cityIds = new Set<string>();

  if (!Number.isFinite(data.mapWidth) || data.mapWidth <= 0 ||
    !Number.isFinite(data.mapHeight) || data.mapHeight <= 0) {
    errors.push('Map dimensions must be finite positive numbers.');
  }
  for (const alliance of data.alliances) {
    if (!alliance.id || allianceIds.has(alliance.id)) errors.push(`Alliance ID is missing or duplicated: ${alliance.id}`);
    allianceIds.add(alliance.id);
    if (!/^#[0-9a-f]{6}$/i.test(alliance.color)) errors.push(`Alliance ${alliance.id} has an invalid color.`);
  }
  for (const region of data.regions) {
    if (!region.id || regionIds.has(region.id)) errors.push(`Region ID is missing or duplicated: ${region.id}`);
    regionIds.add(region.id);
    if (region.allianceId !== null && !allianceIds.has(region.allianceId)) {
      errors.push(`Region ${region.id} references an unknown alliance.`);
    }
    if (region.level !== undefined && (!Number.isInteger(region.level) || region.level < 1 || region.level > 7)) {
      errors.push(`Region ${region.id} has an invalid level.`);
    }
    if (region.cityId !== undefined && region.cityId !== null && typeof region.cityId !== 'string') {
      errors.push(`Region ${region.id} has an invalid primary city reference.`);
    }
    if (region.tradeHubIds !== undefined && !Array.isArray(region.tradeHubIds)) {
      errors.push(`Region ${region.id} has invalid Trade Hub references.`);
    }
    if (region.points.length < 3 || region.points.some((point) =>
      !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      point.x < 0 || point.x > data.mapWidth || point.y < 0 || point.y > data.mapHeight)) {
      errors.push(`Region ${region.id} has invalid or out-of-bounds vertices.`);
    }
  }
  for (const city of data.cities) {
    if (!city.id || cityIds.has(city.id)) errors.push(`City ID is missing or duplicated: ${city.id}`);
    cityIds.add(city.id);
    if (!VALID_CITY_TYPES.includes(city.type)) errors.push(`City ${city.id} has an invalid type.`);
    if (city.level !== undefined && (!Number.isInteger(city.level) || city.level < 1 || city.level > 7)) {
      errors.push(`City ${city.id} has an invalid level.`);
    }
    if (!Number.isFinite(city.x) || !Number.isFinite(city.y) ||
      city.x < 0 || city.x > data.mapWidth || city.y < 0 || city.y > data.mapHeight ||
      !Number.isFinite(city.width) || city.width <= 0 ||
      !Number.isFinite(city.height) || city.height <= 0) {
      errors.push(`City ${city.id} has invalid coordinates or dimensions.`);
    }
    if (city.allianceId !== null && !allianceIds.has(city.allianceId)) {
      errors.push(`City ${city.id} references an unknown alliance.`);
    }
    if (city.regionId !== null && !regionIds.has(city.regionId)) {
      errors.push(`City ${city.id} references an unknown region.`);
    }
    if (city.representation !== undefined &&
      city.representation !== 'placeholder' && city.representation !== 'circle') {
      errors.push(`City ${city.id} has an unsupported representation.`);
    }
  }

  if (
    profile === 'city'
    && data.mapWidth === STANDARD_MAP_WIDTH
    && data.mapHeight === STANDARD_MAP_HEIGHT
  ) {
    if (data.cities.length !== 97 || data.regions.length !== 87) {
      errors.push('The standard map must contain 97 cities and 87 regions.');
    } else {
      const levels = new Map<number, number>();
      const assignedRegions = new Set<string>();
      for (const city of data.cities) {
        if (city.level === undefined) {
          errors.push(`City ${city.id} is missing its level.`);
          continue;
        }
        levels.set(city.level, (levels.get(city.level) ?? 0) + 1);
        if (!LEVEL_TYPES[city.level]?.includes(city.type)) errors.push(`City ${city.id} type does not match its level.`);
        if (!city.regionId) {
          errors.push(`City ${city.id} must be assigned to a region.`);
          continue;
        }
        if (city.type !== 'trade-hub') {
          if (assignedRegions.has(city.regionId)) errors.push(`Region ${city.regionId} is assigned to multiple primary cities.`);
          assignedRegions.add(city.regionId);
        }
        const region = data.regions.find((item) => item.id === city.regionId);
        if (region) {
          if (city.type !== 'trade-hub' && region.cityId !== undefined && region.cityId !== city.id) {
            errors.push(`Region ${region.id} references a different primary city.`);
          }
          if (city.type === 'trade-hub' && region.tradeHubIds && !region.tradeHubIds.includes(city.id)) {
            errors.push(`Region ${region.id} is missing linked Trade Hub ${city.id}.`);
          }
          if (city.type !== 'trade-hub' && region.level !== undefined && region.level !== city.level) {
            errors.push(`Region ${region.id} level does not match its city.`);
          }
          if (city.type !== 'trade-hub' && !pointInPolygon({ x: city.x, y: city.y }, region.points)) {
            errors.push(`City ${city.id} marker is not inside its assigned region.`);
          }
        }
      }
      for (const [level, count] of Object.entries(LEVEL_COUNTS)) {
        if (levels.get(Number(level)) !== count) errors.push(`Level ${level} must have exactly ${count} cities.`);
      }
      if (assignedRegions.size !== 87) errors.push('Every region must be assigned to exactly one primary city.');
      if (data.cities.filter((city) => city.type === 'capital').length !== 1) {
        errors.push('The standard map must contain exactly one Capital.');
      }
      if (data.regions.some((region) => region.points.length >= 3 && hasSelfIntersection(region.points))) {
        errors.push('Region polygons must be simple polygons.');
      }
      const totalArea = data.regions.reduce((sum, region) =>
        sum + (region.points.length >= 3 ? polygonArea(region.points) : 0), 0);
      const mapArea = data.mapWidth * data.mapHeight;
      if (Math.abs(totalArea - mapArea) > mapArea * 0.001) {
        errors.push('Region polygons must cover the playable map canvas.');
      }
    }
  }

  return errors;
}

export function parseMapData(
  value: unknown,
  profile: MapValidationProfile = 'city',
): MapExport {
  if (!isRecord(value)) throw new Error('The imported JSON must contain a map object.');
  const mapWidth = value.mapWidth ?? MAP_WIDTH;
  const mapHeight = value.mapHeight ?? MAP_HEIGHT;
  if (typeof mapWidth !== 'number' || typeof mapHeight !== 'number' ||
    !Number.isFinite(mapWidth) || !Number.isFinite(mapHeight)) {
    throw new Error('Map dimensions must be finite numbers.');
  }
  if (!Array.isArray(value.alliances) || !Array.isArray(value.cities)) {
    throw new Error('The map must contain alliance and city arrays.');
  }
  const nullableString = (item: unknown) => item === null || typeof item === 'string';
  const alliances = value.alliances.map((alliance): Alliance => {
    if (!isRecord(alliance) || typeof alliance.id !== 'string' || typeof alliance.color !== 'string') {
      throw new Error('Each alliance must have string ID and color values.');
    }
    return { id: alliance.id, color: alliance.color };
  });
  const regions = value.regions ?? [];
  if (!Array.isArray(regions)) {
    throw new Error('The map regions value must be an array.');
  }
  if (regions.some((region) => !isRecord(region) ||
    typeof region.id !== 'string' || typeof region.name !== 'string' ||
    !Array.isArray(region.points) || !nullableString(region.allianceId) ||
    (region.level !== undefined && typeof region.level !== 'number') ||
    (region.cityId !== undefined && !nullableString(region.cityId)) ||
    (region.tradeHubIds !== undefined &&
      (!Array.isArray(region.tradeHubIds) || region.tradeHubIds.some((id) => typeof id !== 'string'))) ||
    (region.visible !== undefined && typeof region.visible !== 'boolean') ||
    region.points.some((point) => !isRecord(point) ||
      typeof point.x !== 'number' || typeof point.y !== 'number'))) {
    throw new Error('Each region must have a valid ID, name, polygon, alliance, and visibility value.');
  }
  if (value.cities.some((city) => !isRecord(city) ||
    typeof city.id !== 'string' || typeof city.name !== 'string' || typeof city.type !== 'string' ||
    typeof city.x !== 'number' || typeof city.y !== 'number' ||
    typeof city.width !== 'number' || typeof city.height !== 'number' ||
    (city.allianceId !== undefined && !nullableString(city.allianceId)) ||
    (city.regionId !== undefined && !nullableString(city.regionId)) ||
    (city.level !== undefined && typeof city.level !== 'number') ||
    (city.representation !== undefined && typeof city.representation !== 'string'))) {
    throw new Error('Each city must have valid identity, type, coordinates, dimensions, and references.');
  }
  const parsed = {
    ...value,
    version: 1,
    mapWidth,
    mapHeight,
    alliances,
    regions,
    cities: value.cities.map((city) => isRecord(city)
      ? {
        ...city,
        allianceId: city.allianceId ?? null,
        regionId: city.regionId ?? null,
      }
      : city),
  } as MapExport;
  const errors = validateMapData(parsed, profile);
  if (errors.length) throw new Error(errors.join('\n'));
  return parsed;
}

export function createInitialMap(): MapExport {
  return JSON.parse(JSON.stringify(mapJson)) as MapExport;
}

