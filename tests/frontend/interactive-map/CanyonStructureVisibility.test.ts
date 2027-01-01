import { describe, expect, it } from 'vitest';
import {
  getBossGroundTransitionProgress,
} from '@/lib/canyonStructureLayer';
import {
  getCanyonBossEventMode,
  isEnergyStationActive,
  isCanyonStructureVisible,
  isMilitaryCenterShieldVisible,
} from '@/lib/canyonStructureVisibility';

describe('Canyon Clash structure visibility', () => {
  it('animates the boss up from and back into the ground, including a reversed transition', () => {
    const rising = { from: 0, to: 1, startedAt: 1000 };
    expect(getBossGroundTransitionProgress(rising, 1000)).toBe(0);
    expect(getBossGroundTransitionProgress(rising, 1450)).toBeCloseTo(0.5);
    expect(getBossGroundTransitionProgress(rising, 1900)).toBe(1);

    const sinking = { from: 0.5, to: 0, startedAt: 2000 };
    expect(getBossGroundTransitionProgress(sinking, 2000)).toBe(0.5);
    expect(getBossGroundTransitionProgress(sinking, 2450)).toBeCloseTo(0.25);
    expect(getBossGroundTransitionProgress(sinking, 2900)).toBe(0);
  });

  it('shows the boss only for Minutes 5, 15, and 25', () => {
    for (const mode of ['Minute 5', 'Minute 15', 'Minute 25']) {
      expect(isCanyonStructureVisible('mutant-brute', mode)).toBe(true);
    }

    for (const mode of ['Minute 10', 'Minute 20', undefined]) {
      expect(isCanyonStructureVisible('mutant-brute', mode)).toBe(false);
    }
  });

  it('keeps other Canyon structures visible in every mode', () => {
    expect(isCanyonStructureVisible('field-hospital', 'Minute 10')).toBe(true);
    expect(isCanyonStructureVisible('field-hospital', undefined)).toBe(true);
  });

  it.each([
    ['Minute 5', 'minute5'],
    ['Minute 15', 'minute15'],
    ['Minute 25', 'minute25'],
  ] as const)('maps %s to its boss event detail key', (modeName, modeKey) => {
    expect(getCanyonBossEventMode(modeName)).toBe(modeKey);
  });

  it('does not assign boss event details to non-boss modes', () => {
    expect(getCanyonBossEventMode('Minute 10')).toBeUndefined();
    expect(getCanyonBossEventMode(undefined)).toBeUndefined();
  });

  it('shows the military center shield in Start and Minute 5 only', () => {
    expect(isMilitaryCenterShieldVisible({ kind: 'initial', name: 'Start' })).toBe(true);
    expect(isMilitaryCenterShieldVisible({ kind: 'custom', name: 'Minute 5' })).toBe(true);
    expect(isMilitaryCenterShieldVisible({ kind: 'custom', name: 'Minute 10' })).toBe(false);
    expect(isMilitaryCenterShieldVisible({ kind: 'custom', name: 'Minute 15' })).toBe(false);
    expect(isMilitaryCenterShieldVisible(undefined)).toBe(false);
  });

  it('keeps the Energy Station inactive through Minute 15 and active from Minute 20', () => {
    for (const mode of [
      { kind: 'initial' as const, name: 'Start' },
      { kind: 'custom' as const, name: 'Minute 5' },
      { kind: 'custom' as const, name: 'Minute 10' },
      { kind: 'custom' as const, name: 'Minute 15' },
    ]) {
      expect(isEnergyStationActive(mode)).toBe(false);
    }

    expect(isEnergyStationActive({ kind: 'custom', name: 'Minute 20' })).toBe(true);
    expect(isEnergyStationActive({ kind: 'custom', name: 'Minute 25' })).toBe(true);
    expect(isEnergyStationActive({ kind: 'final', name: 'End' })).toBe(true);
  });
});
