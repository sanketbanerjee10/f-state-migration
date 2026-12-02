import { describe, expect, it } from 'vitest';
import { getSiegeGateAnimationState } from '../../../../src/game/siege/SiegeGateAnimation';

describe('Siege gate animation state', () => {
  it('keeps untouched gates closed and gives them a subtle ambient pulse', () => {
    const state = getSiegeGateAnimationState(0.6, null, false);

    expect(state.openProgress).toBe(0);
    expect(state.recoil).toBe(0);
    expect(state.ambientPulse).toBeGreaterThanOrEqual(0);
    expect(state.ambientPulse).toBeLessThanOrEqual(1);
  });

  it('opens a crossed gate quickly and settles the impact recoil', () => {
    const initial = getSiegeGateAnimationState(4, 4, false);
    const settling = getSiegeGateAnimationState(4.1, 4, false);
    const open = getSiegeGateAnimationState(4.7, 4, false);

    expect(initial.openProgress).toBe(0);
    expect(initial.recoil).toBe(0);
    expect(settling.openProgress).toBeGreaterThan(0);
    expect(settling.recoil).toBeGreaterThan(0);
    expect(open.openProgress).toBe(1);
    expect(open.recoil).toBe(0);
  });

  it('respects reduced motion while preserving the gate state', () => {
    const closed = getSiegeGateAnimationState(4, null, true);
    const opened = getSiegeGateAnimationState(4, 3, true);

    expect(closed).toEqual({ openProgress: 0, recoil: 0, ambientPulse: 0 });
    expect(opened).toEqual({ openProgress: 1, recoil: 0, ambientPulse: 0 });
  });
});
