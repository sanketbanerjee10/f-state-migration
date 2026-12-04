import { useEffect, useRef, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import {
  formatLeaderboardNumber,
  formatLeaderboardTime,
  prefersReducedMotion,
  type RankedLeaderboardPlayer,
} from './leaderboardUtils';

export function LeaderboardTable({ rows }: { readonly rows: RankedLeaderboardPlayer[] }) {
  const { t } = useTranslation();
  const wrapRef = useRef<HTMLDivElement>(null);
  const meRef = useRef<HTMLTableRowElement>(null);

  useEffect(() => {
    const wrap = wrapRef.current;
    const row = meRef.current;
    if (!wrap || !row) return undefined;

    const timeout = window.setTimeout(() => {
      const top =
        row.getBoundingClientRect().top
        - wrap.getBoundingClientRect().top
        + wrap.scrollTop
        - wrap.clientHeight / 2;
      wrap.scrollTo({
        top,
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }, 1500);

    return () => window.clearTimeout(timeout);
  }, []);

  return (
    <div className="lb-table-wrap" ref={wrapRef}>
      <table className="lb-table">
        <colgroup>
          <col className="lb-c1" />
          <col />
          <col className="lb-c3" />
          <col className="lb-c4" />
        </colgroup>
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">{t('game.leaderboard.player')}</th>
            <th scope="col">{t('game.leaderboard.score')}</th>
            <th scope="col">{t('game.leaderboard.time')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((player, index) => (
            <tr
              key={player.id}
              ref={player.isMe ? meRef : undefined}
              className={player.isMe ? 'lb-me-row' : undefined}
              style={{ '--i': index } as CSSProperties}
            >
              <td>{player.rank}</td>
              <td>
                <div className="lb-player">
                  <LeaderboardAvatar name={player.name} src={player.avatarUrl} />
                  <strong>{player.name}</strong>
                  {player.isMe && <span className="lb-tag">{t('game.leaderboard.you')}</span>}
                </div>
              </td>
              <td>{formatLeaderboardNumber(player.score)}</td>
              <td>{formatLeaderboardTime(player.time)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
