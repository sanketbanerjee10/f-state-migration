// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import {
  SiegeGateVisual,
  getSiegeGatePostBoundaries,
  getSiegeGateVisualColor,
  getSiegeGateVisualTier,
  getSiegeGateVisualType,
} from '../../../../src/game/siege/SiegeGateVisual';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Siege gate visual mapping', () => {
  it('omits posts when a gate row has no gates', () => {
    expect(getSiegeGatePostBoundaries([], 3)).toEqual([]);
  });

  it('places ground arrows above the road tile surface', () => {
    const context = {
      clearRect: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 100 })),
      strokeText: vi.fn(),
      fillText: vi.fn(),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);

    const visual = new SiegeGateVisual({
      type: 'add',
      text: '+5',
      color: '#4fbf7f',
      tier: 1,
      width: 3,
    });

    try {
      const guide = visual.group.children.find((child) =>
        child instanceof THREE.Mesh && child.position.z === -3.5,
      );
      expect(guide).toBeInstanceOf(THREE.Mesh);
      expect(guide?.position.y).toBeGreaterThan(0.182);
    } finally {
      visual.dispose();
    }
  });

  it('omits posts inside a gate that spans multiple lanes', () => {
    expect(getSiegeGatePostBoundaries([{ lane: 0, span: 3 }], 3)).toEqual([0, 3]);
    expect(getSiegeGatePostBoundaries([{ lane: 1, span: 2 }], 4)).toEqual([0, 1, 3, 4]);
  });

  it('keeps posts between separate gates and at their edges', () => {
    expect(getSiegeGatePostBoundaries([
      { lane: 0, span: 2 },
      { lane: 2, span: 1 },
    ], 3)).toEqual([0, 2, 3]);
  });

  it('uses distinct styles for the core arithmetic operations', () => {
    expect(getSiegeGateVisualType('add', 5)).toBe('add');
    expect(getSiegeGateVisualType('mul', 2)).toBe('multiply');
    expect(getSiegeGateVisualType('sub', 5)).toBe('subtract');
    expect(getSiegeGateVisualType('div', 2)).toBe('divide');
  });

  it('uses the visual-design palette unless a level supplies an override', () => {
    expect(getSiegeGateVisualColor('add')).toBe('#4fbf7f');
    expect(getSiegeGateVisualColor('multiply')).toBe('#d9a441');
    expect(getSiegeGateVisualColor('subtract')).toBe('#c8505a');
    expect(getSiegeGateVisualColor('divide')).toBe('#8a63c8');
    expect(getSiegeGateVisualColor('special')).toBe('#4aa8c8');
    expect(getSiegeGateVisualColor('neutral')).toBe('#8794a3');
  });

  it('maps percentage gates according to their sign and advanced operations to special', () => {
    expect(getSiegeGateVisualType('pct', 20)).toBe('multiply');
    expect(getSiegeGateVisualType('pct', -20)).toBe('subtract');
    for (const operation of ['sqrt', 'mod', 'fact', 'log', 'abs', 'sin', 'fib'] as const) {
      expect(getSiegeGateVisualType(operation, 2)).toBe('special');
    }
  });

  it('raises visual tier with gate magnitude without changing its effect', () => {
    expect(getSiegeGateVisualTier('add', 4)).toBe(1);
    expect(getSiegeGateVisualTier('add', 5)).toBe(2);
    expect(getSiegeGateVisualTier('add', 10)).toBe(3);
    expect(getSiegeGateVisualTier('mul', 1.4)).toBe(1);
    expect(getSiegeGateVisualTier('mul', 1.5)).toBe(2);
    expect(getSiegeGateVisualTier('mul', 3)).toBe(3);
  });
});

describe('Siege mystery gate labels', () => {
  it('flips from the mystery marker to the revealed value', () => {
    const drawnTexts: string[] = [];
    const context = {
      clearRect: vi.fn(),
      measureText: vi.fn((text: string) => ({ width: text.length * 100 })),
      strokeText: vi.fn((text: string) => drawnTexts.push(text)),
      fillText: vi.fn((text: string) => drawnTexts.push(text)),
    } as unknown as CanvasRenderingContext2D;
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(context);

    const visual = new SiegeGateVisual({
      type: 'neutral',
      text: '?',
      color: '#8794a3',
      tier: 1,
      width: 3,
    }, 2);

    try {
      expect(visual.group.userData.gateIndex).toBe(2);
      expect(drawnTexts).toContain('?');
      visual.revealLabel('+10');
      visual.collect();
      visual.update(0.1, 0.1);
      expect(drawnTexts).not.toContain('+10');

      visual.update(0.1, 0.2);
      expect(drawnTexts).toContain('+10');
    } finally {
      visual.dispose();
    }
  });
});
