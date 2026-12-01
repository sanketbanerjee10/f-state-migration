import * as THREE from 'three';
import type { GameItemType, GameState, GameStateSnapshot, ZombieType } from '../../core/GameState';
import type { GamePerformanceTimings } from '../../core/GamePerformanceDiagnostics';
import type { RenderLayers } from '../RenderScene';
import type { ArenaRendererInterface, ArenaRenderSize } from '../ArenaRendererInterface';
import { THREE_STRESS_CONFIG } from './ThreeStressConfig';
import { getThreeFacingRotation, simulationToWorld, worldToSimulation } from './ThreeArenaCoordinates';
import { ITEM_VISUAL_REGISTRY, ZOMBIE_VISUAL_REGISTRY, getEliteRingColor } from './ThreeVisualRegistry';
import type { ArenaRendererDiagnostics } from '../ArenaRendererInterface';
import { THREE_ARENA_CONFIG } from './ThreeArenaConfig';
import { getThirdPersonCameraDistances, THIRD_PERSON_CAMERA_CONFIG, THIRD_PERSON_AIM_POINT_HEIGHT } from './ThirdPersonCameraConfig';

const ZOMBIE_TYPES: readonly ZombieType[] = [
  'walker', 'runner', 'spitter', 'swarm', 'armoured',
  'brute', 'screamer', 'bloater', 'splitter',
];
const ITEM_TYPES: readonly GameItemType[] = [
  'health', 'damage', 'rapidFire', 'shield', 'bomb',
  'magnet', 'turret', 'cursed', 'rareGold',
];
const BOSS_TYPES = ['charger', 'acidQueen', 'hordeCaller'] as const;

export class ThreeArenaRenderer implements ArenaRendererInterface {
  private webglCanvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private floor: THREE.Mesh | null = null;
  private player: THREE.Mesh | null = null;
  private gun: THREE.Mesh | null = null;
  private zombieMeshes = new Map<string, THREE.InstancedMesh>();
  private itemMeshes = new Map<string, THREE.InstancedMesh>();
  private eliteRings: THREE.InstancedMesh | null = null;
  private healthBars: THREE.InstancedMesh | null = null;
  private projectiles: THREE.InstancedMesh | null = null;
  private hazards: THREE.InstancedMesh | null = null;
  private impacts: THREE.InstancedMesh | null = null;
  private turrets: THREE.InstancedMesh | null = null;
  private obstacles: THREE.InstancedMesh | null = null;
  private barrels: THREE.InstancedMesh | null = null;
  private militaryObjects: THREE.InstancedMesh | null = null;
  private contaminatedObjects: THREE.InstancedMesh | null = null;
  private damageNumbers: THREE.InstancedMesh | null = null;
  private collectionEffects: THREE.InstancedMesh | null = null;
  private cssWidth = 0;
  private cssHeight = 0;
  private arenaWidth = 960;
  private arenaHeight = 540;
  private contextLost = false;
  private zombieBlobShadow: THREE.InstancedMesh | null = null;
  private bufferGrowthCount = 0;
  private readonly cameraTargetPosition = new THREE.Vector3();
  private readonly cameraForward = new THREE.Vector3();
  private readonly cameraRight = new THREE.Vector3();
  private readonly crosshairWorld = new THREE.Vector3();
  private readonly crosshairScreen = new THREE.Vector3();
  private previousRenderTime = 0;
  private readonly zombieCounts: Record<string, number> = Object.create(null);
  private readonly itemCounts: Record<string, number> = Object.create(null);
  private readonly matrix = new THREE.Object3D();
  private readonly raycaster = new THREE.Raycaster();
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
    this.scene.background = new THREE.Color('#17201e');
    this.scene.add(new THREE.HemisphereLight('#d8e9df', '#26342f', 1.1));
    const light = new THREE.DirectionalLight('#fff4d6', 1.35);
    light.position.set(180, 420, 260);
    this.scene.add(light);
    this.camera = new THREE.PerspectiveCamera(
      THREE_ARENA_CONFIG.fieldOfViewDegrees,
      1,
      THREE_ARENA_CONFIG.nearClip,
      THREE_ARENA_CONFIG.farClip,
    );

    this.floor = new THREE.Mesh(
      new THREE.PlaneGeometry(960, 540),
      new THREE.MeshLambertMaterial({ color: '#31443b' }),
    );
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.y = -1;
    this.scene.add(this.floor);

