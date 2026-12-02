import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import type { GameItemType, GameState, GameStateSnapshot } from '../../core/GameState';
import type { GamePerformanceTimings } from '../../core/GamePerformanceDiagnostics';
import {
  ARENA_COLLIDER_HEIGHTS,
  getProjectileWorldHeight,
} from '../../core/ArenaCollision3D';
import type { ArenaRendererInterface, ArenaRenderSize } from '../ArenaRendererInterface';
import { GAME_PALETTE } from '../GamePalette';
import { THREE_STRESS_CONFIG } from './ThreeStressConfig';
import {
  getThreeFacingRotation,
  getThreeZombieFacingRotation,
  simulationToWorld,
  worldToSimulation,
} from './ThreeArenaCoordinates';
import {
  getOrbTimerProgress,
  ITEM_VISUAL_REGISTRY,
} from './ThreeVisualRegistry';
import type { ArenaRendererDiagnostics } from '../ArenaRendererInterface';
import { THREE_ARENA_CONFIG } from './ThreeArenaConfig';
import { drawOrbGlyph } from '../OrbGlyphRenderer';
import {
  drawThreeArenaFloor,
  getThreeObstacleVisualDimensions,
  THREE_ARENA_THEME_VISUALS,
} from './ThreeArenaMapVisuals';
import { createArenaProp, updateArenaPropVisual } from './assets/arenaPropFactory';
import {
  createIndustrialArenaModelVisual,
  fitIndustrialGroundTile,
  getIndustrialGroundHeightAt,
  getIndustrialArenaAsset,
  getIndustrialArenaVisualDimensions,
  getIndustrialGroundTileAsset,
  INDUSTRIAL_GROUND_TILE_HEIGHT,
} from './assets/industrialArenaAssets';
import type {
  IndustrialArenaAssetSpec,
  IndustrialArenaModelVisual,
} from './assets/industrialArenaAssets';
import { getIndustrialGroundTileLayout } from '../../arena/IndustrialArenaGroundTiles';
import {
  createOilFirePatchVisual,
  createSandSpillVisual,
  type ArenaEffectVisual,
} from './assets/arenaEffects';
import {
  BOSS_CONFIG,
  ENEMY_ABILITY_CONFIG,
  GAME_COMBAT_CONFIG,
  INDUSTRIAL_OBJECT_CONFIG,
  MILITARY_OBJECT_CONFIG,
} from '../../core/GameConfig';
import type {
  ArenaPropState,
  ArenaPropType,
  ArenaPropVisual,
} from './assets/arenaPropTypes';
import type {
  ArenaThemeId,
  MilitaryOutpostEntity,
} from '../../arena/ArenaSystem';
import { getIndustrialGeneratorPhase } from '../../arena/IndustrialArenaSystem';
import type { ContaminatedArenaEntity } from '../../arena/ContaminatedArenaSystem';
import {
  getThirdPersonCameraDistances,
  getThirdPersonLookTarget,
  getThirdPersonMuzzlePosition,
  THIRD_PERSON_CAMERA_CONFIG,
  THIRD_PERSON_AIM_POINT_HEIGHT,
} from './ThirdPersonCameraConfig';
import {
  applyElite,
  auditWiring,
  clearElite,
  createZombie,
  resetAudit,
  updateZombie,
  type ZombieEliteKind,
  type ZombieAnimationState,
  type ZombieAction,
  type ZombieModel,
  type ZombieModelType,
} from './ZombieModels';
import { disposeTankModel, fitTankModel } from './TankModel';
import { ArenaSky, getArenaSkyVariant } from './ArenaSky';

const ITEM_TYPES: readonly GameItemType[] = [
  'health', 'damage', 'rapidFire', 'shield', 'bomb',
  'magnet', 'turret', 'cursed', 'rareGold',
];
const TANK_MODEL_SIZE_MULTIPLIER = 1.5;
const TANK_MODEL_LENGTH =
  THIRD_PERSON_CAMERA_CONFIG.playerHeight * TANK_MODEL_SIZE_MULTIPLIER;
const INDUSTRIAL_PROP_MINIMUM_SIZE = TANK_MODEL_LENGTH * 1.25;

export const THREE_IMPACT_EFFECT_RADIUS = 3.5;

function createIndustrialAssetRoot(state: ArenaPropState): ArenaPropVisual {
  const root = new THREE.Group();
  root.userData.state = state;
  return {
    root,
    setState(nextState) {
      root.userData.state = nextState;
    },
    dispose() {
      root.removeFromParent();
    },
  };
}

function createOrbTexture(type: GameItemType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the orb canvas context.');

  const visual = ITEM_VISUAL_REGISTRY[type];
  const surface = context.createRadialGradient(86, 74, 5, 128, 128, 122);
  surface.addColorStop(0, visual.rimColor);
  surface.addColorStop(0.24, visual.color);
  surface.addColorStop(0.82, visual.color);
  surface.addColorStop(1, visual.rimColor);
  context.fillStyle = surface;
  context.beginPath();
  context.arc(128, 128, 119, 0, Math.PI * 2);
  context.fill();
  context.strokeStyle = visual.rimColor;
  context.lineWidth = 6;
  context.stroke();

  const highlight = context.createRadialGradient(86, 78, 1, 86, 78, 58);
  highlight.addColorStop(0, 'rgba(255, 255, 255, 0.52)');
  highlight.addColorStop(0.42, 'rgba(255, 255, 255, 0.2)');
  highlight.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = highlight;
  context.beginPath();
  context.arc(86, 78, 58, 0, Math.PI * 2);
  context.fill();
  drawOrbGlyph(context, type, canvas.width * 0.5, canvas.height * 0.5, 80);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createItemGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the orb glow canvas context.');

  const glow = context.createRadialGradient(64, 64, 0, 64, 64, 64);
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
  glow.addColorStop(0.35, 'rgba(255, 255, 255, 0.38)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, canvas.width, canvas.height);

  return new THREE.CanvasTexture(canvas);
}

function createZombieShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the zombie shadow canvas context.');
  const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
  gradient.addColorStop(0, 'rgba(0, 0, 0, 0.6)');
  gradient.addColorStop(0.6, 'rgba(0, 0, 0, 0.3)');
  gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(canvas);
}

export function createThreeImpactGeometry(): THREE.IcosahedronGeometry {
  return new THREE.IcosahedronGeometry(THREE_IMPACT_EFFECT_RADIUS, 0);
}

export function getThreeImpactPulseScale(progress: number): number {
  const clampedProgress = THREE.MathUtils.clamp(progress, 0, 1);
  return Math.sin(Math.PI * clampedProgress);
}

