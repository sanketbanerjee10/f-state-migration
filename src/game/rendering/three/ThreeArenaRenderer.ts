import * as THREE from 'three';
import type { GameStateSnapshot } from '../../core/GameState';
import type { GamePerformanceTimings } from '../../core/GamePerformanceDiagnostics';
import type { RenderLayers } from '../RenderScene';
import type { ArenaRendererInterface, ArenaRenderSize } from '../ArenaRendererInterface';
import { THREE_STRESS_CONFIG } from './ThreeStressConfig';
import { getThreeFacingRotation, simulationToWorld, worldToSimulation } from './ThreeArenaCoordinates';

export class ThreeArenaRenderer implements ArenaRendererInterface {
  private webglCanvas: HTMLCanvasElement | null = null;
  private renderer: THREE.WebGLRenderer | null = null;
  private scene: THREE.Scene | null = null;
  private camera: THREE.PerspectiveCamera | null = null;
  private player: THREE.Mesh | null = null;
  private gun: THREE.Mesh | null = null;
  private walkers: THREE.InstancedMesh | null = null;
  private projectiles: THREE.InstancedMesh | null = null;
  private obstacles: THREE.InstancedMesh | null = null;
  private barrels: THREE.InstancedMesh | null = null;
  private floor: THREE.Mesh | null = null;
  private cssWidth = 0;
  private cssHeight = 0;
  private arenaWidth = 960;
  private arenaHeight = 540;
  private walkerCapacity = 36;
  private projectileCapacity = 500;
  private obstacleCapacity = 100;
  private barrelCapacity = 100;
  private readonly matrix = new THREE.Object3D();
  private readonly raycaster = new THREE.Raycaster();
  private readonly pointer = new THREE.Vector2();
  private readonly gunPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -18);
  private readonly worldHit = new THREE.Vector3();
  private contextLost = false;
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
    if (!host) {
      throw new Error('Three.js rendering requires a canvas host element.');
    }

    const canvas = document.createElement('canvas');
    canvas.className = 'game-three-canvas';
    canvas.setAttribute('aria-label', '3D game view');
    canvas.tabIndex = 0;
    host.appendChild(canvas);
    this.webglCanvas = canvas;

    try {
      const renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setPixelRatio(1);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.shadowMap.enabled = false;
      this.renderer = renderer;
    } catch (error) {
      canvas.remove();
      this.webglCanvas = null;
      throw error;
    }

    this.ownerCanvas.style.display = 'none';
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#17201e');

    scene.add(new THREE.HemisphereLight('#d8e9df', '#26342f', 1.1));
    const directional = new THREE.DirectionalLight('#fff4d6', 1.35);
    directional.position.set(180, 420, 260);
    scene.add(directional);
    this.scene = scene;
    this.camera = new THREE.PerspectiveCamera(
      THREE_STRESS_CONFIG.fieldOfViewDegrees,
      1,
      1,
      3000,
    );

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(960, 540),
      new THREE.MeshLambertMaterial({ color: '#31443b' }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -1;
    scene.add(floor);
    this.floor = floor;

    const playerGeometry = new THREE.CapsuleGeometry(10, 24, 4, 8);
    const player = new THREE.Mesh(
      playerGeometry,
      new THREE.MeshLambertMaterial({ color: '#e8edf0' }),
    );
    player.position.y = 22;
    scene.add(player);
    this.player = player;

    const gun = new THREE.Mesh(
      new THREE.BoxGeometry(34, 5, 5),
      new THREE.MeshLambertMaterial({ color: '#cfd7d2' }),
    );
    gun.position.y = 18;
    scene.add(gun);
    this.gun = gun;

    const walkerGeometry = new THREE.BoxGeometry(20, 28, 20);
    this.walkers = new THREE.InstancedMesh(
      walkerGeometry,
      new THREE.MeshLambertMaterial({ color: '#9dbb65' }),
      this.walkerCapacity,
    );
    this.walkers.frustumCulled = false;
    scene.add(this.walkers);

    const projectileGeometry = new THREE.SphereGeometry(4, 8, 6);
    this.projectiles = new THREE.InstancedMesh(
      projectileGeometry,
      new THREE.MeshLambertMaterial({ color: '#ffd37a' }),
      this.projectileCapacity,
    );
    this.projectiles.frustumCulled = false;
    scene.add(this.projectiles);

    const obstacleGeometry = new THREE.BoxGeometry(1, 1, 1);
    this.obstacles = new THREE.InstancedMesh(
      obstacleGeometry,
      new THREE.MeshLambertMaterial({ color: '#7a7467' }),
      this.obstacleCapacity,
    );
    this.obstacles.frustumCulled = false;
    scene.add(this.obstacles);

    const barrelGeometry = new THREE.CylinderGeometry(11, 11, 24, 10);
    this.barrels = new THREE.InstancedMesh(
      barrelGeometry,
      new THREE.MeshLambertMaterial({ color: '#a96c46' }),
      this.barrelCapacity,
    );
    this.barrels.frustumCulled = false;
    scene.add(this.barrels);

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
    const pixelRatio = Math.min(
      size.devicePixelRatio,
      THREE_STRESS_CONFIG.maxPixelRatio,
    );
    this.renderer!.setPixelRatio(pixelRatio);
    this.renderer!.setSize(size.cssWidth, size.cssHeight, false);
    this.webglCanvas.style.width = `${size.cssWidth}px`;
    this.webglCanvas.style.height = `${size.cssHeight}px`;
    this.camera!.aspect = size.cssWidth / size.cssHeight;

    const pitch = THREE_STRESS_CONFIG.cameraPitchDegreesFromHorizontal *
      Math.PI / 180;
    const horizontalFit = (this.arenaWidth / 2) /
      (Math.tan(THREE.MathUtils.degToRad(
        THREE_STRESS_CONFIG.fieldOfViewDegrees / 2,
      )) * this.camera!.aspect);
    const verticalFit = (this.arenaHeight / 2) /
      Math.tan(THREE.MathUtils.degToRad(
        THREE_STRESS_CONFIG.fieldOfViewDegrees / 2,
      ));
    const distance = Math.max(horizontalFit, verticalFit) * 1.08;
    this.camera!.position.set(
      0,
      Math.sin(pitch) * distance,
      Math.cos(pitch) * distance,
    );
    this.camera!.lookAt(0, 0, 0);
    this.camera!.updateProjectionMatrix();
  }

  render(
    state: GameStateSnapshot,
    _layers: RenderLayers,
    _alpha: number,
    _performanceTimings?: GamePerformanceTimings,
  ): void {
    if (!this.initialized || this.contextLost) return;
    this.arenaWidth = state.arenaWidth;
    this.arenaHeight = state.arenaHeight;

    if (this.floor) {
      const floorGeometry = this.floor.geometry as THREE.PlaneGeometry;
      const scaleX = state.arenaWidth / 960;
      const scaleZ = state.arenaHeight / 540;
      this.floor.scale.set(scaleX, scaleZ, 1);
      const material = this.floor.material as THREE.MeshLambertMaterial;
      material.color.set(
        state.arenaTheme === 'industrial'
          ? '#3b4140'
          : state.arenaTheme === 'contaminated'
            ? '#3b4733'
            : '#31443b',
      );
      floorGeometry.computeBoundingSphere();
    }

    if (this.player) {
      const playerWorld = simulationToWorld(
        state.player.x,
        state.player.y,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.player.position.set(
        playerWorld.x,
        22,
        playerWorld.z,
      );
      this.player.rotation.y = getThreeFacingRotation(state.player.aimAngle);
    }
    if (this.gun) {
      const gunWorld = simulationToWorld(
        state.player.x,
        state.player.y,
        { width: state.arenaWidth, height: state.arenaHeight },
      );
      this.gun.position.set(
        gunWorld.x,
        18,
        gunWorld.z,
      );
      this.gun.rotation.y = getThreeFacingRotation(state.player.aimAngle);
    }

    this.updateWalkers(state);
    this.updateProjectiles(state);
    this.updateObstacles(state);
    this.updateBarrels(state);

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

  dispose(): void {
    if (this.webglCanvas) {
      if (this.handleContextLost) {
        this.webglCanvas.removeEventListener('webglcontextlost', this.handleContextLost);
      }
      if (this.handleContextRestored) {
        this.webglCanvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
      }
      this.webglCanvas.remove();
    }
    this.webglCanvas = null;
    this.ownerCanvas.style.display = '';
    if (this.scene) {
      this.scene.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.InstancedMesh) {
          object.geometry?.dispose();
          if (Array.isArray(object.material)) {
            for (const material of object.material) material.dispose();
          } else {
            object.material?.dispose();
          }
        }
      });
    }
    this.renderer?.dispose();
    this.renderer = null;
    this.scene = null;
    this.camera = null;
    this.player = null;
    this.gun = null;
    this.walkers = null;
    this.projectiles = null;
    this.obstacles = null;
    this.barrels = null;
    this.floor = null;
  }

  private updateWalkers(state: GameStateSnapshot): void {
    if (!this.walkers) return;
    const count = state.zombies.length;
    for (let index = 0; index < count; index += 1) {
      const zombie = state.zombies[index];
      if (zombie.type !== 'walker') continue;
      this.matrix.position.set(
        zombie.x - state.arenaWidth / 2,
        14,
        zombie.y - state.arenaHeight / 2,
      );
      this.matrix.rotation.set(0, -zombie.facingAngle, 0);
      this.matrix.updateMatrix();
      this.walkers.setMatrixAt(index, this.matrix.matrix);
    }
    this.walkers.count = count;
    this.walkers.instanceMatrix.needsUpdate = true;
  }

  private updateProjectiles(state: GameStateSnapshot): void {
    if (!this.projectiles) return;
    const count = state.projectiles.length;
    for (let index = 0; index < count; index += 1) {
      const projectile = state.projectiles[index];
      this.matrix.position.set(
        projectile.x - state.arenaWidth / 2,
        18,
        projectile.y - state.arenaHeight / 2,
      );
      this.matrix.rotation.set(0, 0, 0);
      this.matrix.scale.set(1, 1, 1);
      this.matrix.updateMatrix();
      this.projectiles.setMatrixAt(index, this.matrix.matrix);
    }
    this.projectiles.count = count;
    this.projectiles.instanceMatrix.needsUpdate = true;
  }

  private updateObstacles(state: GameStateSnapshot): void {
    if (!this.obstacles) return;
    for (let index = 0; index < state.arenaObstacles.length; index += 1) {
      const obstacle = state.arenaObstacles[index];
      this.matrix.position.set(
        (obstacle.xFraction * state.arenaWidth) - state.arenaWidth / 2,
        12,
        (obstacle.yFraction * state.arenaHeight) - state.arenaHeight / 2,
      );
      this.matrix.rotation.set(0, 0, 0);
      this.matrix.scale.set(obstacle.width, 24, obstacle.height);
      this.matrix.updateMatrix();
      this.obstacles.setMatrixAt(index, this.matrix.matrix);
    }
    this.obstacles.count = state.arenaObstacles.length;
    this.obstacles.instanceMatrix.needsUpdate = true;
  }

  private updateBarrels(state: GameStateSnapshot): void {
    if (!this.barrels) return;
    for (let index = 0; index < state.barrels.length; index += 1) {
      const barrel = state.barrels[index];
      this.matrix.position.set(
        (barrel.xFraction * state.arenaWidth) - state.arenaWidth / 2,
        12,
        (barrel.yFraction * state.arenaHeight) - state.arenaHeight / 2,
      );
      this.matrix.rotation.set(0, 0, 0);
      this.matrix.scale.set(1, 1, 1);
      this.matrix.updateMatrix();
      this.barrels.setMatrixAt(index, this.matrix.matrix);
    }
    this.barrels.count = state.barrels.length;
    this.barrels.instanceMatrix.needsUpdate = true;
  }
}
