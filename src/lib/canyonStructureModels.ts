import * as THREE from 'three';
import { CANYON_ENERGY_TOWER_HEIGHT, type City } from './interactiveMapData';
import { createCanyonBeaconFactory } from './canyonBeaconModel';
import { buildBrute } from './canyonBruteModel';
import { buildCommandBase } from './playerCommandBaseModel';

export const BASE_STRUCTURE_TYPES = [
  'radome-tower',
  'water-plant',
  'field-hospital',
  'power-furnace',
  'command-tent',
  'mutant-brute',
  'command-base',
  'canyon-beacon',
] as const;

export type BaseStructureType = typeof BASE_STRUCTURE_TYPES[number];

export const isBaseStructureType = (type: string): type is BaseStructureType =>
  (BASE_STRUCTURE_TYPES as readonly string[]).includes(type);

export interface CanyonStructureModel {
  group: THREE.Group;
  hit: THREE.Mesh;
  height: number;
  setOwner: (colors?: readonly string[]) => void;
  setActive: (active: boolean) => void;
  setGroundRiseProgress?: (progress: number) => void;
  animate: (seconds: number) => void;
  dispose: () => void;
}

const C = {
  stone: 0xd2b58a,
  sand: 0xd8ae6c,
  beige: 0xe0c494,
  cream: 0xead9b5,
  white: 0xf2ede0,
  canvas: 0xe6d3a8,
  brass: 0xd99a1e,
  bronze: 0xa8651f,
  wood: 0x8a6a35,
  dark: 0x2e261c,
  grey: 0x9a958a,
  water: 0x2486d6,
  foam: 0x8fd0ff,
  olive: 0x6b7a35,
  olive2: 0x7d8a3c,
  earth: 0x9a8254,
  medic: 0xd6281e,
  yellow: 0xffd23a,
  fire: 0xff8a0a,
  blue: 0x2767b0,
};

const ENERGY_STATION_TRANSITION_DURATION_SECONDS = 0.7;

type V3 = [number, number, number];
const HALF = 35;

function createKit(
  mat: (color: number, glow?: boolean) => THREE.Material,
  ink: THREE.Material,
  drawEdges = true,
) {
  const group = new THREE.Group();
  const ticks: ((time: number) => void)[] = [];
  const owned: THREE.Material[] = [];
  const activeStateCallbacks: ((active: boolean) => void)[] = [];
  let active = true;
  const setActive = (nextActive: boolean) => {
    active = nextActive;
    activeStateCallbacks.forEach((callback) => callback(active));
  };
  const onActiveStateChange = (callback: (active: boolean) => void) => {
    activeStateCallbacks.push(callback);
    callback(active);
  };
  const add = (
    geometry: THREE.BufferGeometry,
    color: number,
    x = 0,
    y = 0,
    z = 0,
    glow = false,
  ) => {
    const mesh = new THREE.Mesh(geometry, mat(color, glow));
    mesh.position.set(x, y, z);
    if (!glow && drawEdges) {
      mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geometry, 30), ink));
    }
    group.add(mesh);
    return mesh;
  };
  const box = (
    color: number,
    width: number,
    depth: number,
    height: number,
    x = 0,
    y = 0,
    z = 0,
    glow = false,
  ) => add(new THREE.BoxGeometry(width, depth, height), color, x, y, z + height / 2, glow);
  const cyl = (
    color: number,
    radius: number,
    height: number,
    x = 0,
    y = 0,
    z = 0,
    top = radius,
    segments = 20,
  ) => add(
    new THREE.CylinderGeometry(top, radius, height, segments).rotateX(Math.PI / 2),
    color,
    x,
    y,
    z + height / 2,
  );
  const arc = (
    color: number,
    radius: number,
    height: number,
    z: number,
    start: number,
    length: number,
    glow = false,
  ) => add(
    new THREE.CylinderGeometry(radius, radius, height, 12, 1, true, start, length).rotateX(Math.PI / 2),
    color,
    0,
    0,
    z + height / 2,
    glow,
  );
  const prism = (
    color: number,
    shape: THREE.Shape,
    length: number,
    x: number,
    y: number,
    z: number,
  ) => {
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: length,
      bevelEnabled: false,
      curveSegments: 20,
    });
    geometry.applyMatrix4(new THREE.Matrix4().makeBasis(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(1, 0, 0),
    ));
    geometry.translate(-length / 2, 0, 0);
    return add(geometry, color, x, y, z);
  };
  const tube = (color: number, points: V3[], radius: number) => {
    const curve = new THREE.CatmullRomCurve3(
      points.map((point) => new THREE.Vector3(...point)),
      false,
      'catmullrom',
      0.15,
    );
    return add(new THREE.TubeGeometry(curve, 32, radius, 8), color);
  };
  const crate = (color: number, x: number, y: number, size: number, z = 2) => {
    box(color, size, size, size * 0.75, x, y, z);
    box(C.wood, size * 1.08, size * 1.08, 1, x, y, z + size * 0.75);
  };
  const sandbags = () => {
    for (let t = -HALF; t <= HALF; t += 8.7) {
      const spots = [[t, -HALF, 1], [t, HALF, 1], [-HALF, t, 0], [HALF, t, 0]];
      for (const [x, y, turn] of spots) {
        if (x === -HALF && Math.abs(y) < 12) continue;
        const bag = add(new THREE.CapsuleGeometry(2.6, 4, 3, 10), C.sand, x, y, 2.4);
        if (turn) bag.rotation.z = Math.PI / 2;
      }
    }
  };
  const lantern = (x: number, y: number, height = 15) => {
    cyl(C.dark, 0.7, height, x, y);
    const lamp = box(C.yellow, 2.8, 2.8, 3.6, x, y, height, true);
    box(C.dark, 4, 4, 1, x, y, height + 3.6);
    ticks.push((time) => lamp.scale.setScalar(1 + 0.08 * Math.sin(time * 9 + x)));
  };
  return {
    group,
    ticks,
    owned,
    add,
    box,
    cyl,
    arc,
    prism,
    tube,
    crate,
    sandbags,
    lantern,
    setActive,
    onActiveStateChange,
  };
}

