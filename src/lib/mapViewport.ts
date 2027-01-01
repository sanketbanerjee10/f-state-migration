import type { Point } from './interactiveMapData';

export function isMapPointerTap(
  start: Point | undefined,
  end: Point,
  pointerType: string,
  button: number,
): boolean {
  return Boolean(
    start
    && Math.hypot(end.x - start.x, end.y - start.y) <= 5
    && (pointerType === 'touch' || button === 0),
  );
}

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
  const scale = fitScale * zoom;
  const maxPanX = mapWidth * scale / 2;
  const maxPanY = mapHeight * scale / 2;
  const constrainedPan = {
    x: Math.max(-maxPanX, Math.min(maxPanX, pan.x)),
    y: Math.max(-maxPanY, Math.min(maxPanY, pan.y)),
  };
  return constrainedPan.x === pan.x && constrainedPan.y === pan.y ? pan : constrainedPan;
}

export interface PinchMapViewInput {
  startZoom: number;
  startDistance: number;
  distance: number;
  anchorMapPoint: Point;
  midpointX: number;
  midpointY: number;
  viewportWidth: number;
  viewportHeight: number;
  mapWidth: number;
  mapHeight: number;
  minZoom: number;
  maxZoom: number;
}

export function calculatePinchMapView({
  startZoom,
  startDistance,
  distance,
  anchorMapPoint,
  midpointX,
  midpointY,
  viewportWidth,
  viewportHeight,
  mapWidth,
  mapHeight,
  minZoom,
  maxZoom,
}: PinchMapViewInput): { zoom: number; pan: Point } {
  const zoom = Math.max(minZoom, Math.min(maxZoom, startZoom * distance / startDistance));
  const scale = Math.min(viewportWidth / mapWidth, viewportHeight / mapHeight) * zoom;
  return {
    zoom,
    pan: {
      x: midpointX - (viewportWidth - mapWidth * scale) / 2 - anchorMapPoint.x * scale,
      y: midpointY - (viewportHeight - mapHeight * scale) / 2 - anchorMapPoint.y * scale,
    },
  };
}
