import { afterEach, describe, expect, it, vi } from 'vitest';
import type { City, VolcanoStructureType } from '@/lib/interactiveMapData';
import { createVolcanoStructureFactory } from '@/lib/volcanoStructureModels';

const structureTypes: VolcanoStructureType[] = [
  'volcano',
  'energy-tower',
  'lava-furnace',
  'radiation-warehouse',
  'lava-pool',
];

afterEach(() => vi.unstubAllGlobals());

describe('Volcano structure models', () => {
  it('builds raycastable, animatable models for every volcano structure type', () => {
    const context = {
      fillStyle: '',
      lineCap: '',
      lineWidth: 0,
      strokeStyle: '',
      fillRect: () => {},
      beginPath: () => {},
      arc: () => {},
      stroke: () => {},
      fill: () => {},
    };
    vi.stubGlobal('document', {
      createElement: () => ({
        width: 0,
        height: 0,
        getContext: () => context,
      }),
    });

    const factory = createVolcanoStructureFactory();

    for (const [index, type] of structureTypes.entries()) {
      const city: City = {
        id: `structure-${index}`,
        name: type,
        type,
        x: 100,
        y: 100,
        width: type === 'volcano' ? 170 : 110,
        height: type === 'volcano' ? 170 : 110,
        allianceId: null,
        regionId: `region-${index}`,
      };
      const model = factory.build(city);
      let meshCount = 0;
      model.group.traverse((object) => {
        if (object.type === 'Mesh') meshCount += 1;
      });

      expect(meshCount).toBeGreaterThan(12);
      expect(model.hit.userData.cityId).toBe(city.id);
      expect(model.hit.material).toMatchObject({ colorWrite: false });
      expect(model.group.children.find((child) => child.type === 'Group')?.scale.x).toBe(
        type === 'lava-pool' ? 0.6 : 0.45,
      );
      expect(model.hit.parent).toBe(model.group);
      expect(model.group.children.filter((child) => child.type === 'Mesh')).toEqual([model.hit]);
      expect(() => {
        model.setOwner(['#336699', '#cc6633']);
        model.animate(1);
        model.dispose();
      }).not.toThrow();
    }

    factory.dispose();
  });
});