    this.player = new THREE.Mesh(
      new THREE.CapsuleGeometry(10, 24, 4, 8),
      new THREE.MeshLambertMaterial({ color: '#e8edf0' }),
    );
    this.player.position.y = 22;
    this.scene.add(this.player);

    this.gun = new THREE.Mesh(
      new THREE.BoxGeometry(34, 5, 5),
      new THREE.MeshLambertMaterial({ color: '#cfd7d2' }),
    );
    this.gun.position.y = 18;
    this.scene.add(this.gun);

    for (const type of ZOMBIE_TYPES) {
      this.zombieCounts[type] = 0;
    }
    for (const type of BOSS_TYPES) {
      const visual = ZOMBIE_VISUAL_REGISTRY[type];
      const mesh = this.createInstancedMesh(
        this.createGeometry(visual.geometry),
        visual.color,
        36,
      );
      this.scene.add(mesh);
      this.zombieMeshes.set(type, mesh);
    }
    for (const type of ITEM_TYPES) {
      const visual = ITEM_VISUAL_REGISTRY[type];
      const mesh = this.createInstancedMesh(
        this.createGeometry(visual.geometry),
        visual.color,
        300,
      );
      this.scene.add(mesh);
      this.itemMeshes.set(type, mesh);
    }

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
      new THREE.RingGeometry(8, 14, 12),
      '#f2b36d',
      300,
    );
    this.turrets = this.createInstancedMesh(
      new THREE.CylinderGeometry(12, 12, 18, 10),
      '#64a9a1',
      50,
    );
    this.obstacles = this.createInstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      '#7a7467',
      100,
    );
    this.barrels = this.createInstancedMesh(
      new THREE.CylinderGeometry(11, 11, 24, 10),
      '#a96c46',
      100,
    );
    this.militaryObjects = this.createInstancedMesh(
      new THREE.BoxGeometry(1, 1, 1),
      '#7f7a68',
      100,
    );
    this.contaminatedObjects = this.createInstancedMesh(
      new THREE.CylinderGeometry(1, 1, 1, 10),
      '#87ad65',
      100,
    );
    this.eliteRings = this.createInstancedMesh(
      new THREE.RingGeometry(28, 34, 20),
      '#f4c95d',
      36,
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
      this.turrets,
      this.obstacles,
      this.barrels,
      this.militaryObjects,
      this.contaminatedObjects,
      this.eliteRings,
      this.healthBars,
      this.damageNumbers,
      this.collectionEffects,
    );
    this.zombieBlobShadow = this.createInstancedMesh(
      new THREE.CircleGeometry(22, 18),
      '#07100d',
      36,
    );
    this.zombieBlobShadow.material = new THREE.MeshBasicMaterial({
      color: '#07100d',
      transparent: true,
      opacity: 0.32,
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
    _layers: RenderLayers,
    _alpha: number,
    _performanceTimings?: GamePerformanceTimings,
  ): void {
    if (!this.initialized || this.contextLost) return;
    const renderState = state as unknown as GameStateSnapshot;
    this.arenaWidth = renderState.arenaWidth;
    this.arenaHeight = renderState.arenaHeight;
    this.updateFloor(renderState);
    this.updatePlayer(renderState);
    this.updateZombies(renderState);
    this.updateItems(renderState);
    this.updateProjectiles(renderState);
    this.updateHazards(renderState);
    this.updateImpacts(renderState);
    this.updateTurrets(renderState);
    this.updateObstacles(renderState);
    this.updateMilitaryObjects(renderState);
    this.updateContaminatedObjects(renderState);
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
      ...this.zombieMeshes.values(),
      ...this.itemMeshes.values(),
      this.eliteRings,
      this.healthBars,
      this.projectiles,
      this.hazards,
      this.impacts,
      this.turrets,
      this.obstacles,
      this.barrels,
      this.militaryObjects,
      this.contaminatedObjects,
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
    if (this.webglCanvas) {
      if (this.handleContextLost) this.webglCanvas.removeEventListener('webglcontextlost', this.handleContextLost);
      if (this.handleContextRestored) this.webglCanvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      this.webglCanvas.remove();
    }
    this.webglCanvas = null;
    this.ownerCanvas.style.display = '';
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
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.floor = null;
    this.player = null;
    this.gun = null;
    this.zombieMeshes.clear();
    this.itemMeshes.clear();
    this.eliteRings = null;
    this.healthBars = null;
    this.projectiles = null;
    this.hazards = null;
    this.impacts = null;
    this.turrets = null;
    this.obstacles = null;
    this.barrels = null;
    this.militaryObjects = null;
    this.contaminatedObjects = null;
    this.damageNumbers = null;
    this.collectionEffects = null;
    this.zombieBlobShadow = null;
    this.contextLost = false;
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
    this.floor.scale.set(state.arenaWidth / 960, state.arenaHeight / 540, 1);
    const material = this.floor.material as THREE.MeshLambertMaterial;
    material.color.set(
      state.arenaTheme === 'industrial'
        ? '#3b4140'
        : state.arenaTheme === 'contaminated'
          ? '#3b4733'
          : '#31443b',
    );
  }

  private updatePlayer(state: GameStateSnapshot): void {
    if (!this.player || !this.gun) return;
    const world = simulationToWorld(state.player.x, state.player.y, {
      width: state.arenaWidth,
      height: state.arenaHeight,
    });
    this.player.position.set(world.x, THIRD_PERSON_CAMERA_CONFIG.playerHeight * 0.5, world.z);
    this.player.rotation.y = getThreeFacingRotation(state.player.aimAngle);

    const forwardX = Math.cos(state.player.aimAngle);
    const forwardZ = Math.sin(state.player.aimAngle);
    const rightX = -forwardZ;
    const rightZ = forwardX;
    const distances = getThirdPersonCameraDistances();

    let cameraDistance = distances.distance;
    const boundaryPadding = 24;
    const cameraHalfWidth = state.arenaWidth / 2 - boundaryPadding;
    const cameraHalfHeight = state.arenaHeight / 2 - boundaryPadding;

    const playerWorldX = world.x;
    const playerWorldZ = world.z;
    let cameraX = playerWorldX - forwardX * cameraDistance + rightX * distances.shoulder;
    let cameraZ = playerWorldZ - forwardZ * cameraDistance + rightZ * distances.shoulder;

    for (const obstacle of state.arenaObstacles) {
      const obstacleWorldX =
        obstacle.xFraction * state.arenaWidth - state.arenaWidth / 2;
      const obstacleWorldZ =
        obstacle.yFraction * state.arenaHeight - state.arenaHeight / 2;
      const left = obstacleWorldX - obstacle.width / 2 - 8;
      const right = obstacleWorldX + obstacle.width / 2 + 8;
      const top = obstacleWorldZ - obstacle.height / 2 - 8;
      const bottom = obstacleWorldZ + obstacle.height / 2 + 8;
      if (
        this.segmentIntersectsRect(
          playerWorldX,
          playerWorldZ,
          cameraX,
          cameraZ,
          left,
          top,
          right,
          bottom,
        )
      ) {
        cameraDistance = Math.max(
          distances.distance * THIRD_PERSON_CAMERA_CONFIG.cameraPositionNearLimitMultiplier /
            4,
          cameraDistance * 0.62,
        );
        cameraX = playerWorldX - forwardX * cameraDistance + rightX * distances.shoulder;
        cameraZ = playerWorldZ - forwardZ * cameraDistance + rightZ * distances.shoulder;
      }
    }

    cameraX = THREE.MathUtils.clamp(cameraX, -cameraHalfWidth, cameraHalfWidth);
    cameraZ = THREE.MathUtils.clamp(cameraZ, -cameraHalfHeight, cameraHalfHeight);
    this.cameraTargetPosition.set(cameraX, distances.height, cameraZ);

    if (this.previousRenderTime === 0) {
      this.camera!.position.copy(this.cameraTargetPosition);
    } else {
      const now = performance.now();
      const deltaSeconds = THREE.MathUtils.clamp(
        (now - this.previousRenderTime) / 1000,
        0,
        0.05,
      );
      const response = 1 - Math.exp(
        -THIRD_PERSON_CAMERA_CONFIG.cameraFollowPositionResponse * deltaSeconds,
      );
      this.camera!.position.lerp(this.cameraTargetPosition, response);
    }
    this.previousRenderTime = performance.now();

    const pitch = THREE.MathUtils.degToRad(
      THIRD_PERSON_CAMERA_CONFIG.downwardPitchDegrees,
    );
    const lookDirectionX = forwardX * Math.cos(pitch);
    const lookDirectionZ = forwardZ * Math.cos(pitch);
    const lookDirectionY = -Math.sin(pitch);
    this.camera!.lookAt(
      this.camera!.position.x + lookDirectionX * 1000,
      this.camera!.position.y + lookDirectionY * 1000,
      this.camera!.position.z + lookDirectionZ * 1000,
    );

    this.crosshairWorld.set(
      world.x + forwardX * THIRD_PERSON_CAMERA_CONFIG.engagementDistance,
      THIRD_PERSON_AIM_POINT_HEIGHT,
      world.z + forwardZ * THIRD_PERSON_CAMERA_CONFIG.engagementDistance,
    );
    this.crosshairWorld.project(this.camera!);

    this.gun.position.set(
      world.x + forwardX * 17,
      THIRD_PERSON_AIM_POINT_HEIGHT,
      world.z + forwardZ * 17,
    );
    this.gun.rotation.y = getThreeFacingRotation(state.player.aimAngle);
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
    for (const type of [...ZOMBIE_TYPES, ...BOSS_TYPES]) {
      this.zombieCounts[type] = 0;
    }
    let eliteIndex = 0;
    let healthIndex = 0;
    let zombieShadowIndex = 0;
    for (const zombie of state.zombies) {
      let visualType: string = zombie.type;
      if (zombie.isBoss) {
        visualType = zombie.bossType === 'charger'
          ? 'charger'
          : zombie.bossType === 'acidQueen'
            ? 'acidQueen'
            : 'hordeCaller';
      }
      let mesh = this.zombieMeshes.get(visualType);
      if (!mesh) continue;
      const index = this.zombieCounts[visualType] ?? 0;
      this.zombieCounts[visualType] = index + 1;
      mesh = this.growInstancedMesh(mesh, index + 1);
      this.zombieMeshes.set(visualType, mesh);
      const world = simulationToWorld(zombie.x, zombie.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const visual = ZOMBIE_VISUAL_REGISTRY[visualType as keyof typeof ZOMBIE_VISUAL_REGISTRY];
      const scale = zombie.isBoss ? 1.65 : zombie.isElite ? 1.28 : 1.16;
      this.setMatrix(
        world.x,
        visual.scale[1] * 0.5 * scale,
        world.z,
        scale,
        scale,
        scale,
        getThreeFacingRotation(zombie.facingAngle),
      );
      mesh.setMatrixAt(index, this.matrix.matrix);
      if (zombie.isElite && this.eliteRings) {
        this.eliteRings = this.growInstancedMesh(
          this.eliteRings,
          eliteIndex + 1,
        );
        this.setMatrix(world.x, 1.5, world.z, 1, 1, 1);
        (this.eliteRings.material as THREE.MeshLambertMaterial).color.set(
          getEliteRingColor(zombie.eliteModifier),
        );
        this.eliteRings.setMatrixAt(eliteIndex, this.matrix.matrix);
        eliteIndex += 1;
      }
      if (this.zombieBlobShadow) {
        this.zombieBlobShadow.count = state.zombies.length;
        this.setMatrix(
          world.x,
          0.1,
          world.z,
          zombie.radius / 18,
          1,
          zombie.radius / 18,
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
        this.setMatrix(world.x, visual.scale[1] * scale + 8, world.z, fraction, 0.08, 1);
        this.healthBars.setMatrixAt(healthIndex, this.matrix.matrix);
        healthIndex += 1;
      }
    }
    for (const type of ZOMBIE_TYPES) {
      const count = this.zombieCounts[type];
      const mesh = this.zombieMeshes.get(type);
      if (mesh) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const type of BOSS_TYPES) {
      const count = this.zombieCounts[type];
      const mesh = this.zombieMeshes.get(type);
      if (mesh) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
      }
    }
    for (const [type, mesh] of this.zombieMeshes) {
      if (this.zombieCounts[type] === 0) mesh.count = 0;
    }
    if (this.eliteRings) {
      this.eliteRings.count = eliteIndex;
      this.eliteRings.instanceMatrix.needsUpdate = true;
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
    for (const item of state.items) {
      let mesh = this.itemMeshes.get(item.type);
      if (!mesh) continue;
      const index = this.itemCounts[item.type] ?? 0;
      this.itemCounts[item.type] = index + 1;
      mesh = this.growInstancedMesh(mesh, index + 1);
      this.itemMeshes.set(item.type, mesh);
      const world = simulationToWorld(item.x, item.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      const visual = ITEM_VISUAL_REGISTRY[item.type];
      this.setMatrix(world.x, 12, world.z, 1, 1, 1);
      mesh.setMatrixAt(index, this.matrix.matrix);
      void visual;
    }
    for (const type of ITEM_TYPES) {
      const count = this.itemCounts[type];
      const mesh = this.itemMeshes.get(type);
      if (mesh) {
        mesh.count = count;
        mesh.instanceMatrix.needsUpdate = true;
      }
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
      this.setMatrix(world.x, projectile.owner === 'enemy' ? 24 : 18, world.z);
      this.projectiles.setMatrixAt(index, this.matrix.matrix);
    }
    this.projectiles.count = state.projectiles.length;
    this.projectiles.instanceMatrix.needsUpdate = true;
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
      const radius = impact.radius ?? 20;
      this.setMatrix(world.x, 3, world.z, radius * progress, radius * progress, 1);
      this.impacts.setMatrixAt(index, this.matrix.matrix);
    }
    this.impacts.count = state.impacts.length;
    this.impacts.instanceMatrix.needsUpdate = true;
  }

  private updateTurrets(state: GameStateSnapshot): void {
    if (!this.turrets) return;
    this.turrets = this.growInstancedMesh(
      this.turrets,
      state.supportTurrets.length,
    );
    for (let index = 0; index < state.supportTurrets.length; index += 1) {
      const turret = state.supportTurrets[index];
      const world = simulationToWorld(turret.x, turret.y, {
        width: state.arenaWidth,
        height: state.arenaHeight,
      });
      this.setMatrix(world.x, 12, world.z);
      this.turrets.setMatrixAt(index, this.matrix.matrix);
    }
    this.turrets.count = state.supportTurrets.length;
    this.turrets.instanceMatrix.needsUpdate = true;
  }

  private updateObstacles(state: GameStateSnapshot): void {
    if (!this.obstacles || !this.barrels) return;
    this.obstacles = this.growInstancedMesh(
      this.obstacles,
      state.arenaObstacles.length,
    );
    this.barrels = this.growInstancedMesh(this.barrels, state.barrels.length);
    for (let index = 0; index < state.arenaObstacles.length; index += 1) {
      const obstacle = state.arenaObstacles[index];
      const world = simulationToWorld(
        obstacle.xFraction * state.arenaWidth,
        obstacle.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.setMatrix(world.x, obstacle.height * 0.5, world.z, obstacle.width, obstacle.height, obstacle.height);
      this.obstacles.setMatrixAt(index, this.matrix.matrix);
    }
    this.obstacles.count = state.arenaObstacles.length;
    this.obstacles.instanceMatrix.needsUpdate = true;
    for (let index = 0; index < state.barrels.length; index += 1) {
      const barrel = state.barrels[index];
      const world = simulationToWorld(
        barrel.xFraction * state.arenaWidth,
        barrel.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.setMatrix(world.x, 12, world.z);
      this.barrels.setMatrixAt(index, this.matrix.matrix);
    }
    this.barrels.count = state.barrels.length;
    this.barrels.instanceMatrix.needsUpdate = true;
  }

  private updateMilitaryObjects(state: GameStateSnapshot): void {
    if (!this.militaryObjects) return;
    this.militaryObjects = this.growInstancedMesh(
      this.militaryObjects,
      state.militaryObjects.length,
    );
    for (let index = 0; index < state.militaryObjects.length; index += 1) {
      const object = state.militaryObjects[index];
      const world = simulationToWorld(
        object.xFraction * state.arenaWidth,
        object.yFraction * state.arenaHeight,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.setMatrix(
        world.x,
        object.height * 0.5,
        world.z,
        object.width,
        object.height,
        object.height,
        object.rotation,
      );
      this.militaryObjects.setMatrixAt(index, this.matrix.matrix);
    }
    this.militaryObjects.count = state.militaryObjects.length;
    this.militaryObjects.instanceMatrix.needsUpdate = true;
  }

  private updateContaminatedObjects(state: GameStateSnapshot): void {
    if (!this.contaminatedObjects) return;
    this.contaminatedObjects = this.growInstancedMesh(
      this.contaminatedObjects,
      state.contaminatedObjects.length,
    );
    for (let index = 0; index < state.contaminatedObjects.length; index += 1) {
      const object = state.contaminatedObjects[index];
      this.setMatrix(
        object.x - state.arenaWidth / 2,
        object.height * 0.5,
        object.y - state.arenaHeight / 2,
        object.width,
        object.height,
        object.width,
      );
      this.contaminatedObjects.setMatrixAt(index, this.matrix.matrix);
    }
    this.contaminatedObjects.count = state.contaminatedObjects.length;
    this.contaminatedObjects.instanceMatrix.needsUpdate = true;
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
