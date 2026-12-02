import * as THREE from 'three';
import type { ArenaPropState, ArenaPropType } from './arenaPropTypes';
import type { IndustrialGroundTileType } from '../../../arena/IndustrialArenaGroundTiles';

export const INDUSTRIAL_GROUND_TILE_HEIGHT = 8;

export function getIndustrialArenaVisualDimensions(
  width: number,
  depth: number,
  height: number,
  minimumLargestDimension: number,
): { readonly width: number; readonly depth: number; readonly height: number } {
  for (const [name, value] of [
    ['width', width],
    ['depth', depth],
    ['height', height],
    ['minimum largest dimension', minimumLargestDimension],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Industrial asset ${name} must be a positive finite number.`);
    }
  }

  const size = Math.max(width, depth, height, minimumLargestDimension);
  return { width: size, depth: size, height: size };
}

export interface IndustrialArenaAssetSpec {
  readonly fileName: string;
  readonly rotationY?: number;
  readonly height?: number;
}

export interface IndustrialArenaModelVisual {
  setState(state: ArenaPropState): void;
  dispose(): void;
}

const INDUSTRIAL_ASSETS: Readonly<Record<string, IndustrialArenaAssetSpec>> = {
  'industrialCrate': { fileName: 'cement-bag-pallet.glb' },
  'barricade': { fileName: 'heras-fence-panel.glb', height: 36 },
  'movingWall': { fileName: 'site-jersey-barrier.glb', rotationY: Math.PI / 2 },
  'oilBarrel': { fileName: 'rsa-oil-drum.glb' },
  'electricGenerator': { fileName: 'site-generator.glb', height: 30 },
  'gasCylinder': { fileName: 'fuel-tank.glb' },
  'pole': { fileName: 'utility-pole-01.glb', height: 84 },
  'rubble': { fileName: 'site-rubble-pile.glb' },
  'concreteChunks': { fileName: 'concrete-chunks.glb' },
};

const INDUSTRIAL_GROUND_TILE_ASSETS: Readonly<
  Record<IndustrialGroundTileType | 'puddle', IndustrialArenaAssetSpec>
> = {
  concreteSlab: {
    fileName: 'concrete-slab-tile.glb',
  },
  gravel: {
    fileName: 'gravel-hardcore-tile.glb',
  },
  haulRoadCorner: {
    fileName: 'haul-road-corner-tile.glb',
  },
  haulRoadPlate: {
    fileName: 'haul-road-plate-tile.glb',
  },
  haulRoadStraight: {
    fileName: 'haul-road-straight-tile.glb',
  },
  haulRoadT: {
    fileName: 'haul-road-t-tile.glb',
  },
  mud: {
    fileName: 'mud-site-tile.glb',
  },
  puddle: {
    fileName: 'puddle-decal.glb',
  },
};

export function getIndustrialGroundTileAsset(
  type: IndustrialGroundTileType | 'puddle',
): IndustrialArenaAssetSpec {
  return INDUSTRIAL_GROUND_TILE_ASSETS[type];
}

export function getIndustrialArenaAsset(
  type: ArenaPropType | 'pole' | 'rubble' | 'concreteChunks',
  id: string,
): IndustrialArenaAssetSpec | undefined {
  if (type === 'wall') {
    const obstacleIndex = Number(id.split(':').pop());
    const fileNames = [
      'site-storage-container.glb',
      'site-skip.glb',
      'fuel-tank.glb',
    ];
    const index = Number.isInteger(obstacleIndex) && obstacleIndex >= 0
      ? obstacleIndex
      : 0;
    return { fileName: fileNames[index % fileNames.length]! };
  }

  return INDUSTRIAL_ASSETS[type];
}

export function fitIndustrialGroundTile(
  source: THREE.Object3D,
  width: number,
  depth: number,
  rotationY = 0,
  maximumHeight = INDUSTRIAL_GROUND_TILE_HEIGHT,
): THREE.Group {
  for (const [name, value] of [
    ['width', width],
    ['depth', depth],
    ['maximum height', maximumHeight],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Industrial ground tile ${name} must be a positive finite number.`);
    }
  }

  const orientedModel = source.clone(true);
  orientedModel.rotation.y += rotationY;
  orientedModel.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(orientedModel);
  const size = bounds.getSize(new THREE.Vector3());
  if (
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.z) ||
    size.x <= 0 ||
    size.z <= 0 ||
    !Number.isFinite(size.y)
  ) {
    throw new RangeError('Industrial ground tile must have non-zero, finite horizontal bounds.');
  }

  const scaleX = width / size.x;
  const scaleZ = depth / size.z;
  const scaleY = size.y > 0
    ? Math.min(Math.max(scaleX, scaleZ), maximumHeight / size.y)
    : 1;
  const center = bounds.getCenter(new THREE.Vector3());
  const model = new THREE.Group();
  model.name = 'industrial-ground-tile';
  model.add(orientedModel);
  model.scale.set(scaleX, scaleY, scaleZ);
  model.position.set(
    -center.x * scaleX,
    -bounds.min.y * scaleY,
    -center.z * scaleZ,
  );
  model.traverse((object) => {
    if (object instanceof THREE.Mesh) object.receiveShadow = true;
  });
  return model;
}

