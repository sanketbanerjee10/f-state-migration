import type { ArenaThemeId } from '../../arena/ArenaSystem';
import type { ArenaObstacle } from '../../core/GameConfig';
import { ARENA_COLLIDER_HEIGHTS } from '../../core/ArenaCollision3D';

export interface ThreeArenaThemeVisual {
  readonly floor: string;
  readonly floorAlt: string;
  readonly boundary: string;
  readonly marking: string;
  readonly crate: string;
  readonly barricade: string;
  readonly wall: string;
  readonly cover: string;
  readonly barrel: string;
  readonly gas: string;
  readonly sky: string;
  readonly ambient: string;
}

export const THREE_ARENA_THEME_VISUALS: Readonly<Record<ArenaThemeId, ThreeArenaThemeVisual>> = {
  military: {
    floor: '#202F36',
    floorAlt: '#293941',
    boundary: '#79A99A',
    marking: '#B89A61',
    crate: '#667257',
    barricade: '#747C70',
    wall: '#738084',
    cover: '#718273',
    barrel: '#A64E3D',
    gas: '#D5A837',
    sky: '#0B141C',
    ambient: '#A7C2C7',
  },
  industrial: {
    floor: '#30262A',
    floorAlt: '#3B302F',
    boundary: '#B77B62',
    marking: '#D49342',
    crate: '#805638',
    barricade: '#77716D',
    wall: '#77716E',
    cover: '#896C57',
    barrel: '#B64B3F',
    gas: '#D8A52D',
    sky: '#150E10',
    ambient: '#D2A891',
  },
  contaminated: {
    floor: '#202F32',
    floorAlt: '#2A3937',
    boundary: '#79B69A',
    marking: '#B5C56B',
    crate: '#6E8276',
    barricade: '#8C9C91',
    wall: '#718889',
    cover: '#728778',
    barrel: '#7FA33F',
    gas: '#B6C75B',
    sky: '#071315',
    ambient: '#9CC7BA',
  },
  urban: {
    floor: '#302B35',
    floorAlt: '#3B3540',
    boundary: '#A98B9D',
    marking: '#C08E75',
    crate: '#86634F',
    barricade: '#76636D',
    wall: '#77717A',
    cover: '#81717B',
    barrel: '#A65D4C',
    gas: '#D0A14A',
    sky: '#120F18',
    ambient: '#B9A2B0',
  },
  bunker: {
    floor: '#202B3B',
    floorAlt: '#2A3544',
    boundary: '#78A9C6',
    marking: '#87B9C9',
    crate: '#52677A',
    barricade: '#607688',
    wall: '#62778A',
    cover: '#607D8C',
    barrel: '#A45D4C',
    gas: '#D0A14A',
    sky: '#080F1D',
    ambient: '#9FBBD1',
  },
};

export function getThreeObstacleVisualDimensions(
  kind: ArenaObstacle['kind'],
  width: number,
  depth: number,
): { readonly width: number; readonly depth: number; readonly height: number } {
  return {
    width,
    depth,
    height: ARENA_COLLIDER_HEIGHTS.obstacles[kind],
  };
}

export function drawThreeArenaFloor(
  canvas: HTMLCanvasElement,
  theme: ArenaThemeId,
): void {
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the 3D arena floor texture.');

  const visual = THREE_ARENA_THEME_VISUALS[theme];
  const { width, height } = canvas;
  context.clearRect(0, 0, width, height);
  context.fillStyle = visual.floor;
  context.fillRect(0, 0, width, height);

  const random = (seed: number) => {
    let value = seed;
    return () => {
      value = (value * 1664525 + 1013904223) >>> 0;
      return value / 0x100000000;
    };
  };
  const next = random(theme.length * 971 + width + height);
  for (let index = 0; index < 44; index += 1) {
    const x = next() * width;
    const y = next() * height;
    const radius = 8 + next() * 42;
    const stain = context.createRadialGradient(x, y, 0, x, y, radius);
    stain.addColorStop(0, `${visual.floorAlt}55`);
    stain.addColorStop(1, `${visual.floorAlt}00`);
    context.fillStyle = stain;
    context.beginPath();
    context.ellipse(x, y, radius, radius * (0.25 + next() * 0.35), next() * Math.PI, 0, Math.PI * 2);
    context.fill();
  }

  context.lineWidth = 1;
  context.strokeStyle = `${visual.boundary}20`;
  for (let x = 0; x <= width; x += width / 8) {
    context.beginPath();
    context.moveTo(x, 0);
    context.lineTo(x, height);
    context.stroke();
  }
  for (let y = 0; y <= height; y += height / 6) {
    context.beginPath();
    context.moveTo(0, y);
    context.lineTo(width, y);
    context.stroke();
  }

  context.strokeStyle = `${visual.marking}75`;
  context.lineWidth = 3;
  context.setLineDash([12, 10]);
  context.strokeRect(10, 10, width - 20, height - 20);
  context.setLineDash([]);

  context.lineWidth = 5;
  const bracket = Math.min(width, height) * 0.08;
  for (const x of [10, width - 10]) {
    for (const y of [10, height - 10]) {
      const directionX = x < width / 2 ? 1 : -1;
      const directionY = y < height / 2 ? 1 : -1;
      context.beginPath();
      context.moveTo(x, y + directionY * bracket);
      context.lineTo(x, y);
      context.lineTo(x + directionX * bracket, y);
      context.stroke();
    }
  }
}
