import * as THREE from 'three';
import {
  acquireArenaPropMaterials,
  releaseArenaPropMaterials,
  type ArenaPropMaterials,
} from './arenaMaterials';
import type {
  ArenaPropOptions,
  ArenaPropState,
  ArenaPropVisual,
} from './arenaPropTypes';

function addBox(
  root: THREE.Group,
  material: THREE.Material,
  width: number,
  height: number,
  depth: number,
  x: number,
  y: number,
  z: number,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.BoxGeometry(width, height, depth),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function trackOwnedMaterial(root: THREE.Group, material: THREE.Material): void {
  const ownedMaterials = (root.userData.ownedMaterials ??= []) as THREE.Material[];
  ownedMaterials.push(material);
}

function addCylinder(
  root: THREE.Group,
  material: THREE.Material,
  radiusTop: number,
  radiusBottom: number,
  height: number,
  x: number,
  y: number,
  z: number,
  segments = 12,
): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments),
    material,
  );
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  root.add(mesh);
  return mesh;
}

function addCrate(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
  variant: 'standard' | 'ammo' | 'supply' | 'industrial',
): void {
  const frame = Math.min(3, w * 0.07, d * 0.07);
  const bodyH = h * 0.78;
  addBox(root, m.crate, w - frame, bodyH, d - frame, 0, bodyH / 2, 0);

  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      addBox(
        root,
        m.trim,
        frame,
        bodyH,
        frame,
        x * (w / 2 - frame / 2),
        bodyH / 2,
        z * (d / 2 - frame / 2),
      );
    }
  }
  addBox(root, variant === 'industrial' ? m.metal : m.wood, w, h * 0.12, d, 0, bodyH + h * 0.06, 0);

  if (variant === 'ammo') {
    const canWidth = w * 0.17;
    for (let index = 0; index < 3; index += 1) {
      addBox(root, m.darkMetal, canWidth, h * 0.12, d * 0.58, -w * 0.26 + index * w * 0.26, h * 0.88, 0);
    }
    const stripeDepth = d * 0.08;
    addBox(root, m.hazard, w * 0.72, h * 0.04, stripeDepth, 0, bodyH * 0.5, d / 2 - stripeDepth / 2);
  } else if (variant === 'supply') {
    addBox(root, m.hazard, w * 0.16, h * 0.025, d * 0.62, 0, h * 0.91, 0);
    addBox(root, m.trim, w * 0.72, h * 0.035, d * 0.06, 0, h * 0.88, d * 0.44);
  } else {
    const boardCount = variant === 'industrial' ? 4 : w > 48 ? 3 : 2;
    for (let i = 1; i < boardCount; i += 1) {
      const x = -w / 2 + (w * i) / boardCount;
      addBox(root, m.trim, Math.max(0.7, w * 0.018), h * 0.025, d * 0.82, x, h * 0.91, 0);
    }
    const latchDepth = Math.min(1.5, d * 0.04);
    addBox(root, m.trim, w * 0.12, h * 0.09, latchDepth, 0, bodyH * 0.55, d / 2 - latchDepth / 2);
  }

  if (variant === 'standard' || variant === 'industrial') {
    const labelDepth = Math.min(0.8, d * 0.06);
    const label = addBox(
      root,
      m.hazard,
      w * 0.24,
      h * 0.14,
      labelDepth,
      0,
      bodyH * 0.62,
      d / 2 - labelDepth / 2,
    );
    label.name = 'crate-hazard-label';
    addBox(
      root,
      m.darkMetal,
      w * 0.12,
      h * 0.025,
      labelDepth * 0.35,
      0,
      bodyH * 0.62,
      d / 2 - labelDepth * 0.175,
    );
  }
}

