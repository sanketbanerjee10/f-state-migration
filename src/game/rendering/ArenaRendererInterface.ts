import type { GameState, GameStateSnapshot } from '../core/GameState';
import type { GamePerformanceTimings } from '../core/GamePerformanceDiagnostics';

export interface ArenaRenderSize {
  readonly cssWidth: number;
  readonly cssHeight: number;
  readonly devicePixelRatio: number;
}

export interface ArenaRendererDiagnostics {
  readonly mode: '3d';
  readonly drawCalls: number;
  readonly triangles: number;
  readonly activeInstances: number;
  readonly instanceBufferCapacity: number;
  readonly bufferGrowthCount: number;
  readonly contextLost: boolean;
  readonly pixelRatio: number;
  readonly cssWidth: number;
  readonly cssHeight: number;
}

export interface ArenaRendererInterface {
  readonly initialized: boolean;
  readonly eventElement: HTMLCanvasElement;
  init(): void;
  resize(size: ArenaRenderSize): void;
  render(
    state: GameStateSnapshot | GameState,
    performanceTimings?: GamePerformanceTimings,
  ): void;
  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null;
  getCrosshairScreenPosition?: () => { x: number; y: number } | null;
  getDiagnostics?: () => ArenaRendererDiagnostics;
  dispose(): void;
}
