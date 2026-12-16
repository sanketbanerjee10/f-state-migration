import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  forgetGamePlayerBestScoreCache,
  getLocallyStoredGamePlayerBestScore,
  loadGamePlayerBestScore,
  recordGameScoreIfPersonalBest,
  refreshGamePlayerBestScore,
  retryPendingGameScore,
} from '@/lib/gameScoreTracker';
import {
  getGamePlayerAccountSession,
  getGamePlayerSession,
  getGamePlayerLeaderboardRecords,
  loginGamePlayer,
  loginGamePlayerAccount,
  logoutGamePlayer,
  changeGamePlayerPassword,
  registerGamePlayer,
  registerGamePlayerAccount,
  saveGamePlayerCampaignProgress,
  saveGamePlayerAvatar,
  saveGamePlayerDiscoveries,
  saveGamePlayerSiegeProgress,
  type GameLeaderboardEntry,
  type GamePlayerAccountSession,
  type GamePlayerSession,
  type GamePlayerProgress,
  type GamePlayerLeaderboardRecords,
  type GameScoreSubmission,
} from '@/lib/gameApi';
import {
  isGamePlayerRecordsCacheFresh,
  readGamePlayerRecordsCache,
  writeGamePlayerRecordsCache,
} from '@/lib/gamePlayerRecordsCache';
import type { GamePlayerAvatar } from '@/lib/gamePlayerAvatar';
import type { PersonalMapRegistrationData } from '@/lib/personalMapApi';
import {
  createDefaultLevelCampaignProgress,
  LEVEL_CAMPAIGN_STORAGE_KEY,
  readLevelCampaignProgress,
  saveLevelCampaignProgress as saveLocalCampaignProgress,
} from '@/game/core/LevelCampaign';
import {
  createDefaultSiegeProgress,
  SIEGE_PROGRESS_STORAGE_KEY,
  readSiegeProgress,
  saveSiegeProgress as saveLocalSiegeProgress,
} from '@/game/siege/SiegeProgress';
import { readImpossibleBestScore, syncImpossibleBestScore } from '@/game/siege/SiegeScore';
import {
  BOSS_DISCOVERY_STORAGE_KEY,
  ENEMY_DISCOVERY_STORAGE_KEY,
  getEnemyDiscoveryStorage,
  readDiscoveredBosses,
  readDiscoveredEnemies,
  writeDiscoveredBosses,
  writeDiscoveredEnemies,
} from '@/game/discovery/EnemyDiscovery';

type GamePlayerAccountState =
  | { status: 'loading'; username: null; avatar: null; sessionError: false }
  | { status: 'guest'; username: null; avatar: null; sessionError: boolean }
  | { status: 'authenticated'; username: string; avatar: GamePlayerAvatar; sessionError: false };

export type GamePlayerBestScoreState =
  | { status: 'loading'; score: null; error: null }
  | { status: 'ready'; score: GameLeaderboardEntry | null; error: null }
  | { status: 'error'; score: null; error: unknown };

interface GamePlayerAuthContextValue {
  account: GamePlayerAccountState;
  bestScore: GamePlayerBestScoreState;
  leaderboardRecords: GamePlayerLeaderboardRecords | null;
  playerProgress: GamePlayerProgress | null;
  createAccount: (
    username: string,
    password: string,
    avatar: GamePlayerAvatar,
    personalMap?: PersonalMapRegistrationData,
  ) => Promise<void>;
  signIn: (username: string, password: string) => Promise<void>;
  updateAvatar: (avatar: GamePlayerAvatar) => Promise<void>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<void>;
  signOut: () => Promise<void>;
  saveCampaignProgress: (progress: GamePlayerProgress['campaign']) => Promise<void>;
  saveSiegeProgress: (progress: GamePlayerProgress['siege']) => Promise<void>;
  saveDiscoveries: (discoveries: GamePlayerProgress['discoveries']) => Promise<void>;
  refreshBestScore: () => Promise<void>;
  refreshLeaderboardRecords: () => Promise<void>;
  recordScoreIfBest: (score: GameScoreSubmission) => Promise<{
    submitted: boolean;
    isPersonalBest: boolean;
    bestScore: GameLeaderboardEntry | null;
  }>;
}

const GamePlayerAuthContext = createContext<GamePlayerAuthContextValue | null>(null);
const PENDING_PROGRESS_KEY_PREFIX = 'state565.gameProgressPending.v1.';
const LOCAL_PROGRESS_OWNER_KEY = 'state565.gameProgressOwner.v1';

type PendingGamePlayerProgress = Partial<GamePlayerProgress>;

