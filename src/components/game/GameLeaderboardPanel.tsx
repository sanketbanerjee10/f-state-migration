import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronLeft } from 'lucide-react';
import {
  useGameLeaderboard,
  useSiegeImpossibleLeaderboard,
  type GameLeaderboardEntry,
  type SiegeImpossibleLeaderboardEntry,
} from '@/lib/gameApi';
import { renderGamePlayerAvatar } from '@/lib/gamePlayerAvatar';
import { GameFranchiseWordmark } from './GameFranchiseWordmark';
import { GamePauseMoon } from './GamePauseMoon';
import { useGamePlayerAuth } from './GamePlayerAuthProvider';
import {
  type CurrentLeaderboardPlayer,
  type RankedLeaderboardPlayer,
} from './leaderboard/leaderboardUtils';
import { LeaderboardMyRankBar } from './leaderboard/LeaderboardMyRankBar';
import { LeaderboardPodium } from './leaderboard/LeaderboardPodium';
import { LeaderboardTable } from './leaderboard/LeaderboardTable';
import './styles/game-leaderboard.css';

const TOP_N = 30;

interface GameLeaderboardPanelProps {
  readonly onBack?: () => void;
  readonly backLabel?: string;
}

type GameLeaderboardEntryUnion = GameLeaderboardEntry | SiegeImpossibleLeaderboardEntry;

function isSurvivalEntry(
  entry: GameLeaderboardEntryUnion,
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

function getEntryTime(entry: GameLeaderboardEntryUnion): number | null {
  return isSurvivalEntry(entry) ? entry.survivalTime : getSiegeTime(entry);
}

export function GameLeaderboardPanel({
  onBack,
  backLabel,
}: GameLeaderboardPanelProps) {
  const { t } = useTranslation();
  const { account, leaderboardRecords } = useGamePlayerAuth();
  const resolvedBackLabel = backLabel ?? t('game.menu.backToMenu');
  const [activeLeaderboard, setActiveLeaderboard] = useState<'survival' | 'siege-impossible'>('survival');
  const leaderboard = useGameLeaderboard(
    { limit: TOP_N, offset: 0 },
    activeLeaderboard === 'survival',
  );
  const siegeLeaderboard = useSiegeImpossibleLeaderboard(
    { limit: TOP_N, offset: 0 },
    activeLeaderboard === 'siege-impossible',
  );
  const isSiegeLeaderboard = activeLeaderboard === 'siege-impossible';
  const activeQuery = isSiegeLeaderboard ? siegeLeaderboard : leaderboard;
  const page = activeQuery.data;
  const entries = useMemo(() => (
    page?.items.map((entry, index) => ({
      id: `${entry.createdAt}-${entry.playerName}-${index}`,
      name: entry.playerName,
      score: entry.score,
      time: getEntryTime(entry),
      avatarUrl: renderGamePlayerAvatar(entry.avatar),
    })) ?? []
  ), [page]);

  const currentRecord = isSiegeLeaderboard
    ? leaderboardRecords?.siegeImpossible
    : leaderboardRecords?.survival;
  let me: CurrentLeaderboardPlayer | null = null;
  if (
    account.status === 'authenticated'
    && currentRecord
    && currentRecord.rank !== null
    && currentRecord.highScore !== null
  ) {
    me = {
      rank: currentRecord.rank,
      name: account.username,
      score: currentRecord.highScore,
      time: entries[currentRecord.rank - 1]?.time ?? null,
      avatarUrl: renderGamePlayerAvatar(account.avatar),
    };
  }

  const ranked: RankedLeaderboardPlayer[] = entries.map((entry, index) => ({
    ...entry,
    rank: index + 1,
    isMe: me?.rank === index + 1,
  }));
  const podiumPlayers = ranked.slice(0, 3);
  const tableRows = ranked.slice(3);
  const ready = !activeQuery.isPending && !activeQuery.isError && ranked.length > 0;
  const replayKey = activeLeaderboard;

  return (
    <main className="lb-panel" aria-labelledby="game-leaderboard-title">
      <header className="lb-header settings-header">
        <div className="settings-brand">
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
        <div className="settings-header-actions game-settings-header-actions">
          <GamePauseMoon />
        </div>
      </header>

      <div
        className="lb-tabs"
        data-active={activeLeaderboard}
        role="group"
        aria-label={t('game.leaderboard.title')}
      >
        <button
          type="button"
          aria-pressed={!isSiegeLeaderboard}
          onClick={() => setActiveLeaderboard('survival')}
        >
          {t('game.leaderboard.survival')}
        </button>
        <button
          type="button"
          aria-pressed={isSiegeLeaderboard}
          onClick={() => setActiveLeaderboard('siege-impossible')}
        >
          {t('game.leaderboard.siegeImpossible')}
        </button>
      </div>

      {activeQuery.isPending ? (
        <p className="lb-message" role="status">
          {t('game.leaderboard.loading')}
        </p>
      ) : activeQuery.isError ? (
        <div className="lb-message" role="alert">
          <p>{t('game.leaderboard.loadFailed')}</p>
          <button
            type="button"
            disabled={activeQuery.isFetching}
            onClick={() => void activeQuery.refetch()}
          >
            {t(activeQuery.isFetching ? 'game.leaderboard.retrying' : 'game.leaderboard.retry')}
          </button>
        </div>
      ) : ranked.length === 0 ? (
        <p className="lb-message" role="status">
          {t('game.leaderboard.empty')}
        </p>
      ) : ready ? (
        <>
          <LeaderboardPodium key={`podium-${replayKey}`} players={podiumPlayers} />
          <LeaderboardTable key={`table-${replayKey}`} rows={tableRows} />
          {me && (
            <LeaderboardMyRankBar
              key={`me-${replayKey}`}
              me={me}
              ranked={ranked}
              total={page?.total}
            />
          )}
        </>
      ) : null}
    </main>
  );
}
