import type { ArenaObstacle } from '../core/GameConfig';
import type { ArenaLayoutDefinition, ArenaThemeId } from './ArenaSystem';

export type ArenaMapSize = 'classic' | 'big';

export const BIG_ARENA_SIZE = {
  width: 4000,
  height: 2640,
} as const;

const EXPANSION_SCALE = 2;
const GENERATED_OBSTACLE_COUNT = 12;
const GENERATED_OBSTACLE_CLEARANCE = 36;
type GeneratedObstacleKind = Exclude<ArenaObstacle['kind'], 'barrel'>;

const CORE_ARENA_SIZE = {
  width: 960,
  height: 540,
} as const;

type ExpansionObstacle = readonly [
  ArenaObstacle['kind'],
  x: number,
  z: number,
  width: number,
  depth: number,
];

interface ThemeExpansion {
  readonly obstacles: readonly ExpansionObstacle[];
  readonly barrels: readonly (readonly [x: number, z: number])[];
  readonly gasCylinders: readonly (readonly [x: number, z: number])[];
}

const GENERATED_OBSTACLE_KINDS: Readonly<
  Record<ArenaThemeId, readonly GeneratedObstacleKind[]>
> = {
  military: ['crate', 'barricade', 'cover'],
  industrial: ['crate', 'barricade', 'wall'],
  contaminated: ['crate', 'cover', 'barricade'],
  urban: ['crate', 'cover', 'barricade'],
  bunker: ['wall', 'crate', 'cover'],
};

const GENERATED_OBSTACLE_FOOTPRINTS: Readonly<
  Record<GeneratedObstacleKind, readonly [width: number, height: number]>
> = {
  crate: [56, 44],
  barricade: [84, 26],
  wall: [72, 42],
  cover: [58, 34],
};

const THEME_EXPANSIONS: Readonly<Record<ArenaThemeId, ThemeExpansion>> = {
  military: {
    obstacles: [
      ['barricade', -12, -21, 6, 1.2],
      ['barricade', 0, -25, 6, 1.2],
      ['barricade', 12, -21, 6, 1.2],
      ['wall', -22, -25, 3, 3],
      ['wall', 22, -25, 3, 3],
      ['crate', -42, -12, 4, 3],
      ['crate', -34, -12, 3, 3],
      ['crate', -42, 0, 3, 4],
      ['crate', -34, 8, 3, 3],
      ['crate', -42, 14, 4, 3],
      ['cover', -31, -3, 1.5, 2.5],
      ['cover', 31, -8, 2.5, 1.2],
      ['cover', 43, -8, 2.5, 1.2],
      ['cover', 31, 8, 2.5, 1.2],
      ['cover', 43, 8, 2.5, 1.2],
      ['crate', 44, -20, 3, 3],
      ['crate', 33, 20, 3, 3],
      ['barricade', -16, 21, 5, 1.2],
      ['barricade', 16, 21, 5, 1.2],
      ['cover', 0, 24, 3, 1.5],
      ['crate', -30, 25, 3, 2.5],
      ['crate', 28, 26, 3, 2.5],
    ],
    barrels: [[-38, -6], [-36.5, -6], [37, -23], [6, 22]],
    gasCylinders: [],
  },
  industrial: {
    obstacles: [
      ['barricade', -18, -22, 10, 0.9],
      ['barricade', 0, -26, 10, 0.9],
      ['barricade', 18, -22, 10, 0.9],
      ['cover', -31, -26, 2.2, 1.6],
      ['cover', 31, -26, 2.2, 1.6],
      ['wall', -43, -12, 4, 4],
      ['wall', -33, -6, 3.5, 3.5],
      ['wall', -43, 3, 4, 4],
      ['wall', -33, 12, 3.5, 3.5],
      ['cover', -43, 18, 3, 1.5],
      ['crate', 32, -14, 3, 2.5],
      ['crate', 42, -14, 3, 2.5],
      ['barricade', 37, -5, 7, 0.9],
      ['barricade', 37, 6, 7, 0.9],
      ['crate', 32, 15, 3, 2.5],
      ['crate', 42, 15, 3, 2.5],
      ['cover', -26, 22, 3.5, 2],
      ['cover', -12, 26, 2.5, 2],
      ['wall', 0, 20, 4, 2],
      ['cover', 13, 25, 3, 2],
      ['cover', 27, 21, 2.5, 2.5],
    ],
    barrels: [[-38, -2], [37, 0.5], [6, 27]],
    gasCylinders: [[-28, -19], [20, -28]],
  },
  contaminated: {
    obstacles: [
      ['crate', -22, -23, 2.6, 2.5],
      ['crate', -9, -26, 2.6, 2.5],
      ['crate', 9, -26, 2.6, 2.5],
      ['crate', 22, -23, 2.6, 2.5],
      ['barricade', 0, -20, 7, 0.7],
      ['wall', -39, -14, 8, 0.8],
      ['wall', -34, -5, 0.8, 6],
      ['wall', -41, 5, 8, 0.8],
      ['wall', -34, 14, 0.8, 6],
      ['barricade', 33, -11, 0.7, 7],
      ['barricade', 42, -3, 0.7, 7],
      ['barricade', 33, 8, 0.7, 7],
      ['cover', 43, 17, 2, 2],
      ['cover', 43, -21, 2, 2],
      ['cover', -28, 23, 2, 2],
      ['cover', -12, 21, 2.4, 1.6],
      ['barricade', 0, 26, 7, 0.7],
      ['cover', 12, 21, 2.4, 1.6],
      ['cover', 28, 23, 2, 2],
    ],
    barrels: [[-42, -8], [38, 2], [-20, 27], [20, 27], [0, -29]],
    gasCylinders: [],
  },
  urban: { obstacles: [], barrels: [], gasCylinders: [] },
  bunker: { obstacles: [], barrels: [], gasCylinders: [] },
};

