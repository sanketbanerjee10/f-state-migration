import * as THREE from 'three';

/** [image x, image y, depth, radius]: x, y and radius are pixels in the reference render. */
type P = [number, number, number, number];
type V = THREE.Vector3;
type Field = (x: number, y: number, z: number) => number;

const PX = 12.4, COS = 0.816, SIN = 0.577; // 35° view, same as the map layer
const VIEW = new THREE.Vector3(0, -COS, SIN), UP = new THREE.Vector3(0, SIN, COS);
const at = (px: number, py: number, y: number) =>
  new THREE.Vector3((px - 655) / PX, y, ((1033 - py) / PX - y * SIN) / COS);
const noise = (x: number, y: number, z: number) =>
  Math.sin(x * 1.7 + Math.sin(y * 2.3)) * Math.sin(y * 1.9 + Math.sin(z * 1.3)) * Math.sin(z * 2.1 + Math.sin(x * 1.1));
const clamp = THREE.MathUtils.clamp, ss = THREE.MathUtils.smoothstep;

const TORSO: P[][] = [
  [[660, 240, 14, 190]], [[560, 170, 10, 122]], [[770, 180, 10, 130]], [[370, 265, 6, 148]],
  [[970, 290, 5, 165]], [[505, 365, -6, 128]], [[805, 365, -6, 140]], [[650, 330, 7, 180]],
  [[650, 460, 4, 115]],
  [[595, 310, -8, 70], [605, 400, -18, 56], [608, 455, -21, 52], [608, 498, -23, 36]], // head
];
const LIMBS: P[][] = [
  [[340, 265, 4, 130], [215, 390, 3, 98], [165, 520, 1, 92], [125, 650, 0, 68], [155, 720, 0, 62]],
  [[1020, 300, 4, 150], [1150, 460, -4, 122], [1150, 620, -8, 108], [1125, 780, -13, 90], [1135, 900, -18, 88]],
  [[545, 745, 18, 45], [500, 812, 19, 54]],
  [[870, 815, -6, 52], [905, 930, -7, 64], [925, 978, -8, 68]],
];
const DIGITS: P[][] = [
  [[155, 720, 0, 52], [250, 722, -2, 36], [296, 740, -4, 22]],
  [[150, 720, 0, 48], [135, 820, -2, 34], [200, 888, -2, 18]],
  [[120, 710, 2, 46], [70, 800, 3, 30], [95, 878, 2, 17]],
  [[160, 720, 3, 40], [190, 772, 4, 27], [222, 800, 4, 17]],
  [[1110, 900, -19, 58], [1025, 928, -22, 40], [1003, 985, -24, 23]],
  [[1130, 920, -19, 58], [1108, 1030, -21, 37], [1095, 1118, -22, 18]],
  [[1180, 900, -16, 54], [1180, 1000, -17, 35], [1125, 1048, -18, 20]],
  [[1210, 870, -9, 50], [1215, 975, -9, 30]],
  [[500, 820, 19, 34], [397, 850, 17, 22]], [[500, 825, 18, 34], [430, 866, 15, 22]],
  [[505, 825, 18, 31], [466, 858, 16, 20]],
  [[912, 980, -9, 40], [886, 1046, -13, 25]], [[932, 985, -9, 40], [944, 1042, -14, 25]],
  [[945, 975, -8, 40], [986, 1018, -11, 23]],
];
const PANTS: P[][] = [
  [[610, 590, 4, 88], [710, 590, 4, 88]],
  [[610, 600, 6, 80], [500, 665, 12, 72], [540, 755, 18, 50]],
  [[715, 600, 3, 90], [840, 690, -3, 88], [870, 815, -6, 62]],
];

