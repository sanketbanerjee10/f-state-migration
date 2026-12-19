/**
 * Capital / turret models with a dedicated "ownership rig".
 *
 * Design rules
 * ------------
 * 1. The body of every structure uses SHARED neutral materials and is NEVER recolored.
 * 2. Ownership is shown only through a small set of per-structure materials (the rig):
 *      - ground plate  : translucent fill + segmented ring on the floor under the structure
 *      - shoulder ring : segmented light strip on the Capital's first tier
 *      - accents       : banners + roof caps (Capital), side/top armor plates (turret)
 *      - core          : glowing band on the tower
 *      - beacon        : unlit crystal (Capital) / tip light (turret)
 * 3. The camera is only tilted PI/7 from straight down, so vertical faces are heavily
 *    foreshortened. Floors and roofs carry most of the signal; banners add side readability.
 * 4. Alliance colors are used as-is (no HSL remap) so they match the 2D legend/fills.
 *    Rig materials are unlit/emissive and `toneMapped: false` so scene lighting can't shift them.
 * 5. Several alliances on one structure are shown as contiguous arcs (ring/plate) and
 *    alternating accents, mirroring the 2D "equal segments" behavior.
 *
 * Model space: +Z is up, ground is z = 0, turrets face +X (rotate group.rotation.z to the
 * heading as before). Plate radii are chosen so that, with the existing model scale
 * multipliers (1.08 / 1.15), the plate matches each city's logical circle.
 */
import * as THREE from 'three';

export const OWNERSHIP_SEGMENTS = 24;
/** 118/2 / 1.08 ≈ 54.6 (attack) */
export const CAPITAL_PLATE_RADIUS = 54;
/** 72/2 / 1.15 ≈ 31.3 (attack) */
export const TURRET_PLATE_RADIUS = 31;

const UNOWNED_RING = '#64748b';
const UNOWNED_ACCENT = '#7b8794';
const UNOWNED_BEACON = '#94a3b8';
const UNOWNED_RING_OPACITY = 0.4;
const FILL_OPACITY = 0.26;
const ACCENT_EMISSIVE_INTENSITY = 0.45;

/* -------------------------------------------------------------------------- */
/* Types                                                                      */
/* -------------------------------------------------------------------------- */

export interface OwnershipRig {
  /** Ring segments (ground ring + Capital shoulder ring share these). */
  segments: THREE.MeshBasicMaterial[];
  /** Translucent ground plate wedges. */
  fills: THREE.MeshBasicMaterial[];
  /** Banners / roof caps / armor plates, one per visual slot. */
  accents: THREE.MeshStandardMaterial[];
  /** Glowing band on the tower. */
  core: THREE.MeshStandardMaterial;
  /** Unlit crystal / tip light. */
  beacon: THREE.MeshBasicMaterial;
}

export interface StructureModel {
  group: THREE.Group;
  rig: OwnershipRig;
  dispose: () => void;
}

/* -------------------------------------------------------------------------- */
/* Shared neutral materials (never recolored)                                 */
/* -------------------------------------------------------------------------- */

function createSharedMaterials() {
  return {
    concrete: new THREE.MeshStandardMaterial({ color: '#5d6e83', roughness: 0.92 }),
    concreteDark: new THREE.MeshStandardMaterial({ color: '#2d3a4b', roughness: 0.88 }),
    metal: new THREE.MeshStandardMaterial({ color: '#40536a', metalness: 0.68, roughness: 0.42 }),
    metalLight: new THREE.MeshStandardMaterial({ color: '#a3b3c6', metalness: 0.55, roughness: 0.48 }),
    steel: new THREE.MeshStandardMaterial({ color: '#9aaabd', metalness: 0.65, roughness: 0.38 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: '#2a3a4f', metalness: 0.72, roughness: 0.4 }),
    glass: new THREE.MeshStandardMaterial({
      color: '#3f6d96',
      metalness: 0.5,
      roughness: 0.25,
      emissive: new THREE.Color('#14405f'),
      emissiveIntensity: 0.45,
    }),
    window: new THREE.MeshStandardMaterial({
      color: '#d8e3f0',
      roughness: 0.4,
      emissive: new THREE.Color('#4a6d94'),
      emissiveIntensity: 0.5,
    }),
  };
}

type SharedMaterials = ReturnType<typeof createSharedMaterials>;
let sharedMaterials: SharedMaterials | null = null;