function addBarricade(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const bodyDepth = Math.min(d, Math.max(2, d * 0.62));
  addBox(root, m.barricade, w * 0.92, h * 0.72, bodyDepth, 0, h * 0.36, 0);
  addBox(root, m.metal, w, h * 0.16, d, 0, h * 0.82, 0);
  for (const x of [-1, 1]) {
    addBox(root, m.trim, Math.max(1, w * 0.045), h * 0.9, d * 0.94, x * (w / 2 - w * 0.025), h * 0.45, 0);
  }
  const plateDepth = Math.min(0.8, bodyDepth * 0.08);
  for (const side of [-1, 1]) {
    const panel = addBox(
      root,
      m.darkMetal,
      w * 0.62,
      h * 0.34,
      plateDepth,
      0,
      h * 0.4,
      side * (bodyDepth / 2 - plateDepth / 2),
    );
    panel.name = 'barricade-face-panel';
    const stripe = addBox(
      root,
      m.hazard,
      w * 0.42,
      h * 0.07,
      plateDepth * 0.3,
      0,
      h * 0.55,
      side * (bodyDepth / 2 - plateDepth * 0.15),
    );
    stripe.name = 'barricade-hazard-stripe';
  }
}

function addWall(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  addBox(root, m.wall, w, h, d, 0, h / 2, 0);
  const trimDepth = Math.min(1, d * 0.08);
  for (const side of [-1, 1]) {
    addBox(
      root,
      m.darkMetal,
      w * 0.96,
      h * 0.1,
      trimDepth,
      0,
      h * 0.05,
      side * (d / 2 - trimDepth / 2),
    );
  }
  addBox(root, m.metal, w, h * 0.08, d, 0, h * 0.96, 0);
  const columns = Math.max(2, Math.floor(w / 36));
  for (let i = 1; i < columns; i += 1) {
    const x = -w / 2 + (w * i) / columns;
    const seamDepth = Math.min(0.5, d * 0.04);
    addBox(root, m.trim, Math.min(0.7, w * 0.02), h * 0.9, seamDepth, x, h / 2, d / 2 - seamDepth / 2);
  }
  const panelDepth = Math.min(1, d * 0.08);
  const panelCount = Math.max(2, Math.floor(w / 28));
  const panelWidth = (w * 0.78) / panelCount;
  for (const side of [-1, 1]) {
    for (let index = 0; index < panelCount; index += 1) {
      const x = -w * 0.39 + panelWidth * (index + 0.5);
      const panel = addBox(
        root,
        m.barricade,
        panelWidth * 0.82,
        h * 0.44,
        panelDepth,
        x,
        h * 0.48,
        side * (d / 2 - panelDepth / 2),
      );
      panel.name = 'wall-face-panel';
    }
    const hazardMark = addBox(
      root,
      m.hazard,
      w * 0.46,
      h * 0.07,
      panelDepth * 0.3,
      0,
      h * 0.78,
      side * (d / 2 - panelDepth * 0.15),
    );
    hazardMark.name = 'wall-hazard-mark';
  }
}

function addSandbags(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const bagCount = Math.max(2, Math.floor(w / 22));
  const bagW = (w * 0.94) / bagCount;
  const bagD = d * 0.42;
  const pile = new THREE.Group();
  pile.name = 'sandbag-pile';
  root.add(pile);
  for (let row = 0; row < 2; row += 1) {
    for (let index = 0; index < bagCount; index += 1) {
      const x = -w / 2 + bagW * (index + 0.5) + (row ? bagW * 0.15 : 0);
      const z = -d * 0.22 + row * d * 0.44;
      const bag = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 7), m.fabric);
      bag.scale.set(bagW * 0.48, h * 0.48, bagD * 0.58);
      bag.position.set(
        THREE.MathUtils.clamp(x, -w / 2 + bagW / 2, w / 2 - bagW / 2),
        h * 0.48,
        z,
      );
      bag.castShadow = true;
      bag.receiveShadow = true;
      pile.add(bag);
    }
  }
}

function addBarrel(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
  toxic: boolean,
): void {
  const radius = Math.min(w, d) * 0.46;
  addCylinder(root, m.barrel, radius * 0.94, radius, h * 0.88, 0, h * 0.44, 0, 16);
  addCylinder(root, m.metal, radius * 0.94, radius * 0.94, h * 0.07, 0, h * 0.915, 0, 16);
  for (const y of [h * 0.28, h * 0.68]) {
    const hoop = new THREE.Mesh(
      new THREE.TorusGeometry(radius * 0.96, Math.max(0.35, radius * 0.04), 5, 16),
      m.darkMetal,
    );
    hoop.rotation.x = Math.PI / 2;
    hoop.position.y = y;
    root.add(hoop);
  }
  addCylinder(root, m.trim, radius * 0.11, radius * 0.11, Math.max(0.6, h * 0.035), radius * 0.35, h * 0.97, 0, 8);
  if (toxic) {
    addBox(root, m.hazard, radius * 1.65, h * 0.14, Math.min(d * 0.18, radius * 1.65), 0, h * 0.48, 0);
  }
}