function field(groups: [P[][], number][]): Field {
  const parts = groups.flatMap(([chains, k]) => chains.flatMap(c =>
    (c.length === 1 ? [[c[0], c[0]]] : c.slice(1).map((p, i) => [c[i], p])).map(([p, q]) => {
      const a = at(p[0], p[1], p[2]), ab = at(q[0], q[1], q[2]).sub(a);
      return { a, ab, l2: ab.lengthSq(), r: p[3] / PX, dr: (q[3] - p[3]) / PX, k };
    })));
  return (x, y, z) => {
    let d = 1000;
    for (const { a, ab, l2, r, dr, k } of parts) {
      const px = x - a.x, py = y - a.y, pz = z - a.z;
      const t = l2 ? clamp((px * ab.x + py * ab.y + pz * ab.z) / l2, 0, 1) : 0;
      const ex = px - ab.x * t, ey = py - ab.y * t, ez = pz - ab.z * t;
      const e = Math.sqrt(ex * ex + ey * ey + ez * ez) - r - dr * t;
      const h = Math.max(k - Math.abs(d - e), 0);
      d = Math.min(d, e) - (h * h) / (4 * k);
    }
    return d + 0.25 * noise(x * 0.7, y * 0.7, z * 0.7);
  };
}

/** Smooth mesh from a distance field (naive surface nets). */
function mesh(f: Field, min: number[], max: number[], step: number) {
  const [nx, ny, nz] = min.map((m, i) => Math.ceil((max[i] - m) / step) + 1);
  const o = [1, nx, nx * ny];
  const val = new Float32Array(nx * ny * nz), cell = new Int32Array(nx * ny * nz);
  for (let k = 0, n = 0; k < nz; k++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++, n++) {
    val[n] = f(min[0] + i * step, min[1] + j * step, min[2] + k * step);
  }
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const corner = (c: number) => (c & 1) + ((c >> 1) & 1) * o[1] + (c >> 2) * o[2];
  const pos: number[] = [], index: number[] = [];
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const base = i + j * o[1] + k * o[2], sum = [0, 0, 0];
    let count = 0;
    for (const [a, b] of edges) {
      const va = val[base + corner(a)], vb = val[base + corner(b)];
      if ((va < 0) === (vb < 0)) continue;
      const t = va / (va - vb);
      for (let d = 0; d < 3; d++) sum[d] += ((a >> d) & 1) + t * (((b >> d) & 1) - ((a >> d) & 1));
      count++;
    }
    if (!count) continue;
    cell[base] = pos.length / 3;
    [i, j, k].forEach((g, d) => pos.push(min[d] + (g + sum[d] / count) * step));
  }
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const p = i + j * o[1] + k * o[2];
    for (let a = 0; a < 3; a++) {
      if ((val[p] < 0) === (val[p + o[a]] < 0)) continue;
      const u = o[(a + 1) % 3], v = o[(a + 2) % 3];
      const q = [cell[p], cell[p - u], cell[p - u - v], cell[p - v]];
      if (val[p] >= 0) q.reverse();
      index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  return geo;
}

/** First surface point seen at a reference-image pixel, with its normal. */
function surface(f: Field, px: number, py: number) {
  const o = at(px, py, 0), p = new THREE.Vector3(), near = new THREE.Vector3();
  let best = 1000;
  for (let t = 60; t > -60 && best > 0; t -= 0.5) {
    p.copy(o).addScaledVector(VIEW, t);
    const d = f(p.x, p.y, p.z);
    if (d < best) { best = d; near.copy(p); }
  }
  const grad = () => {
    const { x, y, z } = near, e = 0.6;
    return new THREE.Vector3(f(x + e, y, z) - f(x - e, y, z), f(x, y + e, z) - f(x, y - e, z),
      f(x, y, z + e) - f(x, y, z - e)).normalize();
  };
  near.addScaledVector(grad(), -f(near.x, near.y, near.z));
  return { p: near, n: grad() };
}