function expandedFraction(
  coreFraction: number,
  coreSize: number,
  expandedSize: number,
): number {
  return 0.5 + (coreFraction - 0.5) * coreSize / expandedSize;
}

function sectorFraction(metresFromCentre: number, expandedSize: number): number {
  return 0.5 +
    metresFromCentre * 20 * EXPANSION_SCALE / expandedSize;
}

function createEvenlySpacedObstacles(
  theme: ArenaThemeId,
  obstacles: readonly ArenaObstacle[],
  barrels: ArenaLayoutDefinition['barrels'],
  gasCylinders: NonNullable<ArenaLayoutDefinition['gasCylinders']>,
): ArenaObstacle[] {
  const candidates = [0.12, 0.27, 0.42, 0.58, 0.73, 0.88].flatMap(
    (xFraction) =>
      [0.14, 0.38, 0.62, 0.86].map((yFraction) => ({
        xFraction,
        yFraction,
      })),
  );
  const generated: ArenaObstacle[] = [];
  const obstacleKinds = GENERATED_OBSTACLE_KINDS[theme];

  while (generated.length < GENERATED_OBSTACLE_COUNT && candidates.length > 0) {
    let bestIndex = -1;
    let bestDistance = Number.NEGATIVE_INFINITY;

    for (let index = 0; index < candidates.length; index += 1) {
      const candidate = candidates[index]!;
      const kind = obstacleKinds[generated.length % obstacleKinds.length]!;
      const [width, height] = GENERATED_OBSTACLE_FOOTPRINTS[kind];
      const x = candidate.xFraction * BIG_ARENA_SIZE.width;
      const y = candidate.yFraction * BIG_ARENA_SIZE.height;
      const isBlockedByObstacle = [...obstacles, ...generated].some((other) =>
        Math.abs(x - other.xFraction * BIG_ARENA_SIZE.width) <
          (width + other.width) / 2 + GENERATED_OBSTACLE_CLEARANCE &&
        Math.abs(y - other.yFraction * BIG_ARENA_SIZE.height) <
          (height + other.height) / 2 + GENERATED_OBSTACLE_CLEARANCE,
      );
      if (isBlockedByObstacle) continue;

      const isBlockedByHazard = [
        ...barrels.map((barrel) => ({
          xFraction: barrel.xFraction,
          yFraction: barrel.yFraction,
          radius: 42,
        })),
        ...gasCylinders.map((cylinder) => ({
          xFraction: cylinder.xFraction,
          yFraction: cylinder.yFraction,
          radius: 42,
        })),
      ].some((hazard) => {
        const dx = Math.max(
          0,
          Math.abs(x - hazard.xFraction * BIG_ARENA_SIZE.width) - width / 2,
        );
        const dy = Math.max(
          0,
          Math.abs(y - hazard.yFraction * BIG_ARENA_SIZE.height) - height / 2,
        );
        const clearance = hazard.radius + GENERATED_OBSTACLE_CLEARANCE;
        return dx * dx + dy * dy < clearance * clearance;
      });
      if (isBlockedByHazard) continue;

      const nearbyPoints = [
        ...obstacles.map((obstacle) => ({
          x: obstacle.xFraction * BIG_ARENA_SIZE.width,
          y: obstacle.yFraction * BIG_ARENA_SIZE.height,
        })),
        ...generated.map((obstacle) => ({
          x: obstacle.xFraction * BIG_ARENA_SIZE.width,
          y: obstacle.yFraction * BIG_ARENA_SIZE.height,
        })),
      ];
      const nearestSquaredDistance = nearbyPoints.length === 0
        ? Number.POSITIVE_INFINITY
        : Math.min(...nearbyPoints.map((point) =>
            (x - point.x) ** 2 + (y - point.y) ** 2,
          ));
      if (nearestSquaredDistance > bestDistance) {
        bestDistance = nearestSquaredDistance;
        bestIndex = index;
      }
    }

    if (bestIndex < 0) break;
    const [candidate] = candidates.splice(bestIndex, 1);
    if (!candidate) break;
    const kind = obstacleKinds[generated.length % obstacleKinds.length]!;
    const [width, height] = GENERATED_OBSTACLE_FOOTPRINTS[kind];
    generated.push({ ...candidate, kind, width, height });
  }

  return generated;
}

