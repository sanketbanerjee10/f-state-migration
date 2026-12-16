import { queryOptions, useQuery } from '@tanstack/react-query';
import { isLeaderboardEligibleGameMode, type GameMode } from '@/game/core/GameState';
import type { LevelCampaignProgress } from '@/game/core/LevelCampaign';
import type { BossType } from '@/game/bosses/BossSystem';
import type { ZombieType } from '@/game/core/GameState';
import type { SiegeProgress } from '@/game/siege/SiegeProgress';
import { customFetch, type CustomFetchOptions } from './api-client/custom-fetch';
import type { GamePlayerAvatar } from './gamePlayerAvatar';
import type { PersonalMapRegistrationData } from './personalMapApi';

export interface GameScoreSubmission {
  gameMode: GameMode;
  score: number;
  waveCleared: number;
  waveReached: number;
  zombiesKilled: number;
  survivalTime: number;
}

export function normalizeGameScoreSubmission(
  score: GameScoreSubmission,
): GameScoreSubmission {
  return {
    ...score,
    survivalTime: Math.floor(score.survivalTime),
  };
}

export interface GameScoreSubmissionResponse {
  message: string;
  scoreReference: string;
  isPersonalBest: boolean;
  bestScore: GameLeaderboardEntry;
}

export interface GamePlayerSession {
  authenticated: true;
  username: string;
  avatar: GamePlayerAvatar;
  progress: GamePlayerProgress;
  leaderboardRecords: GamePlayerLeaderboardRecords;
}

export interface GamePlayerAccountSession {
  authenticated: true;
  username: string;
  avatar: GamePlayerAvatar;
}

export interface GamePlayerProgress {
  campaign: LevelCampaignProgress;
  siege: SiegeProgress;
  discoveries: {
    enemies: ZombieType[];
    bosses: BossType[];
  };
}

export interface GamePlayerCredentials {
  username: string;
  password: string;
}

export interface GamePlayerUsernameAvailability {
  available: boolean;
}

export interface GameLeaderboardEntry extends Omit<GameScoreSubmission, 'gameMode'> {
  playerName: string;
  avatar: GamePlayerAvatar;
  createdAt: string;
}

export interface GameLeaderboardPage {
  items: GameLeaderboardEntry[];
  total: number;
  limit: number;
  offset: number;
}

export type SiegeImpossibleLeaderboardEntry = Pick<
  GameLeaderboardEntry,
  'playerName' | 'avatar' | 'score' | 'createdAt'
> & {
  survivalTime?: number;
  elapsedSeconds?: number;
  time?: number;
};

export interface SiegeImpossibleLeaderboardPage {
  items: SiegeImpossibleLeaderboardEntry[];
  total: number;
  limit: number;
  offset: number;
}

export interface SiegeImpossibleScoreSubmissionResponse {
  message: string;
  scoreReference: string;
  isPersonalBest: boolean;
}

export interface GamePlayerBestScoreResponse {
  bestScore: GameLeaderboardEntry | null;
}

export interface GamePlayerLeaderboardRecords {
  survival: {
    rank: number | null;
    highScore: number | null;
  };
  siegeImpossible: {
    rank: number | null;
    highScore: number | null;
  };
}

export function isGamePlayerLeaderboardRecords(value: unknown): value is GamePlayerLeaderboardRecords {
  if (!value || typeof value !== 'object') return false;
  const records = value as Partial<GamePlayerLeaderboardRecords>;
  const isValidStanding = (standing: unknown) => {
    if (!standing || typeof standing !== 'object') return false;
    const item = standing as { rank?: unknown; highScore?: unknown };
    return (
      (item.rank === null || (Number.isSafeInteger(item.rank) && Number(item.rank) > 0))
      && (
        item.highScore === null
        || (Number.isSafeInteger(item.highScore) && Number(item.highScore) >= 0)
      )
      && ((item.rank === null) === (item.highScore === null))
    );
  };
  return isValidStanding(records.survival) && isValidStanding(records.siegeImpossible);
}

export interface GameLeaderboardParams {
  limit?: number;
  offset?: number;
}

const DEFAULT_LEADERBOARD_LIMIT = 20;
const DEFAULT_LEADERBOARD_OFFSET = 0;

function isGameLeaderboardEntry(value: unknown): value is GameLeaderboardEntry {
  if (!value || typeof value !== 'object') return false;
  const entry = value as Partial<GameLeaderboardEntry>;
  const avatar = entry.avatar;
  return typeof entry.playerName === 'string'
    && Number.isSafeInteger(entry.score)
    && Number.isSafeInteger(entry.waveCleared)
    && Number.isSafeInteger(entry.waveReached)
    && Number.isSafeInteger(entry.zombiesKilled)
    && Number.isSafeInteger(entry.survivalTime)
    && typeof entry.createdAt === 'string'
    && Number.isFinite(Date.parse(entry.createdAt))
    && typeof avatar === 'object'
    && avatar !== null
    && typeof avatar.style === 'string'
    && typeof avatar.seed === 'string'
    && typeof avatar.appearance === 'string'
    && typeof avatar.color === 'string'
    && typeof avatar.accessory === 'boolean'
    && typeof avatar.backgroundColor === 'string';
}

