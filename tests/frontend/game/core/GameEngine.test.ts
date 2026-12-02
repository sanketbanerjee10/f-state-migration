import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const rendererTestState = vi.hoisted(() => ({
  initializationError: null as Error | null,
}));

vi.mock('@/game/rendering/three/ThreeArenaRenderer', () => ({
  ThreeArenaRenderer: class {
    initialized = false;
    private state: { arenaWidth: number; arenaHeight: number } | null = null;

    constructor(private readonly canvas: HTMLCanvasElement) {}

    get eventElement(): HTMLCanvasElement {
      return this.canvas;
    }

    init(): void {
      if (rendererTestState.initializationError) {
        throw rendererTestState.initializationError;
      }
      this.initialized = true;
    }

    resize(size: {
      cssWidth: number;
      cssHeight: number;
      devicePixelRatio: number;
    }): void {
      this.canvas.width = Math.round(size.cssWidth * size.devicePixelRatio);
      this.canvas.height = Math.round(size.cssHeight * size.devicePixelRatio);
    }

    render(state: { arenaWidth: number; arenaHeight: number }): void {
      this.state = state;
    }

    screenToWorld(clientX: number, clientY: number) {
      if (!this.state) return null;
      const bounds = this.canvas.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return null;
      return {
        x: ((clientX - bounds.left) / bounds.width) * this.state.arenaWidth,
        y: ((clientY - bounds.top) / bounds.height) * this.state.arenaHeight,
      };
    }

    dispose(): void {
      this.initialized = false;
    }
  },
}));

import * as GameSimulation from '@/game/core/GameSimulation';
import { GameEngine } from '@/game/core/GameEngine';

function createCanvas() {
  const context = {
    arc: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    fillRect: vi.fn(),
    fillText: vi.fn(),
    lineTo: vi.fn(),
    moveTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    restore: vi.fn(),
    save: vi.fn(),
    setTransform: vi.fn(),
    stroke: vi.fn(),
    strokeRect: vi.fn(),
  };
  const canvasTarget = new EventTarget();
  const canvas = Object.assign(canvasTarget, {
    width: 0,
    height: 0,
    style: { display: '' },
    focus: vi.fn(),
    getContext: vi.fn(() => context),
    getBoundingClientRect: vi.fn(() => ({
      left: 0,
      top: 0,
      width: 960,
      height: 540,
    }) as DOMRect),
  }) as unknown as HTMLCanvasElement;
  return { canvas, context };
}

function dispatchKey(
  target: EventTarget,
  type: 'keydown' | 'keyup',
  code: string,
): KeyboardEvent {
  const event = new Event(type, { cancelable: true }) as KeyboardEvent;
  Object.defineProperty(event, 'code', { value: code });
  target.dispatchEvent(event);
  return event;
}