function getShared(): SharedMaterials {
  if (!sharedMaterials) sharedMaterials = createSharedMaterials();
  return sharedMaterials;
}

/** Call once when the app tears down all structure scenes (optional). */
export function disposeSharedStructureMaterials(): void {
  if (!sharedMaterials) return;
  Object.values(sharedMaterials).forEach((material) => material.dispose());
  sharedMaterials = null;
}

/* -------------------------------------------------------------------------- */
/* Geometry helpers (Z-up)                                                    */
/* -------------------------------------------------------------------------- */

/** Cylinder whose axis is +Z. */
function cyl(radiusTop: number, radiusBottom: number, height: number, segments = 16) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

/** Cylinder whose axis is +X (top radius at +X). Used for barrels. */
function cylX(radiusTop: number, radiusBottom: number, length: number, segments = 10) {
  const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, length, segments);
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

function cone(radius: number, height: number, segments = 10) {
  const geometry = new THREE.ConeGeometry(radius, height, segments);
  geometry.rotateX(Math.PI / 2);
  return geometry;
}

const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);

function makeAdder(group: THREE.Group) {
  return (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rotZ = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotZ;
    group.add(mesh);
    return mesh;
  };
}

/* -------------------------------------------------------------------------- */
/* Ownership rig                                                              */
/* -------------------------------------------------------------------------- */

function createRig(accentCount: number): OwnershipRig {
  const segments = Array.from({ length: OWNERSHIP_SEGMENTS }, () =>
    new THREE.MeshBasicMaterial({
      color: UNOWNED_RING,
      transparent: true,
      opacity: UNOWNED_RING_OPACITY,
      toneMapped: false,
      side: THREE.DoubleSide,
    }));

  const fills = Array.from({ length: OWNERSHIP_SEGMENTS }, () =>
    new THREE.MeshBasicMaterial({
      color: UNOWNED_RING,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    }));

  const makeAccent = () =>
    new THREE.MeshStandardMaterial({
      color: UNOWNED_ACCENT,
      metalness: 0.3,
      roughness: 0.5,
      emissive: new THREE.Color('#000000'),
      emissiveIntensity: 0,
    });

  return {
    segments,
    fills,
    accents: Array.from({ length: accentCount }, makeAccent),
    core: makeAccent(),
    beacon: new THREE.MeshBasicMaterial({ color: UNOWNED_BEACON, toneMapped: false }),
  };
}

function paintAccent(material: THREE.MeshStandardMaterial, color: string | null) {
  if (!color) {
    material.color.set(UNOWNED_ACCENT);
    material.emissive.set('#000000');
    material.emissiveIntensity = 0;
    return;
  }
  material.color.set(color);
  material.emissive.set(color);
  material.emissiveIntensity = ACCENT_EMISSIVE_INTENSITY;
}

/**
 * Apply alliance colors to a structure. Pass:
 *  - `null`/`undefined`/`[]`  -> unowned (neutral dim ring, no plate, steel accents)
 *  - one color                -> fully that color
 *  - several colors           -> contiguous arcs on ring/plate, alternating accents
 * Only rig materials are touched; the neutral body is never modified.
 */
export function applyOwnership(
  rig: OwnershipRig,
  colors: string | readonly string[] | null | undefined,
): void {
  const list = (typeof colors === 'string' ? [colors] : [...(colors ?? [])]).filter(Boolean);
  const owned = list.length > 0;

  for (let i = 0; i < OWNERSHIP_SEGMENTS; i += 1) {
    const ring = rig.segments[i];
    const fill = rig.fills[i];
    if (owned) {
      const color = list[Math.floor((i * list.length) / OWNERSHIP_SEGMENTS)];
      ring.color.set(color);
      ring.opacity = 1;
      fill.color.set(color);
      fill.opacity = FILL_OPACITY;
    } else {
      ring.color.set(UNOWNED_RING);
      ring.opacity = UNOWNED_RING_OPACITY;
      fill.color.set(UNOWNED_RING);
      fill.opacity = 0;
    }
  }

  rig.accents.forEach((material, index) =>
    paintAccent(material, owned ? list[index % list.length] : null));
  paintAccent(rig.core, owned ? list[0] : null);
  rig.beacon.color.set(owned ? list[0] : UNOWNED_BEACON);
}