export function createArenaLayoutForMapSize(
  layout: ArenaLayoutDefinition,
  mapSize: ArenaMapSize,
): ArenaLayoutDefinition {
  if (mapSize === 'classic') return layout;

  const coreObstacles = layout.obstacles.map((obstacle) => ({
    ...obstacle,
    xFraction: expandedFraction(
      obstacle.xFraction,
      CORE_ARENA_SIZE.width,
      BIG_ARENA_SIZE.width,
    ),
    yFraction: expandedFraction(
      obstacle.yFraction,
      CORE_ARENA_SIZE.height,
      BIG_ARENA_SIZE.height,
    ),
  }));
  const expansion = THEME_EXPANSIONS[layout.theme];
  const expansionObstacles = expansion.obstacles.map(
    ([kind, x, z, width, depth]) => ({
      kind,
      xFraction: sectorFraction(x, BIG_ARENA_SIZE.width),
      yFraction: sectorFraction(z, BIG_ARENA_SIZE.height),
      width: width * 20,
      height: depth * 20,
    }),
  );
  const coreBarrels = layout.barrels.map((barrel) => ({
    ...barrel,
    xFraction: expandedFraction(
      barrel.xFraction,
      CORE_ARENA_SIZE.width,
      BIG_ARENA_SIZE.width,
    ),
    yFraction: expandedFraction(
      barrel.yFraction,
      CORE_ARENA_SIZE.height,
      BIG_ARENA_SIZE.height,
    ),
  }));
  const expansionBarrels = expansion.barrels.map(([x, z], index) => ({
    id: `${layout.theme}-expansion-barrel-${index + 1}`,
    xFraction: sectorFraction(x, BIG_ARENA_SIZE.width),
    yFraction: sectorFraction(z, BIG_ARENA_SIZE.height),
  }));
  const coreGasCylinders = (layout.gasCylinders ?? []).map((cylinder) => ({
    ...cylinder,
    xFraction: expandedFraction(
      cylinder.xFraction,
      CORE_ARENA_SIZE.width,
      BIG_ARENA_SIZE.width,
    ),
    yFraction: expandedFraction(
      cylinder.yFraction,
      CORE_ARENA_SIZE.height,
      BIG_ARENA_SIZE.height,
    ),
  }));
  const expansionGasCylinders = expansion.gasCylinders.map(([x, z]) => ({
    xFraction: sectorFraction(x, BIG_ARENA_SIZE.width),
    yFraction: sectorFraction(z, BIG_ARENA_SIZE.height),
  }));
  const layoutObstacles = [...coreObstacles, ...expansionObstacles];
  const layoutBarrels = [...coreBarrels, ...expansionBarrels];
  const layoutGasCylinders = [...coreGasCylinders, ...expansionGasCylinders];
  const generatedObstacles = createEvenlySpacedObstacles(
    layout.theme,
    layoutObstacles,
    layoutBarrels,
    layoutGasCylinders,
  );

  return {
    ...layout,
    coreObstacleCount: coreObstacles.length,
    obstacles: [...layoutObstacles, ...generatedObstacles],
    barrels: layoutBarrels,
    gasCylinders: layoutGasCylinders,
  };
}
