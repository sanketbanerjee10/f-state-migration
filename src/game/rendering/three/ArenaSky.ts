import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { GameMode } from '../../core/GameState';

export type ArenaSkyVariant = 'survival' | 'campaign' | 'siege';

const CLOUD_RING_RADIUS = 850;
const CLOUD_WIDTH = 200;
const CLOUD_HEIGHT = 25;
const SIEGE_OUTER_CLOUD_COUNT = 16;
const SIEGE_CENTER_CLOUD_X = [-120, 0, 0, 120] as const;
const CLOUD_ASSETS: Readonly<Record<ArenaSkyVariant, readonly string[]>> = {
  survival: ['cloud-set-01.glb', 'cumulus-cloud-set.glb'],
  campaign: ['autumn-cloud-set.glb'],
  siege: ['arctic-cloud-set.glb'],
};

export interface ArenaSkyCloudPlacement {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly scale: number;
  readonly parallaxSpeed: number;
}

interface MovingCloud {
  readonly object: THREE.Object3D;
  readonly modelOffset: THREE.Vector3;
  readonly baseScale: THREE.Vector3;
  parallaxSpeed: number;
}

export function getArenaSkyCloudPlacements(
  mode: ArenaSkyVariant,
  setIndex: number,
  seed = 0,
): readonly ArenaSkyCloudPlacement[] {
  const count = mode === 'siege'
    ? SIEGE_OUTER_CLOUD_COUNT + SIEGE_CENTER_CLOUD_X.length
    : 4;
  const random = mode === 'siege'
    ? createSeededRandom(seed + setIndex * 0x9e3779b9)
    : null;
  return Array.from({ length: count }, (_, index) => {
    const isCenterCloud = mode === 'siege' && index >= SIEGE_OUTER_CLOUD_COUNT;
    const cloudIndex = isCenterCloud ? index - SIEGE_OUTER_CLOUD_COUNT : index;
    const angle = ((cloudIndex + setIndex * 0.5 + (random?.() ?? 0)) / (
      mode === 'siege' ? SIEGE_OUTER_CLOUD_COUNT : count
    )) * Math.PI * 2;
    const radius = random
      ? CLOUD_RING_RADIUS - 200 + random() * 1040
      : CLOUD_RING_RADIUS - 200 + ((index * 79 + setIndex * 47) % 8) * 130;
    const z = isCenterCloud
      ? 300 + cloudIndex * 230 + (random?.() ?? 0) * 100
      : Math.cos(angle) * radius;
    const angledX = isCenterCloud
      ? SIEGE_CENTER_CLOUD_X[cloudIndex]!
      : Math.sin(angle) * radius;
    const side = Math.abs(angledX) < 0.001
      ? (index % 2 === 0 ? -1 : 1)
      : Math.sign(angledX);
    const x = isCenterCloud
      ? angledX
      : Math.abs(angledX) < radius * 0.58
        ? side * radius * 0.58
        : angledX;
    return {
      x,
      y: CLOUD_HEIGHT + (random ? random() * 135 : (index % 3) * 45),
      z,
      scale: random ? 0.78 + random() * 0.42 : 0.85 + (index % 3) * 0.14,
      parallaxSpeed: random ? 0.65 + random() * 0.75 : 0.65 + (index % 5) * 0.15,
    };
  });
}

export function getArenaSkyCloudRespawnZ(
  cloudZ: number,
  randomValue: number,
): number | null {
  if (cloudZ >= -CLOUD_RING_RADIUS) return null;
  return CLOUD_RING_RADIUS + randomValue * CLOUD_RING_RADIUS;
}

export function getArenaSkyCloudParallaxOffset(
  cameraDeltaZ: number,
  parallaxSpeed: number,
): number {
  return -cameraDeltaZ * parallaxSpeed;
}

export function getArenaSkyVariant(gameMode: GameMode): 'survival' | 'campaign' {
  return gameMode === 'level' ? 'campaign' : 'survival';
}

export class ArenaSky {
  private readonly root = new THREE.Group();
  private readonly cloudRoot = new THREE.Group();
  private readonly gradient = createSkyGradient();
  private readonly models = new Set<THREE.Object3D>();
  private readonly movingClouds: MovingCloud[] = [];
  private previousCameraZ: number | null = null;
  private mode: ArenaSkyVariant | null = null;
  private placementSeed = 0;
  private random = Math.random;
  private loadToken = 0;
  private disposed = false;

  constructor(
    private readonly scene: THREE.Scene,
    private readonly loader: GLTFLoader,
  ) {
    this.root.name = 'arena-sky';
    this.cloudRoot.name = 'arena-sky-clouds';
    this.root.add(this.gradient, this.cloudRoot);
    this.scene.add(this.root);
  }

  setMode(mode: ArenaSkyVariant): void {
    if (this.disposed || this.mode === mode) return;
    this.mode = mode;
    const isSiege = mode === 'siege';
    this.gradient.material.uniforms.horizonColor.value.set(
      isSiege ? '#a9d6e8' : '#738c96',
    );
    this.gradient.material.uniforms.zenithColor.value.set(
      isSiege ? '#5fa9d4' : '#263d49',
    );
    this.placementSeed = Math.random() * 0x100000000;
    this.random = createSeededRandom(this.placementSeed);
    const loadToken = ++this.loadToken;
    this.clearModels();

    for (const [index, fileName] of CLOUD_ASSETS[mode].entries()) {
      this.loadModel(fileName, loadToken, (model) => (
        this.addClouds(model, index, this.placementSeed)
      ));
    }
  }

