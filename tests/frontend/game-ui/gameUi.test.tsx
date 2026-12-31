// @vitest-environment jsdom

import * as React from 'react';
import { act, createElement, createRef, Profiler } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameSettingsPanel } from '@/components/game/GameSettingsPanel';
import {
  GameTouchControls,
  positionFloatingStick,
} from '@/components/game/GameTouchControls';
import { DualJoystickInput } from '@/game/core/DualJoystickInput';
import { DEFAULT_GAME_SETTINGS, type GameSettings } from '@/game/core/GameSettings';
import {
  GamePlayerAuthProvider,
  useGamePlayerAuth,
} from '@/components/game/GamePlayerAuthProvider';
import { GamePlayerAccountPanel } from '@/components/game/GamePlayerAccountPanel';
import { GamePlayerProfileWidget } from '@/components/game/GamePlayerProfileWidget';
import { renderGamePlayerAvatar } from '@/lib/gamePlayerAvatar';
import { GAME_PLAYER_RECORDS_CACHE_TTL_MS } from '@/lib/gamePlayerRecordsCache';
import { IMPOSSIBLE_BEST_SCORE_STORAGE_KEY } from '@/game/siege/SiegeScore';
import { LEVEL_CAMPAIGN_STORAGE_KEY } from '@/game/core/LevelCampaign';
import { SIEGE_PROGRESS_STORAGE_KEY } from '@/game/siege/SiegeProgress';
import {
  BOSS_DISCOVERY_STORAGE_KEY,
  ENEMY_DISCOVERY_STORAGE_KEY,
} from '@/game/discovery/EnemyDiscovery';
import { GamePage } from '@/pages/game/GamePage';
import { toast } from 'sonner';

// Vitest's shared config omits the Vite React transform used by the app.
(globalThis as typeof globalThis & { React?: typeof React }).React = React;

vi.mock('sonner', () => ({
  toast: {
    error: vi.fn(),
    info: vi.fn(),
    success: vi.fn(),
  },
}));

const mocks = vi.hoisted(() => ({
  engines: [] as Array<Record<string, any>>,
  audios: [] as Array<Record<string, any>>,
  i18n: {
    resolvedLanguage: 'en',
    language: 'en',
    changeLanguage: vi.fn(),
  },
  translations: {
    'game.canvas.ariaLabel': 'Game canvas',
    'game.canvas.notSupported': 'Canvas rendering is not supported.',
    'game.notifications.fullscreenHoldEscape': 'Hold Esc to exit fullscreen.',
    'game.notifications.fullscreenPauseShortcut': 'Press {{key}} to pause the game in fullscreen mode.',
    'game.fullscreenButton.enter': 'Enter fullscreen',
    'game.fullscreenButton.exit': 'Exit fullscreen',
    'game.settings.controls': 'Controls',
    'game.settings.audio': 'Audio',
    'game.settings.touchControlsTitle': 'Touch Controls',
    'game.settings.mouseSensitivity': 'Mouse sensitivity',
    'game.settings.touchTurnSensitivity': 'Touch turn sensitivity',
    'game.settings.auto': 'Auto',
    'game.settings.controlLayout': 'Control layout',
    'game.settings.controlLayoutHint': 'Choose which hand controls movement.',
    'game.settings.rightHanded': 'Right-handed',
    'game.settings.leftHanded': 'Left-handed',
    'game.settings.joystickAppearance': 'Joystick appearance',
    'game.settings.joystickAppearanceHint': 'Customize both floating sticks.',
    'game.settings.baseOpacity': 'Base and glow opacity',
    'game.settings.thumbOpacity': 'Thumb opacity',
    'game.settings.joystickSize': 'Joystick size',
    'game.settings.small': 'Small',
    'game.settings.medium': 'Medium',
    'game.settings.large': 'Large',
    'game.settings.joystickPreview': 'Live preview of movement and aim sticks',
    'game.settings.joystickBehaviour': 'Joystick behaviour',
    'game.settings.joystickBehaviourHint': 'Choose how the movement stick appears.',
    'game.settings.fixed': 'Fixed',
    'game.settings.floating': 'Floating',
    'game.settings.joystickPosition': 'Position',
    'game.settings.edgePosition': 'Edge ({{side}})',
    'game.settings.middlePositionMiddle': 'Middle',
    'game.settings.innerPosition': 'Inner ({{side}})',
    'game.settings.pauseGame': 'Pause Game',
    'game.settings.leftDoubleOrRightClick': 'DOUBLE LEFT-CLICK OR RIGHT-CLICK',
    'game.settings.placeTurret': 'Place turret',
    'game.settings.pressKey': 'Press a key',
    'game.settings.pressKeyEllipsis': 'PRESS KEY…',
    'game.settings.actions.moveUp': 'Move up',
    'game.settings.actions.moveDown': 'Move down',
    'game.settings.actions.moveLeft': 'Move left',
    'game.settings.actions.moveRight': 'Move right',
    'game.settings.keyCannotAssign': 'This key cannot be assigned by your browser.',
    'game.touch.controls': 'Touch controls',
    'game.touch.movement': 'Movement',
    'game.touch.aim': 'Aim',
    'game.touch.useBomb': 'Use bomb',
    'game.tutorial.ariaLabel': 'Interactive game tutorial',
    'game.tutorial.confirmExit': 'Confirm tutorial exit',
    'game.tutorial.keepPlaying': 'Keep playing',
    'game.tutorial.exit': 'Exit tutorial',
    'game.tutorial.previous': 'Previous',
    'game.tutorial.continue': 'Continue',
    'game.tutorial.skipExercise': 'Skip exercise',
    'game.tutorial.steps.intro.title': 'Welcome to the arena',
    'game.tutorial.steps.player.title': 'Your survivor',
    'game.tutorial.steps.movement.title': 'Move around',
    'game.account.checking': 'Checking player account…',
    'game.account.title': 'Player Account',
    'game.account.recordsTitle': 'Leaderboard records',
    'game.account.rank': 'Rank',
    'game.account.highScore': 'High score',
    'game.account.unranked': 'Not ranked',
    'game.account.noScore': 'No score yet',
    'game.account.requestFailed': 'The account request could not be completed.',
    'game.account.invalidCredentials': 'The username or password is incorrect.',
    'game.account.usernameConflict': 'That username is already taken. Try another one.',
    'game.account.invalidInput': 'Check your username and password and try again.',
    'game.account.tooManyRequests': 'Too many attempts. Please wait a moment and try again.',
    'game.account.serviceUnavailable': 'The account service is temporarily unavailable. Please try again later.',
    'game.account.statusCheckFailed': "We couldn't check your account status. Please refresh and try again.",
    'game.account.usernameChecking': 'Checking username availability',
    'game.account.usernameAvailable': 'Username is available',
    'game.account.usernameUnavailable': 'Username is unavailable',
    'game.account.usernameError': "Couldn't check username availability",
    'game.account.usernameTakenHint': 'Username is taken. Try another.',
    'game.account.eyebrow': 'PLAYER ACCOUNT',
    'game.account.signIn': 'Sign in',
    'game.account.signOut': 'Sign out',
    'game.account.signedInAs': 'Signed in as {{username}}.',
    'game.account.createAccount': 'Create account',
    'game.account.username': 'Username',
    'game.account.password': 'Password',
    'game.account.showPassword': 'Show password',
    'game.account.hidePassword': 'Hide password',
    'game.account.randomizeAvatar': 'Randomise avatar',
    'game.account.avatarSaved': 'Avatar saved.',
    'game.account.working': 'Please wait…',
    'game.account.signingOut': 'Signing out…',
    'game.leaderboard.survival': 'Survival',
    'game.leaderboard.siegeImpossible': 'Siege Impossible',
    'game.leaderboard.loading': 'Loading leaderboard…',
    'game.leaderboard.retrying': 'Retrying…',
    'game.leaderboard.retry': 'Retry',
  },
}));

const testAvatar = {
  style: 'avataaars' as const,
  seed: 'test-player',
  appearance: 'shortRound',
  color: '428bca',
  accessory: false,
  backgroundColor: '18243b',
};

const testPlayerProgress = {
  campaign: {
    schemaVersion: 1,
    highestUnlockedLevel: 1,
    completedLevelIds: [],
    bestTimes: {},
    bestScores: {},
    statPoints: 0,
    rarePoints: 0,
    standardAttributeLevels: {
      damage: 0,
      fireRate: 0,
      maxHealth: 0,
      movementSpeed: 0,
    },
  },
  siege: { schemaVersion: 1, levels: {} },
  discoveries: { enemies: [], bosses: [] },
};

const testLeaderboardRecords = {
  survival: { rank: null, highScore: null },
  siegeImpossible: { rank: null, highScore: null },
};

