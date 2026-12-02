import * as THREE from 'three';

export interface ArenaEffectVisual {
  readonly root: THREE.Group;
  update(
    timeSeconds: number,
    intensity: number,
    worldX: number,
    worldZ: number,
    rotationY?: number,
  ): void;
  dispose(): void;
}

interface EffectResources {
  readonly geometries: Set<THREE.BufferGeometry>;
  readonly materials: Set<THREE.Material>;
}

function createResources(): EffectResources {
  return {
    geometries: new Set(),
    materials: new Set(),
  };
}

function addDisc(
  root: THREE.Group,
  resources: EffectResources,
  name: string,
  radiusX: number,
  radiusZ: number,
  y: number,
  color: string,
  opacity: number,
): THREE.Mesh {
  const geometry = new THREE.CircleGeometry(1, 32);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  resources.geometries.add(geometry);
  resources.materials.add(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = y;
  mesh.scale.set(radiusX, radiusZ, 1);
  root.add(mesh);
  return mesh;
}

function addCone(
  root: THREE.Group,
  resources: EffectResources,
  name: string,
  color: string,
  opacity: number,
): THREE.Mesh {
  const geometry = new THREE.ConeGeometry(1, 1, 7);
  const material = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity,
    depthWrite: false,
    toneMapped: false,
  });
  resources.geometries.add(geometry);
  resources.materials.add(material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = name;
  root.add(mesh);
  return mesh;
}

function createVisual(
  root: THREE.Group,
  resources: EffectResources,
  update: ArenaEffectVisual['update'],
): ArenaEffectVisual {
  let disposed = false;
  return {
    root,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      resources.geometries.forEach((geometry) => geometry.dispose());
      resources.materials.forEach((material) => material.dispose());
      root.removeFromParent();
    },
  };
}

export function createOilFirePatchVisual(radius: number): ArenaEffectVisual {
  if (!Number.isFinite(radius) || radius <= 0) {
    throw new RangeError('Oil fire patch radius must be a positive finite number.');
  }
  const root = new THREE.Group();
  root.name = 'arena-effect:oil-fire';
  const resources = createResources();
  const scorch = addDisc(root, resources, 'fire-scorch', radius, radius * 0.78, 0.12, '#171512', 0.82);
  const fireBed = addDisc(root, resources, 'fire-bed', radius * 0.76, radius * 0.58, 0.2, '#A83D1B', 0.68);
  const hotCenter = addDisc(root, resources, 'fire-center', radius * 0.48, radius * 0.36, 0.28, '#E97828', 0.64);

  const ringGeometry = new THREE.TorusGeometry(radius * 0.82, Math.max(0.8, radius * 0.025), 6, 32);
  const ringMaterial = new THREE.MeshBasicMaterial({
    color: '#FFAA3D',
    transparent: true,
    opacity: 0.68,
    depthWrite: false,
    toneMapped: false,
  });
  resources.geometries.add(ringGeometry);
  resources.materials.add(ringMaterial);
  const ring = new THREE.Mesh(ringGeometry, ringMaterial);
  ring.name = 'fire-ring';
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.38;
  root.add(ring);

  const flames = Array.from({ length: 5 }, (_, index) => {
    const angle = (index / 5) * Math.PI * 2;
    const distance = radius * 0.38;
    const outer = addCone(root, resources, `fire-flame-${index}`, '#F06A24', 0.9);
    const inner = addCone(root, resources, `fire-core-${index}`, '#FFD05A', 0.86);
    outer.position.set(Math.cos(angle) * distance, 1, Math.sin(angle) * distance * 0.72);
    inner.position.set(Math.cos(angle) * distance, 1, Math.sin(angle) * distance * 0.72);
    return { outer, inner, angle };
  });

  const update: ArenaEffectVisual['update'] = (timeSeconds, intensity, worldX, worldZ) => {
    const fade = THREE.MathUtils.clamp(intensity, 0, 1);
    root.position.set(worldX, 0, worldZ);
    (scorch.material as THREE.MeshBasicMaterial).opacity = 0.82 * fade;
    (fireBed.material as THREE.MeshBasicMaterial).opacity = 0.68 * fade;
    (hotCenter.material as THREE.MeshBasicMaterial).opacity = 0.64 * fade;
    ring.material.opacity = 0.68 * fade;
    const pulse = 1 + Math.sin(timeSeconds * 8) * 0.055;
    ring.scale.set(pulse, pulse, 1);

    for (const [index, flame] of flames.entries()) {
      const flicker = 0.78 + (Math.sin(timeSeconds * 11 + index * 2.3) + 1) * 0.13;
      const height = (12 + index % 3 * 3) * flicker * fade;
      const x = Math.cos(flame.angle + Math.sin(timeSeconds * 2 + index) * 0.08) *
        radius * 0.38;
      const z = Math.sin(flame.angle + Math.sin(timeSeconds * 2 + index) * 0.08) *
        radius * 0.27;
      flame.outer.position.set(x, height / 2 + 0.4, z);
      flame.outer.scale.set(4.5 * fade, height, 4.5 * fade);
      flame.inner.position.set(x, height * 0.28 + 0.3, z);
      flame.inner.scale.set(2.2 * fade, height * 0.52, 2.2 * fade);
      (flame.outer.material as THREE.MeshBasicMaterial).opacity = 0.9 * fade * flicker;
      (flame.inner.material as THREE.MeshBasicMaterial).opacity = 0.86 * fade * flicker;
    }
  };

  return createVisual(root, resources, update);
}

