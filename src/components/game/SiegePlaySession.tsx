import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useTranslation } from 'react-i18next';
import { DualJoystickInput } from '@/game/core/DualJoystickInput';
import { resolveTouchControlsInputMode } from '@/game/core/GameSettings';
import { computeZones, type ControlZones } from '@/game/core/TouchControlGeometry';
import { getSiegeStars } from '@/game/siege/SiegeProgress';
import {
  readImpossibleBestScore,
  recordImpossibleScore,
} from '@/game/siege/SiegeScore';
import { formatSiegeCount } from '@/game/siege/SiegeFormatting';
import { SiegeEngine, type SiegeRunResult, type SiegeRuntimeState } from '@/game/siege/SiegeEngine';
import { SiegeThreeRenderer } from '@/game/siege/SiegeThreeRenderer';
import { GamePauseButton } from './GamePauseButton';
import { positionFloatingStick } from './GameTouchControls';
import type { SiegePauseView } from './SiegeRunOverlays';
import { useGameSettings } from './useGameSettings';
import { getInitialRuntimeState, type ActiveSiegeRun } from './siege/SiegeGameUtils';
import { SiegeRunOverlays } from './SiegeRunOverlays';
import { useGamePlayerAuth } from './GamePlayerAuthProvider';
import { submitSiegeImpossibleScore } from '@/lib/gameApi';
import { toast } from 'sonner';

interface SiegePlaySessionProps {
  readonly run: ActiveSiegeRun;
  readonly saveError: string | null;
  readonly onComplete: (result: SiegeRunResult) => void;
  readonly onExit: () => void;
  readonly onMainMenu: () => void;
  readonly onPlayAgain: () => void;
  readonly onChooseLevel: () => void;
  readonly onNextLevel?: () => void;
}

