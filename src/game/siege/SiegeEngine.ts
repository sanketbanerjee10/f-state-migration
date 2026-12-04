import {
  advanceSiegeHordeSpawns,
  advanceSiegeHordeDeaths,
  applySiegeHordeDamage,
  createSiegeHordeVisuals,
  hasSiegeHordeDeathAnimation,
  synchronizeSiegeHordeVisuals,
  SIEGE_ZOMBIE_DEATH_DURATION_SECONDS,
  type SiegeHordeVisual,
  type SiegeZombieSpawnGroup,
} from './SiegeHorde';
import {
  SIEGE_DIFFICULTIES,
  ZOMBIE_BASE_STRENGTH,
  applySiegeGate,
  applySiegeHazard,
  getSiegeCombatHordeCount,
  loadImpossibleSectionChunk,
  type SiegeGate,
  type SiegeDifficulty,
  type SiegeDifficultyData,
  type SiegeOperation,
  type SiegeHazard,
  type SiegeLevel,
  type SiegeSection,
} from './SiegeRules';
import {
  getSiegeBulletDamage,
  getSiegeCombatSpawnGroups,
  getSiegeDisplayedUnitCount,
  getSiegeShotInterval,
  getSiegeTankFormation,
} from './SiegeCombat';
import { calculateImpossibleScore } from './SiegeScore';
import {
  getImpossibleGateSpawnInterval,
} from './SiegeEndless';
import { formatSiegeCount } from './SiegeFormatting';
import { logSiegeDiagnostic } from './SiegeDiagnostics';

export {
  MAX_PLAYER_VISUALS,
  getSiegeBulletDamage,
  getSiegeCombatSpawnGroups,
  getSiegeDisplayedUnitCount,
  getSiegeShotInterval,
  getSiegeTankFormation,
  getSiegeVolleyDamage,
  type SiegeTankOffset,
} from './SiegeCombat';
export { getSiegeCombatHordeCount } from './SiegeRules';

export type SiegeRunPhase = 'running' | 'wall' | 'paused' | 'won' | 'lost';

export interface SiegeMovementVector {
  readonly x: number;
}

interface ActiveToxicPuddle {
  readonly value: number;
  readonly duration: number;
  elapsedSeconds: number;
  damageApplied: number;
}

interface ActiveSiegeGateEffect {
  readonly x: number;
  readonly y: number;
  readonly troopChange: number;
  readonly sectionIndex: number;
  readonly rowIndex: number;
  readonly gateIndex: number;
  readonly revealLabel?: string;
  elapsedSeconds: number;
}

export interface SiegeRuntimeState {
  readonly phase: SiegeRunPhase;
  readonly troops: number;
  readonly score: number;
  readonly sectionsCompleted: number;
  readonly gatesCleared: number;
  readonly zombiesKilled: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly sectionIndex: number;
  readonly rowIndex: number;
  readonly rowCount: number;
  readonly zombiesRemaining: number;
  readonly elapsedSeconds: number;
}

export interface SiegeRunResult {
  readonly won: boolean;
  readonly finalTroops: number;
  readonly score: number;
}

export interface SiegeRenderFrame {
  readonly width: number;
  readonly height: number;
  readonly pixelRatio: number;
  readonly elapsedSeconds: number;
  readonly phase: SiegeRunPhase;
  readonly troops: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly sectionIndex: number;
  readonly section: SiegeSection;
  readonly rowIndex: number;
  readonly laneCount: number;
  readonly scrollDistance: number;
  readonly sectionElapsedSeconds: number;
  readonly gateSpawnIntervalSeconds: number;
  readonly gateScrollSpeedPerViewport: number;
  readonly isEndless?: boolean;
  readonly endlessStartElapsedSeconds?: number;
  readonly hordeX: number;
  readonly hordeY: number;
  readonly hordeCount: number;
  readonly zombies: readonly SiegeHordeVisual[];
  readonly bullets: readonly SiegeBullet[];
  readonly gateEffects: readonly ActiveSiegeGateEffect[];
}

export interface SiegeRenderer {
  resize(width: number, height: number, pixelRatio: number): void;
  render(frame: SiegeRenderFrame): void;
  dispose(): void;
}

interface SiegeEngineOptions {
  readonly canvas: HTMLCanvasElement;
  readonly data: SiegeDifficultyData;
  readonly level: SiegeLevel;
  readonly renderer: SiegeRenderer;
  readonly onState: (state: SiegeRuntimeState) => void;
  readonly onComplete: (result: SiegeRunResult) => void;
  readonly onPauseRequest: () => void;
  readonly onDataError?: (error: Error) => void;
}

interface SiegeBullet {
  readonly id: number;
  x: number;
  y: number;
  readonly directionX: number;
  readonly directionY: number;
  readonly damage: number;
  readonly formationOffsetX: number;
  readonly formationOffsetY: number;
}

const PLAYER_RADIUS = 18;
const PLAYER_SPEED = 400;
const PLAYER_SPEED_INCREASE = 2;
const PLAYER_SPEED_REFERENCE_WIDTH = 1280;
const PLAYER_START_Y_FRACTION = 0.72;
const GATE_HEIGHT = 56;
const HAZARD_HEIGHT = 56;
const FINAL_GATE_EXIT_VIEWPORT_FRACTION = 0.35;
const HORDE_CLEAR_ACCELERATION_SECONDS = 0.75;
const GATE_EFFECT_DURATION_SECONDS = 0.85;
const DEFAULT_GATE_SCROLL_SPEED_PER_VIEWPORT = 0.32;
const BACKGROUND_SCROLL_SPEED_RATIO = 0.4;
const DIFFICULTY_SPACING_FRACTIONS: Readonly<Record<SiegeDifficulty, number>> = {
  easy: 0.8,
  medium: 0.64,
  difficult: 0.48,
  impossible: 0.34,
};
export function getSiegeGateSpacing(
  height: number,
  difficulty: SiegeDifficulty,
): number {
  if (!Number.isFinite(height) || height <= 0) {
    throw new RangeError('Siege viewport height must be greater than zero.');
  }
  return height * DIFFICULTY_SPACING_FRACTIONS[difficulty];
}

