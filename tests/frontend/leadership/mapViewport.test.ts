import { describe, expect, it } from 'vitest';
import {
  calculatePinchMapView,
  constrainMapPan,
  isMapPointerTap,
} from '../../../src/lib/mapViewport';

describe('constrainMapPan', () => {
  it('recognizes a primary pointer tap but excludes drags and non-primary clicks', () => {
    expect(isMapPointerTap({ x: 10, y: 10 }, { x: 13, y: 14 }, 'mouse', 0)).toBe(true);
    expect(isMapPointerTap({ x: 10, y: 10 }, { x: 16, y: 10 }, 'mouse', 0)).toBe(false);
    expect(isMapPointerTap({ x: 10, y: 10 }, { x: 10, y: 10 }, 'mouse', 2)).toBe(false);
    expect(isMapPointerTap({ x: 10, y: 10 }, { x: 16, y: 10 }, 'touch', -1)).toBe(false);
  });

  it('keeps the map within the viewport when zoomed in', () => {
    expect(constrainMapPan({ x: 1200, y: -1000 }, 2, 1000, 800, 1000, 800))
      .toEqual({ x: 1000, y: -800 });
  });

  describe('calculatePinchMapView', () => {
    const base = {
      startZoom: 1,
      startDistance: 100,
      anchorMapPoint: { x: 500, y: 400 },
      midpointX: 600,
      midpointY: 450,
      viewportWidth: 1000,
      viewportHeight: 800,
      mapWidth: 1000,
      mapHeight: 800,
      minZoom: 0.75,
      maxZoom: 3,
    };

    it('zooms in and out around the pinch midpoint', () => {
      const zoomedIn = calculatePinchMapView({ ...base, distance: 200 });
      expect(zoomedIn.zoom).toBe(2);
      expect(zoomedIn.pan).toEqual({ x: 100, y: 50 });

      const zoomedOut = calculatePinchMapView({ ...base, distance: 50 });
      expect(zoomedOut.zoom).toBe(0.75);
      expect(zoomedOut.pan).toEqual({ x: 100, y: 50 });
    });

    it('clamps pinch zoom to the editor limits', () => {
      expect(calculatePinchMapView({ ...base, distance: 1000 }).zoom).toBe(3);
      expect(calculatePinchMapView({ ...base, distance: 1 }).zoom).toBe(0.75);
    });
  });

  it('allows panning until half of the map is off screen', () => {
    expect(constrainMapPan({ x: 600, y: -300 }, 1, 1000, 800, 1000, 500))
      .toEqual({ x: 500, y: -250 });
  });
});
