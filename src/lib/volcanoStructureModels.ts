import * as THREE from 'three';
import { isVolcanoStructureType, type City, type VolcanoStructureType } from './interactiveMapData';

const MAIN_VOLCANO_STRUCTURE_VISUAL_SCALE = 0.45;
const LAVA_POOL_VISUAL_SCALE = 0.6;

type VolcanoAnimation = (seconds: number) => void;
type StructureBuilder = (
  group: THREE.Group,
  rig: VolcanoOwnershipRig,
  animations: VolcanoAnimation[],
) => void;

interface VolcanoOwnershipRig {
  setOwner: (colors?: readonly string[]) => void;
  accent: () => THREE.MeshStandardMaterial;
  beacon: () => THREE.MeshStandardMaterial;
  dispose: () => void;
}

export interface VolcanoStructureModel {
  group: THREE.Group;
  hit: THREE.Mesh;
  setOwner: (colors?: readonly string[]) => void;
  animate: (seconds: number) => void;
  dispose: () => void;
}

export interface VolcanoStructureFactory {
  build: (city: City) => VolcanoStructureModel;
  dispose: () => void;
}

export function createVolcanoStructureFactory(): VolcanoStructureFactory {
  const TAU = Math.PI * 2;
  const standard = (
    color: string,
    metalness: number,
    roughness: number,
    emissive = '#000000',
    emissiveIntensity = 0,
  ) => new THREE.MeshStandardMaterial({
    color,
    metalness,
    roughness,
    emissive,
    emissiveIntensity,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  const materials = {
    concrete: standard('#5d6e83', 0, 0.92),
    dark: standard('#2d3a4b', 0, 0.88),
    metal: standard('#40536a', 0.68, 0.42),
    light: standard('#a3b3c6', 0.55, 0.48),
    steel: standard('#9aaabd', 0.65, 0.38),
    black: standard('#1b2230', 0.5, 0.5),
    rock: standard('#4a3430', 0, 0.95),
    rockDark: standard('#271c1d', 0, 0.95),
    lava: standard('#ff5a0a', 0, 0.6, '#ff3b00', 0.9),
    hot: standard('#ffd23a', 0, 0.5, '#ffaa00', 1),
    yellow: standard('#e8b923', 0.2, 0.55),
    crystal: standard('#59c8ff', 0.2, 0.2, '#1479d6', 0.8),
    smoke: new THREE.MeshStandardMaterial({
      color: '#4b4848',
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      flatShading: true,
    }),
  };

  const add = (
    group: THREE.Group,
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rotationZ = 0,
  ): THREE.Mesh => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotationZ;
    group.add(mesh);
    return mesh;
  };
  const cylinder = (top: number, bottom: number, height: number, sides = 16) =>
    new THREE.CylinderGeometry(top, bottom, height, sides).rotateX(Math.PI / 2);
  const box = (x: number, y: number, z: number) => new THREE.BoxGeometry(x, y, z);
  const gem = (radius: number) => new THREE.OctahedronGeometry(radius);
  const rock = (radius: number) => new THREE.DodecahedronGeometry(radius);
  const around = (
    count: number,
    radius: number,
    callback: (x: number, y: number, angle: number, index: number) => void,
    start = 0,
  ) => {
    for (let index = 0; index < count; index += 1) {
      const angle = start + (index * TAU) / count;
      callback(Math.cos(angle) * radius, Math.sin(angle) * radius, angle, index);
    }
  };

  function createOwnershipRig(): VolcanoOwnershipRig {
    const accents: THREE.MeshStandardMaterial[] = [];
    const beacons: THREE.MeshStandardMaterial[] = [];

    const createSlot = (slots: THREE.MeshStandardMaterial[]) => {
      const material = standard('#7b8794', 0.3, 0.5);
      slots.push(material);
      return material;
    };
    const paint = (material: THREE.MeshStandardMaterial, color: string | undefined, idle: string) => {
      material.color.set(color ?? idle);
      material.emissive.set(color ?? '#000000');
      material.emissiveIntensity = color ? 0.45 : 0;
    };
    const setOwner = (colors: readonly string[] = []) => {
      const ownedColors = colors.filter(Boolean);
      accents.forEach((material, index) =>
        paint(material, ownedColors.length ? ownedColors[index % ownedColors.length] : undefined, '#7b8794'));
      beacons.forEach((material) => paint(material, ownedColors[0], '#94a3b8'));
    };

    return {
      setOwner,
      accent: () => createSlot(accents),
      beacon: () => createSlot(beacons),
      dispose: () => {
        accents.forEach((material) => material.dispose());
        beacons.forEach((material) => material.dispose());
      },
    };
  }

  const addFlag = (
    group: THREE.Group,
    rig: VolcanoOwnershipRig,
    x: number,
    y: number,
    height: number,
  ) => {
    add(group, cylinder(0.9, 1.2, height, 6), materials.light, x, y, height / 2);
    add(group, box(11, 1, 8), rig.accent(), x + 6, y, height - 6);
    add(group, gem(3), rig.beacon(), x, y, height + 3);
  };

  const builders: Record<VolcanoStructureType, StructureBuilder> = {
    volcano(group, rig, animations) {
      const height = 90;
      const wobble = (angle: number, z: number) =>
        1 + 0.12 * Math.sin(angle * 7 + z * 0.13) + 0.07 * Math.sin(angle * 13 - z * 0.2);
      const radiusAt = (angle: number, z: number) => (66 - (50 * z) / height) * wobble(angle, z);
      const geometry = new THREE.CylinderGeometry(16, 66, height, 52, 8, true)
        .rotateX(Math.PI / 2)
        .translate(0, 0, height / 2);
      const positions = geometry.attributes.position;
      for (let index = 0; index < positions.count; index += 1) {
        const x = positions.getX(index);
        const y = positions.getY(index);
        const multiplier = wobble(Math.atan2(y, x), positions.getZ(index));
        positions.setXY(index, x * multiplier, y * multiplier);
      }
      geometry.computeVertexNormals();
      add(group, geometry, materials.rock);
      add(group, new THREE.CircleGeometry(16, 24), materials.hot, 0, 0, height - 5);
      [-2.5, -1.8, -1.1, -0.3, 0.8, 2.2, 3.0].forEach((startAngle, index) => {
        const end = index % 2 ? 22 : 3;
        const points = Array.from({ length: 10 }, (_, pointIndex) => {
          const z = height - ((height - end) * pointIndex) / 9;
          const angle = startAngle + Math.sin(pointIndex * 1.7 + index) * 0.07;
          const radius = radiusAt(angle, z) + 1;
          return new THREE.Vector3(Math.cos(angle) * radius, Math.sin(angle) * radius, z);
        });
        add(
          group,
          new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 36, index % 2 ? 1.8 : 2.8, 6),
          index % 3 ? materials.lava : materials.hot,
        );
      });
      around(18, 66, (x, y, angle, index) =>
        add(group, rock(6 + (index % 3) * 2.5), index % 2 ? materials.rockDark : materials.rock, x, y, 4, angle));
      around(4, 75, (x, y) => addFlag(group, rig, x, y, 28), Math.PI / 4);
      const smokePuffs = [0, 1, 2, 3].map((index) =>
        add(group, new THREE.IcosahedronGeometry(8 + index * 2.5, 1), materials.smoke));
      animations.push((seconds) => smokePuffs.forEach((puff, index) => {
        const progress = (seconds * 0.12 + index / 4) % 1;
        puff.position.set(progress * 16, progress * 6, height + 4 + progress * 55);
        puff.scale.setScalar(0.45 + progress * 0.8);
      }));
    },
    'energy-tower'(group, rig) {
      add(group, cylinder(40, 44, 5, 6), materials.dark, 0, 0, 2.5);
      add(group, cylinder(33, 36, 5, 6), materials.concrete, 0, 0, 7.5);
      around(4, 29, (x, y, angle) => {
        add(group, box(11, 11, 18), materials.metal, x, y, 19, angle);
        add(group, box(12, 12, 2), rig.accent(), x, y, 29, angle);
        add(group, gem(5), materials.crystal, x, y, 39).scale.z = 1.8;
      }, Math.PI / 4);
      add(group, cylinder(13, 17, 48, 8), materials.light, 0, 0, 34);
      add(group, cylinder(16.4, 16.4, 3, 8), rig.beacon(), 0, 0, 28);
      around(4, 14.5, (x, y, angle) =>
        add(group, box(3, 5, 30), materials.crystal, x, y, 40, angle));
      add(group, cylinder(17, 15, 4, 8), materials.steel, 0, 0, 60);
      add(group, cylinder(9, 12, 8, 8), materials.metal, 0, 0, 66);
      add(group, new THREE.TorusGeometry(16, 1.2, 6, 32), materials.crystal, 0, 0, 74);
      add(group, gem(9), materials.crystal, 0, 0, 83).scale.z = 1.7;
      add(group, gem(3.5), rig.beacon(), 0, 0, 102);
    },
    'radiation-warehouse'(group, rig) {
      add(group, cylinder(41, 45, 5, 10), materials.dark, 0, 0, 2.5);
      add(group, cylinder(30, 33, 6, 10), materials.concrete, 0, 0, 8);
      add(group, cylinder(20, 23, 40, 20), materials.metal, 0, 0, 31);
      add(group, cylinder(22.8, 23.4, 4, 20), materials.yellow, 0, 0, 19);
      add(group, cylinder(21.4, 21.8, 4, 20), rig.beacon(), 0, 0, 34);
      add(group, cylinder(22, 22, 5, 20), materials.steel, 0, 0, 53);
      add(group, cylinder(16, 16, 1.5, 24), materials.yellow, 0, 0, 56.2);
      [0, 1, 2].forEach((index) =>
        add(group, new THREE.RingGeometry(4.5, 13, 8, 1, Math.PI / 2 - 0.52 + index * TAU / 3, 1.04), materials.black, 0, 0, 57.2));
      add(group, new THREE.CircleGeometry(3, 16), materials.black, 0, 0, 57.3);
      around(7, 35, (x, y) => {
        add(group, cylinder(4.5, 4.5, 13, 10), materials.yellow, x, y, 11.5);
        add(group, cylinder(4.8, 4.8, 2, 10), materials.black, x, y, 12);
        add(group, cylinder(3, 3, 2, 10), materials.steel, x, y, 19);
      }, -2.9);
      [-1, 1].forEach((side) => {
        add(group, cylinder(3, 3, 34, 8), materials.light, side * 27, 8, 26);
        add(group, box(10, 4, 4), materials.steel, side * 22, 8, 43);
        add(group, box(8, 8, 5), rig.accent(), side * 27, 8, 45);
      });
    },
    'lava-furnace'(group, rig, animations) {
      add(group, cylinder(43, 46, 5, 8), materials.dark, 0, 0, 2.5, Math.PI / 8);
      add(group, box(52, 30, 28), materials.metal, 0, 9, 19);
      [-1, 1].forEach((side) => {
        add(group, box(26, 31, 4), rig.accent(), side * 14, 9, 35);
        add(group, box(9, 26, 18), materials.concrete, side * 31, -5, 14);
      });
      [[-20, 16, 44], [19, 13, 58]].forEach(([x, y, height]) => {
        add(group, cylinder(7, 9, height, 12), materials.steel, x, y, 5 + height / 2);
        add(group, cylinder(8.5, 8.5, 4, 12), rig.beacon(), x, y, height - 5);
        add(group, cylinder(9, 8, 5, 12), materials.black, x, y, height + 6);
        add(group, new THREE.CircleGeometry(6, 12), materials.lava, x, y, height + 8.7);
      });
      add(group, box(20, 2, 15), materials.hot, 0, -6.5, 15);
      [-7, 0, 7].forEach((x) => add(group, box(2, 2, 17), materials.black, x, -8, 15));
      add(group, cylinder(19, 21, 7, 8), materials.black, 0, -22, 8, Math.PI / 8);
      const lavaPool = add(group, new THREE.CircleGeometry(16, 8, Math.PI / 8), materials.lava, 0, -22, 11.8);
      add(group, box(9, 10, 1), materials.hot, 0, -10, 12);
      animations.push((seconds) => lavaPool.scale.setScalar(1 + Math.sin(seconds * 3) * 0.03));
    },
    'lava-pool'(group, rig, animations) {
      add(group, new THREE.CircleGeometry(31, 32), materials.lava, 0, 0, 4);
      const core = add(group, new THREE.CircleGeometry(18, 7), materials.hot, 0, 0, 4.3);
      around(9, 20, (x, y, angle) =>
        add(group, box(13, 1.6, 1), materials.yellow, x, y, 4.6, angle + 1.2));
      around(16, 30, (x, y, angle, index) => {
        const height = 9 + ((index * 5) % 7);
        add(group, rock(7), materials.rockDark, x, y, 4, angle).scale.z = height / 9;
        if (index % 2) {
          const cone = new THREE.ConeGeometry(3.5, height, 5).rotateX(Math.PI / 2);
          add(group, cone, materials.rock, x, y, height + 3);
        }
      });
      addFlag(group, rig, -31, 19, 30);
      animations.push((seconds) => core.scale.setScalar(1 + Math.sin(seconds * 2.4) * 0.08));
    },
  };

  return {
    build(city) {
      if (!isVolcanoStructureType(city.type)) {
        throw new Error(`Unsupported volcano structure type: ${city.type}.`);
      }
      const group = new THREE.Group();
      const visualGroup = new THREE.Group();
      const visualScale = city.type === 'lava-pool'
        ? LAVA_POOL_VISUAL_SCALE
        : MAIN_VOLCANO_STRUCTURE_VISUAL_SCALE;
      visualGroup.scale.setScalar(visualScale);
      group.add(visualGroup);
      const rig = createOwnershipRig();
      const animations: VolcanoAnimation[] = [];
      builders[city.type](visualGroup, rig, animations);
      const hitHeight = (city.type === 'volcano' ? 120 : city.type === 'lava-pool' ? 40 : 90)
        * visualScale;
      const hit = add(
        group,
        cylinder(
          city.width * visualScale / 2,
          city.width * visualScale / 2,
          hitHeight,
        ),
        new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }),
        0,
        0,
        hitHeight / 2,
      );
      hit.userData.cityId = city.id;
      rig.setOwner([]);
      const animate = (seconds: number) => animations.forEach((animation) => animation(seconds));
      animate(0);

      return {
        group,
        hit,
        setOwner: rig.setOwner,
        animate,
        dispose: () => {
          group.traverse((object) => {
            if (object instanceof THREE.Mesh) object.geometry.dispose();
          });
          rig.dispose();
          if (Array.isArray(hit.material)) hit.material.forEach((material) => material.dispose());
          else hit.material.dispose();
          group.removeFromParent();
        },
      };
    },
    dispose: () => Object.values(materials).forEach((material) => material.dispose()),
  };
}
