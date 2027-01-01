import * as THREE from 'three';
import type { City } from './interactiveMapData';

const PI = Math.PI;
// Extra model tilt: turns the map camera's PI/7 view into the reference's ~3/4 view.
// Set TILT to 0 if you lower the camera instead.
const TILT = 0.5;
const YAW = PI / 4;
const noise = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };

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

function canvasTexture(draw: (c: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  draw(canvas.getContext('2d')!);
  const t = new THREE.CanvasTexture(canvas);
  (t as any).colorSpace = 'srgb';
  t.center.set(0.5, 0.5);
  return t;
}

export function createVolcanoStructureFactory() {
  const std = (color: string, roughness = 0.75, metalness = 0.15) =>
    new THREE.MeshStandardMaterial({ color, roughness, metalness, flatShading: true, side: THREE.DoubleSide });
  const glow = (p: THREE.MeshBasicMaterialParameters) =>
    new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, ...p });

  const lavaMap = canvasTexture((c) => {
    c.fillStyle = '#f24a00'; c.fillRect(0, 0, 256, 256);
    c.lineCap = 'round';
    for (let i = 0; i < 70; i++) {
      c.strokeStyle = ['#ff7a00', '#ffb000', '#ffe25a', '#c92d00'][i % 4];
      c.lineWidth = 2 + noise(i) * 7;
      const a = noise(i + 9) * 7;
      c.beginPath();
      c.arc(128 + (noise(i + 1) - 0.5) * 50, 128 + (noise(i + 2) - 0.5) * 50,
        12 + noise(i + 3) * 115, a, a + 0.6 + noise(i + 4) * 2.2);
      c.stroke();
    }
  });
  const signMap = canvasTexture((c) => {
    c.fillStyle = '#f2c318'; c.fillRect(0, 0, 256, 256);
    c.fillStyle = '#222';
    for (let i = 0; i < 3; i++) {
      const a = -PI / 2 + (i * PI * 2) / 3;
      c.beginPath(); c.arc(128, 128, 100, a - PI / 6, a + PI / 6);
      c.arc(128, 128, 35, a + PI / 6, a - PI / 6, true); c.fill();
    }
    c.beginPath(); c.arc(128, 128, 22, 0, PI * 2); c.fill();
  });

  const m = {
    slab: std('#9b9da4'), edge: std('#585b64'), steel: std('#c3c8d0', 0.5), mid: std('#8a909b', 0.55),
    dark: std('#3d4049'), yellow: std('#dcae24'), pipe: std('#77665f', 0.45, 0.35), metal: std('#b4bfce', 0.35, 0.45),
    rock: std('#5a4348', 0.95, 0), rock2: std('#3d2c34', 0.95, 0), rock3: std('#735a5e', 0.95, 0),
    lava: glow({ map: lavaMap }), orange: glow({ color: '#ff6a00' }), hot: glow({ color: '#ffd23a' }),
    energyGlow: glow({ color: '#9bdcff' }),
    stream: glow({ vertexColors: true }), sign: glow({ map: signMap }),
    flame: glow({ color: '#ff7b00', transparent: true, opacity: 0.85, depthWrite: false }),
    smoke: new THREE.MeshStandardMaterial({ color: '#6a625f', transparent: true, opacity: 0.6, depthWrite: false, flatShading: true }),
    line: new THREE.LineBasicMaterial({ color: '#25242b', transparent: true, opacity: 0.65 }),
  };

  function create(city: City): VolcanoStructureModel {
    const types = ['volcano', 'energy-tower', 'radiation-warehouse', 'lava-furnace', 'lava-pool'];
    if (!types.includes(city.type)) throw new Error(`Unsupported structure: ${city.type}`);

    const group = new THREE.Group();
    const visual = new THREE.Group();
    const scale = city.type === 'lava-pool' ? 0.6 : 0.45;
    visual.scale.setScalar(scale);
    visual.rotation.set(-TILT, 0, YAW);
    group.add(visual);
    const anims: ((t: number) => void)[] = [];
    const accents: THREE.MeshStandardMaterial[] = [];
    const ownerOnly: THREE.Object3D[] = [];

    const add = (g: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0, outline = true) => {
      const mesh = new THREE.Mesh(g, mat);
      mesh.position.set(x, y, z);
      if (outline && mat instanceof THREE.MeshStandardMaterial && !mat.transparent)
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(g, 28), m.line));
      visual.add(mesh);
      return mesh;
    };
    // x, y = centre; z = bottom
    const box = (w: number, d: number, h: number, mat: THREE.Material, x: number, y: number, z: number) =>
      add(new THREE.BoxGeometry(w, d, h), mat, x, y, z + h / 2);
    const cyl = (top: number, bot: number, h: number, mat: THREE.Material, x: number, y: number, z: number, n = 18) =>
      add(new THREE.CylinderGeometry(top, bot, h, n).rotateX(PI / 2), mat, x, y, z + h / 2);
    const disc = (r: number, mat: THREE.Material, x: number, y: number, z: number) =>
      add(new THREE.CircleGeometry(r, 32), mat, x, y, z);
    const ring = (r: number, tube: number, mat: THREE.Material, x: number, y: number, z: number) =>
      add(new THREE.TorusGeometry(r, tube, 6, 24), mat, x, y, z, false);
    const accent = () => {
      const mat = std('#dcae24');
      accents.push(mat);
      return mat;
    };
    const crate = (x: number, y: number, s = 6) => {
      box(s, s, s * 0.8, accent(), x, y, 5);
      box(s * 0.6, s * 0.6, 1.5, m.dark, x, y, 5 + s * 0.8);
    };
    const platform = () => {
      box(68, 68, 3, m.edge, 0, 0, 0);
      box(64, 64, 2, m.slab, 0, 0, 3);
      for (const i of [-1, 1]) for (const j of [-1, 1]) box(5, 5, 3, m.mid, i * 31, j * 31, 3);
    };
    // open chimney standing on the platform
    const stack = (x: number, y: number, r: number, h: number, inner: THREE.Material = m.dark, z = 5) => {
      cyl(r, r * 1.15, h, m.mid, x, y, z);
      cyl(r * 1.18, r * 1.18, 3, m.dark, x, y, z + h * 0.35);
      cyl(r * 1.15, r * 1.15, 3, m.steel, x, y, z + h);
      disc(r * 0.75, inner, x, y, z + h + 3.1);
    };
    const smoke = (x: number, y: number, z: number, size: number) => {
      for (let i = 0; i < 5; i++) {
        const puff = add(new THREE.IcosahedronGeometry(size, 1), m.smoke, x, y, z);
        anims.push((t) => {
          const p = (t * 0.12 + i / 5) % 1;
          puff.position.set(x + p * 12 + Math.sin(i * 2) * 4, y + p * 5, z + p * 34);
          puff.scale.setScalar((0.4 + p) * Math.min(1, (1 - p) * 3));
        });
      }
    };
    const flames = (x: number, y: number, z: number, size: number) => {
      for (let i = 0; i < 7; i++) {
        const h = size * (i ? 1 + noise(i) : 2.6);
        const g = new THREE.ConeGeometry(size * (i ? 0.45 : 0.7), h, 6).rotateX(PI / 2).translate(0, 0, h / 2);
        const a = i * 1.05;
        const f = add(g, i % 2 ? m.hot : m.flame, x + (i ? Math.cos(a) * size * 0.8 : 0), y + (i ? Math.sin(a) * size * 0.8 : 0), z);
        anims.push((t) => { f.scale.z = 1 + Math.sin(t * 7 + i * 2) * 0.2; });
      }
    };
    const rock = (x: number, y: number, z: number, r: number, tall: number, i: number) => {
      const mesh = add(new THREE.DodecahedronGeometry(r), [m.rock, m.rock2, m.rock3][i % 3], x, y, z);
      mesh.scale.set(1, 0.8 + noise(i) * 0.4, tall);
      mesh.rotation.set((noise(i + 1) - 0.5) * 0.5, (noise(i + 2) - 0.5) * 0.5, noise(i + 3) * 6);
    };
    const flag = (x: number, y: number) => {
      ownerOnly.push(cyl(0.8, 1, 30, m.steel, x, y, 0, 6), box(12, 1, 8, accent(), x + 6, y, 22));
    };

    if (city.type === 'volcano') {
      const COLS = 48, ROWS = 9, H = 78;
      const streams = [21, 27, 35, 10];
      const point = (i: number, j: number) => {
        const u = i / ROWS, col = ((j % COLS) + COLS) % COLS, a = (col / COLS) * PI * 2;
        const ridge = col % 4 === 0 ? 1.18 : col % 2 ? 0.98 : 0.88;
        const r = (66 - 51 * Math.pow(u, 0.8)) * (ridge + (noise(i * 53 + col) - 0.5) * 0.18);
        const z = u * H + (i && i < ROWS ? (noise(col * 7 + i) - 0.5) * 7 : i ? noise(col) * 9 : 0);
        return [Math.cos(a) * r, Math.sin(a) * r, z];
      };
      const rocks: number[][] = [[], [], []], lava: number[] = [], colors: number[] = [];
      for (let i = 0; i < ROWS; i++) for (let j = 0; j < COLS; j++) {
        const shift = Math.round(Math.sin(i * 1.4) * 1.2);
        const side = streams.map((s) => j - s - shift).find((d) => d === 0 || d === 1);
        const q = [[i, j], [i, j + 1], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i + 1, j]];
        q.forEach(([a, b]) => {
          const p = point(a, b);
          if (side === undefined) rocks[(j >> 1) % 3].push(...p);
          else {
            lava.push(...p);
            const c = new THREE.Color(b - j === (side ? 0 : 1) ? '#ffe04a' : '#ff4a00');
            colors.push(c.r, c.g, c.b);
          }
        });
      }
      const geo = (v: number[]) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.Float32BufferAttribute(v, 3));
        g.computeVertexNormals();
        return g;
      };
      rocks.forEach((v, k) => add(geo(v), [m.rock, m.rock2, m.rock3][k]));
      add(geo(lava).setAttribute('color', new THREE.Float32BufferAttribute(colors, 3)), m.stream);
      disc(16, m.lava, 0, 0, H - 2);
      flames(0, 0, H - 2, 8);
      smoke(0, 0, H + 22, 8);
      for (let i = 0; i < 46; i++) {
        const a = i * 2.4, r = 59 + noise(i) * 13;
        if (streams.some((s) => Math.abs(Math.atan2(Math.sin(a - (s / COLS) * PI * 2), Math.cos(a - (s / COLS) * PI * 2))) < 0.13)) continue;
        rock(Math.cos(a) * r, Math.sin(a) * r, 3, 3 + noise(i + 5) * 6, 1.4, i);
      }
      flag(-62, -40);
    } else if (city.type === 'lava-pool') {
      const pool = disc(33, m.lava, 0, 0, 4);
      anims.push((t) => { lavaMap.rotation = t * 0.08; pool.scale.setScalar(1 + Math.sin(t * 2.4) * 0.01); });
      for (let i = 0; i < 20; i++) {
        const a = (i / 20) * PI * 2;
        const back = (Math.sin(a + YAW) + 1) / 2; // taller at the back
        rock(Math.cos(a) * 35, Math.sin(a) * 35, 4, 7 + noise(i) * 3, 0.9 + back * 0.8, i);
      }
      for (let i = 0; i < 44; i++) {
        const a = i * 2.4, r = 41 + noise(i) * 6;
        rock(Math.cos(a) * r, Math.sin(a) * r, 2, 1.5 + noise(i + 7) * 4, 1, i + 1);
      }
      flames(19, 10, 4, 6);
      smoke(19, 10, 28, 6);
      flag(-42, 12);
    } else if (city.type === 'lava-furnace') {
      platform();
      cyl(21, 24, 12, m.dark, 7, 7, 5);
      const profile = [[23, 16], [21, 28], [15, 44], [13.5, 55]].map(([r, z]) => new THREE.Vector2(r, z));
      add(new THREE.LatheGeometry(profile, 14).rotateX(PI / 2), m.steel, 7, 7, 0);
      cyl(15.5, 15.5, 7, m.mid, 7, 7, 53);
      ring(13, 2.5, m.steel, 7, 7, 61);
      disc(11, m.lava, 7, 7, 60.5);
      for (let i = 0; i < 10; i++) box(3, 3, 3, accent(), 7 + Math.cos(i * 0.628) * 15.5, 7 + Math.sin(i * 0.628) * 15.5, 54);
      // furnace mouth and fire basin
      for (const s of [-1, 1]) {
        const jamb = box(5, 6, 22, m.dark, -11 + s * 9, -11 - s * 9, 5);
        jamb.rotation.z = -PI / 4;
      }
      box(28, 7, 5, m.mid, -11, -11, 27).rotation.z = -PI / 4;
      disc(11, m.orange, -10.5, -10.5, 17).rotation.set(PI / 2, 0, -PI / 4, 'ZYX');
      box(26, 26, 5, m.pipe, -14, -14, 5);
      box(21, 21, 1, m.lava, -14, -14, 10);
      flames(-11, -11, 11, 7);
      // side machinery
      box(16, 20, 17, m.mid, -22, 13, 5); box(17, 14, 4, m.steel, -22, 13, 22);
      stack(-23, 4, 6, 22);
      box(1, 6, 9, m.hot, -30.5, 15, 8);
      const drum = (r: number, len: number, mat: THREE.Material, y: number) =>
        add(new THREE.CylinderGeometry(r, r, len, 18), mat, 21, y, 16);
      drum(11, 20, m.steel, -10); drum(12, 4, m.mid, -14); drum(8, 5, m.dark, -21); drum(6, 6, m.mid, -22);
      stack(25, 10, 5, 40);
      crate(5, -27, 7); crate(-28, -8, 5);
    } else if (city.type === 'radiation-warehouse') {
      platform();
      const tower = (x: number, y: number, h: number) => {
        box(15, 15, h, m.steel, x, y, 5);
        box(17, 17, 4, m.mid, x, y, 5);
        box(17, 17, 6, m.mid, x, y, h + 2);
        for (let i = -1; i <= 1; i++) box(3, 13, 2, m.dark, x + i * 5, y, h + 8);
      };
      tower(-7, 20, 58);
      tower(15, 6, 52);
      box(0.6, 3, 40, m.orange, -14.8, 19, 13);
      add(new THREE.PlaneGeometry(10, 10).rotateX(PI / 2).rotateZ(-PI / 2), m.sign, 7.2, 6, 43);
      // Metal pipe run: straight sections, round elbows, bolted flanges where it meets a building.
      const pipe = (r: number, ...points: number[][]) => {
        const v = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
        v.slice(1).forEach((b, i) => {
          const a = v[i], dir = b.clone().sub(a), length = dir.length();
          const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
          const part = (radius: number, len: number, mat: THREE.Material, at: THREE.Vector3) => {
            add(new THREE.CylinderGeometry(radius, radius, len, 14), mat, at.x, at.y, at.z).quaternion.copy(turn);
          };
          part(r, length, m.metal, a.clone().lerp(b, 0.5));
          if (length > 15) part(r * 1.25, 1.2, m.mid, a.clone().lerp(b, 0.5));
          if (i === 0) part(r * 1.45, 1.6, m.dark, a.clone().addScaledVector(dir, 0.8));
          if (i === v.length - 2) part(r * 1.45, 1.6, m.dark, b.clone().addScaledVector(dir, -0.8));
          else add(new THREE.SphereGeometry(r * 1.08, 14, 10), m.metal, b.x, b.y, b.z);
        });
      };
      // pump house that feeds both towers
      box(11, 12, 22, m.mid, -25, 9, 5);
      box(12.5, 13.5, 3, m.steel, -25, 9, 27);
      pipe(2.8, [-19.5, 6, 11], [7.5, 6, 11]);
      pipe(2, [-19.5, 14, 18], [-14.5, 14, 18]);
      pipe(2.4, [-25, 9, 30], [-25, 9, 38], [-25, 24, 38], [-14.5, 24, 38]);
      pipe(2.4, [-3, 12.5, 36], [-3, 7, 36], [7.5, 7, 36]);
      box(13, 11, 27, m.mid, -24, 24, 5);
      ring(3, 1.2, m.dark, -24, 24, 33);
      box(16, 18, 22, m.mid, 23, -16, 5);
      box(18, 20, 3, m.steel, 23, -16, 27);
      stack(22, -12, 3.5, 17, m.dark, 30); stack(27, -20, 3.5, 17, m.dark, 30);
      add(new THREE.CylinderGeometry(7, 7, 9, 16), m.steel, 19, -4, 20);
      // fire pit
      box(25, 25, 0.6, m.lava, -9, -13, 5);
      for (const s of [-1, 1]) {
        box(30, 3, 4, m.slab, -9, -13 + s * 13.5, 5);
        box(3, 24, 4, m.slab, -9 + s * 13.5, -13, 5);
      }
      flames(-6, -10, 6, 5);
      crate(8, -27); crate(-26, -20, 5); crate(9, -6, 5);
    } else {
      platform();
      const profile = [[22, 5], [17, 25], [13.5, 43], [13, 52], [15, 60]].map(([r, z]) => new THREE.Vector2(r, z));
      add(new THREE.LatheGeometry(profile, 24).rotateX(PI / 2), m.steel, 1, 14, 0);
      ring(15, 2.2, m.mid, 1, 14, 60);
      disc(13, m.energyGlow, 1, 14, 56);
      ring(17.5, 1.2, m.dark, 1, 14, 24);
      stack(-23, 5, 7.5, 20); stack(-16, -14, 7.5, 18);
      for (const [x, y] of [[-1, -23], [12, -23]]) {
        cyl(5.5, 5.5, 10, m.steel, x, y, 5);
        add(new THREE.SphereGeometry(5.5, 12, 6, 0, PI * 2, 0, PI / 2).rotateX(PI / 2), m.steel, x, y, 15);
        ring(5.7, 0.6, m.mid, x, y, 11);
      }
      // yellow gantry crane
      for (const y of [-10, -2]) box(3, 3, 36, m.yellow, 25, y, 5);
      for (const z of [39, 45]) box(34, 2, 2, m.yellow, 12, -6, z);
      for (let i = 0; i < 7; i++) box(1.5, 2, 9, m.yellow, -3 + i * 5, -6, 39).rotation.y = i % 2 ? 0.6 : -0.6;
      box(7, 9, 9, accent(), -6, -6, 37);
      box(6, 12, 7, m.dark, 27, -6, 41);
      for (let x = -30; x <= 30; x += 7.5) box(1, 1, 6, m.yellow, x, -31, 5);
      box(61, 1, 1, m.yellow, 0, -31, 11);
      crate(-28, -8); crate(24, -23, 7); crate(29, 14, 5);
    }

    const radius = (city.width * scale) / 2;
    const height = (city.type === 'volcano' ? 120 : city.type === 'lava-pool' ? 40 : 90) * scale;
    const hitMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
    const hit = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, 16).rotateX(PI / 2), hitMaterial);
    hit.rotation.x = -TILT;
    hit.position.set(0, Math.sin(TILT) * height / 2, Math.cos(TILT) * height / 2);
    hit.userData.cityId = city.id;
    group.add(hit);

    // Neutral = the artwork's own colours; owner colours appear on trim (and flags).
    const setOwner = (list: readonly string[] = []) => {
      const owned = list.filter(Boolean);
      accents.forEach((mat, i) => {
        const color = owned.length ? owned[i % owned.length] : undefined;
        mat.color.set(color ?? '#dcae24');
        mat.emissive.set(color ?? '#000000');
        mat.emissiveIntensity = color ? 0.45 : 0;
      });
      ownerOnly.forEach((o) => { o.visible = owned.length > 0; });
    };
    setOwner();
    const animate = (t: number) => anims.forEach((fn) => fn(t));
    animate(0);

    const dispose = () => {
      group.traverse((o: any) => o.geometry?.dispose());
      accents.forEach((mat) => mat.dispose());
      hitMaterial.dispose();
      group.removeFromParent();
    };
    return { group, hit, setOwner, animate, dispose };
  }

  const dispose = () => {
    Object.values(m).forEach((mat) => mat.dispose());
    lavaMap.dispose();
    signMap.dispose();
  };
  return { build: create, dispose };
}
