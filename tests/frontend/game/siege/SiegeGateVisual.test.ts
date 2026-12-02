import { describe, expect, it } from 'vitest';
import {
  getSiegeGateVisualColor,
  getSiegeGateVisualTier,
  getSiegeGateVisualType,
} from '../../../../src/game/siege/SiegeGateVisual';

describe('Siege gate visual mapping', () => {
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
