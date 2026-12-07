import { describe, expect, it } from 'vitest';
import { constrainMapPan } from '../../../src/lib/mapViewport';

describe('constrainMapPan', () => {
  it('keeps the map within the viewport when zoomed in', () => {
    expect(constrainMapPan({ x: 900, y: -700 }, 2, 1000, 800, 1000, 800))
      .toEqual({ x: 548, y: -448 });
  });

  it('allows limited panning when map dimensions are smaller than the viewport', () => {
    expect(constrainMapPan({ x: 300, y: -250 }, 1, 1000, 800, 1000, 500))
      .toEqual({ x: 48, y: -48 });
  });
});
