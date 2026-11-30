import { describe, expect, it } from 'vitest';
import { ITEM_VISUAL_REGISTRY, ZOMBIE_VISUAL_REGISTRY } from '@/game/rendering/three/ThreeVisualRegistry';

describe('Three visual registry', () => {
  it('defines every standard zombie and boss shape', () => {
    expect(Object.keys(ZOMBIE_VISUAL_REGISTRY)).toEqual([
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
    ]);
  });

  it('defines a distinct shape for every collectible type', () => {
    expect(Object.keys(ITEM_VISUAL_REGISTRY)).toEqual([
      'health',
      'damage',
      'rapidFire',
      'shield',
      'bomb',
      'magnet',
      'turret',
      'cursed',
      'rareGold',
    ]);
  });
});
