import type { CSSProperties } from 'react';
import { getLeaderboardAvatarHue } from './leaderboardUtils';

interface LeaderboardAvatarProps {
  readonly name: string;
  readonly src?: string;
}

export function LeaderboardAvatar({ name, src }: LeaderboardAvatarProps) {
  if (src) {
    return <img className="lb-av lb-av-img" src={src} alt="" aria-hidden="true" />;
  }

  return (
    <span
      className="lb-av"
      style={{ '--h': getLeaderboardAvatarHue(name) } as CSSProperties}
      aria-hidden="true"
    >
      {(name || '?').charAt(0).toUpperCase()}
    </span>
  );
}
