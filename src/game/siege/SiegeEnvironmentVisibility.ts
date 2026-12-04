export const SIEGE_ENVIRONMENT_CELL_SIZE = 32;

export interface SiegeEnvironmentCell {
  readonly x: number;
  readonly z: number;
}

export function getSiegeEnvironmentCellOffsetKey(x: number, z: number): number {
  return x * 65_536 + z;
}

export function getSiegeEnvironmentCell(x: number, z: number): SiegeEnvironmentCell {
  return {
    x: Math.floor(x / SIEGE_ENVIRONMENT_CELL_SIZE),
    z: Math.floor(z / SIEGE_ENVIRONMENT_CELL_SIZE),
  };
}

export function isSiegeEnvironmentPointWithinTerrainTiles(
  x: number,
  z: number,
  terrainHalfWidth: number,
  terrainStartZ: number,
  terrainEndZ: number,
  modelRadius: number,
): boolean {
  return Math.abs(x) + modelRadius <= terrainHalfWidth &&
    z - modelRadius >= terrainStartZ &&
    z + modelRadius <= terrainEndZ;
}

export function getSiegeEnvironmentViewHalfWidth(
  aspect: number,
  verticalFovDegrees: number,
  viewDistance: number,
  pad: number,
): number {
  if (!Number.isFinite(aspect) || aspect <= 0 ||
      !Number.isFinite(verticalFovDegrees) || verticalFovDegrees <= 0 ||
      verticalFovDegrees >= 180 ||
      !Number.isFinite(viewDistance) || viewDistance < 0 ||
      !Number.isFinite(pad) || pad < 0) {
    throw new RangeError('Siege environment view dimensions are invalid.');
  }
  const tangent = Math.tan((verticalFovDegrees * Math.PI) / 360);
  return Math.ceil(pad + viewDistance * tangent * aspect);
}

export function createSiegeEnvironmentCellOffsets(
  aspect: number,
  verticalFovDegrees: number,
  viewDistance: number,
  pad: number,
  lateralLimit = 120,
): readonly SiegeEnvironmentCell[] {
  if (!Number.isFinite(aspect) || aspect <= 0 ||
      !Number.isFinite(verticalFovDegrees) || verticalFovDegrees <= 0 ||
      verticalFovDegrees >= 180 ||
      !Number.isFinite(viewDistance) || viewDistance < 0 ||
      !Number.isFinite(pad) || pad < 0 ||
      !Number.isFinite(lateralLimit) || lateralLimit <= 0) {
    throw new RangeError('Siege environment visibility dimensions are invalid.');
  }

  const size = SIEGE_ENVIRONMENT_CELL_SIZE;
  const travelMargin = size;
  const tangent = Math.tan(THREE_DEG_TO_RAD * verticalFovDegrees / 2) * aspect;
  const maximumHalfWidth = Math.min(
    lateralLimit,
    pad + travelMargin + viewDistance * tangent,
  );
  const xLimit = Math.ceil(maximumHalfWidth / size) + 1;
  const zLimit = Math.ceil((viewDistance + pad + travelMargin) / size) + 1;
  const cells: SiegeEnvironmentCell[] = [];

  for (let z = -2; z <= zLimit; z += 1) {
    const cellNear = z * size - travelMargin;
    const cellFar = (z + 1) * size + travelMargin;
    if (cellFar < -pad || cellNear > viewDistance + pad) continue;
    const halfWidth = Math.min(
      lateralLimit,
      pad + travelMargin + Math.max(0, cellFar) * tangent,
    );
    for (let x = -xLimit; x <= xLimit; x += 1) {
      const cellLeft = x * size;
      const cellRight = (x + 1) * size;
      if (cellLeft > size + halfWidth || cellRight < -halfWidth) continue;
      cells.push({ x, z });
    }
  }
  return cells;
}

export function isSiegeEnvironmentPointInCellMask(
  x: number,
  z: number,
  cameraX: number,
  cameraZ: number,
  aspect: number,
  verticalFovDegrees: number,
  viewDistance: number,
  pad: number,
): boolean {
  const distance = z - cameraZ;
  if (distance < -pad || distance > viewDistance + pad) return false;
  const halfWidth = pad +
    Math.max(0, distance) *
      Math.tan(THREE_DEG_TO_RAD * verticalFovDegrees / 2) *
      aspect;
  return Math.abs(x - cameraX) <= halfWidth;
}

const THREE_DEG_TO_RAD = Math.PI / 180;
