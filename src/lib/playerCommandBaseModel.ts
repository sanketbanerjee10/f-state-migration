import * as THREE from 'three';
import type { Kit } from './canyonStructureModels';

const C = {
  wall: 0xcdbb9f,
  light: 0xe0d2bb,
  plinth: 0xb3a187,
  grey: 0x6f7076,
  dark: 0x34343a,
  orange: 0xe39a22,
  white: 0xf4f1ea,
  glass: 0x5ca6e6,
  panel: 0xc9d6e6,
  rust: 0x8a4436,
  red: 0xff2a1a,
  hole: 0x4a2e1c,
  shot: 0xff9d14,
  flash: 0xffe36a,
};
const { PI, sin, cos, atan } = Math;

export function buildCommandBase({
  group,
  ticks,
  owned,
  add,
  box,
  cyl,
  prism,
}: Kit): number {
  box(C.wall, 58, 66, 14, 4, 0, 0);
  box(C.wall, 8, 22, 14, -29, -22, 0);
  box(C.wall, 8, 27, 14, -29, 19.5, 0);
  for (const x of [-34, -13, 9, 34]) box(C.plinth, 5, 5, 16, x, -33.5, 0);
  for (const y of [-34, -13, 8, 34]) box(C.plinth, 5, 5, 16, -33.5, y, 0);
  box(C.plinth, 70, 3, 3, 0, -34, 0);
  box(C.plinth, 3, 23, 3, -34, -23, 0);
  box(C.plinth, 3, 29, 3, -34, 20, 0);

  box(C.hole, 8, 17, 1, -29, -2.5, 0);
  box(C.orange, 1, 17, 14, -25.3, -2.5, 0);
  box(C.hole, 0.5, 14, 12, -25.9, -2.5, 0);
  for (let index = 0; index < 6; index += 1) {
    box(index % 2 ? C.dark : C.orange, 3.5, 2.8, 0.4, -32.5, -9.6 + index * 2.8, 1);
  }
  box(C.wall, 11, 23, 5, -30, -2.5, 14);
  for (let index = 0; index < 5; index += 1) {
    box(C.light, 7, 4, 1.2, -31.5, -11.5 + index * 4.5, 19);
  }
  for (const y of [-12, 7]) box(C.grey, 4, 3.5, 13, -35, y, 0);

  const lamps: THREE.Mesh[] = [];
  for (const y of [21, -24]) {
    box(C.grey, 1.5, 10, 4, -34, y, 2);
    box(C.dark, 2, 6, 2, -34.2, y, 2);
    box(C.dark, 1, 5, 2.6, -33.4, y, 8.5);
    lamps.push(box(C.red, 1.4, 3, 1.1, -33.5, y, 9.2, true));
  }
  for (const x of [-23, -2, 22]) {
    box(C.dark, 5, 1, 2.6, x, -33.4, 6.5);
    lamps.push(box(C.red, 3, 1.4, 1.1, x, -33.5, 7.2, true));
  }
  ticks.push((time) => lamps.forEach((lamp, index) => {
    lamp.visible = sin(time * 2.5 + index * 1.7) > -0.7;
  }));

  box(C.wall, 33, 31, 48, -1.5, -2.5, 14);
  box(C.light, 37, 35, 4, -1.5, -2.5, 14);
  for (const x of [-18, 15]) {
    for (const y of [-18, 13]) {
      cyl(C.wall, 4.6, 46, x, y, 16, 4.6, 8);
      cyl(C.light, 5.6, 6, x, y, 60, 5.6, 8);
    }
  }
  box(C.grey, 34, 32, 3, -1.5, -2.5, 62);
  box(C.light, 29, 27, 3, -1.5, -2.5, 65);
  box(C.wall, 21, 19, 2, -1.5, -2.5, 68);
  for (let index = 0; index < 7; index += 1) {
    box(index % 2 ? C.dark : C.orange, 2, 3, 0.6, -14.5, -11 + index * 3, 68);
  }
  box(C.grey, 7, 11, 3, 9, -11, 68);
  box(C.glass, 6, 10, 1, 9, -11, 71);

  const pane = (y: number, width: number, columns: number) => {
    box(C.glass, 1, width, 32, -18.4, y, 18);
    for (let index = 0; index <= columns; index += 1) {
      box(C.dark, 0.4, 0.35, 32, -19, y - width / 2 + (index * width) / columns, 18);
    }
    for (let z = 18; z <= 50; z += 4) box(C.dark, 0.4, width, 0.35, -19, y, z);
    for (const side of [-1, 1]) {
      box(C.orange, 1.6, 1.3, 40, -19, y + side * (width / 2 + 0.9), 18);
    }
  };
  pane(2, 13, 5);
  pane(-10.5, 3.6, 2);

  const polygon = (points: number[][]) =>
    new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  prism(C.orange, polygon([[-8.5, 9], [8.5, 9], [8.5, -3], [0, -10], [-8.5, -3]]), 2, -20.6, 2, 52);
  const star = Array.from({ length: 10 }, (_, index) => {
    const radius = index % 2 ? 1.5 : 3.8;
    const angle = PI / 2 + (index * PI) / 5;
    return [cos(angle) * radius, sin(angle) * radius];
  });
  prism(C.white, polygon(star), 1, -22, 2, 52);
  for (const side of [-1, 1]) {
    for (let index = 0; index < 3; index += 1) {
      box(C.white, 0.9, 4.6 - index * 0.6, 1.2, -22, 2 + side * 5, 48.5 + index * 2.8)
        .rotation.x = side * 0.5;
    }
  }
  box(C.dark, 23, 1, 32, 1, -18.3, 28);
  for (const x of [-6, 1.5, 9]) box(C.panel, 4.6, 1, 29, x, -19, 29.5);

  prism(C.wall, polygon([[-32, 14], [-19, 14], [-19, 48], [-23, 48], [-32, 35]]), 17, -1, 0, 0);
  const tilt = atan(13 / 9);
  const solar = new THREE.Group();
  solar.position.set(-1, -27.5 - sin(tilt) * 0.6, 41.5 + cos(tilt) * 0.6);
  solar.rotation.x = tilt;
  solar.add(box(C.glass, 14, 13, 0.8, 0, 0, -0.4));
  for (const x of [-2.4, 2.4]) solar.add(box(C.dark, 0.4, 13, 0.3, x, 0, 0.4));
  solar.add(box(C.dark, 14, 0.4, 0.3, 0, 0, 0.4));
  group.add(solar);
  box(C.dark, 11, 0.6, 3, -1, -32.2, 28);

  for (const [x, y] of [[-25, 24], [-24, -26], [22, -27]]) {
    box(C.wall, 13, 13, 6, x, y, 14);
    for (let index = -1; index <= 1; index += 1) {
      box(C.dark, 2, 0.6, 4, x + index * 3.2, y - 6.6, 15);
    }
    box(C.light, 11, 11, 9, x, y, 20);
    box(C.grey, 8, 8, 1.4, x, y, 29);
    box(C.glass, 6, 6, 0.6, x, y, 30.4);
    box(C.dark, 1.2, 5, 5, x - 5.8, y, 22);
    box(C.shot, 0.6, 1.6, 1.6, x - 6.6, y, 23.7, true);
  }
  cyl(C.dark, 1, 24, 31, -31, 14);
  cyl(C.grey, 1.8, 7, 31, -31, 27);

  const up = new THREE.Vector3(0, 0, 1);
  const strut = (from: number[], to: number[], width = 1) => {
    const start = new THREE.Vector3(...from);
    const direction = new THREE.Vector3(...to).sub(start);
    const beam = add(new THREE.BoxGeometry(width, width, direction.length()), C.dark);
    beam.position.copy(start).addScaledVector(direction, 0.5);
    beam.quaternion.setFromUnitVectors(up, direction.normalize());
  };
  const mastX = 28;
  const mastY = -13;
  const corner = (index: number, z: number) => {
    const radius = 6.5 - ((z - 14) / 40) * 4.2;
    const [signX, signY] = [[-1, -1], [1, -1], [1, 1], [-1, 1]][index % 4];
    return [mastX + signX * radius, mastY + signY * radius, z];
  };
  for (let index = 0; index < 4; index += 1) {
    strut(corner(index, 14), corner(index, 54), 1.4);
    for (const z of [14, 27, 40]) {
      strut(corner(index, z), corner(index + 1, z + 13), 0.7);
      strut(corner(index + 1, z), corner(index, z + 13), 0.7);
      strut(corner(index, z + 13), corner(index + 1, z + 13), 0.9);
    }
  }
  box(C.grey, 7, 7, 2, mastX, mastY, 54);
  box(C.rust, 6, 8, 8, mastX + 5, mastY - 1, 36);

  cyl(C.dark, 0.9, 20, mastX, mastY, 56);
  const beacon = cyl(C.dark, 1.5, 3, mastX, mastY, 76);
  const beaconMaterial = new THREE.MeshBasicMaterial({ color: C.red });
  owned.push(beaconMaterial);
  beacon.material = beaconMaterial;
  ticks.push((time) => beaconMaterial.color.setHex(sin(time * 4) > 0 ? C.red : 0x7a120c));

  const radar = new THREE.Group();
  radar.position.set(mastX, mastY, 65);
  const dishMaterial = new THREE.MeshLambertMaterial({ color: C.white, side: THREE.DoubleSide });
  owned.push(dishMaterial);
  const dish = add(
    new THREE.SphereGeometry(11, 28, 8, 0, PI * 2, 0, 0.75).translate(0, -11, 0),
    C.white,
    0,
    -2,
    0,
  );
  dish.material = dishMaterial;
  dish.rotation.x = -0.4;
  const feed = box(C.dark, 0.8, 5, 0.8, 0, -5, 0.4);
  const tip = box(C.orange, 2, 2, 2, 0, -8, -0.2);
  radar.add(dish, feed, tip);
  group.add(radar);
  ticks.push((time) => { radar.rotation.z = -PI / 4 + time * 1.3; });

  cyl(C.dark, 10, 3, -2, -2, 70, 9, 8);
  for (let index = 0; index < 4; index += 1) {
    const angle = PI / 4 + (index * PI) / 2;
    box(C.orange, 4, 5, 3, -2 + cos(angle) * 9, -2 + sin(angle) * 9, 70).rotation.z = angle;
  }
  const turret = new THREE.Group();
  turret.position.set(-2, -2, 73);
  group.add(turret);
  turret.add(
    cyl(C.grey, 7.5, 3, 0, 0, 0, 7, 10),
    box(C.dark, 11, 10, 7, 1, 0, 3),
    box(C.grey, 7, 6, 2, 3, 0, 10),
    box(C.grey, 8, 3, 5, 1, -6.5, 3),
    box(C.grey, 8, 3, 5, 1, 6.5, 3),
  );

  const barrels = [-2.6, 2.6].map((y) => {
    const gun = new THREE.Group();
    gun.position.set(0, y, 7);
    const barrel = add(new THREE.CylinderGeometry(1.3, 1.3, 16, 10).rotateZ(PI / 2), C.dark, -12, 0, 0);
    const muzzle = box(C.grey, 4, 3.6, 3.6, -20, 0, -1.8);
    gun.add(barrel, muzzle);
    turret.add(gun);
    return gun;
  });

  const shotCount = 8;
  const cycleDuration = 3.4;
  const firstShotTime = 1.6;
  const shotGap = 0.15;
  const shotLifetime = 0.5;
  const bullets = Array.from({ length: shotCount }, () => {
    const bullet = box(C.shot, 3.4, 1.1, 1.1, 0, 0, 0, true);
    bullet.visible = false;
    turret.add(bullet);
    return bullet;
  });
  const flashes = barrels.map((gun) => {
    const flash = add(new THREE.OctahedronGeometry(2.6), C.flash, -23.5, 0, 0, true);
    flash.visible = false;
    gun.add(flash);
    return flash;
  });
  const bearing = (index: number) => -0.5 + sin(index * 2.4) * 1.9;
  ticks.push((time) => {
    const cycle = Math.floor(time / cycleDuration);
    const phase = time - cycle * cycleDuration;
    const progress = THREE.MathUtils.smoothstep(phase, 0, 1.3);
    turret.rotation.z = THREE.MathUtils.lerp(bearing(cycle - 1), bearing(cycle), progress);
    barrels.forEach((gun) => { gun.position.x = 0; });
    flashes.forEach((flash) => { flash.visible = false; });
    bullets.forEach((bullet, index) => {
      const age = phase - firstShotTime - index * shotGap;
      const side = index % 2;
      bullet.visible = age >= 0 && age < shotLifetime;
      if (!bullet.visible) return;
      bullet.position.set(-23 - age * 120, side ? 2.6 : -2.6, 7);
      if (age < 0.07) {
        flashes[side].visible = true;
        barrels[side].position.x = 1.6;
      }
    });
  });
  return 86;
}
