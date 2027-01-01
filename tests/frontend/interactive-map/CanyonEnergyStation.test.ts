import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { createCanyonStructureFactory } from '@/lib/canyonStructureModels';

describe('Canyon Clash Energy Station', () => {
  it('turns off its fire and lights when disabled and restores them when active', () => {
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
    const visibleLights = () => {
      let count = 0;
      station.group.traverse((object) => {
        if (
          object instanceof THREE.Mesh &&
          object.visible &&
          object.material instanceof THREE.MeshBasicMaterial &&
          object.material.colorWrite
        ) count += 1;
      });
      return count;
    };

    expect(visibleLights()).toBeGreaterThan(0);
    station.setActive(false);
    expect(visibleLights()).toBe(0);
    station.setActive(true);
    expect(visibleLights()).toBeGreaterThan(0);

    station.dispose();
    factory.dispose();
  });
});
