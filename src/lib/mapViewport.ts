import type { Point } from './interactiveMapData';

const MAX_MAP_PAN_LEEWAY = 48;

export function constrainMapPan(
  pan: Point,
  zoom: number,
  viewportWidth: number,
  viewportHeight: number,
  mapWidth: number,
  mapHeight: number,
): Point {
  if (viewportWidth <= 0 || viewportHeight <= 0 || mapWidth <= 0 || mapHeight <= 0) return pan;
  const fitScale = Math.min(viewportWidth / mapWidth, viewportHeight / mapHeight);
  const maxPanX = Math.max(0, (mapWidth * fitScale * zoom - viewportWidth) / 2) +
    Math.min(MAX_MAP_PAN_LEEWAY, viewportWidth * 0.08);
  const maxPanY = Math.max(0, (mapHeight * fitScale * zoom - viewportHeight) / 2) +
    Math.min(MAX_MAP_PAN_LEEWAY, viewportHeight * 0.08);
  const constrainedPan = {
    x: Math.max(-maxPanX, Math.min(maxPanX, pan.x)),
    y: Math.max(-maxPanY, Math.min(maxPanY, pan.y)),
  };
  return constrainedPan.x === pan.x && constrainedPan.y === pan.y ? pan : constrainedPan;
}
