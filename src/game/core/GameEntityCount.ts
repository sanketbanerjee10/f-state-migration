import type { GameState } from './GameState';

export function getGameEntityCount(state: GameState): number {
  return (
    1 +
    state.zombies.length +
    state.items.length +
    state.gasCylinders.length +
    state.oilFirePatches.length +
    state.contaminatedObjects.length +
    state.militaryObjects.length +
    state.supportTurrets.length +
    state.projectiles.length +
    state.impacts.length +
    state.damageNumbers.length +
    state.collectionEffects.length
  );
}
