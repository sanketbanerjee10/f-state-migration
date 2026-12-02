import {
  circleOverlapsRectangle,
  getArenaObstacles,
} from '../core/ArenaGeometry';
import type { GameState, ZombieType } from '../core/GameState';
import { GAME_VISUAL_CONFIG } from '../rendering/VisualConfig';
import { getArenaCollisionObstacles } from '../arena/ArenaSystem';
import { WAVE_SPAWN_CONFIG } from '../core/GameConfig';

export { WAVE_SPAWN_CONFIG } from '../core/GameConfig';

type ZombieRadiusKey =
  | 'walkerRadius'
  | 'runnerRadius'
  | 'bruteRadius'
  | 'spitterRadius'
  | 'swarmRadius'
  | 'armouredRadius'
  | 'screamerRadius'
  | 'bloaterRadius'
  | 'splitterRadius';

const ZOMBIE_RADIUS_KEYS: Record<ZombieType, ZombieRadiusKey> = {
  walker: 'walkerRadius',
  runner: 'runnerRadius',
  brute: 'bruteRadius',
  spitter: 'spitterRadius',
  swarm: 'swarmRadius',
  armoured: 'armouredRadius',
  screamer: 'screamerRadius',
  bloater: 'bloaterRadius',
  splitter: 'splitterRadius',
};

function getZombieRadius(type: ZombieType): number {
  return GAME_VISUAL_CONFIG.entity[ZOMBIE_RADIUS_KEYS[type]];
}

interface SpawnCandidate {
  readonly index: number;
  readonly x: number;
  readonly y: number;
}

const INTERIOR_SPAWN_FRACTIONS = [0.18, 0.34, 0.5, 0.66, 0.82] as const;
const EDGE_SPAWN_FRACTIONS = [0.2, 0.5, 0.8] as const;

function getSpawnCandidates(
  state: GameState,
  radius: number,
): SpawnCandidate[] {
  const inset = radius + 8;
  const candidates: SpawnCandidate[] = [];

  for (const yFraction of INTERIOR_SPAWN_FRACTIONS) {
    for (const xFraction of INTERIOR_SPAWN_FRACTIONS) {
      candidates.push({
        index: candidates.length,
        x: state.arenaWidth * xFraction,
        y: state.arenaHeight * yFraction,
      });
    }
  }
  for (const fraction of EDGE_SPAWN_FRACTIONS) {
    const y = Math.max(
      inset,
      Math.min(state.arenaHeight - inset, state.arenaHeight * fraction),
    );
    candidates.push(
      { index: candidates.length, x: inset, y },
      { index: candidates.length + 1, x: state.arenaWidth - inset, y },
    );
  }
  for (const fraction of EDGE_SPAWN_FRACTIONS) {
    const x = Math.max(
      inset,
      Math.min(state.arenaWidth - inset, state.arenaWidth * fraction),
    );
    candidates.push(
      { index: candidates.length, x, y: inset },
      { index: candidates.length + 1, x, y: state.arenaHeight - inset },
    );
  }
  return candidates;
}

export function isValidSpawnPosition(
  state: GameState,
  position: { readonly x: number; readonly y: number },
  radius: number,
): boolean {
  if (
    !Number.isFinite(position.x) ||
    !Number.isFinite(position.y) ||
    position.x < radius ||
    position.y < radius ||
    position.x > state.arenaWidth - radius ||
    position.y > state.arenaHeight - radius ||
    Math.hypot(position.x - state.player.x, position.y - state.player.y) <
      WAVE_SPAWN_CONFIG.minimumPlayerDistance + radius
  ) {
    return false;
  }

  if (
    getArenaObstacles(
      state.arenaWidth,
      state.arenaHeight,
      getArenaCollisionObstacles(
        state.arenaObstacles,
        state.barrels,
        state.militaryObjects,
      ),
    ).some((obstacle) =>
      circleOverlapsRectangle(position, radius, obstacle),
    )
  ) {
    return false;
  }

  return state.zombies.every((zombie) =>
    Math.hypot(position.x - zombie.x, position.y - zombie.y) >=
      radius + zombie.radius + WAVE_SPAWN_CONFIG.enemySpacing,
  );
}

export function createValidSpawnPosition(
  state: GameState,
  type: ZombieType,
  radius = getZombieRadius(type),
): { readonly x: number; readonly y: number; readonly candidateIndex: number } | undefined {
  const candidates = getSpawnCandidates(state, radius).filter((candidate) =>
    isValidSpawnPosition(state, candidate, radius),
  );
  if (candidates.length === 0) return undefined;

  const withoutPrevious = candidates.filter(
    (candidate) => candidate.index !== state.wave.lastSpawnCandidateIndex,
  );
  const available = withoutPrevious.length > 0 ? withoutPrevious : candidates;
  const selected = available[Math.floor(Math.random() * available.length)];
  return {
    x: selected.x,
    y: selected.y,
    candidateIndex: selected.index,
  };
}