function getPendingProgressKey(username: string): string {
  return `${PENDING_PROGRESS_KEY_PREFIX}${encodeURIComponent(username.trim().toLowerCase())}`;
}

function readPendingProgress(username: string): PendingGamePlayerProgress {
  try {
    const raw = localStorage.getItem(getPendingProgressKey(username));
    if (!raw) return {};
    const value: unknown = JSON.parse(raw);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    return value as PendingGamePlayerProgress;
  } catch (error) {
    console.error('Unable to read pending player progress from browser storage.', error);
    return {};
  }
}

function writePendingProgress(
  username: string,
  progress: PendingGamePlayerProgress,
): void {
  try {
    const key = getPendingProgressKey(username);
    if (Object.keys(progress).length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(progress));
  } catch (error) {
    console.error('Unable to persist pending player progress in browser storage.', error);
  }
}

function readLocalPlayerProgress(): GamePlayerProgress {
  const discoveryStorage = getEnemyDiscoveryStorage();
  return {
    campaign: readLevelCampaignProgress(),
    siege: readSiegeProgress(),
    discoveries: {
      enemies: [...readDiscoveredEnemies(discoveryStorage)],
      bosses: [...readDiscoveredBosses(discoveryStorage)],
    },
  };
}

function hasSavedPlayerProgress(progress: GamePlayerProgress): boolean {
  return progress.campaign.highestUnlockedLevel > 1
    || progress.campaign.completedLevelIds.length > 0
    || Object.keys(progress.campaign.bestTimes).length > 0
    || Object.keys(progress.campaign.bestScores).length > 0
    || progress.campaign.statPoints > 0
    || progress.campaign.rarePoints > 0
    || Object.values(progress.campaign.standardAttributeLevels).some((level) => level > 0)
    || Object.keys(progress.siege.levels).length > 0
    || progress.discoveries.enemies.length > 0
    || progress.discoveries.bosses.length > 0;
}

function applyPlayerProgressLocally(progress: GamePlayerProgress): void {
  saveLocalCampaignProgress(progress.campaign);
  saveLocalSiegeProgress(progress.siege);
  const storage = getEnemyDiscoveryStorage();
  writeDiscoveredEnemies(storage, progress.discoveries.enemies);
  writeDiscoveredBosses(storage, progress.discoveries.bosses);
}

function clearLocalPlayerProgress(): void {
  localStorage.removeItem(LEVEL_CAMPAIGN_STORAGE_KEY);
  localStorage.removeItem(SIEGE_PROGRESS_STORAGE_KEY);
  localStorage.removeItem(ENEMY_DISCOVERY_STORAGE_KEY);
  localStorage.removeItem(BOSS_DISCOVERY_STORAGE_KEY);
}

function hasHigherLocalPlayerScore(
  username: string,
  records: GamePlayerLeaderboardRecords,
): boolean {
  const localSurvivalScore = getLocallyStoredGamePlayerBestScore(username);
  const localSiegeImpossibleScore = readImpossibleBestScore();
  return (
    (localSurvivalScore !== null
      && (records.survival.highScore === null || localSurvivalScore > records.survival.highScore))
    || (localSiegeImpossibleScore !== null
      && (records.siegeImpossible.highScore === null
        || localSiegeImpossibleScore > records.siegeImpossible.highScore))
  );
}

function isFullGamePlayerSession(
  session: GamePlayerSession | GamePlayerAccountSession | { authenticated: false },
): session is GamePlayerSession {
  return 'progress' in session && 'leaderboardRecords' in session;
}

