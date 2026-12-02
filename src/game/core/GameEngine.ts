import {
  GAME_VIEWPORT,
  GAME_RUNTIME_CONFIG,
  GAME_RESPONSIVE_ZOOM_CONFIG,
} from './GameConfig';
import { KeyboardInput, type MovementVector } from './KeyboardInput';
import type { GameKeyBindings } from './GameSettings';
import { MouseAimInput, type ClientPointerPosition } from './MouseAimInput';
import {
  DualJoystickInput,
  type JoystickVector,
  type ZoneInputOptions,
} from './DualJoystickInput';
import type { ControlSettings } from './ControlSettings';
import { getArenaBackgroundCacheMetrics } from '../arenas/core/ArenaRenderer';
import { EMPTY_RENDER_LAYERS, type RenderLayers } from '../rendering/RenderScene';
import {
  createGameState,
  createGameStateSnapshot,
  resizeGameStateArenaMap,
  type GameState,
  type GameStateSnapshot,
  type GameMode,
  type RunStatAttribute,
} from './GameState';
import {
  BIG_ARENA_SIZE,
  type ArenaMapSize,
} from '../arena/ExpandedArenaSystem';
import type { RareUpgradeId } from '../upgrades/ProgressionSystem';
import { placeSupportTurret, updateGameState } from './GameSimulation';
import { adjustRareUpgrade, adjustRunStat, startWave } from './GameProgression';
import {
  createGameStateRenderLayers,
  getGameEntityCount,
} from '../rendering/GameStateRenderer';
import {
  createGamePerformanceTimings,
  GamePerformanceRecorder,
  resetGamePerformanceTimings,
  type GamePerformanceSnapshot,
  type GamePerformanceTimings,
  type GamePerformanceUiTimings,
  type GamePerformanceCanvasMetrics,
} from './GamePerformanceDiagnostics';
import type {
  ArenaRendererDiagnostics,
  ArenaRendererInterface,
} from '../rendering/ArenaRendererInterface';
import { Canvas2DArenaRenderer } from '../rendering/Canvas2DArenaRenderer';
import { ThreeArenaRenderer } from '../rendering/three/ThreeArenaRenderer';
import {
  getThirdPersonRelativeMovement,
  normalizeThirdPersonYaw,
} from '../rendering/three/ThirdPersonCameraConfig';
import {
  loadArenaRendererMode,
  resolveArenaRendererMode,
} from '../rendering/ArenaRendererSettings';

export interface PlayerPosition {
  readonly x: number;
  readonly y: number;
}

export interface GameDiagnostics {
  fps: number;
  entityCount: number;
}