function RecordsRefreshControl() {
  const { refreshLeaderboardRecords } = useGamePlayerAuth();
  return <button type="button" onClick={() => void refreshLeaderboardRecords()}>Refresh records</button>;
}

function SignInControl() {
  const { signIn } = useGamePlayerAuth();
  return <button type="button" onClick={() => void signIn('NewPlayer', 'password')}>Sign in NewPlayer</button>;
}

vi.mock('@/game/core/GameEngine', () => {
  function makeSnapshot(gameMode = 'survival') {
    return {
      gameMode,
      score: 0,
      bombs: 1,
      arenaWidth: 800,
      arenaHeight: 600,
      player: { x: 100, y: 100, aimAngle: 0, shotsFired: 0 },
      wave: { phase: 'combat', waveNumber: 1 },
      statistics: {
        highestWaveCleared: 0,
        highestWaveReached: 1,
        zombiesKilled: 0,
        survivalSeconds: 0,
        orbsCollected: 0,
      },
      impacts: [],
      collectionEffects: [],
      activeEffects: [],
      zombies: [],
      items: [],
    };
  }

  return {
    GameEngine: class {
      state = makeSnapshot();
      initialize = vi.fn();
      start = vi.fn();
      pause = vi.fn();
      resume = vi.fn();
      focusInput = vi.fn(() =>
        document.querySelector<HTMLCanvasElement>('.game-canvas')?.focus(),
      );
      requestPointerLock = vi.fn(() => true);
      destroy = vi.fn();
      resize = vi.fn();
      setKeyBindings = vi.fn();
      setMobileControls = vi.fn();
      updateTouchZones = vi.fn();
      requestBomb = vi.fn();
      getPerformanceSnapshotBuildMs = vi.fn(() => 0);
      recordPerformanceUiPoll = vi.fn();
      reset = vi.fn((gameMode: string) => {
        this.state = makeSnapshot(gameMode);
      });
      getGameState = vi.fn(() => this.state);
      constructor() {
        mocks.engines.push(this);
      }
    },
  };
});

vi.mock('@/game/audio/GameAudioController', () => ({
  GAME_MUSIC_TRACKS: [],
  getMusicTrackName: () => 'Test soundtrack',
  GameAudioController: class {
    dispose = vi.fn();
    setSettings = vi.fn();
    startMenuMusic = vi.fn();
    startGameplay = vi.fn();
    pauseGameplay = vi.fn();
    resumeGameplay = vi.fn();
    playCue = vi.fn();
    toggleCurrentMusic = vi.fn();
    constructor() {
      mocks.audios.push(this);
    }
  },
}));

vi.mock('react-i18next', async (importOriginal) => ({
  ...await importOriginal<typeof import('react-i18next')>(),
  useTranslation: (() => {
    const t = (key: string, options?: Record<string, unknown>) => {
      let value = mocks.translations[key as keyof typeof mocks.translations] ?? key;
      for (const [name, replacement] of Object.entries(options ?? {})) {
        value = value.replaceAll(`{{${name}}}`, String(replacement));
      }
      return value;
    };
    return () => ({ i18n: mocks.i18n, t });
  })(),
}));

vi.mock('@/components/game/GameMenuOverlay', () => ({
  GameMenuOverlay: ({ mode, settings, onSettingsChange, onStart, onStartTutorial, onOpenSiege, onResume, onRestart, onReturnToMenu }: any) => (
    <section data-testid={`game-menu-${mode}`}>
      {mode === 'main' ? (
        <>
          <button type="button" onClick={() => onStart('survival')}>Start survival</button>
          <button type="button" onClick={onStartTutorial}>Start tutorial</button>
          <button type="button" onClick={onOpenSiege}>Open Siege</button>
        </>
      ) : (
        <>
          <button type="button" onClick={onResume}>Resume run</button>
          <button type="button" onClick={onRestart}>Restart run</button>
          <button type="button" onClick={onReturnToMenu}>Return to main menu</button>
        </>
      )}
      {(['always', 'never', 'auto'] as const).map((touchControls) => (
        <button
          key={touchControls}
          type="button"
          onClick={() => onSettingsChange({ ...settings, touchControls })}
        >
          Touch {touchControls}
        </button>
      ))}
      <button
        type="button"
        onClick={() => onSettingsChange({ ...settings, alternatePauseKey: 'KeyQ' })}
      >
        Pause Q
      </button>
    </section>
  ),
}));

vi.mock('@/components/game/SiegeGame', () => ({
  SiegeGame: ({ onExit, onGameStart }: { onExit: () => void; onGameStart: () => void }) => (
    <>
      <button type="button" onClick={onGameStart}>Start Siege</button>
      <button type="button" onClick={onExit}>Exit Siege</button>
    </>
  ),
}));

vi.mock('@/components/game/GameMusicPlayer', () => ({ GameMusicPlayer: () => null }));
vi.mock('@/components/game/GameHud', () => ({ GameHud: () => null }));
vi.mock('@/components/game/GamePhaseOverlays', () => ({ GamePhaseOverlays: () => null }));
vi.mock('@/components/game/GamePauseButton', () => ({
  GamePauseButton: ({ onPause }: { onPause: () => void }) => (
    <button type="button" onClick={onPause}>Pause run</button>
  ),
}));

let root: Root | null = null;
let container: HTMLDivElement | null = null;
let resizeObserverInstances: Array<{ observe: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = [];
let mediaQuery: MediaQueryList & { setMatches: (matches: boolean) => void };
let mediaChangeListeners: Array<(event: MediaQueryListEvent) => void>;
let fullscreenRequest: ReturnType<typeof vi.fn>;
let fullscreenExit: ReturnType<typeof vi.fn>;
let keyboardLock: ReturnType<typeof vi.fn>;
let keyboardUnlock: ReturnType<typeof vi.fn>;
let fullscreenPropertyDescriptors: Array<{
  target: object;
  property: string;
  descriptor: PropertyDescriptor | undefined;
}> = [];

async function render(element: React.ReactNode) {
  container = document.createElement('div');
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root?.render(element);
  });
  return container;
}

async function clickButton(label: string, scope: ParentNode = document) {
  const button = Array.from(scope.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.trim() === label ||
    candidate.textContent?.includes(label) ||
    candidate.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error(`Could not find button "${label}"`);
  await act(async () => button.click());
}

function findButton(label: string, scope: ParentNode = document) {
  const button = Array.from(scope.querySelectorAll('button')).find((candidate) =>
    candidate.textContent?.trim() === label ||
    candidate.textContent?.includes(label) ||
    candidate.getAttribute('aria-label') === label,
  );
  if (!button) throw new Error(`Could not find button "${label}"`);
  return button;
}

async function setInputValue(input: HTMLInputElement, value: string) {
  await act(async () => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      'value',
    )?.set;
    setter?.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
}

async function submitForm(form: HTMLFormElement) {
  await act(async () => {
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  });
}

async function flush() {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
}

async function waitForUsernameAvailability() {
  await act(async () => {
    await new Promise((resolve) => window.setTimeout(resolve, 400));
  });
}

async function waitFor(predicate: () => boolean) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (predicate()) return;
    await flush();
  }
  throw new Error('Timed out waiting for game UI state');
}

function makeSettings(overrides: Partial<GameSettings> = {}): GameSettings {
  return { ...DEFAULT_GAME_SETTINGS, ...overrides };
}

function renderSettings(onBack = vi.fn(), onChange = vi.fn()) {
  return render(
    <GameSettingsPanel
      settings={DEFAULT_GAME_SETTINGS}
      error={null}
      audioError={null}
      onChange={onChange}
      onBack={onBack}
      backLabel="Back to menu"
    />,
  ).then(() => ({ onBack, onChange }));
}

async function mountGame() {
  await render(<GamePage />);
  return { engine: mocks.engines.at(-1)!, audio: mocks.audios.at(-1)! };
}