export function GamePlayerAuthProvider({
  children,
  includeGameData = true,
}: {
  readonly children: ReactNode;
  readonly includeGameData?: boolean;
}) {
  const [account, setAccount] = useState<GamePlayerAccountState>({
    status: 'loading',
    username: null,
    avatar: null,
    sessionError: false,
  });
  const [bestScore, setBestScore] = useState<GamePlayerBestScoreState>({
    status: 'loading',
    score: null,
    error: null,
  });
  const [leaderboardRecords, setLeaderboardRecords] = useState<GamePlayerLeaderboardRecords | null>(null);
  const [playerProgress, setPlayerProgress] = useState<GamePlayerProgress | null>(null);

  const applyLeaderboardRecords = useCallback((
    username: string,
    records: GamePlayerLeaderboardRecords,
  ) => {
    setLeaderboardRecords(records);
    writeGamePlayerRecordsCache(username, records);
    syncImpossibleBestScore(records.siegeImpossible.highScore);
  }, []);

  const hydratePlayerProgress = useCallback(async (
    username: string,
    serverProgress: GamePlayerProgress,
    importLegacyProgress = true,
  ) => {
    let resolvedProgress = serverProgress;
    let localProgress: GamePlayerProgress = {
      campaign: createDefaultLevelCampaignProgress(),
      siege: createDefaultSiegeProgress(),
      discoveries: { enemies: [], bosses: [] },
    };
    try {
      localProgress = readLocalPlayerProgress();
    } catch (error) {
      console.error('Unable to read local player progress before hydration.', error);
    }
    const normalizedUsername = username.trim().toLowerCase();
    let localProgressOwner: string | null = null;
    try {
      localProgressOwner = localStorage.getItem(LOCAL_PROGRESS_OWNER_KEY);
    } catch (error) {
      console.error('Unable to read the local player-progress owner.', error);
    }
    const canImportLocalProgress = localProgressOwner === null
      || localProgressOwner === normalizedUsername;
    const importedLegacyProgress = importLegacyProgress
      && canImportLocalProgress
      && !hasSavedPlayerProgress(serverProgress)
      && hasSavedPlayerProgress(localProgress);
    if (importedLegacyProgress) resolvedProgress = localProgress;

    const pending = readPendingProgress(username);
    resolvedProgress = {
      campaign: pending.campaign ?? resolvedProgress.campaign,
      siege: pending.siege ?? resolvedProgress.siege,
      discoveries: pending.discoveries ?? resolvedProgress.discoveries,
    };
    try {
      clearLocalPlayerProgress();
      applyPlayerProgressLocally(resolvedProgress);
    } catch (error) {
      console.error('Unable to hydrate player progress into browser storage.', error);
    }
    try {
      localStorage.setItem(LOCAL_PROGRESS_OWNER_KEY, normalizedUsername);
    } catch (error) {
      console.error('Unable to mark the local player-progress owner.', error);
    }
    setPlayerProgress(resolvedProgress);

    const nextPending: PendingGamePlayerProgress = { ...pending };
    const shouldUploadCampaign = importedLegacyProgress || pending.campaign !== undefined;
    const shouldUploadSiege = importedLegacyProgress || pending.siege !== undefined;
    const shouldUploadDiscoveries = importedLegacyProgress || pending.discoveries !== undefined;
    if (shouldUploadCampaign) {
      try {
        await saveGamePlayerCampaignProgress(resolvedProgress.campaign);
        delete nextPending.campaign;
      } catch (error) {
        nextPending.campaign = resolvedProgress.campaign;
        console.error('Unable to sync campaign progress after sign-in.', error);
      }
    }
    if (shouldUploadSiege) {
      try {
        await saveGamePlayerSiegeProgress(resolvedProgress.siege);
        delete nextPending.siege;
      } catch (error) {
        nextPending.siege = resolvedProgress.siege;
        console.error('Unable to sync Siege progress after sign-in.', error);
      }
    }
    if (shouldUploadDiscoveries) {
      try {
        await saveGamePlayerDiscoveries(resolvedProgress.discoveries);
        delete nextPending.discoveries;
      } catch (error) {
        nextPending.discoveries = resolvedProgress.discoveries;
        console.error('Unable to sync guide discoveries after sign-in.', error);
      }
    }
    writePendingProgress(username, nextPending);
  }, []);

  const loadBestScore = useCallback(async (username: string) => {
    setBestScore({ status: 'loading', score: null, error: null });
    try {
      const score = await loadGamePlayerBestScore(username);
      setBestScore({ status: 'ready', score, error: null });
    } catch (error) {
      setBestScore({ status: 'error', score: null, error });
    }
  }, []);

  useEffect(() => {
    let active = true;
    const loadSession = includeGameData ? getGamePlayerSession() : getGamePlayerAccountSession();
    loadSession.then(async (session) => {
      if (!active) return;
      if (session.authenticated) {
        if (includeGameData && isFullGamePlayerSession(session)) {
          await hydratePlayerProgress(session.username, session.progress);
          if (!active) return;
        }
        setAccount({
          status: 'authenticated',
          username: session.username,
          avatar: session.avatar,
          sessionError: false,
        });
        if (includeGameData && isFullGamePlayerSession(session)) {
          applyLeaderboardRecords(session.username, session.leaderboardRecords);
          void loadBestScore(session.username);
        } else {
          setPlayerProgress(null);
          setLeaderboardRecords(null);
          setBestScore({ status: 'ready', score: null, error: null });
        }
      } else {
        setPlayerProgress(null);
        setLeaderboardRecords(null);
        setAccount({ status: 'guest', username: null, avatar: null, sessionError: false });
        setBestScore({ status: 'ready', score: null, error: null });
      }
    }).catch(() => {
      if (!active) return;
      setAccount({
        status: 'guest',
        username: null,
        avatar: null,
        sessionError: true,
      });
      setBestScore({ status: 'error', score: null, error: new Error('Could not load player session.') });
    });
    return () => {
      active = false;
    };
  }, [applyLeaderboardRecords, hydratePlayerProgress, includeGameData, loadBestScore]);

  useEffect(() => {
    if (!includeGameData || account.status !== 'authenticated' || bestScore.status !== 'ready') return;

    const retryPending = () => {
      if (!navigator.onLine) return;
      void retryPendingGameScore(account.username).catch((error: unknown) => {
        console.error('Unable to retry the pending game best score.', error);
      });
    };
    retryPending();
    window.addEventListener('online', retryPending);
    return () => window.removeEventListener('online', retryPending);
  }, [account, bestScore.status, includeGameData]);

  useEffect(() => {
    if (!includeGameData || account.status !== 'authenticated' || !navigator.onLine) return;
    const pending = readPendingProgress(account.username);
    const retryPending = async () => {
      const current = readPendingProgress(account.username);
      if (current.campaign) {
        try {
          await saveGamePlayerCampaignProgress(current.campaign);
          delete current.campaign;
        } catch (error) {
          console.error('Unable to retry pending campaign progress.', error);
        }
      }
      if (current.siege) {
        try {
          await saveGamePlayerSiegeProgress(current.siege);
          delete current.siege;
        } catch (error) {
          console.error('Unable to retry pending Siege progress.', error);
        }
      }
      if (current.discoveries) {
        try {
          await saveGamePlayerDiscoveries(current.discoveries);
          delete current.discoveries;
        } catch (error) {
          console.error('Unable to retry pending guide discoveries.', error);
        }
      }
      writePendingProgress(account.username, current);
    };
    if (Object.keys(pending).length > 0) void retryPending();
    window.addEventListener('online', retryPending);
    return () => window.removeEventListener('online', retryPending);
  }, [account, includeGameData]);

  const value = useMemo<GamePlayerAuthContextValue>(() => ({
    account,
    bestScore,
    leaderboardRecords,
    playerProgress,
    async createAccount(username, password, avatar, personalMap) {
      const session = includeGameData
        ? await registerGamePlayer({ username, password }, avatar)
        : await registerGamePlayerAccount({ username, password }, avatar, personalMap);
      if (includeGameData && isFullGamePlayerSession(session)) {
        await hydratePlayerProgress(session.username, session.progress, false);
      }
      setAccount({
        status: 'authenticated',
        username: session.username,
        avatar: session.avatar,
        sessionError: false,
      });
      if (includeGameData && isFullGamePlayerSession(session)) {
        applyLeaderboardRecords(session.username, session.leaderboardRecords);
        await loadBestScore(session.username);
      } else {
        setPlayerProgress(null);
        setLeaderboardRecords(null);
        setBestScore({ status: 'ready', score: null, error: null });
      }
    },
    async signIn(username, password) {
      const session = includeGameData
        ? await loginGamePlayer({ username, password })
        : await loginGamePlayerAccount({ username, password });
      if (includeGameData && isFullGamePlayerSession(session)) {
        await hydratePlayerProgress(session.username, session.progress, false);
      }
      setAccount({
        status: 'authenticated',
        username: session.username,
        avatar: session.avatar,
        sessionError: false,
      });
      if (includeGameData && isFullGamePlayerSession(session)) {
        applyLeaderboardRecords(session.username, session.leaderboardRecords);
        await loadBestScore(session.username);
      } else {
        setPlayerProgress(null);
        setLeaderboardRecords(null);
        setBestScore({ status: 'ready', score: null, error: null });
      }
    },
    async updateAvatar(avatar) {
      const session = await saveGamePlayerAvatar(avatar);
      setAccount({
        status: 'authenticated',
        username: session.username,
        avatar: session.avatar,
        sessionError: false,
      });
      applyLeaderboardRecords(session.username, session.leaderboardRecords);
    },
    async changePassword(currentPassword, newPassword) {
      await changeGamePlayerPassword(currentPassword, newPassword);
    },
    async signOut() {
      await logoutGamePlayer();
      if (includeGameData && account.status === 'authenticated') {
        forgetGamePlayerBestScoreCache(account.username);
      }
      setAccount({ status: 'guest', username: null, avatar: null, sessionError: false });
      setBestScore({ status: 'ready', score: null, error: null });
      setLeaderboardRecords(null);
      setPlayerProgress(null);
    },
    async saveCampaignProgress(progress) {
      try {
        saveLocalCampaignProgress(progress);
      } catch (error) {
        console.error('Unable to save campaign progress locally.', error);
        if (account.status !== 'authenticated') throw error;
      }
      const next = {
        ...(playerProgress ?? {
          campaign: createDefaultLevelCampaignProgress(),
          siege: createDefaultSiegeProgress(),
          discoveries: { enemies: [], bosses: [] },
        }),
        campaign: progress,
      };
      setPlayerProgress(next);
      if (account.status !== 'authenticated') return;
      try {
        await saveGamePlayerCampaignProgress(progress);
        const pending = readPendingProgress(account.username);
        delete pending.campaign;
        writePendingProgress(account.username, pending);
      } catch (error) {
        writePendingProgress(account.username, {
          ...readPendingProgress(account.username),
          campaign: progress,
        });
        throw error;
      }
    },
    async saveSiegeProgress(progress) {
      try {
        saveLocalSiegeProgress(progress);
      } catch (error) {
        console.error('Unable to save Siege progress locally.', error);
        if (account.status !== 'authenticated') throw error;
      }
      const next = {
        ...(playerProgress ?? {
          campaign: createDefaultLevelCampaignProgress(),
          siege: createDefaultSiegeProgress(),
          discoveries: { enemies: [], bosses: [] },
        }),
        siege: progress,
      };
      setPlayerProgress(next);
      if (account.status !== 'authenticated') return;
      try {
        await saveGamePlayerSiegeProgress(progress);
        const pending = readPendingProgress(account.username);
        delete pending.siege;
        writePendingProgress(account.username, pending);
      } catch (error) {
        writePendingProgress(account.username, {
          ...readPendingProgress(account.username),
          siege: progress,
        });
        throw error;
      }
    },
    async saveDiscoveries(discoveries) {
      const storage = getEnemyDiscoveryStorage();
      writeDiscoveredEnemies(storage, discoveries.enemies);
      writeDiscoveredBosses(storage, discoveries.bosses);
      const next = {
        ...(playerProgress ?? {
          campaign: createDefaultLevelCampaignProgress(),
          siege: createDefaultSiegeProgress(),
          discoveries: { enemies: [], bosses: [] },
        }),
        discoveries,
      };
      setPlayerProgress(next);
      if (account.status !== 'authenticated') return;
      try {
        await saveGamePlayerDiscoveries(discoveries);
        const pending = readPendingProgress(account.username);
        delete pending.discoveries;
        writePendingProgress(account.username, pending);
      } catch (error) {
        writePendingProgress(account.username, {
          ...readPendingProgress(account.username),
          discoveries,
        });
        throw error;
      }
    },
    async refreshBestScore() {
      if (account.status !== 'authenticated') {
        throw new Error('Sign in before refreshing the player best score.');
      }
      setBestScore({ status: 'loading', score: null, error: null });
      try {
        const score = await refreshGamePlayerBestScore(account.username);
        setBestScore({ status: 'ready', score, error: null });
      } catch (error) {
        setBestScore({ status: 'error', score: null, error });
        throw error;
      }
    },
    async refreshLeaderboardRecords() {
      if (account.status !== 'authenticated') {
        throw new Error('Sign in before refreshing player leaderboard records.');
      }
      const cached = readGamePlayerRecordsCache(account.username);
      if (!cached || isGamePlayerRecordsCacheFresh(cached)) return;
      if (!hasHigherLocalPlayerScore(account.username, cached.records)) return;

      const records = await getGamePlayerLeaderboardRecords();
      applyLeaderboardRecords(account.username, records);
    },
    async recordScoreIfBest(score) {
      if (account.status !== 'authenticated') {
        throw new Error('Sign in before recording a Survival leaderboard score.');
      }
      const result = await recordGameScoreIfPersonalBest(account.username, score);
      setBestScore({ status: 'ready', score: result.bestScore, error: null });
      return result;
    },
  }), [
    account,
    applyLeaderboardRecords,
    bestScore,
    hydratePlayerProgress,
    includeGameData,
    leaderboardRecords,
    loadBestScore,
    playerProgress,
  ]);

  return (
    <GamePlayerAuthContext.Provider value={value}>
      {children}
    </GamePlayerAuthContext.Provider>
  );
}

export function useGamePlayerAuth(): GamePlayerAuthContextValue {
  const context = useContext(GamePlayerAuthContext);
  if (!context) throw new Error('useGamePlayerAuth must be used within GamePlayerAuthProvider.');
  return context;
}