function addGasCylinder(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const radius = Math.min(w, d) * 0.42;
  addCylinder(root, m.metal, radius * 0.72, radius, h * 0.72, 0, h * 0.38, 0, 12);
  addCylinder(root, m.barrel, radius * 0.72, radius * 0.72, h * 0.18, 0, h * 0.83, 0, 12);
  addCylinder(root, m.hazard, radius * 0.35, radius * 0.35, h * 0.08, 0, h * 0.96, 0, 8);
  addBox(root, m.trim, radius * 1.4, h * 0.06, radius * 1.4, 0, h * 0.08, 0);
}

function addWire(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const stakeHeight = Math.max(1, h * 0.7);
  for (const x of [-w * 0.42, 0, w * 0.42]) {
    addBox(root, m.trim, Math.min(1.4, w * 0.025), stakeHeight, Math.min(1.4, d * 0.08), x, stakeHeight / 2, 0);
  }
  const coilRadius = Math.max(0.5, Math.min(d * 0.42, h * 0.42));
  const wireThickness = Math.max(0.15, Math.min(0.8, h * 0.05));
  const turns = Math.max(3, Math.round(w / 22));
  const points: THREE.Vector3[] = [];
  const segments = turns * 16;
  for (let index = 0; index <= segments; index += 1) {
    const progress = index / segments;
    const angle = progress * turns * Math.PI * 2;
    points.push(new THREE.Vector3(
      -w * 0.4 + w * 0.8 * progress,
      h * 0.5 + Math.sin(angle) * coilRadius,
      Math.cos(angle) * coilRadius,
    ));
  }
  const helix = new THREE.CatmullRomCurve3(points, false, 'catmullrom', 0);
  const coil = new THREE.Mesh(
    new THREE.TubeGeometry(helix, segments, wireThickness, 5, false),
    m.metal,
  );
  coil.name = 'razor-wire-coil';
  root.add(coil);
}

function addGenerator(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  addBox(root, m.darkMetal, w * 0.92, h * 0.72, d * 0.88, 0, h * 0.38, 0);
  const panelDepth = d * 0.08;
  addBox(root, m.metal, w * 0.72, h * 0.4, panelDepth, 0, h * 0.52, d / 2 - panelDepth / 2);
  for (let index = 0; index < 5; index += 1) {
    const louverDepth = Math.min(1, d * 0.04);
    addBox(root, m.trim, w * 0.035, h * 0.38, louverDepth, -w * 0.25 + index * w * 0.125, h * 0.42, d / 2 - louverDepth / 2);
  }
  addBox(root, m.hazard, w * 0.25, h * 0.2, Math.min(1.5, d * 0.06), w * 0.28, h * 0.78, d * 0.25);
}

function addPipe(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const radius = Math.max(0.8, Math.min(d * 0.18, h * 0.28));
  const pipe = new THREE.Mesh(
    new THREE.CylinderGeometry(radius, radius, w * 0.88, 10),
    m.metal,
  );
  pipe.rotation.z = Math.PI / 2;
  pipe.position.y = radius + 1;
  pipe.castShadow = true;
  root.add(pipe);
  for (const x of [-w * 0.3, w * 0.3]) {
    addBox(root, m.trim, Math.min(3, w * 0.08), radius * 2, d * 0.72, x, radius, 0);
  }
}