export function getSiegeGateWidth(width: number, laneCount: number): number {
  if (
    !Number.isFinite(width) ||
    width <= 0 ||
    !Number.isSafeInteger(laneCount) ||
    laneCount < 1
  ) {
    throw new RangeError('Siege gate width requires a positive viewport and column count.');
  }
  return width / laneCount;
}

export interface SiegeGateBounds {
  readonly left: number;
  readonly width: number;
  readonly center: number;
}

export function getSiegeGateBounds(
  width: number,
  laneCount: number,
  gate: Pick<SiegeGate, 'lane' | 'span'>,
): SiegeGateBounds {
  const laneWidth = getSiegeGateWidth(width, laneCount);
  const span = gate.span ?? 1;
  if (
    !Number.isSafeInteger(gate.lane) ||
    gate.lane < 0 ||
    !Number.isSafeInteger(span) ||
    span < 1 ||
    gate.lane + span > laneCount
  ) {
    throw new RangeError('Siege gate bounds require a valid lane and span.');
  }
  const gateWidth = laneWidth * span;
  const left = laneWidth * gate.lane;
  return { left, width: gateWidth, center: left + gateWidth / 2 };
}

export function getSiegeGateScrollSpeed(
  height: number,
  speedPerViewport = DEFAULT_GATE_SCROLL_SPEED_PER_VIEWPORT,
): number {
  if (
    !Number.isFinite(height) ||
    height <= 0 ||
    !Number.isFinite(speedPerViewport) ||
    speedPerViewport <= 0
  ) {
    throw new RangeError('Siege gate speed requires a positive viewport and speed.');
  }
  return height * speedPerViewport;
}

export function getSiegeBackgroundScrollSpeed(
  height: number,
  gateSpeedPerViewport = DEFAULT_GATE_SCROLL_SPEED_PER_VIEWPORT,
): number {
  return getSiegeGateScrollSpeed(height, gateSpeedPerViewport) *
    BACKGROUND_SCROLL_SPEED_RATIO;
}

export function getSiegeKeyboardMovementX(
  pressedKeys: ReadonlySet<string>,
  enabled: boolean,
): number {
  if (!enabled) return 0;
  return Number(pressedKeys.has('arrowright') || pressedKeys.has('d')) -
    Number(pressedKeys.has('arrowleft') || pressedKeys.has('a'));
}

export function getSiegeGateY(
  initialY: number,
  rowIndex: number,
  spacing: number,
  scrollDistance: number,
): number {
  return initialY - rowIndex * spacing + scrollDistance;
}

export function getSiegeTimedGateY(
  initialY: number,
  elapsedSeconds: number,
  rowIndex: number,
  spawnIntervalSeconds: number,
  scrollSpeed: number,
): number | null {
  if (
    !Number.isFinite(initialY) ||
    !Number.isFinite(elapsedSeconds) ||
    elapsedSeconds < 0 ||
    !Number.isSafeInteger(rowIndex) ||
    rowIndex < 0 ||
    !Number.isFinite(spawnIntervalSeconds) ||
    spawnIntervalSeconds <= 0 ||
    !Number.isFinite(scrollSpeed) ||
    scrollSpeed <= 0
  ) {
    throw new RangeError('Siege gate timing values must be finite and positive where required.');
  }
  const spawnTime = (rowIndex + 1) * spawnIntervalSeconds;
  if (elapsedSeconds < spawnTime) return null;
  return initialY + (elapsedSeconds - spawnTime) * scrollSpeed;
}

export function getSiegeGatePreviewIndex(
  elapsedSeconds: number,
  spawnIntervalSeconds: number,
): number {
  if (
    !Number.isFinite(elapsedSeconds) ||
    elapsedSeconds < 0 ||
    !Number.isFinite(spawnIntervalSeconds) ||
    spawnIntervalSeconds <= 0
  ) {
    throw new RangeError('Siege gate preview timing values must be finite and valid.');
  }
  return Math.floor(elapsedSeconds / spawnIntervalSeconds);
}

export const SIEGE_GATE_QUEUE_SIZE = 3;

export function getSiegeGateQueueRange(
  rowIndex: number,
  rowCount: number,
): { readonly startIndex: number; readonly endIndex: number } {
  if (
    !Number.isSafeInteger(rowIndex) ||
    rowIndex < 0 ||
    !Number.isSafeInteger(rowCount) ||
    rowCount < 0 ||
    rowIndex > rowCount
  ) {
    throw new RangeError('Siege gate queue requires a valid row index and count.');
  }
  return {
    startIndex: rowIndex,
    endIndex: Math.min(rowCount, rowIndex + SIEGE_GATE_QUEUE_SIZE),
  };
}

export function getSiegeHordeWins(troops: number, zombies: number): boolean {
  if (
    !Number.isSafeInteger(troops) ||
    troops < 0 ||
    !Number.isSafeInteger(zombies) ||
    zombies < 0
  ) {
    throw new RangeError('Siege army and horde counts must be non-negative safe integers.');
  }
  return troops >= zombies;
}

export function getSiegeRemainingTroops(troops: number, zombies: number): number {
  if (
    !Number.isSafeInteger(troops) ||
    troops < 0 ||
    !Number.isSafeInteger(zombies) ||
    zombies < 0
  ) {
    throw new RangeError('Siege army and horde counts must be non-negative safe integers.');
  }
  return Math.max(0, troops - zombies);
}

