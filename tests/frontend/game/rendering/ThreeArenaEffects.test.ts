import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createOilFirePatchVisual,
  createSandSpillVisual,
} from '@/game/rendering/three/assets/arenaEffects';

describe('3D arena timed effects', () => {
  it('animates and fades a persistent oil-fire patch at the simulation position', () => {
    const fire = createOilFirePatchVisual(54);
    fire.update(1.25, 1, 120, -40);
    expect(fire.root.position.toArray()).toEqual([120, 0, -40]);
    expect(fire.root.children.filter(({ name }) => name.startsWith('fire-flame-'))).toHaveLength(5);

    const bed = fire.root.getObjectByName('fire-bed') as THREE.Mesh;
    expect((bed.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.68);
    fire.update(2, 0.5, 120, -40);
    expect((bed.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.34);
    fire.dispose();
    expect(fire.root.parent).toBeNull();
  });

  it('shows a fading, rotated sand spill as a separate ground effect', () => {
    const sand = createSandSpillVisual(154, 86);
    sand.update(5, 0.5, 25, 40, Math.PI / 4);
    expect(sand.root.position.toArray()).toEqual([25, 0, 40]);
    expect(sand.root.rotation.y).toBeCloseTo(Math.PI / 4);

    const spread = sand.root.getObjectByName('sand-spread') as THREE.Mesh;
    expect((spread.material as THREE.MeshBasicMaterial).opacity).toBeCloseTo(0.21);
    const mound = sand.root.getObjectByName('sand-mound-0') as THREE.Mesh;
    expect(mound.position.y).toBeGreaterThan(0);
    expect(mound.position.z).not.toBe(0);
    sand.dispose();
    expect(sand.root.parent).toBeNull();
  });
});
