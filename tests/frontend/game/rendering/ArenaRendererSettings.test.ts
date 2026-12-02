import { describe, expect, it, vi } from 'vitest';
import {
  ARENA_RENDERER_STORAGE_KEY,
  loadArenaRendererMode,
  resolveArenaRendererMode,
  saveArenaRendererMode,
} from '@/game/rendering/ArenaRendererSettings';

describe('ArenaRendererSettings', () => {
  it('defaults to 2D and ignores invalid saved values', () => {
    expect(loadArenaRendererMode({
      getItem: vi.fn(() => null),
    })).toBe('2d');
    expect(loadArenaRendererMode({
      getItem: vi.fn(() => 'invalid'),
    })).toBe('2d');
  });

  it('loads and saves the local-only renderer preference', () => {
    const setItem = vi.fn();
    saveArenaRendererMode({ setItem }, '3d');
    expect(setItem).toHaveBeenCalledWith(ARENA_RENDERER_STORAGE_KEY, '3d');
    expect(loadArenaRendererMode({
      getItem: vi.fn((key: string) =>
        key === ARENA_RENDERER_STORAGE_KEY ? '3d' : null,
      ),
    })).toBe('3d');
  });

  it('honors the renderer preference for campaign and survival', () => {
    expect(resolveArenaRendererMode('level', '3d')).toBe('3d');
    expect(resolveArenaRendererMode('level', '2d')).toBe('2d');
    expect(resolveArenaRendererMode('survival', '3d')).toBe('3d');
  });
});