export async function submitGameScore(
  score: GameScoreSubmission,
  options?: CustomFetchOptions,
): Promise<GameScoreSubmissionResponse> {
  if (!isLeaderboardEligibleGameMode(score.gameMode)) {
    throw new Error('Level Mode is a campaign experience. Scores here don’t count toward the Survival leaderboard.');
  }

  const normalizedScore = normalizeGameScoreSubmission(score);
  const response = await customFetch<GameScoreSubmissionResponse>('/api/game/scores', {
    ...options,
    method: 'POST',
    skipAuthToken: true,
    body: JSON.stringify(normalizedScore),
  });
  if (
    typeof response.isPersonalBest !== 'boolean'
    || !isGameLeaderboardEntry(response.bestScore)
  ) {
    throw new Error('The game score service returned an invalid best-score response.');
  }
  return response;
}

export async function submitSiegeImpossibleScore(
  score: number,
  options?: CustomFetchOptions,
): Promise<SiegeImpossibleScoreSubmissionResponse> {
  if (!Number.isSafeInteger(score) || score < 0 || score > 1_000_000_000) {
    throw new RangeError('Siege Impossible score must be a non-negative integer within the score cap.');
  }
  const response = await customFetch<SiegeImpossibleScoreSubmissionResponse>(
    '/api/game/siege/impossible-scores',
    {
      ...options,
      method: 'POST',
      skipAuthToken: true,
      body: JSON.stringify({ score }),
    },
  );
  if (
    typeof response.message !== 'string'
    || typeof response.scoreReference !== 'string'
    || typeof response.isPersonalBest !== 'boolean'
  ) {
    throw new Error('The game score service returned an invalid Siege Impossible score response.');
  }
  return response;
}

export async function registerGamePlayer(
  credentials: GamePlayerCredentials,
  avatar: GamePlayerAvatar,
): Promise<GamePlayerSession> {
  return customFetch<GamePlayerSession>('/api/game/account/register', {
    method: 'POST',
    skipAuthToken: true,
    body: JSON.stringify({ ...credentials, avatar }),
  });
}

export async function registerGamePlayerAccount(
  credentials: GamePlayerCredentials,
  avatar: GamePlayerAvatar,
  personalMap?: PersonalMapRegistrationData,
): Promise<GamePlayerAccountSession> {
  return customFetch<GamePlayerAccountSession>('/api/game/account/register?scope=account', {
    method: 'POST',
    skipAuthToken: true,
    body: JSON.stringify({ ...credentials, avatar, ...(personalMap ? { personalMap } : {}) }),
  });
}

export async function checkGamePlayerUsernameAvailability(
  username: string,
  options?: CustomFetchOptions,
): Promise<GamePlayerUsernameAvailability> {
  const query = new URLSearchParams({ username });
  return customFetch<GamePlayerUsernameAvailability>(
    `/api/game/account/availability?${query}`,
    {
      ...options,
      method: 'GET',
      skipAuthToken: true,
    },
  );
}

export async function loginGamePlayer(
  credentials: GamePlayerCredentials,
): Promise<GamePlayerSession> {
  return customFetch<GamePlayerSession>('/api/game/account/login', {
    method: 'POST',
    skipAuthToken: true,
    body: JSON.stringify(credentials),
  });
}

export async function loginGamePlayerAccount(
  credentials: GamePlayerCredentials,
): Promise<GamePlayerAccountSession> {
  return customFetch<GamePlayerAccountSession>('/api/game/account/login?scope=account', {
    method: 'POST',
    skipAuthToken: true,
    body: JSON.stringify(credentials),
  });
}

export async function getGamePlayerSession(
  options?: CustomFetchOptions,
): Promise<GamePlayerSession | { authenticated: false }> {
  return customFetch<GamePlayerSession | { authenticated: false }>('/api/game/account/session', {
    ...options,
    method: 'GET',
    skipAuthToken: true,
  });
}

export async function getGamePlayerAccountSession(
  options?: CustomFetchOptions,
): Promise<GamePlayerAccountSession | { authenticated: false }> {
  return customFetch<GamePlayerAccountSession | { authenticated: false }>(
    '/api/game/account/session?scope=account',
    {
      ...options,
      method: 'GET',
      skipAuthToken: true,
    },
  );
}

export async function saveGamePlayerAvatar(
  avatar: GamePlayerAvatar,
): Promise<GamePlayerSession> {
  return customFetch<GamePlayerSession>('/api/game/account/avatar', {
    method: 'PATCH',
    skipAuthToken: true,
    body: JSON.stringify(avatar),
  });
}

