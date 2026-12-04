export interface RankedLeaderboardPlayer {
  readonly id: string;
  readonly name: string;
  readonly score: number;
  readonly time: number | null;
  readonly avatarUrl: string;
  readonly rank: number;
  readonly isMe: boolean;
}

export interface CurrentLeaderboardPlayer {
  readonly rank: number;
  readonly name: string;
  readonly score: number;
  readonly time: number | null;
  readonly avatarUrl: string;
}

export function formatLeaderboardNumber(value: number): string {
  return value.toLocaleString();
}

export function formatLeaderboardTime(seconds: number | null | undefined): string {
  if (seconds == null) return '—';
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

export function getLeaderboardAvatarHue(name = '?'): number {
  return [...name].reduce((hue, character) => (hue * 31 + character.charCodeAt(0)) % 360, 7);
}

export function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