  followCamera(camera: THREE.Camera, deltaSeconds = 0): void {
    this.root.position.copy(camera.position);
    if (this.mode !== 'siege' || !Number.isFinite(deltaSeconds) || deltaSeconds <= 0) {
      this.previousCameraZ = camera.position.z;
      return;
    }

    const cameraDeltaZ = this.previousCameraZ === null
      ? 0
      : camera.position.z - this.previousCameraZ;
    this.previousCameraZ = camera.position.z;
    const boundedDeltaZ = Math.max(-100, Math.min(100, cameraDeltaZ));
    for (const cloud of this.movingClouds) {
      cloud.object.position.z += getArenaSkyCloudParallaxOffset(
        boundedDeltaZ,
        cloud.parallaxSpeed,
      );
      const respawnZ = cloud.object.position.z < -CLOUD_RING_RADIUS
        ? getArenaSkyCloudRespawnZ(cloud.object.position.z, this.random())
        : null;
      if (respawnZ !== null) {
        const x = (this.random() * 2 - 1) * CLOUD_RING_RADIUS * 1.8;
        cloud.object.position.set(
          x + cloud.modelOffset.x,
          CLOUD_HEIGHT + this.random() * 135 + cloud.modelOffset.y,
          respawnZ + cloud.modelOffset.z,
        );
        cloud.object.rotation.y = Math.atan2(x, respawnZ);
        cloud.object.scale.copy(cloud.baseScale).multiplyScalar(0.78 + this.random() * 0.42);
        cloud.parallaxSpeed = 0.65 + this.random() * 0.75;
      }
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loadToken += 1;
    this.clearModels();
    this.movingClouds.length = 0;
    this.root.removeFromParent();
    this.gradient.geometry.dispose();
    this.gradient.material.dispose();
  }

  private loadModel(
    fileName: string,
    loadToken: number,
    prepare: (model: THREE.Object3D) => void,
  ): void {
    const url = `${import.meta.env.BASE_URL}models/sky/${fileName}`;
    void this.loader.loadAsync(url).then(
      ({ scene: model }) => {
        if (this.disposed || loadToken !== this.loadToken) {
          disposeSkyModel(model);
          return;
        }

        try {
          prepare(model);
          this.models.add(model);
        } catch (error) {
          disposeSkyModel(model);
          console.error(`[ArenaSky] Unable to prepare sky model "${url}".`, error);
        }
      },
      (error: unknown) => {
        if (!this.disposed && loadToken === this.loadToken) {
          console.error(`[ArenaSky] Unable to load sky model "${url}".`, error);
        }
      },
    );
  }

  private addClouds(model: THREE.Object3D, setIndex: number, seed: number): void {
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const largestDimension = Math.max(size.x, size.z);
    if (!Number.isFinite(largestDimension) || largestDimension <= 0) {
      throw new RangeError('Cloud set must have non-zero, finite horizontal bounds.');
    }

    const scale = CLOUD_WIDTH / largestDimension;
    const center = bounds.getCenter(new THREE.Vector3());
    model.scale.setScalar(scale);
    model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);
    const modelOffset = model.position.clone();
    setSkyMaterialProperties(model);

    for (const placement of getArenaSkyCloudPlacements(this.mode ?? 'siege', setIndex, seed)) {
      const cloud = model.clone(true);
      cloud.position.set(
        placement.x + modelOffset.x,
        placement.y + modelOffset.y,
        placement.z + modelOffset.z,
      );
      cloud.scale.multiplyScalar(placement.scale);
      cloud.rotation.y = Math.atan2(placement.x, placement.z);
      this.cloudRoot.add(cloud);
      if (this.mode === 'siege') {
        this.movingClouds.push({
          object: cloud,
          modelOffset,
          baseScale: cloud.scale.clone(),
          parallaxSpeed: placement.parallaxSpeed,
        });
      }
    }
  }

  private clearModels(): void {
    this.cloudRoot.clear();
    this.movingClouds.length = 0;
    for (const model of this.models) disposeSkyModel(model);
    this.models.clear();
  }
}

function createSeededRandom(seed: number): () => number {
  let state = Math.floor(seed) >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function createSkyGradient(): THREE.Mesh<
  THREE.SphereGeometry,
  THREE.ShaderMaterial
> {
  const material = new THREE.ShaderMaterial({
    uniforms: {
      horizonColor: { value: new THREE.Color('#738c96') },
      zenithColor: { value: new THREE.Color('#263d49') },
    },
    vertexShader: `
      varying float vSkyHeight;
      void main() {
        vSkyHeight = normalize(position).y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 horizonColor;
      uniform vec3 zenithColor;
      varying float vSkyHeight;
      void main() {
        float gradient = smoothstep(-0.45, 0.35, vSkyHeight);
        gl_FragColor = vec4(mix(horizonColor, zenithColor, gradient), 1.0);
        #include <colorspace_fragment>
      }
    `,
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
    fog: false,
    toneMapped: false,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(2500, 32, 24), material);
  sky.name = 'arena-sky-gradient';
  sky.frustumCulled = false;
  sky.renderOrder = -2;
  return sky;
}

function setSkyMaterialProperties(object: THREE.Object3D): void {
  object.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    const materials = Array.isArray(child.material)
      ? child.material
      : [child.material];
    const skyMaterials = materials.map((material) => {
      const clone = material.clone();
      clone.side = THREE.FrontSide;
      clone.depthWrite = false;
      clone.fog = false;
      return clone;
    });
    child.material = Array.isArray(child.material) ? skyMaterials : skyMaterials[0]!;
  });
}

function disposeSkyModel(model: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  model.traverse((object) => {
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