function paint(geo: THREE.BufferGeometry, f: Field, tone: (p: V, c: THREE.Color) => void) {
  const pos = geo.getAttribute('position'), nor = geo.getAttribute('normal');
  const colors = new Float32Array(pos.count * 3);
  const p = new THREE.Vector3(), n = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    p.fromBufferAttribute(pos, i);
    n.fromBufferAttribute(nor, i).multiplyScalar(2.5).add(p);
    tone(p, c);
    c.multiplyScalar(0.35 + 0.65 * clamp(f(n.x, n.y, n.z) / 2.5, 0, 1)); // darken creases
    c.toArray(colors, i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

const SPIKES = [[712, 58], [655, 148], [875, 175], [1032, 200], [262, 200], [232, 290], [1212, 405], [1118, 525], [1230, 548]];
const WOUNDS = [[430, 118, 48], [378, 345, 30], [1062, 320, 46], [205, 350, 42], [215, 405, 36], [140, 545, 75],
  [95, 640, 62], [1085, 465, 40], [1050, 645, 80], [1140, 885, 95], [1105, 960, 65], [520, 405, 38], [700, 420, 42]];

let cache: { skin: THREE.BufferGeometry; pants: THREE.BufferGeometry; f: Field } | null = null;

function bodies() {
  if (cache) return cache;
  const f = field([[TORSO, 1.8], [LIMBS, 2.2], [DIGITS, 0.9]]);
  const wounds = [...WOUNDS, ...SPIKES.map(([x, y]) => [x, y, 24])]
    .map(([x, y, r]) => ({ p: surface(f, x, y).p, r: r / PX }));
  const [flesh, mauve, pale, raw, foot, blood, dark] =
    [0xc79c91, 0x9c6670, 0xdcc3ae, 0x8a3d45, 0x5f332c, 0x8c0f14, 0x45090d].map(h => new THREE.Color(h));
  const skin = paint(mesh(f, [-56, -36, -8], [56, 40, 100], 1.05), f, (p, c) => {
    const px = p.x * PX + 655, py = 1033 - (p.z * COS + p.y * SIN) * PX;
    const big = noise(p.x * 0.3, p.y * 0.3, p.z * 0.3), fine = noise(p.x * 1.4, p.y * 1.4, p.z * 1.4);
    c.copy(flesh).lerp(mauve, clamp(0.25 + big * 1.4, 0, 1)).lerp(pale, clamp(fine + ss(p.z, 62, 84) * 0.6, 0, 1));
    const arm = px < 330 ? ss(py, 360, 640) : px > 990 ? ss(py, 480, 820) : 0;
    c.lerp(raw, arm * 0.85);
    if (px > 300 && px < 1010) c.lerp(foot, ss(py, 760, 900));
    for (const w of wounds) {
      const d = p.distanceTo(w.p) / w.r + fine * 0.5 + big * 0.3;
      if (d < 1.15) c.lerp(d < 0.5 ? dark : blood, clamp((1.15 - d) * 2, 0, 0.95));
    }
  });
  const fp = field([[PANTS, 1.6]]);
  const [cloth, grime] = [0x474b57, 0x1d1e25].map(h => new THREE.Color(h));
  const pants = paint(mesh(fp, [-24, -18, 4], [28, 28, 56], 0.9), fp, (p, c) => {
    c.copy(cloth).lerp(grime, clamp(noise(p.x * 0.5, p.y * 0.5, p.z * 0.9) * 2, 0, 1));
  });
  cache = { skin, pants, f };
  return cache;
}

/** Adds the brute to a structure group and returns its height in model units. */
export function buildBrute(group: THREE.Group, ticks: ((t: number) => void)[], owned: THREE.Material[]) {
  const { skin, pants, f } = bodies();
  const std = (o: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(o);
    owned.push(m);
    return m;
  };
  const body = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, m: THREE.Material, p?: V) => {
    const obj = new THREE.Mesh(geo, m);
    if (p) obj.position.copy(p);
    body.add(obj);
    return obj;
  };
  const horn = std({ color: 0x4a4341, roughness: 0.35, metalness: 0.3 });
  const tooth = std({ color: 0xd9bd6a, roughness: 0.4 });
  const black = std({ color: 0x1c0507 });
  const eye = std({ color: 0xff1a0a, emissive: 0xff1a0a, emissiveIntensity: 1.5 });
  const cone = (a: V, b: V, r: number, m: THREE.Material) => {
    const dir = b.clone().sub(a);
    const obj = add(new THREE.ConeGeometry(r, dir.length(), 8), m, a.clone().addScaledVector(dir, 0.5));
    obj.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  };

  add(skin.clone(), std({ vertexColors: true, roughness: 0.55 }));
  add(pants.clone(), std({ vertexColors: true, roughness: 0.8 }));

  for (const [x, y] of SPIKES) {
    const { p, n } = surface(f, x, y);
    cone(p.clone().addScaledVector(n, -0.8), p.clone().addScaledVector(n, 4.8), 1.9, horn);
  }
  // Claws: base x, y, depth, then tip x, y, depth.
  [[296, 740, -4, 320, 788, -6], [200, 888, -2, 218, 922, -4], [95, 878, 2, 126, 918, 0], [222, 800, 4, 248, 826, 3],
    [1003, 985, -24, 978, 1048, -27], [1095, 1118, -22, 1082, 1154, -26], [1125, 1048, -18, 1082, 1064, -22],
    [397, 850, 17, 372, 874, 15], [430, 866, 15, 420, 896, 13], [466, 858, 16, 470, 886, 14],
    [886, 1046, -13, 893, 1090, -16], [944, 1042, -14, 948, 1084, -17], [986, 1018, -11, 994, 1060, -14],
  ].forEach(([a, b, c, d, e, g]) => cone(at(a, b, c), at(d, e, g), 1.25, horn));

  for (const x of [590, 630]) {
    const { p, n } = surface(f, x, 462);
    const ball = add(new THREE.SphereGeometry(0.75, 10, 8), eye, p.addScaledVector(n, 0.25));
    ticks.push(t => ball.scale.setScalar(1 + 0.15 * Math.sin(t * 4)));
  }
  const mouth = surface(f, 610, 507).p.addScaledVector(VIEW, 0.3);
  const hole = add(new THREE.SphereGeometry(1, 16, 10), black, mouth);
  hole.scale.set(2.6, 0.7, 2);
  hole.rotation.x = -0.615;
  for (let i = -2; i <= 2; i++) {
    for (const side of [1, -1]) {
      const root = mouth.clone().addScaledVector(UP, side * (1.7 - Math.abs(i) * 0.2)).addScaledVector(VIEW, 0.8);
      root.x += i * 0.85;
      cone(root, root.clone().addScaledVector(UP, -side * (Math.abs(i) === 2 ? 1.6 : 1.1)), 0.4, tooth);
    }
  }
  const belt = new THREE.CatmullRomCurve3(Array.from({ length: 16 }, (_, i) => {
    const a = (i / 16) * Math.PI * 2;
    return new THREE.Vector3(Math.cos(a) * 11.2, 4 + Math.sin(a) * 7.8, 46.5);
  }), true);
  add(new THREE.TubeGeometry(belt, 64, 0.8, 8, true), std({ color: 0x241c18 }));
  add(new THREE.BoxGeometry(3, 1, 2.4), std({ color: 0x9a8a66, metalness: 0.6, roughness: 0.4 }), at(632, 556, -4.4));

  const inner = new THREE.Group();
  inner.name = 'brute';
  inner.rotation.z = -Math.PI / 4; // cancels the layer's 45° yaw so it faces the viewer
  body.position.z = -new THREE.Box3().setFromObject(body).min.z;
  inner.add(body);
  const riseGroup = new THREE.Group();
  riseGroup.name = 'brute-rise';
  riseGroup.add(inner);
  group.add(riseGroup);
  ticks.push(t => { inner.scale.z = 1 + 0.01 * Math.sin(t * 2); }); // breathing
  return 92;
}