export function createSandSpillVisual(width: number, depth: number): ArenaEffectVisual {
  for (const [name, value] of [['width', width], ['depth', depth]] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Sand spill ${name} must be a positive finite number.`);
    }
  }

  const root = new THREE.Group();
  root.name = 'arena-effect:sand-spill';
  const resources = createResources();
  const main = addDisc(root, resources, 'sand-spread', width * 0.5, depth * 0.5, 0.08, '#A88E5C', 0.42);
  const patches = Array.from({ length: 5 }, (_, index) => {
    const angle = index * 2.17;
    const x = Math.sin(angle) * width * 0.3;
    const z = Math.cos(angle * 0.73) * depth * 0.3;
    const patch = addDisc(
      root,
      resources,
      `sand-mound-${index}`,
      width * (0.13 + (index % 2) * 0.035),
      depth * (0.15 + (index % 3) * 0.025),
      0.1 + index * 0.015,
      index % 2 ? '#BEA573' : '#88734E',
      0.22,
    );
    patch.position.x = x;
    patch.position.z = z;
    return patch;
  });

  const grains = Array.from({ length: 7 }, (_, index) => {
    const geometry = new THREE.BoxGeometry(1, 0.15, 0.65);
    const material = new THREE.MeshBasicMaterial({
      color: '#D0B783',
      transparent: true,
      opacity: 0.35,
      depthWrite: false,
    });
    resources.geometries.add(geometry);
    resources.materials.add(material);
    const grain = new THREE.Mesh(geometry, material);
    grain.name = `sand-grain-${index}`;
    grain.position.set(
      Math.sin(index * 2.17) * width * 0.39,
      0.18 + (index % 3) * 0.01,
      Math.cos(index * 1.63) * depth * 0.34,
    );
    grain.rotation.y = index * 0.27;
    root.add(grain);
    return grain;
  });

  const update: ArenaEffectVisual['update'] = (timeSeconds, intensity, worldX, worldZ, rotationY = 0) => {
    const fade = THREE.MathUtils.clamp(intensity, 0, 1);
    root.position.set(worldX, 0, worldZ);
    root.rotation.y = rotationY;
    (main.material as THREE.MeshBasicMaterial).opacity = 0.42 * fade;
    patches.forEach((patch, index) => {
      (patch.material as THREE.MeshBasicMaterial).opacity = 0.22 * fade;
      patch.position.y = 0.1 + index * 0.015 + Math.sin(timeSeconds * 1.8 + index) * 0.015;
    });
    grains.forEach((grain, index) => {
      (grain.material as THREE.MeshBasicMaterial).opacity =
        (0.2 + (Math.sin(timeSeconds * 1.8 + index) + 1) * 0.1) * fade;
      grain.position.y = 0.18 + (index % 3) * 0.01 +
        Math.sin(timeSeconds * 1.8 + index) * 0.025;
    });
  };

  return createVisual(root, resources, update);
}
