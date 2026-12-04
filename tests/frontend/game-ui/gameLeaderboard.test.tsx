// @vitest-environment jsdom

import * as React from 'react';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameLeaderboardPanel } from '@/components/game/GameLeaderboardPanel';

const mocks = vi.hoisted(() => ({
  survivalQuery: {
    data: null as unknown,
    isPending: true,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  },
  siegeQuery: {
    data: null as unknown,
    isPending: true,
    isError: false,
    isFetching: false,
    refetch: vi.fn(),
  },
  auth: null as unknown,
}));

vi.mock('@/lib/gameApi', () => ({
  useGameLeaderboard: (_params: unknown, enabled: boolean) =>
    enabled ? mocks.survivalQuery : { ...mocks.survivalQuery, data: null, isPending: true },
  useSiegeImpossibleLeaderboard: (_params: unknown, enabled: boolean) =>
    enabled ? mocks.siegeQuery : { ...mocks.siegeQuery, data: null, isPending: true },
}));

vi.mock('@/lib/gamePlayerAvatar', () => ({
  renderGamePlayerAvatar: (avatar: { seed?: string }) => `avatar:${avatar.seed ?? 'player'}`,
}));

vi.mock('@/components/game/GamePlayerAuthProvider', () => ({
  useGamePlayerAuth: () => mocks.auth,
}));

vi.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (key: string, values?: Record<string, string | number>) => {
      const translations: Record<string, string> = {
        'game.leaderboard.title': 'Leaderboard',
        'game.leaderboard.survival': 'Survival',
        'game.leaderboard.siegeImpossible': 'Siege Impossible',
        'game.leaderboard.loading': 'Loading leaderboard…',
        'game.leaderboard.loadFailed': 'Unable to load leaderboard right now.',
        'game.leaderboard.retry': 'Retry',
        'game.leaderboard.retrying': 'Retrying…',
        'game.leaderboard.empty': 'No runs have been submitted yet.',
        'game.leaderboard.player': 'Player',
        'game.leaderboard.score': 'Score',
        'game.leaderboard.time': 'Time',
        'game.leaderboard.topThree': 'Top three players',
        'game.leaderboard.you': 'YOU',
        'game.leaderboard.yourRank': 'Your rank',
        'game.leaderboard.topPercentile': 'Top {{percentile}}%',
        'game.leaderboard.pointsToPass': '{{points}} pts to pass #{{rank}}',
        'game.leaderboard.onTop': 'You’re on top!',
        'game.leaderboard.pointsToReachTop': '{{points}} pts to reach the top {{topN}}',
        'game.leaderboard.pointsLabel': '{{score}} points',
        'game.menu.backToMenu': 'Back to menu',
      };
      return Object.entries(values ?? {}).reduce(
        (text, [name, value]) => text.replaceAll(`{{${name}}}`, String(value)),
        translations[key] ?? key,
      );
    },
  }),
}));

(globalThis as typeof globalThis & { React?: typeof React }).React = React;

const roots: Array<{ root: Root; container: HTMLDivElement }> = [];
const testAvatar = { seed: 'player' };

function makePage() {
  return {
    items: Array.from({ length: 30 }, (_, index) => ({
      playerName: `Player ${index + 1}`,
      score: 1000 - index * 10,
      waveCleared: index + 1,
      survivalTime: 300 + index,
      avatar: testAvatar,
      createdAt: `2026-01-01T00:00:${String(index).padStart(2, '0')}Z`,
    })),
    total: 150,
    limit: 30,
    offset: 0,
  };
}

function setAuthenticatedPlayer(rank: number, score: number) {
  mocks.auth = {
    account: {
      status: 'authenticated',
      username: 'Player',
      avatar: testAvatar,
      sessionError: false,
    },
    leaderboardRecords: {
      survival: { rank, highScore: score },
      siegeImpossible: { rank: null, highScore: null },
    },
  };
}

async function renderPanel() {
  const container = document.createElement('div');
  document.body.append(container);
  const root = createRoot(container);
  roots.push({ root, container });
  await act(async () => {
    root.render(<GameLeaderboardPanel />);
  });
  return container;
}

beforeEach(() => {
  mocks.survivalQuery.data = makePage();
  mocks.survivalQuery.isPending = false;
  mocks.survivalQuery.isError = false;
  mocks.survivalQuery.isFetching = false;
  mocks.siegeQuery.data = makePage();
  mocks.siegeQuery.isPending = false;
  mocks.siegeQuery.isError = false;
  mocks.siegeQuery.isFetching = false;
  setAuthenticatedPlayer(17, 840);
});

afterEach(() => {
  for (const { root, container } of roots.splice(0)) {
    act(() => root.unmount());
    container.remove();
  }
});

describe('GameLeaderboardPanel podium layout', () => {
  it('shows ranks 1–3 on the podium and only ranks 4–30 in the table', async () => {
    const container = await renderPanel();

    expect(container.querySelectorAll('.lb-stage .lb-pod')).toHaveLength(3);
    const rows = container.querySelectorAll('.lb-table tbody tr');
    expect(rows).toHaveLength(27);
    expect(rows[0]?.firstElementChild?.textContent).toBe('4');
    expect(rows[26]?.firstElementChild?.textContent).toBe('30');
    expect(container.querySelector('.lb-me-row')?.textContent).toContain('17');
    expect(container.querySelector('.game-franchise-wordmark')).not.toBeNull();
    expect(container.querySelector('.lb-header h1')?.textContent).toBe('Leaderboard');
  });

  it('shows the signed-in player goal bar outside the top 30 without highlighting a row', async () => {
    setAuthenticatedPlayer(166, 500);
    const container = await renderPanel();

    expect(container.querySelector('.lb-mebar')?.textContent).toContain('211 pts to reach the top 30');
    expect(container.querySelector('.lb-me-row')).toBeNull();
  });

  it('moves the active tab indicator with the selected leaderboard', async () => {
    const container = await renderPanel();
    const tabs = container.querySelectorAll<HTMLButtonElement>('.lb-tabs button');
    const tabGroup = container.querySelector('.lb-tabs');

    expect(tabGroup?.getAttribute('data-active')).toBe('survival');
    await act(async () => tabs[1]?.click());

    expect(tabGroup?.getAttribute('data-active')).toBe('siege-impossible');
    expect(tabs[0]?.getAttribute('aria-pressed')).toBe('false');
    expect(tabs[1]?.getAttribute('aria-pressed')).toBe('true');
  });
});
