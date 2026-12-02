import type { ZombieType } from '../../core/GameState';
import type { GameItemType } from '../../core/GameState';
import type { ZombieEliteModifier } from '../../core/GameState';
import { GAME_PALETTE } from '../GamePalette';

export type ZombieVisualKind = ZombieType | 'charger' | 'acidQueen' | 'hordeCaller';
export type ItemVisualKind = GameItemType;

export interface PrimitiveVisualDefinition {
  readonly geometry: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'cone' | 'pyramid';
  readonly color: string;
  readonly scale: readonly [number, number, number];
  readonly accentColor?: string;
}

export interface ItemVisualDefinition extends PrimitiveVisualDefinition {
  readonly glowColor: string;
  readonly rimColor: string;
}

export function getOrbTimerProgress(
  remainingSeconds: number,
  durationSeconds: number,
): number {
  if (
    !Number.isFinite(remainingSeconds) ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) return 0;
  return Math.min(1, Math.max(0, remainingSeconds / durationSeconds));
}

export const ZOMBIE_VISUAL_REGISTRY: Readonly<Record<ZombieVisualKind, PrimitiveVisualDefinition>> = {
  walker: { geometry: 'box', color: '#c4dc74', scale: [26, 38, 26] },
  runner: { geometry: 'box', color: '#d7a052', scale: [14, 24, 14] },
  spitter: { geometry: 'box', color: '#73aa67', scale: [20, 26, 20], accentColor: '#baff78' },
  swarm: { geometry: 'pyramid', color: '#ba8d56', scale: [12, 12, 12] },
  armoured: { geometry: 'box', color: '#7f8b8d', scale: [22, 30, 22], accentColor: '#cbd3d0' },
  brute: { geometry: 'box', color: '#9e5a4d', scale: [34, 42, 34] },
  screamer: { geometry: 'cylinder', color: '#bd8ab0', scale: [16, 16, 36], accentColor: '#d7b4d1' },
  bloater: { geometry: 'sphere', color: '#9a7552', scale: [22, 22, 22] },
  splitter: { geometry: 'sphere', color: '#879d74', scale: [24, 24, 24], accentColor: '#b0be90' },
  charger: { geometry: 'pyramid', color: '#c85d43', scale: [46, 38, 46] },
  acidQueen: { geometry: 'sphere', color: '#87bd6d', scale: [40, 40, 40], accentColor: '#d9f08f' },
  hordeCaller: { geometry: 'cylinder', color: '#8e78b1', scale: [24, 24, 44], accentColor: '#c5aaff' },
};

export const ITEM_VISUAL_REGISTRY: Readonly<Record<ItemVisualKind, ItemVisualDefinition>> = {
  health: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.health,
    glowColor: GAME_PALETTE.orbs.healthGlow,
    rimColor: GAME_PALETTE.orbs.healthRim,
    scale: [16, 16, 16],
  },
  damage: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.damage,
    glowColor: GAME_PALETTE.orbs.damageGlow,
    rimColor: GAME_PALETTE.orbs.damageRim,
    scale: [16, 16, 16],
  },
  rapidFire: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.rapidFire,
    glowColor: GAME_PALETTE.orbs.rapidFireGlow,
    rimColor: GAME_PALETTE.orbs.rapidFireRim,
    scale: [16, 16, 16],
  },
  shield: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.shield,
    glowColor: GAME_PALETTE.orbs.shieldGlow,
    rimColor: GAME_PALETTE.orbs.shieldRim,
    scale: [16, 16, 16],
  },
  bomb: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.bomb,
    glowColor: GAME_PALETTE.orbs.bombGlow,
    rimColor: GAME_PALETTE.orbs.bombRim,
    scale: [16, 16, 16],
  },
  magnet: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.magnet,
    glowColor: GAME_PALETTE.orbs.magnetGlow,
    rimColor: GAME_PALETTE.orbs.magnetRim,
    scale: [16, 16, 16],
  },
  turret: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.turret,
    glowColor: GAME_PALETTE.orbs.turretGlow,
    rimColor: GAME_PALETTE.orbs.turretRim,
    scale: [16, 16, 16],
  },
  cursed: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.cursed,
    glowColor: GAME_PALETTE.orbs.cursedGlow,
    rimColor: GAME_PALETTE.orbs.cursedRim,
    scale: [16, 16, 16],
  },
  rareGold: {
    geometry: 'sphere',
    color: GAME_PALETTE.orbs.rareGold,
    glowColor: GAME_PALETTE.orbs.rareGoldGlow,
    rimColor: GAME_PALETTE.orbs.rareGoldRim,
    scale: [16, 16, 16],
  },
};

export function getEliteRingColor(modifier?: ZombieEliteModifier): string {
  if (modifier === 'shielded') return '#74aaff';
  if (modifier === 'fast') return '#ffd166';
  if (modifier === 'regenerating') return '#77d68b';
  if (modifier === 'explosive') return '#ff7b52';
  return '#f4c95d';
}
