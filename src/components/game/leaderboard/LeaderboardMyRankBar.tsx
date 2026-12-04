import { useTranslation } from 'react-i18next';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import {
  formatLeaderboardNumber,
  formatLeaderboardTime,
  type CurrentLeaderboardPlayer,
  type RankedLeaderboardPlayer,
} from './leaderboardUtils';

interface LeaderboardMyRankBarProps {
  readonly me: CurrentLeaderboardPlayer;
  readonly ranked: RankedLeaderboardPlayer[];
  readonly total?: number;
}

export function LeaderboardMyRankBar({ me, ranked, total }: LeaderboardMyRankBarProps) {
  const { t } = useTranslation();
  const inTop = me.rank <= ranked.length;
  const percentile = total
    ? Math.max(1, Math.ceil((me.rank / total) * 100))
    : null;

  let goal: string | null = null;
  if (inTop) {
    const above = ranked[me.rank - 2];
    goal = above
      ? t('game.leaderboard.pointsToPass', {
          points: formatLeaderboardNumber(above.score - me.score + 1),
          rank: me.rank - 1,
        })
      : t('game.leaderboard.onTop');
  } else if (ranked.length) {
    const cutoff = ranked[ranked.length - 1];
    goal = t('game.leaderboard.pointsToReachTop', {
      points: formatLeaderboardNumber(Math.max(cutoff.score - me.score + 1, 1)),
      topN: ranked.length,
    });
  }

  return (
    <section className="lb-mebar" aria-label={t('game.leaderboard.yourRank')}>
      <div className="lb-me-main">
        <div className="lb-me-rank">#{formatLeaderboardNumber(me.rank)}</div>
        <div className="lb-me-name">
          <LeaderboardAvatar name={me.name} src={me.avatarUrl} />
          <strong>{me.name}</strong>
        </div>
        <div className="lb-me-score">
          {formatLeaderboardNumber(me.score)}
          <small>{formatLeaderboardTime(me.time)}</small>
        </div>
      </div>
      {(percentile !== null || goal) && (
        <p className="lb-me-note">
          {percentile !== null && (
            <span>{t('game.leaderboard.topPercentile', { percentile })}</span>
          )}
          {goal && <span>{goal}</span>}
        </p>
      )}
    </section>
  );
}
