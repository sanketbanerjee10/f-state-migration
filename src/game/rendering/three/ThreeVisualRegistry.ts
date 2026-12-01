import type { ZombieType } from '../../core/GameState';
import type { GameItemType } from '../../core/GameState';
import type { ZombieEliteModifier } from '../../core/GameState';

export type ZombieVisualKind = ZombieType | 'charger' | 'acidQueen' | 'hordeCaller';
export type ItemVisualKind = GameItemType;

export interface PrimitiveVisualDefinition {
  readonly geometry: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'cone' | 'pyramid';
  readonly color: string;
  readonly scale: readonly [number, number, number];
  readonly accentColor?: string;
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

export const ITEM_VISUAL_REGISTRY: Readonly<Record<ItemVisualKind, PrimitiveVisualDefinition>> = {
  health: { geometry: 'box', color: '#63c178', scale: [16, 16, 16], accentColor: '#ffffff' },
  damage: { geometry: 'cone', color: '#ed6a58', scale: [16, 22, 16] },
  rapidFire: { geometry: 'cylinder', color: '#e6c85c', scale: [12, 12, 20] },
  shield: { geometry: 'capsule', color: '#75a8c7', scale: [14, 18, 14] },
  bomb: { geometry: 'sphere', color: '#d78a43', scale: [18, 18, 18], accentColor: '#ffdf78' },
  magnet: { geometry: 'cylinder', color: '#9e79d6', scale: [13, 13, 13] },
  turret: { geometry: 'box', color: '#64a9a1', scale: [18, 18, 18], accentColor: '#bce9d9' },
  cursed: { geometry: 'cone', color: '#7d55a1', scale: [16, 24, 16], accentColor: '#cf9cff' },
  rareGold: { geometry: 'pyramid', color: '#e5b84f', scale: [16, 22, 16], accentColor: '#fff1a8' },
};

export function getEliteRingColor(modifier?: ZombieEliteModifier): string {
  if (modifier === 'shielded') return '#74aaff';
  if (modifier === 'fast') return '#ffd166';
  if (modifier === 'regenerating') return '#77d68b';
  if (modifier === 'explosive') return '#ff7b52';
  return '#f4c95d';
}
