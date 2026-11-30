import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

function sourceFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = resolve(directory, name);
    return statSync(path).isDirectory()
      ? sourceFiles(path)
      : /\.(ts|tsx)$/.test(name)
        ? [path]
        : [];
  });
}

describe('Three.js simulation boundary', () => {
  it('does not import Three.js from the simulation directories', () => {
    const roots = [
      resolve(process.cwd(), 'src/game/core'),
      resolve(process.cwd(), 'src/game/waves'),
      resolve(process.cwd(), 'src/game/enemies'),
      resolve(process.cwd(), 'src/game/bosses'),
      resolve(process.cwd(), 'src/game/modifiers'),
    ];
    for (const root of roots) {
      for (const file of sourceFiles(root)) {
        expect(readFileSync(file, 'utf8')).not.toMatch(
          /from ['"]three['"]/,
        );
      }
    }
  });

  it('renders the live authoritative state without frame snapshots', () => {
    const engine = readFileSync(
      resolve(process.cwd(), 'src/game/core/GameEngine.ts'),
      'utf8',
    );
    const renderMethod = engine.slice(
      engine.indexOf('private render(): void'),
    );
    expect(renderMethod).toContain('this.gameState');
    expect(renderMethod).not.toContain('createGameStateSnapshot');
  });
});