export type Kit = ReturnType<typeof createKit>;

const builders: Record<Exclude<BaseStructureType, 'canyon-beacon'>, (kit: Kit) => number> = {
  'mutant-brute': ({ group, ticks, owned }) => buildBrute(group, ticks, owned),
  'command-base': buildCommandBase,
  'radome-tower': ({ group, ticks, add, box, cyl }) => {
    cyl(C.stone, 50, 8, 0, 0, 0, 48, 24);
    cyl(C.brass, 36, 9, 0, 0, 8, 32);
    for (let i = 0; i < 4; i += 1) {
      const angle = Math.PI + (i * Math.PI) / 2;
      for (const [radius, width, height, z] of [
        [28, 13, 16, 14],
        [23, 9, 14, 30],
      ]) {
        box(C.brass, width, 11, height, Math.cos(angle) * radius, Math.sin(angle) * radius, z)
          .rotation.z = angle;
      }
    }
    cyl(C.cream, 18, 74, 0, 0, 16, 15);
    cyl(C.brass, 23, 6, 0, 0, 82);
    for (let i = 0; i < 6; i += 1) {
      const angle = (i * Math.PI) / 3 + 0.3;
      box(C.brass, 6, 6, 18, Math.cos(angle) * 21, Math.sin(angle) * 21, 86).rotation.z = angle;
    }
    cyl(C.brass, 27, 6, 0, 0, 102);
    const dome = add(new THREE.IcosahedronGeometry(26, 1), C.white, 0, 0, 130);
    ticks.push((time) => { dome.rotation.z = time * 0.4; });
    group.name = 'radome-tower';
    return 156;
  },
  'water-plant': ({ ticks, box, cyl, tube }) => {
    box(C.stone, 70, 70, 5);
    box(C.water, 11, 64, 1, -27, 0, 5);
    box(C.water, 44, 12, 1, 10, -25, 5);
    const foam = box(C.foam, 9, 2, 0.4, -27, 0, 6);
    ticks.push((time) => { foam.position.y = ((time * 8) % 56) - 28; });
    box(C.beige, 34, 34, 24, 4, 5, 5);
    for (const y of [-2, 9, 19]) box(C.stone, 2, 3, 22, -13.5, y, 5);
    box(C.dark, 1, 7, 13, -13.5, -7, 5);
    box(C.yellow, 5, 9, 3, -15.5, -7, 18);
    box(C.stone, 37, 37, 4, 4, 5, 29);
    box(C.water, 20, 25, 1, -2, 3, 33);
    box(C.grey, 14, 10, 5, 8, 18, 33);
    for (const offset of [0, 4]) {
      tube(C.grey, [
        [10, 15 - offset, 36],
        [10 + offset, 2, 36],
        [14 + offset, -6, 36],
        [21, -8 - offset, 33],
        [21, -12 - offset, 22],
      ], 1.4);
    }
    for (const x of [-5, 9, 23]) {
      cyl(C.cream, 6.5, 19, x, -23, 6);
      cyl(C.wood, 6.8, 1.5, x, -23, 9);
      cyl(C.cream, 6, 3, x, -23, 25, 2.5);
      cyl(C.grey, 1.6, 3, x, -23, 28);
    }
    return 42;
  },
  'field-hospital': ({ group, box, add, prism, crate, sandbags, lantern }) => {
    box(C.olive, 66, 66, 2);
    sandbags();
    const profile = new THREE.Shape([
      [-19, 0],
      [19, 0],
      [19, 16],
      [0, 31],
      [-19, 16],
    ].map(([x, z]) => new THREE.Vector2(x, z)));
    prism(C.canvas, profile, 42, 4, 3, 2);
    const slope = Math.atan(15 / 19);
    const cross = new THREE.Group();
    cross.position.set(4, -6.5 - Math.sin(slope) * 0.6, 25.5 + Math.cos(slope) * 0.6);
    cross.rotation.x = slope;
    cross.add(
      box(C.medic, 16, 5, 0.6, 0, 0, -0.3),
      box(C.medic, 5, 16, 0.6, 0, 0, -0.3),
    );
    group.add(cross);
    box(C.dark, 1, 15, 17, -17.4, 3, 2);
    add(new THREE.CylinderGeometry(2, 2, 19, 12), C.cream, -18.5, 3, 21);
    crate(C.olive, -23, 22, 10);
    crate(C.olive, -25, 13, 8);
    crate(C.wood, -24, 17, 7, 10);
    crate(C.olive, 20, -25, 10);
    crate(C.olive, 29, -20, 8);
    crate(C.blue, -7, -28, 6);
    crate(C.wood, -16, -25, 8);
    box(C.medic, 13, 9, 9, 7, -26, 2);
    box(C.white, 5.4, 0.4, 1.8, 7, -30.6, 5.6, true);
    box(C.white, 1.8, 0.4, 5.4, 7, -30.6, 3.8, true);
    lantern(-16, -25, 12);
    return 36;
  },
  'power-furnace': ({ group, ticks, add, box, cyl, arc, onActiveStateChange }) => {
    const activeLights: THREE.Object3D[] = [];
    const activeGroup = new THREE.Group();
    const inactiveGroup = new THREE.Group();
    activeGroup.name = 'energy-station-active';
    inactiveGroup.name = 'energy-station-inactive';
    inactiveGroup.visible = false;
    group.add(activeGroup, inactiveGroup);
    const slab = new THREE.Shape([
      [-19, -35],
      [35, -35],
      [35, 35],
      [-35, 35],
      [-35, -19],
    ].map(([x, y]) => new THREE.Vector2(x, y)));
    add(new THREE.ExtrudeGeometry(slab, { depth: 5, bevelEnabled: false }), C.stone);
    box(C.stone, 70, 5, 8, 0, 32.5, 5);
    box(C.stone, 5, 70, 8, 32.5, 0, 5);
    box(C.stone, 5, 54, 8, -32.5, 8, 5);
    box(C.stone, 54, 5, 8, 8, -32.5, 5);
    box(C.stone, 23, 5, 8, -25.5, -25.5, 5).rotation.z = -Math.PI / 4;
    for (const [x, y] of [[-20, 20], [20, -20]]) {
      box(C.dark, 21, 21, 2, x, y, 4.5);
      activeLights.push(box(C.fire, 19, 19, 1, x, y, 5, true));
      [[0, 0], [-5, 4], [5, -3], [-3, -5], [4, 5]].forEach(([dx, dy], index) => {
        const flame = add(
          new THREE.ConeGeometry(3.2, 13, 6).rotateX(Math.PI / 2).translate(0, 0, 6.5),
          index % 2 ? C.yellow : C.fire,
          x + dx,
          y + dy,
          6,
          true,
        );
        activeLights.push(flame);
        ticks.push((time) => {
          flame.scale.z = 0.8 + 0.3 * Math.sin(time * 7 + index * 2 + x);
        });
      });
    }
    cyl(C.bronze, 21, 24, 0, 0, 5);
    cyl(C.brass, 23, 4, 0, 0, 29);
    box(C.dark, 2, 11.5, 13.5, -21, -1, 8);
    activeLights.push(box(C.fire, 1.5, 11, 13, -21, -1, 8.1, true));
    for (const angle of [2.4, 4.6, 5.5, 0.8]) {
      const x = Math.cos(angle) * 23;
      const y = Math.sin(angle) * 23;
      box(C.brass, 9, 10, 20, x, y, 5).rotation.z = angle;
      box(C.bronze, 6, 6, 6, x, y, 25).rotation.z = angle;
    }
    box(C.grey, 10, 14, 7, 7, -18, 31).rotation.z = -1.1;
    cyl(C.bronze, 12, 44, 0, 0, 33);
    cyl(C.brass, 13.5, 5, 0, 0, 77);
    arc(C.cream, 12.2, 40, 35, -0.5, 1);
    activeLights.push(arc(C.fire, 12.4, 38, 36, 4.62, 0.7, true));
    for (let z = 40; z <= 70; z += 6) {
      activeLights.push(add(
        new THREE.OctahedronGeometry(2.4),
        C.yellow,
        Math.cos(3.4) * 12.4,
        Math.sin(3.4) * 12.4,
        z,
        true,
      ));
    }
    const darkCap = cyl(C.dark, 9, 0.6, 0, 0, 82);
    const cap = cyl(C.fire, 9, 0.6, 0, 0, 82.1);
    const marks = [
      box(C.yellow, 13, 4, 0.5, 0, 0, 82.6, true),
      box(C.yellow, 4, 13, 0.5, 0, 0, 82.6, true),
    ];
    activeLights.push(cap, ...marks);
    activeGroup.add(...activeLights);
    inactiveGroup.add(darkCap);
    let targetActive = true;
    let transitionFrom = 1;
    let transitionTo = 1;
    let transitionStartedAt = 0;
    const getActiveProgress = (time: number) => {
      const linearProgress = Math.min(
        1,
        Math.max(0, (time - transitionStartedAt) / ENERGY_STATION_TRANSITION_DURATION_SECONDS),
      );
      const easedProgress = linearProgress * linearProgress * (3 - 2 * linearProgress);
      return transitionFrom + (transitionTo - transitionFrom) * easedProgress;
    };
    onActiveStateChange((active) => {
      if (active === targetActive) return;
      const now = performance.now() / 1000;
      transitionFrom = getActiveProgress(now);
      transitionTo = active ? 1 : 0;
      transitionStartedAt = now;
      targetActive = active;
      activeGroup.visible = active || transitionFrom > 0;
      inactiveGroup.visible = !active || transitionFrom < 1;
    });
    ticks.push((time) => {
      const progress = getActiveProgress(time);
      activeGroup.scale.setScalar(progress);
      inactiveGroup.scale.setScalar(1 - progress);
      activeGroup.visible = progress > 0;
      inactiveGroup.visible = progress < 1;
    });
    ticks.push((time) => marks.forEach((mark) => {
      mark.scale.set(
        1 + 0.08 * Math.sin(time * 3),
        1 + 0.08 * Math.sin(time * 3),
        1,
      );
    }));
    cap.name = 'furnace-cap';
    return CANYON_ENERGY_TOWER_HEIGHT;
  },
  'command-tent': ({ ticks, add, box, cyl, prism, tube, crate, sandbags, lantern }) => {
    box(C.earth, 66, 66, 2);
    sandbags();
    const rx = 20;
    const rz = 27;
    const vault = new THREE.Shape();
    vault.moveTo(rx, 0);
    vault.absellipse(0, 0, rx, rz, 0, Math.PI, false);
    vault.lineTo(rx, 0);
    prism(C.olive2, vault, 48, 3, 2, 2);
    for (const x of [-20, -5, 11, 26]) {
      tube(C.olive, Array.from({ length: 13 }, (_, index): V3 => {
        const angle = (index / 12) * Math.PI;
        return [x, 2 + Math.cos(angle) * (rx + 0.3), 2 + Math.sin(angle) * (rz + 0.3)];
      }), 0.9);
    }
    box(C.dark, 1, 16, 18, -21.4, 2, 2);
    add(new THREE.CylinderGeometry(2, 2, 20, 12), C.canvas, -22.5, 2, 22);
    const angle = 2.4;
    for (const x of [2, 18]) {
      const window = box(C.dark, 9, 6, 1.4, x, 2 + rx * Math.cos(angle), 1.3 + rz * Math.sin(angle));
      window.rotation.x = Math.atan2(-Math.cos(angle) / rx, Math.sin(angle) / rz);
    }
    cyl(C.dark, 0.7, 18, 12, 2, 28);
    const flag = add(
      new THREE.BoxGeometry(11, 0.5, 7).translate(5.5, 0, 0),
      C.olive,
      12,
      2,
      42,
    );
    ticks.push((time) => { flag.rotation.z = 0.18 * Math.sin(time * 3); });
    crate(C.grey, -8, -26, 10);
    crate(C.wood, 7, -27, 8);
    crate(C.grey, 21, -25, 9);
    crate(C.wood, -25, 24, 9);
    cyl(C.grey, 3.5, 8, -18, -27, 2);
    lantern(-27, -14);
    lantern(-27, 20);
    lantern(29, -27);
    return 48;
  },
};

