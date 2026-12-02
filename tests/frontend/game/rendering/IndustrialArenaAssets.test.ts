import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  createIndustrialArenaModelVisual,
  fitIndustrialGroundTile,
  fitIndustrialArenaModel,
  getIndustrialArenaAsset,
  getIndustrialArenaVisualDimensions,
  getIndustrialGroundHeightAt,
  getIndustrialGroundTileAsset,
  INDUSTRIAL_GROUND_TILE_HEIGHT,
} from '@/game/rendering/three/assets/industrialArenaAssets';
import { getIndustrialGroundTileLayout } from '@/game/arena/IndustrialArenaGroundTiles';

describe('industrial arena assets', () => {
  it('maps industrial prop roles to the supplied models', () => {
    expect(getIndustrialArenaAsset('industrialCrate', 'obstacle:0')?.fileName)
      .toBe('cement-bag-pallet.glb');
    expect(getIndustrialArenaAsset('barricade', 'obstacle:0')?.fileName)
      .toBe('heras-fence-panel.glb');
    expect(getIndustrialArenaAsset('movingWall', 'obstacle:0')?.fileName)
      .toBe('site-jersey-barrier.glb');
    expect(getIndustrialArenaAsset('wall', 'obstacle:1')?.fileName)
      .toBe('site-skip.glb');
    expect(getIndustrialArenaAsset('wall', 'obstacle:0')?.fileName)
      .toBe('site-storage-container.glb');
    expect(getIndustrialArenaAsset('wall', 'obstacle:2')?.fileName)
      .toBe('fuel-tank.glb');
    expect(getIndustrialArenaAsset('oilBarrel', 'barrel:0')?.fileName)
      .toBe('rsa-oil-drum.glb');
    expect(getIndustrialArenaAsset('electricGenerator', 'obstacle:1')?.fileName)
      .toBe('site-generator.glb');
    expect(getIndustrialArenaAsset('gasCylinder', 'cylinder:0')?.fileName)
      .toBe('fuel-tank.glb');
    expect(getIndustrialArenaAsset('pole', 'pole:0')?.fileName)
      .toBe('utility-pole-01.glb');
    expect(getIndustrialArenaAsset('rubble', 'decoration:0')?.fileName)
      .toBe('site-rubble-pile.glb');
    expect(getIndustrialArenaAsset('concreteChunks', 'decoration:1')?.fileName)
      .toBe('concrete-chunks.glb');
  });

  it('keeps industrial props at a modest minimum relative to the tank', () => {
    expect(getIndustrialArenaVisualDimensions(32, 24, 18, 82.5)).toEqual({
      width: 82.5,
      depth: 82.5,
      height: 82.5,
    });
    expect(getIndustrialArenaVisualDimensions(160, 80, 60, 82.5)).toEqual({
      width: 160,
      depth: 160,
      height: 160,
    });

    const source = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1));
    const dimensions = getIndustrialArenaVisualDimensions(32, 24, 18, 82.5);
    const model = fitIndustrialArenaModel(
      source,
      dimensions.width,
      dimensions.depth,
      dimensions.height,
    );
    model.updateMatrixWorld(true);
    const size = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3());

    expect(Math.max(size.x, size.y, size.z)).toBeCloseTo(82.5);
  });

  it('maps each industrial ground surface to its supplied model', () => {
    expect(getIndustrialGroundTileAsset('concreteSlab').fileName)
      .toBe('concrete-slab-tile.glb');
    expect(getIndustrialGroundTileAsset('gravel').fileName)
      .toBe('gravel-hardcore-tile.glb');
    expect(getIndustrialGroundTileAsset('haulRoadCorner').fileName)
      .toBe('haul-road-corner-tile.glb');
    expect(getIndustrialGroundTileAsset('haulRoadPlate').fileName)
      .toBe('haul-road-plate-tile.glb');
    expect(getIndustrialGroundTileAsset('haulRoadStraight').fileName)
      .toBe('haul-road-straight-tile.glb');
    expect(getIndustrialGroundTileAsset('haulRoadT').fileName)
      .toBe('haul-road-t-tile.glb');
    expect(getIndustrialGroundTileAsset('mud').fileName)
      .toBe('mud-site-tile.glb');
    expect(getIndustrialGroundTileAsset('puddle').fileName)
      .toBe('puddle-decal.glb');
  });

  it('connects road segments and only places puddles over mud', () => {
    const tiles = getIndustrialGroundTileLayout(960, 540);
    const byId = new Map(tiles.map((tile) => [tile.id, tile]));

    expect(tiles).toHaveLength(45);
    expect(byId.get('4:2')?.type).toBe('haulRoadPlate');
    expect(byId.get('1:2')?.type).toBe('haulRoadStraight');
    expect(byId.get('2:2')?.type).toBe('haulRoadT');
    expect(byId.get('2:0')?.type).toBe('haulRoadCorner');
    expect(byId.get('0:0')?.type).toBe('mud');
    expect(byId.get('0:0')?.puddle).toBe(true);
    expect(tiles.filter(({ puddle }) => puddle).every(({ type }) => type === 'mud'))
      .toBe(true);
    const roadIds = new Set(
      tiles.filter(({ type }) => type.startsWith('haulRoad')).map(({ id }) => id),
    );
    const firstRoadId = roadIds.values().next().value;
    const pending = firstRoadId ? [firstRoadId] : [];
    const connectedRoadIds = new Set<string>();
    while (pending.length > 0) {
      const current = pending.pop()!;
      if (connectedRoadIds.has(current)) continue;
      connectedRoadIds.add(current);
      const [column, row] = current.split(':').map(Number);
      for (const [nextColumn, nextRow] of [
        [column, row - 1],
        [column + 1, row],
        [column, row + 1],
        [column - 1, row],
      ]) {
        const nextId = `${nextColumn}:${nextRow}`;
        if (roadIds.has(nextId) && !connectedRoadIds.has(nextId)) {
          pending.push(nextId);
        }
      }
    }
    expect(connectedRoadIds).toEqual(roadIds);
    expect(new Set(tiles.map(({ type }) => type))).toEqual(new Set([
      'concreteSlab',
      'gravel',
      'haulRoadCorner',
      'haulRoadPlate',
      'haulRoadStraight',
      'haulRoadT',
      'mud',
    ]));
  });

  it('preserves ground-tile relief while capping extreme vertical scaling', () => {
    const source = new THREE.Mesh(new THREE.BoxGeometry(4, 0.5, 2));
    const model = fitIndustrialGroundTile(source, 40, 20);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());

    expect(size.x).toBeCloseTo(40);
    expect(size.z).toBeCloseTo(20);
    expect(size.y).toBeCloseTo(5);
    expect(bounds.min.y).toBeCloseTo(0);

    const cappedModel = fitIndustrialGroundTile(source, 40, 20, 0, 4);
    cappedModel.updateMatrixWorld(true);
    const cappedSize = new THREE.Box3()
      .setFromObject(cappedModel)
      .getSize(new THREE.Vector3());
    expect(cappedSize.y).toBeCloseTo(4);
    expect(INDUSTRIAL_GROUND_TILE_HEIGHT).toBeGreaterThan(size.y);
  });

  it('samples the highest industrial ground surface under a world position', () => {
    const ground = new THREE.Group();
    const lowerSurface = new THREE.Mesh(
      new THREE.PlaneGeometry(10, 10),
      new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }),
    );
    lowerSurface.rotation.x = -Math.PI / 2;
    lowerSurface.position.y = -1.5;
    const raisedSurface = lowerSurface.clone();
    raisedSurface.position.y = -0.5;
    ground.add(lowerSurface, raisedSurface);
    ground.updateMatrixWorld(true);

    const height = getIndustrialGroundHeightAt(
      ground,
      0,
      0,
      new THREE.Raycaster(),
    );
    const outsideHeight = getIndustrialGroundHeightAt(
      ground,
      20,
      0,
      new THREE.Raycaster(),
    );

    expect(height).toBeCloseTo(-0.5);
    expect(outsideHeight).toBeUndefined();
  });

  it('fits models uniformly inside obstacle bounds and rests them on the ground', () => {
    const source = new THREE.Mesh(new THREE.BoxGeometry(4, 2, 1));
    const model = fitIndustrialArenaModel(source, 40, 10, 10);
    model.updateMatrixWorld(true);
    const bounds = new THREE.Box3().setFromObject(model);
    const size = bounds.getSize(new THREE.Vector3());

    expect(size.x).toBeCloseTo(20);
    expect(size.y).toBeCloseTo(10);
    expect(size.z).toBeCloseTo(5);
    expect(bounds.min.y).toBeCloseTo(0);
    expect(bounds.getCenter(new THREE.Vector3()).x).toBeCloseTo(0);
    expect(bounds.getCenter(new THREE.Vector3()).z).toBeCloseTo(0);
  });

  it('shows the procedural fallback for destroyed props and restores the model state', () => {
    const root = new THREE.Group();
    const fallback = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    root.add(fallback);
    const source = new THREE.Mesh(new THREE.BoxGeometry(2, 2, 2));
    const visual = createIndustrialArenaModelVisual(root, source, 20, 20, 20, 0);

    visual.setState('intact');
    expect(fallback.visible).toBe(false);
    expect(root.getObjectByName('industrial-asset')?.visible).toBe(true);

    visual.setState('destroyed');
    expect(fallback.visible).toBe(true);
    expect(root.getObjectByName('industrial-asset')?.visible).toBe(false);

    visual.setState('damaged');
    expect(fallback.visible).toBe(false);
    expect(root.getObjectByName('industrial-asset')?.visible).toBe(true);
    visual.dispose();
  });
});