export function getIndustrialGroundHeightAt(
  ground: THREE.Object3D,
  x: number,
  z: number,
  raycaster: THREE.Raycaster,
): number | undefined {
  raycaster.ray.origin.set(x, INDUSTRIAL_GROUND_TILE_HEIGHT + 1, z);
  raycaster.ray.direction.set(0, -1, 0);
  return raycaster.intersectObject(ground, true)[0]?.point.y;
}

export function fitIndustrialArenaModel(
  source: THREE.Object3D,
  width: number,
  depth: number,
  height: number,
  rotationY = 0,
): THREE.Group {
  for (const [name, value] of [['width', width], ['depth', depth], ['height', height]] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Industrial asset ${name} must be a positive finite number.`);
    }
  }

  const orientedModel = source.clone(true);
  orientedModel.rotation.y += rotationY;
  orientedModel.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(orientedModel);
  const size = bounds.getSize(new THREE.Vector3());
  if (
    !Number.isFinite(size.x) ||
    !Number.isFinite(size.y) ||
    !Number.isFinite(size.z) ||
    size.x <= 0 ||
    size.y <= 0 ||
    size.z <= 0
  ) {
    throw new RangeError('Industrial asset must have non-zero, finite model bounds.');
  }

  const scale = Math.min(width / size.x, height / size.y, depth / size.z);
  const center = bounds.getCenter(new THREE.Vector3());
  const model = new THREE.Group();
  model.name = 'industrial-asset';
  model.add(orientedModel);
  model.scale.setScalar(scale);
  model.position.set(-center.x * scale, -bounds.min.y * scale, -center.z * scale);

  model.traverse((object) => {
    if (object instanceof THREE.Mesh) {
      object.castShadow = true;
      object.receiveShadow = true;
    }
  });
  return model;
}

export function createIndustrialArenaModelVisual(
  root: THREE.Group,
  source: THREE.Object3D,
  width: number,
  depth: number,
  height: number,
  rotationY: number,
): IndustrialArenaModelVisual {
  const model = fitIndustrialArenaModel(source, width, depth, height, rotationY);
  const fallbackObjects = [...root.children];
  const materials = new Map<THREE.Material, {
    readonly color?: THREE.Color;
    readonly emissive?: THREE.Color;
    readonly emissiveIntensity?: number;
  }>();

  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const originalMaterials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    const clonedMaterials = originalMaterials.map((material) => {
      const clone = material.clone();
      materials.set(clone, {
        color: 'color' in clone && clone.color instanceof THREE.Color
          ? clone.color.clone()
          : undefined,
        emissive: 'emissive' in clone && clone.emissive instanceof THREE.Color
          ? clone.emissive.clone()
          : undefined,
        emissiveIntensity: 'emissiveIntensity' in clone &&
          typeof clone.emissiveIntensity === 'number'
          ? clone.emissiveIntensity
          : undefined,
      });
      return clone;
    });
    object.material = Array.isArray(object.material)
      ? clonedMaterials
      : clonedMaterials[0]!;
  });
  root.add(model);

  let currentState: ArenaPropState | undefined;
  const setState = (state: ArenaPropState) => {
    if (currentState === state) return;
    currentState = state;
    const destroyed = state === 'destroyed' || state === 'aftermath';
    model.visible = !destroyed;
    for (const fallback of fallbackObjects) fallback.visible = destroyed;
    for (const [material, base] of materials) {
      if (base.color && 'color' in material && material.color instanceof THREE.Color) {
        material.color.copy(base.color);
        if (state === 'damaged') material.color.multiplyScalar(0.68);
      }
      if (base.emissive && 'emissive' in material && material.emissive instanceof THREE.Color) {
        material.emissive.copy(base.emissive);
        if (state === 'active') {
          material.emissive.set('#66E7F2');
          if ('emissiveIntensity' in material) material.emissiveIntensity = 0.7;
        } else if (state === 'warning') {
          material.emissive.set('#D5A53B');
          if ('emissiveIntensity' in material) material.emissiveIntensity = 0.35;
        }
      }
      if (
        base.emissiveIntensity !== undefined &&
        'emissiveIntensity' in material &&
        typeof material.emissiveIntensity === 'number' &&
        state !== 'active' &&
        state !== 'warning'
      ) {
        material.emissiveIntensity = base.emissiveIntensity;
      }
    }
  };

  setState(root.userData.state as ArenaPropState ?? 'intact');

  return {
    setState,
    dispose() {
      root.remove(model);
      for (const material of materials.keys()) material.dispose();
    },
  };
}
