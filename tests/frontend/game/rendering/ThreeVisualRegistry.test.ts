import { describe, expect, it } from 'vitest';
import {
  getOrbTimerProgress,
  ITEM_VISUAL_REGISTRY,
  ZOMBIE_VISUAL_REGISTRY,
} from '@/game/rendering/three/ThreeVisualRegistry';
import { GAME_PALETTE } from '@/game/rendering/GamePalette';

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

  it('uses spherical pickups with the 2D orb palette and glow colors', () => {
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
    expect(Object.values(ITEM_VISUAL_REGISTRY).every(({ geometry }) => geometry === 'sphere'))
      .toBe(true);
    expect(ITEM_VISUAL_REGISTRY.health).toMatchObject({
      color: GAME_PALETTE.orbs.health,
      glowColor: GAME_PALETTE.orbs.healthGlow,
      rimColor: GAME_PALETTE.orbs.healthRim,
    });
    expect(ITEM_VISUAL_REGISTRY.damage).toMatchObject({
      color: GAME_PALETTE.orbs.damage,
      glowColor: GAME_PALETTE.orbs.damageGlow,
      rimColor: GAME_PALETTE.orbs.damageRim,
    });
    expect(ITEM_VISUAL_REGISTRY.rapidFire).toMatchObject({
      color: GAME_PALETTE.orbs.rapidFire,
      glowColor: GAME_PALETTE.orbs.rapidFireGlow,
      rimColor: GAME_PALETTE.orbs.rapidFireRim,
    });
    expect(ITEM_VISUAL_REGISTRY.shield).toMatchObject({
      color: GAME_PALETTE.orbs.shield,
      glowColor: GAME_PALETTE.orbs.shieldGlow,
      rimColor: GAME_PALETTE.orbs.shieldRim,
    });
    expect(ITEM_VISUAL_REGISTRY.bomb).toMatchObject({
      color: GAME_PALETTE.orbs.bomb,
      glowColor: GAME_PALETTE.orbs.bombGlow,
      rimColor: GAME_PALETTE.orbs.bombRim,
    });
    expect(ITEM_VISUAL_REGISTRY.magnet).toMatchObject({
      color: GAME_PALETTE.orbs.magnet,
      glowColor: GAME_PALETTE.orbs.magnetGlow,
      rimColor: GAME_PALETTE.orbs.magnetRim,
    });
    expect(ITEM_VISUAL_REGISTRY.turret).toMatchObject({
      color: GAME_PALETTE.orbs.turret,
      glowColor: GAME_PALETTE.orbs.turretGlow,
      rimColor: GAME_PALETTE.orbs.turretRim,
    });
    expect(ITEM_VISUAL_REGISTRY.cursed).toMatchObject({
      color: GAME_PALETTE.orbs.cursed,
      glowColor: GAME_PALETTE.orbs.cursedGlow,
      rimColor: GAME_PALETTE.orbs.cursedRim,
    });
    expect(ITEM_VISUAL_REGISTRY.rareGold).toMatchObject({
      color: GAME_PALETTE.orbs.rareGold,
      glowColor: GAME_PALETTE.orbs.rareGoldGlow,
      rimColor: GAME_PALETTE.orbs.rareGoldRim,
    });
  });

  it('reports the visible remaining-lifetime fraction safely', () => {
    expect(getOrbTimerProgress(20, 20)).toBe(1);
    expect(getOrbTimerProgress(10, 20)).toBe(0.5);
    expect(getOrbTimerProgress(0, 20)).toBe(0);
    expect(getOrbTimerProgress(-5, 20)).toBe(0);
    expect(getOrbTimerProgress(5, 0)).toBe(0);
  });
});