function dispatchMouse(
  target: EventTarget,
  type: 'mousemove' | 'mousedown',
  clientX: number,
  clientY: number,
): void {
  const event = new Event(type) as MouseEvent;
  Object.defineProperties(event, {
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  target.dispatchEvent(event);
}

function dispatchMouseAtWorldPosition(
  canvas: HTMLCanvasElement,
  engine: GameEngine,
  x: number,
  y: number,
): void {
  let state = engine.getGameState();
  if (!state) throw new Error('Game state must exist before aiming.');
  const bounds = canvas.getBoundingClientRect();
  dispatchMouse(
    canvas,
    'mousemove',
    bounds.left + (x / state.arenaWidth) * bounds.width,
    bounds.top + (y / state.arenaHeight) * bounds.height,
  );
}

function createJoystickTarget(left = 0): HTMLElement {
  const target = new EventTarget();
  const capturedPointers = new Set<number>();
  return Object.assign(target, {
    style: { setProperty: vi.fn() },
    getBoundingClientRect: vi.fn(
      () =>
        ({
          left,
          top: 0,
          width: 100,
          height: 100,
        }) as DOMRect,
    ),
    setPointerCapture: vi.fn((pointerId: number) =>
      capturedPointers.add(pointerId),
    ),
    hasPointerCapture: vi.fn((pointerId: number) =>
      capturedPointers.has(pointerId),
    ),
    releasePointerCapture: vi.fn((pointerId: number) =>
      capturedPointers.delete(pointerId),
    ),
  }) as unknown as HTMLElement;
}

function dispatchPointer(
  target: EventTarget,
  type: 'pointerdown' | 'pointermove' | 'pointerup' | 'pointercancel',
  pointerId: number,
  clientX: number,
  clientY: number,
): PointerEvent {
  const event = new Event(type, { cancelable: true }) as PointerEvent;
  Object.defineProperties(event, {
    pointerId: { value: pointerId },
    clientX: { value: clientX },
    clientY: { value: clientY },
  });
  target.dispatchEvent(event);
  return event;
}

describe('GameEngine', () => {
  let nextFrameId: number;
  let callbacks: Map<number, FrameRequestCallback>;
  let hidden: boolean;
  let documentListeners: Map<string, EventListener>;
  let windowListeners: Map<string, EventListener>;

  beforeEach(() => {
    rendererTestState.initializationError = null;
    nextFrameId = 0;
    callbacks = new Map();
    hidden = false;
    documentListeners = new Map();
    windowListeners = new Map();

    vi.stubGlobal('window', {
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        windowListeners.set(type, listener);
      }),
      removeEventListener: vi.fn((type: string) => {
        windowListeners.delete(type);
      }),
      requestAnimationFrame: vi.fn((callback: FrameRequestCallback) => {
        const id = ++nextFrameId;
        callbacks.set(id, callback);
        return id;
      }),
      cancelAnimationFrame: vi.fn((id: number) => callbacks.delete(id)),
    });
    vi.stubGlobal('document', {
      get hidden() {
        return hidden;
      },
      addEventListener: vi.fn((type: string, listener: EventListener) => {
        documentListeners.set(type, listener);
      }),
      removeEventListener: vi.fn((type: string) => {
        documentListeners.delete(type);
      }),
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('focuses the active renderer input element', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);

    engine.initialize();
    engine.focusInput();

    expect(canvas.focus).toHaveBeenCalledOnce();
    engine.destroy();
  });

  it('creates an expanded arena by default', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);

    engine.initialize();
    engine.resize(960, 540, 3);

    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist after resize.');
    expect(state.arenaMapSize).toBe('big');
    expect(state.arenaWidth).toBe(4000);
    expect(state.arenaHeight).toBe(2640);

    engine.destroy();
  });

  it('uses the expanded playable arena for Survival and Campaign', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);

    engine.initialize();
    engine.resize(960, 540, 1);
    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist after resize.');
    expect(state.arenaMapSize).toBe('big');
    expect(state.arenaWidth).toBe(4000);
    expect(state.arenaHeight).toBe(2640);
    expect(state.arenaObstacles.length).toBeGreaterThan(7);

    engine.destroy();
  });

  it('propagates 3D renderer initialization failures', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    const initializationError = new Error('WebGL is unavailable.');
    rendererTestState.initializationError = initializationError;

    expect(() => engine.initialize()).toThrow(initializationError);
    engine.destroy();
  });

  it('uses third-person-relative movement for campaign in 3D mode', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);

    engine.initialize();
    engine.resize(960, 540, 1);
    engine.reset('level', 1);
    engine.start();

    const state = engine.getGameState();
    if (!state) throw new Error('Campaign state must exist in 3D mode.');
    expect(state.arenaMapSize).toBe('big');

    dispatchKey(canvas, 'keydown', 'KeyW');
    const movement = engine.getMovementInput();
    expect(movement.x).toBeCloseTo(Math.cos(state.player.aimAngle));
    expect(movement.y).toBeCloseTo(Math.sin(state.player.aimAngle));

    engine.destroy();
  });

  it('uses right-click for support-turret placement instead of pointer lock in 3D', () => {
    const { canvas } = createCanvas();
    const requestPointerLock = vi.fn();
    Object.assign(canvas, { requestPointerLock });
    const placeSupportTurret = vi
      .spyOn(GameSimulation, 'placeSupportTurret')
      .mockReturnValue(true);
    const engine = new GameEngine(canvas);

    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();

    const event = new Event('pointerdown', { cancelable: true }) as PointerEvent;
    Object.defineProperties(event, {
      button: { value: 2 },
      clientX: { value: 480 },
      clientY: { value: 270 },
      pointerType: { value: 'mouse' },
    });
    canvas.dispatchEvent(event);

    expect(placeSupportTurret).toHaveBeenCalledOnce();
    expect(requestPointerLock).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(true);

    engine.destroy();
    placeSupportTurret.mockRestore();
  });

  it('keeps only one animation loop scheduled and clamps long frame delays', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);

    engine.start();
    engine.start();
    expect(callbacks.size).toBe(1);

    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    const second = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(second[0]);
    second[1](10_000);
    expect(callbacks.size).toBe(1);
    expect(engine.getElapsedSeconds()).toBe(0.05);

    engine.pause();
    expect(callbacks.size).toBe(0);
    engine.destroy();
  });

  it('suspends while hidden and resumes without a duplicate frame loop', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();
    expect(callbacks.size).toBe(1);

    hidden = true;
    documentListeners.get('visibilitychange')?.(new Event('visibilitychange'));
    expect(callbacks.size).toBe(0);

    hidden = false;
    documentListeners.get('visibilitychange')?.(new Event('visibilitychange'));
    documentListeners.get('visibilitychange')?.(new Event('visibilitychange'));
    expect(callbacks.size).toBe(1);

    engine.destroy();
    expect(documentListeners.has('visibilitychange')).toBe(false);
    expect(callbacks.size).toBe(0);
  });

  it('keeps keyboard and joystick input disabled when started in a hidden tab', () => {
    hidden = true;
    const { canvas } = createCanvas();
    const movementJoystick = createJoystickTarget();
    const aimJoystick = createJoystickTarget(200);
    const engine = new GameEngine(canvas);
    engine.initialize({
      movement: movementJoystick,
      aim: aimJoystick,
    });
    engine.resize(960, 540, 1);
    engine.start();

    const hiddenKey = dispatchKey(canvas, 'keydown', 'KeyD');
    const hiddenPointer = dispatchPointer(
      movementJoystick,
      'pointerdown',
      1,
      100,
      50,
    );
    expect(hiddenKey.defaultPrevented).toBe(false);
    expect(hiddenPointer.defaultPrevented).toBe(false);
    expect(engine.getMovementInput()).toEqual({ x: 0, y: 0 });
    expect(callbacks.size).toBe(0);

    hidden = false;
    documentListeners.get('visibilitychange')?.(new Event('visibilitychange'));
    const visibleKey = dispatchKey(canvas, 'keydown', 'KeyD');
    const visiblePointer = dispatchPointer(
      movementJoystick,
      'pointerdown',
      2,
      100,
      50,
    );
    expect(visibleKey.defaultPrevented).toBe(true);
    expect(visiblePointer.defaultPrevented).toBe(true);
    const yaw = engine.getGameState()?.player.aimAngle ?? 0;
    expect(engine.getMovementInput().x).toBeCloseTo(-Math.sin(yaw));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.cos(yaw));
    engine.destroy();
  });

  it('continues turning while the aim joystick is held and stops on release', () => {
    const { canvas } = createCanvas();
    const movementJoystick = createJoystickTarget();
    const aimJoystick = createJoystickTarget(200);
    const engine = new GameEngine(canvas);
    engine.initialize({
      movement: movementJoystick,
      aim: aimJoystick,
    });
    engine.resize(960, 540, 1);
    engine.start();

    const initialAngle = engine.getGameState()?.player.aimAngle;
    if (initialAngle === undefined) {
      throw new Error('Game state must exist before testing mobile aim.');
    }

    dispatchPointer(aimJoystick, 'pointerdown', 1, 250, 50);
    dispatchPointer(aimJoystick, 'pointermove', 1, 300, 50);

    const advanceFrame = (timestamp: number) => {
      const frame = callbacks.entries().next().value as
        | [number, FrameRequestCallback]
        | undefined;
      if (!frame) throw new Error('The game loop must schedule another frame.');
      callbacks.delete(frame[0]);
      frame[1](timestamp);
    };
    advanceFrame(0);
    advanceFrame(100);
    const angleAfterFirstStep = engine.getGameState()?.player.aimAngle;
    advanceFrame(200);
    const angleAfterSecondStep = engine.getGameState()?.player.aimAngle;

    expect(angleAfterFirstStep).toBeGreaterThan(initialAngle);
    expect(angleAfterSecondStep).toBeGreaterThan(angleAfterFirstStep ?? initialAngle);

    dispatchPointer(aimJoystick, 'pointerup', 1, 300, 50);
    advanceFrame(300);
    expect(engine.getGameState()?.player.aimAngle).toBeCloseTo(
      angleAfterSecondStep ?? initialAngle,
    );
    engine.destroy();
  });

  it('reports the current gameplay entity count in development diagnostics', () => {
    const { canvas } = createCanvas();
    const onDiagnostics = vi.fn();
    const engine = new GameEngine(canvas, onDiagnostics);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();

    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    const second = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(second[0]);
    second[1](1000);

    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist while running.');
    const expectedEntityCount = 1 +
      state.zombies.length +
      state.items.length +
      state.gasCylinders.length +
      state.oilFirePatches.length +
      state.contaminatedObjects.length +
      state.militaryObjects.length +
      state.supportTurrets.length +
      state.projectiles.length +
      state.impacts.length +
      state.damageNumbers.length +
      state.collectionEffects.length;
    expect(onDiagnostics).toHaveBeenCalledWith(
      expect.objectContaining({ entityCount: expectedEntityCount }),
    );
    engine.destroy();
  });

  it('exposes stat allocation and resets all run state for a retry', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    expect(() => engine.adjustStat('damage', 1)).toThrow(RangeError);

    engine.start();
    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    expect(engine.getGameState()?.wave.enemiesSpawned).toBe(1);

    engine.reset();
    expect(engine.getGameState()).toMatchObject({
      elapsedSeconds: 0,
      zombies: [],
      items: [],
      score: 0,
      statistics: {
        highestWaveReached: 1,
        highestWaveCleared: 0,
        zombiesKilled: 0,
        orbsCollected: 0,
        upgradesSelected: 0,
      },
      wave: {
        currentWave: 1,
        phase: 'combat',
        enemiesSpawned: 0,
      },
    });
    engine.destroy();
  });

  it('moves the preview player with focused WASD/arrow input at a normalized diagonal speed', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();

    const initialPosition = engine.getPlayerPosition();
    const yaw = engine.getGameState()?.player.aimAngle ?? 0;
    const up = dispatchKey(canvas, 'keydown', 'KeyW');
    const right = dispatchKey(canvas, 'keydown', 'ArrowRight');
    expect(up.defaultPrevented).toBe(true);
    expect(right.defaultPrevented).toBe(true);
    const diagonalX = (Math.cos(yaw) - Math.sin(yaw)) / Math.SQRT2;
    const diagonalY = (Math.sin(yaw) + Math.cos(yaw)) / Math.SQRT2;
    expect(engine.getMovementInput().x).toBeCloseTo(diagonalX);
    expect(engine.getMovementInput().y).toBeCloseTo(diagonalY);

    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    const second = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(second[0]);
    second[1](50);

    const movedPosition = engine.getPlayerPosition();
    const movementSpeed = engine.getGameState()?.player.movementSpeed;
    if (movementSpeed === undefined) {
      throw new Error('Player movement speed must be available while running.');
    }
    expect(movedPosition.x - initialPosition.x).toBeCloseTo(
      movementSpeed * 0.05 * diagonalX,
    );
    expect(movedPosition.y - initialPosition.y).toBeCloseTo(
      movementSpeed * 0.05 * diagonalY,
    );

    dispatchKey(canvas, 'keyup', 'ArrowRight');
    expect(engine.getMovementInput().x).toBeCloseTo(Math.cos(yaw));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.sin(yaw));
    engine.pause();
    expect(engine.getMovementInput()).toEqual({ x: 0, y: 0 });
    dispatchKey(canvas, 'keydown', 'ArrowRight');
    expect(engine.getMovementInput()).toEqual({ x: 0, y: 0 });
    engine.resume();
    dispatchKey(canvas, 'keydown', 'ArrowRight');
    expect(engine.getMovementInput().x).toBeCloseTo(-Math.sin(yaw));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.cos(yaw));
    engine.destroy();
  });

  it('clears held keys on canvas/window blur and detaches keyboard listeners on destroy', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.start();

    dispatchKey(canvas, 'keydown', 'KeyD');
    expect(engine.getMovementInput().x).toBeCloseTo(0);
    expect(engine.getMovementInput().y).toBeCloseTo(1);
    canvas.dispatchEvent(new Event('blur'));
    expect(engine.getMovementInput().x).toBeCloseTo(0);
    expect(engine.getMovementInput().y).toBeCloseTo(0);

    dispatchKey(canvas, 'keydown', 'ArrowDown');
    expect(engine.getMovementInput()).toEqual({ x: -1, y: 0 });
    windowListeners.get('blur')?.(new Event('blur'));
    expect(engine.getMovementInput().x).toBeCloseTo(0);
    expect(engine.getMovementInput().y).toBeCloseTo(0);

    engine.destroy();
    dispatchKey(canvas, 'keydown', 'KeyA');
    expect(engine.getMovementInput().x).toBeCloseTo(0);
    expect(engine.getMovementInput().y).toBeCloseTo(0);
    expect(windowListeners.has('blur')).toBe(false);
  });

  it('keeps player movement inside the visible arena bounds', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();
    const initialPosition = engine.getPlayerPosition();
    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist after starting.');
    dispatchKey(canvas, 'keydown', 'ArrowLeft');

    for (let frame = 0; frame < 100; frame += 1) {
      const next = callbacks.entries().next().value as [number, FrameRequestCallback];
      callbacks.delete(next[0]);
      next[1](frame * 50);
    }

    const position = engine.getPlayerPosition();
    expect(position.x).toBeLessThanOrEqual(initialPosition.x);
    expect(position.x).toBeGreaterThanOrEqual(state.player.radius);
    expect(position.x).toBeLessThanOrEqual(state.arenaWidth - state.player.radius);
    expect(position.y).toBeGreaterThanOrEqual(state.player.radius);
    expect(position.y).toBeLessThanOrEqual(state.arenaHeight - state.player.radius);
    engine.destroy();
  });

  it('aims from the mouse in logical coordinates independently from movement', () => {
    const { canvas } = createCanvas();
    vi.mocked(canvas.getBoundingClientRect).mockReturnValue({
      left: 100,
      top: 50,
      width: 480,
      height: 270,
    } as DOMRect);
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(480, 270, 2);
    engine.start();

    const before = engine.getPlayerPosition();
    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist before aiming.');
    const targetX = state.player.x < state.arenaWidth / 2
      ? state.player.x + 120
      : state.player.x - 120;
    const targetY = state.player.y < state.arenaHeight / 2
      ? state.player.y + 80
      : state.player.y - 80;
    const expectedAngle = Math.atan2(
      targetY - state.player.y,
      targetX - state.player.x,
    );
    dispatchMouseAtWorldPosition(canvas, engine, targetX, targetY);

    expect(engine.getAimAngle()).toBeCloseTo(expectedAngle);
    expect(engine.getPlayerPosition()).toEqual(before);

    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    const shot = engine.getGameState()?.projectiles[0];
    expect(shot?.directionX).toBeCloseTo(Math.cos(expectedAngle));
    expect(shot?.directionY).toBeCloseTo(Math.sin(expectedAngle));
    expect(engine.getPlayerPosition()).toEqual(before);

    dispatchKey(canvas, 'keydown', 'KeyD');
    expect(engine.getMovementInput().x).toBeCloseTo(-Math.sin(expectedAngle));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.cos(expectedAngle));
    expect(engine.getAimAngle()).toBeCloseTo(expectedAngle);

    engine.pause();
    const pausedAngle = engine.getAimAngle();
    dispatchMouse(canvas, 'mousemove', 100, 145);
    expect(engine.getAimAngle()).toBe(pausedAngle);
    engine.destroy();
  });

  it('preserves the last valid mouse aim at the player and after mouse leave', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();

    const state = engine.getGameState();
    if (!state) throw new Error('Game state must exist before aiming.');
    const targetX = state.player.x < state.arenaWidth / 2
      ? state.player.x + 80
      : state.player.x - 80;
    const targetY = state.player.y;
    dispatchMouseAtWorldPosition(canvas, engine, targetX, targetY);
    const aimedRight = engine.getAimAngle();
    expect(aimedRight).toBeCloseTo(targetX > state.player.x ? 0 : Math.PI);

    dispatchMouseAtWorldPosition(
      canvas,
      engine,
      state.player.x,
      state.player.y,
    );
    expect(engine.getAimAngle()).toBe(aimedRight);

    canvas.dispatchEvent(new Event('mouseleave'));
    expect(engine.getAimAngle()).toBe(aimedRight);
    engine.destroy();
  });

  it('detaches mouse listeners on destroy', () => {
    const { canvas } = createCanvas();
    const engine = new GameEngine(canvas);
    engine.initialize();
    engine.resize(960, 540, 1);
    engine.start();
    engine.destroy();

    dispatchMouse(canvas, 'mousemove', 760, 270);
    expect(engine.getAimAngle()).toBe(-0.22);
  });

  it('transforms mobile movement relative to the camera direction', () => {
    const { canvas } = createCanvas();
    const movementJoystick = createJoystickTarget();
    const aimJoystick = createJoystickTarget(200);
    const engine = new GameEngine(canvas);
    engine.initialize({
      movement: movementJoystick,
      aim: aimJoystick,
    });
    engine.resize(960, 540, 1);
    engine.start();

    const initialPosition = engine.getPlayerPosition();
    const initialAngle = engine.getAimAngle();
    dispatchPointer(movementJoystick, 'pointerdown', 1, 100, 50);
    expect(engine.getMovementInput().x).toBeCloseTo(-Math.sin(initialAngle));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.cos(initialAngle));
    expect(engine.getAimAngle()).toBe(initialAngle);

    const first = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(first[0]);
    first[1](0);
    const second = callbacks.entries().next().value as [number, FrameRequestCallback];
    callbacks.delete(second[0]);
    second[1](50);
    expect(engine.getPlayerPosition().x).toBeGreaterThan(initialPosition.x);

    dispatchPointer(movementJoystick, 'pointerup', 1, 100, 50);
    expect(engine.getMovementInput()).toEqual({ x: 0, y: 0 });
    expect(engine.getAimAngle()).toBe(initialAngle);

    engine.pause();
    dispatchPointer(movementJoystick, 'pointerdown', 3, 100, 50);
    expect(engine.getMovementInput()).toEqual({ x: 0, y: 0 });
    engine.resume();
    dispatchPointer(movementJoystick, 'pointerdown', 4, 100, 50);
    expect(engine.getMovementInput().x).toBeCloseTo(-Math.sin(initialAngle));
    expect(engine.getMovementInput().y).toBeCloseTo(Math.cos(initialAngle));
    engine.destroy();

    const priorCalls = movementJoystick.setPointerCapture;
    dispatchPointer(movementJoystick, 'pointerdown', 5, 100, 50);
    expect(priorCalls).toHaveBeenCalledTimes(2);
  });
});
