import { describe, expect, it, beforeEach } from 'vitest';
import {
  auditWiring,
  createZombie,
  EXPECTED_ACTIONS,
  resetAudit,
  triCount,
  updateZombie,
  ZOMBIE_TYPES,
} from '@/game/rendering/three/ZombieModels';

describe('zombie model roster', () => {
  beforeEach(() => resetAudit());

  it('builds every body under the 300-triangle budget with baked vertex colors', () => {
    for (const type of ZOMBIE_TYPES) {
      const zombie = createZombie(type);
      expect(triCount(zombie), type).toBeLessThan(300);
      zombie.rig.root.traverse((object) => {
        if ('isMesh' in object && object.isMesh) {
          expect((object.material as { vertexColors?: boolean }).vertexColors, type).toBe(true);
        }
      });
    }
  });

  it('keeps animated poses finite for every declared action', () => {
    for (const type of ZOMBIE_TYPES) {
      const zombie = createZombie(type);
      const actions = EXPECTED_ACTIONS[type] ?? [];
      updateZombie(zombie, { dt: 1 / 60, speed: 80 }, 0.5);
      for (const action of actions) {
        updateZombie(zombie, {
          dt: 1 / 60,
          speed: 80,
          action,
          actionT: 0.45,
          dodgeDir: 1,
          hit: 0.7,
          hitDir: 0.5,
          shield: true,
        }, 1);
      }
      expect(zombie.rig.root.scale.toArray().every(Number.isFinite), type).toBe(true);
      expect(zombie.rig.hips.position.toArray().every(Number.isFinite), type).toBe(true);
    }
  });

  it('reports idle movement and missing action channels in the wiring audit', () => {
    const screamer = createZombie('screamer');
    for (let frame = 0; frame < 1801; frame += 1) {
      updateZombie(screamer, { dt: 1 / 60, speed: 0 }, frame / 60);
    }
    expect(auditWiring()).toEqual([
      "screamer: speed never > 0 in 1801 frames (gait input unwired?)",
      "screamer: action 'scream' never received in 1801 frames",
    ]);

    resetAudit();
    for (let frame = 0; frame < 1801; frame += 1) {
      updateZombie(screamer, { dt: 1 / 60, speed: 16, action: 'scream', actionT: 0.5 }, frame / 60);
    }
    expect(auditWiring()).toEqual([]);
  });
});