export function moveSiegePlayer(
  x: number,
  y: number,
  movementX: number,
  deltaSeconds: number,
  width: number,
  height: number,
  speed = PLAYER_SPEED,
): { readonly x: number; readonly y: number } {
  if (
    ![x, y, movementX, deltaSeconds, width, height, speed]
      .every(Number.isFinite) ||
    deltaSeconds < 0 ||
    width <= PLAYER_RADIUS * 2 ||
    height <= PLAYER_RADIUS * 2 ||
    speed < 0
  ) {
    throw new RangeError('Siege player movement requires finite values and a positive viewport.');
  }
  const dx = Math.max(-1, Math.min(1, movementX));
  const scaledSpeed = speed * PLAYER_SPEED_INCREASE *
    Math.max(1, width / PLAYER_SPEED_REFERENCE_WIDTH);
  return {
    x: Math.max(PLAYER_RADIUS, Math.min(width - PLAYER_RADIUS, x + dx * scaledSpeed * deltaSeconds)),
    y: Math.max(PLAYER_RADIUS, Math.min(height - PLAYER_RADIUS, y)),
  };
}

export function moveSiegePlayerByTouch(
  x: number,
  deltaX: number,
  width: number,
): number {
  if (
    ![x, deltaX, width].every(Number.isFinite) ||
    width <= PLAYER_RADIUS * 2
  ) {
    throw new RangeError('Siege touch movement requires finite values and a positive viewport.');
  }
  return Math.max(PLAYER_RADIUS, Math.min(width - PLAYER_RADIUS, x + deltaX));
}

const DEFAULT_GATE_COLORS: Readonly<Record<SiegeOperation, string>> = {
  add: '#22C55E',
  sub: '#FDA4AF',
  mul: '#FACC15',
  div: '#FF1744',
  pow: '#22C55E',
  sqrt: '#FDA4AF',
  mod: '#FF1744',
  pct: '#22C55E',
  fact: '#FF1744',
  log: '#FDA4AF',
  abs: '#FACC15',
  sin: '#FF1744',
  fib: '#22C55E',
};

export function getSiegeGateColor(
  op: SiegeOperation,
  gateColors?: Partial<Record<SiegeOperation, string>>,
  gateColor?: string,
): string {
  return gateColor ?? gateColors?.[op] ?? DEFAULT_GATE_COLORS[op];
}

export function getSiegeGateSymbol(op: SiegeOperation): string {
  switch (op) {
    case 'add':
      return '+';
    case 'sub':
      return '−';
    case 'mul':
      return '×';
    case 'div':
      return '/';
    case 'pow':
      return '^';
    case 'sqrt':
      return '√';
    case 'mod':
      return '%';
    case 'pct':
      return '%';
    case 'fact':
      return '!';
    case 'log':
      return 'log';
    case 'abs':
      return '|x−';
    case 'sin':
      return 'sin';
    case 'fib':
      return 'F';
  }
}

export function formatSiegeGateLabel(
  gate: SiegeGate,
  revealMystery = false,
): string {
  if (gate.mystery && !revealMystery) return '?';
  const value = formatSiegeCount(Math.abs(gate.value));
  switch (gate.op) {
    case 'add':
      return `+${value}`;
    case 'sub':
      return `−${value}`;
    case 'mul':
      return `×${value}`;
    case 'div':
      return `÷${value}`;
    case 'pow':
      return `x^${formatSiegeCount(gate.value)}`;
    case 'sqrt':
      return '√x';
    case 'mod':
      return `x mod ${formatSiegeCount(gate.value)}`;
    case 'pct':
      return `${gate.value > 0 ? '+' : '−'}${value}%`;
    case 'fact':
      return `x mod ${formatSiegeCount(gate.value)}!`;
    case 'log':
      return `log${formatSiegeCount(gate.value)}(x)`;
    case 'abs':
      return `|x−${formatSiegeCount(gate.value)}|`;
    case 'sin':
      return `x·|sin(${formatSiegeCount(gate.value)})|`;
    case 'fib':
      return `x+F(${formatSiegeCount(gate.value)})`;
  }
}