export class ThreeArenaRenderer implements ArenaRendererInterface {
  private webglCanvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private floor: THREE.Mesh | null = null;
  private floorTexture: THREE.CanvasTexture | null = null;
  private floorCanvas: HTMLCanvasElement | null = null;
  private floorTheme: ArenaThemeId | null = null;
  private floorArenaWidth: number | null = null;
  private floorArenaHeight: number | null = null;
  private hemisphereLight: THREE.HemisphereLight | null = null;
  private keyLight: THREE.DirectionalLight | null = null;
  private rimLight: THREE.DirectionalLight | null = null;
  private player: THREE.Group | null = null;
  private playerPlaceholder: THREE.Mesh | null = null;
  private gun: THREE.Mesh | null = null;
  private playerModelLoadToken = 0;
  private zombieModels = new Map<number, ZombieModel>();
  private itemMeshes = new Map<string, THREE.InstancedMesh>();
  private itemTextures = new Map<GameItemType, THREE.CanvasTexture>();
  private itemGlow: THREE.InstancedMesh | null = null;
  private itemGlowTexture: THREE.CanvasTexture | null = null;
  private itemTimer: THREE.InstancedMesh | null = null;
  private itemTimerTrack: THREE.InstancedMesh | null = null;
  private healthBars: THREE.InstancedMesh | null = null;
  private projectiles: THREE.InstancedMesh | null = null;
  private hazards: THREE.InstancedMesh | null = null;
  private impacts: THREE.InstancedMesh | null = null;
  private arenaPropVisuals = new Map<string, ArenaPropVisual>();
  private industrialArenaModelVisuals = new Map<string, IndustrialArenaModelVisual>();
  private industrialAssetLoads = new Map<string, Promise<THREE.Object3D>>();
  private industrialAssetLoadToken = 0;
  private dracoLoader: DRACOLoader | null = null;
  private arenaSky: ArenaSky | null = null;
  private industrialGroundTiles: THREE.Group | null = null;
  private industrialGroundLayoutKey: string | null = null;
  private industrialGroundTileToken = 0;
  private activeArenaPropIds = new Set<string>();
  private arenaEffectVisuals = new Map<string, ArenaEffectVisual>();
  private activeArenaEffectIds = new Set<string>();
  private damageNumbers: THREE.InstancedMesh | null = null;
  private collectionEffects: THREE.InstancedMesh | null = null;
  private cssWidth = 0;
  private cssHeight = 0;
  private arenaWidth = 960;
  private arenaHeight = 540;
  private contextLost = false;
  private zombieBlobShadow: THREE.InstancedMesh | null = null;
  private zombieShadowTexture: THREE.CanvasTexture | null = null;
  private zombieEyes: THREE.InstancedMesh | null = null;
  private bufferGrowthCount = 0;
  private readonly cameraTargetPosition = new THREE.Vector3();
  private readonly cameraForward = new THREE.Vector3();
  private readonly cameraRight = new THREE.Vector3();
  private readonly cameraUp = new THREE.Vector3();
  private readonly itemTimerColor = new THREE.Color();
  private readonly crosshairWorld = new THREE.Vector3();
  private readonly crosshairScreen = new THREE.Vector3();
  private previousRenderTime = 0;
  private previousArenaVisualTime = 0;
  private lastZombieAuditTime = 0;
  private arenaVisualDeltaSeconds = 0;
  private visualPlayerYaw = -0.22;
  private readonly itemCounts: Record<string, number> = Object.create(null);
  private readonly matrix = new THREE.Object3D();
  private readonly projectileColor = new THREE.Color();
  private readonly raycaster = new THREE.Raycaster();
  private readonly industrialGroundRaycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly gunPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -18);
  private readonly worldHit = new THREE.Vector3();
  private handleContextLost: ((event: Event) => void) | null = null;
  private handleContextRestored: (() => void) | null = null;

  constructor(private readonly ownerCanvas: HTMLCanvasElement) {}

  get initialized(): boolean {
    return this.renderer !== null && this.scene !== null && this.camera !== null;
  }

  get eventElement(): HTMLCanvasElement {
    return this.webglCanvas ?? this.ownerCanvas;
  }

  init(): void {
    if (this.initialized) return;
    if (import.meta.env.DEV) resetAudit();
    const playerModelLoadToken = ++this.playerModelLoadToken;
    const host = this.ownerCanvas.parentElement;
    if (!host) throw new Error('Three.js rendering requires a canvas host element.');

    const canvas = document.createElement('canvas');
    canvas.className = 'game-three-canvas';
    canvas.setAttribute('aria-label', '3D game view');
    canvas.tabIndex = 0;
    host.appendChild(canvas);
    this.webglCanvas = canvas;

    try {
      this.renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      canvas.remove();
      this.webglCanvas = null;
      throw error;
    }
    this.renderer.setPixelRatio(1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = false;
    this.ownerCanvas.style.display = 'none';
    canvas.style.width = '100%';
    canvas.style.height = '100%';

    this.scene = new THREE.Scene();
    this.arenaSky = new ArenaSky(this.scene, this.createGLTFLoader());
    const militaryVisuals = THREE_ARENA_THEME_VISUALS.military;
    this.scene.background = new THREE.Color(militaryVisuals.sky);
    this.hemisphereLight = new THREE.HemisphereLight(militaryVisuals.ambient, '#2a2d3d', 0.85);
    this.keyLight = new THREE.DirectionalLight('#fff1dd', 0.75);
    this.keyLight.position.set(-120, 260, 160);
    this.rimLight = new THREE.DirectionalLight('#8fb0ff', 0.35);
    this.rimLight.position.set(140, 120, -200);
    this.scene.add(this.hemisphereLight, this.keyLight, this.rimLight);
    this.camera = new THREE.PerspectiveCamera(
      THREE_ARENA_CONFIG.fieldOfViewDegrees,
      1,
      THREE_ARENA_CONFIG.nearClip,
      THREE_ARENA_CONFIG.farClip,
    );

    this.floorCanvas = document.createElement('canvas');
    this.floorCanvas.width = 1024;
    this.floorCanvas.height = 576;
    drawThreeArenaFloor(this.floorCanvas, 'military');
    this.floorTexture = new THREE.CanvasTexture(this.floorCanvas);
    this.floorTexture.colorSpace = THREE.SRGBColorSpace;
    this.floorTexture.anisotropy = 4;
    this.floorTheme = 'military';
    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(960, 540),
      new THREE.MeshStandardMaterial({
        map: this.floorTexture,
        roughness: 0.96,
        metalness: 0.02,
      }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -1;
    this.scene.add(this.floor);
    this.industrialGroundTiles = new THREE.Group();
    this.industrialGroundTiles.name = 'industrial-ground-tiles';
    this.industrialGroundTiles.visible = false;
    this.scene.add(this.industrialGroundTiles);

    this.player = new THREE.Group();
    this.playerPlaceholder = new THREE.Mesh(
      new THREE.CapsuleGeometry(10, 24, 4, 8),
      new THREE.MeshLambertMaterial({ color: '#e8edf0' }),
    );
    this.playerPlaceholder.position.y = THIRD_PERSON_CAMERA_CONFIG.playerHeight * 0.5;
    this.player.add(this.playerPlaceholder);
    this.scene.add(this.player);

    this.gun = new THREE.Mesh(
      new THREE.BoxGeometry(34, 5, 5),
      new THREE.MeshLambertMaterial({ color: '#cfd7d2' }),
    );
    this.gun.position.y = 18;
    this.scene.add(this.gun);

    for (const type of ITEM_TYPES) {
      const visual = ITEM_VISUAL_REGISTRY[type];
      const orbTexture = createOrbTexture(type);
      this.itemTextures.set(type, orbTexture);
      const mesh = new THREE.InstancedMesh(
        new THREE.PlaneGeometry(2, 2),
        new THREE.MeshBasicMaterial({
          map: orbTexture,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
        300,
      );
      mesh.count = 0;
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.itemMeshes.set(type, mesh);
    }
    this.itemGlowTexture = createItemGlowTexture();
    this.itemGlow = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        map: this.itemGlowTexture,
        color: '#ffffff',
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      300,
    );
    this.itemGlow.rotation.x = -Math.PI / 2;
    this.itemGlow.frustumCulled = false;
    this.scene.add(this.itemGlow);
    this.itemTimer = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.95,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      300,
    );
    this.itemTimer.count = 0;
    this.itemTimer.frustumCulled = false;
    this.scene.add(this.itemTimer);
    this.itemTimerTrack = new THREE.InstancedMesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.MeshBasicMaterial({
        color: '#ffffff',
        transparent: true,
        opacity: 0.58,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
      300,
    );
    this.itemTimerTrack.count = 0;
    this.itemTimerTrack.frustumCulled = false;
    this.scene.add(this.itemTimerTrack);

    this.projectiles = this.createInstancedMesh(
      new THREE.SphereGeometry(4, 8, 6),
      '#ffd37a',
      500,
    );
    this.hazards = this.createInstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 12),
      '#b5d85a',
      200,
    );
    this.impacts = this.createInstancedMesh(
      createThreeImpactGeometry(),
      '#f2b36d',
      300,
    );
    this.healthBars = this.createInstancedMesh(
      new THREE.PlaneGeometry(1, 1),
      '#69b86b',
      36,
    );
    this.damageNumbers = this.createInstancedMesh(
      new THREE.SphereGeometry(2, 6, 4),
      '#fff4d6',
      300,
    );
    this.collectionEffects = this.createInstancedMesh(
      new THREE.TorusGeometry(10, 2, 6, 12),
      '#ffd37a',
      300,
    );
    this.scene.add(
      this.projectiles,
      this.hazards,
      this.impacts,
      this.healthBars,
      this.damageNumbers,
      this.collectionEffects,
    );
    this.zombieBlobShadow = this.createInstancedMesh(
      new THREE.CircleGeometry(22, 18),
      '#07100d',
      36,
    );
    this.zombieShadowTexture = createZombieShadowTexture();
    const previousShadowMaterial = this.zombieBlobShadow.material;
    if (Array.isArray(previousShadowMaterial)) {
      for (const material of previousShadowMaterial) material.dispose();
    } else {
      previousShadowMaterial.dispose();
    }
    this.zombieBlobShadow.material = new THREE.MeshBasicMaterial({
      color: '#07100d',
      map: this.zombieShadowTexture,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.zombieBlobShadow.rotation.x = -Math.PI / 2;
    this.scene.add(this.zombieBlobShadow);

    this.handleContextLost = (event) => {
      event.preventDefault();
      this.contextLost = true;
    };
    this.handleContextRestored = () => {
      this.contextLost = false;
    };
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    this.loadTankModel(playerModelLoadToken);
  }

  resize(size: ArenaRenderSize): void {
    if (!this.initialized || !this.webglCanvas) return;
    this.cssWidth = size.cssWidth;
    this.cssHeight = size.cssHeight;
    this.renderer!.setPixelRatio(Math.min(size.devicePixelRatio, THREE_ARENA_CONFIG.maxPixelRatio));
    this.renderer!.setSize(size.cssWidth, size.cssHeight, false);
    this.webglCanvas.style.width = `${size.cssWidth}px`;
    this.webglCanvas.style.height = `${size.cssHeight}px`;
    this.camera!.aspect = size.cssWidth / size.cssHeight;
    const portrait = size.cssWidth / size.cssHeight < THIRD_PERSON_CAMERA_CONFIG.portraitAspectRatio;
    this.camera!.fov = portrait
      ? THIRD_PERSON_CAMERA_CONFIG.portraitFovDegrees
      : 60;
    this.camera!.updateProjectionMatrix();
  }

  render(
    state: GameStateSnapshot | GameState,
    _performanceTimings?: GamePerformanceTimings,
  ): void {
    if (!this.initialized || this.contextLost) return;
    const renderState = state as unknown as GameStateSnapshot;
    this.arenaSky?.setMode(getArenaSkyVariant(renderState.gameMode));
    this.arenaWidth = renderState.arenaWidth;
    this.arenaHeight = renderState.arenaHeight;
    const visualNow = performance.now();
    this.arenaVisualDeltaSeconds = this.previousArenaVisualTime === 0
      ? 0
      : THREE.MathUtils.clamp((visualNow - this.previousArenaVisualTime) / 1000, 0, 0.05);
    this.previousArenaVisualTime = visualNow;
    if (import.meta.env.DEV) {
      if (this.lastZombieAuditTime === 0) this.lastZombieAuditTime = visualNow;
      else if (visualNow - this.lastZombieAuditTime >= 20000) {
        this.lastZombieAuditTime = visualNow;
        for (const warning of auditWiring()) console.warn(`[wiring] ${warning}`);
      }
    }
    this.updateFloor(renderState);
    this.updateIndustrialGround(renderState);
    this.updatePlayer(renderState);
    if (this.camera) this.arenaSky?.followCamera(this.camera);
    this.updateZombies(renderState);
    this.updateItems(renderState);
    this.updateProjectiles(renderState);
    this.updateHazards(renderState);
    this.updateImpacts(renderState);
    this.activeArenaPropIds.clear();
    this.updateTurrets(renderState);
    this.updateObstacles(renderState);
    this.updateIndustrialDecor(renderState);
    this.updateIndustrialObjects(renderState);
    this.updateMilitaryObjects(renderState);
    this.updateContaminatedObjects(renderState);
    this.removeUnusedArenaProps();
    this.activeArenaEffectIds.clear();
    this.updateArenaEffects(renderState);
    this.removeUnusedArenaEffects();
    this.updateFeedback(renderState);
    this.renderer!.render(this.scene!, this.camera!);
  }

  screenToWorld(clientX: number, clientY: number): { x: number; y: number } | null {
    if (!this.initialized || !this.webglCanvas) return null;
    const bounds = this.webglCanvas.getBoundingClientRect();
    if (bounds.width <= 0 || bounds.height <= 0) return null;
    this.pointer.set(
      ((clientX - bounds.left) / bounds.width) * 2 - 1,
      -((clientY - bounds.top) / bounds.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointer, this.camera!);
    if (!this.raycaster.ray.intersectPlane(this.gunPlane, this.worldHit)) return null;
    return worldToSimulation(
      this.worldHit.x,
      this.worldHit.z,
      { width: this.arenaWidth, height: this.arenaHeight },
    );
  }

  getCrosshairScreenPosition = (): { x: number; y: number } | null => {
    if (!this.initialized || !this.webglCanvas) return null;
    this.crosshairWorld.project(this.camera!);
    if (this.crosshairWorld.z < -1 || this.crosshairWorld.z > 1) return null;
    return {
      x: (this.crosshairWorld.x * 0.5 + 0.5) * this.cssWidth,
      y: (-this.crosshairWorld.y * 0.5 + 0.5) * this.cssHeight,
    };
  };

  getDiagnostics = (): ArenaRendererDiagnostics => {
    if (!this.renderer) {
      return {
        mode: '3d',
        drawCalls: 0,
        triangles: 0,
        activeInstances: 0,
        instanceBufferCapacity: 0,
        bufferGrowthCount: this.bufferGrowthCount,
        contextLost: this.contextLost,
        pixelRatio: 1,
        cssWidth: this.cssWidth,
        cssHeight: this.cssHeight,
      };
    }

    let activeInstances = 0;
    let instanceBufferCapacity = 0;
    for (const mesh of [
      ...this.itemMeshes.values(),
      this.itemGlow,
      this.itemTimer,
      this.itemTimerTrack,
      this.healthBars,
      this.projectiles,
      this.hazards,
      this.impacts,
      this.damageNumbers,
      this.collectionEffects,
    ]) {
      if (!mesh) continue;
      activeInstances += mesh.count;
      instanceBufferCapacity += mesh.instanceMatrix.array.length / 16;
    }
    return {
      mode: '3d',
      drawCalls: this.renderer.info.render.calls,
      triangles: this.renderer.info.render.triangles,
      activeInstances,
      instanceBufferCapacity,
      bufferGrowthCount: this.bufferGrowthCount,
      contextLost: this.contextLost,
      pixelRatio: this.renderer.getPixelRatio(),
      cssWidth: this.cssWidth,
      cssHeight: this.cssHeight,
    };
  };

  dispose(): void {
    this.playerModelLoadToken += 1;
    this.industrialGroundTileToken += 1;
    const scene = this.scene;
    if (this.webglCanvas) {
      if (this.handleContextLost) this.webglCanvas.removeEventListener('webglcontextlost', this.handleContextLost);
      if (this.handleContextRestored) this.webglCanvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.webglCanvas.remove();
    }
    this.webglCanvas = null;
    this.ownerCanvas.style.display = '';
    for (const [id, visual] of this.arenaPropVisuals) {
      this.disposeArenaProp(id, visual);
    }
    this.arenaPropVisuals.clear();
    this.activeArenaPropIds.clear();
    for (const visual of this.arenaEffectVisuals.values()) visual.dispose();
    this.arenaEffectVisuals.clear();
    this.activeArenaEffectIds.clear();
    this.arenaSky?.dispose();
    this.arenaSky = null;
    if (this.scene) {
      this.scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
          object.geometry.dispose();
          if (Array.isArray(object.material)) {
            for (const material of object.material) material.dispose();
          } else {
            object.material.dispose();
          }
        }
      });
    }
    this.disposeIndustrialAssetCache();
    this.dracoLoader?.dispose();
    this.dracoLoader = null;
    for (const texture of this.itemTextures.values()) texture.dispose();
    this.itemTextures.clear();
    this.itemGlowTexture?.dispose();
    this.itemGlowTexture = null;
    this.renderer?.dispose();
    this.renderer = null;
    for (const model of this.zombieModels.values()) {
      scene?.remove(model.group);
    }
    this.zombieModels.clear();
    this.scene = null;
    this.camera = null;
    this.floorTexture?.dispose();
    this.floorTexture = null;
    this.floorCanvas = null;
    this.floorTheme = null;
    this.floorArenaWidth = null;
    this.floorArenaHeight = null;
    this.hemisphereLight = null;
    this.keyLight = null;
    this.rimLight = null;
    this.floor = null;
    this.industrialGroundTiles = null;
    this.industrialGroundLayoutKey = null;
    this.player = null;
    this.playerPlaceholder = null;
    this.gun = null;
    this.itemMeshes.clear();
    this.itemGlow = null;
    this.itemTimer = null;
    this.itemTimerTrack = null;
    this.healthBars = null;
    this.projectiles = null;
    this.hazards = null;
    this.impacts = null;
    this.damageNumbers = null;
    this.collectionEffects = null;
    this.zombieBlobShadow = null;
    this.zombieShadowTexture?.dispose();
    this.zombieShadowTexture = null;
    this.contextLost = false;
    this.previousArenaVisualTime = 0;
    this.lastZombieAuditTime = 0;
    this.arenaVisualDeltaSeconds = 0;
    this.bufferGrowthCount = 0;
  }

  private createInstancedMesh(
    geometry: THREE.BufferGeometry,
    color: string,
    capacity: number,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(
      geometry,
      new THREE.MeshLambertMaterial({ color }),
      capacity,
    );
    mesh.count = 0;
    mesh.frustumCulled = false;
    return mesh;
  }

  private createGeometry(type: 'box' | 'sphere' | 'capsule' | 'cylinder' | 'cone' | 'pyramid'): THREE.BufferGeometry {
    switch (type) {
      case 'sphere': return new THREE.SphereGeometry(18, 10, 8);
      case 'capsule': return new THREE.CapsuleGeometry(10, 24, 4, 8);
      case 'cylinder': return new THREE.CylinderGeometry(14, 14, 34, 10);
      case 'cone': return new THREE.ConeGeometry(15, 28, 10);
      case 'pyramid': return new THREE.ConeGeometry(12, 20, 4);
      default: return new THREE.BoxGeometry(20, 28, 20);
    }
  }

  private growInstancedMesh(
    mesh: THREE.InstancedMesh,
    requiredCount: number,
  ): THREE.InstancedMesh {
    const currentCapacity = mesh.instanceMatrix.array.length / 16;
    if (requiredCount <= currentCapacity) return mesh;
    const capacity = Math.max(requiredCount, currentCapacity * 2);
    console.warn(
      `[ThreeArenaRenderer] Growing instance buffer to ${capacity}; ` +
      `required ${requiredCount}`,
    );
    const replacement = new THREE.InstancedMesh(
      mesh.geometry,
      mesh.material,
      capacity,
    );
    this.bufferGrowthCount += 1;
    replacement.count = 0;
    replacement.frustumCulled = false;
    this.scene!.remove(mesh);
    this.scene!.add(replacement);
    mesh.dispose();
    return replacement;
  }

  private setMatrix(x: number, y: number, z: number, scaleX = 1, scaleY = 1, scaleZ = 1, rotationY = 0): void {
    this.matrix.position.set(x, y, z);
    this.matrix.rotation.set(0, rotationY, 0);
    this.matrix.scale.set(scaleX, scaleY, scaleZ);
    this.matrix.updateMatrix();
  }

  private updateFloor(state: GameStateSnapshot): void {
    if (!this.floor) return;
    const arenaSizeChanged =
      this.floorArenaWidth !== state.arenaWidth ||
      this.floorArenaHeight !== state.arenaHeight;
    const themeChanged = this.floorTheme !== state.arenaTheme;
    if (!arenaSizeChanged && !themeChanged) return;

    if (arenaSizeChanged) {
      this.floor.scale.set(state.arenaWidth / 960, state.arenaHeight / 540, 1);
      this.floorArenaWidth = state.arenaWidth;
      this.floorArenaHeight = state.arenaHeight;
    }

    if (themeChanged) {
      const visual = THREE_ARENA_THEME_VISUALS[state.arenaTheme];
      if (this.floorCanvas && this.floorTexture) {
        drawThreeArenaFloor(this.floorCanvas, state.arenaTheme);
        this.floorTexture.needsUpdate = true;
      }
      this.floor.position.y = state.arenaTheme === 'industrial'
        ? -INDUSTRIAL_GROUND_TILE_HEIGHT - 0.1
        : -1;
      this.floorTheme = state.arenaTheme;
      this.scene!.background = new THREE.Color(visual.sky);
      this.hemisphereLight?.color.set(visual.ambient);
      this.hemisphereLight?.groundColor.set(visual.floorAlt);
    }
  }

  private updateIndustrialGround(state: GameStateSnapshot): void {
    const tiles = this.industrialGroundTiles;
    if (!tiles) return;
    tiles.visible = state.arenaTheme === 'industrial';
    if (!tiles.visible) return;

    const layoutKey = `${state.arenaWidth}:${state.arenaHeight}`;
    if (this.industrialGroundLayoutKey === layoutKey) return;
    this.industrialGroundLayoutKey = layoutKey;
    const token = ++this.industrialGroundTileToken;
    tiles.clear();

    for (const tile of getIndustrialGroundTileLayout(
      state.arenaWidth,
      state.arenaHeight,
    )) {
      const asset = getIndustrialGroundTileAsset(tile.type);
      void this.loadIndustrialAsset(this.getIndustrialAssetUrl(asset)).then(
        (source) => {
          if (
            token !== this.industrialGroundTileToken ||
            this.industrialGroundTiles !== tiles
          ) return;
          try {
            const model = fitIndustrialGroundTile(
              source,
              tile.width * 1.02,
              tile.depth * 1.02,
              tile.rotationY,
            );
            model.position.x += tile.x;
            model.position.y -= INDUSTRIAL_GROUND_TILE_HEIGHT;
            model.position.z += tile.z;
            tiles.add(model);
          } catch (error) {
            console.error(
              `[ThreeArenaRenderer] Unable to prepare industrial ground tile "${asset.fileName}".`,
              error,
            );
          }
        },
        () => undefined,
      );

      if (!tile.puddle) continue;
      const puddleAsset = getIndustrialGroundTileAsset('puddle');
      void this.loadIndustrialAsset(this.getIndustrialAssetUrl(puddleAsset)).then(
        (source) => {
          if (
            token !== this.industrialGroundTileToken ||
            this.industrialGroundTiles !== tiles
          ) return;
          try {
            const decal = fitIndustrialGroundTile(
              source,
              tile.width * 0.6,
              tile.depth * 0.42,
              ((Number(tile.id.split(':')[0]) + Number(tile.id.split(':')[1])) % 4) *
                (Math.PI / 2),
              0.04,
            );
            decal.position.x += tile.x;
            decal.position.y -= 0.01;
            decal.position.z += tile.z;
            tiles.add(decal);
          } catch (error) {
            console.error(
              `[ThreeArenaRenderer] Unable to prepare industrial ground tile "${puddleAsset.fileName}".`,
              error,
            );
          }
        },
        () => undefined,
      );
    }
  }

  private updatePlayer(state: GameStateSnapshot): void {
    if (!this.player) return;
    const world = simulationToWorld(state.player.x, state.player.y, {
      width: state.arenaWidth,
      height: state.arenaHeight,
    });
    const groundHeight = state.arenaTheme === 'industrial'
      ? this.getIndustrialGroundHeight(world.x, world.z, state.player.aimAngle)
      : 0;
    this.player.position.set(world.x, groundHeight, world.z);
    const twoPi = Math.PI * 2;
    let yawDelta = ((state.player.aimAngle - this.visualPlayerYaw + Math.PI) %
      twoPi + twoPi) % twoPi - Math.PI;
    const maxTurnRadiansPerSecond = 8;
    const now = performance.now();
    const deltaSeconds = this.previousRenderTime === 0
      ? 1 / 60
      : THREE.MathUtils.clamp((now - this.previousRenderTime) / 1000, 0, 0.05);
    yawDelta = THREE.MathUtils.clamp(
      yawDelta,
      -maxTurnRadiansPerSecond * deltaSeconds,
      maxTurnRadiansPerSecond * deltaSeconds,
    );
    this.visualPlayerYaw = ((this.visualPlayerYaw + yawDelta + Math.PI) %
      twoPi + twoPi) % twoPi - Math.PI;
    this.player.rotation.y = getThreeFacingRotation(this.visualPlayerYaw);

    const forwardX = Math.cos(state.player.aimAngle);
    const forwardZ = Math.sin(state.player.aimAngle);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const distances = getThirdPersonCameraDistances();

    const playerWorldX = world.x;
    const playerWorldZ = world.z;
    const cameraX = playerWorldX - forwardX * distances.distance +
      rightX * distances.shoulder;
    const cameraZ = playerWorldZ - forwardZ * distances.distance +
      rightZ * distances.shoulder;
    this.cameraTargetPosition.set(cameraX, distances.height + groundHeight, cameraZ);

    this.camera!.position.copy(this.cameraTargetPosition);

    const lookTarget = getThirdPersonLookTarget(
      world.x,
      world.z,
      state.player.aimAngle,
      groundHeight + THIRD_PERSON_AIM_POINT_HEIGHT,
    );
    this.camera!.lookAt(
      lookTarget.x,
      lookTarget.y - THIRD_PERSON_AIM_POINT_HEIGHT * 0.12,
      lookTarget.z,
    );

    this.crosshairWorld.set(
      world.x + forwardX * THIRD_PERSON_CAMERA_CONFIG.engagementDistance,
      groundHeight + THIRD_PERSON_AIM_POINT_HEIGHT,
      world.z + forwardZ * THIRD_PERSON_CAMERA_CONFIG.engagementDistance,
    );
    this.crosshairWorld.project(this.camera!);

    if (this.gun) {
      const muzzle = getThirdPersonMuzzlePosition(
        world.x,
        world.z,
        state.player.aimAngle,
      );
      this.gun.position.set(muzzle.x, muzzle.y + groundHeight, muzzle.z);
      this.gun.rotation.y = getThreeFacingRotation(state.player.aimAngle);
    }
  }

  private getIndustrialGroundHeight(x: number, z: number, yaw: number): number {
    const tiles = this.industrialGroundTiles;
    if (!tiles || tiles.children.length === 0) return 0;
    tiles.updateWorldMatrix(true, true);

    const forwardX = Math.cos(yaw);
    const forwardZ = Math.sin(yaw);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const halfLength = TANK_MODEL_LENGTH / 2;
    const halfWidth = TANK_MODEL_LENGTH * 0.3;
    const footprintSamples = [
      [0, 0],
      [halfLength, halfWidth],
      [halfLength, -halfWidth],
      [-halfLength, halfWidth],
      [-halfLength, -halfWidth],
    ] as const;
    let highestSurface: number | undefined;

    for (const [forward, right] of footprintSamples) {
      const surface = getIndustrialGroundHeightAt(
        tiles,
        x + forwardX * forward + rightX * right,
        z + forwardZ * forward + rightZ * right,
        this.industrialGroundRaycaster,
      );
      if (surface !== undefined) {
        highestSurface = Math.max(highestSurface ?? surface, surface);
      }
    }

    return highestSurface ?? 0;
  }

  private loadTankModel(loadToken: number): void {
    const modelUrl = `${import.meta.env.BASE_URL}models/Tank.glb`;
    void this.createGLTFLoader().loadAsync(modelUrl).then(
      ({ scene: model }) => {
        if (
          loadToken !== this.playerModelLoadToken ||
          !this.scene ||
          !this.player
        ) {
          disposeTankModel(model);
          return;
        }

        try {
          fitTankModel(
            model,
            THIRD_PERSON_CAMERA_CONFIG.playerHeight * TANK_MODEL_SIZE_MULTIPLIER,
          );
          model.rotation.y += Math.PI;
        } catch (error) {
          disposeTankModel(model);
          console.error(`[ThreeArenaRenderer] Unable to prepare tank model "${modelUrl}".`, error);
          return;
        }

        if (this.playerPlaceholder) {
          this.player.remove(this.playerPlaceholder);
          disposeTankModel(this.playerPlaceholder);
          this.playerPlaceholder = null;
        }
        if (this.gun) {
          this.scene.remove(this.gun);
          disposeTankModel(this.gun);
          this.gun = null;
        }
        this.player.add(model);
      },
      (error: unknown) => {
        if (loadToken !== this.playerModelLoadToken) return;
        console.error(`[ThreeArenaRenderer] Unable to load tank model "${modelUrl}".`, error);
      },
    );
  }

  private segmentIntersectsRect(
    startX: number,
    startZ: number,
    endX: number,
    endZ: number,
    left: number,
    top: number,
    right: number,
    bottom: number,
  ): boolean {
    const dx = endX - startX;
    const dz = endZ - startZ;
    let tMin = 0;
    let tMax = 1;
    const axes: readonly [number, number, number][] = [
      [-dx, startX - left, left],
      [dx, right - startX, right],
      [-dz, startZ - top, top],
      [dz, bottom - startZ, bottom],
    ];
    for (const [p, q] of axes) {
      if (p === 0) {
        if (q < 0) return false;
        continue;
      }
      const t = q / p;
      if (p < 0) {
        if (t > tMax) return false;
        tMax = Math.min(tMax, t);
      } else {
        if (t < tMin) return false;
        tMin = Math.max(tMin, t);
      }
      if (tMax < tMin) return false;
    }
    return true;
  }

  private updateZombies(state: GameStateSnapshot): void {
    const activeIds = new Set(state.zombies.map((zombie) => zombie.id));
    for (const [id, model] of this.zombieModels) {
      if (!activeIds.has(id) && !model.dying) {
        model.dying = true;
        model.deathElapsed = 0;
      }
    }

    for (const [id, model] of this.zombieModels) {
      if (!model.dying) continue;
      model.deathElapsed = (model.deathElapsed ?? 0) + this.arenaVisualDeltaSeconds;
      const death = Math.min(1, (model.deathElapsed ?? 0) / 0.65);
      updateZombie(model, {
        dt: this.arenaVisualDeltaSeconds,
        speed: 0,
        death,
        ...(model.type === 'bloater' && death < 0.8
          ? { action: 'swell' as const, actionT: Math.min(1, death / 0.8) }
          : {}),
      }, state.elapsedSeconds);
      if (death >= 1) {
        this.scene?.remove(model.group);
        clearElite(model);
        this.zombieModels.delete(id);
      }
    }

    let healthIndex = 0;
    let zombieShadowIndex = 0;
    for (const zombie of state.zombies) {
      const visualType: ZombieModelType = zombie.isBoss
        ? zombie.bossType === 'charger'
          ? 'charger'
          : zombie.bossType === 'acidQueen'
            ? 'queen'
            : 'caller'
        : zombie.type;
      const world = simulationToWorld(zombie.x, zombie.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });

      let model = this.zombieModels.get(zombie.id);
      if (!model || model.type !== visualType) {
        if (model) {
          this.scene?.remove(model.group);
          clearElite(model);
        }
        model = createZombie(visualType, zombie.radius);
        this.zombieModels.set(zombie.id, model);
        this.scene?.add(model.group);
      }

      model.group.position.set(world.x, 0, world.z);
      model.group.rotation.y = getThreeZombieFacingRotation(zombie.facingAngle);
      const dt = this.arenaVisualDeltaSeconds || 1 / 60;
      const lastPosition = model.lastSimulationPosition;
      const speed = lastPosition
        ? Math.hypot(zombie.x - lastPosition.x, zombie.y - lastPosition.y) / dt
        : 0;
      model.lastSimulationPosition = { x: zombie.x, y: zombie.y };

      let action: ZombieAction | undefined = zombie.visualAction;
      let actionT = zombie.visualActionDurationSeconds && zombie.visualActionRemainingSeconds !== undefined
        ? 1 - zombie.visualActionRemainingSeconds / zombie.visualActionDurationSeconds
        : 0.5;
      let dodgeDir = 0;
      if (zombie.type === 'runner' && zombie.runnerDashCycleSeconds !== undefined) {
        if (zombie.runnerDashCycleSeconds >= ENEMY_ABILITY_CONFIG.runnerDash.chargeDurationSeconds) {
          action = 'dash';
          actionT = (zombie.runnerDashCycleSeconds - ENEMY_ABILITY_CONFIG.runnerDash.chargeDurationSeconds) /
            ENEMY_ABILITY_CONFIG.runnerDash.dashDurationSeconds;
        }
      }
      if (zombie.type === 'swarm') {
        const dodgeDuration = ENEMY_ABILITY_CONFIG.swarmDodge.dodgeDurationSeconds;
        const recoveryDuration = ENEMY_ABILITY_CONFIG.swarmDodge.recoveryDurationSeconds;
        if ((zombie.swarmDodgeRemainingSeconds ?? 0) > 0) {
          action = 'dodge';
          actionT = 1 - (zombie.swarmDodgeRemainingSeconds ?? 0) / dodgeDuration;
          dodgeDir = -(zombie.swarmDodgeDirectionX ?? 0) * Math.sin(zombie.facingAngle) +
            (zombie.swarmDodgeDirectionY ?? 0) * Math.cos(zombie.facingAngle);
        } else if ((zombie.swarmRecoveryRemainingSeconds ?? 0) > 0) {
          action = 'recover';
          actionT = 1 - (zombie.swarmRecoveryRemainingSeconds ?? 0) / recoveryDuration;
        }
      }
      if (zombie.isBoss && zombie.bossType === 'charger' && zombie.bossPhase) {
        const phaseDurations = {
          windup: BOSS_CONFIG.chargerWindupSeconds,
          charge: BOSS_CONFIG.chargerDashSeconds,
          stunned: BOSS_CONFIG.chargerStunSeconds,
          recovery: BOSS_CONFIG.chargerRecoverySeconds,
          pursuit: 0,
        };
        const phaseActions: Partial<Record<NonNullable<typeof zombie.bossPhase>, ZombieAction>> = {
          windup: 'brace',
          charge: 'charge',
          stunned: 'stun',
          recovery: 'recover',
        };
        const phaseAction = phaseActions[zombie.bossPhase];
        if (phaseAction) {
          action = phaseAction;
          actionT = 1 - (zombie.bossPhaseSeconds ?? 0) / phaseDurations[zombie.bossPhase];
        }
      }
      if (zombie.isBoss && zombie.bossType === 'acidQueen' &&
          (zombie.bossAcidPoolWindupSeconds ?? 0) > 0) {
        action = 'pool';
        actionT = 1 - zombie.bossAcidPoolWindupSeconds! / BOSS_CONFIG.acidQueenPoolTelegraphSeconds;
      }
      const playerAngle = Math.atan2(state.player.y - zombie.y, state.player.x - zombie.x);
      const animationState: ZombieAnimationState = {
        dt,
        speed,
        action,
        actionT,
        dodgeDir,
        hit: Math.min(1, zombie.hitFlashSeconds / 0.16),
        hitDir: zombie.hitDirectionAngle ?? 0,
        plateYaw: playerAngle - zombie.facingAngle,
        shield: zombie.bossShielded,
      };
      updateZombie(model, animationState, state.elapsedSeconds);

      if (zombie.isElite && !model.elite) {
        const eliteKind: ZombieEliteKind = zombie.eliteModifier === 'fast'
          || zombie.eliteModifier === 'shielded'
          || zombie.eliteModifier === 'regenerating'
          || zombie.eliteModifier === 'explosive'
          ? zombie.eliteModifier
          : 'fast';
        applyElite(model, eliteKind, zombie.radius);
      } else if (!zombie.isElite && model.elite) {
        clearElite(model);
      }

      if (this.zombieBlobShadow) {
        this.zombieBlobShadow.count = state.zombies.length;
        const shadowWidth = model.shadowWidth;
        this.setMatrix(
          world.x,
          0.1,
          world.z,
          shadowWidth / 44,
          1,
          shadowWidth * 0.8 / 44,
          -Math.PI / 2,
        );
        this.zombieBlobShadow.setMatrixAt(
          zombieShadowIndex,
          this.matrix.matrix,
        );
        zombieShadowIndex += 1;
        this.zombieBlobShadow.instanceMatrix.needsUpdate = true;
      }
      if (this.healthBars) {
        this.healthBars = this.growInstancedMesh(
          this.healthBars,
          healthIndex + 1,
        );
        const fraction = Math.max(0, zombie.health / zombie.maxHealth);
        this.setMatrix(world.x, model.spec.height + 8, world.z, fraction, 0.08, 1);
        this.healthBars.setMatrixAt(healthIndex, this.matrix.matrix);
        healthIndex += 1;
      }
    }
    if (this.healthBars) {
      this.healthBars.count = healthIndex;
      this.healthBars.instanceMatrix.needsUpdate = true;
    }
  }

  private updateItems(state: GameStateSnapshot): void {
    for (const type of ITEM_TYPES) {
      this.itemCounts[type] = 0;
    }
    const cameraQuaternion = this.camera!.quaternion;
    this.cameraRight.set(1, 0, 0).applyQuaternion(cameraQuaternion);
    this.cameraUp.set(0, 1, 0).applyQuaternion(cameraQuaternion);
    this.cameraForward.set(0, 0, 1).applyQuaternion(cameraQuaternion);
    let glowIndex = 0;
    for (const item of state.items) {
      let mesh = this.itemMeshes.get(item.type);
      if (
        !mesh ||
        !this.itemGlow ||
        !this.itemTimer ||
        !this.itemTimerTrack
      ) continue;
      const index = this.itemCounts[item.type] ?? 0;
      this.itemCounts[item.type] = index + 1;
      const currentGlowIndex = glowIndex++;
      mesh = this.growInstancedMesh(mesh, index + 1);
      this.itemGlow = this.growInstancedMesh(this.itemGlow, glowIndex);
      this.itemTimer = this.growInstancedMesh(this.itemTimer, glowIndex);
      this.itemTimerTrack = this.growInstancedMesh(this.itemTimerTrack, glowIndex);
      this.itemMeshes.set(item.type, mesh);
      const world = simulationToWorld(item.x, item.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const visual = ITEM_VISUAL_REGISTRY[item.type];
      const pulse = 1 + Math.sin(state.elapsedSeconds * 3.2 + item.id * 0.7) * 0.055;
      const bob = Math.sin(state.elapsedSeconds * 2.7 + item.id * 0.83) * 2.8;
      const radius = visual.scale[0] * pulse;
      const orbY = 21 + bob;
      this.setMatrix(
        world.x + this.cameraForward.x * radius * 0.04,
        orbY + this.cameraForward.y * radius * 0.04,
        world.z + this.cameraForward.z * radius * 0.04,
        radius,
        radius,
        1,
      );
      this.matrix.quaternion.copy(cameraQuaternion);
      this.matrix.updateMatrix();
      mesh.setMatrixAt(index, this.matrix.matrix);
      this.itemGlow.setColorAt(currentGlowIndex, new THREE.Color(visual.glowColor));

      const timerProgress = getOrbTimerProgress(
        item.remainingSeconds,
        item.durationSeconds,
      );
      const timerWidth = radius * 0.82;
      const timerHeight = radius * 0.07;
      const timerX = world.x + this.cameraForward.x * radius * 0.08 -
        this.cameraUp.x * radius * 1.16;
      const timerY = orbY + this.cameraForward.y * radius * 0.08 -
        this.cameraUp.y * radius * 1.16;
      const timerZ = world.z + this.cameraForward.z * radius * 0.08 -
        this.cameraUp.z * radius * 1.16;
      this.setMatrix(timerX, timerY, timerZ, timerWidth, timerHeight, 1);
      this.matrix.quaternion.copy(cameraQuaternion);
      this.matrix.updateMatrix();
      this.itemTimerTrack.setMatrixAt(currentGlowIndex, this.matrix.matrix);
      this.itemTimerTrack.setColorAt(
        currentGlowIndex,
        this.itemTimerColor.set(visual.color),
      );

      const timerFillOffset = timerWidth * (timerProgress - 1);
      this.setMatrix(
        timerX + this.cameraRight.x * timerFillOffset,
        timerY + this.cameraRight.y * timerFillOffset,
        timerZ + this.cameraRight.z * timerFillOffset,
        timerWidth * timerProgress,
        timerHeight,
        1,
      );
      this.matrix.quaternion.copy(cameraQuaternion);
      this.matrix.updateMatrix();
      this.itemTimer.setMatrixAt(currentGlowIndex, this.matrix.matrix);
      this.itemTimer.setColorAt(
        currentGlowIndex,
        this.itemTimerColor.set(visual.color),
      );

      this.setMatrix(
        world.x,
        0.15,
        world.z,
        visual.scale[0] * 1.65 * pulse,
        1,
        visual.scale[0] * 1.65 * pulse,
      );
      this.itemGlow.setMatrixAt(currentGlowIndex, this.matrix.matrix);
    }
    for (const type of ITEM_TYPES) {
      const count = this.itemCounts[type];
      const mesh = this.itemMeshes.get(type);
      if (mesh) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    if (this.itemGlow) {
      this.itemGlow.count = glowIndex;
      this.itemGlow.instanceMatrix.needsUpdate = true;
      if (this.itemGlow.instanceColor) this.itemGlow.instanceColor.needsUpdate = true;
    }
    if (this.itemTimerTrack) {
      this.itemTimerTrack.count = glowIndex;
      this.itemTimerTrack.instanceMatrix.needsUpdate = true;
      if (this.itemTimerTrack.instanceColor) this.itemTimerTrack.instanceColor.needsUpdate = true;
    }
    if (this.itemTimer) {
      this.itemTimer.count = glowIndex;
      this.itemTimer.instanceMatrix.needsUpdate = true;
      if (this.itemTimer.instanceColor) this.itemTimer.instanceColor.needsUpdate = true;
    }
    for (const [type, mesh] of this.itemMeshes) {
      if (this.itemCounts[type] === 0) mesh.count = 0;
    }
  }

  private updateProjectiles(state: GameStateSnapshot): void {
    if (!this.projectiles) return;
    this.projectiles = this.growInstancedMesh(
      this.projectiles,
      state.projectiles.length,
    );
    for (let index = 0; index < state.projectiles.length; index += 1) {
      const projectile = state.projectiles[index];
      const world = simulationToWorld(projectile.x, projectile.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      this.setMatrix(world.x, getProjectileWorldHeight(projectile.owner), world.z);
      this.projectiles.setMatrixAt(index, this.matrix.matrix);
      this.projectiles.setColorAt(
        index,
        this.projectileColor.set(
          projectile.owner === 'turret'
            ? GAME_PALETTE.combat.turretProjectile
            : '#ffffff',
        ),
      );
    }
    this.projectiles.count = state.projectiles.length;
    this.projectiles.instanceMatrix.needsUpdate = true;
    if (this.projectiles.instanceColor) {
      this.projectiles.instanceColor.needsUpdate = true;
    }
  }

  private updateHazards(state: GameStateSnapshot): void {
    if (!this.hazards) return;
    this.hazards = this.growInstancedMesh(this.hazards, state.hazards.length);
    for (let index = 0; index < state.hazards.length; index += 1) {
      const hazard = state.hazards[index];
      const world = simulationToWorld(hazard.x, hazard.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      this.setMatrix(world.x, 2, world.z, hazard.radius, 0.12, hazard.radius);
      this.hazards.setMatrixAt(index, this.matrix.matrix);
    }
    this.hazards.count = state.hazards.length;
    this.hazards.instanceMatrix.needsUpdate = true;
  }

  private updateImpacts(state: GameStateSnapshot): void {
    if (!this.impacts) return;
    this.impacts = this.growInstancedMesh(this.impacts, state.impacts.length);
    for (let index = 0; index < state.impacts.length; index += 1) {
      const impact = state.impacts[index];
      const world = simulationToWorld(impact.x, impact.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const progress = impact.durationSeconds > 0
        ? 1 - impact.remainingSeconds / impact.durationSeconds
        : 1;
      const scale = getThreeImpactPulseScale(progress);
      this.setMatrix(world.x, 14, world.z, scale, scale, scale);
      this.impacts.setMatrixAt(index, this.matrix.matrix);
    }
    this.impacts.count = state.impacts.length;
    this.impacts.instanceMatrix.needsUpdate = true;
  }

  private updateTurrets(state: GameStateSnapshot): void {
    for (const turret of state.supportTurrets) {
      const world = simulationToWorld(turret.x, turret.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const visual = this.syncArenaProp(
        `support-turret:${turret.id}`,
        'abandonedTurret',
        state.arenaTheme,
        32,
        32,
        24,
        world.x,
        world.z,
        0,
        'active',
      );
      updateArenaPropVisual(
        visual.root,
        this.arenaVisualDeltaSeconds,
        'active',
        turret.aimAngle,
      );
    }
  }

  private updateObstacles(state: GameStateSnapshot): void {
    for (let index = 0; index < state.arenaObstacles.length; index += 1) {
      const obstacle = state.arenaObstacles[index];
      const world = simulationToWorld(
        obstacle.xFraction * state.arenaWidth,
        obstacle.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      const dimensions = getThreeObstacleVisualDimensions(
        obstacle.kind,
        obstacle.width,
        obstacle.height,
      );
      const type: ArenaPropType = state.arenaTheme === 'industrial' && obstacle.kind === 'crate'
        ? 'industrialCrate'
        : state.arenaTheme === 'industrial' &&
            obstacle.kind === 'barricade' &&
            obstacle.industrialMotion
          ? 'movingWall'
          : state.arenaTheme === 'industrial' && obstacle.kind === 'cover'
            ? 'electricGenerator'
          : obstacle.kind === 'barrel'
            ? state.arenaTheme === 'industrial'
              ? 'oilBarrel'
              : 'explosiveBarrel'
            : obstacle.kind;
      const health = 'health' in obstacle ? obstacle.health : undefined;
      const maxHealth = 'maxHealth' in obstacle ? obstacle.maxHealth : undefined;
      const generatorPhase = state.arenaTheme === 'industrial' && obstacle.kind === 'cover'
        ? getIndustrialGeneratorPhase(state.elapsedSeconds, index).phase
        : undefined;
      const propState = generatorPhase === 'discharging'
        ? 'active'
        : generatorPhase === 'charging'
          ? 'warning'
          : this.getHealthPropState(health, maxHealth);
      this.syncArenaProp(
        `obstacle:${index}`,
        type,
        state.arenaTheme,
        dimensions.width,
        dimensions.depth,
        dimensions.height,
        world.x,
        world.z,
        obstacle.industrialMotion?.angle ?? 0,
        propState,
      );
    }

    for (let index = 0; index < state.barrels.length; index += 1) {
      const barrel = state.barrels[index];
      const world = simulationToWorld(
        barrel.xFraction * state.arenaWidth,
        barrel.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.syncArenaProp(
        `explosive-barrel:${barrel.id}`,
        state.arenaTheme === 'industrial' ? 'oilBarrel' : 'explosiveBarrel',
        state.arenaTheme,
        barrel.radius * 2,
        barrel.radius * 2,
        24,
        world.x,
        world.z,
        0,
        this.getHealthPropState(barrel.health, barrel.maxHealth),
      );
    }
  }

  private updateIndustrialObjects(state: GameStateSnapshot): void {
    for (let index = 0; index < state.gasCylinders.length; index += 1) {
      const cylinder = state.gasCylinders[index];
      const world = simulationToWorld(cylinder.x, cylinder.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const propState: ArenaPropState = cylinder.phase === 'flying'
        ? 'moving'
        : cylinder.phase === 'detonating'
          ? 'active'
          : 'idle';
      this.syncArenaProp(
        `gas-cylinder:${cylinder.id}`,
        'gasCylinder',
        'industrial',
        26,
        38,
        26,
        world.x,
        world.z,
        0,
        propState,
      );
    }
  }

  private updateIndustrialDecor(state: GameStateSnapshot): void {
    if (state.arenaTheme !== 'industrial') return;

    const polePositions = [
      [0.07, 0.08],
      [0.93, 0.08],
      [0.07, 0.92],
      [0.93, 0.92],
    ] as const;
    for (let index = 0; index < polePositions.length; index += 1) {
      const position = polePositions[index]!;
      const world = simulationToWorld(
        position[0] * state.arenaWidth,
        position[1] * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.syncArenaProp(
        `industrial-decoration:pole:${index}`,
        'cover',
        'industrial',
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        world.x,
        world.z,
        0,
        'idle',
        getIndustrialArenaAsset('pole', `pole:${index}`),
      );
    }

    const rubblePositions = [
      [0.28, 0.06, 'rubble'],
      [0.72, 0.94, 'concreteChunks'],
    ] as const;
    for (let index = 0; index < rubblePositions.length; index += 1) {
      const [xFraction, yFraction, assetRole] = rubblePositions[index]!;
      const world = simulationToWorld(
        xFraction * state.arenaWidth,
        yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.syncArenaProp(
        `industrial-decoration:rubble:${index}`,
        'cover',
        'industrial',
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        INDUSTRIAL_PROP_MINIMUM_SIZE,
        world.x,
        world.z,
        0,
        'idle',
        getIndustrialArenaAsset(assetRole, `rubble:${index}`),
      );
    }
  }

  private updateMilitaryObjects(state: GameStateSnapshot): void {
    for (let index = 0; index < state.militaryObjects.length; index += 1) {
      const object = state.militaryObjects[index];
      const world = simulationToWorld(
        object.xFraction * state.arenaWidth,
        object.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      const definition = this.getMilitaryPropDefinition(object);
      const { type, height } = definition;
      let visualState = definition.visualState;
      if (
        object.kind === 'abandoned-turret' &&
        state.player.alive &&
        Math.hypot(
          state.player.x - object.xFraction * state.arenaWidth,
          state.player.y - object.yFraction * state.arenaHeight,
        ) <= MILITARY_OBJECT_CONFIG.abandonedTurret.reviveRange &&
        (object.state === 'broken' || object.state === 'destroyed' || object.state === 'reviving')
      ) {
        visualState = 'warning';
      }
      const visual = this.syncArenaProp(
        `military:${object.id}`,
        type,
        'military',
        object.width,
        object.height,
        height,
        world.x,
        world.z,
        object.rotation,
        visualState,
      );
      if (object.kind === 'abandoned-turret') {
        updateArenaPropVisual(
          visual.root,
          this.arenaVisualDeltaSeconds,
          visualState,
          object.facingAngle,
          {
            muzzleFlashProgress: object.muzzleFlashSeconds /
              GAME_COMBAT_CONFIG.muzzleFlashDurationSeconds,
            reviveProgress: object.reviveProgress,
          },
        );
      }
    }
  }

  private updateContaminatedObjects(state: GameStateSnapshot): void {
    for (let index = 0; index < state.contaminatedObjects.length; index += 1) {
      const object = state.contaminatedObjects[index];
      const { type, height, visualState } = this.getContaminatedPropDefinition(object);
      const visual = this.syncArenaProp(
        `contaminated:${object.id}`,
        type,
        'contaminated',
        object.width,
        object.height,
        height,
        object.x - state.arenaWidth / 2,
        object.y - state.arenaHeight / 2,
        object.rotation,
        visualState,
      );
      updateArenaPropVisual(visual.root, this.arenaVisualDeltaSeconds, visualState);
    }
  }

  private updateArenaEffects(state: GameStateSnapshot): void {
    for (const patch of state.oilFirePatches) {
      const id = `oil-fire:${patch.id}`;
      let visual = this.arenaEffectVisuals.get(id);
      if (!visual) {
        visual = createOilFirePatchVisual(patch.radius);
        this.scene!.add(visual.root);
        this.arenaEffectVisuals.set(id, visual);
      }
      const world = simulationToWorld(patch.x, patch.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      visual.update(
        state.elapsedSeconds,
        patch.remainingSeconds / INDUSTRIAL_OBJECT_CONFIG.oilFire.durationSeconds,
        world.x,
        world.z,
      );
      this.activeArenaEffectIds.add(id);
    }

    for (const object of state.militaryObjects) {
      if (
        object.kind !== 'sandbag-barricade' ||
        !object.destroyed ||
        object.spillRemainingSeconds <= 0
      ) continue;

      const id = `sand-spill:${object.id}`;
      let visual = this.arenaEffectVisuals.get(id);
      if (!visual) {
        visual = createSandSpillVisual(
          MILITARY_OBJECT_CONFIG.sandbag.sandWidth,
          MILITARY_OBJECT_CONFIG.sandbag.sandHeight,
        );
        this.scene!.add(visual.root);
        this.arenaEffectVisuals.set(id, visual);
      }
      const world = simulationToWorld(
        object.xFraction * state.arenaWidth,
        object.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      visual.update(
        state.elapsedSeconds,
        object.spillRemainingSeconds / MILITARY_OBJECT_CONFIG.sandbag.spillDurationSeconds,
        world.x,
        world.z,
        object.rotation,
      );
      this.activeArenaEffectIds.add(id);
    }
  }

  private removeUnusedArenaEffects(): void {
    for (const [id, visual] of this.arenaEffectVisuals) {
      if (this.activeArenaEffectIds.has(id)) continue;
      visual.dispose();
      this.arenaEffectVisuals.delete(id);
    }
  }

  private syncArenaProp(
    id: string,
    type: ArenaPropType,
    theme: ArenaThemeId,
    width: number,
    depth: number,
    height: number,
    worldX: number,
    worldZ: number,
    rotationY: number,
    state: ArenaPropState,
    industrialAsset?: IndustrialArenaAssetSpec,
  ): ArenaPropVisual {
    const asset = theme === 'industrial'
      ? industrialAsset ?? getIndustrialArenaAsset(type, id)
      : undefined;
    const visualDimensions = asset
      ? getIndustrialArenaVisualDimensions(
        width,
        depth,
        asset.height ?? height,
        INDUSTRIAL_PROP_MINIMUM_SIZE,
      )
      : { width, depth, height };
    const signature = JSON.stringify([
      type,
      theme,
      visualDimensions.width,
      visualDimensions.depth,
      visualDimensions.height,
      asset?.fileName,
      asset?.rotationY,
      asset?.height,
    ]);
    let visual = this.arenaPropVisuals.get(id);
    if (visual?.root.userData.assetSignature !== signature) {
      if (visual) this.disposeArenaProp(id, visual);
      visual = theme === 'industrial'
        ? createIndustrialAssetRoot(state)
        : createArenaProp({ type, theme, width, depth, height, rotationY, state });
      visual.root.userData.assetSignature = signature;
      this.scene!.add(visual.root);
      this.arenaPropVisuals.set(id, visual);
    } else {
      visual.setState(state);
    }
    this.industrialArenaModelVisuals.get(id)?.setState(state);
    if (
      asset &&
      visual.root.userData.industrialAssetRequested !== asset.fileName
    ) {
      visual.root.userData.industrialAssetRequested = asset.fileName;
      this.loadIndustrialArenaAsset(
        id,
        visual,
        asset,
        visualDimensions.width,
        visualDimensions.depth,
        visualDimensions.height,
      );
    }
    visual.root.position.set(worldX, 0, worldZ);
    visual.root.rotation.y = rotationY;
    this.activeArenaPropIds.add(id);
    return visual;
  }

  private loadIndustrialArenaAsset(
    id: string,
    visual: ArenaPropVisual,
    asset: IndustrialArenaAssetSpec,
    width: number,
    depth: number,
    height: number,
  ): void {
    const url = this.getIndustrialAssetUrl(asset);
    const load = this.loadIndustrialAsset(url);
    const loadToken = this.industrialAssetLoadToken;
    void load.then(
      (source) => {
        if (loadToken !== this.industrialAssetLoadToken) {
          this.disposeIndustrialAssetSource(source);
          return;
        }
        if (this.arenaPropVisuals.get(id) !== visual || !this.scene) return;

        try {
          const assetVisual = createIndustrialArenaModelVisual(
            visual.root,
            source,
            width,
            depth,
            height,
            asset.rotationY ?? 0,
          );
          this.industrialArenaModelVisuals.set(id, assetVisual);
          assetVisual.setState(visual.root.userData.state as ArenaPropState ?? 'intact');
        } catch (error) {
          console.error(`[ThreeArenaRenderer] Unable to prepare industrial asset "${url}".`, error);
        }
      },
      () => undefined,
    );
  }

  private getIndustrialAssetUrl(asset: IndustrialArenaAssetSpec): string {
    return `${import.meta.env.BASE_URL}models/industrial/${asset.fileName}`;
  }

  private createGLTFLoader(): GLTFLoader {
    const loader = new GLTFLoader();
    loader.setDRACOLoader(this.getDracoLoader());
    return loader;
  }

  private getDracoLoader(): DRACOLoader {
    if (!this.dracoLoader) {
      this.dracoLoader = new DRACOLoader();
      this.dracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    }
    return this.dracoLoader;
  }

  private loadIndustrialAsset(url: string): Promise<THREE.Object3D> {
    let load = this.industrialAssetLoads.get(url);
    if (!load) {
      load = this.createGLTFLoader().loadAsync(url).then(
        ({ scene }) => scene,
        (error: unknown) => {
          console.error(`[ThreeArenaRenderer] Unable to load industrial asset "${url}".`, error);
          throw error;
        },
      );
      this.industrialAssetLoads.set(url, load);
    }
    return load;
  }

  private disposeArenaProp(id: string, visual: ArenaPropVisual): void {
    this.industrialArenaModelVisuals.get(id)?.dispose();
    this.industrialArenaModelVisuals.delete(id);
    visual.dispose();
  }

  private disposeIndustrialAssetSource(source: THREE.Object3D): void {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    source.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      geometries.add(object.geometry);
      const meshMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of meshMaterials) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });
    geometries.forEach((geometry) => geometry.dispose());
    materials.forEach((material) => material.dispose());
    textures.forEach((texture) => texture.dispose());
  }

  private disposeIndustrialAssetCache(): void {
    this.industrialAssetLoadToken += 1;
    for (const load of this.industrialAssetLoads.values()) {
      void load.then(
        (source) => this.disposeIndustrialAssetSource(source),
        () => undefined,
      );
    }
    this.industrialAssetLoads.clear();
    this.industrialArenaModelVisuals.clear();
  }

  private removeUnusedArenaProps(): void {
    for (const [id, visual] of this.arenaPropVisuals) {
      if (this.activeArenaPropIds.has(id)) continue;
      this.disposeArenaProp(id, visual);
      this.arenaPropVisuals.delete(id);
    }
  }

  private getHealthPropState(
    health: number | undefined,
    maxHealth: number | undefined,
  ): ArenaPropState {
    if (health === undefined || maxHealth === undefined) return 'intact';
    if (health <= 0) return 'destroyed';
    return health < maxHealth ? 'damaged' : 'intact';
  }

  private getMilitaryPropDefinition(object: MilitaryOutpostEntity): {
    readonly type: ArenaPropType;
    readonly height: number;
    readonly visualState: ArenaPropState;
  } {
    switch (object.kind) {
      case 'sandbag-barricade':
        return {
          type: 'sandbagBarricade',
          height: ARENA_COLLIDER_HEIGHTS.military.sandbag,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'military-ammo-crate':
        return {
          type: 'militaryAmmoCrate',
          height: ARENA_COLLIDER_HEIGHTS.military.ammoCrate,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'fuel-drum':
        return {
          type: 'fuelDrum',
          height: ARENA_COLLIDER_HEIGHTS.military.fuelDrum,
          visualState: object.phase === 'blast' || object.phase === 'aftermath'
            ? 'aftermath'
            : object.phase === 'igniting'
              ? 'warning'
              : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'razor-wire':
        return {
          type: 'razorWire',
          height: ARENA_COLLIDER_HEIGHTS.military.razorWire,
          visualState: object.active ? 'active' : 'idle',
        };
      case 'abandoned-turret':
        return {
          type: 'abandonedTurret',
          height: ARENA_COLLIDER_HEIGHTS.military.abandonedTurret,
          visualState: object.state === 'firing'
            ? 'firing'
            : object.state === 'active'
              ? 'active'
              : object.state === 'revive-ready' || object.state === 'reviving'
                ? 'warning'
                : object.state === 'destroyed'
                  ? 'destroyed'
                  : object.state === 'damaged' || object.state === 'broken'
                    ? 'damaged'
                    : 'idle',
        };
      case 'military-supply-crate':
        return {
          type: 'militarySupplyCrate',
          height: ARENA_COLLIDER_HEIGHTS.military.supplyCrate,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
    }
  }

  private getContaminatedPropDefinition(object: ContaminatedArenaEntity): {
    readonly type: ArenaPropType;
    readonly height: number;
    readonly visualState: ArenaPropState;
  } {
    switch (object.kind) {
      case 'toxic-barrel':
        return {
          type: 'toxicBarrel',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.toxicBarrel,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'chemical-tank':
        return {
          type: 'chemicalTank',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.chemicalTank,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'mutagen-container':
        return {
          type: 'mutagenContainer',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.mutagenContainer,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'leaking-pipe':
        return {
          type: 'leakingPipe',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.leakingPipe,
          visualState: object.phase === 'warning'
            ? 'warning'
            : object.phase === 'spraying'
              ? 'active'
              : object.phase === 'cooldown'
                ? 'cooldown'
                : 'idle',
        };
      case 'contaminated-puddle':
        return {
          type: 'contaminatedPuddle',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.puddle,
          visualState: 'active',
        };
      case 'biohazard-waste-bin':
        return {
          type: 'biohazardWasteBin',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.wasteBin,
          visualState: object.destroyed ? 'destroyed' : this.getHealthPropState(object.health, object.maxHealth),
        };
      case 'broken-ventilation-fan':
        return {
          type: 'brokenVentilationFan',
          height: ARENA_COLLIDER_HEIGHTS.contaminated.ventilationFan,
          visualState: object.phase === 'warning'
            ? 'warning'
            : object.phase === 'active'
              ? 'active'
              : object.phase === 'cooldown'
                ? 'cooldown'
                : 'idle',
        };
    }
  }

  private updateFeedback(state: GameStateSnapshot): void {
    if (this.damageNumbers) {
      this.damageNumbers = this.growInstancedMesh(
        this.damageNumbers,
        state.damageNumbers.length,
      );
      for (let index = 0; index < state.damageNumbers.length; index += 1) {
        const damage = state.damageNumbers[index];
        const world = simulationToWorld(damage.x, damage.y, {
          width: state.arenaWidth,
          height: state.arenaHeight,
        });
        this.setMatrix(world.x, 32, world.z);
        this.damageNumbers.setMatrixAt(index, this.matrix.matrix);
      }
      this.damageNumbers.count = state.damageNumbers.length;
      this.damageNumbers.instanceMatrix.needsUpdate = true;
    }
    if (this.collectionEffects) {
      this.collectionEffects = this.growInstancedMesh(
        this.collectionEffects,
        state.collectionEffects.length,
      );
      for (let index = 0; index < state.collectionEffects.length; index += 1) {
        const effect = state.collectionEffects[index];
        const world = simulationToWorld(effect.x, effect.y, {
          width: state.arenaWidth,
          height: state.arenaHeight,
        });
        this.setMatrix(world.x, 10, world.z);
        this.collectionEffects.setMatrixAt(index, this.matrix.matrix);
      }
      this.collectionEffects.count = state.collectionEffects.length;
      this.collectionEffects.instanceMatrix.needsUpdate = true;
    }
  }
}
