import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { createCanyonStructureFactory } from '@/lib/canyonStructureModels';

describe('Canyon Clash Energy Station', () => {
  it('smoothly transitions its fire and lights between disabled and active', () => {
    const factory = createCanyonStructureFactory();
    const station = factory.build({
      id: 'energy-station',
      name: 'Energy Tower',
      type: 'power-furnace',
      x: 0,
      y: 0,
      width: 100,
      height: 100,
      allianceId: null,
      regionId: null,
    });
    const activeGroup = station.group.getObjectByName('energy-station-active');
    const now = vi.spyOn(performance, 'now');
    expect(activeGroup).toBeInstanceOf(THREE.Group);
    const visibleLights = () => {
      let count = 0;
      station.group.traverse((object) => {
        let isVisible = true;
        for (let parent: THREE.Object3D | null = object; parent; parent = parent.parent) {
          if (!parent.visible) {
            isVisible = false;
            break;
          }
        }
        if (
          object instanceof THREE.Mesh &&
          isVisible &&
          object.material instanceof THREE.MeshBasicMaterial &&
          object.material.colorWrite
        ) count += 1;
      });
      return count;
    };

    try {
      expect(visibleLights()).toBeGreaterThan(0);

      now.mockReturnValue(1_000);
      station.setActive(false);
      station.animate(1.35);
      expect(activeGroup?.scale.x).toBeGreaterThan(0);
      expect(activeGroup?.scale.x).toBeLessThan(1);
      station.animate(1.8);
      expect(visibleLights()).toBe(0);

      now.mockReturnValue(2_000);
      station.setActive(true);
      station.animate(2.35);
      expect(activeGroup?.scale.x).toBeGreaterThan(0);
      expect(activeGroup?.scale.x).toBeLessThan(1);
      station.animate(2.8);
      expect(visibleLights()).toBeGreaterThan(0);
    } finally {
      now.mockRestore();
      station.dispose();
      factory.dispose();
    }
  });
});