export class SiegeEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly data: SiegeDifficultyData;
  private readonly level: SiegeLevel;
  private readonly renderer: SiegeRenderer;
  private readonly onState: (state: SiegeRuntimeState) => void;
  private readonly onComplete: (result: SiegeRunResult) => void;
  private readonly onPauseRequest: () => void;
  private readonly laneCount: number;
  private readonly difficultyIndex: number;
  private readonly endless: boolean;
  private readonly onDataError: ((error: Error) => void) | undefined;
  private readonly totalSections: number;
  private readonly sections: SiegeSection[];
  private readonly pressedKeys = new Set<string>();
  private readonly zombies: SiegeHordeVisual[] = [];
  private readonly bullets: SiegeBullet[] = [];
  private readonly toxicPuddles: ActiveToxicPuddle[] = [];
  private readonly gateEffects: ActiveSiegeGateEffect[] = [];
  private spawnGroups: Array<SiegeZombieSpawnGroup & { remaining: number }> = [];
  private preparedHordeSection: SiegeSection | null = null;
  private preparedHordeCount = 0;
  private phase: SiegeRunPhase = 'running';
  private phaseBeforePause: 'running' | 'wall' = 'running';
  private sectionIndex = 0;
  private rowIndex = 0;
  private gatesSurvived = 0;
  private sectionsCompleted = 0;
  private gatesCleared = 0;
  private zombiesKilled = 0;
  private nextImpossibleChunkNumber = 2;
  private impossibleChunkLoading = false;
  private waitingSectionIndex: number | null = null;
  private troops: number;
  private playerX = 0;
  private playerY = 0;
  private movementInput: SiegeMovementVector = { x: 0 };
  private hordeX = 0;
  private hordeY = -80;
  private hordeCount = 0;
  private finalGateExitStarted = false;
  private finalGateExitDistancePixels = 0;
  private finalGateExitProgressPixels = 0;
  private finalGateExitDurationSeconds = 0;
  private finalGateExitElapsedSeconds = 0;
  private accelerationElapsedSeconds = HORDE_CLEAR_ACCELERATION_SECONDS;
  private backgroundScrollDistance = 0;
  private elapsedSeconds = 0;
  private forwardElapsedSeconds = 0;
  private sectionStartElapsedSeconds = 0;
  private frameId = 0;
  private lastFrameTime = 0;
  private lastStatePublishTime = 0;
  private lastShotTime = 0;
  private nextEntityId = 1;
  private viewportWidth = 0;
  private viewportHeight = 0;
  private pixelRatio = 1;
  private completed = false;
  private disposed = false;
  private keyboardMovementEnabled = false;
  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase();
    if (event.key === 'Escape' || key === 'p') {
      event.preventDefault();
      if (this.phase !== 'paused') this.onPauseRequest();
      return;
    }
    if (!['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'].includes(key)) {
      return;
    }
    event.preventDefault();
    if (this.keyboardMovementEnabled) this.pressedKeys.add(key);
  };
  private readonly handleKeyUp = (event: KeyboardEvent): void => {
    this.pressedKeys.delete(event.key.toLowerCase());
  };
  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.setMovementInput({ x: 0 });
  };
  private readonly handleVisibilityChange = (): void => {
    logSiegeDiagnostic('visibility-change', {
      phase: this.phase,
      elapsedSeconds: this.elapsedSeconds,
      canvas: {
        width: this.canvas.clientWidth,
        height: this.canvas.clientHeight,
      },
    });
  };
  private readonly tick = (timestamp: number): void => {
    if (this.phase !== 'won' && this.phase !== 'lost') {
      const frameGapMs = this.lastFrameTime === 0
        ? 0
        : timestamp - this.lastFrameTime;
      const deltaSeconds = this.lastFrameTime === 0
        ? 0
        : Math.min(0.05, frameGapMs / 1000);
      if (frameGapMs >= 250) {
        logSiegeDiagnostic('long-animation-frame-gap', {
          frameGapMs,
          simulatedDeltaSeconds: deltaSeconds,
          elapsedSeconds: this.elapsedSeconds,
          phase: this.phase,
          canvas: {
            width: this.canvas.clientWidth,
            height: this.canvas.clientHeight,
          },
        });
      }
      this.lastFrameTime = timestamp;
      try {
        if (this.phase !== 'paused') {
          const updateStartedAt = performance.now();
          this.update(deltaSeconds);
          const updateMs = performance.now() - updateStartedAt;
          if (updateMs >= 50) {
            logSiegeDiagnostic('slow-engine-update', {
              updateMs,
              elapsedSeconds: this.elapsedSeconds,
              phase: this.phase,
              sectionIndex: this.sectionIndex,
              rowIndex: this.rowIndex,
              frameGapMs,
            });
          }
        }
        this.render();
      } catch (error) {
        logSiegeDiagnostic('animation-frame-error', {
          error: error instanceof Error
            ? { name: error.name, message: error.message, stack: error.stack }
            : String(error),
          elapsedSeconds: this.elapsedSeconds,
          phase: this.phase,
          frameGapMs,
        });
        throw error;
      }
      this.frameId = requestAnimationFrame(this.tick);
    } else {
      this.render();
    }
  };

  constructor(options: SiegeEngineOptions) {
    this.canvas = options.canvas;
    this.renderer = options.renderer;
    this.data = options.data;
    this.level = options.level;
    this.onState = options.onState;
    this.onComplete = options.onComplete;
    this.onPauseRequest = options.onPauseRequest;
    this.onDataError = options.onDataError;
    this.laneCount = this.level.laneCount ?? 3;
    this.difficultyIndex = SIEGE_DIFFICULTIES.indexOf(this.data.difficulty);
    this.endless = this.data.difficulty === 'impossible';
    this.totalSections = this.level.sectionCount ?? this.level.sections.length;
    this.sections = [...this.level.sections];
    this.troops = this.level.startTroops ?? this.data.rules.startTroops;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);
    this.resize();
    this.publishState(true);
    this.frameId = requestAnimationFrame(this.tick);
  }

  setMovementInput(vector: SiegeMovementVector): void {
    this.movementInput = {
      x: Number.isFinite(vector.x) ? vector.x : 0,
    };
  }

  movePlayerByTouch(deltaX: number): void {
    if (this.phase !== 'running' && this.phase !== 'wall') return;
    this.playerX = moveSiegePlayerByTouch(
      this.playerX,
      deltaX,
      this.viewportWidth,
    );
  }

  setKeyboardMovementEnabled(enabled: boolean): void {
    this.keyboardMovementEnabled = enabled;
    if (!enabled) this.pressedKeys.clear();
  }

  pause(): void {
    if (this.phase !== 'running' && this.phase !== 'wall') return;
    this.phaseBeforePause = this.phase;
    this.phase = 'paused';
    this.handleWindowBlur();
    this.publishState(true);
  }

  resume(): void {
    if (this.phase !== 'paused') return;
    this.phase = this.phaseBeforePause;
    this.lastFrameTime = 0;
    this.publishState(true);
  }

  resize(): void {
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) {
      logSiegeDiagnostic('zero-sized-canvas', {
        width: bounds.width,
        height: bounds.height,
        phase: this.phase,
        elapsedSeconds: this.elapsedSeconds,
      });
      return;
    }
    const previousWidth = this.viewportWidth;
    const previousHeight = this.viewportHeight;
    this.viewportWidth = bounds.width;
    this.viewportHeight = bounds.height;
    if (previousWidth > 0 && previousHeight > 0) {
      this.playerX *= this.viewportWidth / previousWidth;
      this.playerY *= this.viewportHeight / previousHeight;
    } else {
      this.playerX = this.viewportWidth / 2;
      this.playerY = this.viewportHeight * PLAYER_START_Y_FRACTION;
      this.hordeX = this.viewportWidth / 2;
    }
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    this.renderer.resize(this.viewportWidth, this.viewportHeight, this.pixelRatio);
    this.render();
  }

  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);
    this.renderer.dispose();
  }

  private update(deltaSeconds: number): void {
    if (deltaSeconds === 0 || this.viewportHeight <= 0) return;
    this.elapsedSeconds += deltaSeconds;
    const forwardDeltaSeconds = this.getForwardDeltaSeconds(deltaSeconds);
    if (this.phase === 'running') {
      this.forwardElapsedSeconds += forwardDeltaSeconds;
    }
    advanceSiegeHordeSpawns(this.zombies, deltaSeconds);
    this.updateGateEffects(deltaSeconds);
    if (this.phase === 'running' || this.phase === 'wall') {
      this.backgroundScrollDistance += forwardDeltaSeconds * getSiegeBackgroundScrollSpeed(
        this.viewportHeight,
        this.data.rules.gateScrollSpeedPerViewport,
      );
      const keyboardX = getSiegeKeyboardMovementX(
        this.pressedKeys,
        this.keyboardMovementEnabled,
      );
      const movementX = keyboardX + this.movementInput.x;
      const moved = moveSiegePlayer(
        this.playerX,
        this.playerY,
        movementX,
        deltaSeconds,
        this.viewportWidth,
        this.viewportHeight,
      );
      this.playerX = moved.x;
      this.playerY = moved.y;
    }
    if (this.phase === 'running' && this.preparedHordeSection) {
      this.hordeY += getSiegeGateScrollSpeed(
        this.viewportHeight,
        this.data.rules.gateScrollSpeedPerViewport,
      ) * forwardDeltaSeconds;
    }
    if (
      this.phase === 'wall' ||
      (
        this.endless &&
        (
          this.hordeCount > 0 ||
          (this.zombies.length > 0 && this.preparedHordeSection === null)
        )
      )
    ) {
      this.updateWall(deltaSeconds);
    }
    if (this.phase === 'running' || this.phase === 'wall') {
      this.updateToxicPuddles(deltaSeconds);
    }
    if (this.phase === 'running') this.updateGates(forwardDeltaSeconds);
    this.publishState();
  }

  private updateGates(deltaSeconds: number): void {
    const section = this.getSection();
    if (this.finalGateExitStarted) {
      this.finalGateExitProgressPixels += getSiegeGateScrollSpeed(
        this.viewportHeight,
        this.data.rules.gateScrollSpeedPerViewport,
      ) * deltaSeconds;
      if (
        this.finalGateExitProgressPixels >= this.finalGateExitDistancePixels ||
        this.finalGateExitElapsedSeconds >= this.finalGateExitDurationSeconds
      ) {
        this.finalGateExitStarted = false;
        this.finalGateExitDistancePixels = 0;
        this.finalGateExitProgressPixels = 0;
        this.finalGateExitDurationSeconds = 0;
        this.finalGateExitElapsedSeconds = 0;
        if (this.endless) this.startEndlessHorde(section);
        else this.startWall(section);
        this.publishState(true);
      }
      return;
    }
    const gateSpawnIntervalSeconds = this.getGateSpawnIntervalSeconds();
    const elementY = getSiegeTimedGateY(
      -GATE_HEIGHT,
      this.forwardElapsedSeconds - this.sectionStartElapsedSeconds,
      this.rowIndex,
      gateSpawnIntervalSeconds,
      getSiegeGateScrollSpeed(
        this.viewportHeight,
        this.data.rules.gateScrollSpeedPerViewport,
      ),
    );
    if (elementY === null) return;
    const element = section.elements[this.rowIndex];
    if (!element) throw new RangeError('Siege element index is out of range.');
    if (this.rowIndex === section.elements.length - 1) {
      this.prepareHorde(section, elementY);
    }
    const elementHeight = element.type === 'hazard' ? HAZARD_HEIGHT : GATE_HEIGHT;
    if (elementY < this.playerY - elementHeight / 2) return;

    if (
      Math.abs(elementY - this.playerY) <= elementHeight / 2 + PLAYER_RADIUS
    ) {
      if (element.type === 'gateRow') {
        const gateIndex = element.gates.findIndex((candidate) => {
          const bounds = getSiegeGateBounds(this.viewportWidth, this.laneCount, candidate);
          return this.playerX >= bounds.left - PLAYER_RADIUS &&
            this.playerX <= bounds.left + bounds.width + PLAYER_RADIUS;
        });
        const gate = element.gates[gateIndex];
        if (gate) {
          const previousTroops = this.troops;
          this.troops = applySiegeGate(this.troops, gate, true);
          this.gateEffects.push({
            x: this.playerX,
            y: this.playerY,
            troopChange: this.troops - previousTroops,
            sectionIndex: this.sectionIndex,
            rowIndex: this.rowIndex,
            gateIndex,
            ...(gate.mystery
              ? { revealLabel: formatSiegeGateLabel(gate, true) }
              : {}),
            elapsedSeconds: 0,
          });
        }
      } else {
        const bounds = getSiegeGateBounds(this.viewportWidth, this.laneCount, element);
        const intersectsHazard = this.playerX >= bounds.left - PLAYER_RADIUS &&
          this.playerX <= bounds.left + bounds.width + PLAYER_RADIUS;
        if (intersectsHazard) {
          if (element.kind === 'toxic_puddle') {
            this.toxicPuddles.push({
              value: element.value,
              duration: element.duration ?? 2,
              elapsedSeconds: 0,
              damageApplied: 0,
            });
          } else {
            this.troops = applySiegeHazard(this.troops, element);
          }
        }
      }
    }

    this.rowIndex += 1;
    if (this.troops < 1) {
      this.finish(false);
    } else {
      if (this.endless) {
        this.gatesSurvived += 1;
        if (element.type === 'gateRow') this.gatesCleared += 1;
      }
      if (this.rowIndex >= section.elements.length) {
        this.finalGateExitStarted = true;
        this.finalGateExitDistancePixels = this.getFinalGateExitDistancePixels();
        this.finalGateExitProgressPixels = 0;
        this.finalGateExitElapsedSeconds = 0;
        this.finalGateExitDurationSeconds =
          2 * this.finalGateExitDistancePixels /
          getSiegeGateScrollSpeed(
            this.viewportHeight,
            this.data.rules.gateScrollSpeedPerViewport,
          );
      }
    }
    this.publishState(true);
  }

  private advanceEndlessSection(): void {
    const nextSectionIndex = this.sectionIndex + 1;
    if (nextSectionIndex >= this.totalSections) {
      this.finish(true);
      return;
    }

    const section = this.sections[nextSectionIndex];
    if (!section) {
      this.waitingSectionIndex = nextSectionIndex;
      this.phase = 'paused';
      this.phaseBeforePause = 'running';
      this.requestNextImpossibleChunk();
      this.publishState(true);
      return;
    }

    this.sectionIndex = nextSectionIndex;
    this.rowIndex = 0;
    this.sectionStartElapsedSeconds = this.forwardElapsedSeconds;
    this.requestNextImpossibleChunk();
    this.publishState(true);
  }

  private requestNextImpossibleChunk(): void {
    if (
      !this.endless ||
      this.impossibleChunkLoading ||
      this.sections.length >= this.totalSections ||
      this.sections.length - this.sectionIndex > 3
    ) return;

    const chunkNumber = this.nextImpossibleChunkNumber;
    this.nextImpossibleChunkNumber += 1;
    this.impossibleChunkLoading = true;
    void loadImpossibleSectionChunk(
      chunkNumber,
      this.laneCount,
      this.data.rules,
    ).then((sections) => {
      if (this.completed || this.disposed) return;
      if (sections.length > this.totalSections - this.sections.length) {
        throw new Error(
          `Impossible chunk ${chunkNumber} exceeds the level's ${this.totalSections} sections.`,
        );
      }
      this.sections.push(...sections);
      if (this.waitingSectionIndex !== null) {
        if (!this.sections[this.waitingSectionIndex]) {
          throw new Error(
            `Impossible chunk ${chunkNumber} did not provide section ${this.waitingSectionIndex + 1}.`,
          );
        }
        this.sectionIndex = this.waitingSectionIndex;
        this.waitingSectionIndex = null;
        this.rowIndex = 0;
        this.sectionStartElapsedSeconds = this.forwardElapsedSeconds;
        this.accelerationElapsedSeconds = 0;
        this.phase = 'running';
      }
      this.publishState(true);
    }).catch((error: unknown) => {
      if (this.disposed) return;
      const loadError = error instanceof Error ? error : new Error(String(error));
      this.phase = 'paused';
      this.phaseBeforePause = 'running';
      this.publishState(true);
      if (this.onDataError) {
        this.onDataError(loadError);
      } else {
        console.error('Unable to load the next Siege Impossible section chunk.', loadError);
      }
    }).finally(() => {
      this.impossibleChunkLoading = false;
    });
  }

  private getGateSpawnIntervalSeconds(): number {
    return this.endless
      ? getImpossibleGateSpawnInterval(
        this.data.rules.gateSpawnIntervalSeconds,
        this.gatesSurvived,
      )
      : this.data.rules.gateSpawnIntervalSeconds;
  }

  private updateGateEffects(deltaSeconds: number): void {
    for (let index = this.gateEffects.length - 1; index >= 0; index -= 1) {
      const effect = this.gateEffects[index]!;
      effect.elapsedSeconds += deltaSeconds;
      if (effect.elapsedSeconds >= GATE_EFFECT_DURATION_SECONDS) {
        this.gateEffects.splice(index, 1);
      }
    }
  }

  private updateToxicPuddles(deltaSeconds: number): void {
    for (let index = this.toxicPuddles.length - 1; index >= 0; index -= 1) {
      const puddle = this.toxicPuddles[index]!;
      const elapsed = Math.min(
        deltaSeconds,
        puddle.duration - puddle.elapsedSeconds,
      );
      puddle.elapsedSeconds += elapsed;
      const totalDamage = Math.floor(puddle.value * puddle.elapsedSeconds + 1e-9);
      const damage = totalDamage - puddle.damageApplied;
      if (damage > 0) {
        this.troops = Math.max(0, this.troops - damage);
        puddle.damageApplied = totalDamage;
      }
      if (this.troops < 1) {
        this.finish(false);
        return;
      }
      if (puddle.elapsedSeconds >= puddle.duration) {
        this.toxicPuddles.splice(index, 1);
      }
    }
  }

  private startWall(section: SiegeSection): void {
    this.phase = 'wall';
    this.accelerationElapsedSeconds = HORDE_CLEAR_ACCELERATION_SECONDS;
    if (this.preparedHordeSection === section) {
      this.activatePreparedHorde();
    } else {
      this.spawnHorde(section);
    }
  }

  private startEndlessHorde(section: SiegeSection): void {
    if (this.preparedHordeSection === section) {
      this.activatePreparedHorde();
    } else {
      this.spawnHorde(section);
    }
    this.phase = 'wall';
    this.accelerationElapsedSeconds = HORDE_CLEAR_ACCELERATION_SECONDS;
  }

  private getForwardDeltaSeconds(deltaSeconds: number): number {
    if (this.phase !== 'running') return 0;
    if (this.finalGateExitStarted) {
      const activeDelta = Math.min(
        deltaSeconds,
        Math.max(0, this.finalGateExitDurationSeconds - this.finalGateExitElapsedSeconds),
      );
      const startSpeedRatio = Math.max(
        0,
        1 - this.finalGateExitElapsedSeconds / this.finalGateExitDurationSeconds,
      );
      const endSpeedRatio = Math.max(
        0,
        1 -
          (this.finalGateExitElapsedSeconds + activeDelta) /
            this.finalGateExitDurationSeconds,
      );
      this.finalGateExitElapsedSeconds += activeDelta;
      return activeDelta * (startSpeedRatio + endSpeedRatio) / 2;
    }
    if (this.accelerationElapsedSeconds < HORDE_CLEAR_ACCELERATION_SECONDS) {
      const activeDelta = Math.min(
        deltaSeconds,
        HORDE_CLEAR_ACCELERATION_SECONDS - this.accelerationElapsedSeconds,
      );
      const startSpeedRatio =
        this.accelerationElapsedSeconds / HORDE_CLEAR_ACCELERATION_SECONDS;
      const endSpeedRatio =
        (this.accelerationElapsedSeconds + activeDelta) /
        HORDE_CLEAR_ACCELERATION_SECONDS;
      this.accelerationElapsedSeconds += activeDelta;
      return (
        activeDelta * (startSpeedRatio + endSpeedRatio) / 2 +
        deltaSeconds - activeDelta
      );
    }
    return deltaSeconds;
  }

  private getFinalGateExitDistancePixels(): number {
    return Math.max(
      GATE_HEIGHT * 2,
      this.viewportHeight * FINAL_GATE_EXIT_VIEWPORT_FRACTION,
    );
  }

  private prepareHorde(section: SiegeSection, finalGateY: number): void {
    if (
      this.preparedHordeSection === section ||
      this.hordeCount > 0 ||
      this.zombies.length > 0
    ) {
      return;
    }
    this.spawnHorde(
      section,
      false,
      finalGateY - this.getHordeSpawnGapPixels(),
    );
    this.preparedHordeSection = section;
  }

  private activatePreparedHorde(): void {
    const section = this.preparedHordeSection;
    if (!section) throw new Error('Cannot activate a Siege horde that was not prepared.');
    this.preparedHordeCount = this.configureHorde(section);
    synchronizeSiegeHordeVisuals(this.zombies, this.spawnGroups);
    this.hordeCount = this.preparedHordeCount;
    this.preparedHordeCount = 0;
    this.preparedHordeSection = null;
    this.lastShotTime = this.elapsedSeconds;
  }

  private spawnHorde(
    section: SiegeSection,
    activate = true,
    initialHordeY = this.playerY - this.getHordeSpawnGapPixels(),
  ): void {
    const targetZombieCount = this.configureHorde(section);
    this.hordeCount = activate ? targetZombieCount : 0;
    this.preparedHordeCount = activate ? 0 : targetZombieCount;
    this.preparedHordeSection = activate ? null : section;
    this.zombies.splice(0, this.zombies.length, ...createSiegeHordeVisuals(this.spawnGroups));
    this.bullets.length = 0;
    this.hordeX = this.viewportWidth / 2;
    this.hordeY = initialHordeY;
    if (activate) this.lastShotTime = this.elapsedSeconds;
  }

  private getHordeSpawnGapPixels(): number {
    const gateScrollSpeed = getSiegeGateScrollSpeed(
      this.viewportHeight,
      this.data.rules.gateScrollSpeedPerViewport,
    );
    const gateSpacing = gateScrollSpeed * this.getGateSpawnIntervalSeconds();
    return Math.max(GATE_HEIGHT * 8, gateSpacing * 3);
  }

  private configureHorde(section: SiegeSection): number {
    const levelIndex = this.data.levels.findIndex(
      (level) => level.id === this.level.id,
    );
    if (levelIndex < 0) {
      throw new Error(`Siege level "${this.level.id}" is missing from its difficulty data.`);
    }
    const baseZombieCount = section.wall.zombies.reduce(
      (total, group) => total + group.count,
      0,
    );
    const targetZombieCount = this.endless
      ? baseZombieCount
      : getSiegeCombatHordeCount(
        baseZombieCount,
        this.troops,
        this.data.difficulty,
        levelIndex,
        this.data.levels.length,
      );
    this.spawnGroups = getSiegeCombatSpawnGroups(
      section.wall.zombies,
      targetZombieCount,
    ).map((group) => {
      return {
        kind: group.kind,
        count: group.count,
        remaining: group.count,
      };
    });
    return targetZombieCount;
  }

  private updateWall(deltaSeconds: number): void {
    if (this.hordeCount > 0) {
      const dx = this.playerX - this.hordeX;
      const dy = this.playerY - this.hordeY;
      const distance = Math.hypot(dx, dy);
      const hordeSpeed = 280 + this.difficultyIndex * 24;
      if (distance > 0) {
        const travel = Math.min(distance, hordeSpeed * deltaSeconds);
        this.hordeX += dx / distance * travel;
        this.hordeY += dy / distance * travel;
      }

      const shotInterval = getSiegeShotInterval(this.troops, this.data.difficulty);
      if (this.elapsedSeconds - this.lastShotTime >= shotInterval) {
        this.fireAtHorde();
        this.lastShotTime = this.elapsedSeconds;
      }
      for (const bullet of this.bullets) {
        bullet.x += bullet.directionX * 720 * deltaSeconds;
        bullet.y += bullet.directionY * 720 * deltaSeconds;
      }
      this.resolveBulletHits();
      for (let index = this.bullets.length - 1; index >= 0; index -= 1) {
        const bullet = this.bullets[index]!;
        if (
          bullet.x < -24 || bullet.x > this.viewportWidth + 24 ||
          bullet.y < -24 || bullet.y > this.viewportHeight + 24
        ) {
          this.bullets.splice(index, 1);
        }
      }
    }
    advanceSiegeHordeDeaths(this.zombies, deltaSeconds);

    if (this.hordeCount === 0) {
      if (!hasSiegeHordeDeathAnimation(this.zombies)) {
        if (this.endless) this.completeEndlessHorde();
        else this.completeSection();
      }
      return;
    }
    if (Math.hypot(this.playerX - this.hordeX, this.playerY - this.hordeY) <= 66) {
      this.troops = getSiegeRemainingTroops(this.troops, this.hordeCount);
      if (this.troops > 0) {
        if (this.endless) this.completeEndlessHorde();
        else this.completeSection();
      }
      else this.finish(false);
    }
  }

  private completeEndlessHorde(): void {
    this.hordeCount = 0;
    this.zombies.length = 0;
    this.bullets.length = 0;
    this.sectionsCompleted += 1;
    this.phase = 'running';
    this.accelerationElapsedSeconds = 0;
    this.advanceEndlessSection();
  }

  private fireAtHorde(): void {
    const tankOffsets = getSiegeTankFormation(getSiegeDisplayedUnitCount(this.troops));
    for (const [index, offset] of tankOffsets.entries()) {
      const x = this.playerX + offset.x;
      const y = this.playerY + offset.y;
      const dx = this.hordeX - x;
      const dy = this.hordeY - y;
      const distance = Math.hypot(dx, dy);
      this.bullets.push({
        id: this.nextEntityId++,
        x,
        y,
        directionX: distance === 0 ? 0 : dx / distance,
        directionY: distance === 0 ? 0 : dy / distance,
        damage: getSiegeBulletDamage(this.troops, index),
        formationOffsetX: offset.x,
        formationOffsetY: offset.y,
      });
    }
  }

  private resolveBulletHits(): void {
    const activeVisualCount = this.zombies.reduce(
      (count, zombie) => count + Number(zombie.remainingCount > 0),
      0,
    );
    const hordeRadius = Math.max(48, Math.sqrt(activeVisualCount) * 14);
    for (let index = this.bullets.length - 1; index >= 0; index -= 1) {
      if (this.hordeCount === 0) {
        this.bullets.length = 0;
        break;
      }
      const bullet = this.bullets[index]!;
      if (Math.hypot(bullet.x - this.hordeX, bullet.y - this.hordeY) > hordeRadius) {
        continue;
      }
      const damage = Math.min(this.hordeCount, bullet.damage);
      this.hordeCount -= damage;
      if (this.endless) this.zombiesKilled += damage;
      this.bullets.splice(index, 1);
      this.consumeZombieGroupCount(damage);
      const visualDamage = applySiegeHordeDamage(this.zombies, damage);
      if (visualDamage !== damage) {
        throw new Error('Siege horde visuals are out of sync with the enemy count.');
      }
    }
  }

  private consumeZombieGroupCount(count: number): void {
    let remaining = count;
    for (const group of this.spawnGroups) {
      if (remaining <= 0) break;
      const defeated = Math.min(group.remaining, remaining);
      group.remaining -= defeated;
      remaining -= defeated;
    }
    if (remaining > 0) {
      throw new Error('Siege horde groups are out of sync with the enemy count.');
    }
  }

  private completeSection(): void {
    if (this.sectionIndex + 1 >= this.level.sections.length) {
      this.finish(true);
      return;
    }
    this.sectionIndex += 1;
    this.rowIndex = 0;
    this.sectionStartElapsedSeconds = this.forwardElapsedSeconds;
    this.accelerationElapsedSeconds = 0;
    this.zombies.length = 0;
    this.bullets.length = 0;
    this.phase = 'running';
    this.publishState(true);
  }

  private finish(won: boolean): void {
    this.phase = won ? 'won' : 'lost';
    if (this.completed) return;
    this.completed = true;
    this.publishState(true);
    this.onComplete({
      won,
      finalTroops: this.troops,
      score: this.getScore(),
    });
  }

  private getScore(): number {
    if (!this.endless) return 0;
    return calculateImpossibleScore({
      sectionsCompleted: this.sectionsCompleted,
      gatesCleared: this.gatesCleared,
      zombiesKilled: this.zombiesKilled,
      ...(this.phase === 'won' || this.phase === 'lost'
        ? { survivingTroops: this.troops }
        : {}),
    });
  }

  private getSection(): SiegeSection {
    const section = this.sections[this.sectionIndex];
    if (!section) throw new RangeError('Siege section is out of range.');
    return section;
  }

  private publishState(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastStatePublishTime < 150) return;
    this.lastStatePublishTime = now;
    const section = this.getSection();
    this.onState({
      phase: this.phase,
      troops: this.troops,
      score: this.getScore(),
      sectionsCompleted: this.sectionsCompleted,
      gatesCleared: this.gatesCleared,
      zombiesKilled: this.zombiesKilled,
      playerX: this.playerX,
      playerY: this.playerY,
      sectionIndex: this.sectionIndex,
      rowIndex: this.rowIndex,
      rowCount: section?.elements.length ?? 0,
      zombiesRemaining: this.hordeCount,
      elapsedSeconds: this.elapsedSeconds,
    });
  }

  private render(): void {
    if (this.viewportWidth <= 0 || this.viewportHeight <= 0) return;
    const section = this.getSection();
    this.renderer.render({
      width: this.viewportWidth,
      height: this.viewportHeight,
      pixelRatio: this.pixelRatio,
      elapsedSeconds: this.elapsedSeconds,
      phase: this.phase,
      troops: this.troops,
      playerX: this.playerX,
      playerY: this.playerY,
      sectionIndex: this.sectionIndex,
      section,
      rowIndex: this.rowIndex,
      laneCount: this.laneCount,
      scrollDistance: this.backgroundScrollDistance,
      sectionElapsedSeconds: this.forwardElapsedSeconds - this.sectionStartElapsedSeconds,
      gateSpawnIntervalSeconds: this.getGateSpawnIntervalSeconds(),
      gateScrollSpeedPerViewport: this.data.rules.gateScrollSpeedPerViewport,
      isEndless: this.endless,
      ...(this.endless
        ? { endlessStartElapsedSeconds: this.sectionStartElapsedSeconds }
        : {}),
      hordeX: this.hordeX,
      hordeY: this.hordeY,
      hordeCount: this.hordeCount,
      zombies: this.zombies,
      bullets: this.bullets,
      gateEffects: this.gateEffects,
    });
  }
}
