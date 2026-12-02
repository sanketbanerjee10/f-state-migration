export interface ArenaSize {
  readonly width: number;
  readonly height: number;
}

export function simulationToWorld(
  x: number,
  y: number,
  arena: ArenaSize,
): { x: number; y: number; z: number } {
  return {
    x: x - arena.width / 2,
    y: 0,
    z: y - arena.height / 2,
  };
}

export function worldToSimulation(
  x: number,
  z: number,
  arena: ArenaSize,
): { x: number; y: number } {
  return {
    x: x + arena.width / 2,
    y: z + arena.height / 2,
  };
}

export function getThreeFacingRotation(simulationAimAngle: number): number {
  return -simulationAimAngle;
}

export function getThreeZombieFacingRotation(simulationAimAngle: number): number {
  return Math.PI / 2 - simulationAimAngle;
}
