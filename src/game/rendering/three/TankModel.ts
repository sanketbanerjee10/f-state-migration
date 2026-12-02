import * as THREE from 'three';

export function fitTankModel(model: THREE.Object3D, targetLength: number): void {
  if (!Number.isFinite(targetLength) || targetLength <= 0) {
    throw new Error('Tank model target length must be a positive finite number.');
  }

  model.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(model);
  const currentLength = bounds.getSize(new THREE.Vector3()).x;
  if (!Number.isFinite(currentLength) || currentLength <= 0) {
    throw new Error('Tank model must have a measurable length along its local X axis.');
  }

  model.scale.multiplyScalar(targetLength / currentLength);
  model.updateMatrixWorld(true);
  bounds.setFromObject(model);
  model.position.x -= (bounds.min.x + bounds.max.x) * 0.5;
  model.position.y -= bounds.min.y;
  model.position.z -= (bounds.min.z + bounds.max.z) * 0.5;
  model.updateMatrixWorld(true);
}

export function disposeTankModel(model: THREE.Object3D): void {
  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.dispose();
    const materials = Array.isArray(object.material)
      ? object.material
      : [object.material];
    for (const material of materials) material.dispose();
  });
}
