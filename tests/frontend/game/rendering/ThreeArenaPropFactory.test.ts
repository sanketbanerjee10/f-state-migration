import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createArenaProp,
  updateArenaPropVisual,
} from '@/game/rendering/three/assets/arenaPropFactory';
import type { ArenaPropType } from '@/game/rendering/three/assets/arenaPropTypes';

const PROP_TYPES: readonly ArenaPropType[] = [
  'crate',
  'barricade',
  'wall',
  'cover',
  'explosiveBarrel',
  'gasCylinder',
  'sandbagBarricade',
  'militaryAmmoCrate',
  'fuelDrum',
  'razorWire',
  'abandonedTurret',
  'militarySupplyCrate',
  'oilBarrel',
  'electricGenerator',
  'movingWall',
  'steamPipe',
  'industrialCrate',
  'toxicBarrel',
  'chemicalTank',
  'mutagenContainer',
  'leakingPipe',
  'contaminatedPuddle',
  'biohazardWasteBin',
  'brokenVentilationFan',
];

describe('arena prop factory', () => {
  it('creates a visual model for every supported prop type', () => {
    for (const type of PROP_TYPES) {
      const width = 112;
      const depth = 72;
      const height = 38;
      const prop = createArenaProp({
        type,
        theme: 'military',
        width,
        depth,
        height,
      });
      let renderableCount = 0;
      prop.root.traverse((object) => {
        if (object instanceof THREE.Mesh || object instanceof THREE.Line) {
          renderableCount += 1;
        }
      });
      expect(renderableCount, type).toBeGreaterThan(0);
      prop.root.updateMatrixWorld(true);
      const bounds = new THREE.Box3().setFromObject(prop.root);
      expect(bounds.min.x, `${type} left edge`).toBeGreaterThanOrEqual(-width / 2 - 0.01);
      expect(bounds.max.x, `${type} right edge`).toBeLessThanOrEqual(width / 2 + 0.01);
      expect(bounds.min.z, `${type} near edge`).toBeGreaterThanOrEqual(-depth / 2 - 0.01);
      expect(bounds.max.z, `${type} far edge`).toBeLessThanOrEqual(depth / 2 + 0.01);
      expect(bounds.min.y, `${type} ground position`).toBeGreaterThanOrEqual(-0.01);
      expect(bounds.max.y, `${type} visual height`).toBeLessThanOrEqual(height + 0.01);
      prop.dispose();
    }
  });

  it('adds visible panel and hazard details to otherwise boxy arena props', () => {
    const wall = createArenaProp({
      type: 'wall',
      theme: 'military',
      width: 92,
      depth: 24,
      height: 32,
    });
    expect(wall.root.getObjectByName('wall-face-panel')).toBeInstanceOf(THREE.Mesh);
    expect(wall.root.getObjectByName('wall-hazard-mark')).toBeInstanceOf(THREE.Mesh);
    wall.dispose();

    const crate = createArenaProp({
      type: 'crate',
      theme: 'military',
      width: 58,
      depth: 48,
      height: 26,
    });
    expect(crate.root.getObjectByName('crate-hazard-label')).toBeInstanceOf(THREE.Mesh);
    crate.dispose();
  });

  it('keeps state changes visual and reversible without removing the entity root', () => {
    const prop = createArenaProp({
      type: 'militaryAmmoCrate',
      theme: 'bunker',
      width: 48,
      depth: 44,
      height: 26,
    });
    const originalMaterials: THREE.Material[] = [];
    prop.root.traverse((object) => {
      if (object instanceof THREE.Mesh) originalMaterials.push(object.material as THREE.Material);
    });

    prop.setState('damaged');
    const damagedMaterials: THREE.Material[] = [];
    prop.root.traverse((object) => {
      if (object instanceof THREE.Mesh) damagedMaterials.push(object.material as THREE.Material);
    });
    expect(damagedMaterials.some((material, index) => material !== originalMaterials[index])).toBe(true);

    prop.setState('destroyed');
    let visibleMeshCount = 0;
    prop.root.traverse((object) => {
      if (object instanceof THREE.Mesh && object.visible) visibleMeshCount += 1;
    });
    expect(visibleMeshCount).toBeGreaterThan(0);
    prop.setState('intact');
    const restoredMaterials: THREE.Material[] = [];
    prop.root.traverse((object) => {
      if (object instanceof THREE.Mesh) restoredMaterials.push(object.material as THREE.Material);
    });
    expect(restoredMaterials).toEqual(originalMaterials);
    prop.dispose();
  });

  it('rejects invalid dimensions instead of creating malformed geometry', () => {
    expect(() => createArenaProp({
      type: 'crate',
      theme: 'military',
      width: 0,
      depth: 20,
      height: 26,
    })).toThrow(RangeError);
  });

  it('shares theme materials without sharing per-prop state changes', () => {
    const first = createArenaProp({
      type: 'crate',
      theme: 'industrial',
      width: 48,
      depth: 44,
      height: 26,
    });
    const second = createArenaProp({
      type: 'crate',
      theme: 'industrial',
      width: 48,
      depth: 44,
      height: 26,
    });
    const firstBody = first.root.children[0] as THREE.Mesh;
    const secondBody = second.root.children[0] as THREE.Mesh;
    expect(firstBody.material).toBe(secondBody.material);

    first.setState('damaged');
    expect(firstBody.material).not.toBe(secondBody.material);
    first.dispose();
    expect(secondBody.material).toBeDefined();
    second.dispose();
  });

  it('animates active fan blades without moving the prop root', () => {
    const prop = createArenaProp({
      type: 'brokenVentilationFan',
      theme: 'contaminated',
      width: 58,
      depth: 50,
      height: 10,
    });
    const blades = prop.root.getObjectByName('fan-blades');
    expect(blades).toBeDefined();
    updateArenaPropVisual(prop.root, 0.25, 'active');
    expect(blades?.rotation.y).toBeCloseTo(1);
    expect(prop.root.position.toArray()).toEqual([0, 0, 0]);
    prop.dispose();
  });

  it('aims a turret barrel around a 3D horizontal axis', () => {
    const prop = createArenaProp({
      type: 'abandonedTurret',
      theme: 'military',
      width: 32,
      depth: 32,
      height: 24,
    });
    const head = prop.root.getObjectByName('turret-head');
    expect(head).toBeDefined();

    updateArenaPropVisual(prop.root, 0, 'active', 0);
    expect(head?.rotation.y).toBeCloseTo(Math.PI / 2);
    updateArenaPropVisual(prop.root, 0, 'active', Math.PI / 2);
    expect(head?.rotation.y).toBeCloseTo(0);
    prop.dispose();
  });

  it('shows turret muzzle flash and revive cues only for the matching states', () => {
    const prop = createArenaProp({
      type: 'abandonedTurret',
      theme: 'military',
      width: 32,
      depth: 32,
      height: 24,
    });
    const muzzleFlash = prop.root.getObjectByName('turret-muzzle-flash');
    const reviveRing = prop.root.getObjectByName('turret-revive-ring');
    const head = prop.root.getObjectByName('turret-head');
    expect(muzzleFlash?.visible).toBe(false);
    expect(reviveRing?.visible).toBe(false);

    updateArenaPropVisual(prop.root, 0, 'firing', 0, { muzzleFlashProgress: 0.6 });
    expect(muzzleFlash?.visible).toBe(true);
    expect(reviveRing?.visible).toBe(false);

    updateArenaPropVisual(prop.root, 0, 'warning', 0, { reviveProgress: 0.4 });
    expect(muzzleFlash?.visible).toBe(false);
    expect(reviveRing?.visible).toBe(true);

    prop.setState('destroyed');
    expect(head?.visible).toBe(false);
    prop.setState('active');
    expect(head?.visible).toBe(true);
    prop.dispose();
  });

  it('collapses the sandbag pile when the authoritative state is destroyed', () => {
    const prop = createArenaProp({
      type: 'sandbagBarricade',
      theme: 'military',
      width: 104,
      depth: 34,
      height: 14,
    });
    const pile = prop.root.getObjectByName('sandbag-pile');
    expect(pile?.scale.y).toBe(1);
    prop.setState('destroyed');
    expect(pile?.scale.y).toBeCloseTo(0.32);
    prop.setState('intact');
    expect(pile?.scale.y).toBe(1);
    prop.dispose();
  });

  it('builds razor wire as a raised circular coil inside its footprint', () => {
    const prop = createArenaProp({
      type: 'razorWire',
      theme: 'military',
      width: 112,
      depth: 34,
      height: 16,
    });
    const coil = prop.root.getObjectByName('razor-wire-coil');
    expect(coil).toBeInstanceOf(THREE.Mesh);
    prop.root.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(prop.root);
    const verticalDiameter = bounds.max.y - bounds.min.y;
    const circularDiameter = bounds.max.z - bounds.min.z;

    expect(bounds.min.y).toBeGreaterThan(0);
    expect(verticalDiameter).toBeGreaterThan(12);
    expect(Math.abs(verticalDiameter - circularDiameter)).toBeLessThan(1);
    expect(bounds.max.y).toBeLessThanOrEqual(16);
    expect(bounds.max.z).toBeLessThanOrEqual(17);
    prop.dispose();
  });
});
