import { describe, expect, it } from 'vitest';
import { calculatePinchMapView, constrainMapPan } from '../../../src/lib/mapViewport';

describe('constrainMapPan', () => {
  it('keeps the map within the viewport when zoomed in', () => {
    expect(constrainMapPan({ x: 900, y: -700 }, 2, 1000, 800, 1000, 800))
      .toEqual({ x: 548, y: -448 });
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

  it('allows limited panning when map dimensions are smaller than the viewport', () => {
    expect(constrainMapPan({ x: 300, y: -250 }, 1, 1000, 800, 1000, 500))
      .toEqual({ x: 48, y: -48 });
  });
});