function addTank(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
  type: 'chemical' | 'mutagen' | 'waste',
): void {
  const radius = Math.min(w, d) * 0.4;
  if (type === 'waste') {
    addBox(root, m.metal, w * 0.86, h * 0.78, d * 0.82, 0, h * 0.39, 0);
    addBox(root, m.darkMetal, w * 0.94, h * 0.09, d * 0.9, 0, h * 0.83, 0);
    addBox(root, m.hazard, w * 0.48, h * 0.04, Math.min(1, d * 0.03), 0, h * 0.56, d * 0.42);
    addBox(root, m.trim, w * 0.72, h * 0.04, d * 0.06, 0, h * 0.22, d * 0.43);
    return;
  }
  addCylinder(root, type === 'mutagen' ? m.hazard : m.metal, radius * 0.82, radius, h * 0.72, 0, h * 0.4, 0, 16);
  if (type === 'mutagen') {
    addCylinder(root, m.metal, radius * 0.82, radius * 0.82, h * 0.12, 0, h * 0.82, 0, 16);
    addBox(root, m.darkMetal, w * 0.84, h * 0.04, Math.min(1, d * 0.03), 0, h * 0.48, d * 0.4);
    addBox(root, m.hazard, w * 0.72, h * 0.055, Math.min(1.4, d * 0.05), 0, h * 0.92, 0);
  } else {
    addCylinder(root, m.trim, radius * 0.82, radius * 0.82, h * 0.12, 0, h * 0.82, 0, 16);
    addCylinder(root, m.hazard, radius * 0.5, radius * 0.5, h * 0.08, 0, h * 0.92, 0, 12);
    addBox(root, m.trim, w * 0.8, h * 0.08, d * 0.8, 0, h * 0.06, 0);
  }
}

function addTurret(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const radius = Math.min(w, d) * 0.46;
  addCylinder(root, m.darkMetal, radius * 0.92, radius, h * 0.24, 0, h * 0.12, 0, 8);
  const reviveRingTube = Math.max(0.5, Math.min(1.2, w * 0.025));
  const reviveRing = new THREE.Mesh(
    new THREE.TorusGeometry(
      Math.min(w, d) * 0.44,
      reviveRingTube,
      6,
      24,
    ),
    m.hazard,
  );
  reviveRing.name = 'turret-revive-ring';
  reviveRing.rotation.x = Math.PI / 2;
  reviveRing.position.y = reviveRingTube + 0.1;
  reviveRing.visible = false;
  root.add(reviveRing);

  const head = new THREE.Group();
  head.name = 'turret-head';
  head.position.y = h * 0.32;
  root.add(head);
  addBox(head, m.metal, w * 0.62, h * 0.34, d * 0.62, 0, 0, 0);
  addBox(head, m.trim, w * 0.5, h * 0.1, d * 0.18, 0, h * 0.02, d * 0.34);
  const barrelLength = Math.min(w * 0.35, d * 0.48);
  const barrelRadius = Math.max(1, w * 0.045);
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(barrelRadius, barrelRadius * 1.1, barrelLength, 8),
    m.darkMetal,
  );
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0, d * 0.14);
  head.add(barrel);

  const muzzleFlashRadius = Math.max(0.7, barrelRadius * 0.55);
  const muzzleFlashMaterial = new THREE.MeshBasicMaterial({
    color: '#FFE7A3',
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
  });
  trackOwnedMaterial(root, muzzleFlashMaterial);
  const muzzleFlash = new THREE.Mesh(
    new THREE.IcosahedronGeometry(muzzleFlashRadius, 0),
    muzzleFlashMaterial,
  );
  muzzleFlash.name = 'turret-muzzle-flash';
  muzzleFlash.position.set(0, 0, d * 0.14 + barrelLength * 0.5 + muzzleFlashRadius * 0.45);
  muzzleFlash.visible = false;
  head.add(muzzleFlash);
}

function addFan(
  root: THREE.Group,
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  const radius = Math.min(w, d) * 0.34;
  addBox(root, m.darkMetal, w * 0.92, h * 0.35, d * 0.92, 0, h * 0.18, 0);
  const grille = new THREE.Mesh(
    new THREE.TorusGeometry(radius, Math.max(0.8, Math.min(1.6, h * 0.12)), 6, 20),
    m.metal,
  );
  grille.rotation.x = Math.PI / 2;
  grille.position.y = h * 0.45;
  root.add(grille);
  const blades = new THREE.Group();
  blades.name = 'fan-blades';
  blades.position.y = h * 0.45;
  root.add(blades);
  for (let index = 0; index < 3; index += 1) {
    const blade = addBox(blades, m.trim, radius * 1.45, Math.max(0.8, h * 0.16), radius * 0.2, radius * 0.35, 0, 0);
    blade.rotation.y = (index * Math.PI * 2) / 3;
  }
}