export function SiegePlaySession({
  run,
  saveError,
  onComplete,
  onExit,
  onMainMenu,
  onPlayAgain,
  onChooseLevel,
  onNextLevel,
}: SiegePlaySessionProps) {
  const { t } = useTranslation();
  const { account } = useGamePlayerAuth();
  const accountRef = useRef(account);
  const translateRef = useRef(t);
  const { settings, error: settingsError, updateSettings } = useGameSettings();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchRootRef = useRef<HTMLDivElement>(null);
  const movementJoystickRef = useRef<HTMLButtonElement>(null);
  const aimJoystickRef = useRef<HTMLButtonElement>(null);
  const engineRef = useRef<SiegeEngine | null>(null);
  const onCompleteRef = useRef(onComplete);
  const [runtime, setRuntime] = useState(() => getInitialRuntimeState(run));
  const [pauseView, setPauseView] = useState<SiegePauseView>('menu');
  const [engineInstance, setEngineInstance] = useState<SiegeEngine | null>(null);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [bestImpossibleScore, setBestImpossibleScore] = useState(readImpossibleBestScore);
  const [inputEnvironment, setInputEnvironment] = useState(() => ({
    viewportWidth: window.innerWidth,
    coarsePointer: window.matchMedia('(pointer: coarse)').matches,
    maxTouchPoints: window.navigator.maxTouchPoints,
  }));
  const activeInputMode = resolveTouchControlsInputMode(
    settings.touchControls,
    inputEnvironment.viewportWidth,
    inputEnvironment.coarsePointer,
    inputEnvironment.maxTouchPoints,
  );
  const shouldMountTouchControls = activeInputMode === 'touch';
  onCompleteRef.current = onComplete;
  accountRef.current = account;
  translateRef.current = t;

  useEffect(() => {
    const coarsePointerQuery = window.matchMedia('(pointer: coarse)');
    const updateInputEnvironment = () => {
      setInputEnvironment({
        viewportWidth: window.innerWidth,
        coarsePointer: coarsePointerQuery.matches,
        maxTouchPoints: window.navigator.maxTouchPoints,
      });
    };
    window.addEventListener('resize', updateInputEnvironment);
    coarsePointerQuery.addEventListener('change', updateInputEnvironment);
    return () => {
      window.removeEventListener('resize', updateInputEnvironment);
      coarsePointerQuery.removeEventListener('change', updateInputEnvironment);
    };
  }, []);

  useEffect(() => {
    if (runtime.phase === 'paused') setPauseView('menu');
  }, [runtime.phase]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let engine: SiegeEngine | null = null;
    let renderer: SiegeThreeRenderer | null = null;
    let observer: ResizeObserver | null = null;
    let resize: (() => void) | null = null;
    let cancelled = false;

    const startEngine = () => {
      if (!renderer || cancelled) return;
      try {
        engine = new SiegeEngine({
          canvas,
          renderer,
          data: run.data,
          level: run.level,
          onState: setRuntime,
          onDataError: (error) => {
            setEngineError(error.message);
            console.error('Unable to load the next Siege Impossible section chunk.', error);
          },
          onComplete: (result) => {
            if (run.data.difficulty === 'impossible') {
              const record = recordImpossibleScore(result.score);
              setBestImpossibleScore(record.bestScore);
              if (accountRef.current.status === 'authenticated') {
                void submitSiegeImpossibleScore(result.score).catch((error: unknown) => {
                  console.error('Unable to record the Siege Impossible leaderboard score.', error);
                  toast.error(translateRef.current('game.leaderboard.siegeImpossibleSubmissionFailed'));
                });
              } else {
                toast.info(translateRef.current('game.leaderboard.siegeImpossibleSignIn'));
              }
            }
            onCompleteRef.current(result);
          },
          onPauseRequest: () => engineRef.current?.pause(),
        });
      } catch (error) {
        renderer.dispose();
        const message = error instanceof Error ? error.message : String(error);
        setEngineError(message);
        console.error('Unable to start the Siege 3D game engine.', error);
        return;
      }

      engineRef.current = engine;
      setEngineInstance(engine);
      canvas.focus();

      resize = () => engine?.resize();
      window.addEventListener('resize', resize);
      observer = typeof ResizeObserver === 'undefined'
        ? null
        : new ResizeObserver(resize);
      observer?.observe(canvas);
    };

    try {
      renderer = new SiegeThreeRenderer(canvas, run.level);
    } catch (error) {
      renderer?.dispose();
      const message = error instanceof Error ? error.message : String(error);
      setEngineError(message);
      console.error('Unable to start the Siege 3D game engine.', error);
      return;
    }

    void renderer.ready.then(startEngine, (error: unknown) => {
      if (cancelled) return;
      renderer?.dispose();
      const message = error instanceof Error ? error.message : String(error);
      setEngineError(message);
      console.error('Unable to prepare the Siege 3D game engine.', error);
    });

    return () => {
      cancelled = true;
      observer?.disconnect();
      if (resize) window.removeEventListener('resize', resize);
      if (engine) engine.dispose();
      else renderer?.dispose();
      if (engineRef.current === engine) engineRef.current = null;
      setEngineInstance(null);
    };
  }, [run]);

  useEffect(() => {
    engineInstance?.setKeyboardMovementEnabled(activeInputMode === 'keyboard');
  }, [activeInputMode, engineInstance]);

  useEffect(() => {
    const engine = engineInstance;
    const canvas = canvasRef.current;
    const root = touchRootRef.current;
    const movement = movementJoystickRef.current;
    const aim = aimJoystickRef.current;
    const surface = canvas?.parentElement;
    if (
      !shouldMountTouchControls ||
      !engine ||
      !canvas ||
      !root ||
      !movement ||
      !aim ||
      !surface
    ) {
      return;
    }

    let zones: ControlZones | null = null;
    const updateZones = () => {
      const bounds = surface.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      const styles = getComputedStyle(root);
      const inset = (name: string) => {
        const value = Number.parseFloat(styles.getPropertyValue(name));
        return Number.isFinite(value) ? value : 0;
      };
      const standardZones = computeZones(
        bounds,
        {
          top: inset('--touch-safe-top'),
          right: inset('--touch-safe-right'),
          bottom: inset('--touch-safe-bottom'),
          left: inset('--touch-safe-left'),
        },
        settings.touchControlSettings.layout,
        { size: settings.touchControlSettings.joystickSize },
      );
      zones = {
        ...standardZones,
        movement: {
          left: bounds.left + inset('--touch-safe-left'),
          top: bounds.top + inset('--touch-safe-top'),
          width: bounds.width - inset('--touch-safe-left') - inset('--touch-safe-right'),
          height: bounds.height - inset('--touch-safe-top') - inset('--touch-safe-bottom'),
        },
      };
    };
    updateZones();

    const joystick = new DualJoystickInput();
    joystick.attachToZones(
      movement,
      aim,
      () => undefined,
      () => undefined,
      {
        surface,
        gameplaySurface: canvas,
        getZones: () => zones,
        settings: settings.touchControlSettings,
        pointerType: 'any',
        movementAxis: 'horizontal',
        movementMode: 'swipe',
        onMovementDelta: (deltaX) => engine.movePlayerByTouch(deltaX),
        positionStick: (stick, point, currentZones) => {
          positionFloatingStick(
            root,
            stick,
            stick === 'movement' ? movement : aim,
            point,
            currentZones,
          );
        },
      },
    );
    joystick.setEnabled(
      runtime.phase !== 'paused' &&
      runtime.phase !== 'won' &&
      runtime.phase !== 'lost',
    );

    const observer = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(updateZones);
    observer?.observe(surface);
    window.addEventListener('resize', updateZones);
    window.addEventListener('orientationchange', updateZones);
    window.visualViewport?.addEventListener('resize', updateZones);

    return () => {
      observer?.disconnect();
      window.removeEventListener('resize', updateZones);
      window.removeEventListener('orientationchange', updateZones);
      window.visualViewport?.removeEventListener('resize', updateZones);
      joystick.detach();
      engine.setMovementInput({ x: 0 });
    };
  }, [
    engineInstance,
    runtime.phase,
    settings.touchControlSettings,
    shouldMountTouchControls,
  ]);

  const pause = () => engineRef.current?.pause();
  const resume = () => {
    engineRef.current?.resume();
    canvasRef.current?.focus();
  };
  const stars = runtime.phase === 'won'
    ? getSiegeStars(runtime.troops, run.level.stars)
    : 0;
  const isPreparing = engineInstance === null && engineError === null;

  return (
    <>
      <canvas
        ref={canvasRef}
        className="game-canvas"
        tabIndex={0}
        aria-hidden={isPreparing}
        aria-label={t('game.siege.canvasLabel', { level: run.level.name })}
      />
      {isPreparing && (
        <div
          className="game-siege-loading"
          role="status"
          aria-live="polite"
          aria-busy="true"
        >
          <div className="game-siege-loading-card">
            <span className="game-siege-loading-mark" aria-hidden="true" />
            <p className="game-siege-loading-kicker">{t('game.siege.title')}</p>
            <h1>{t('game.siege.preparingTitle')}</h1>
            <p className="game-siege-loading-description">
              {t('game.siege.preparingDescription', { level: run.level.name })}
            </p>
            <div className="game-siege-loading-track" aria-hidden="true">
              <span />
            </div>
            <p className="game-siege-loading-status">
              {t('common.status.loadingEllipsis')}
            </p>
          </div>
        </div>
      )}
      {engineInstance && runtime.phase !== 'won' && runtime.phase !== 'lost' && !engineError && (
        <div
          className="game-siege-troop-count"
          role="status"
          aria-label={`${t('game.siege.troops')}: ${formatSiegeCount(runtime.troops)}`}
        >
          <strong>{formatSiegeCount(runtime.troops)}</strong>
          <span>{t('game.siege.troops')}</span>
          {run.data.difficulty === 'impossible' && (
            <>
              <strong className="game-siege-score-value">{formatSiegeCount(runtime.score)}</strong>
              <span>{t('game.siege.score')}</span>
            </>
          )}
        </div>
      )}
      {engineInstance && runtime.phase !== 'won' && runtime.phase !== 'lost' && !engineError && (
        <GamePauseButton onPause={pause} />
      )}
      {engineInstance && shouldMountTouchControls && (
        <div
          ref={touchRootRef}
          className="game-mobile-controls game-siege-touch-controls"
          data-movement-active="false"
          data-aim-active="false"
          style={{
            '--joy-base-a': settings.touchControlSettings.baseOpacity / 100,
            '--joy-thumb-a': settings.touchControlSettings.thumbOpacity / 100,
          } as CSSProperties}
          role="group"
          aria-label={t('game.touch.controls')}
        >
          <button
            ref={movementJoystickRef}
            className="game-joystick game-joystick-movement"
            type="button"
            aria-label={t('game.touch.movement')}
          />
          <button
            ref={aimJoystickRef}
            className="game-joystick game-joystick-aim siege-joystick-proxy"
            type="button"
            aria-hidden="true"
            tabIndex={-1}
          />
        </div>
      )}
      <SiegeRunOverlays
        run={run}
        runtime={runtime}
        engineError={engineError}
        saveError={saveError}
        stars={stars}
        score={runtime.score}
        bestImpossibleScore={bestImpossibleScore}
        settings={settings}
        settingsError={settingsError}
        pauseView={pauseView}
        onExit={onExit}
        onResume={resume}
        onPauseViewChange={setPauseView}
        onSettingsChange={updateSettings}
        onMainMenu={onMainMenu}
        onPlayAgain={onPlayAgain}
        onChooseLevel={onChooseLevel}
        onNextLevel={onNextLevel}
      />
    </>
  );
}
