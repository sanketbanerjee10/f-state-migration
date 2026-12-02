import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { fitTankModel } from '@/game/rendering/three/TankModel';

describe('tank model fitting', () => {
  it('scales the model to the target length and centers it on the ground', () => {
    const model = new THREE.Group();
    const mesh = new THREE.Mesh(
      new THREE.BoxGeometry(12, 4, 5),
      new THREE.MeshBasicMaterial(),
    );
    mesh.position.set(3, 10, -2);
    model.add(mesh);

    fitTankModel(model, 44);

    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());
    const center = bounds.getCenter(new THREE.Vector3());
    expect(size.x).toBeCloseTo(44);
    expect(center.x).toBeCloseTo(0);
    expect(center.z).toBeCloseTo(0);
    expect(bounds.min.y).toBeCloseTo(0);
  });

  it('rejects models that cannot be scaled to a target length', () => {
    expect(() => fitTankModel(new THREE.Group(), 44)).toThrow(
      'Tank model must have a measurable length along its local X axis.',
    );
  });
});
