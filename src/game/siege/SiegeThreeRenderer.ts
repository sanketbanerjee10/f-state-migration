import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/addons/loaders/DRACOLoader.js';
import { SimplifyModifier } from 'three/addons/modifiers/SimplifyModifier.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ArenaSky } from '../rendering/three/ArenaSky';
import type { SiegeRenderFrame, SiegeRenderer } from './SiegeEngine';
import {
  formatSiegeGateLabel,
  getSiegeGateBounds,
  getSiegeGateQueueRange,
  getSiegeGateScrollSpeed,
  SIEGE_GATE_QUEUE_SIZE,
} from './SiegeEngine';
import { fitTankModel, disposeTankModel } from '../rendering/three/TankModel';
import { THREE_ARENA_CONFIG } from '../rendering/three/ThreeArenaConfig';
import {
  clearElite,
  createZombie,
  updateZombie,
} from '../rendering/three/ZombieModels';
import type { ZombieModel } from '../rendering/three/ZombieModels';
import { formatSiegeCount } from './SiegeFormatting';
import {
  createSiegeGatePost,
  getSiegeGatePostBoundaries,
  getSiegeGateVisualColor,
  getSiegeGateVisualTier,
  getSiegeGateVisualType,
  SIEGE_GATE_SPAWN_DURATION_SECONDS,
  SiegeGateVisual,
  type SiegeGatePostVisual,
} from './SiegeGateVisual';
import type {
  SiegeElement,
  SiegeGate,
  SiegeLevel,
  SiegeSection,
} from './SiegeRules';
import {
  createSiegeEnvironmentLayout,
  type SiegeEnvironmentPlacement,
} from './SiegeEnvironment';
import {
  SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS,
  SIEGE_ZOMBIE_DEATH_DURATION_SECONDS,
  type SiegeHordeVisual,
} from './SiegeHorde';

const ROAD_WIDTH = 18;
const ROAD_SURFACE_WIDTH = 24;
const ROAD_LENGTH = 8000;
const TERRAIN_TILE_SIZE = 4;
const TERRAIN_TILE_ROWS = 48;
const GRASS_TILE_SCALE = 8;
const GRASS_TILE_SIZE = TERRAIN_TILE_SIZE * GRASS_TILE_SCALE;
const GRASS_TILE_ROWS = TERRAIN_TILE_ROWS / GRASS_TILE_SCALE + 1;
const GRASS_TILE_COLUMNS_PER_SIDE = 13;
const FORWARD_UNITS_PER_PIXEL = 0.045;
const TANK_LENGTH = 2.8;
const GATE_HEIGHT = 56;
const GATE_HALF_HEIGHT = GATE_HEIGHT / 2;
const PLAYER_VISUAL_REAR_OFFSET = 2.5;
const PLAYER_VISUAL_REAR_OFFSET_PIXELS = PLAYER_VISUAL_REAR_OFFSET / FORWARD_UNITS_PER_PIXEL;
const GATE_PREVIEW_DISTANCE = 180;
const GATE_TRAILING_VIEWPORTS = 1;
const MAX_RENDERED_BULLETS = 120;
const MAX_GATE_EFFECTS = 8;
const ENVIRONMENT_INSTANCE_CHUNK_LENGTH = 256;
const ENVIRONMENT_SPAWN_AHEAD_DISTANCE = 512;
const ENVIRONMENT_VIEW_DISTANCE = 380;
const MAX_ENVIRONMENT_ASSET_VERTICES = 3000;
const SIEGE_ENVIRONMENT_ASSETS = import.meta.glob<string>(
  '../../../docs/tank/siege map/assets/*.glb',
  { eager: true, query: '?url', import: 'default' },
);
const siegeEnvironmentAssetCache = new Map<string, Promise<THREE.Object3D>>();
const siegeEnvironmentSimplifier = new SimplifyModifier();

interface SpriteLabel {
  readonly sprite: THREE.Sprite;
  readonly material: THREE.SpriteMaterial;
  readonly texture: THREE.CanvasTexture;
  readonly canvas: HTMLCanvasElement;
}

