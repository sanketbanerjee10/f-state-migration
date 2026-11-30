import type { ArenaRendererMode } from './ArenaRendererInterface';
import type { GameMode } from '../core/GameState';

export const ARENA_RENDERER_STORAGE_KEY = 'state565.game.arenaRenderer.v1';

export function loadArenaRendererMode(
  storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage,
): ArenaRendererMode {
  if (!storage) return '2d';
  return storage.getItem(ARENA_RENDERER_STORAGE_KEY) === '3d' ? '3d' : '2d';
}

export function saveArenaRendererMode(
  storage: Pick<Storage, 'setItem'>,
  mode: ArenaRendererMode,
): void {
  storage.setItem(ARENA_RENDERER_STORAGE_KEY, mode);
}

export function resolveArenaRendererMode(
  gameMode: GameMode,
  preferredMode: ArenaRendererMode,
): ArenaRendererMode {
  if (gameMode === 'level') return '2d';
  return preferredMode;
}
