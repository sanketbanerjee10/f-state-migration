import type { GameStateSnapshot } from '../core/GameState';
import type { GamePerformanceTimings } from '../core/GamePerformanceDiagnostics';
import { renderGameScene } from './Renderer';
import type { RenderLayers } from './RenderScene';
import type { ArenaRendererInterface, ArenaRenderSize } from './ArenaRendererInterface';
import { GAME_RUNTIME_CONFIG, GAME_RESPONSIVE_ZOOM_CONFIG, GAME_VIEWPORT } from '../core/GameConfig';

export class Canvas2DArenaRenderer implements ArenaRendererInterface {
  private context: CanvasRenderingContext2D | null = null;
  private cssWidth = 0;
  private cssHeight = 0;
  private pixelRatio = 1;

  constructor(private readonly canvas: HTMLCanvasElement) {}

  get eventElement(): HTMLCanvasElement {
    return this.canvas;
  }

  get initialized(): boolean {
    return this.context !== null;
  }

  init(): void {
    if (this.context) return;
    const context = this.canvas.getContext('2d', { alpha: false });
    if (!context) {
      throw new Error('Canvas 2D rendering is unavailable in this browser.');
    }
    this.context = context;
  }

  resize(size: ArenaRenderSize): void {
    if (!this.context) {
      throw new Error('Initialize the game renderer before resizing it.');
    }
    this.cssWidth = size.cssWidth;
    this.cssHeight = size.cssHeight;
    this.pixelRatio = Math.min(
      size.devicePixelRatio,
      GAME_RUNTIME_CONFIG.maximumDevicePixelRatio,
    );

    const backingWidth = Math.max(1, Math.round(size.cssWidth * this.pixelRatio));
    const backingHeight = Math.max(1, Math.round(size.cssHeight * this.pixelRatio));
    if (this.canvas.width !== backingWidth) this.canvas.width = backingWidth;
    if (this.canvas.height !== backingHeight) this.canvas.height = backingHeight;
  }

  render(
    _state: GameStateSnapshot,
    layers: RenderLayers,
    alpha: number,
    performanceTimings?: GamePerformanceTimings,
  ): void {
    if (!this.context || this.cssWidth <= 0 || this.cssHeight <= 0) return;
    const context = this.context;
    const backingWidth = this.canvas.width;
    const backingHeight = this.canvas.height;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = '#17201e';
    context.fillRect(0, 0, backingWidth, backingHeight);

    const scale = this.getViewportScale(this.cssWidth, this.cssHeight);
    const viewportWidth = this.cssWidth / scale;
    const viewportHeight = this.cssHeight / scale;
    context.setTransform(
      this.pixelRatio * scale,
      0,
      0,
      this.pixelRatio * scale,
      0,
      0,
    );
    renderGameScene(
      context,
      viewportWidth,
      viewportHeight,
      alpha,
      layers,
      performanceTimings,
    );
  }

  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
    if (this.cssWidth <= 0 || this.cssHeight <= 0) return null;
    const bounds = this.canvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    const scale = this.getViewportScale(this.cssWidth, this.cssHeight);
    const logicalSize = {
      width: this.cssWidth / scale,
      height: this.cssHeight / scale,
    };
    return {
      x: ((clientX - bounds.left) / bounds.width) * logicalSize.width,
      y: ((clientY - bounds.top) / bounds.height) * logicalSize.height,
    };
  }

  dispose(): void {
    this.context = null;
  }

  private getViewportScale(width: number, height: number): number {
    const aspectRatio = width / height;
    const zoom = aspectRatio < GAME_RESPONSIVE_ZOOM_CONFIG.portraitAspectRatio
      ? GAME_RESPONSIVE_ZOOM_CONFIG.portraitZoom
      : aspectRatio > GAME_RESPONSIVE_ZOOM_CONFIG.landscapeAspectRatio
        ? GAME_RESPONSIVE_ZOOM_CONFIG.landscapeZoom
        : 1;
    return Math.min(width / GAME_VIEWPORT.width, height / GAME_VIEWPORT.height) * zoom;
  }
}
