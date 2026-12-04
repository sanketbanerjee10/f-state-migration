import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import {
  useGameLeaderboard,
  useSiegeImpossibleLeaderboard,
  type GameLeaderboardEntry,
  type SiegeImpossibleLeaderboardEntry,
} from '@/lib/gameApi';
import {
  createDefaultGamePlayerAvatar,
  getGamePlayerAvatarBackground,
  renderGamePlayerAvatar,
} from '@/lib/gamePlayerAvatar';
import { GameFranchiseWordmark } from './GameFranchiseWordmark';
import { GamePauseMoon } from './GamePauseMoon';

const PAGE_SIZE = 10;
const MAX_LEADERBOARD_OFFSET = 10_000;

interface GameLeaderboardPanelProps {
  readonly onBack?: () => void;
  readonly backLabel?: string;
}

function formatSeconds(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

function isSurvivalEntry(
  entry: GameLeaderboardEntry | SiegeImpossibleLeaderboardEntry,
): entry is GameLeaderboardEntry {
  return 'waveCleared' in entry;
}

function getSiegeTime(entry: SiegeImpossibleLeaderboardEntry): number | null {
  if ('survivalTime' in entry && typeof entry.survivalTime === 'number') {
    return entry.survivalTime;
  }
  if ('elapsedSeconds' in entry && typeof entry.elapsedSeconds === 'number') {
    return entry.elapsedSeconds;
  }
  if ('time' in entry && typeof entry.time === 'number') {
    return entry.time;
  }
  return null;
}

function formatLeaderboardTime(
  entry: GameLeaderboardEntry | SiegeImpossibleLeaderboardEntry,
): string {
  if (isSurvivalEntry(entry)) {
    return formatSeconds(entry.survivalTime);
  }
  const siegeTime = getSiegeTime(entry);
  return siegeTime === null ? '—' : formatSeconds(siegeTime);
}

export function GameLeaderboardPanel({
  onBack,
  backLabel,
}: GameLeaderboardPanelProps) {
  const { t } = useTranslation();
  const resolvedBackLabel = backLabel ?? t('game.menu.backToMenu');
  const [offset, setOffset] = useState(0);
  const [activeLeaderboard, setActiveLeaderboard] = useState<'survival' | 'siege-impossible'>('survival');
  const leaderboard = useGameLeaderboard(
    { limit: PAGE_SIZE, offset },
    activeLeaderboard === 'survival',
  );
  const siegeLeaderboard = useSiegeImpossibleLeaderboard(
    { limit: PAGE_SIZE, offset },
    activeLeaderboard === 'siege-impossible',
  );
  const isSiegeLeaderboard = activeLeaderboard === 'siege-impossible';
  const activeQuery = isSiegeLeaderboard ? siegeLeaderboard : leaderboard;
  const page = activeQuery.data;

  return (
    <section className="game-leaderboard" aria-labelledby="game-leaderboard-title">
      <header className="game-leaderboard-heading">
        <div className="game-leaderboard-brand">
          {onBack && (
            <button
              className="game-level-back-button"
              type="button"
              onClick={onBack}
              aria-label={resolvedBackLabel}
              autoFocus
            >
              <ChevronLeft size={22} aria-hidden="true" />
            </button>
          )}
          <div>
            <p className="game-dialog-wordmark">
              <GameFranchiseWordmark />
            </p>
            <h1 id="game-leaderboard-title" className="game-menu-panel-title">
              {t('game.leaderboard.title')}
            </h1>
          </div>
        </div>
        <GamePauseMoon />
      </header>
      <div className="game-leaderboard-tabs" role="group" aria-label={t('game.leaderboard.title')}>
        <button
          className="game-leaderboard-tab"
          type="button"
          aria-pressed={!isSiegeLeaderboard}
          onClick={() => {
            setOffset(0);
            setActiveLeaderboard('survival');
          }}
        >
          {t('game.leaderboard.survival')}
        </button>
        <button
          className="game-leaderboard-tab"
          type="button"
          aria-pressed={isSiegeLeaderboard}
          onClick={() => {
            setOffset(0);
            setActiveLeaderboard('siege-impossible');
          }}
        >
          {t('game.leaderboard.siegeImpossible')}
        </button>
      </div>
      {activeQuery.isPending ? (
        <p className="game-leaderboard-message" role="status">
          {t('game.leaderboard.loading')}
        </p>
      ) : activeQuery.isError ? (
        <div className="game-leaderboard-message" role="alert">
          <p>
            {t('game.leaderboard.loadFailed')}
          </p>
          <button
            className="game-menu-secondary"
            type="button"
            disabled={activeQuery.isFetching}
            onClick={() => void activeQuery.refetch()}
          >
            {t(activeQuery.isFetching ? 'game.leaderboard.retrying' : 'game.leaderboard.retry')}
          </button>
        </div>
      ) : page && page.items.length === 0 ? (
        <p className="game-leaderboard-message" role="status">
          {t('game.leaderboard.empty')}
        </p>
      ) : page ? (
        <>
          <div className="game-leaderboard-table-wrap">
            <table className="game-leaderboard-table">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">{t('game.leaderboard.player')}</th>
                  <th scope="col">{t('game.leaderboard.score')}</th>
                  <th scope="col">{t('game.leaderboard.time')}</th>
                </tr>
              </thead>
              <tbody>
                {page.items.map((entry, index) => {
                  const rank = offset + index + 1;
                  const avatar = entry.avatar ?? createDefaultGamePlayerAvatar(entry.playerName);

                  return (
                    <tr
                      className={rank <= 3 ? `game-leaderboard-top-${rank}` : undefined}
                      key={`${entry.createdAt}-${entry.playerName}-${index}`}
                    >
                      <td>
                        <span className="game-leaderboard-rank">
                          {String(rank).padStart(2, '0')}
                        </span>
                      </td>
                      <td>
                        <div className="game-leaderboard-player">
                          <img
                            src={renderGamePlayerAvatar(avatar)}
                            alt=""
                            aria-hidden="true"
                            style={{ backgroundColor: getGamePlayerAvatarBackground(avatar) }}
                          />
                          <div>
                            <strong>{entry.playerName}</strong>
                          </div>
                        </div>
                      </td>
                      <td>{entry.score.toLocaleString()}</td>
                      <td>{formatLeaderboardTime(entry)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="game-leaderboard-pagination">
            <span>
              {page.total === 0
                ? t('game.leaderboard.entries', { count: 0 })
                : t('game.leaderboard.range', {
                    start: offset + 1,
                    end: offset + page.items.length,
                    total: page.total,
                  })}
            </span>
            <div>
              <button
                className="game-menu-secondary"
                type="button"
                disabled={offset === 0 || activeQuery.isFetching}
                onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
              >
                {t('game.leaderboard.previous')}
              </button>
              <button
                className="game-menu-secondary"
                type="button"
                disabled={
                  !page ||
                  offset + PAGE_SIZE >= page.total ||
                  offset >= MAX_LEADERBOARD_OFFSET ||
                  activeQuery.isFetching
                }
                onClick={() => setOffset(Math.min(MAX_LEADERBOARD_OFFSET, offset + PAGE_SIZE))}
              >
                {t('game.leaderboard.next')}
              </button>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