function addOwnershipGround(group: THREE.Group, rig: OwnershipRig, plateRadius: number) {
  const step = (Math.PI * 2) / OWNERSHIP_SEGMENTS;
  const ringWidth = 6;
  for (let i = 0; i < OWNERSHIP_SEGMENTS; i += 1) {
    const fill = new THREE.Mesh(
      new THREE.CircleGeometry(plateRadius - ringWidth, 3, i * step, step),
      rig.fills[i],
    );
    fill.position.z = 0.1;
    fill.renderOrder = 1;
    group.add(fill);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(plateRadius - ringWidth, plateRadius, 2, 1, i * step, step * 0.97),
      rig.segments[i],
    );
    ring.position.z = 0.2;
    ring.renderOrder = 2;
    group.add(ring);
  }
}

function addShoulderRing(
  group: THREE.Group,
  rig: OwnershipRig,
  inner: number,
  outer: number,
  z: number,
) {
  const step = (Math.PI * 2) / OWNERSHIP_SEGMENTS;
  for (let i = 0; i < OWNERSHIP_SEGMENTS; i += 1) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(inner, outer, 2, 1, i * step, step * 0.97),
      rig.segments[i],
    );
    ring.position.z = z;
    ring.renderOrder = 2;
    group.add(ring);
  }
}

function finish(group: THREE.Group, rig: OwnershipRig): StructureModel {
  return {
    group,
    rig,
    dispose: () => {
      group.traverse((object) => {
        if ((object as THREE.Mesh).isMesh) (object as THREE.Mesh).geometry.dispose();
      });
      rig.segments.forEach((material) => material.dispose());
      rig.fills.forEach((material) => material.dispose());
      rig.accents.forEach((material) => material.dispose());
      rig.core.dispose();
      rig.beacon.dispose();
    },
  };
}

/* -------------------------------------------------------------------------- */
/* Capital: tiered citadel with four banner bastions, glass dome and beacon   */
/* -------------------------------------------------------------------------- */

