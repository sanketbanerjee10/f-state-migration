import { useEffect, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { LeaderboardAvatar } from './LeaderboardAvatar';
import { formatLeaderboardNumber, prefersReducedMotion, type RankedLeaderboardPlayer } from './leaderboardUtils';
import { useLeaderboardCountUp } from './useLeaderboardCountUp';

const SLOTS = [
  { index: 1, className: 'lb-p2' },
  { index: 0, className: 'lb-p1' },
  { index: 2, className: 'lb-p3' },
] as const;

const COUNT_DELAY: Record<number, number> = { 1: 1050, 2: 800, 3: 550 };
const CONFETTI_COLORS = ['#ffcf5c', '#ff5fa2', '#4cc9ff', '#b9a8ff', '#ffffff'];

interface ConfettiBit {
  readonly id: number;
  readonly style: CSSProperties & {
    '--dx': string;
    '--dy': string;
    '--r': string;
  };
}

function Crown() {
  return (
    <svg className="lb-crown" viewBox="0 0 40 28" aria-hidden="true">
      <path
        d="M2 8l9 7 9-13 9 13 9-7-4 18H6z"
        fill="#ffcf5c"
        stroke="#b8860b"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
      <circle cx="20" cy="18" r="2.4" fill="#ff5fa2" />
    </svg>
  );
}

function Confetti() {
  const [live, setLive] = useState(false);
  const [bits] = useState<ConfettiBit[]>(() =>
    Array.from({ length: 30 }, (_, index) => {
      const angle = Math.random() * Math.PI * 2;
      const distance = 70 + Math.random() * 120;
      return {
        id: index,
        style: {
          background: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
          '--dx': `${Math.cos(angle) * distance}px`,
          '--dy': `${Math.sin(angle) * distance - 40}px`,
          '--r': `${Math.random() * 720 - 360}deg`,
          animationDelay: `${Math.random() * 0.12}s`,
        },
      };
    }),
  );

  useEffect(() => {
    if (prefersReducedMotion()) return undefined;
    const start = window.setTimeout(() => setLive(true), 1500);
    const stop = window.setTimeout(() => setLive(false), 3300);
    return () => {
      window.clearTimeout(start);
      window.clearTimeout(stop);
    };
  }, []);

  if (!live) return null;
  return (
    <div className="lb-confetti" aria-hidden="true">
      {bits.map((bit) => <i key={bit.id} className="lb-bit" style={bit.style} />)}
    </div>
  );
}

function PodiumSlot({
  player,
  className,
}: {
  readonly player: RankedLeaderboardPlayer;
  readonly className: string;
}) {
  const { t } = useTranslation();
  const isFirst = player.rank === 1;
  const score = useLeaderboardCountUp(player.score, { delay: COUNT_DELAY[player.rank] });

  return (
    <div className={`lb-pod ${className}`}>
      <div className="lb-pinfo">
        <div className="lb-avw">
          {isFirst && (
            <>
              <span className="lb-rays" aria-hidden="true" />
              <Crown />
            </>
          )}
          <LeaderboardAvatar name={player.name} src={player.avatarUrl} />
          <span className="lb-medal" aria-hidden="true">{player.rank}</span>
        </div>
        <div className="lb-pname">
          {player.name}
          {player.isMe && <span className="lb-tag">{t('game.leaderboard.you')}</span>}
        </div>
        <div
          className="lb-pscore"
          aria-label={t('game.leaderboard.pointsLabel', { score: formatLeaderboardNumber(player.score) })}
        >
          {formatLeaderboardNumber(score)}
        </div>
      </div>
      <div className="lb-block"><b>{player.rank}</b></div>
    </div>
  );
}

export function LeaderboardPodium({ players }: { readonly players: RankedLeaderboardPlayer[] }) {
  const { t } = useTranslation();

  return (
    <section className="lb-stage" aria-label={t('game.leaderboard.topThree')}>
      {SLOTS.map(({ index, className }) => {
        const player = players[index];
        return player ? (
          <PodiumSlot key={player.id} player={player} className={className} />
        ) : null;
      })}

      <span className="lb-spark" style={{ left: '30%', top: 46, animationDelay: '1.8s' }}>✦</span>
      <span className="lb-spark" style={{ left: '66%', top: 30, animationDelay: '2.4s' }}>✦</span>
      <span className="lb-spark" style={{ left: '57%', top: 96, animationDelay: '3s', fontSize: 10 }}>✦</span>
      <span className="lb-spark" style={{ left: '41%', top: 110, animationDelay: '2.1s', fontSize: 11 }}>✦</span>

      <Confetti />
    </section>
  );
}
