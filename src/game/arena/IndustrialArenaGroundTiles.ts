export type IndustrialGroundTileType =
  | 'concreteSlab'
  | 'gravel'
  | 'haulRoadCorner'
  | 'haulRoadPlate'
  | 'haulRoadStraight'
  | 'haulRoadT'
  | 'mud';

export interface IndustrialGroundTile {
  readonly id: string;
  readonly type: IndustrialGroundTileType;
  readonly x: number;
  readonly z: number;
  readonly width: number;
  readonly depth: number;
  readonly rotationY: number;
  readonly puddle: boolean;
}

const GRID_COLUMNS = 9;
const GRID_ROWS = 5;

type RoadDirection = 'north' | 'east' | 'south' | 'west';

const ROAD_DIRECTIONS: readonly {
  readonly direction: RoadDirection;
  readonly dx: number;
  readonly dy: number;
}[] = [
  { direction: 'north', dx: 0, dy: -1 },
  { direction: 'east', dx: 1, dy: 0 },
  { direction: 'south', dx: 0, dy: 1 },
  { direction: 'west', dx: -1, dy: 0 },
];

function gridKey(column: number, row: number): string {
  return `${column}:${row}`;
}

function createRoadCells(): ReadonlySet<string> {
  const cells = new Set<string>();
  const add = (column: number, row: number) => cells.add(gridKey(column, row));

  for (let column = 0; column < GRID_COLUMNS; column += 1) add(column, 2);
  for (let row = 0; row < GRID_ROWS; row += 1) add(4, row);
  add(2, 1);
  add(2, 0);
  add(3, 0);
  add(6, 3);
  add(6, 4);
  add(5, 4);
  return cells;
}

function getRoadTile(
  column: number,
  row: number,
  roadCells: ReadonlySet<string>,
): { readonly type: IndustrialGroundTileType; readonly rotationY: number } {
  const connections = ROAD_DIRECTIONS.filter(({ dx, dy }) =>
    roadCells.has(gridKey(column + dx, row + dy)),
  );
  if (connections.length === 1 || connections.length === 4) {
    return { type: 'haulRoadPlate', rotationY: 0 };
  }
  if (connections.length === 3) {
    const missingDirection = ROAD_DIRECTIONS.find(({ direction }) =>
      !connections.some((connection) => connection.direction === direction),
    );
    const missingIndex = missingDirection
      ? ROAD_DIRECTIONS.indexOf(missingDirection)
      : 0;
    return {
      type: 'haulRoadT',
      rotationY: (missingIndex * Math.PI) / 2,
    };
  }
  if (connections.length === 2) {
    const directions = new Set(connections.map(({ direction }) => direction));
    if (directions.has('north') && directions.has('south')) {
      return { type: 'haulRoadStraight', rotationY: Math.PI / 2 };
    }
    if (directions.has('east') && directions.has('west')) {
      return { type: 'haulRoadStraight', rotationY: 0 };
    }

    const cornerRotations: Readonly<Record<string, number>> = {
      'north:east': 0,
      'east:south': Math.PI / 2,
      'south:west': Math.PI,
      'north:west': (Math.PI * 3) / 2,
    };
    const corner = [...directions].sort((left, right) =>
      ROAD_DIRECTIONS.findIndex(({ direction }) => direction === left) -
      ROAD_DIRECTIONS.findIndex(({ direction }) => direction === right),
    );
    const rotationKey = corner.join(':');
    return {
      type: 'haulRoadCorner',
      rotationY: cornerRotations[rotationKey] ?? 0,
    };
  }
  return { type: 'haulRoadPlate', rotationY: 0 };
}

export function getIndustrialGroundTileLayout(
  width: number,
  height: number,
): readonly IndustrialGroundTile[] {
  if (!Number.isFinite(width) || width <= 0) {
    throw new RangeError('Industrial arena width must be a positive finite number.');
  }
  if (!Number.isFinite(height) || height <= 0) {
    throw new RangeError('Industrial arena height must be a positive finite number.');
  }

  const roadCells = createRoadCells();
  const cellWidth = width / GRID_COLUMNS;
  const cellDepth = height / GRID_ROWS;
  const tiles: IndustrialGroundTile[] = [];

  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let column = 0; column < GRID_COLUMNS; column += 1) {
      const id = gridKey(column, row);
      const isRoad = roadCells.has(id);
      let type: IndustrialGroundTileType;
      let rotationY = 0;
      let puddle = false;

      if (isRoad) {
        ({ type, rotationY } = getRoadTile(column, row, roadCells));
      } else if ((column === 0 || column === GRID_COLUMNS - 1) && row !== 2) {
        type = 'mud';
        puddle = row === 0 || row === GRID_ROWS - 1;
      } else if (
        (row === 0 || row === GRID_ROWS - 1) &&
        column >= 1 &&
        column <= 7
      ) {
        type = 'concreteSlab';
      } else {
        type = 'gravel';
      }

      tiles.push({
        id,
        type,
        x: (column + 0.5) * cellWidth - width / 2,
        z: (row + 0.5) * cellDepth - height / 2,
        width: cellWidth,
        depth: cellDepth,
        rotationY,
        puddle,
      });
    }
  }

  return tiles;
}