export function buildCapital(): StructureModel {
  const s = getShared();
  const group = new THREE.Group();
  const rig = createRig(4); // one accent slot per bastion
  const add = makeAdder(group);
  const dodecagon = Math.PI / 12; // puts flat faces on multiples of 30°
  const octagon = Math.PI / 8; // puts flat faces on multiples of 45°

  // Ownership on the ground.
  addOwnershipGround(group, rig, CAPITAL_PLATE_RADIUS);

  // Stepped base.
  add(cyl(39, 42, 3, 12), s.concreteDark, 0, 0, 1.5, dodecagon); // z 0..3
  add(cyl(34, 37, 6, 12), s.concrete, 0, 0, 6, dodecagon); // z 3..9
  addShoulderRing(group, rig, 29.8, 32.2, 9.12); // light strip on tier-1 shoulder
  add(cyl(26, 29, 7, 12), s.metal, 0, 0, 12.5, dodecagon); // z 9..16

  // Window band around tier 2.
  for (let i = 0; i < 12; i += 1) {
    const angle = (i / 12) * Math.PI * 2;
    add(box(0.8, 4, 2.2), s.window, Math.cos(angle) * 26.7, Math.sin(angle) * 26.7, 13, angle);
  }

  // Four cardinal hangar blocks.
  for (let i = 0; i < 4; i += 1) {
    const angle = (i / 4) * Math.PI * 2;
    const x = Math.cos(angle) * 34.5;
    const y = Math.sin(angle) * 34.5;
    add(box(9, 13, 6), s.concreteDark, x, y, 6, angle);
    add(box(9.4, 13.4, 0.8), s.steel, x, y, 9.4, angle);
  }

  // Four diagonal bastions: neutral towers, owned roof cap + banner.
  for (let i = 0; i < 4; i += 1) {
    const angle = Math.PI / 4 + (i / 4) * Math.PI * 2;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    add(cyl(6, 7, 22, 10), s.concrete, cos * 30, sin * 30, 14); // z 3..25
    add(cyl(7.4, 7.4, 1.4, 10), s.darkMetal, cos * 30, sin * 30, 25.2); // eave
    add(cone(8.2, 7, 10), rig.accents[i], cos * 30, sin * 30, 29.2); // owned roof cap
    add(box(1.2, 1.2, 3.5), s.window, cos * 36.4, sin * 36.4, 19, angle); // slit window
    add(box(1, 6.6, 0.9), s.steel, cos * 37.1, sin * 37.1, 21.2, angle); // banner bar
    add(box(0.6, 5.2, 11), rig.accents[i], cos * 37.2, sin * 37.2, 15.6, angle); // banner
  }

  // Central keep.
  add(cyl(15, 17, 18, 8), s.concrete, 0, 0, 25, octagon); // z 16..34
  add(cyl(16.9, 16.9, 1.2, 8), rig.core, 0, 0, 19, octagon); // glowing band
  add(cyl(16, 16, 1.6, 32), s.metalLight, 0, 0, 34.8); // crown ring

  // Dome with ribs.
  const dome = new THREE.SphereGeometry(12.5, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.rotateX(Math.PI / 2);
  add(dome, s.glass, 0, 0, 35.6);
  for (let i = 0; i < 4; i += 1) {
    const rib = new THREE.TorusGeometry(12.8, 0.45, 6, 24, Math.PI);
    rib.rotateX(Math.PI / 2);
    add(rib, s.metalLight, 0, 0, 35.6, (i / 4) * Math.PI);
  }

  // Crown spires.
  for (let i = 0; i < 8; i += 1) {
    const angle = (i / 8) * Math.PI * 2 + Math.PI / 8;
    add(cone(1.3, 8, 6), s.metalLight, Math.cos(angle) * 15, Math.sin(angle) * 15, 39.6);
  }

  // Mast + ownership beacon.
  add(cyl(0.8, 1.2, 6, 8), s.metalLight, 0, 0, 51);
  const crystal = new THREE.OctahedronGeometry(3.4);
  crystal.scale(1, 1, 1.6);
  add(crystal, rig.beacon, 0, 0, 57.5);

  return finish(group, rig);
}

/* -------------------------------------------------------------------------- */
/* Turret: armored cannon on a round tower. Model faces +X.                   */
/* -------------------------------------------------------------------------- */

export function buildTurret(): StructureModel {
  const s = getShared();
  const group = new THREE.Group();
  const rig = createRig(2); // left / right armor plates
  const add = makeAdder(group);
  const octagon = Math.PI / 8;
  const dodecagon = Math.PI / 12;

  addOwnershipGround(group, rig, TURRET_PLATE_RADIUS);

  // Foundation + tower.
  add(cyl(19, 21, 3, 8), s.concreteDark, 0, 0, 1.5, octagon); // z 0..3
  add(cyl(16, 18, 4, 8), s.concrete, 0, 0, 5, octagon); // z 3..7
  add(cyl(12, 13.5, 14, 12), s.concrete, 0, 0, 14, dodecagon); // z 7..21
  add(cyl(13.7, 13.7, 1.4, 12), rig.core, 0, 0, 12, dodecagon); // glowing band
  add(cyl(14.5, 14.5, 2, 16), s.steel, 0, 0, 22); // collar
  add(cyl(13, 13, 1.2, 16), s.darkMetal, 0, 0, 23.6);

  // Turntable + gun housing.
  add(cyl(11, 12, 3, 8), s.darkMetal, 0, 0, 25.7, octagon);
  add(box(18, 15, 7), s.darkMetal, 1, 0, 31); // z 27.5..34.5
  add(box(6, 13, 5), s.concreteDark, -8.5, 0, 31); // rear counterweight
  add(box(5, 12, 6), s.steel, 10.5, 0, 31); // front mantlet

  // Owned armor: side plates + split top plate (two alliances show as two halves).
  add(box(10, 0.8, 4), rig.accents[0], 0, 7.9, 31);
  add(box(10, 0.8, 4), rig.accents[1], 0, -7.9, 31);
  add(box(8, 5.4, 0.8), rig.accents[0], -1, 3.1, 34.9);
  add(box(8, 5.4, 0.8), rig.accents[1], -1, -3.1, 34.9);

  // Twin barrels, muzzle brakes and bore tips.
  for (const y of [-3.6, 3.6]) {
    add(cylX(1.9, 2.1, 22, 10), s.steel, 20, y, 31.5);
    add(cylX(2.6, 2.6, 4, 10), s.darkMetal, 31, y, 31.5);
    add(cylX(1.2, 1.2, 0.8, 10), s.concrete, 33.2, y, 31.5);
  }

  // Antenna with ownership tip light.
  add(cyl(0.4, 0.5, 10, 6), s.metalLight, -8, -6, 39.5);
  add(new THREE.SphereGeometry(1.2, 10, 8), rig.beacon, -8, -6, 45);

  return finish(group, rig);
}

export function buildStructure(type: 'capital' | 'turret'): StructureModel {
  return type === 'capital' ? buildCapital() : buildTurret();
}