function addPuddle(root: THREE.Group, w: number, d: number, m: ArenaPropMaterials): void {
  const material = new THREE.MeshStandardMaterial({
    color: '#55A64B',
    roughness: 0.35,
    transparent: true,
    opacity: 0.62,
    emissive: m.hazard.color,
    emissiveIntensity: 0.1,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  trackOwnedMaterial(root, material);
  const puddle = new THREE.Mesh(
    new THREE.CircleGeometry(1, 24),
    material,
  );
  puddle.rotation.x = -Math.PI / 2;
  puddle.scale.set(w * 0.48, d * 0.48, 1);
  puddle.position.y = 0.15;
  root.add(puddle);
}

function addModel(
  root: THREE.Group,
  type: ArenaPropOptions['type'],
  w: number,
  d: number,
  h: number,
  m: ArenaPropMaterials,
): void {
  switch (type) {
    case 'crate':
      addCrate(root, w, d, h, m, 'standard');
      break;
    case 'militaryAmmoCrate':
      addCrate(root, w, d, h, m, 'ammo');
      break;
    case 'militarySupplyCrate':
      addCrate(root, w, d, h, m, 'supply');
      break;
    case 'industrialCrate':
      addCrate(root, w, d, h, m, 'industrial');
      break;
    case 'barricade':
    case 'movingWall':
      addBarricade(root, w, d, h, m);
      break;
    case 'wall':
      addWall(root, w, d, h, m);
      break;
    case 'cover':
    case 'sandbagBarricade':
      addSandbags(root, w, d, h, m);
      break;
    case 'explosiveBarrel':
    case 'fuelDrum':
    case 'oilBarrel':
      addBarrel(root, w, d, h, m, false);
      break;
    case 'toxicBarrel':
      addBarrel(root, w, d, h, m, true);
      break;
    case 'gasCylinder':
      addGasCylinder(root, w, d, h, m);
      break;
    case 'razorWire':
      addWire(root, w, d, h, m);
      break;
    case 'electricGenerator':
      addGenerator(root, w, d, h, m);
      break;
    case 'steamPipe':
    case 'leakingPipe':
      addPipe(root, w, d, h, m);
      break;
    case 'chemicalTank':
      addTank(root, w, d, h, m, 'chemical');
      break;
    case 'mutagenContainer':
      addTank(root, w, d, h, m, 'mutagen');
      break;
    case 'biohazardWasteBin':
      addTank(root, w, d, h, m, 'waste');
      break;
    case 'abandonedTurret':
      addTurret(root, w, d, h, m);
      break;
    case 'brokenVentilationFan':
      addFan(root, w, d, h, m);
      break;
    case 'contaminatedPuddle':
      addPuddle(root, w, d, m);
      break;
    default: {
      const exhaustive: never = type;
      throw new Error(`Unsupported arena prop type: ${exhaustive}`);
    }
  }
}

function applyState(
  root: THREE.Group,
  state: ArenaPropState,
  variants: ReadonlyMap<THREE.Material, THREE.Material>,
): void {
  const variant = state === 'damaged' || state === 'destroyed' || state === 'aftermath'
    ? 'damaged'
    : state === 'warning'
      ? 'warning'
      : 'base';
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Line)) return;
    const baseMaterial = object.userData.baseMaterial as THREE.Material | undefined;
    if (!baseMaterial) return;
    object.material = variant === 'base' ? baseMaterial : variants.get(baseMaterial) ?? baseMaterial;
  });
  const sandbagPile = root.getObjectByName('sandbag-pile');
  if (sandbagPile) {
    sandbagPile.scale.y = state === 'destroyed' || state === 'aftermath' ? 0.32 : 1;
  }
  const turretHead = root.getObjectByName('turret-head');
  if (turretHead) turretHead.visible = state !== 'destroyed';
  const turretMuzzleFlash = root.getObjectByName('turret-muzzle-flash');
  if (turretMuzzleFlash) turretMuzzleFlash.visible = state === 'firing';
  const turretReviveRing = root.getObjectByName('turret-revive-ring');
  if (turretReviveRing) turretReviveRing.visible = state === 'warning';
  root.userData.state = state;
}