export function createCanyonStructureFactory() {
  const materials = new Map<string, THREE.Material>();
  const ink = new THREE.LineBasicMaterial({ color: 0x3b2a18 });
  const hitMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  const beaconFactory = createCanyonBeaconFactory();

  const build = (structure: City): CanyonStructureModel => {
    if (!isBaseStructureType(structure.type)) {
      throw new Error(`Unknown Canyon structure type: ${structure.type}`);
    }
    if (structure.type === 'canyon-beacon') return beaconFactory.build(structure);
    const drawEdges = structure.type !== 'command-base';
    const mat = (color: number, glow = false) => {
      const key = `${color}-${glow}-${drawEdges}`;
      let material = materials.get(key);
      if (!material) {
        material = glow
          ? new THREE.MeshBasicMaterial({ color })
          : new THREE.MeshLambertMaterial({ color, flatShading: drawEdges });
        materials.set(key, material);
      }
      return material;
    };
    const kit = createKit(mat, ink, drawEdges);
    const owned = kit.owned;
    const height = builders[structure.type](kit);
    const bruteRise = structure.type === 'mutant-brute'
      ? kit.group.getObjectByName('brute-rise')
      : undefined;
    const hit = new THREE.Mesh(
      new THREE.CylinderGeometry(50, 50, height, 24).rotateX(Math.PI / 2),
      hitMaterial,
    );
    hit.position.z = height / 2;
    hit.userData.structureId = structure.id;
    kit.group.add(hit);

    const rig = new THREE.Group();
    kit.group.add(rig);
    let ownerKey = '';
    const clearRig = () => {
      for (const child of [...rig.children]) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        rig.remove(child);
      }
    };

    return {
      group: kit.group,
      hit,
      height,
      setOwner(colors = []) {
        const key = colors.join();
        if (key === ownerKey) return;
        ownerKey = key;
        clearRig();
        const step = (Math.PI * 2) / Math.max(1, colors.length);
        colors.forEach((color, index) => {
          const ring = new THREE.Mesh(
            new THREE.RingGeometry(52, 58, 48, 1, index * step, step),
            new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }),
          );
          ring.position.z = 0.5;
          rig.add(ring);
        });
      },
      setActive: kit.setActive,
      ...(bruteRise && {
        setGroundRiseProgress(progress) {
          bruteRise.scale.z = progress;
        },
      }),
      animate: (seconds) => kit.ticks.forEach((tick) => tick(seconds)),
      dispose() {
        clearRig();
        owned.forEach((material) => material.dispose());
        kit.group.traverse((object) => {
          const mesh = object as THREE.Mesh;
          mesh.geometry?.dispose();
        });
        kit.group.removeFromParent();
      },
    };
  };

  return {
    build,
    dispose() {
      beaconFactory.dispose();
      materials.forEach((material) => material.dispose());
      materials.clear();
      ink.dispose();
      hitMaterial.dispose();
    },
  };
}
