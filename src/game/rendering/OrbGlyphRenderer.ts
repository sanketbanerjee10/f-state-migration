import { GAME_PALETTE } from './GamePalette';
import { drawOrbSymbol } from './OrbSymbols';
import type { GameItemType } from '../core/GameState';

interface OrbGlyphStyle {
  readonly color: string;
  readonly outlineColor: string;
  readonly accentColor: string;
}

const ORB_GLYPH_STYLE: Readonly<Record<GameItemType, OrbGlyphStyle>> = {
  health: {
    color: GAME_PALETTE.orbs.healthSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.healthRim,
  },
  damage: {
    color: GAME_PALETTE.orbs.damageSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.damageRim,
  },
  rapidFire: {
    color: GAME_PALETTE.orbs.rapidFireSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.rapidFireRim,
  },
  shield: {
    color: GAME_PALETTE.orbs.shieldSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.shieldRim,
  },
  bomb: {
    color: GAME_PALETTE.orbs.bombSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.bombRim,
  },
  magnet: {
    color: GAME_PALETTE.orbs.magnetSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.magnetAccent,
  },
  turret: {
    color: GAME_PALETTE.orbs.turretSymbol,
    outlineColor: GAME_PALETTE.orbs.turretOutline,
    accentColor: GAME_PALETTE.orbs.turretRim,
  },
  cursed: {
    color: GAME_PALETTE.orbs.cursedSymbol,
    outlineColor: GAME_PALETTE.orbs.cursedOutline,
    accentColor: GAME_PALETTE.orbs.cursedRim,
  },
  rareGold: {
    color: GAME_PALETTE.orbs.rareGoldSymbol,
    outlineColor: GAME_PALETTE.orbs.symbolOutline,
    accentColor: GAME_PALETTE.orbs.rareGoldRim,
  },
};

export function drawOrbGlyph(
  context: CanvasRenderingContext2D,
  type: GameItemType,
  x: number,
  y: number,
  size: number,
): void {
  const style = ORB_GLYPH_STYLE[type];
  drawOrbSymbol(
    context,
    type,
    x,
    y,
    size,
    style.color,
    style.outlineColor,
    style.accentColor,
  );
}