beforeEach(() => {
  window.history.replaceState(null, '', '/game');
  (globalThis as typeof globalThis & { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  mocks.engines.length = 0;
  mocks.audios.length = 0;
  mocks.i18n.changeLanguage.mockClear();
  resizeObserverInstances = [];
  mediaChangeListeners = [];
  mediaQuery = {
    matches: false,
    media: '(pointer: coarse)',
    onchange: null,
    addListener: vi.fn((listener: (event: MediaQueryListEvent) => void) => mediaChangeListeners.push(listener)),
    removeListener: vi.fn((listener: (event: MediaQueryListEvent) => void) => {
      mediaChangeListeners = mediaChangeListeners.filter((registered) => registered !== listener);
    }),
    addEventListener: vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') mediaChangeListeners.push(listener as (event: MediaQueryListEvent) => void);
    }),
    removeEventListener: vi.fn((_type: string, listener: EventListenerOrEventListenerObject) => {
      if (typeof listener === 'function') {
        mediaChangeListeners = mediaChangeListeners.filter((registered) => registered !== listener);
      }
    }),
    dispatchEvent: vi.fn(() => true),
    setMatches(matches: boolean) {
      this.matches = matches;
      const event = { matches, media: this.media } as MediaQueryListEvent;
      mediaChangeListeners.forEach((listener) => listener(event));
    },
  } as unknown as MediaQueryList & { setMatches: (matches: boolean) => void };
  vi.stubGlobal('matchMedia', vi.fn(() => mediaQuery));
  vi.stubGlobal('ResizeObserver', class {
    observe = vi.fn();
    disconnect = vi.fn();
    constructor() {
      resizeObserverInstances.push(this);
    }
  });
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
    JSON.stringify({ authenticated: false }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )));
  fullscreenPropertyDescriptors = [
    { target: document, property: 'fullscreenEnabled', descriptor: Object.getOwnPropertyDescriptor(document, 'fullscreenEnabled') },
    { target: document, property: 'fullscreenElement', descriptor: Object.getOwnPropertyDescriptor(document, 'fullscreenElement') },
    { target: document, property: 'exitFullscreen', descriptor: Object.getOwnPropertyDescriptor(document, 'exitFullscreen') },
    { target: HTMLElement.prototype, property: 'requestFullscreen', descriptor: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'requestFullscreen') },
    { target: navigator, property: 'keyboard', descriptor: Object.getOwnPropertyDescriptor(navigator, 'keyboard') },
    { target: navigator, property: 'maxTouchPoints', descriptor: Object.getOwnPropertyDescriptor(navigator, 'maxTouchPoints') },
  ];
  Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: true });
  Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: null });
  fullscreenRequest = vi.fn(function (this: HTMLElement) {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: this });
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  });
  fullscreenExit = vi.fn(() => {
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: null });
    document.dispatchEvent(new Event('fullscreenchange'));
    return Promise.resolve();
  });
  keyboardLock = vi.fn(() => Promise.resolve());
  keyboardUnlock = vi.fn();
  Object.defineProperty(navigator, 'keyboard', {
    configurable: true,
    value: { lock: keyboardLock, unlock: keyboardUnlock },
  });
  Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: fullscreenExit });
  Object.defineProperty(HTMLElement.prototype, 'requestFullscreen', { configurable: true, value: fullscreenRequest });
  vi.spyOn(window, 'setInterval').mockReturnValue(987 as unknown as number);
  vi.spyOn(window, 'clearInterval').mockImplementation(() => undefined);
  vi.mocked(toast.info).mockClear();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
  window.localStorage.clear();
});

