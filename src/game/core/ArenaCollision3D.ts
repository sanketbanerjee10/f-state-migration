export const ARENA_COLLIDER_HEIGHTS = {
  obstacles: {
    crate: 26,
    barricade: 18,
    wall: 32,
    cover: 12,
    barrel: 24,
  },
  barrel: 24,
  military: {
    sandbag: 14,
    ammoCrate: 26,
    fuelDrum: 24,
    razorWire: 16,
    abandonedTurret: 28,
    supplyCrate: 26,
  },
  contaminated: {
    toxicBarrel: 26,
    chemicalTank: 38,
    mutagenContainer: 26,
    leakingPipe: 8,
    puddle: 1,
    wasteBin: 26,
    ventilationFan: 10,
  },
} as const;

const PROJECTILE_WORLD_HEIGHTS = {
  default: 18,
  enemy: 24,
} as const;

export interface WorldPoint3D {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

export interface BoxCollider3D {
  readonly centerX: number;
  readonly centerZ: number;
  readonly width: number;
  readonly depth: number;
  readonly height: number;
  readonly rotationY?: number;
  readonly bottomY?: number;
}

export interface CylinderCollider3D {
  readonly centerX: number;
  readonly centerZ: number;
  readonly radius: number;
  readonly height: number;
  readonly bottomY?: number;
}

export function getProjectileWorldHeight(owner?: string): number {
  return owner === 'enemy'
    ? PROJECTILE_WORLD_HEIGHTS.enemy
    : PROJECTILE_WORLD_HEIGHTS.default;
}

export function simulationToWorldPoint3D(
  simulationX: number,
  worldY: number,
  simulationZ: number,
  arenaWidth: number,
  arenaDepth: number,
): WorldPoint3D {
  return {
    x: simulationX - arenaWidth / 2,
    y: worldY,
    z: simulationZ - arenaDepth / 2,
  };
}

export function segmentBoxHitFraction3D(
  start: WorldPoint3D,
  end: WorldPoint3D,
  collider: BoxCollider3D,
  padding = 0,
): number | undefined {
  const rotation = collider.rotationY ?? 0;
  const cosine = Math.cos(rotation);
  const sine = Math.sin(rotation);
  const toLocal = (point: WorldPoint3D) => {
    const deltaX = point.x - collider.centerX;
    const deltaZ = point.z - collider.centerZ;
    return {
      x: deltaX * cosine - deltaZ * sine,
      y: point.y - (collider.bottomY ?? 0) - collider.height / 2,
      z: deltaX * sine + deltaZ * cosine,
    };
  };
  const localStart = toLocal(start);
  const localEnd = toLocal(end);
  let minimum = 0;
  let maximum = 1;

  const clipAxis = (
    origin: number,
    delta: number,
    lower: number,
    upper: number,
  ): boolean => {
    if (delta === 0) return origin >= lower && origin <= upper;
    let first = (lower - origin) / delta;
    let second = (upper - origin) / delta;
    if (first > second) [first, second] = [second, first];
    minimum = Math.max(minimum, first);
    maximum = Math.min(maximum, second);
    return minimum <= maximum;
  };

  if (
    !clipAxis(
      localStart.x,
      localEnd.x - localStart.x,
      -collider.width / 2 - padding,
      collider.width / 2 + padding,
    ) ||
    !clipAxis(
      localStart.y,
      localEnd.y - localStart.y,
      -collider.height / 2 - padding,
      collider.height / 2 + padding,
    ) ||
    !clipAxis(
      localStart.z,
      localEnd.z - localStart.z,
      -collider.depth / 2 - padding,
      collider.depth / 2 + padding,
    )
  ) {
    return undefined;
  }
  return minimum;
}

export function segmentCylinderHitFraction3D(
  start: WorldPoint3D,
  end: WorldPoint3D,
  collider: CylinderCollider3D,
  padding = 0,
): number | undefined {
  const bottomY = collider.bottomY ?? 0;
  let verticalMinimum = 0;
  let verticalMaximum = 1;
  const verticalDelta = end.y - start.y;
  const lowerY = bottomY - padding;
  const upperY = bottomY + collider.height + padding;
  if (verticalDelta === 0) {
    if (start.y < lowerY || start.y > upperY) return undefined;
  } else {
    let first = (lowerY - start.y) / verticalDelta;
    let second = (upperY - start.y) / verticalDelta;
    if (first > second) [first, second] = [second, first];
    verticalMinimum = Math.max(verticalMinimum, first);
    verticalMaximum = Math.min(verticalMaximum, second);
    if (verticalMinimum > verticalMaximum) return undefined;
  }

  const deltaX = end.x - start.x;
  const deltaZ = end.z - start.z;
  const offsetX = start.x - collider.centerX;
  const offsetZ = start.z - collider.centerZ;
  const radius = collider.radius + padding;
  const quadratic = deltaX * deltaX + deltaZ * deltaZ;
  const constant = offsetX * offsetX + offsetZ * offsetZ - radius * radius;
  if (quadratic === 0) {
    return constant <= 0 ? verticalMinimum : undefined;
  }

  const linear = 2 * (offsetX * deltaX + offsetZ * deltaZ);
  const discriminant = linear * linear - 4 * quadratic * constant;
  if (discriminant < 0) return undefined;
  const root = Math.sqrt(discriminant);
  const circleMinimum = (-linear - root) / (2 * quadratic);
  const circleMaximum = (-linear + root) / (2 * quadratic);
  const minimum = Math.max(0, verticalMinimum, circleMinimum);
  const maximum = Math.min(1, verticalMaximum, circleMaximum);
  return minimum <= maximum ? minimum : undefined;
}