export function createArenaProp(options: ArenaPropOptions): ArenaPropVisual {
  const { type, theme, width, depth, height, rotationY = 0 } = options;
  for (const [name, value] of [['width', width], ['depth', depth], ['height', height]] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new RangeError(`Arena prop ${name} must be a positive finite number.`);
    }
  }

  const root = new THREE.Group();
  root.name = `arena-prop:${type}`;
  root.rotation.y = rotationY;
  const materials = acquireArenaPropMaterials(theme);
  addModel(root, type, width, depth, height, materials);

  const baseMaterials = new Set<THREE.Material>();
  const geometries = new Set<THREE.BufferGeometry>();
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) && !(object instanceof THREE.Line)) return;
    geometries.add(object.geometry);
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) {
      baseMaterials.add(material);
      object.userData.baseMaterial = material;
    }
  });

  const damagedVariants = new Map<THREE.Material, THREE.Material>();
  const warningVariants = new Map<THREE.Material, THREE.Material>();
  const activeVariants = new Map<THREE.Material, THREE.Material>();
  for (const material of baseMaterials) {
    const damaged = material.clone();
    if (damaged instanceof THREE.MeshStandardMaterial) {
      damaged.color.multiplyScalar(0.68);
      damaged.emissive.set('#1A100C');
      damaged.emissiveIntensity = 0.08;
    }
    damagedVariants.set(material, damaged);

    const warning = material.clone();
    if (warning instanceof THREE.MeshStandardMaterial) {
      warning.emissive.set('#5A3D08');
      warning.emissiveIntensity = 0.22;
    }
    warningVariants.set(material, warning);

    const active = material.clone();
    if (active instanceof THREE.MeshStandardMaterial) {
      active.emissive.set('#8A681E');
      active.emissiveIntensity = 0.14;
    }
    activeVariants.set(material, active);
  }

  const stateVariants = new Map<ArenaPropState, ReadonlyMap<THREE.Material, THREE.Material>>([
    ['damaged', damagedVariants],
    ['destroyed', damagedVariants],
    ['aftermath', damagedVariants],
    ['warning', warningVariants],
    ['active', activeVariants],
    ['firing', activeVariants],
  ]);
  let currentState: ArenaPropState | undefined;
  const setState = (state: ArenaPropState) => {
    if (currentState === state) return;
    currentState = state;
    applyState(root, state, stateVariants.get(state) ?? new Map());
  };
  setState(options.state ?? 'intact');

  let disposed = false;
  return {
    root,
    setState,
    dispose() {
      if (disposed) return;
      disposed = true;
      const allMaterials = new Set<THREE.Material>();
      const ownedMaterials = root.userData.ownedMaterials as THREE.Material[] | undefined;
      ownedMaterials?.forEach((material) => allMaterials.add(material));
      for (const variant of [
        ...damagedVariants.values(),
        ...warningVariants.values(),
        ...activeVariants.values(),
      ]) {
        allMaterials.add(variant);
      }
      geometries.forEach((geometry) => geometry.dispose());
      allMaterials.forEach((material) => material.dispose());
      releaseArenaPropMaterials(theme);
      root.removeFromParent();
    },
  };
}

export function updateArenaPropVisual(
  root: THREE.Group,
  deltaSeconds: number,
  state: ArenaPropState,
  facingAngle?: number,
  effects: {
    readonly muzzleFlashProgress?: number;
    readonly reviveProgress?: number;
  } = {},
): void {
  const fanBlades = root.getObjectByName('fan-blades');
  if (fanBlades && (state === 'active' || state === 'firing')) {
    fanBlades.rotation.y += deltaSeconds * 4;
  }
  const turretHead = root.getObjectByName('turret-head');
  if (turretHead && facingAngle !== undefined) {
    turretHead.rotation.y = Math.PI / 2 - facingAngle;
  }
  const muzzleFlash = root.getObjectByName('turret-muzzle-flash');
  if (muzzleFlash) {
    const progress = THREE.MathUtils.clamp(effects.muzzleFlashProgress ?? 0, 0, 1);
    muzzleFlash.visible = state === 'firing' && progress > 0;
    muzzleFlash.scale.setScalar(0.55 + progress * 0.75);
  }
  const reviveRing = root.getObjectByName('turret-revive-ring');
  if (reviveRing) {
    const progress = THREE.MathUtils.clamp(effects.reviveProgress ?? 0, 0, 1);
    reviveRing.visible = state === 'warning';
    reviveRing.scale.setScalar(0.7 + progress * 0.3);
  }
}