afterEach(async () => {
  if (root) {
    await act(async () => root?.unmount());
  }
  root = null;
  container?.remove();
  container = null;
  for (const { target, property, descriptor } of fullscreenPropertyDescriptors) {
    if (descriptor) Object.defineProperty(target, property, descriptor);
    else Reflect.deleteProperty(target, property);
  }
  fullscreenPropertyDescriptors = [];
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('game UI scenarios', () => {
  it('switches between menu and gameplay music when entering and exiting Siege', async () => {
    const { audio } = await mountGame();
    expect(audio.startMenuMusic).toHaveBeenCalledOnce();
    expect(audio.startGameplay).not.toHaveBeenCalled();

    await clickButton('Open Siege');
    expect(audio.startGameplay).not.toHaveBeenCalled();
    expect(audio.startMenuMusic).toHaveBeenCalledOnce();

    await clickButton('Start Siege');
    expect(audio.startGameplay).toHaveBeenCalledOnce();

    await clickButton('Exit Siege');
    expect(audio.startMenuMusic).toHaveBeenCalledTimes(2);
  });

  it('shows only the sign-in action for a guest player', async () => {
    const onSignIn = vi.fn();
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerProfileWidget
          onSignIn={onSignIn}
          onOpenProfile={vi.fn()}
        />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.querySelector('.game-player-profile-widget-guest') !== null);
    expect(container?.textContent).not.toContain('PLAYER ACCOUNT');
    expect(container?.textContent).not.toContain('Create account');
    expect(container?.querySelectorAll('.game-player-profile-widget-actions button')).toHaveLength(1);
    const signInButton = container?.querySelector('.game-player-profile-widget-actions button');
    expect(signInButton?.classList).toContain('is-primary');
    expect(signInButton?.querySelector('svg.lucide-user-round')).not.toBeNull();
    expect(signInButton?.textContent).toBe('Sign in');
    await clickButton('Sign in', container!);
    expect(onSignIn).toHaveBeenCalledOnce();
  });

  it('uses a username pattern valid with Unicode-set regular expressions', async () => {
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.querySelector('#game-account-username') !== null);
    const usernameInput = container!.querySelector('#game-account-username') as HTMLInputElement;
    const pattern = new RegExp(`^(?:${usernameInput.pattern})$`, 'v');
    expect(pattern.test('Player_1-name')).toBe(true);
    expect(pattern.test('Player.name')).toBe(false);
  });

  it('shows the signed-in username and avatar in the profile widget', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(
      JSON.stringify({
        authenticated: true,
        username: 'Aster',
        avatar: testAvatar,
        progress: testPlayerProgress,
        leaderboardRecords: testLeaderboardRecords,
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));
    const onOpenProfile = vi.fn();
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerProfileWidget
          onSignIn={vi.fn()}
          onOpenProfile={onOpenProfile}
        />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.querySelector('.game-player-profile-widget-authenticated') !== null);
    expect(container?.textContent).toContain('Aster');
    expect(container?.textContent).not.toContain('PLAYER ACCOUNT');
    expect((container?.querySelector('.game-player-profile-widget-avatar') as HTMLImageElement).src)
      .toContain('data:image/svg+xml');
    await clickButton('Signed in as Aster.', container!);
    expect(onOpenProfile).toHaveBeenCalledOnce();
  });

  it('hydrates account campaign progress into the local game store on session load', async () => {
    const campaign = {
      ...testPlayerProgress.campaign,
      highestUnlockedLevel: 2,
      completedLevelIds: [1],
      bestTimes: { 1: 37 },
      bestScores: { 1: 620 },
      statPoints: 1,
    };
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/best-score'
        ? { bestScore: null }
        : {
          authenticated: true,
          username: 'Aster',
          avatar: testAvatar,
          progress: { ...testPlayerProgress, campaign },
          leaderboardRecords: testLeaderboardRecords,
        }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ))));

    await render(
      <GamePlayerAuthProvider>
        <div>Account data loaded</div>
      </GamePlayerAuthProvider>,
    );

    expect(JSON.parse(window.localStorage.getItem('state565-level-campaign-v1') ?? '{}'))
      .toMatchObject(campaign);
  });

  it('replaces stale local progress with the signed-in player progress', async () => {
    const staleCampaign = {
      ...testPlayerProgress.campaign,
      highestUnlockedLevel: 3,
      completedLevelIds: [1, 2],
      bestScores: { 1: 999 },
    };
    window.localStorage.setItem(LEVEL_CAMPAIGN_STORAGE_KEY, JSON.stringify(staleCampaign));
    window.localStorage.setItem(SIEGE_PROGRESS_STORAGE_KEY, JSON.stringify({
      schemaVersion: 1,
      levels: { easy: { 'old-player-level': { stars: 3, bestFinalTroops: 99 } } },
    }));
    window.localStorage.setItem(ENEMY_DISCOVERY_STORAGE_KEY, JSON.stringify(['walker']));
    window.localStorage.setItem(BOSS_DISCOVERY_STORAGE_KEY, JSON.stringify(['acid-queen']));

    const playerCampaign = {
      ...testPlayerProgress.campaign,
      highestUnlockedLevel: 2,
      completedLevelIds: [1],
      bestScores: { 1: 620 },
    };
    const playerProgress = {
      ...testPlayerProgress,
      campaign: playerCampaign,
      siege: {
        schemaVersion: 1 as const,
        levels: { easy: { 'new-player-level': { stars: 2, bestFinalTroops: 4 } } },
      },
    };
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? { authenticated: false }
        : url === '/api/game/account/best-score'
          ? { bestScore: null }
          : {
            authenticated: true,
            username: 'NewPlayer',
            avatar: testAvatar,
            progress: playerProgress,
            leaderboardRecords: testLeaderboardRecords,
          }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    ))));

    await render(
      <GamePlayerAuthProvider>
        <SignInControl />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.textContent?.includes('Sign in NewPlayer') === true);
    await clickButton('Sign in NewPlayer', container!);

    await waitFor(() => expect(JSON.parse(
      window.localStorage.getItem(LEVEL_CAMPAIGN_STORAGE_KEY) ?? '{}',
    )).toMatchObject(playerCampaign));
    expect(JSON.parse(window.localStorage.getItem(SIEGE_PROGRESS_STORAGE_KEY) ?? '{}'))
      .toEqual(playerProgress.siege);
    expect(JSON.parse(window.localStorage.getItem(ENEMY_DISCOVERY_STORAGE_KEY) ?? '[]')).toEqual([]);
    expect(JSON.parse(window.localStorage.getItem(BOSS_DISCOVERY_STORAGE_KEY) ?? '[]')).toEqual([]);
  });

  it('initializes the account panel on the requested sign-up tab', async () => {
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel
          onBack={vi.fn()}
          backLabel="Back to menu"
          initialTab="sign-up"
        />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.querySelector('#game-player-account-title') !== null);
    expect(container?.querySelector('[aria-pressed="true"]')?.textContent)
      .toContain('Create account');
  });

  it('creates a player account from the account panel and updates the signed-in state', async () => {
    const fetchMock = vi.fn((url: string, _options?: RequestInit) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? { authenticated: false }
        : url === '/api/game/account/availability?username=Aster'
          ? { available: true }
          : url === '/api/game/account/best-score'
            ? { bestScore: null }
            : {
              authenticated: true,
              username: 'Aster',
              avatar: testAvatar,
              progress: testPlayerProgress,
              leaderboardRecords: {
                survival: { rank: 4, highScore: 12_000 },
                siegeImpossible: { rank: 2, highScore: 400 },
              },
            }),
      {
        status: url === '/api/game/account/register' ? 201 : 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.querySelector('#game-player-account-title') !== null);
    expect(container?.querySelector('#game-player-account-title')?.textContent).toBe('Player Account');
    expect(container?.querySelector('.game-dialog-wordmark')?.textContent).toContain('LAST');
    expect(container?.querySelector('.game-dialog-wordmark')?.textContent).toContain('AFTERHOURS');
    expect(container?.querySelector('.game-level-back-button svg')).not.toBeNull();
    expect(container?.textContent).not.toContain('Create an account or sign in to submit');
    const passwordInput = container!.querySelector('#game-account-password') as HTMLInputElement;
    expect(passwordInput.required).toBe(true);
    expect(passwordInput.minLength).toBe(-1);
    expect(passwordInput.maxLength).toBe(-1);
    await setInputValue(passwordInput, 'anything');
    await clickButton('Show password', container!);
    expect(passwordInput.type).toBe('text');
    expect(passwordInput.value).toBe('anything');
    await clickButton('Hide password', container!);
    expect(passwordInput.type).toBe('password');
    expect(passwordInput.value).toBe('anything');
    await clickButton('Create account', container!);
    const defaultAvatar = container!.querySelector('.game-player-avatar-image') as HTMLImageElement;
    expect(defaultAvatar).not.toBeNull();
    expect(container?.querySelector('.game-player-avatar-picker')).not.toBeNull();
    expect(container?.querySelector('button[aria-label="Randomise avatar"]')).not.toBeNull();
    expect(container?.textContent).not.toContain('Player avatar');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container?.querySelector('#game-player-account-title')?.textContent).toBe('Player Account');
    expect((container!.querySelector('[aria-pressed="true"]') as HTMLButtonElement).textContent).toContain('Create account');
    await setInputValue(container!.querySelector('#game-account-username')!, 'Aster');
    await waitForUsernameAvailability();
    await waitFor(() => container?.querySelector('[data-username-availability="available"]') !== null);
    expect(container?.textContent).not.toContain('Username is available');
    await submitForm(container!.querySelector('form')!);

    await waitFor(() => container?.querySelector('form') === null);
    expect(container?.textContent).toContain('Signed in as Aster.');
    await waitFor(() => container?.textContent?.includes('High score: 12,000') === true);
    expect(container?.textContent).toContain('Survival');
    expect(container?.textContent).toContain('Rank: #4');
    expect(container?.textContent).toContain('Siege Impossible');
    expect(container?.textContent).toContain('Rank: #2');
    expect(container?.textContent).toContain('High score: 400');
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/game/account/session',
      '/api/game/account/availability?username=Aster',
      '/api/game/account/register',
    ]);
    expect(JSON.parse(String(fetchMock.mock.calls[2]?.[1]?.body))).toMatchObject({
      username: 'Aster',
      password: 'anything',
      avatar: expect.objectContaining({ style: expect.any(String), seed: expect.any(String) }),
    });
  });

  it('marks a taken username unavailable and disables account creation', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? { authenticated: false }
        : { available: false }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.querySelector('#game-player-account-title') !== null);
    await clickButton('Create account', container!);
    await setInputValue(container!.querySelector('#game-account-username')!, 'Aster');

    await waitForUsernameAvailability();
    await waitFor(() => container?.querySelector('[data-username-availability="unavailable"]') !== null);
    expect(container?.textContent).toContain('Username is taken. Try another.');
    expect(container?.textContent).not.toContain('Username is unavailable');
    expect((container!.querySelector('form button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      '/api/game/account/availability?username=Aster',
    );
  });

  it('shows the saved avatar without a randomizer for signed-in players', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? {
          authenticated: true,
          username: 'Aster',
          avatar: testAvatar,
          progress: testPlayerProgress,
          leaderboardRecords: testLeaderboardRecords,
        }
        : { bestScore: null }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.querySelector('.game-player-avatar-image') !== null);
    const avatarImage = container!.querySelector('.game-player-avatar-image') as HTMLImageElement;
    const picker = container!.querySelector('.game-player-avatar-picker') as HTMLDivElement;
    expect(avatarImage.src).toBe(renderGamePlayerAvatar(testAvatar));
    expect(picker.querySelector('.game-player-avatar-randomize-button')).toBeNull();
    await waitFor(() => expect(container?.textContent).toContain('No score yet'));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/game/account/session',
    ]);
  });

  it.each([
    [1, 'gold'],
    [2, 'silver'],
    [3, 'bronze'],
  ])('shows rank %s podium styling independently per mode', async (rank, tier) => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? {
          authenticated: true,
          username: 'Aster',
          avatar: testAvatar,
          progress: testPlayerProgress,
          leaderboardRecords: {
            survival: { rank, highScore: 12_345 },
            siegeImpossible: { rank: 4, highScore: 900 },
          },
        }
        : { bestScore: null }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.querySelector('[data-mode="survival"]') !== null);
    const survival = container!.querySelector('[data-mode="survival"]') as HTMLElement;
    const siege = container!.querySelector('[data-mode="siegeImpossible"]') as HTMLElement;

    expect(survival.classList.contains('game-player-account-record--podium')).toBe(true);
    expect(survival.classList.contains(`game-player-account-record--${tier}`)).toBe(true);
    expect(survival.querySelector('.game-player-account-record-medal')?.getAttribute('aria-hidden')).toBe('true');

    expect(siege.classList.contains('game-player-account-record--podium')).toBe(false);
    expect(siege.querySelector('.game-player-account-record-medal')).toBeNull();
  });

  it('gives unranked and no-score records no podium styling', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? {
          authenticated: true,
          username: 'Aster',
          avatar: testAvatar,
          progress: testPlayerProgress,
          leaderboardRecords: {
            survival: { rank: null, highScore: null },
            siegeImpossible: { rank: 12, highScore: 50 },
          },
        }
        : { bestScore: null }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => container?.textContent?.includes('Not ranked') === true);
    expect(container?.querySelectorAll('.game-player-account-record--podium')).toHaveLength(0);
  });

  it('uses account-session leaderboard records without fetching them again for the panel', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? {
          authenticated: true,
          username: 'CachePlayer',
          avatar: testAvatar,
          progress: testPlayerProgress,
          leaderboardRecords: {
            survival: { rank: 1, highScore: 500 },
            siegeImpossible: { rank: null, highScore: null },
          },
        }
        : { bestScore: null }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
        <RecordsRefreshControl />
      </GamePlayerAuthProvider>,
    );

    await waitFor(() => expect(container?.querySelector('[data-mode="survival"]')).not.toBeNull());
    expect(container?.textContent).toContain('High score: 500');
    window.localStorage.setItem(
      'state565.gamePlayerRecords.v1.cacheplayer',
      JSON.stringify({
        records: {
          survival: { rank: 1, highScore: 500 },
          siegeImpossible: { rank: null, highScore: null },
        },
        fetchedAt: Date.now() - GAME_PLAYER_RECORDS_CACHE_TTL_MS - 1,
      }),
    );
    await clickButton('Refresh records', container!);
    expect(fetchMock.mock.calls.map(([url]) => url)).not.toContain(
      '/api/game/account/leaderboard-records',
    );
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/game/account/session',
      '/api/game/account/best-score',
    ]);
  });

  it('refreshes expired records only when local score is higher and reconciles the local score', async () => {
    const fetchMock = vi.fn((url: string) => {
      const body = url === '/api/game/account/session'
        ? {
          authenticated: true,
          username: 'Aster',
          avatar: testAvatar,
          progress: testPlayerProgress,
          leaderboardRecords: {
            survival: { rank: 1, highScore: 500 },
            siegeImpossible: { rank: 2, highScore: 500 },
          },
        }
        : url === '/api/game/account/best-score'
          ? { bestScore: null }
          : {
            survival: { rank: 1, highScore: 500 },
            siegeImpossible: { rank: 1, highScore: 750 },
          };
      return Promise.resolve(new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }));
    });
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <RecordsRefreshControl />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => expect(window.localStorage.getItem('state565.gamePlayerRecords.v1.aster')).not.toBeNull());

    window.localStorage.setItem(
      'state565.gamePlayerRecords.v1.aster',
      JSON.stringify({
        records: {
          survival: { rank: 1, highScore: 500 },
          siegeImpossible: { rank: 2, highScore: 500 },
        },
        fetchedAt: Date.now() - GAME_PLAYER_RECORDS_CACHE_TTL_MS - 1,
      }),
    );
    window.localStorage.setItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY, JSON.stringify(900));
    await clickButton('Refresh records', container!);

    await waitFor(() => expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      '/api/game/account/leaderboard-records',
    ));
    expect(JSON.parse(window.localStorage.getItem(IMPOSSIBLE_BEST_SCORE_STORAGE_KEY) ?? 'null')).toBe(750);
    expect(JSON.parse(window.localStorage.getItem('state565.gamePlayerRecords.v1.aster') ?? '{}'))
      .toMatchObject({ records: { siegeImpossible: { rank: 1, highScore: 750 } } });
  });

  it('shows a friendly toast instead of technical account service errors', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? { authenticated: false }
        : { message: 'The game score service is temporarily unavailable.' }),
      {
        status: url === '/api/game/account/session' ? 200 : 503,
        statusText: url === '/api/game/account/session' ? 'OK' : 'Service Unavailable',
        headers: { 'Content-Type': 'application/json' },
      },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.querySelector('#game-player-account-title') !== null);
    await setInputValue(container!.querySelector('#game-account-username')!, 'Aster');
    await setInputValue(container!.querySelector('#game-account-password')!, 'a secure passphrase');
    await submitForm(container!.querySelector('form')!);

    await waitFor(() => vi.mocked(toast.error).mock.calls.length > 0);
    expect(toast.error).toHaveBeenCalledWith(
      'The account service is temporarily unavailable. Please try again later.',
    );
    expect(container?.textContent).not.toContain('HTTP 503');
    expect(container?.textContent).not.toContain('The game score service is temporarily unavailable.');
  });

  it('shows sign-in failures as friendly toast messages', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session'
        ? { authenticated: false }
        : { message: 'Internal authentication details' }),
      {
        status: url === '/api/game/account/session' ? 200 : 401,
        statusText: url === '/api/game/account/session' ? 'OK' : 'Unauthorized',
        headers: { 'Content-Type': 'application/json' },
      },
    )));
    vi.stubGlobal('fetch', fetchMock);
    await render(
      <GamePlayerAuthProvider>
        <GamePlayerAccountPanel onBack={vi.fn()} backLabel="Back to menu" />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => container?.querySelector('#game-player-account-title') !== null);
    await setInputValue(container!.querySelector('#game-account-username')!, 'Aster');
    await setInputValue(container!.querySelector('#game-account-password')!, 'a secure passphrase');
    await submitForm(container!.querySelector('form')!);

    await waitFor(() => vi.mocked(toast.error).mock.calls.length > 0);
    expect(toast.error).toHaveBeenCalledWith('The username or password is incorrect.');
    expect(container?.textContent).not.toContain('Internal authentication details');
    expect(container?.textContent).not.toContain('HTTP 401');
  });

  it('checks player session once and does not poll during a Survival run', async () => {
    const fetchMock = vi.mocked(fetch);
    await mountGame();
    await waitFor(() => fetchMock.mock.calls.length === 1);
    expect(fetchMock.mock.calls[0]?.[0]).toBe('/api/game/account/session');

    await clickButton('Start survival');
    await clickButton('Pause run');
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it('uses account-only auth on the map without requesting game records, progress, or best score', async () => {
    const fetchMock = vi.fn((url: string) => Promise.resolve(new Response(
      JSON.stringify(url === '/api/game/account/session?scope=account'
        ? { authenticated: false }
        : {
          authenticated: true,
          username: 'MapPlayer',
          avatar: testAvatar,
        }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    )));
    vi.stubGlobal('fetch', fetchMock);

    await render(
      <GamePlayerAuthProvider includeGameData={false}>
        <SignInControl />
      </GamePlayerAuthProvider>,
    );
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith(
      '/api/game/account/session?scope=account',
      expect.anything(),
    ));
    await clickButton('Sign in NewPlayer');

    await waitFor(() => expect(fetchMock.mock.calls.map(([url]) => url)).toContain(
      '/api/game/account/login?scope=account',
    ));
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      '/api/game/account/session?scope=account',
      '/api/game/account/login?scope=account',
    ]);
  });

  it('does not serialize the pause-menu click event into the URL when returning to the main menu', async () => {
    await mountGame();
    await clickButton('Start survival');
    await clickButton('Pause run');
    await clickButton('Return to main menu');

    expect(new URLSearchParams(window.location.search).get('gameMenu')).toBe('home');
    expect(window.location.href).not.toContain('[object Object]');
    expect(container?.querySelector('[data-testid="game-menu-main"]')).not.toBeNull();
  });

  it('uses browser history to pause and resume an active run', async () => {
    await mountGame();
    await clickButton('Start survival');
    expect(new URLSearchParams(window.location.search).get('gameMenu')).toBe('playing');

    await clickButton('Pause run');
    expect(new URLSearchParams(window.location.search).get('gameMenu')).toBe('home');
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();

    await act(async () => {
      window.history.back();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(new URLSearchParams(window.location.search).get('gameMenu')).toBe('playing');
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).toBeNull();

    await act(async () => {
      window.history.forward();
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });
    expect(new URLSearchParams(window.location.search).get('gameMenu')).toBe('home');
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
  });

  it('only enters fullscreen after the user activates the fullscreen button', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();

    expect(fullscreenRequest).not.toHaveBeenCalled();

    await act(async () => {
      container?.querySelector('.game-canvas-frame')?.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true }),
      );
    });

    expect(fullscreenRequest).not.toHaveBeenCalled();

    await clickButton('Enter fullscreen');
    expect(fullscreenRequest).toHaveBeenCalledOnce();
    expect(document.fullscreenElement).toBe(container?.querySelector('.game-canvas-frame'));
  });

  it('uses Escape to toggle gameplay pause and resume', async () => {
    await mountGame();
    await clickButton('Start survival');

    await act(async () => {
      const event = new KeyboardEvent('keydown', {
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      });
      window.dispatchEvent(event);
      expect(event.defaultPrevented).toBe(true);
    });
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
    expect(fullscreenExit).not.toHaveBeenCalled();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', bubbles: true, cancelable: true }));
    });

    expect(container?.querySelector('[data-testid="game-menu-pause"]')).toBeNull();
    expect(fullscreenExit).not.toHaveBeenCalled();
  });

  it('keeps Escape as pause and names the configured shortcut in fullscreen', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    await clickButton('Pause Q');
    await clickButton('Enter fullscreen');
    await clickButton('Start survival');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keyup', {
        code: 'Escape',
        bubbles: true,
      }));
    });

    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
    expect(toast.info).toHaveBeenCalledWith(
      'Press Q to pause the game in fullscreen mode.',
    );

    await clickButton('Resume run');
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'KeyP',
        bubbles: true,
        cancelable: true,
      }));
    });
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).toBeNull();

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'KeyQ',
        bubbles: true,
        cancelable: true,
      }));
    });
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
  });

  it('uses P as the default fullscreen pause reminder', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    await clickButton('Enter fullscreen');
    await clickButton('Start survival');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keyup', {
        code: 'Escape',
        bubbles: true,
      }));
    });

    expect(toast.info).toHaveBeenCalledWith(
      'Press P to pause the game in fullscreen mode.',
    );
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
  });

  it('locks Escape in fullscreen and prompts on a repeated hold without exiting immediately', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    await clickButton('Enter fullscreen');
    await clickButton('Start survival');

    expect(keyboardLock).toHaveBeenCalledWith(['Escape']);
    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        repeat: true,
        bubbles: true,
        cancelable: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        repeat: true,
        bubbles: true,
        cancelable: true,
      }));
    });

    expect(toast.info).toHaveBeenCalledOnce();
    expect(toast.info).toHaveBeenCalledWith('Hold Esc to exit fullscreen.');
    expect(fullscreenExit).not.toHaveBeenCalled();
  });

  it('pauses if Escape makes the browser exit fullscreen before handling the key', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    await clickButton('Enter fullscreen');
    await clickButton('Start survival');

    await act(async () => fullscreenExit());

    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
    expect(mocks.engines.at(-1)?.pause).toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith(
      'Press P to pause the game in fullscreen mode.',
    );
  });

  it('prompts after two quick Escape taps even when the key is released between taps', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    await clickButton('Enter fullscreen');
    await clickButton('Start survival');

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keyup', {
        code: 'Escape',
        bubbles: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keydown', {
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
      window.dispatchEvent(new KeyboardEvent('keyup', {
        code: 'Escape',
        bubbles: true,
      }));
    });

    expect(toast.info).toHaveBeenCalledTimes(3);
    expect(toast.info).toHaveBeenCalledWith('Hold Esc to exit fullscreen.');
    expect(toast.info).toHaveBeenCalledWith(
      'Press P to pause the game in fullscreen mode.',
    );
    expect(fullscreenExit).not.toHaveBeenCalled();
  });

  it('shows a fullscreen toggle to touch users in the menu, gameplay, and pause menu', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();

    let fullscreenButton = container?.querySelector<HTMLButtonElement>(
      '.game-fullscreen-button',
    );
    expect(fullscreenButton?.getAttribute('aria-label')).toBe('Enter fullscreen');

    await act(async () => fullscreenButton?.click());
    expect(fullscreenRequest).toHaveBeenCalledOnce();
    expect(
      container?.querySelector('.game-fullscreen-button')?.getAttribute('aria-label'),
    ).toBe('Exit fullscreen');

    await act(async () => {
      container?.querySelector('.game-fullscreen-button')?.click();
    });
    expect(fullscreenExit).toHaveBeenCalledOnce();
    expect(
      container?.querySelector('.game-fullscreen-button')?.getAttribute('aria-label'),
    ).toBe('Enter fullscreen');

    await clickButton('Start survival');
    fullscreenButton = container?.querySelector<HTMLButtonElement>(
      '.game-fullscreen-button',
    );
    expect(fullscreenButton?.getAttribute('data-near-pause')).toBe('true');

    await clickButton('Pause run');
    fullscreenButton = container?.querySelector<HTMLButtonElement>(
      '.game-fullscreen-button',
    );
    expect(fullscreenButton).not.toBeNull();
    expect(fullscreenButton?.getAttribute('data-near-pause')).toBe('false');
  });

  it('updates fullscreen button state when fullscreen changes outside the game', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await mountGame();
    const externalFullscreenElement = document.createElement('div');

    await act(async () => {
      Object.defineProperty(document, 'fullscreenElement', {
        configurable: true,
        writable: true,
        value: externalFullscreenElement,
      });
      document.dispatchEvent(new Event('fullscreenchange'));
    });

    const fullscreenButton = container?.querySelector<HTMLButtonElement>(
      '.game-fullscreen-button',
    );
    expect(fullscreenButton?.getAttribute('aria-label')).toBe('Exit fullscreen');

    await act(async () => fullscreenButton?.click());
    expect(fullscreenExit).toHaveBeenCalledOnce();
    expect(document.fullscreenElement).toBeNull();
  });

  it('shows the fullscreen toggle on the desktop menu and pause menu, but not during desktop gameplay', async () => {
    await mountGame();
    expect(container?.querySelector('.game-fullscreen-button')).not.toBeNull();

    await clickButton('Start survival');
    expect(container?.querySelector('.game-fullscreen-button')).toBeNull();

    await clickButton('Pause run');
    expect(container?.querySelector('.game-fullscreen-button')).not.toBeNull();
  });

  it('GAME-UI-01 mounts an initialized, paused game and cleans up listeners and polling', async () => {
    const addListener = vi.spyOn(window, 'addEventListener');
    const removeListener = vi.spyOn(window, 'removeEventListener');
    const { engine, audio } = await mountGame();

    expect(engine.initialize).toHaveBeenCalledOnce();
    expect(engine.start).toHaveBeenCalledOnce();
    expect(engine.pause).toHaveBeenCalledOnce();
    expect(audio.startMenuMusic).toHaveBeenCalledOnce();

    await act(async () => root?.unmount());
    root = null;

    expect(engine.destroy).toHaveBeenCalledOnce();
    expect(audio.dispose).toHaveBeenCalledOnce();
    expect(window.clearInterval).toHaveBeenCalledWith(987);
    expect(resizeObserverInstances[0].disconnect).toHaveBeenCalledOnce();
    expect(addListener).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(removeListener).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(mediaQuery.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('GAME-UI-02 starts a survival run and activates the canvas and gameplay audio', async () => {
    const { engine, audio } = await mountGame();
    await clickButton('Start survival');

    expect(engine.reset).toHaveBeenCalledWith('survival', null, 0, false, undefined, 0);
    expect(engine.resume).toHaveBeenCalledOnce();
    expect(engine.focusInput).toHaveBeenCalledOnce();
    expect(engine.requestPointerLock).toHaveBeenCalledOnce();
    expect(audio.startGameplay).toHaveBeenCalledOnce();
    expect(container?.querySelector('[data-testid="game-menu-main"]')).toBeNull();
    expect(container?.querySelector('canvas')?.classList.contains('game-canvas-playing')).toBe(true);
    expect(document.activeElement).toBe(container?.querySelector('canvas'));
  });

  it('does not request pointer lock on touch devices when starting or resuming', async () => {
    Object.defineProperty(navigator, 'maxTouchPoints', {
      configurable: true,
      value: 1,
    });
    const { engine } = await mountGame();

    await clickButton('Start survival');
    expect(engine.requestPointerLock).not.toHaveBeenCalled();
    expect(container?.querySelector('.game-pointer-lock-prompt')).toBeNull();

    await clickButton('Pause run');
    await clickButton('Resume run');
    expect(engine.requestPointerLock).not.toHaveBeenCalled();
    expect(container?.querySelector('.game-pointer-lock-prompt')).toBeNull();
  });

  it('warns before leaving throughout a run, except on the menu or after campaign completion', async () => {
    const { engine } = await mountGame();
    const beforeUnload = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };

    expect(beforeUnload()).toBe(false);

    await clickButton('Start survival');
    expect(beforeUnload()).toBe(true);

    await clickButton('Pause run');
    expect(beforeUnload()).toBe(true);

    await clickButton('Resume run');
    expect(beforeUnload()).toBe(true);

    engine.state.wave.phase = 'gameOver';
    await clickButton('Pause run');
    expect(beforeUnload()).toBe(true);
  });

  it('GAME-UI-03 pauses and resumes simulation and audio, restoring canvas focus', async () => {
    const { engine, audio } = await mountGame();
    await clickButton('Start survival');
    await clickButton('Pause run');

    expect(engine.pause).toHaveBeenCalledTimes(2);
    expect(audio.pauseGameplay).toHaveBeenCalledOnce();
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();

    await clickButton('Resume run');
    expect(engine.resume).toHaveBeenCalledTimes(2);
    expect(engine.focusInput).toHaveBeenCalledTimes(2);
    expect(engine.requestPointerLock).toHaveBeenCalledTimes(2);
    expect(audio.resumeGameplay).toHaveBeenCalledOnce();
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).toBeNull();
    expect(document.activeElement).toBe(container?.querySelector('canvas'));
  });

  it('GAME-UI-04 restarts the current run and clears transient run events', async () => {
    const { engine } = await mountGame();
    await clickButton('Start survival');
    engine.state.impacts = [{ id: 1, kind: 'hit' }];
    engine.state.collectionEffects = [{ id: 2 }];
    await clickButton('Pause run');
    await clickButton('Restart run');

    expect(engine.reset).toHaveBeenLastCalledWith('survival', null, 0, false, undefined, 0);
    expect(engine.getGameState().impacts).toEqual([]);
    expect(engine.getGameState().collectionEffects).toEqual([]);
    expect(container?.querySelector('[data-testid="game-menu-pause"]')).not.toBeNull();
  });

  it('GAME-UI-05 returns to a paused survival main menu and resets tutorial state', async () => {
    const { engine, audio } = await mountGame();
    await clickButton('Start tutorial');
    await clickButton('Continue');
    await clickButton('Continue');
    await clickButton('Skip exercise');
    await clickButton('Exit tutorial');
    await clickButton('Exit tutorial');

    expect(engine.reset).toHaveBeenLastCalledWith('survival');
    expect(engine.pause).toHaveBeenCalled();
    expect(audio.pauseGameplay).toHaveBeenCalled();
    expect(audio.startMenuMusic).toHaveBeenCalledTimes(2);
    expect(container?.querySelector('[data-testid="game-menu-main"]')).not.toBeNull();
    expect(container?.querySelector('[aria-label="Interactive game tutorial"]')).toBeNull();
  });

  it('GAME-UI-06 starts a fresh tutorial and navigates between paused and running steps', async () => {
    const { engine, audio } = await mountGame();
    await clickButton('Start tutorial');
    expect(engine.reset).toHaveBeenLastCalledWith('survival');
    expect(container?.textContent).toContain('Welcome to the arena');
    expect(engine.pause).toHaveBeenCalled();

    await clickButton('Continue');
    expect(container?.textContent).toContain('Your survivor');
    await clickButton('Continue');
    expect(container?.textContent).toContain('Move around');
    expect(engine.resume).toHaveBeenCalled();
    expect(audio.resumeGameplay).toHaveBeenCalled();
  });

  it('GAME-UI-07 confirms tutorial exit and restores only a previously running step on cancel', async () => {
    const { engine, audio } = await mountGame();
    await clickButton('Start tutorial');
    await clickButton('Continue');
    await clickButton('Continue');
    const resumesBeforeExit = engine.resume.mock.calls.length;
    const audioResumesBeforeExit = audio.resumeGameplay.mock.calls.length;

    await clickButton('Exit tutorial');
    expect(container?.querySelector('[aria-label="Confirm tutorial exit"]')).not.toBeNull();
    await clickButton('Keep playing');
    expect(engine.resume).toHaveBeenCalledTimes(resumesBeforeExit + 1);
    expect(audio.resumeGameplay).toHaveBeenCalledTimes(audioResumesBeforeExit + 1);
    expect(container?.textContent).toContain('Move around');

    await clickButton('Previous');
    const pausedStepResumeCount = engine.resume.mock.calls.length;
    await clickButton('Exit tutorial');
    await clickButton('Keep playing');
    expect(engine.resume).toHaveBeenCalledTimes(pausedStepResumeCount);
    expect(container?.textContent).toContain('Your survivor');
  });

  it('GAME-UI-08 exits the tutorial to the main menu without resuming simulation', async () => {
    const { engine } = await mountGame();
    await clickButton('Start tutorial');
    const resumesBeforeExit = engine.resume.mock.calls.length;
    await clickButton('Exit tutorial');
    await clickButton('Exit tutorial');

    expect(container?.querySelector('[aria-label="Interactive game tutorial"]')).toBeNull();
    expect(container?.querySelector('[data-testid="game-menu-main"]')).not.toBeNull();
    expect(engine.pause).toHaveBeenCalled();
    expect(engine.resume).toHaveBeenCalledTimes(resumesBeforeExit);
  });

  it('GAME-UI-09 changes settings sections, cancels key capture, and navigates Back', async () => {
    const { onBack, onChange } = await renderSettings();
    await clickButton('Controls');
    const moveUp = findButton('Move up: W');
    await act(async () => moveUp.click());
    expect(moveUp.getAttribute('aria-pressed')).toBe('true');

    await clickButton('Audio');
    await clickButton('Controls');
    expect(findButton('Move up: W').getAttribute('aria-pressed')).toBe('false');
    expect(onChange).not.toHaveBeenCalled();

    await clickButton('Back to menu');
    expect(onBack).toHaveBeenCalledOnce();
  });

  it('removes the renderer choice while keeping camera sensitivity controls', async () => {
    await renderSettings();

    expect(container?.textContent).not.toContain('Game renderer');
    expect(container?.querySelector('[aria-label="Mouse sensitivity"]')).not.toBeNull();
    expect(container?.querySelector('[aria-label="Touch turn sensitivity"]')).not.toBeNull();
  });

  it('shows touch settings and hides keyboard bindings on touch devices', async () => {
    await act(async () => mediaQuery.setMatches(true));
    await renderSettings();
    await clickButton('Controls');

    expect(container?.textContent).toContain('Touch Controls');
    expect(container?.querySelector('.settings-key-grid')).toBeNull();
  });

  it('shows Pause Game in the key grid and identifies turret placement as a double left click', async () => {
    await renderSettings();
    await clickButton('Controls');

    const keyGrid = container?.querySelector('.settings-key-grid');
    const controlLabels = Array.from(
      keyGrid?.querySelectorAll('.settings-key-row') ?? [],
    ).map((row) => row.getAttribute('aria-label'));
    expect(controlLabels.indexOf('Pause Game: P')).toBe(
      controlLabels.indexOf('Move right: D') + 1,
    );
    expect(keyGrid?.querySelector('.settings-pause-shortcut')).toBeNull();
    expect(keyGrid?.textContent).not.toContain('Escape always pauses');
    expect(
      keyGrid?.querySelector('[aria-label="Place turret: DOUBLE LEFT-CLICK OR RIGHT-CLICK"]'),
    ).not.toBeNull();
    expect(keyGrid?.querySelector('.settings-mouse-right-button')).not.toBeNull();
    expect(keyGrid?.querySelector('.settings-mouse-left-button')).not.toBeNull();
  });

  it('GAME-UI-10 captures a supported key binding and ends capture mode', async () => {
    const onChange = vi.fn();
    await renderSettings(vi.fn(), onChange);
    await clickButton('Controls');
    const moveUp = findButton('Move up: W');
    await act(async () => moveUp.click());
    await act(async () => {
      moveUp.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'i',
        code: 'KeyI',
        bubbles: true,
        cancelable: true,
      }));
    });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      keyBindings: expect.objectContaining({ moveUp: 'KeyI' }),
    }));
    expect(moveUp.getAttribute('aria-pressed')).toBe('false');
  });

  it('captures an alternate pause key without allowing Escape to be reassigned', async () => {
    const onChange = vi.fn();
    await renderSettings(vi.fn(), onChange);
    await clickButton('Controls');

    const pauseGameKey = findButton('Pause Game: P');
    await act(async () => pauseGameKey.click());
    await act(async () => {
      pauseGameKey.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'q',
        code: 'KeyQ',
        bubbles: true,
        cancelable: true,
      }));
    });

    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({
      alternatePauseKey: 'KeyQ',
    }));

    await act(async () => pauseGameKey.click());
    await act(async () => {
      pauseGameKey.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
    });
    expect(pauseGameKey.getAttribute('aria-pressed')).toBe('false');
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('GAME-UI-11 rejects an empty key code and lets Escape cancel capture unchanged', async () => {
    const onChange = vi.fn();
    await renderSettings(vi.fn(), onChange);
    await clickButton('Controls');
    const moveUp = findButton('Move up: W');
    await act(async () => moveUp.click());
    await act(async () => {
      moveUp.dispatchEvent(new KeyboardEvent('keydown', {
        code: '',
        bubbles: true,
        cancelable: true,
      }));
    });
    expect(container?.querySelector('[role="status"]')?.textContent).toContain('This key cannot be assigned');
    expect(onChange).not.toHaveBeenCalled();

    await act(async () => {
      moveUp.dispatchEvent(new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        bubbles: true,
        cancelable: true,
      }));
    });
    expect(moveUp.getAttribute('aria-pressed')).toBe('false');
    expect(container?.querySelector('[role="status"]')).toBeNull();
    expect(onChange).not.toHaveBeenCalled();
  });

  it('shows touch settings without desktop key bindings on touch devices', async () => {
    await act(async () => mediaQuery.setMatches(true));
    const onChange = vi.fn();
    await renderSettings(vi.fn(), onChange);
    await clickButton('Controls');

    expect(container?.textContent).toContain('Touch Controls');
    expect(container?.querySelector('[aria-label="Key bindings"]')).toBeNull();
    await clickButton('Left-handed');
    expect(onChange).toHaveBeenCalledWith(
      expect.objectContaining({
        touchControlSettings: expect.objectContaining({ layout: 'left' }),
      }),
    );
  });

  it('updates both-stick appearance settings and renders their shared live preview', async () => {
    await act(async () => mediaQuery.setMatches(true));
    const onChange = vi.fn();
    await renderSettings(vi.fn(), onChange);
    await clickButton('Controls');

    const preview = container?.querySelector<HTMLElement>(
      '.game-joystick-preview-row',
    );
    expect(preview?.dataset.size).toBe('medium');
    expect(
      preview?.querySelectorAll('.game-joystick-preview'),
    ).toHaveLength(2);
    expect(preview?.getAttribute('aria-label')).toBe(
      'Live preview of movement and aim sticks',
    );

    const baseOpacity = container?.querySelector<HTMLInputElement>(
      'input[aria-label="Base and glow opacity"]',
    );
    expect(baseOpacity).not.toBeNull();
    await setInputValue(baseOpacity!, '20');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        touchControlSettings: expect.objectContaining({ baseOpacity: 20 }),
      }),
    );

    await clickButton('Large');
    expect(onChange).toHaveBeenLastCalledWith(
      expect.objectContaining({
        touchControlSettings: expect.objectContaining({ joystickSize: 'large' }),
      }),
    );
  });

  it('GAME-UI-12 mounts touch controls for Always, hides them for Never, and follows Auto media changes', async () => {
    await mountGame();
    expect(container?.querySelector('[aria-label="Touch controls"]')).toBeNull();

    await clickButton('Touch always');
    expect(container?.querySelector('[aria-label="Touch controls"]')).not.toBeNull();
    await clickButton('Touch never');
    expect(container?.querySelector('[aria-label="Touch controls"]')).toBeNull();

    await clickButton('Touch auto');
    expect(container?.querySelector('[aria-label="Touch controls"]')).toBeNull();
    await act(async () => mediaQuery.setMatches(true));
    expect(container?.querySelector('[aria-label="Touch controls"]')).not.toBeNull();
    await act(async () => mediaQuery.setMatches(false));
    expect(container?.querySelector('[aria-label="Touch controls"]')).toBeNull();
  });

  it('auto-mounts touch controls when touch points are reported without a coarse pointer', async () => {
    Object.defineProperty(navigator, 'maxTouchPoints', {
      configurable: true,
      value: 1,
    });
    await mountGame();

    expect(container?.querySelector('[aria-label="Touch controls"]')).not.toBeNull();
    expect(
      container?.querySelector('.game-canvas-frame')?.classList.contains(
        'game-controls-responsive',
      ),
    ).toBe(true);
  });

  it('GAME-UI-13 invokes the bomb action only when the touch bomb control is enabled', async () => {
    const onUseBomb = vi.fn();
    const movementRef = createRef<HTMLButtonElement>();
    const aimRef = createRef<HTMLButtonElement>();
    const firstBombRef = createRef<HTMLDivElement>();
    const secondBombRef = createRef<HTMLDivElement>();
    const firstRootRef = createRef<HTMLDivElement>();
    const secondRootRef = createRef<HTMLDivElement>();
    await render(
      <>
        <GameTouchControls
          active
          bombs={2}
          controlSettings={DEFAULT_GAME_SETTINGS.touchControlSettings}
          onZonesChange={vi.fn()}
          rootRef={firstRootRef}
          onUseBomb={onUseBomb}
          movementRef={movementRef}
          aimRef={aimRef}
          bombRef={firstBombRef}
        />
        <GameTouchControls
          active
          bombs={0}
          controlSettings={DEFAULT_GAME_SETTINGS.touchControlSettings}
          onZonesChange={vi.fn()}
          rootRef={secondRootRef}
          onUseBomb={onUseBomb}
          movementRef={createRef<HTMLButtonElement>()}
          aimRef={createRef<HTMLButtonElement>()}
          bombRef={secondBombRef}
        />
      </>,
    );
    const bombs = Array.from(container!.querySelectorAll('button[aria-label^="Use bomb"]'));
    expect(bombs[0].disabled).toBe(false);
    expect(bombs[1].disabled).toBe(true);
    await act(async () => (bombs[0] as HTMLButtonElement).click());
    await act(async () => (bombs[1] as HTMLButtonElement).click());
    expect(onUseBomb).toHaveBeenCalledOnce();
  });

  it('floats sticks at touch positions while preserving handedness and opacity settings', async () => {
    const movementRef = createRef<HTMLButtonElement>();
    const aimRef = createRef<HTMLButtonElement>();
    const rootRef = createRef<HTMLDivElement>();
    const controlSettings = {
      ...DEFAULT_GAME_SETTINGS.touchControlSettings,
      layout: 'left' as const,
      baseOpacity: 25,
      thumbOpacity: 50,
    };
    await render(
      <GameTouchControls
        active
        bombs={1}
        controlSettings={controlSettings}
        onZonesChange={vi.fn()}
        rootRef={rootRef}
        onUseBomb={vi.fn()}
        movementRef={movementRef}
        aimRef={aimRef}
        bombRef={createRef<HTMLDivElement>()}
      />,
    );

    rootRef.current!.getBoundingClientRect = () =>
      ({ left: 10, top: 20, width: 400, height: 800 }) as DOMRect;
    await act(async () => window.dispatchEvent(new Event('resize')));

    expect(rootRef.current?.dataset.layout).toBe('left');
    expect(rootRef.current?.style.getPropertyValue('--joy-base-a')).toBe('0.25');
    expect(rootRef.current?.style.getPropertyValue('--joy-thumb-a')).toBe('0.5');
    expect(rootRef.current?.getAttribute('data-movement-active')).toBe('false');
    expect(rootRef.current?.getAttribute('data-aim-active')).toBe('false');

    const zones = {
      movement: { left: 210, top: 20, width: 200, height: 800 },
      aim: { left: 10, top: 20, width: 200, height: 800 },
      joystickDiameter: 108,
      viewport: { left: 10, top: 20, width: 400, height: 800 },
    };
    positionFloatingStick(
      rootRef.current!,
      'movement',
      movementRef.current,
      { x: 300, y: 250 },
      zones,
    );
    positionFloatingStick(
      rootRef.current!,
      'aim',
      aimRef.current,
      { x: 100, y: 550 },
      zones,
    );
    expect(movementRef.current?.style.left).toBe('290px');
    expect(movementRef.current?.style.top).toBe('230px');
    expect(aimRef.current?.style.left).toBe('90px');
    expect(aimRef.current?.style.top).toBe('530px');
    expect(rootRef.current?.getAttribute('data-movement-active')).toBe('true');
    expect(rootRef.current?.getAttribute('data-aim-active')).toBe('true');
  });

  it('recomputes touch zones when gameplay reveals controls mounted while hidden', async () => {
    const movementRef = createRef<HTMLButtonElement>();
    const aimRef = createRef<HTMLButtonElement>();
    const rootRef = createRef<HTMLDivElement>();
    const onZonesChange = vi.fn();
    const renderControls = (active: boolean) => (
      <GameTouchControls
        active={active}
        bombs={1}
        controlSettings={DEFAULT_GAME_SETTINGS.touchControlSettings}
        onZonesChange={onZonesChange}
        rootRef={rootRef}
        onUseBomb={vi.fn()}
        movementRef={movementRef}
        aimRef={aimRef}
        bombRef={createRef<HTMLDivElement>()}
      />
    );
    await render(renderControls(false));

    rootRef.current!.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 400, height: 800 }) as DOMRect;
    await act(async () => root?.render(renderControls(true)));

    expect(onZonesChange.mock.lastCall?.[0]).toEqual(
      expect.objectContaining({
        joystickDiameter: expect.any(Number),
        viewport: expect.objectContaining({ width: 400, height: 800 }),
        movement: expect.objectContaining({
          left: 0,
          top: 0,
          height: 800,
        }),
        aim: expect.objectContaining({ left: 200 }),
      }),
    );
  });

  it('keeps the touch-controls subtree render count flat during pointer drags (proxy)', async () => {
    const movementRef = createRef<HTMLButtonElement>();
    const aimRef = createRef<HTMLButtonElement>();
    const bombRef = createRef<HTMLDivElement>();
    const rootRef = createRef<HTMLDivElement>();
    const profile = vi.fn();
    await render(
      <Profiler id="touch-controls-proxy" onRender={profile}>
        <GameTouchControls
          active
          bombs={1}
          controlSettings={DEFAULT_GAME_SETTINGS.touchControlSettings}
          onZonesChange={vi.fn()}
          rootRef={rootRef}
          onUseBomb={vi.fn()}
          movementRef={movementRef}
          aimRef={aimRef}
          bombRef={bombRef}
        />
      </Profiler>,
    );

    const movement = movementRef.current!;
    const aim = aimRef.current!;
    movement.getBoundingClientRect = () =>
      ({ left: 0, top: 0, width: 100, height: 100 }) as DOMRect;
    aim.getBoundingClientRect = movement.getBoundingClientRect;
    const capture = new Set<number>();
    for (const element of [movement, aim]) {
      element.setPointerCapture = vi.fn((id: number) => capture.add(id));
      element.hasPointerCapture = vi.fn((id: number) => capture.has(id));
      element.releasePointerCapture = vi.fn((id: number) => capture.delete(id));
    }

    const input = new DualJoystickInput();
    input.attach(movement, aim, vi.fn(), vi.fn());
    const commitCountAfterMount = profile.mock.calls.length;
    const createPointerEvent = (type: string, clientX: number) => {
      const event = new Event(type, { cancelable: true }) as PointerEvent;
      Object.defineProperties(event, {
        pointerId: { value: 31 },
        pointerType: { value: 'touch' },
        clientX: { value: clientX },
        clientY: { value: 50 },
      });
      return event;
    };

    await act(async () => {
      movement.dispatchEvent(createPointerEvent('pointerdown', 50));
      movement.dispatchEvent(createPointerEvent('pointermove', 80));
      movement.dispatchEvent(createPointerEvent('pointermove', 90));
      movement.dispatchEvent(createPointerEvent('pointerup', 90));
    });

    expect(profile).toHaveBeenCalledTimes(commitCountAfterMount);
    input.detach();
  });

});