export class GameEngine {
  private renderer: ArenaRendererInterface;
  private requestedArenaRendererMode: '2d' | '3d';
  private animationFrameId: number | null = null;
  private previousFrameTime: number | null = null;
  private fpsWindowStart: number | null = null;
  private fpsFrameCount = 0;
  private isActive = false;
  private isDestroyed = false;
  private simulatedSeconds = 0;
  private cssWidth = 0;
  private cssHeight = 0;
  private pixelRatio = 1;
  private prefersReducedMotion = false;
  private motionPreference: MediaQueryList | null = null;
  private motionPreferenceListener: ((event: MediaQueryListEvent) => void) | null = null;
  private renderLayers: RenderLayers = EMPTY_RENDER_LAYERS;
  private gameState: GameState | null = null;
  private gameMode: GameMode = 'standard';
  private readonly keyboardInput = new KeyboardInput();
  private readonly mouseAimInput = new MouseAimInput();
  private readonly dualJoystickInput = new DualJoystickInput();
  private mobileControlElements: {
    readonly movement: HTMLElement;
    readonly aim: HTMLElement;
  } | null = null;
  private mobileControlsActive = true;
  private mobileMovement: JoystickVector = { x: 0, y: 0 };
  private lastTouchTap: {
    readonly time: number;
    readonly x: number;
    readonly y: number;
  } | null = null;
  private performanceRecorder: GamePerformanceRecorder | null = null;
  private performanceTimings: GamePerformanceTimings | null = null;
  private performanceCanvasResizeCount = 0;
  private previousCallbackEndAt: number | null = null;
  private previousCallbackDurationMs = 0;
  private lastSnapshotBuildMs = 0;
  private mouseSensitivity = 0.0025;
  private touchTurnSensitivity = 0.006;
  private pointerLockLossHandler: (() => void) | null = null;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onDiagnostics?: (diagnostics: GameDiagnostics) => void,
  ) {
    this.requestedArenaRendererMode = resolveArenaRendererMode(
      'standard',
      loadArenaRendererMode(),
    );
    this.renderer = this.requestedArenaRendererMode === '3d'
      ? new ThreeArenaRenderer(canvas)
      : new Canvas2DArenaRenderer(canvas);
  }

  initialize(mobileControls?: {
    readonly movement: HTMLElement;
    readonly aim: HTMLElement;
  }): void {
    this.assertNotDestroyed();
    if (this.renderer.initialized) return;

    try {
      this.renderer.init();
    } catch (error) {
      if (this.renderer instanceof ThreeArenaRenderer) {
        this.renderer.dispose();
        this.renderer = new Canvas2DArenaRenderer(this.canvas);
        this.renderer.init();
      } else {
        throw error;
      }
    }
    this.keyboardInput.attach(this.renderer.eventElement, window);
    this.mouseAimInput.attach(this.renderer.eventElement, this.handleMousePosition);
    this.renderer.eventElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.eventElement.addEventListener('contextmenu', this.handleCanvasContextMenu);
    if (mobileControls) this.setMobileControls(mobileControls);
    this.keyboardInput.setEnabled(false);
    this.mouseAimInput.setEnabled(false);
    this.dualJoystickInput.setEnabled(false);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
    if (typeof window.matchMedia === 'function') {
      this.motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.prefersReducedMotion = this.motionPreference.matches;
      this.motionPreferenceListener = (event) => {
        this.prefersReducedMotion = event.matches;
        this.render();
      };
      this.motionPreference.addEventListener('change', this.motionPreferenceListener);
    }
  }

  resize(width: number, height: number, devicePixelRatio: number): void {
    this.assertNotDestroyed();
    if (!this.renderer.initialized) {
      throw new Error('Initialize the game renderer before resizing it.');
    }
    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      !Number.isFinite(devicePixelRatio) ||
      width <= 0 ||
      height <= 0 ||
      devicePixelRatio <= 0
    ) {
      throw new RangeError('Canvas dimensions and pixel ratio must be positive finite numbers.');
    }

    this.cssWidth = width;
    this.cssHeight = height;
    this.pixelRatio = Math.min(
      devicePixelRatio,
      GAME_RUNTIME_CONFIG.maximumDevicePixelRatio,
    );

    const logicalSize = this.getLogicalViewportSize(width, height);
    const arenaMapSize = this.getArenaMapSize();
    const arenaSize = this.getArenaSize(logicalSize, arenaMapSize);
    if (this.gameState === null) {
      this.gameState = createGameState(
        arenaSize.width,
        arenaSize.height,
        this.gameMode,
        null,
        0,
        true,
        undefined,
        0,
        arenaMapSize,
      );
    } else {
      resizeGameStateArenaMap(
        this.gameState,
        arenaMapSize,
        arenaSize.width,
        arenaSize.height,
      );
    }
    this.refreshRenderLayers();

    const backingWidth = Math.max(1, Math.round(width * this.pixelRatio));
    const backingHeight = Math.max(1, Math.round(height * this.pixelRatio));
    const dimensionsChanged =
      this.canvas.width !== backingWidth || this.canvas.height !== backingHeight;
    this.renderer.resize({
      cssWidth: width,
      cssHeight: height,
      devicePixelRatio: devicePixelRatio,
    });
    if (dimensionsChanged && this.performanceRecorder) {
      this.performanceCanvasResizeCount += 1;
    }

    this.render();
  }

  adjustRareUpgrade(upgradeId: RareUpgradeId, adjustment: -1 | 1): void {
    this.assertNotDestroyed();
    if (!this.gameState) {
      throw new Error('Resize the game canvas before adjusting a rare upgrade.');
    }
    adjustRareUpgrade(this.gameState, upgradeId, adjustment);
    this.refreshRenderLayers();
    this.render();
  }

  start(): void {
    this.assertNotDestroyed();
    if (!this.renderer.initialized) {
      throw new Error('Initialize the game renderer before starting it.');
    }

    this.isActive = true;
    this.setInputEnabled(true);
    this.previousFrameTime = null;
    this.previousCallbackEndAt = null;
    this.previousCallbackDurationMs = 0;
    this.performanceRecorder?.startBrowserMonitoring();
    this.scheduleFrame();
  }

  pause(): void {
    this.isActive = false;
    this.lastTouchTap = null;
    this.setInputEnabled(false);
    this.previousFrameTime = null;
    this.fpsWindowStart = null;
    this.fpsFrameCount = 0;
    this.previousCallbackEndAt = null;
    this.previousCallbackDurationMs = 0;
    this.performanceRecorder?.disconnectBrowserMonitoring();
    this.cancelFrame();
  }

  resume(): void {
    this.assertNotDestroyed();
    if (!this.renderer.initialized) {
      throw new Error('Initialize the game renderer before resuming it.');
    }

    this.isActive = true;
    this.setInputEnabled(true);
    this.previousFrameTime = null;
    this.fpsWindowStart = null;
    this.fpsFrameCount = 0;
    this.previousCallbackEndAt = null;
    this.previousCallbackDurationMs = 0;
    this.performanceRecorder?.startBrowserMonitoring();
    this.scheduleFrame();
  }

  reset(
    gameMode: GameMode = this.gameMode,
    campaignLevelId: number | null = null,
    initialStandardPoints = 0,
    levelCompletionRewardEligible = true,
    initialStandardAttributeLevels?: Parameters<typeof createGameState>[6],
    initialRarePoints = 0,
  ): void {
    this.assertNotDestroyed();
    this.gameMode = gameMode;
    this.ensureRendererMode(resolveArenaRendererMode(
      gameMode,
      this.requestedArenaRendererMode,
    ));
    this.setInputEnabled(false);
    this.mobileMovement = { x: 0, y: 0 };
    this.simulatedSeconds = 0;
    this.previousFrameTime = null;
    this.fpsWindowStart = null;
    this.fpsFrameCount = 0;
    this.performanceRecorder?.reset();
    this.performanceCanvasResizeCount = 0;
    this.previousCallbackEndAt = null;
    this.previousCallbackDurationMs = 0;
    this.lastSnapshotBuildMs = 0;
    if (this.cssWidth > 0 && this.cssHeight > 0) {
      const logicalSize = this.getLogicalViewportSize(
        this.cssWidth,
        this.cssHeight,
      );
      const arenaMapSize = this.getArenaMapSize();
      const arenaSize = this.getArenaSize(logicalSize, arenaMapSize);
      this.gameState = createGameState(
        arenaSize.width,
        arenaSize.height,
        this.gameMode,
        campaignLevelId,
        initialStandardPoints,
        levelCompletionRewardEligible,
        initialStandardAttributeLevels,
        initialRarePoints,
        arenaMapSize,
      );
      if ((this.gameMode === 'level' || this.gameMode === 'survival') && this.gameState) {
        startWave(this.gameState, this.gameState.wave.currentWave);
      }
    } else {
      this.gameState = null;
    }
    this.renderLayers = this.gameState
      ? createGameStateRenderLayers(this.gameState)
      : EMPTY_RENDER_LAYERS;
    this.setInputEnabled(this.isActive);
    this.render();
  }

  getElapsedSeconds(): number {
    return this.simulatedSeconds;
  }

  getPlayerPosition(): PlayerPosition {
    return this.gameState
      ? { x: this.gameState.player.x, y: this.gameState.player.y }
      : { x: GAME_VIEWPORT.width / 2, y: GAME_VIEWPORT.height / 2 };
  }

  getGameState(): GameStateSnapshot | null {
    const startedAt = this.performanceRecorder ? performance.now() : 0;
    const snapshot = this.gameState
      ? createGameStateSnapshot(this.gameState)
      : null;
    if (this.performanceRecorder) {
      this.lastSnapshotBuildMs = performance.now() - startedAt;
    }
    return snapshot;
  }

  getPerformanceSnapshotBuildMs(): number {
    return this.lastSnapshotBuildMs;
  }

  setPerformanceDiagnosticsEnabled(enabled: boolean): void {
    if (!import.meta.env.DEV) return;
    if (!enabled) {
      this.performanceRecorder?.disconnectBrowserMonitoring();
      this.performanceRecorder = null;
      this.performanceTimings = null;
      this.previousCallbackEndAt = null;
      this.previousCallbackDurationMs = 0;
      return;
    }
    if (this.performanceRecorder) return;
    this.performanceRecorder = new GamePerformanceRecorder();
    this.performanceTimings = createGamePerformanceTimings();
    this.performanceCanvasResizeCount = 0;
    this.previousCallbackEndAt = null;
    this.previousCallbackDurationMs = 0;
    this.performanceRecorder.startBrowserMonitoring();
    this.performanceRecorder.setCanvasMetrics(this.getPerformanceCanvasMetrics());
    this.updatePerformanceBackgroundCacheMetrics();
  }

  getPerformanceDiagnostics(): GamePerformanceSnapshot | null {
    this.performanceRecorder?.setCanvasMetrics(this.getPerformanceCanvasMetrics());
    this.updatePerformanceBackgroundCacheMetrics();
    return this.performanceRecorder?.getSnapshot() ?? null;
  }

  getRendererDiagnostics(): ArenaRendererDiagnostics | null {
    return this.renderer.getDiagnostics?.() ?? null;
  }

  getCrosshairScreenPosition(): { x: number; y: number } | null {
    return this.renderer.getCrosshairScreenPosition?.() ?? null;
  }

  recordPerformanceUiPoll(
    timings: GamePerformanceUiTimings,
    startTime: number,
    endTime: number,
  ): void {
    this.performanceRecorder?.recordUiPoll(
      timings.snapshotBuildMs,
      timings.pollWorkMs,
      startTime,
      endTime,
    );
  }

  setPerformanceThresholds(thresholds: readonly [number, number, number]): void {
    this.performanceRecorder?.setThresholds(thresholds);
  }

  exportPerformanceReport(): object {
    if (!this.performanceRecorder) {
      throw new Error('Enable performance diagnostics before exporting a report.');
    }
    this.updatePerformanceBackgroundCacheMetrics();
    return this.performanceRecorder.exportReport(
      this.canvas,
      this.pixelRatio,
      this.performanceCanvasResizeCount,
    );
  }

  setKeyBindings(keyBindings: GameKeyBindings): void {
    this.keyboardInput.setKeyBindings(keyBindings);
  }

  setTurnSensitivities(mouseSensitivity: number, touchTurnSensitivity: number): void {
    this.mouseSensitivity = Number.isFinite(mouseSensitivity)
      ? Math.max(0.0005, Math.min(0.02, mouseSensitivity))
      : 0.0025;
    this.touchTurnSensitivity = Number.isFinite(touchTurnSensitivity)
      ? Math.max(0.001, Math.min(0.02, touchTurnSensitivity))
      : 0.006;
  }

  setPointerLockLossHandler(handler: (() => void) | null): void {
    this.pointerLockLossHandler = handler;
  }

  focusInput(): void {
    this.renderer.eventElement.focus();
  }

  requestPointerLock(): boolean {
    if (
      this.requestedArenaRendererMode !== '3d' ||
      !this.renderer.initialized ||
      typeof this.renderer.eventElement.requestPointerLock !== 'function'
    ) {
      return false;
    }
    try {
      void this.renderer.eventElement.requestPointerLock();
      return true;
    } catch {
      return false;
    }
  }

  releasePointerLock(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock();
    }
  }

  setArenaRendererMode(mode: '2d' | '3d'): void {
    this.assertNotDestroyed();
    this.requestedArenaRendererMode = mode;
    const rendererMode = resolveArenaRendererMode(
      this.gameMode,
      mode,
    );
    if (this.gameState && this.cssWidth > 0 && this.cssHeight > 0) {
      const logicalSize = this.getLogicalViewportSize(
        this.cssWidth,
        this.cssHeight,
      );
      const arenaMapSize: ArenaMapSize = rendererMode === '3d' ? 'big' : 'classic';
      const arenaSize = this.getArenaSize(logicalSize, arenaMapSize);
      resizeGameStateArenaMap(
        this.gameState,
        arenaMapSize,
        arenaSize.width,
        arenaSize.height,
      );
      this.refreshRenderLayers();
    }
    if (!this.renderer.initialized) return;
    this.ensureRendererMode(rendererMode);
    this.render();
  }

  setMobileControls(controls: {
    readonly movement: HTMLElement;
    readonly aim: HTMLElement;
    readonly surface?: HTMLElement;
    readonly gameplaySurface?: HTMLElement;
    readonly getZones?: ZoneInputOptions['getZones'];
    readonly settings?: ControlSettings;
    readonly positionStick?: ZoneInputOptions['positionStick'];
    readonly active?: boolean;
  } | null): void {
    this.assertNotDestroyed();
    if (
      controls &&
      controls.movement === this.mobileControlElements?.movement &&
      controls.aim === this.mobileControlElements?.aim
    ) {
      if (controls.settings) {
        this.dualJoystickInput.setControlSettings(controls.settings);
      }
      this.mobileControlsActive = controls.active ?? true;
      this.dualJoystickInput.setEnabled(
        this.isActive && !document.hidden && this.mobileControlsActive,
      );
      return;
    }

    this.dualJoystickInput.detach();
    this.keyboardInput.setAdditionalElements(
      controls ? [controls.movement, controls.aim] : [],
    );
    this.mobileControlElements = controls;
    this.mobileMovement = { x: 0, y: 0 };
    this.mobileControlsActive = controls?.active ?? true;
    if (!controls) return;

    if (
      controls.surface &&
      controls.gameplaySurface &&
      controls.getZones &&
      controls.settings &&
      controls.positionStick
    ) {
      this.dualJoystickInput.attachToZones(
        controls.movement,
        controls.aim,
        this.handleMobileMovement,
        this.handleMobileAim,
        {
          surface: controls.surface,
          gameplaySurface: controls.gameplaySurface,
          getZones: controls.getZones,
          settings: controls.settings,
          positionStick: controls.positionStick,
          onAimDelta: (deltaX) =>
            this.handleMobileAimDelta(deltaX),
        },
      );
    } else {
      this.dualJoystickInput.attach(
        controls.movement,
        controls.aim,
        this.handleMobileMovement,
        this.handleMobileAim,
      );
    }
    this.dualJoystickInput.setEnabled(
      this.isActive && !document.hidden && this.mobileControlsActive,
    );
  }

  updateTouchZones(): void {
    this.dualJoystickInput.refreshZones();
  }

  requestBomb(): void {
    if (!this.isActive || this.gameState?.wave.phase !== 'combat') return;
    this.keyboardInput.requestBomb();
  }

  adjustStat(attribute: RunStatAttribute, adjustment: -1 | 1): void {
    this.assertNotDestroyed();
    if (!this.gameState) {
      throw new Error('Resize the game canvas before adjusting a stat.');
    }
    adjustRunStat(this.gameState, attribute, adjustment);
    this.refreshRenderLayers();
    this.render();
  }

  getMovementInput(): MovementVector {
    const keyboard = this.keyboardInput.getMovement();
    const x = this.mobileControlElements
      ? keyboard.x + this.mobileMovement.x
      : keyboard.x;
    const y = this.mobileControlElements
      ? keyboard.y + this.mobileMovement.y
      : keyboard.y;
    const magnitude = Math.hypot(x, y);
    const normalized = magnitude <= 1
      ? { x, y }
      : { x: x / magnitude, y: y / magnitude };

    if (this.requestedArenaRendererMode !== '3d') {
      return normalized;
    }
    const yaw = this.gameState?.player.aimAngle ?? 0;
    const forwardAmount = -normalized.y;
    const rightAmount = normalized.x;
    return getThirdPersonRelativeMovement(
      yaw,
      forwardAmount,
      rightAmount,
    );
  }

  getAimAngle(): number {
    return this.gameState?.player.aimAngle ?? -0.22;
  }

  destroy(): void {
    if (this.isDestroyed) return;

    this.pause();
    const eventElement = this.renderer.eventElement;
    this.keyboardInput.detach();
    this.mouseAimInput.detach();
    eventElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    eventElement.removeEventListener('contextmenu', this.handleCanvasContextMenu);
    this.dualJoystickInput.detach();
    this.mobileControlElements = null;
    this.mobileMovement = { x: 0, y: 0 };
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
    if (this.motionPreference && this.motionPreferenceListener) {
      this.motionPreference.removeEventListener(
        'change',
        this.motionPreferenceListener,
      );
    }
    this.motionPreference = null;
    this.motionPreferenceListener = null;
    this.performanceRecorder = null;
    this.performanceTimings = null;
    this.renderer.dispose();
    this.isDestroyed = true;
  }

  private readonly handlePointerLockChange = (): void => {
    if (
      this.requestedArenaRendererMode === '3d' &&
      this.isActive &&
      document.pointerLockElement !== this.renderer.eventElement
    ) {
      this.pointerLockLossHandler?.();
    }
  };

  private readonly handleVisibilityChange = (): void => {
    if (document.hidden) {
      this.setInputEnabled(false);
      this.cancelFrame();
      this.previousFrameTime = null;
      this.fpsWindowStart = null;
      this.fpsFrameCount = 0;
      this.previousCallbackEndAt = null;
      this.previousCallbackDurationMs = 0;
      this.performanceRecorder?.disconnectBrowserMonitoring();
      return;
    }

    if (this.isActive) {
      this.setInputEnabled(true);
      this.previousFrameTime = null;
      this.fpsWindowStart = null;
      this.fpsFrameCount = 0;
      this.previousCallbackEndAt = null;
      this.previousCallbackDurationMs = 0;
      this.performanceRecorder?.startBrowserMonitoring();
      this.scheduleFrame();
    }
  };

  private readonly frame = (timestamp: number): void => {
    this.animationFrameId = null;
    if (!this.isActive || document.hidden) return;

    const recorder = import.meta.env.DEV ? this.performanceRecorder : null;
    const timings = recorder ? this.performanceTimings : null;
    const callbackStartedAt = recorder ? performance.now() : 0;
    const callbackGapMs = recorder && this.previousCallbackEndAt !== null
      ? Math.max(0, callbackStartedAt - this.previousCallbackEndAt)
      : 0;
    if (timings) resetGamePerformanceTimings(timings);
    if (timings) {
      timings.rafSchedulingGapMs = callbackGapMs;
      timings.previousCallbackDurationMs = this.previousCallbackDurationMs;
    }
    const frameIntervalMs = this.previousFrameTime === null
      ? 0
      : Math.max(0, timestamp - this.previousFrameTime);
    const elapsed = this.previousFrameTime === null
      ? 0
      : Math.min(
          frameIntervalMs / 1000,
          GAME_RUNTIME_CONFIG.maximumFrameDeltaSeconds,
        );
    this.previousFrameTime = timestamp;

    const updateStartedAt = timings ? performance.now() : 0;
    this.update(elapsed);
    if (timings) timings.updateMs = performance.now() - updateStartedAt;
    const renderStartedAt = timings ? performance.now() : 0;
    this.render();
    if (timings) {
      timings.renderMs = performance.now() - renderStartedAt;
    }
    if (import.meta.env.DEV) this.measureFps(timestamp);
    if (timings) {
      recorder?.recordFrame(
        timestamp,
        frameIntervalMs,
        timings,
        this.gameState,
        callbackStartedAt,
        this.getPerformanceCanvasMetrics(),
      );
    }
    this.scheduleFrame();
    if (timings) {
      this.previousCallbackDurationMs = timings.frameCallbackMs;
      this.previousCallbackEndAt = performance.now();
    } else {
      this.previousCallbackDurationMs = 0;
      this.previousCallbackEndAt = null;
    }
  };

  private update(deltaSeconds: number): void {
    this.simulatedSeconds += deltaSeconds;
    if (
      this.cssWidth <= 0 ||
      this.cssHeight <= 0 ||
      this.gameState === null
    ) return;

    const combinedMovement = this.getMovementInput();
    updateGameState(
      this.gameState,
      {
        movementX: combinedMovement.x,
        movementY: combinedMovement.y,
        aimAngle: this.gameState.player.aimAngle,
        useBomb: this.keyboardInput.consumeBombRequest(),
      },
      deltaSeconds,
      this.performanceTimings ?? undefined,
    );
    this.simulatedSeconds = this.gameState.elapsedSeconds;
    this.refreshRenderLayers(this.performanceTimings ?? undefined);
  }

  private readonly handleMousePosition = (
    position: ClientPointerPosition,
  ): void => {
    if (
      this.requestedArenaRendererMode === '3d' &&
      document.pointerLockElement === this.renderer.eventElement
    ) {
      if (!this.gameState || position.movementX === undefined) return;
      this.gameState.player.aimAngle = normalizeThirdPersonYaw(
        this.gameState.player.aimAngle +
        position.movementX * this.mouseSensitivity,
      );
      return;
    }
    const worldPosition = this.getWorldPosition(position);
    if (!worldPosition) return;
    if (this.gameState === null) return;
    const deltaX = worldPosition.x - this.gameState.player.x;
    const deltaY = worldPosition.y - this.gameState.player.y;
    if (deltaX === 0 && deltaY === 0) return;

    this.gameState.player.aimAngle = Math.atan2(deltaY, deltaX);
    this.refreshRenderLayers();
    this.render();
  };

  private readonly handleCanvasPointerDown = (event: PointerEvent): void => {
    if (!this.isActive || !this.gameState) {
      this.lastTouchTap = null;
      return;
    }

    if (
      event.pointerType !== 'touch' &&
      this.requestedArenaRendererMode === '3d'
    ) {
      if (event.button === 2) {
        event.preventDefault();
        this.placeSupportTurretAtClientPosition(event.clientX, event.clientY);
        return;
      }
      if (document.pointerLockElement !== this.renderer.eventElement) {
        void this.requestPointerLock();
      }
      return;
    }

    if (event.pointerType === 'touch') {
      const previousTap = this.lastTouchTap;
      const isDoubleTap = Boolean(
        previousTap &&
        event.timeStamp - previousTap.time >= 0 &&
        event.timeStamp - previousTap.time <= 350 &&
        Math.hypot(
          event.clientX - previousTap.x,
          event.clientY - previousTap.y,
        ) <= 36,
      );
      this.lastTouchTap = isDoubleTap ? null : {
        time: event.timeStamp,
        x: event.clientX,
        y: event.clientY,
      };
      if (!isDoubleTap) {
        return;
      }
    } else {
      this.lastTouchTap = null;
      if (event.button !== 2) return;
    }

    this.placeSupportTurretAtClientPosition(event.clientX, event.clientY);
  };

  private placeSupportTurretAtClientPosition(
    clientX: number,
    clientY: number,
  ): void {
    if (!this.gameState) return;
    const position = this.getWorldPosition({ x: clientX, y: clientY });
    if (!position) return;
    if (placeSupportTurret(this.gameState, position.x, position.y)) {
      this.refreshRenderLayers();
      this.render();
    }
  }

  private readonly handleCanvasContextMenu = (event: MouseEvent): void => {
    event.preventDefault();
  };

  private getWorldPosition(
    position: ClientPointerPosition,
  ): PlayerPosition | null {
    return this.renderer.screenToWorld(position.x, position.y);
  }

  private readonly handleMobileMovement = (movement: JoystickVector): void => {
    this.mobileMovement = movement;
  };

  private readonly handleMobileAimDelta = (deltaX: number): void => {
    if (
      !this.gameState ||
      this.requestedArenaRendererMode !== '3d'
    ) {
      return;
    }
    this.gameState.player.aimAngle = normalizeThirdPersonYaw(
      this.gameState.player.aimAngle +
      deltaX * this.touchTurnSensitivity,
    );
  };

  private readonly handleMobileAim = (aim: JoystickVector): void => {
    if (aim.x === 0 && aim.y === 0) return;
    if (this.gameState === null) return;
    if (this.requestedArenaRendererMode === '3d') {
      return;
    }
    this.gameState.player.aimAngle = Math.atan2(aim.y, aim.x);
    if (this.cssWidth <= 0 || this.cssHeight <= 0) return;

    this.refreshRenderLayers();
    this.render();
  };

  private ensureRendererMode(mode: '2d' | '3d'): void {
    const isThree = this.renderer instanceof ThreeArenaRenderer;
    if ((mode === '3d' && isThree) || (mode === '2d' && !isThree)) {
      if (!this.renderer.initialized) this.renderer.init();
      return;
    }

    const previousEventElement = this.renderer.eventElement;
    this.keyboardInput.detach();
    this.mouseAimInput.detach();
    previousEventElement.removeEventListener('pointerdown', this.handleCanvasPointerDown);
    previousEventElement.removeEventListener('contextmenu', this.handleCanvasContextMenu);
    this.renderer.dispose();

    this.renderer = mode === '3d'
      ? new ThreeArenaRenderer(this.canvas)
      : new Canvas2DArenaRenderer(this.canvas);
    try {
      this.renderer.init();
    } catch (error) {
      if (mode === '3d') {
        this.renderer.dispose();
        this.renderer = new Canvas2DArenaRenderer(this.canvas);
        this.renderer.init();
      } else {
        throw error;
      }
    }

    this.keyboardInput.attach(this.renderer.eventElement, window);
    this.mouseAimInput.attach(this.renderer.eventElement, this.handleMousePosition);
    this.renderer.eventElement.addEventListener('pointerdown', this.handleCanvasPointerDown);
    this.renderer.eventElement.addEventListener('contextmenu', this.handleCanvasContextMenu);

    if (this.cssWidth > 0 && this.cssHeight > 0) {
      this.renderer.resize({
        cssWidth: this.cssWidth,
        cssHeight: this.cssHeight,
        devicePixelRatio: this.pixelRatio,
      });
    }
    this.refreshRenderLayers();
    this.render();
  }

  private refreshRenderLayers(performanceTimings?: GamePerformanceTimings): void {
    const startedAt = performanceTimings ? performance.now() : 0;
    this.renderLayers = this.gameState
      ? createGameStateRenderLayers(this.gameState)
      : EMPTY_RENDER_LAYERS;
    if (performanceTimings) {
      performanceTimings.renderLayersMs += performance.now() - startedAt;
    }
  }

  private updatePerformanceBackgroundCacheMetrics(): void {
    this.performanceRecorder?.setArenaBackgroundCacheMetrics(
      getArenaBackgroundCacheMetrics(),
    );
  }

  private setInputEnabled(enabled: boolean): void {
    const shouldEnable = enabled && !document.hidden;
    this.keyboardInput.setEnabled(shouldEnable);
    this.mouseAimInput.setEnabled(shouldEnable);
    this.dualJoystickInput.setEnabled(
      shouldEnable && this.mobileControlsActive,
    );
  }

  private render(): void {
    if (!this.renderer.initialized || this.cssWidth <= 0 || this.cssHeight <= 0) return;
    if (!this.gameState) return;
    this.renderer.render(
      this.gameState,
      this.renderLayers,
      this.prefersReducedMotion ? 0 : this.simulatedSeconds,
      this.performanceTimings ?? undefined,
    );
  }

  private scheduleFrame(): void {
    if (
      !this.isActive ||
      this.isDestroyed ||
      this.animationFrameId !== null ||
      document.hidden
    ) {
      return;
    }

    this.animationFrameId = window.requestAnimationFrame(this.frame);
  }

  private cancelFrame(): void {
    if (this.animationFrameId === null) return;
    window.cancelAnimationFrame(this.animationFrameId);
    this.animationFrameId = null;
  }

  private getPerformanceCanvasMetrics(): GamePerformanceCanvasMetrics {
    return {
      width: this.canvas.width,
      height: this.canvas.height,
      cssWidth: this.cssWidth,
      cssHeight: this.cssHeight,
      devicePixelRatio: this.pixelRatio,
      resizeCount: this.performanceCanvasResizeCount,
    };
  }

  private measureFps(timestamp: number): void {
    if (!this.onDiagnostics) return;
    if (this.fpsWindowStart === null) {
      this.fpsWindowStart = timestamp;
      this.fpsFrameCount = 0;
      return;
    }

    this.fpsFrameCount += 1;
    const duration = timestamp - this.fpsWindowStart;
    if (duration < 1000) return;

    this.onDiagnostics({
      fps: Math.round((this.fpsFrameCount * 1000) / duration),
      entityCount: this.gameState ? getGameEntityCount(this.gameState) : 0,
    });
    this.fpsWindowStart = timestamp;
    this.fpsFrameCount = 0;
  }

  private getViewportScale(width: number, height: number): number {
    const aspectRatio = width / height;
    const zoom = aspectRatio < GAME_RESPONSIVE_ZOOM_CONFIG.portraitAspectRatio
      ? GAME_RESPONSIVE_ZOOM_CONFIG.portraitZoom
      : aspectRatio > GAME_RESPONSIVE_ZOOM_CONFIG.landscapeAspectRatio
        ? GAME_RESPONSIVE_ZOOM_CONFIG.landscapeZoom
        : 1;

    return Math.min(
      width / GAME_VIEWPORT.width,
      height / GAME_VIEWPORT.height,
    ) * zoom;
  }

  private getLogicalViewportSize(width: number, height: number): {
    width: number;
    height: number;
  } {
    const scale = this.getViewportScale(width, height);
    return { width: width / scale, height: height / scale };
  }

  private getArenaMapSize(): ArenaMapSize {
    return resolveArenaRendererMode(
      this.gameMode,
      this.requestedArenaRendererMode,
    ) === '3d'
      ? 'big'
      : 'classic';
  }

  private getArenaSize(
    logicalSize: { readonly width: number; readonly height: number },
    arenaMapSize: ArenaMapSize,
  ): { readonly width: number; readonly height: number } {
    return arenaMapSize === 'big'
      ? BIG_ARENA_SIZE
      : logicalSize;
  }

  private assertNotDestroyed(): void {
    if (this.isDestroyed) {
      throw new Error('Cannot use the game renderer after it has been destroyed.');
    }
  }
}
