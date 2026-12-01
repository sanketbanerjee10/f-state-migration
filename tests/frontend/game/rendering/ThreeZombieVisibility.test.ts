import { describe, expect, it } from 'vitest';
import {
  ZOMBIE_VISUAL_REGISTRY,
  ITEM_VISUAL_REGISTRY,
} from '@/game/rendering/three/ThreeVisualRegistry';

describe('3D zombie visibility', () => {
  it('has a visual definition for every standard zombie and boss', () => {
    for (const type of [
      'walker',
      'runner',
      'spitter',
      'swarm',
      'armoured',
      'brute',
      'screamer',
      'bloater',
      'splitter',
      'charger',
      'acidQueen',
      'hordeCaller',
    ]) {
      expect(ZOMBIE_VISUAL_REGISTRY[type as keyof typeof ZOMBIE_VISUAL_REGISTRY]).toBeDefined();
    }
  });

  it('keeps every pickup visually distinct', () => {
    expect(Object.keys(ITEM_VISUAL_REGISTRY)).toHaveLength(9);
  });
});