function createTextTexture(
  text: string,
  color: string,
  background: string,
  fontSize = 100,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create a Siege text texture.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `900 ${fontSize}px Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 2;
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255,255,255,0.24)';
  context.strokeText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabel(
  text: string,
  color: string,
  background = 'rgba(8, 24, 31, 0.88)',
  fontSize = 100,
): SpriteLabel {
  const texture = createTextTexture(text, color, background, fontSize);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  return { sprite, material, texture, canvas: texture.image as HTMLCanvasElement };
}

function updateLabel(label: SpriteLabel, text: string, color: string): void {
  const context = label.canvas.getContext('2d');
  if (!context) throw new Error('Unable to update a Siege text texture.');
  context.clearRect(0, 0, label.canvas.width, label.canvas.height);
  context.fillStyle = 'rgba(8, 24, 31, 0.88)';
  context.fillRect(0, 0, label.canvas.width, label.canvas.height);
  context.font = '900 100px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 2;
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255,255,255,0.24)';
  context.strokeText(text, label.canvas.width / 2, label.canvas.height / 2, label.canvas.width - 24);
  context.fillStyle = color;
  context.fillText(text, label.canvas.width / 2, label.canvas.height / 2, label.canvas.width - 24);
  label.texture.needsUpdate = true;
}

function isSiegeHordeVisible(frame: SiegeRenderFrame): boolean {
  return frame.phase === 'wall' ||
    (frame.phase === 'running' && frame.zombies.length > 0);
}

function disposeLoadedScene(root: THREE.Object3D): void {
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) material.dispose();
  });
}

async function simplifyEnvironmentScene(root: THREE.Object3D): Promise<void> {
  const meshes: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (object instanceof THREE.Mesh) meshes.push(object);
  });

  for (const mesh of meshes) {
    const geometry = mesh.geometry;
    const position = geometry.getAttribute('position');
    if (!position || position.count <= MAX_ENVIRONMENT_ASSET_VERTICES) continue;

    mesh.geometry = await siegeEnvironmentSimplifier.modify(
      geometry,
      position.count - MAX_ENVIRONMENT_ASSET_VERTICES,
    );
    geometry.dispose();
  }
}

export class SiegeThreeRenderer implements SiegeRenderer {
  private readonly level: SiegeLevel;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(54, 1, 0.1, 3000);
  private readonly skyDracoLoader: DRACOLoader;
  private readonly arenaSky: ArenaSky;
  private readonly tankGroup = new THREE.Group();
  private readonly hordeGroup = new THREE.Group();
  private readonly zombieModels = new Map<SiegeHordeVisual, ZombieModel>();
  private readonly bulletGroup = new THREE.Group();
  private readonly effectGroup = new THREE.Group();
  private readonly sectionGateGroups: THREE.Group[][] = [];
  private readonly gateVisuals = new Map<THREE.Group, SiegeGateVisual>();
  private readonly gatePosts = new Map<THREE.Group, SiegeGatePostVisual>();
  private readonly transitioningGateRows: Array<{
    readonly group: THREE.Group;
    readonly visuals: readonly SiegeGateVisual[];
  }> = [];
  private readonly resolvedGateChoiceKeys = new Set<string>();
  private readonly completedSectionProgressOffsets = new Map<number, number>();
  private readonly tanks: THREE.Group[] = [];
  private readonly terrainTiles: {
    road: THREE.InstancedMesh | null;
    grass: THREE.InstancedMesh | null;
  } = { road: null, grass: null };
  private readonly bullets: THREE.Mesh[] = [];
  private readonly gateEffects: THREE.Group[] = [];
  private readonly gateEffectRings: THREE.Mesh[] = [];
  private readonly laneMarkings: THREE.Group[] = [];
  private readonly sprites: SpriteLabel[] = [];
  private readonly labelMaterials = new Set<THREE.SpriteMaterial>();
  private readonly sharedMaterials: THREE.Material[] = [];
  private readonly environmentPlacements = new Map<
    string,
    Map<number, readonly SiegeEnvironmentPlacement[]>
  >();
  private readonly environmentSources = new Map<string, THREE.Object3D>();
  private readonly environmentChunks = new Map<string, THREE.Group>();
  private readonly environmentSeed = Math.random().toString(36).slice(2);
  private endlessGateSectionIndex = -1;
  private readonly roadDetail: THREE.Group;
  private readonly hordeLabel: SpriteLabel;
  private tankModel: THREE.Object3D | null = null;
  private disposed = false;
  private width = 0;
  private height = 0;
  private shownHorde = -1;
  private cameraProgressPixels = 0;
  private previousRenderTime = 0;
  private progressSectionIndex = -1;
  private currentSectionWallTravelPixels = 0;
  private currentSectionHasWall = false;
  private roadTileStartZ = Number.NaN;
  private grassTileStartZ = Number.NaN;
  private reducedMotion = false;
  private readonly motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  private readonly handleMotionPreferenceChange = () => {
    this.reducedMotion = this.motionPreference.matches;
  };

  constructor(canvas: HTMLCanvasElement, level: SiegeLevel) {
    this.level = level;
    this.reducedMotion = this.motionPreference.matches;
    this.motionPreference.addEventListener('change', this.handleMotionPreferenceChange);
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const viewAspect = canvas.clientWidth > 0 && canvas.clientHeight > 0
      ? canvas.clientWidth / canvas.clientHeight
      : 16 / 9;
    this.camera.aspect = viewAspect;
    this.camera.updateProjectionMatrix();
    this.composer = new EffectComposer(this.renderer);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.composer.addPass(
      new UnrealBloomPass(new THREE.Vector2(1, 1), 0.15, 0.5, 0.95),
    );
    this.composer.addPass(new OutputPass());

    const skyLoader = new GLTFLoader();
    this.skyDracoLoader = new DRACOLoader();
    this.skyDracoLoader.setDecoderPath(`${import.meta.env.BASE_URL}draco/`);
    skyLoader.setDRACOLoader(this.skyDracoLoader);
    this.arenaSky = new ArenaSky(this.scene, skyLoader);
    this.arenaSky.setMode('siege');
    this.loadTerrainTile(
      skyLoader,
      `${import.meta.env.BASE_URL}models/siege/road-straight-accessible-01.glb`,
      'road',
    );
    this.loadTerrainTile(
      skyLoader,
      `${import.meta.env.BASE_URL}models/siege/countryside-grass-tile.glb`,
      'grass',
    );
    this.loadEnvironmentProps(skyLoader, viewAspect);

    this.scene.background = new THREE.Color('#5fa9d4');
    this.scene.fog = new THREE.FogExp2('#a9d6e8', 0.0012);
    this.camera.position.set(0, 9.5, -15);
    this.camera.lookAt(0, 1.2, 13);

    this.scene.add(new THREE.HemisphereLight('#d8f4ff', '#3b4034', 1.45));
    const sunlight = new THREE.DirectionalLight('#fff0ce', 2.8);
    sunlight.position.set(-12, 24, 12);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.shadow.camera.left = -24;
    sunlight.shadow.camera.right = 24;
    sunlight.shadow.camera.top = 36;
    sunlight.shadow.camera.bottom = -24;
    this.scene.add(sunlight);

    this.createBattlefield();
    this.roadDetail = this.createRoadDetails();
    this.scene.add(this.roadDetail);
    this.scene.add(this.hordeGroup);
    this.createGateGroups();
    this.createTankFallback();
    this.createBulletPool();
    this.createGateEffects();

    this.hordeLabel = makeLabel('0', '#ff9284');
    this.sprites.push(this.hordeLabel);
    this.labelMaterials.add(this.hordeLabel.material);
    this.scene.add(this.hordeLabel.sprite);

    const modelUrl = `${import.meta.env.BASE_URL}models/Tank.glb`;
    void new GLTFLoader().loadAsync(modelUrl).then(
      ({ scene: model }) => {
        if (this.disposed) {
          disposeTankModel(model);
          return;
        }
        try {
          fitTankModel(model, TANK_LENGTH);
          model.rotation.y = Math.PI / 2;
        } catch (error) {
          disposeTankModel(model);
          console.error(`[SiegeThreeRenderer] Unable to prepare tank model "${modelUrl}".`, error);
          return;
        }
        this.tankModel = model;
        this.replaceFallbackTanks();
      },
      (error: unknown) => {
        if (this.disposed) return;
        console.error(`[SiegeThreeRenderer] Unable to load tank model "${modelUrl}".`, error);
      },
    );
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = width;
    this.height = height;
    const renderPixelRatio = Math.min(pixelRatio, THREE_ARENA_CONFIG.maxPixelRatio);
    this.renderer.setPixelRatio(renderPixelRatio);
    this.renderer.setSize(width, height, false);
    this.composer.setPixelRatio(renderPixelRatio);
    this.composer.setSize(width, height);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(frame: SiegeRenderFrame): void {
    if (this.disposed || this.width <= 0 || this.height <= 0) return;

    const worldScale = ROAD_WIDTH / frame.width;
    const toWorldX = (x: number) => (frame.width / 2 - x) * worldScale;
    const scrollSpeed = getSiegeGateScrollSpeed(
      frame.height,
      frame.gateScrollSpeedPerViewport,
    );
    const gateSpacing = scrollSpeed * frame.gateSpawnIntervalSeconds;
    const gateCrossingDistance = frame.playerY + GATE_HEIGHT;
    this.updateSectionProgress(frame, scrollSpeed, gateCrossingDistance);
    const tankProgress = this.getTankProgress(
      frame,
      gateSpacing,
      scrollSpeed,
      gateCrossingDistance,
    );
    const tankZ = tankProgress * FORWARD_UNITS_PER_PIXEL;
    const toWorldZ = (y: number) =>
      tankZ + (frame.playerY - y) * FORWARD_UNITS_PER_PIXEL;
    const deltaSeconds = Math.max(
      0,
      Math.min(0.1, frame.elapsedSeconds - this.previousRenderTime),
    );
    this.previousRenderTime = frame.elapsedSeconds;
    const cameraFollow = 1 - Math.exp(-deltaSeconds * 2.4);
    this.cameraProgressPixels += (tankProgress - this.cameraProgressPixels) * cameraFollow;
    const cameraZ =
      this.cameraProgressPixels * FORWARD_UNITS_PER_PIXEL - 15;
    this.camera.position.set(0, 9.5, cameraZ);
    this.camera.lookAt(0, 1.2, tankZ + 13);

    this.updateTerrainTiles(tankZ);
    this.updateEnvironmentProps(cameraZ);
    this.updateRoadDetails(tankZ);
    this.updateLaneMarkings(tankZ);
    this.resolveGateChoices(frame);
    this.updateGates(
      frame,
      gateSpacing,
      gateCrossingDistance,
      tankZ,
      toWorldX,
      deltaSeconds,
    );
    this.updateTransitioningGateRows(frame, deltaSeconds);
    this.updateTanks(frame, toWorldX, toWorldZ);
    this.updateHorde(frame, toWorldX, toWorldZ, deltaSeconds);
    this.updateBullets(frame, toWorldX, toWorldZ);
    this.updateEffects(frame, toWorldX, toWorldZ);
    this.updateLabels(frame, toWorldX, toWorldZ);
    this.arenaSky.followCamera(this.camera, deltaSeconds);
    this.composer.render();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.motionPreference.removeEventListener('change', this.handleMotionPreferenceChange);
    for (const visual of this.gateVisuals.values()) visual.dispose();
    this.gateVisuals.clear();
    this.gatePosts.clear();
    this.resolvedGateChoiceKeys.clear();
    this.arenaSky.dispose();
    this.skyDracoLoader.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.tankModel) disposeTankModel(this.tankModel);

    const disposedGeometry = new Set<THREE.BufferGeometry>();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (object.userData.loadedEnvironmentAsset) {
        if (object instanceof THREE.InstancedMesh) object.dispose();
        return;
      }
      if (!object.geometry.userData.loadedTankAsset && !disposedGeometry.has(object.geometry)) {
        disposedGeometry.add(object.geometry);
        object.geometry.dispose();
      }
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.SpriteMaterial) continue;
        if (!this.sharedMaterials.includes(material)) material.dispose();
      }
    });
    this.zombieModels.clear();
    for (const material of new Set(this.sharedMaterials)) material.dispose();
    for (const label of this.sprites) label.texture.dispose();
    for (const material of this.labelMaterials) material.dispose();
  }

  private loadEnvironmentProps(loader: GLTFLoader, viewAspect: number): void {
    const placementsByModel = new Map<string, SiegeEnvironmentPlacement[]>();
    const viewHalfWidth = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) *
      viewAspect *
      ENVIRONMENT_VIEW_DISTANCE;
    for (const placement of createSiegeEnvironmentLayout(
      this.level.id,
      this.level.theme,
      ROAD_LENGTH,
      ROAD_SURFACE_WIDTH,
      this.environmentSeed,
      viewHalfWidth,
    )) {
      const placements = placementsByModel.get(placement.model) ?? [];
      placements.push(placement);
      placementsByModel.set(placement.model, placements);
    }

    for (const [model, placements] of placementsByModel) {
      const placementsByChunk = new Map<number, SiegeEnvironmentPlacement[]>();
      for (const placement of placements) {
        const chunk = Math.floor(placement.z / ENVIRONMENT_INSTANCE_CHUNK_LENGTH);
        const chunkPlacements = placementsByChunk.get(chunk) ?? [];
        chunkPlacements.push(placement);
        placementsByChunk.set(chunk, chunkPlacements);
      }
      this.environmentPlacements.set(model, placementsByChunk);

      const assetPath = Object.keys(SIEGE_ENVIRONMENT_ASSETS)
        .find((path) => path.endsWith(`/${model}.glb`));
      if (!assetPath) {
        console.error(`[SiegeThreeRenderer] No environment asset is registered for "${model}".`);
        continue;
      }

      let assetPromise = siegeEnvironmentAssetCache.get(model);
      if (!assetPromise) {
        const modelUrl = SIEGE_ENVIRONMENT_ASSETS[assetPath];
        if (!modelUrl) {
          console.error(`[SiegeThreeRenderer] Environment asset URL is empty for "${model}".`);
          continue;
        }
        assetPromise = loader.loadAsync(modelUrl).then(async ({ scene }) => {
          scene.updateMatrixWorld(true);
          await simplifyEnvironmentScene(scene);
          scene.updateMatrixWorld(true);
          return scene;
        });
        siegeEnvironmentAssetCache.set(model, assetPromise);
      }

      void assetPromise.then(
        (source) => {
          if (this.disposed) return;
          try {
            this.environmentSources.set(model, source);
            this.updateEnvironmentProps(this.camera.position.z);
          } catch (error) {
            console.error(
              `[SiegeThreeRenderer] Unable to prepare environment asset "${model}".`,
              error,
            );
          }
        },
        (error: unknown) => {
          if (siegeEnvironmentAssetCache.get(model) === assetPromise) {
            siegeEnvironmentAssetCache.delete(model);
          }
          if (this.disposed) return;
          console.error(
            `[SiegeThreeRenderer] Unable to load environment asset "${model}".`,
            error,
          );
        },
      );
    }
  }

  private updateGateVisuals(
    rowGroup: THREE.Group,
    gates: readonly SiegeGate[],
    frame: SiegeRenderFrame,
    gateDistance: number,
    deltaSeconds: number,
  ): void {
    const proximity = THREE.MathUtils.clamp(1 - gateDistance / 20, 0, 1);
    for (const child of rowGroup.children) {
      if (!(child instanceof THREE.Group)) continue;
      const post = this.gatePosts.get(child);
      if (post) {
        post.update(this.reducedMotion ? 0 : frame.elapsedSeconds);
        continue;
      }
      const visual = this.gateVisuals.get(child);
      const gate = visual ? gates[visual.gateIndex] : undefined;
      if (!visual || !gate || visual.finished) continue;
      const bounds = getSiegeGateBounds(frame.width, frame.laneCount, gate);
      const aligned = frame.playerX >= bounds.left - 18 &&
        frame.playerX <= bounds.left + bounds.width + 18;
      visual.update(
        deltaSeconds,
        frame.elapsedSeconds,
        proximity,
        aligned,
        this.reducedMotion,
      );
    }
  }

  private addEnvironmentInstances(
    source: THREE.Object3D,
    model: string,
    chunk: number,
    placements: readonly SiegeEnvironmentPlacement[],
  ): void {
    const bounds = new THREE.Box3().setFromObject(source);
    const dimensions = bounds.getSize(new THREE.Vector3());
    if (!Number.isFinite(dimensions.y) || dimensions.y <= 0) {
      throw new RangeError(`Environment asset "${model}" has invalid vertical bounds.`);
    }

    const sourceMeshes: THREE.Mesh[] = [];
    source.traverse((object) => {
      if (object instanceof THREE.Mesh) sourceMeshes.push(object);
    });
    if (sourceMeshes.length === 0) {
      throw new RangeError(`Environment asset "${model}" contains no meshes.`);
    }

    const center = bounds.getCenter(new THREE.Vector3());
    const centerAndGround = new THREE.Matrix4().makeTranslation(
      -center.x,
      -bounds.min.y,
      -center.z,
    );
    const translation = new THREE.Matrix4();
    const rotation = new THREE.Matrix4();
    const scaleTransform = new THREE.Matrix4();
    const transform = new THREE.Matrix4();
    const instancesGroup = new THREE.Group();
    instancesGroup.name = `siege-environment-${model}-${chunk}`;
    for (const sourceMesh of sourceMeshes) {
      const instances = new THREE.InstancedMesh(
        sourceMesh.geometry,
        sourceMesh.material,
        placements.length,
      );
      instances.userData.loadedEnvironmentAsset = true;
      instances.castShadow = false;
      instances.receiveShadow = false;

      for (let index = 0; index < placements.length; index += 1) {
        const placement = placements[index]!;
        const scale = (placement.height * placement.scale) / dimensions.y;
        translation.makeTranslation(placement.x, 0, placement.z);
        rotation.makeRotationY(placement.rotation);
        scaleTransform.makeScale(scale, scale, scale);
        transform.copy(translation)
          .multiply(rotation)
          .multiply(scaleTransform)
          .multiply(centerAndGround)
          .multiply(sourceMesh.matrixWorld);
        instances.setMatrixAt(index, transform);
      }
      instances.instanceMatrix.needsUpdate = true;
      instances.computeBoundingSphere();
      instancesGroup.add(instances);
    }
    this.scene.add(instancesGroup);
    this.environmentChunks.set(`${model}:${chunk}`, instancesGroup);
  }

  private updateEnvironmentProps(cameraZ: number): void {
    const firstChunk = Math.max(
      0,
      Math.floor(cameraZ / ENVIRONMENT_INSTANCE_CHUNK_LENGTH),
    );
    const lastChunk = Math.floor(
      (cameraZ + ENVIRONMENT_SPAWN_AHEAD_DISTANCE) /
      ENVIRONMENT_INSTANCE_CHUNK_LENGTH,
    );

    for (const [key, group] of this.environmentChunks) {
      const chunk = Number(key.slice(key.lastIndexOf(':') + 1));
      if (chunk >= firstChunk && chunk <= lastChunk) continue;
      this.scene.remove(group);
      group.traverse((object) => {
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      this.environmentChunks.delete(key);
    }

    for (const [model, chunks] of this.environmentPlacements) {
      const source = this.environmentSources.get(model);
      if (!source) continue;

      for (let chunk = firstChunk; chunk <= lastChunk; chunk += 1) {
        const placements = chunks.get(chunk);
        if (!placements) continue;
        const key = `${model}:${chunk}`;
        if (this.environmentChunks.has(key)) continue;
        try {
          this.addEnvironmentInstances(source, model, chunk, placements);
        } catch (error) {
          console.error(
            `[SiegeThreeRenderer] Unable to prepare environment asset "${model}".`,
            error,
          );
        }
      }
    }
  }

  private createBattlefield(): void {
    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: '#beb99b',
      roughness: 0.86,
    });
    this.sharedMaterials.push(edgeMaterial);
    for (const x of [-ROAD_SURFACE_WIDTH / 2, ROAD_SURFACE_WIDTH / 2]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, ROAD_LENGTH + 160), edgeMaterial);
      edge.position.set(x, 0.025, ROAD_LENGTH / 2 - 80);
      edge.receiveShadow = true;
      this.scene.add(edge);
    }

    const laneMaterial = new THREE.MeshStandardMaterial({
      color: '#d2cda9',
      emissive: '#655f49',
      emissiveIntensity: 0.18,
      roughness: 0.9,
    });
    this.sharedMaterials.push(laneMaterial);
    const laneCount = this.level.laneCount ?? 3;
    for (let lane = 1; lane < laneCount; lane += 1) {
      const divider = new THREE.Group();
      for (let segment = 0; segment < 18; segment += 1) {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.025, 2.2),
          laneMaterial,
        );
        dash.position.set(
          ROAD_WIDTH / 2 - lane * ROAD_WIDTH / laneCount,
          0.025,
          segment * 9,
        );
        divider.add(dash);
      }
      this.scene.add(divider);
      this.laneMarkings.push(divider);
    }

    const rubbleMaterial = new THREE.MeshStandardMaterial({
      color: '#454a3d',
      roughness: 1,
    });
    const debrisMaterial = new THREE.MeshStandardMaterial({
      color: '#796647',
      roughness: 0.96,
    });
    this.sharedMaterials.push(rubbleMaterial, debrisMaterial);
    for (let index = 0; index < 38; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const z = 12 + (index * 137 % (ROAD_LENGTH - 30));
      const x = side * (ROAD_SURFACE_WIDTH / 2 + 2 + (index * 13 % 15));
      const width = 0.35 + (index % 4) * 0.16;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(width, 0),
        rubbleMaterial,
      );
      rock.position.set(x, width * 0.56, z);
      rock.rotation.set(index * 0.31, index * 0.77, index * 0.22);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);

      if (index % 5 === 0) {
        const barrier = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.65, 0.72),
          debrisMaterial,
        );
        barrier.position.set(
          side * (ROAD_SURFACE_WIDTH / 2 + 1.4 + (index % 3)),
          0.32,
          z - 2.2,
        );
        barrier.rotation.y = side * 0.08;
        barrier.castShadow = true;
        this.scene.add(barrier);
      }
    }
  }

  private loadTerrainTile(
    loader: GLTFLoader,
    modelUrl: string,
    type: 'road' | 'grass',
  ): void {
    void loader.loadAsync(modelUrl).then(
      ({ scene }) => {
        if (this.disposed) {
          disposeLoadedScene(scene);
          return;
        }

        try {
          const mesh = this.createTerrainTileInstances(scene, type);
          this.terrainTiles[type] = mesh;
          this.scene.add(mesh);
          this.roadTileStartZ = Number.NaN;
          this.grassTileStartZ = Number.NaN;
        } catch (error) {
          disposeLoadedScene(scene);
          console.error(`[SiegeThreeRenderer] Unable to prepare terrain tile "${modelUrl}".`, error);
        }
      },
      (error: unknown) => {
        if (this.disposed) return;
        console.error(`[SiegeThreeRenderer] Unable to load terrain tile "${modelUrl}".`, error);
      },
    );
  }

  private createTerrainTileInstances(
    source: THREE.Object3D,
    type: 'road' | 'grass',
  ): THREE.InstancedMesh {
    const sourceMeshes: THREE.Mesh[] = [];
    source.traverse((object) => {
      if (object instanceof THREE.Mesh) sourceMeshes.push(object);
    });
    if (sourceMeshes.length !== 1) {
      throw new RangeError(`Expected one mesh in the ${type} terrain tile; found ${sourceMeshes.length}.`);
    }

    source.updateMatrixWorld(true);
    const sourceMesh = sourceMeshes[0]!;
    const geometry = sourceMesh.geometry.clone();
    geometry.applyMatrix4(sourceMesh.matrixWorld);
    geometry.computeBoundingBox();
    const minimumY = geometry.boundingBox?.min.y;
    if (minimumY === undefined || !Number.isFinite(minimumY)) {
      geometry.dispose();
      throw new RangeError(`The ${type} terrain tile has invalid vertical bounds.`);
    }
    geometry.translate(0, -minimumY, 0);
    geometry.computeBoundingSphere();

    const count = type === 'road'
      ? TERRAIN_TILE_ROWS
      : GRASS_TILE_ROWS * GRASS_TILE_COLUMNS_PER_SIDE * 2;
    const instances = new THREE.InstancedMesh(geometry, sourceMesh.material, count);
    instances.name = `siege-${type}-terrain`;
    instances.receiveShadow = true;
    sourceMesh.geometry.dispose();
    return instances;
  }

  private updateTerrainTiles(tankZ: number): void {
    if (!this.terrainTiles.road && !this.terrainTiles.grass) return;

    const firstRoadTileZ =
      Math.floor((tankZ - TERRAIN_TILE_SIZE * 8) / TERRAIN_TILE_SIZE) *
      TERRAIN_TILE_SIZE;
    const tileTransform = new THREE.Object3D();
    const road = this.terrainTiles.road;
    if (road && firstRoadTileZ !== this.roadTileStartZ) {
      this.roadTileStartZ = firstRoadTileZ;
      const firstRoadTileCenterZ = firstRoadTileZ + TERRAIN_TILE_SIZE / 2;
      for (let row = 0; row < TERRAIN_TILE_ROWS; row += 1) {
        tileTransform.position.set(
          0,
          0,
          firstRoadTileCenterZ + row * TERRAIN_TILE_SIZE,
        );
        tileTransform.scale.set(ROAD_SURFACE_WIDTH / TERRAIN_TILE_SIZE, 1, 1);
        tileTransform.updateMatrix();
        road.setMatrixAt(row, tileTransform.matrix);
      }
      road.instanceMatrix.needsUpdate = true;
      road.computeBoundingSphere();
    }

    const grass = this.terrainTiles.grass;
    if (!grass) return;
    const firstGrassTileZ =
      Math.floor((tankZ - TERRAIN_TILE_SIZE * 8) / GRASS_TILE_SIZE) *
      GRASS_TILE_SIZE;
    if (firstGrassTileZ === this.grassTileStartZ) return;
    this.grassTileStartZ = firstGrassTileZ;
    const firstGrassTileCenterZ = firstGrassTileZ + GRASS_TILE_SIZE / 2;
    let instanceIndex = 0;
    for (let row = 0; row < GRASS_TILE_ROWS; row += 1) {
      const z = firstGrassTileCenterZ + row * GRASS_TILE_SIZE;
      for (const side of [-1, 1]) {
        for (let column = 0; column < GRASS_TILE_COLUMNS_PER_SIDE; column += 1) {
          const x = side * (
            ROAD_SURFACE_WIDTH / 2 +
            GRASS_TILE_SIZE / 2 +
            column * GRASS_TILE_SIZE
          );
          tileTransform.position.set(x, 0, z);
          tileTransform.scale.set(GRASS_TILE_SCALE, 1, GRASS_TILE_SCALE);
          tileTransform.updateMatrix();
          grass.setMatrixAt(instanceIndex, tileTransform.matrix);
          instanceIndex += 1;
        }
      }
    }
    grass.instanceMatrix.needsUpdate = true;
    grass.computeBoundingSphere();
  }

  private createRoadDetails(): THREE.Group {
    const details = new THREE.Group();
    const stripeMaterial = new THREE.MeshStandardMaterial({
      color: '#817c64',
      roughness: 1,
      transparent: true,
      opacity: 0.36,
    });
    this.sharedMaterials.push(stripeMaterial);
    for (let index = 0; index < 12; index += 1) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_SURFACE_WIDTH - 0.5, 0.012, 0.045),
        stripeMaterial,
      );
      stripe.position.set(0, 0.006, -index * 12);
      details.add(stripe);
    }
    return details;
  }

  private updateRoadDetails(tankZ: number): void {
    const cycle = 144;
    this.roadDetail.position.z = -Math.floor(-tankZ / cycle) * cycle;
  }

  private updateLaneMarkings(tankZ: number): void {
    const cycle = 162;
    const tile = Math.floor((tankZ + 90) / cycle) * cycle;
    for (const markings of this.laneMarkings) markings.position.z = tile;
  }

  private updateSectionProgress(
    frame: SiegeRenderFrame,
    scrollSpeed: number,
    gateCrossingDistance: number,
  ): void {
    if (frame.isEndless) {
      this.progressSectionIndex = frame.sectionIndex;
      this.currentSectionWallTravelPixels = 0;
      this.currentSectionHasWall = false;
      return;
    }

    if (this.progressSectionIndex !== frame.sectionIndex) {
      if (this.progressSectionIndex >= 0) {
        this.completedSectionProgressOffsets.set(
          this.progressSectionIndex,
          this.currentSectionHasWall
            ? this.currentSectionWallTravelPixels - GATE_HALF_HEIGHT
            : 0,
        );
      }
      this.progressSectionIndex = frame.sectionIndex;
      this.currentSectionWallTravelPixels = 0;
      this.currentSectionHasWall = false;
    }

    const sectionLength = frame.section.elements.length;
    this.currentSectionHasWall =
      this.currentSectionHasWall ||
      frame.phase === 'wall' ||
      (
        frame.phase === 'paused' &&
        frame.rowIndex >= sectionLength &&
        frame.hordeCount > 0
      );
    if (!this.currentSectionHasWall || sectionLength === 0) {
      this.currentSectionWallTravelPixels = 0;
      return;
    }

    const wallStartElapsedSeconds =
      sectionLength * frame.gateSpawnIntervalSeconds +
      (gateCrossingDistance - GATE_HALF_HEIGHT) / scrollSpeed;
    this.currentSectionWallTravelPixels = Math.max(
      0,
      frame.sectionElapsedSeconds - wallStartElapsedSeconds,
    ) * scrollSpeed;
  }

  private getTankProgress(
    frame: SiegeRenderFrame,
    gateSpacing: number,
    scrollSpeed: number,
    gateCrossingDistance: number,
  ): number {
    if (frame.isEndless) {
      const startProgress =
        (frame.endlessStartElapsedSeconds ?? 0) * scrollSpeed;
      const sectionDistance =
        frame.section.elements.length * gateSpacing + gateCrossingDistance;
      return startProgress + Math.max(
        0,
        Math.min(sectionDistance, frame.sectionElapsedSeconds * scrollSpeed),
      );
    }

    let sectionStartProgress = 0;
    for (let index = 0; index < frame.sectionIndex; index += 1) {
      const section = this.level.sections[index];
      if (section && section.elements.length > 0) {
        sectionStartProgress +=
          section.elements.length * gateSpacing +
          gateCrossingDistance +
          (this.completedSectionProgressOffsets.get(index) ?? 0);
      }
    }

    const sectionLength = frame.section.elements.length;
    const sectionDistance = sectionLength > 0
      ? sectionLength * gateSpacing + gateCrossingDistance
      : 0;
    const sectionProgress = this.currentSectionHasWall
      ? Math.max(0, sectionDistance - GATE_HALF_HEIGHT) +
        this.currentSectionWallTravelPixels
      : Math.max(
          0,
          Math.min(
            sectionDistance,
            frame.sectionElapsedSeconds * scrollSpeed,
          ),
        );
    return sectionStartProgress + sectionProgress;
  }

  private createGateGroups(): void {
    for (const section of this.level.sections) {
      const sectionGroups: THREE.Group[] = [];
      for (const element of section.elements) {
        sectionGroups.push(this.createGateGroup(element));
      }
      this.sectionGateGroups.push(sectionGroups);
    }
  }

  private createGateGroup(element: SiegeElement): THREE.Group {
    const group = new THREE.Group();
    if (element.type === 'gateRow') {
      element.gates.forEach((gate, gateIndex) => {
        this.addGate(group, gate, gateIndex);
      });
      const laneCount = this.level.laneCount ?? 3;
      for (const boundary of getSiegeGatePostBoundaries(element.gates, laneCount)) {
        const post = createSiegeGatePost();
        post.group.position.x =
          ROAD_WIDTH / 2 - (ROAD_WIDTH / laneCount) * boundary;
        group.add(post.group);
        this.gatePosts.set(post.group, post);
      }
    } else {
      this.addHazard(group, element);
    }
    this.scene.add(group);
    return group;
  }

  private replaceEndlessGateGroups(
    section: SiegeSection,
    frame: SiegeRenderFrame,
  ): void {
    const activeRows = new Set(
      frame.gateEffects
        .filter((effect) => effect.sectionIndex === this.endlessGateSectionIndex)
        .map((effect) => effect.rowIndex),
    );
    for (const [rowIndex, group] of (this.sectionGateGroups[0] ?? []).entries()) {
      if (activeRows.has(rowIndex) && group.visible) {
        const visuals = [...group.children]
          .filter((child): child is THREE.Group => child instanceof THREE.Group)
          .map((child) => this.gateVisuals.get(child))
          .filter((visual): visual is SiegeGateVisual => visual !== undefined);
        if (visuals.length > 0) {
          this.transitioningGateRows.push({ group, visuals });
          continue;
        }
      }
      this.disposeGateGroup(group);
    }
    this.sectionGateGroups[0] = section.elements.map((element) =>
      this.createGateGroup(element));
  }

  private updateTransitioningGateRows(
    frame: SiegeRenderFrame,
    deltaSeconds: number,
  ): void {
    for (let index = this.transitioningGateRows.length - 1; index >= 0; index -= 1) {
      const row = this.transitioningGateRows[index]!;
      for (const visual of row.visuals) {
        if (!visual.finished) {
          visual.update(
            deltaSeconds,
            frame.elapsedSeconds,
            0,
            false,
            this.reducedMotion,
          );
        }
      }
      if (row.visuals.every((visual) => visual.finished)) {
        this.disposeGateGroup(row.group);
        this.transitioningGateRows.splice(index, 1);
      }
    }
  }

  private disposeGateGroup(group: THREE.Group): void {
    for (const child of [...group.children]) {
      if (!(child instanceof THREE.Group)) continue;
      const visual = this.gateVisuals.get(child);
      if (visual) {
        this.gateVisuals.delete(child);
        visual.dispose();
      }
      this.gatePosts.delete(child);
    }
    const materials = new Set<THREE.Material>();
    const labels: SpriteLabel[] = [];
    group.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        object.geometry.dispose();
        const meshMaterials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        for (const material of meshMaterials) materials.add(material);
      } else if (object instanceof THREE.Sprite) {
        const label = this.sprites.find(({ sprite }) => sprite === object);
        if (label) labels.push(label);
      }
    });
    this.scene.remove(group);
    for (const material of materials) {
      const index = this.sharedMaterials.indexOf(material);
      if (index >= 0) this.sharedMaterials.splice(index, 1);
      material.dispose();
    }
    for (const label of labels) {
      const index = this.sprites.indexOf(label);
      if (index >= 0) this.sprites.splice(index, 1);
      this.labelMaterials.delete(label.material);
      label.texture.dispose();
      label.material.dispose();
    }
  }

  private addGate(parent: THREE.Group, gate: SiegeGate, gateIndex: number): void {
    const laneCount = this.level.laneCount ?? 3;
    const bounds = getSiegeGateBounds(ROAD_WIDTH, laneCount, gate);
    const type = gate.mystery
      ? 'neutral'
      : getSiegeGateVisualType(gate.op, gate.value);
    const visual = new SiegeGateVisual({
      type,
      text: formatSiegeGateLabel(gate),
      color: gate.mystery
        ? getSiegeGateVisualColor('neutral')
        : gate.color ??
          this.level.gateColors?.[gate.op] ??
          getSiegeGateVisualColor(type),
      tier: gate.mystery ? 1 : getSiegeGateVisualTier(gate.op, gate.value),
      width: Math.max(1.2, bounds.width - 0.18),
      height: 2.4,
      delay: gateIndex * 0.12,
      phase: gateIndex * 0.31,
    }, gateIndex);
    visual.group.userData.gateLane = gate.lane;
    visual.group.userData.gateSpan = gate.span ?? 1;
    visual.group.position.x = ROAD_WIDTH / 2 - bounds.center;
    parent.add(visual.group);
    this.gateVisuals.set(visual.group, visual);
  }

  private addHazard(parent: THREE.Group, hazard: Extract<SiegeElement, { type: 'hazard' }>): void {
    const laneCount = this.level.laneCount ?? 3;
    const bounds = getSiegeGateBounds(ROAD_WIDTH, laneCount, hazard);
    const x = 0;
    const color = hazard.kind === 'fuel_drum'
      ? '#f5ad43'
      : hazard.kind === 'toxic_puddle'
        ? '#96d84c'
        : '#f2605a';
    const colorMaterial = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.76,
    });
    this.sharedMaterials.push(colorMaterial);
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.7, bounds.width - 0.25), 0.16, 0.9),
      colorMaterial,
    );
    strip.position.set(x, 0.12, 0);
    strip.castShadow = true;
    parent.add(strip);

    if (hazard.kind === 'fuel_drum') {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.15, 12),
        colorMaterial,
      );
      drum.position.set(x, 0.68, 0);
      drum.rotation.z = Math.PI / 2;
      drum.castShadow = true;
      parent.add(drum);
    } else {
      const label = hazard.kind === 'toxic_puddle'
        ? `TOXIC -${hazard.value}/s`
        : `WIRE -${hazard.value}`;
      const sprite = makeLabel(label, '#fff5e4');
      sprite.sprite.position.set(x, 1.5, 0.25);
      sprite.sprite.scale.set(Math.min(4, bounds.width * 0.88), 1, 1);
      parent.add(sprite.sprite);
      this.sprites.push(sprite);
      this.labelMaterials.add(sprite.material);
    }
  }

  private createTankFallback(): void {
    const tank = new THREE.Group();
    const hullMaterial = new THREE.MeshStandardMaterial({
      color: '#637652',
      roughness: 0.82,
      metalness: 0.2,
    });
    const trackMaterial = new THREE.MeshStandardMaterial({
      color: '#252a26',
      roughness: 0.98,
    });
    const barrelMaterial = new THREE.MeshStandardMaterial({
      color: '#3e4839',
      roughness: 0.7,
      metalness: 0.3,
    });
    this.sharedMaterials.push(hullMaterial, trackMaterial, barrelMaterial);
    const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 1.45), hullMaterial);
    hull.position.y = 0.58;
    hull.castShadow = true;
    tank.add(hull);
    const track = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 1.7), trackMaterial);
    track.position.y = 0.28;
    track.castShadow = true;
    tank.add(track);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.92), hullMaterial);
    turret.position.set(0, 1.06, -0.08);
    turret.castShadow = true;
    tank.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 1.15, 8), barrelMaterial);
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(0, 1.08, 0.83);
    tank.add(barrel);
    this.tankGroup.add(tank);
    this.tanks.push(tank);
    this.scene.add(this.tankGroup);
  }

  private replaceFallbackTanks(): void {
    const fallbackTanks = [...this.tanks];
    this.tanks.length = 0;
    for (const fallback of fallbackTanks) {
      this.tankGroup.remove(fallback);
      fallback.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) this.sharedMaterials.push(material);
      });
    }
    const tank = new THREE.Group();
    this.tankModel!.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      object.geometry.userData.loadedTankAsset = true;
      object.castShadow = true;
      object.receiveShadow = true;
    });
    tank.add(this.tankModel!);
    this.tankGroup.add(tank);
    this.tanks.push(tank);
  }

  private createBulletPool(): void {
    const material = new THREE.MeshStandardMaterial({
      color: '#fff2a1',
      emissive: '#ffb24c',
      emissiveIntensity: 2.8,
      roughness: 0.24,
    });
    this.sharedMaterials.push(material);
    for (let index = 0; index < MAX_RENDERED_BULLETS; index += 1) {
      const bullet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), material);
      bullet.visible = false;
      this.bulletGroup.add(bullet);
      this.bullets.push(bullet);
    }
    this.scene.add(this.bulletGroup);
  }

  private createGateEffects(): void {
    for (let index = 0; index < MAX_GATE_EFFECTS; index += 1) {
      const group = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({
        color: '#55f4bd',
        emissive: '#55f4bd',
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.75,
      });
      this.sharedMaterials.push(material);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.055, 6, 32), material);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);
      group.visible = false;
      this.effectGroup.add(group);
      this.gateEffects.push(group);
      this.gateEffectRings.push(ring);
    }
    this.scene.add(this.effectGroup);
  }

  private resolveGateChoices(frame: SiegeRenderFrame): void {
    const activeKeys = new Set<string>();
    for (const effect of frame.gateEffects) {
      const effectKey = [
        effect.sectionIndex,
        effect.rowIndex,
        effect.gateIndex,
      ].join(':');
      activeKeys.add(effectKey);
      if (this.resolvedGateChoiceKeys.has(effectKey)) continue;

      const sectionGroups = frame.isEndless
        ? this.sectionGateGroups[0]
        : this.sectionGateGroups[effect.sectionIndex];
      const rowGroup = sectionGroups?.[effect.rowIndex];
      if (!rowGroup) continue;
      const selectedGateRoot = rowGroup.children.find((child) =>
        child instanceof THREE.Group &&
        child.userData.gateIndex === effect.gateIndex,
      );
      if (!(selectedGateRoot instanceof THREE.Group)) continue;
      const selectedVisual = this.gateVisuals.get(selectedGateRoot);
      if (selectedVisual && effect.revealLabel) {
        selectedVisual.revealLabel(effect.revealLabel);
      }
      for (const child of rowGroup.children) {
        if (!(child instanceof THREE.Group)) continue;
        const visual = this.gateVisuals.get(child);
        if (!visual) continue;
        if (child === selectedGateRoot) visual.collect();
        else visual.reject();
      }
      this.resolvedGateChoiceKeys.add(effectKey);
    }
    for (const key of this.resolvedGateChoiceKeys) {
      if (!activeKeys.has(key)) this.resolvedGateChoiceKeys.delete(key);
    }
  }

  private updateGates(
    frame: SiegeRenderFrame,
    gateSpacing: number,
    gateCrossingDistance: number,
    tankZ: number,
    toWorldX: (x: number) => number,
    deltaSeconds: number,
  ): void {
    const scrollSpeed = getSiegeGateScrollSpeed(
      frame.height,
      frame.gateScrollSpeedPerViewport,
    );
    if (frame.isEndless) {
      if (this.endlessGateSectionIndex !== frame.sectionIndex) {
        this.replaceEndlessGateGroups(frame.section, frame);
        this.endlessGateSectionIndex = frame.sectionIndex;
      }
      const groups = this.sectionGateGroups[0] ?? [];
      const queueRange = getSiegeGateQueueRange(
        frame.rowIndex,
        frame.section.elements.length,
      );
      const trailingDistance = frame.height * GATE_TRAILING_VIEWPORTS;
      const previewDistance = GATE_PREVIEW_DISTANCE +
        scrollSpeed * SIEGE_GATE_SPAWN_DURATION_SECONDS +
        gateCrossingDistance +
        gateSpacing * SIEGE_GATE_QUEUE_SIZE;
      const sectionStartProgress =
        (frame.endlessStartElapsedSeconds ?? 0) *
        getSiegeGateScrollSpeed(frame.height, frame.gateScrollSpeedPerViewport);
      for (let index = 0; index < frame.section.elements.length; index += 1) {
        const element = frame.section.elements[index];
        const group = groups[index];
        if (!element || !group) continue;

        const isQueued = index < queueRange.endIndex;
        const gateProgress =
          sectionStartProgress + (index + 1) * gateSpacing + gateCrossingDistance;
        const gateZ = gateProgress * FORWARD_UNITS_PER_PIXEL;
        const gateDistance = gateZ - tankZ;
        group.visible =
          isQueued &&
          gateDistance >= -trailingDistance &&
          gateDistance <= previewDistance;
        if (!group.visible) continue;

        if (element.type === 'hazard') {
          const bounds = getSiegeGateBounds(frame.width, frame.laneCount, element);
          group.position.set(toWorldX(bounds.center), 0, gateZ);
        } else {
          group.position.set(0, 0, gateZ);
          this.updateGateVisuals(group, element.gates, frame, gateDistance, deltaSeconds);
        }
      }
      return;
    }

    let sectionStartProgress = 0;
    for (let sectionIndex = 0; sectionIndex < this.level.sections.length; sectionIndex += 1) {
      const section = this.level.sections[sectionIndex];
      const groups = this.sectionGateGroups[sectionIndex];
      if (!section || !groups) continue;
      const queueRange = getSiegeGateQueueRange(
        sectionIndex === frame.sectionIndex ? frame.rowIndex : 0,
        sectionIndex === frame.sectionIndex ? section.elements.length : 0,
      );
      const trailingDistance = frame.height * GATE_TRAILING_VIEWPORTS;
      const previewDistance = GATE_PREVIEW_DISTANCE +
        scrollSpeed * SIEGE_GATE_SPAWN_DURATION_SECONDS +
        gateCrossingDistance +
        gateSpacing * SIEGE_GATE_QUEUE_SIZE;

      for (let index = 0; index < section.elements.length; index += 1) {
        const element = section.elements[index];
        const group = groups[index];
        if (!element || !group) continue;

        const isInQueue = sectionIndex < frame.sectionIndex ||
          (
            sectionIndex === frame.sectionIndex &&
            index < queueRange.endIndex
          );
        const gateProgress =
          sectionStartProgress + (index + 1) * gateSpacing + gateCrossingDistance;
        const gateZ = gateProgress * FORWARD_UNITS_PER_PIXEL;
        const gateDistance = gateZ - tankZ;
        group.visible =
          isInQueue &&
          gateDistance >= -trailingDistance &&
          gateDistance <= previewDistance;
        if (!group.visible) continue;

        if (element.type === 'hazard') {
          const bounds = getSiegeGateBounds(frame.width, frame.laneCount, element);
          group.position.set(toWorldX(bounds.center), 0, gateZ);
        } else {
          group.position.set(0, 0, gateZ);
          this.updateGateVisuals(group, element.gates, frame, gateDistance, deltaSeconds);
        }
      }

      if (section.elements.length > 0) {
        const sectionOffset = sectionIndex < frame.sectionIndex
          ? this.completedSectionProgressOffsets.get(sectionIndex) ?? 0
          : sectionIndex === frame.sectionIndex && this.currentSectionHasWall
            ? this.currentSectionWallTravelPixels - GATE_HALF_HEIGHT
            : 0;
        sectionStartProgress +=
          section.elements.length * gateSpacing +
          gateCrossingDistance +
          sectionOffset;
      }
    }
  }

  private updateTanks(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    const tank = this.tanks[0];
    if (!tank) return;
    tank.visible = frame.troops > 0;
    if (!tank.visible) return;

    tank.position.set(
      toWorldX(frame.playerX),
      0,
      toWorldZ(frame.playerY + PLAYER_VISUAL_REAR_OFFSET_PIXELS),
    );
    if (isSiegeHordeVisible(frame) && frame.hordeCount > 0) {
      const dx = toWorldX(frame.hordeX) - tank.position.x;
      const dz = toWorldZ(frame.hordeY) - tank.position.z;
      tank.rotation.y = Math.atan2(dx, dz);
    } else {
      tank.rotation.y = 0;
    }
  }

  private updateHorde(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
    deltaSeconds: number,
  ): void {
    const hordeVisible = isSiegeHordeVisible(frame);
    this.hordeGroup.visible = hordeVisible;
    const activeVisuals = new Set(
      hordeVisible ? frame.zombies : [],
    );
    for (const [visual, model] of this.zombieModels) {
      if (activeVisuals.has(visual)) continue;
      this.hordeGroup.remove(model.group);
      this.zombieModels.delete(visual);
    }

    const playerX = toWorldX(frame.playerX);
    const playerZ = toWorldZ(frame.playerY);
    for (const visual of activeVisuals) {
      let model = this.zombieModels.get(visual);
      if (!model) {
        model = createZombie(visual.visualType);
        model.group.scale.setScalar(FORWARD_UNITS_PER_PIXEL);
        this.zombieModels.set(visual, model);
        this.hordeGroup.add(model.group);
      }

      const simulationX = frame.hordeX + visual.offsetX;
      const simulationY = frame.hordeY + visual.offsetY;
      const worldX = toWorldX(simulationX);
      const worldZ = toWorldZ(simulationY);
      const previousPosition = model.lastSimulationPosition;
      const speed = visual.deathElapsed === null && previousPosition && deltaSeconds > 0
        ? Math.hypot(
            simulationX - previousPosition.x,
            simulationY - previousPosition.y,
          ) / deltaSeconds
        : 0;
      model.lastSimulationPosition = { x: simulationX, y: simulationY };

      const spawnProgress = Math.min(
        1,
        visual.spawnElapsed / SIEGE_ZOMBIE_SPAWN_DURATION_SECONDS,
      );
      const easedSpawnProgress = 1 - (1 - spawnProgress) ** 3;
      model.group.visible = true;
      model.group.position.set(worldX, -0.65 * (1 - easedSpawnProgress), worldZ);
      model.group.rotation.y = Math.atan2(playerX - worldX, playerZ - worldZ);
      model.group.scale.setScalar(
        FORWARD_UNITS_PER_PIXEL * (0.12 + easedSpawnProgress * 0.88),
      );
      const death = visual.deathElapsed === null
        ? 0
        : Math.min(
            1,
            visual.deathElapsed / SIEGE_ZOMBIE_DEATH_DURATION_SECONDS,
          );
      updateZombie(model, {
        dt: deltaSeconds,
        speed,
        death,
      }, frame.elapsedSeconds);
    }
  }

  private updateBullets(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    for (let index = 0; index < this.bullets.length; index += 1) {
      const mesh = this.bullets[index];
      const bullet = frame.bullets[index];
      if (!mesh) continue;
      mesh.visible = isSiegeHordeVisible(frame) && Boolean(bullet);
      if (!bullet) continue;
      mesh.position.set(
        toWorldX(bullet.x - bullet.formationOffsetX),
        0.72,
        toWorldZ(
          bullet.y -
          bullet.formationOffsetY +
          PLAYER_VISUAL_REAR_OFFSET_PIXELS,
        ),
      );
    }
  }

  private updateEffects(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    for (let index = 0; index < this.gateEffects.length; index += 1) {
      const group = this.gateEffects[index];
      const effect = frame.gateEffects[index];
      if (!group || !effect) {
        if (group) group.visible = false;
        continue;
      }
      const progress = Math.min(1, effect.elapsedSeconds / 0.85);
      group.visible = true;
      group.position.set(toWorldX(effect.x), 0, toWorldZ(effect.y));
      const ring = this.gateEffectRings[index];
      if (ring) ring.scale.setScalar(1 + progress * 2.4);
      const material = ring?.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.opacity = 0.75 * (1 - progress);
        material.color.set(effect.troopChange >= 0 ? '#55f4bd' : '#ff6477');
        material.emissive.set(effect.troopChange >= 0 ? '#55f4bd' : '#ff6477');
      }
    }
  }

  private updateLabels(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    if (this.shownHorde !== frame.hordeCount) {
      this.shownHorde = frame.hordeCount;
      updateLabel(this.hordeLabel, formatSiegeCount(frame.hordeCount), '#ffad9d');
    }
    this.hordeLabel.sprite.position.set(toWorldX(frame.hordeX), 3.8, toWorldZ(frame.hordeY));
    this.hordeLabel.sprite.scale.set(2.5, 0.78, 1);
    this.hordeLabel.sprite.visible =
      isSiegeHordeVisible(frame) && frame.hordeCount > 0;
  }
}