export async function changeGamePlayerPassword(
  currentPassword: string,
  newPassword: string,
): Promise<{ updated: true }> {
  return customFetch<{ updated: true }>('/api/game/account/password', {
    method: 'PATCH',
    skipAuthToken: true,
    body: JSON.stringify({ currentPassword, newPassword }),
  });
}

export async function saveGamePlayerCampaignProgress(
  progress: LevelCampaignProgress,
): Promise<void> {
  await customFetch('/api/game/account/progress/campaign', {
    method: 'PUT',
    skipAuthToken: true,
    body: JSON.stringify(progress),
  });
}

export async function saveGamePlayerSiegeProgress(
  progress: SiegeProgress,
): Promise<void> {
  await customFetch('/api/game/account/progress/siege', {
    method: 'PUT',
    skipAuthToken: true,
    body: JSON.stringify(progress),
  });
}

export async function saveGamePlayerDiscoveries(
  discoveries: GamePlayerProgress['discoveries'],
): Promise<void> {
  await customFetch('/api/game/account/progress/discoveries', {
    method: 'PUT',
    skipAuthToken: true,
    body: JSON.stringify(discoveries),
  });
}

export async function logoutGamePlayer(): Promise<{ authenticated: false }> {
  return customFetch<{ authenticated: false }>('/api/game/account/logout', {
    method: 'POST',
    skipAuthToken: true,
  });
}

export async function getGameLeaderboard(
  params: GameLeaderboardParams = {},
  options?: CustomFetchOptions,
): Promise<GameLeaderboardPage> {
  const query = new URLSearchParams({
    limit: String(params.limit ?? DEFAULT_LEADERBOARD_LIMIT),
    offset: String(params.offset ?? DEFAULT_LEADERBOARD_OFFSET),
  });
  return customFetch<GameLeaderboardPage>(`/api/game/leaderboard?${query}`, {
    ...options,
    method: 'GET',
  });
}

export async function getSiegeImpossibleLeaderboard(
  params: GameLeaderboardParams = {},
  options?: CustomFetchOptions,
): Promise<SiegeImpossibleLeaderboardPage> {
  const query = new URLSearchParams({
    limit: String(params.limit ?? DEFAULT_LEADERBOARD_LIMIT),
    offset: String(params.offset ?? DEFAULT_LEADERBOARD_OFFSET),
  });
  return customFetch<SiegeImpossibleLeaderboardPage>(
    `/api/game/siege/impossible-leaderboard?${query}`,
    {
      ...options,
      method: 'GET',
    },
  );
}

export async function getGamePlayerBestScore(
  options?: CustomFetchOptions,
): Promise<GamePlayerBestScoreResponse> {
  const response = await customFetch<GamePlayerBestScoreResponse>('/api/game/account/best-score', {
    ...options,
    method: 'GET',
    skipAuthToken: true,
  });
  if (
    !response
    || !Object.prototype.hasOwnProperty.call(response, 'bestScore')
    || (response.bestScore !== null && !isGameLeaderboardEntry(response.bestScore))
  ) {
    throw new Error('The game score service returned an invalid best-score response.');
  }
  return response;
}

export async function getGamePlayerLeaderboardRecords(
  options?: CustomFetchOptions,
): Promise<GamePlayerLeaderboardRecords> {
  const response = await customFetch<GamePlayerLeaderboardRecords>(
    '/api/game/account/leaderboard-records',
    {
      ...options,
      method: 'GET',
      skipAuthToken: true,
    },
  );
  if (!isGamePlayerLeaderboardRecords(response)) {
    throw new Error('The game score service returned invalid player leaderboard records.');
  }
  return response;
}

export function getGameLeaderboardQueryOptions(params: GameLeaderboardParams = {}) {
  const normalizedParams = {
    limit: params.limit ?? DEFAULT_LEADERBOARD_LIMIT,
    offset: params.offset ?? DEFAULT_LEADERBOARD_OFFSET,
  };

  return queryOptions({
    queryKey: ['game', 'leaderboard', normalizedParams] as const,
    queryFn: ({ signal }) => getGameLeaderboard(normalizedParams, { signal }),
  });
}

export function useGameLeaderboard(
  params: GameLeaderboardParams = {},
  enabled = true,
) {
  return useQuery({
    ...getGameLeaderboardQueryOptions(params),
    enabled,
  });
}

export function useSiegeImpossibleLeaderboard(
  params: GameLeaderboardParams = {},
  enabled = true,
) {
  const normalizedParams = {
    limit: params.limit ?? DEFAULT_LEADERBOARD_LIMIT,
    offset: params.offset ?? DEFAULT_LEADERBOARD_OFFSET,
  };
  return useQuery({
    queryKey: ['game', 'siege-impossible-leaderboard', normalizedParams] as const,
    queryFn: ({ signal }) => getSiegeImpossibleLeaderboard(normalizedParams, { signal }),
    enabled,
  });
}
