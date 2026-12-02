import * as THREE from 'three';

export type ZombieModelType =
  | 'walker' | 'runner' | 'brute' | 'spitter' | 'swarm'
  | 'armoured' | 'screamer' | 'bloater' | 'splitter'
  | 'charger' | 'queen' | 'caller';

export type ZombieEliteKind = 'fast' | 'shielded' | 'regenerating' | 'explosive';
export type ZombieAction =
  | 'scream' | 'summon' | 'spit' | 'dash' | 'dodge' | 'recover'
  | 'swell' | 'brace' | 'charge' | 'stun' | 'fan' | 'pool';

export const STYLE = {
  skin: 0xb9c4b2,
  skinTint: 0.28,
  clothSaturation: 0.82,
  limbSaturation: 0.8,
  aoBottom: 0.62,
} as const;

interface ZombieSpec {
  height: number;
  body: number;
  limb: number;
  legH: number;
  legW: number;
  legX: number;
  bodyW: number;
  bodyH: number;
  bodyD: number;
  headW: number;
  headH: number;
  headD: number;
  armLen: number;
  armW: number;
  lean: number;
  reach: number;
  cadence: number;
  swing: number;
  armSwing: number;
  bob: number;
  sway: number;
  stride?: number;
  weight?: number;
  lift?: number;
  twist?: number;
  drag?: number;
  flinch?: number;
  deathStyle?: 'collapse' | 'topple' | 'tumble' | 'pop' | 'deflate' | 'split';
  shadowW?: number;
  neck?: number;
  headFwd?: number;
  reachL?: number;
  reachR?: number;
  spread?: number;
  armAmp?: number;
  tilt?: number;
  armY?: [number, number];
  plateW?: number;
  feet?: boolean;
  noBody?: boolean;
}

export interface ZombieAnimationState {
  dt?: number;
  speed?: number;
  action?: ZombieAction;
  actionT?: number;
  hit?: number;
  hitDir?: number;
  death?: number;
  dodgeDir?: number;
  plateYaw?: number;
  shield?: boolean;
}

interface ZombieRig {
  root: THREE.Group;
  hips: THREE.Group;
  head: THREE.Group;
  arms: THREE.Group[];
  legs: THREE.Group[];
  sacs: THREE.Mesh[];
  lobes: THREE.Mesh[];
  plate?: THREE.Group;
}

export interface ZombieModel {
  type: ZombieModelType;
  group: THREE.Group;
  rig: ZombieRig;
  spec: ZombieSpec;
  baseScale: number;
  phase: number;
  seed: number;
  strideAmplitude: number;
  shadowWidth: number;
  smoothed: Record<string, number>;
  stomp: number;
  lastStep: number;
  frames: number;
  dying?: boolean;
  deathElapsed?: number;
  lastSimulationPosition?: { x: number; y: number };
  elite?: {
    ring: THREE.Mesh;
    icon: THREE.Group;
  };
  effects: {
    ring?: THREE.Mesh;
    shield?: THREE.Group;
  };
}

export const ZOMBIE_TYPES: readonly ZombieModelType[] = [
  'walker', 'runner', 'brute', 'spitter', 'swarm', 'armoured',
  'screamer', 'bloater', 'splitter', 'charger', 'queen', 'caller',
];

export const OUTLINE = 0x20243a;

const geometries = {
  sphereHi: paint(new THREE.SphereGeometry(0.5, 8, 6)),
  sphereMid: paint(new THREE.SphereGeometry(0.5, 8, 4)),
  sphereLo: paint(new THREE.SphereGeometry(0.5, 8, 3)),
  sphereMin: paint(new THREE.SphereGeometry(0.5, 5, 3)),
  cylinder: paint(new THREE.CylinderGeometry(0.5, 0.5, 1, 5)),
  cone: paint(new THREE.ConeGeometry(0.5, 1, 5)),
  coneSmall: paint(new THREE.ConeGeometry(0.5, 1, 4)),
  box: paint(new THREE.BoxGeometry(1, 1, 1)),
  disc: paint(new THREE.CircleGeometry(0.5, 6), false),
  quad: paint(new THREE.PlaneGeometry(1, 1), false),
  ring: new THREE.RingGeometry(0.46, 0.5, 14),
  octahedron: new THREE.OctahedronGeometry(0.5, 0),
  dome: new THREE.SphereGeometry(0.5, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2),
};

const materialCache = new Map<string, THREE.MeshLambertMaterial>();

function paint(geometry: THREE.BufferGeometry, gradient = true): THREE.BufferGeometry {
  const positions = geometry.attributes.position;
  let low = Infinity;
  let high = -Infinity;
  for (let i = 0; i < positions.count; i += 1) {
    low = Math.min(low, positions.getY(i));
    high = Math.max(high, positions.getY(i));
  }
  const colors = new Float32Array(positions.count * 3);
  for (let i = 0; i < positions.count; i += 1) {
    const height = gradient ? (positions.getY(i) - low) / (high - low || 1) : 1;
    const value = gradient ? STYLE.aoBottom + (1 - STYLE.aoBottom) * Math.pow(height, 0.8) : 1;
    colors[i * 3] = value;
    colors[i * 3 + 1] = value;
    colors[i * 3 + 2] = value;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function hsl(hex: number): [number, number, number] {
  const red = ((hex >> 16) & 255) / 255;
  const green = ((hex >> 8) & 255) / 255;
  const blue = (hex & 255) / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const light = (max + min) / 2;
  const delta = max - min;
  if (delta === 0) return [0, 0, light];
  const saturation = delta / (1 - Math.abs(2 * light - 1));
  let hue = max === red
    ? ((green - blue) / delta) % 6
    : max === green
      ? (blue - red) / delta + 2
      : (red - green) / delta + 4;
  hue = (hue / 6 + 1) % 1;
  return [hue, saturation, light];
}

function fromHsl(hue: number, saturation: number, light: number): number {
  const chroma = (1 - Math.abs(2 * light - 1)) * saturation;
  const x = chroma * (1 - Math.abs((hue * 6) % 2 - 1));
  const offset = light - chroma / 2;
  const rgb = [
    [chroma, x, 0], [x, chroma, 0], [0, chroma, x],
    [0, x, chroma], [x, 0, chroma], [chroma, 0, x],
  ][Math.floor(hue * 6) % 6];
  const channel = (value: number) => Math.round((value + offset) * 255);
  return (channel(rgb[0]) << 16) | (channel(rgb[1]) << 8) | channel(rgb[2]);
}

function tone(hex: number, saturation: number, lightness: number): number {
  const [hue, sat, light] = hsl(hex);
  return fromHsl(hue, clamp(sat * saturation, 0, 1), clamp(light * lightness, 0, 1));
}

function mixHex(first: number, second: number, amount: number): number {
  const channel = (shift: number) => Math.round(
    ((first >> shift) & 255) * (1 - amount) + ((second >> shift) & 255) * amount,
  );
  return (channel(16) << 16) | (channel(8) << 8) | channel(0);
}

function material(hex: number, emissive = 0x000000, intensity = 0): THREE.MeshLambertMaterial {
  const key = `${hex}|${emissive}|${intensity}`;
  let result = materialCache.get(key);
  if (!result) {
    result = new THREE.MeshLambertMaterial({
      color: hex,
      vertexColors: true,
      emissive,
      emissiveIntensity: intensity,
    });
    materialCache.set(key, result);
  }
  return result;
}

const SPEC: Record<ZombieModelType, ZombieSpec> = {
  walker: { height: 38, body: 0x69d6b5, limb: 0x245b58, legH: 0.26, legW: 0.12, legX: 0.1, bodyW: 0.44, bodyH: 0.32, bodyD: 0.36, headW: 0.56, headH: 0.48, headD: 0.48, armLen: 0.3, armW: 0.1, armY: [0.82, 0.7], lean: 0.26, reach: 0.5, reachL: 0.8, reachR: 0.32, headFwd: 0.1, cadence: 4, swing: 0.4, armSwing: 0.5, bob: 0.012, sway: 0.08, tilt: 0.14 },
  runner: { height: 24, body: 0xffad5c, limb: 0x87452f, legH: 0.36, legW: 0.09, legX: 0.08, bodyW: 0.26, bodyH: 0.26, bodyD: 0.24, headW: 0.44, headH: 0.4, headD: 0.38, armLen: 0.34, armW: 0.07, lean: 0.62, reach: 0.6, cadence: 11, swing: 0.9, armSwing: 1, bob: 0.02, sway: 0.03 },
  brute: { height: 42, body: 0xff718a, limb: 0x762f50, legH: 0.2, legW: 0.19, legX: 0.17, bodyW: 0.9, bodyH: 0.5, bodyD: 0.6, headW: 0.38, headH: 0.32, headD: 0.34, armLen: 0.4, armW: 0.22, lean: 0.22, reach: 0.3, neck: 0.78, spread: 0.34, cadence: 3, swing: 0.35, armSwing: 0.35, bob: 0.02, sway: 0.1 },
  spitter: { height: 26, body: 0xa98bff, limb: 0x493c82, legH: 0.18, legW: 0.1, legX: 0.08, bodyW: 0.3, bodyH: 0.3, bodyD: 0.26, headW: 0.7, headH: 0.6, headD: 0.55, armLen: 0.24, armW: 0.08, lean: 0.28, reach: 1, cadence: 4, swing: 0.35, armSwing: 0.2, bob: 0.01, sway: 0.05, feet: false },
  swarm: { height: 12, body: 0xd5e85b, limb: 0x58652a, legH: 0.16, legW: 0.08, legX: 0.08, bodyW: 0.3, bodyH: 0.22, bodyD: 0.26, headW: 0.46, headH: 0.4, headD: 0.4, armLen: 0.22, armW: 0.06, lean: 0.45, reach: 0.6, cadence: 15, swing: 0.8, armSwing: 0.8, bob: 0.03, sway: 0.1, feet: false },
  armoured: { height: 30, body: 0x62b8f2, limb: 0x28527b, legH: 0.22, legW: 0.15, legX: 0.13, bodyW: 0.72, bodyH: 0.46, bodyD: 0.45, headW: 0.4, headH: 0.36, headD: 0.36, armLen: 0.3, armW: 0.16, lean: 0.02, reach: 0.2, plateW: 1.3, cadence: 3.5, swing: 0.3, armSwing: 0.4, bob: 0.01, sway: 0.04 },
  screamer: { height: 36, body: 0xffc96b, limb: 0x80552c, legH: 0.36, legW: 0.08, legX: 0.07, bodyW: 0.28, bodyH: 0.4, bodyD: 0.22, headW: 0.4, headH: 0.62, headD: 0.4, armLen: 0.4, armW: 0.06, lean: 0.06, reach: 0.3, cadence: 4, swing: 0.35, armSwing: 0.5, bob: 0.01, sway: 0.05 },
  bloater: { height: 22, body: 0x65d98a, limb: 0x285f45, legH: 0.12, legW: 0.14, legX: 0.2, bodyW: 1, bodyH: 0.9, bodyD: 0.85, headW: 0.4, headH: 0.34, headD: 0.34, armLen: 0.22, armW: 0.14, lean: 0.1, reach: 0.3, cadence: 2.6, swing: 0.25, armSwing: 0.3, bob: 0.01, sway: 0.08 },
  splitter: { height: 24, body: 0x54d6e8, limb: 0x245b70, legH: 0.2, legW: 0.11, legX: 0.12, bodyW: 0.52, bodyH: 0.38, bodyD: 0.34, headW: 0.5, headH: 0.42, headD: 0.42, armLen: 0.26, armW: 0.1, lean: 0.1, reach: 0.45, cadence: 4, swing: 0.35, armSwing: 0.5, bob: 0.012, sway: 0.05, noBody: true },
  charger: { height: 44, body: 0xff5874, limb: 0x5b1f34, legH: 0.2, legW: 0.18, legX: 0.2, bodyW: 0.95, bodyH: 0.46, bodyD: 0.62, headW: 0.5, headH: 0.44, headD: 0.46, armLen: 0.36, armW: 0.2, lean: 0.35, reach: 0.6, cadence: 3, swing: 0.3, armSwing: 0.4, bob: 0.015, sway: 0.06 },
  queen: { height: 40, body: 0xb8f05a, limb: 0x2c5a2e, legH: 0.22, legW: 0.1, legX: 0.09, bodyW: 0.5, bodyH: 0.42, bodyD: 0.36, headW: 0.5, headH: 0.44, headD: 0.42, armLen: 0.3, armW: 0.09, lean: 0.1, reach: 0.5, cadence: 3.5, swing: 0.3, armSwing: 0.3, bob: 0.01, sway: 0.05, feet: false },
  caller: { height: 42, body: 0xb58bff, limb: 0x6b4fb0, legH: 0.36, legW: 0.09, legX: 0.08, bodyW: 0.32, bodyH: 0.42, bodyD: 0.24, headW: 0.42, headH: 0.62, headD: 0.4, armLen: 0.42, armW: 0.07, lean: 0.04, reach: 0.2, cadence: 3.5, swing: 0.3, armSwing: 0.4, bob: 0.01, sway: 0.04 },
};

const MOTION: Record<ZombieModelType, Required<Pick<ZombieSpec, 'stride' | 'weight' | 'lift' | 'twist' | 'drag' | 'flinch' | 'deathStyle' | 'shadowW'>>> = {
  walker: { stride: 22, weight: 0.35, lift: 0.2, twist: 0.1, drag: 0.3, flinch: 1, deathStyle: 'collapse', shadowW: 22 },
  runner: { stride: 26, weight: 0.12, lift: 0.3, twist: 0.12, drag: 0, flinch: 1.2, deathStyle: 'tumble', shadowW: 13 },
  brute: { stride: 20, weight: 1, lift: 0.12, twist: 0.1, drag: 0, flinch: 0.45, deathStyle: 'topple', shadowW: 36 },
  spitter: { stride: 14, weight: 0.3, lift: 0.2, twist: 0.08, drag: 0, flinch: 1, deathStyle: 'collapse', shadowW: 18 },
  swarm: { stride: 9, weight: 0.05, lift: 0.3, twist: 0.15, drag: 0, flinch: 1.5, deathStyle: 'pop', shadowW: 9 },
  armoured: { stride: 18, weight: 0.8, lift: 0.12, twist: 0.08, drag: 0, flinch: 0.5, deathStyle: 'topple', shadowW: 28 },
  screamer: { stride: 24, weight: 0.3, lift: 0.2, twist: 0.08, drag: 0, flinch: 1, deathStyle: 'collapse', shadowW: 15 },
  bloater: { stride: 12, weight: 0.9, lift: 0.1, twist: 0.08, drag: 0, flinch: 0.6, deathStyle: 'deflate', shadowW: 28 },
  splitter: { stride: 16, weight: 0.4, lift: 0.2, twist: 0.08, drag: 0, flinch: 1, deathStyle: 'split', shadowW: 20 },
  charger: { stride: 26, weight: 1, lift: 0.12, twist: 0.08, drag: 0, flinch: 0.3, deathStyle: 'topple', shadowW: 38 },
  queen: { stride: 20, weight: 0.4, lift: 0.2, twist: 0.08, drag: 0, flinch: 0.6, deathStyle: 'collapse', shadowW: 26 },
  caller: { stride: 22, weight: 0.35, lift: 0.2, twist: 0.08, drag: 0, flinch: 0.6, deathStyle: 'collapse', shadowW: 18 },
};

type GeometryKey = keyof typeof geometries;

function part(
  parent: THREE.Object3D,
  geometry: GeometryKey,
  mat: THREE.Material,
  position: [number, number, number],
  scale: [number, number, number],
  rotation: [number, number, number] = [0, 0, 0],
): THREE.Mesh {
  const mesh = new THREE.Mesh(geometries[geometry], mat);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  mesh.rotation.set(...rotation);
  parent.add(mesh);
  return mesh;
}

function addFace(head: THREE.Group, c: ZombieSpec, dark: THREE.MeshLambertMaterial, type: ZombieModelType): void {
  const cy = c.headH * 0.38;
  const ex = c.headW * (type === 'swarm' ? 0.24 : 0.22);
  const ey = c.headH * 0.04;
  const eyeSize = c.headH * (type === 'swarm' ? 0.3 : type === 'screamer' || type === 'caller' ? 0.17 : 0.2);
  const irisColors: Partial<Record<ZombieModelType, number>> = {
    walker: 0xffe3a6, runner: 0xffe0b0, brute: 0xffc0c8, spitter: 0xe6ff7a,
    swarm: 0xffffa0, armoured: 0xcfeaff, screamer: 0xfff0b0, bloater: 0xd9ff9a,
    splitter: 0xc4f6ff, charger: 0xffd0d6, queen: 0xf6ffb0, caller: 0xf1e6ff,
  };
  const iris = material(irisColors[type] ?? 0xffe3a6, irisColors[type] ?? 0xffe3a6, 0.75);
  const brows: Partial<Record<ZombieModelType, number>> = {
    runner: 0.45, brute: 0.5, armoured: 0.4, splitter: 0.35, charger: 0.5,
  };
  for (const side of [-1, 1]) {
    const x = side * ex;
    const z = c.headD * 0.53;
    part(head, 'disc', dark, [x, cy + ey, z], [eyeSize * 1.3, eyeSize * 1.45, 1]);
    part(head, 'disc', iris, [x, cy + ey - eyeSize * 0.05, z + 0.006], [eyeSize * 0.62, eyeSize * 0.62, 1]);
    if (brows[type]) {
      part(head, 'quad', dark, [x, cy + ey + eyeSize * 1.05, z + 0.01], [eyeSize * 1.6, eyeSize * 0.3, 1], [0, 0, side * brows[type]!]);
    }
  }
  const mouthZ = c.headD * 0.53 + 0.006;
  if (type === 'screamer' || type === 'caller') {
    part(head, 'disc', dark, [0, cy - c.headH * 0.2, mouthZ], [c.headH * 0.28, c.headH * 0.34, 1]);
  } else if (type === 'runner' || type === 'swarm') {
    part(head, 'disc', dark, [0, cy - c.headH * 0.2, mouthZ], [c.headH * 0.26, c.headH * 0.18, 1]);
  } else if (type === 'spitter' || type === 'bloater' || type === 'queen') {
    part(head, 'disc', dark, [0, cy - c.headH * 0.2, mouthZ], [c.headH * 0.2, c.headH * 0.17, 1]);
  } else {
    part(head, 'quad', dark, [0, cy - c.headH * 0.2, mouthZ], [c.headH * 0.16, c.headH * 0.035, 1]);
  }
  if (['spitter', 'screamer', 'queen'].includes(type)) {
    for (const side of [-1, 1]) {
      part(head, 'disc', material(0xff9db5), [side * c.headW * 0.33, cy - c.headH * 0.12, mouthZ], [c.headH * 0.13, c.headH * 0.08, 1]);
    }
  }
}

function build(type: ZombieModelType): ZombieRig {
  const c = SPEC[type];
  const skin = material(mixHex(STYLE.skin, c.body, STYLE.skinTint));
  const cloth = material(tone(c.body, STYLE.clothSaturation, 0.96));
  const limb = material(tone(c.limb, STYLE.limbSaturation, 0.95));
  const dark = material(OUTLINE);
  const root = new THREE.Group();
  const rig: ZombieRig = { root, hips: new THREE.Group(), head: new THREE.Group(), arms: [], legs: [], sacs: [], lobes: [] };

  rig.hips.position.y = c.legH;
  root.add(rig.hips);
  const feet = c.feet !== false;
  const footH = 0.05;
  const legHeight = feet ? c.legH - footH : c.legH;
  for (const side of [-1, 1]) {
    const leg = new THREE.Group();
    leg.position.set(side * c.legX, c.legH, 0);
    root.add(leg);
    part(leg, 'cylinder', limb, [0, -legHeight / 2, 0], [c.legW, legHeight, c.legW]);
    if (feet) part(leg, 'box', dark, [0, -c.legH + footH / 2, c.legW * 0.3], [c.legW * 1.35, footH, c.legW * 1.9]);
    rig.legs.push(leg);
  }
  if (!c.noBody) part(rig.hips, 'sphereLo', cloth, [0, c.bodyH / 2 - 0.02, 0], [c.bodyW, c.bodyH, c.bodyD]);

  rig.head.position.set(0, c.bodyH * (c.neck ?? 0.9), c.headFwd ?? (type === 'charger' ? 0.16 : 0.05));
  rig.hips.add(rig.head);
  part(rig.head, type === 'brute' || type === 'bloater' || type === 'splitter' || type === 'charger' || type === 'queen' ? 'sphereMid' : 'sphereHi', skin,
    [0, c.headH * 0.38, 0], [c.headW, c.headH, c.headD]);
  addFace(rig.head, c, dark, type);

  for (const [index, side] of [-1, 1].entries()) {
    const arm = new THREE.Group();
    arm.position.set(side * (c.bodyW / 2 + c.armW * 0.3), c.bodyH * (type === 'bloater' ? 0.6 : 0.78), 0);
    if (type === 'walker') arm.position.y = c.bodyH * (index === 0 ? 0.82 : 0.7);
    rig.hips.add(arm);
    part(arm, 'cylinder', limb, [0, -c.armLen / 2, 0], [c.armW, c.armLen, c.armW]);
    rig.arms.push(arm);
  }

  if (type === 'walker') {
    part(rig.hips, 'disc', material(0xe6c07b), [0.07, c.bodyH * 0.5, c.bodyD * 0.47], [0.1, 0.1, 1]);
    part(rig.head, 'cone', limb, [-c.headW * 0.12, c.headH * 0.86, 0], [0.07, 0.14, 0.07], [0, 0, 0.3]);
  } else if (type === 'runner') {
    part(rig.hips, 'coneSmall', limb, [0, c.bodyH * 0.45, -c.bodyD * 0.5], [0.09, 0.22, 0.09], [-Math.PI / 2, 0, 0]);
  } else if (type === 'brute') {
    for (const side of [-1, 1]) part(rig.hips, 'cone', material(0xa84a74), [side * c.bodyW * 0.46, c.bodyH * 0.88, 0], [0.11, 0.17, 0.11], [0, 0, -side * 0.7]);
    part(rig.hips, 'cylinder', material(0xc9a36b), [0, c.bodyH * 0.32, 0], [c.bodyW * 0.9, 0.09, c.bodyD * 0.9]);
  } else if (type === 'spitter') {
    const sacMat = material(0xd9ee6e, 0xb6d84a, 0.6);
    for (const [x, y] of [[-0.12, 0], [0, 0.06], [0.12, 0]]) {
      const sac = part(rig.hips, 'sphereMin', sacMat, [x, c.bodyH * 0.8 + y, c.bodyD * 0.4], [0.12, 0.12, 0.12]);
      sac.userData.baseScale = sac.scale.clone();
      rig.sacs.push(sac);
    }
  } else if (type === 'swarm') {
    part(rig.hips, 'cone', limb, [0, c.bodyH * 0.75, -c.bodyD * 0.42], [0.1, 0.2, 0.1], [-1.1, 0, 0]);
  } else if (type === 'armoured') {
    rig.plate = new THREE.Group();
    rig.plate.position.set(0, c.bodyH * 0.45, c.bodyD * 0.5 + 0.03);
    rig.hips.add(rig.plate);
    part(rig.plate, 'cylinder', material(0xbfd3e6), [0, 0, 0], [c.bodyW * (c.plateW ?? 1.25), 0.1, c.bodyH * 0.85], [Math.PI / 2, 0, 0]);
    for (const side of [-1, 1]) {
      part(rig.head, 'coneSmall', material(0xbfd3e6), [side * c.headW * 0.33, c.headH * 0.8, 0], [0.07, 0.17, 0.07], [0, 0, -side * 0.6]);
    }
  } else if (type === 'screamer') {
    for (const side of [-1, 1]) part(rig.head, 'coneSmall', material(0xe0a64a), [side * c.headW * 0.5, c.headH * 0.48, -0.02], [0.07, 0.2, 0.07], [0, 0, -side * 0.9]);
    part(rig.hips, 'sphereMin', material(0xffe3a0, 0xffc96b, 0.4), [0, c.bodyH * 0.68, c.bodyD * 0.42], [0.14, 0.14, 0.1]);
  } else if (type === 'bloater') {
    const glowMat = material(0xb6f5a0, 0x8ee87a, 0.5);
    part(rig.hips, 'sphereMin', glowMat, [c.bodyW * 0.26, c.bodyH * 0.52, c.bodyD * 0.4], [0.2, 0.2, 0.14]);
  } else if (type === 'splitter') {
    for (const side of [-1, 1]) {
      const lobeScale = side < 0
        ? [c.bodyW * 0.7, 0.38, c.bodyD] as [number, number, number]
        : [c.bodyW * 0.62, 0.34, c.bodyD * 0.92] as [number, number, number];
      const lobe = part(rig.hips, 'sphereLo', side < 0 ? cloth : material(tone(c.body, 0.9, 1.12)), [side * c.bodyW * 0.23, 0.17, 0], lobeScale);
      lobe.userData.baseY = lobe.position.y;
      lobe.userData.baseX = lobe.position.x;
      rig.lobes.push(lobe);
    }
    part(rig.hips, 'quad', dark, [0, 0.19, c.bodyD * 0.5 * 0.75 + 0.02], [0.022, 0.26, 1]);
  } else if (type === 'charger') {
    for (const side of [-1, 1]) {
      part(rig.head, 'cone', material(0xfff0d0), [side * c.headW * 0.38, c.headH * 0.66, c.headD * 0.18], [0.1, 0.3, 0.1], [1, 0, -side * 0.5]);
      part(rig.hips, 'sphereMin', material(0x8a2c48), [side * c.bodyW * 0.5, c.bodyH * 0.82, 0], [0.22, 0.18, 0.22]);
    }
  } else if (type === 'queen') {
    const crown = material(0xd8ff7a, 0xb8f05a, 0.35);
    for (const [x, length, tilt] of [[-0.12, 0.18, 0.3], [0, 0.25, 0], [0.12, 0.18, -0.3]] as [number, number, number][]) {
      part(rig.head, 'cone', crown, [x, c.headH * 0.86, 0], [0.08, length, 0.08], [0, 0, tilt]);
    }
    for (const side of [-1, 1]) {
      const sac = part(rig.hips, 'sphereMin', material(0xd9ee6e, 0xb6d84a, 0.6), [side * c.bodyW * 0.52, c.bodyH * 0.5, 0], [0.2, 0.22, 0.2]);
      sac.userData.baseScale = sac.scale.clone();
      rig.sacs.push(sac);
    }
  } else if (type === 'caller') {
    for (const side of [-1, 1]) part(rig.head, 'coneSmall', material(0xe4d4ff), [side * c.headW * 0.3, c.headH * 0.86, 0], [0.07, 0.22, 0.07], [0, 0, -side * 0.5]);
    part(rig.hips, 'cylinder', material(0xe4d4ff), [0, c.bodyH * 0.86, -0.01], [c.bodyW * 1.55, 0.08, c.bodyD * 1.3]);
  }
  return rig;
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function createZombie(type: ZombieModelType, collisionRadius?: number): ZombieModel {
  if (!SPEC[type]) throw new Error(`Unknown zombie type: ${type}`);
  const spec = SPEC[type];
  const rig = build(type);
  const group = new THREE.Group();
  group.add(rig.root);
  rig.root.updateMatrixWorld(true);
  const bounds = new THREE.Box3().setFromObject(rig.root);
  const baseScale = spec.height / (bounds.max.y - bounds.min.y);
  rig.root.scale.setScalar(baseScale);
  rig.root.position.y = -bounds.min.y * baseScale;

  if (collisionRadius) {
    rig.root.updateMatrixWorld(true);
    const fitted = new THREE.Box3().setFromObject(rig.root);
    const halfWidth = Math.max(fitted.max.x - fitted.min.x, fitted.max.z - fitted.min.z) / 2;
    if (halfWidth > collisionRadius * 1.15) console.warn(`[zombie:${type}] visual half-width ${halfWidth.toFixed(1)} exceeds collision radius ${collisionRadius}`);
  }

  const effects: ZombieModel['effects'] = {};
  if (type === 'screamer' || type === 'caller') {
    const ring = new THREE.Mesh(geometries.ring, new THREE.MeshBasicMaterial({ color: type === 'caller' ? 0xe4d4ff : 0xffe3a0, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = spec.height * 0.8;
    ring.visible = false;
    effects.ring = ring;
    group.add(ring);
  }
  if (type === 'caller') {
    const shield = new THREE.Group();
    const dome = new THREE.Mesh(geometries.dome, new THREE.MeshBasicMaterial({ color: 0xb58bff, transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide }));
    dome.scale.setScalar(spec.height * 1.1);
    const halo = new THREE.Mesh(geometries.ring, new THREE.MeshBasicMaterial({ color: 0xe4d4ff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.3;
    halo.scale.setScalar(spec.height * 1.1);
    shield.add(dome, halo);
    shield.visible = false;
    effects.shield = shield;
    group.add(shield);
  }

  const stride = MOTION[type].stride;
  const legLength = spec.legH * baseScale;
  const strideAmplitude = clamp(stride / (2 * Math.PI * legLength), 0.18, 0.85);
  return {
    type,
    group,
    rig,
    spec,
    baseScale,
    phase: Math.random(),
    seed: Math.random() * 10,
    strideAmplitude,
    shadowWidth: MOTION[type].shadowW,
    smoothed: {},
    stomp: 0,
    lastStep: 0,
    frames: 0,
    effects,
  };
}

export function triCount(zombie: ZombieModel): number {
  let triangles = 0;
  zombie.rig.root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.visible) return;
    const geometry = object.geometry;
    triangles += (geometry.index?.count ?? geometry.attributes.position.count) / 3;
  });
  return triangles;
}

export const KNOWN_ACTIONS = new Set<ZombieAction>([
  'scream', 'summon', 'spit', 'dash', 'dodge', 'recover',
  'swell', 'brace', 'charge', 'stun', 'fan', 'pool',
]);

export const EXPECTED_ACTIONS: Partial<Record<ZombieModelType, readonly ZombieAction[]>> = {
  runner: ['dash'],
  spitter: ['spit'],
  swarm: ['dodge', 'recover'],
  screamer: ['scream'],
  bloater: ['swell'],
  charger: ['brace', 'charge', 'stun', 'recover'],
  queen: ['fan', 'pool'],
  caller: ['summon'],
};

const auditState: Record<string, { frames: number; seen: Set<string> }> = {};
const warnedActions = new Set<string>();

export function resetAudit(): void {
  for (const key of Object.keys(auditState)) delete auditState[key];
  warnedActions.clear();
}

export function auditWiring(): string[] {
  const messages: string[] = [];
  for (const [type, audit] of Object.entries(auditState)) {
    if (audit.frames > 600 && !audit.seen.has('moving')) {
      messages.push(`${type}: speed never > 0 in ${audit.frames} frames (gait input unwired?)`);
    }
    for (const action of EXPECTED_ACTIONS[type as ZombieModelType] ?? []) {
      if (!audit.seen.has(action) && audit.frames > 1800) {
        messages.push(`${type}: action '${action}' never received in ${audit.frames} frames`);
      }
    }
  }
  return messages;
}

const sstep = (a: number, b: number, value: number): number => {
  const t = clamp((value - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const smooth = (zombie: ZombieModel, key: string, target: number, dt: number, rate: number): number => {
  const current = zombie.smoothed[key] ?? target;
  const next = current + (target - current) * (1 - Math.exp(-rate * dt));
  zombie.smoothed[key] = next;
  return next;
};

function envelope(progress: number): { wind: number; impact: number; hold: number } {
  return {
    wind: sstep(0, 0.35, progress) * (1 - sstep(0.35, 0.5, progress)),
    impact: sstep(0.32, 0.42, progress) * (1 - sstep(0.5, 0.75, progress)),
    hold: sstep(0, 0.35, progress) * (1 - sstep(0.65, 1, progress)),
  };
}

export function updateZombie(zombie: ZombieModel, state: ZombieAnimationState, time: number): void {
  const c = zombie.spec;
  const motion = MOTION[zombie.type];
  const dt = clamp(state.dt ?? 0.016, 0, 0.05);
  const speed = Math.max(0, state.speed ?? 0);
  const action = state.action ?? null;
  const actionT = clamp(state.actionT ?? 0.5, 0, 1);
  const audit = auditState[zombie.type] ?? (auditState[zombie.type] = { frames: 0, seen: new Set<string>() });
  audit.frames += 1;
  zombie.frames += 1;
  if (speed > 1) audit.seen.add('moving');
  if ((state.hit ?? 0) > 0) audit.seen.add('hit');
  if ((state.death ?? 0) > 0) audit.seen.add('death');
  if (action) {
    audit.seen.add(action);
    if (!KNOWN_ACTIONS.has(action) && !warnedActions.has(action)) {
      warnedActions.add(action);
      console.warn(`[zombie] unknown action '${action}'`);
    }
  }

  const phaseMultiplier = action === 'dash' || action === 'charge' ? 1.5 : 1;
  zombie.phase += (speed * dt * phaseMultiplier) / motion.stride;
  const phase = zombie.phase * Math.PI * 2;
  const steps = [Math.sin(phase), Math.sin(phase + Math.PI)];
  const stepIndex = Math.floor(zombie.phase * 2 + 0.5);
  const movementTarget = clamp(speed / 8, 0, 1);
  const movement = smooth(zombie, 'movement', movementTarget, dt, 8);
  const idle = 1 - movement;
  if (stepIndex !== zombie.lastStep) {
    zombie.lastStep = stepIndex;
    if (movement > 0.3) zombie.stomp = Math.max(zombie.stomp, 0.3 + 0.7 * motion.weight);
  }
  zombie.stomp *= Math.exp(-dt * 10);

  const reachL = c.reachL ?? c.reach;
  const reachR = c.reachR ?? c.reach;
  const actionEnvelope = action ? envelope(actionT) : { wind: 0, impact: 0, hold: 0 };
  const p = {
    lean: c.lean * (1 - 0.4 * idle),
    headX: 0,
    headY: 0,
    headZ: c.tilt ?? 0,
    hipsZ: steps[0] * c.sway * movement + Math.sin(time * 0.8 + zombie.seed) * 0.025 * idle,
    twist: -steps[0] * motion.twist * movement,
    y: (1 - Math.abs(steps[0])) * c.bob * movement,
    z: 0,
    sx: 1,
    sy: 1 + Math.sin(time * 2.2 + zombie.seed) * (0.012 + 0.015 * idle),
    ax: [-reachL * (1 - 0.6 * idle), -reachR * (1 - 0.6 * idle)] as [number, number],
    az: [-(c.spread ?? 0.18), c.spread ?? 0.18] as [number, number],
    swing: (c.armAmp ?? 0.6) * zombie.strideAmplitude * movement,
    legK: 1,
    paw: 0,
  };

  p.sy *= 1 - 0.06 * zombie.stomp * (0.5 + motion.weight);
  p.sx *= 1 + 0.03 * zombie.stomp;
  p.y -= 0.02 * zombie.stomp * motion.weight;
  if (action === 'recover') {
    p.y -= 0.04 * actionEnvelope.hold;
    p.lean += 0.15 * actionEnvelope.hold;
    p.headX += 0.25 * actionEnvelope.hold;
    p.swing *= 1 - actionEnvelope.hold;
  }

  if (action === 'dash' && zombie.type === 'runner') {
    p.lean += 0.3;
    p.swing *= 1.6;
  }
  if (action === 'spit' && zombie.type === 'spitter') {
    p.lean += -0.2 * actionEnvelope.wind + 0.45 * actionEnvelope.impact;
    p.ax[0] -= 0.8 * actionEnvelope.hold;
    p.ax[1] -= 0.8 * actionEnvelope.hold;
    p.swing *= 1 - actionEnvelope.hold;
    const sacScale = 1 + 0.3 * actionEnvelope.wind - 0.2 * actionEnvelope.impact;
    zombie.rig.sacs.forEach((sac, i) => {
      sac.scale.copy(sac.userData.baseScale).multiplyScalar(sacScale * (1 + 0.1 * Math.sin(time * 14 + i * 1.5)));
    });
  } else if (zombie.type === 'spitter') {
    zombie.rig.sacs.forEach((sac, i) => {
      sac.scale.copy(sac.userData.baseScale).multiplyScalar(1 + 0.03 * Math.sin(time * 3 + i * 1.5));
    });
  }
  if (action === 'dodge' && zombie.type === 'swarm') {
    p.hipsZ -= (state.dodgeDir ?? 0) * 0.7 * (1 - sstep(0, 0.6, actionT));
    p.y -= 0.02;
    p.lean += 0.15;
  }
  if (zombie.type === 'armoured' && zombie.rig.plate) {
    zombie.rig.plate.rotation.y = smooth(zombie, 'plateYaw', clamp(state.plateYaw ?? 0, -0.5, 0.5), dt, 8);
  }
  if (action === 'scream' && zombie.type === 'screamer') {
    const inhale = sstep(0, 0.3, actionT) * (1 - sstep(0.3, 0.4, actionT));
    const scream = sstep(0.3, 0.42, actionT) * (1 - sstep(0.75, 1, actionT));
    p.lean += 0.22 * inhale - 0.6 * scream;
    p.headX += 0.3 * inhale - 0.85 * scream;
    p.sx *= 1 + 0.12 * inhale;
    p.sy *= 1 + 0.12 * inhale;
    p.ax[0] -= 1.2 * scream;
    p.ax[1] -= 1.2 * scream;
    p.swing *= 1 - scream;
    p.legK *= 1 - 0.7 * scream;
    p.headZ += Math.sin(time * 40) * 0.05 * scream;
    if (zombie.effects.ring) {
      zombie.effects.ring.visible = scream > 0.02;
      const progress = sstep(0.35, 0.95, actionT);
      zombie.effects.ring.scale.setScalar(c.height * (0.3 + 0.6 * progress));
      (zombie.effects.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - progress);
    }
  } else if (zombie.type === 'screamer' && zombie.effects.ring) {
    zombie.effects.ring.visible = false;
  }
  if (action === 'swell' && zombie.type === 'bloater') {
    const swell = sstep(0, 0.9, actionT);
    p.sx *= 1 + 0.35 * swell;
    p.sy *= 1 + 0.35 * swell;
    p.hipsZ += Math.sin(time * 50) * 0.05 * swell;
  } else if (zombie.type === 'bloater') {
    p.hipsZ += Math.sin(time * 3 + zombie.seed) * 0.04 * idle;
  }
  if (zombie.type === 'splitter') {
    const sway = Math.sin(time * 3 + zombie.seed);
    p.headZ += sway * 0.08;
    zombie.rig.lobes.forEach((lobe, i) => { lobe.position.y = lobe.userData.baseY + (i ? -sway : sway) * 0.015; });
  }
  if (zombie.type === 'charger') {
    if (action === 'brace') {
      const brace = sstep(0, 0.5, actionT);
      p.lean += 0.3 * brace;
      p.headX += 0.3 * brace;
      p.y -= 0.04 * brace;
      p.paw = brace;
      p.swing *= 1 - brace;
      p.legK *= 1 - brace;
      p.ax[0] += (0.5 - p.ax[0]) * brace;
      p.ax[1] += (0.5 - p.ax[1]) * brace;
    } else if (action === 'charge') {
      p.lean += 0.4;
      p.headX += 0.25;
      p.swing = 0;
      p.ax[0] = p.ax[1] = 0.8;
    } else if (action === 'stun') {
      p.headZ += Math.sin(time * 14) * 0.35 * (1 - actionT * 0.5);
      p.lean = -0.15;
      p.hipsZ += Math.sin(time * 9) * 0.08;
      p.swing = 0;
      p.ax[0] = p.ax[1] = 0;
      p.legK = 0;
    }
  }
  if (zombie.type === 'queen') {
    if (action === 'fan') {
      p.az[0] += (-1.15 - p.az[0]) * actionEnvelope.hold;
      p.az[1] += (1.15 - p.az[1]) * actionEnvelope.hold;
      p.ax[0] += (-0.5 - p.ax[0]) * actionEnvelope.hold;
      p.ax[1] += (-0.5 - p.ax[1]) * actionEnvelope.hold;
      p.lean += 0.15 * actionEnvelope.wind - 0.1 * actionEnvelope.hold;
      p.swing *= 1 - actionEnvelope.hold;
    } else if (action === 'pool') {
      const crouch = sstep(0, 0.4, actionT) * (1 - sstep(0.8, 1, actionT));
      p.y -= 0.06 * crouch;
      p.lean += 0.35 * crouch;
      p.headX += 0.2 * crouch;
      p.swing *= 1 - crouch;
      p.ax[0] += (-1 - p.ax[0]) * crouch;
      p.ax[1] += (-1 - p.ax[1]) * crouch;
    }
    zombie.rig.sacs.forEach((sac, i) => {
      sac.scale.copy(sac.userData.baseScale).multiplyScalar(1 + 0.06 * Math.sin(time * 3 + i));
    });
  }
  if (zombie.type === 'caller') {
    if (action === 'summon') {
      p.ax[0] = p.ax[1] = -2.6;
      p.az[0] = -0.3;
      p.az[1] = 0.3;
    }
    if (zombie.effects.ring && action === 'summon') {
      const progress = (time * 1.5) % 1;
      zombie.effects.ring.visible = true;
      zombie.effects.ring.scale.setScalar(c.height * (0.3 + 0.4 * progress));
      (zombie.effects.ring.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - progress);
    } else if (zombie.effects.ring) {
      zombie.effects.ring.visible = false;
    }
    if (zombie.effects.shield) {
      zombie.effects.shield.visible = !!state.shield;
      zombie.effects.shield.rotation.y = time * 0.5;
    }
  }
  if (zombie.type === 'walker') {
    p.ax[0] -= Math.sin(time * 2 + zombie.seed) * 0.06;
    p.headY += Math.sin(time * 1.1 + zombie.seed) * 0.12 * idle;
  }

  const headTrail = smooth(zombie, 'headTrail', -p.hipsZ * 0.8, dt, 8);
  p.headZ += headTrail;
  p.headY -= p.twist * 0.8;
  const poseRate = 16 - 9 * motion.weight;
  for (const key of ['lean', 'hipsZ', 'twist', 'y', 'z', 'sx', 'sy'] as const) {
    p[key] = smooth(zombie, key, p[key], dt, poseRate);
  }
  p.headX = smooth(zombie, 'headX', p.headX, dt, poseRate * 0.7);
  p.headY = smooth(zombie, 'headY', p.headY, dt, poseRate * 0.7);
  p.headZ = smooth(zombie, 'headZ', p.headZ, dt, poseRate * 0.7);
  for (let i = 0; i < 2; i += 1) {
    p.ax[i] = smooth(zombie, `ax${i}`, p.ax[i], dt, poseRate * 0.8);
    p.az[i] = smooth(zombie, `az${i}`, p.az[i], dt, poseRate * 0.8);
  }

  const hit = clamp(state.hit ?? 0, 0, 1);
  const hitForce = motion.flinch * hit;
  const hitDirection = state.hitDir ?? 0;
  p.lean -= 0.35 * Math.cos(hitDirection) * hitForce;
  p.hipsZ += 0.3 * Math.sin(hitDirection) * hitForce;
  p.headX -= 0.3 * Math.cos(hitDirection) * hitForce;
  p.sy *= 1 - 0.08 * hitForce;
  let scaleX = 1 + 0.06 * hitForce;
  let scaleY = 1 - 0.08 * hitForce;
  let rootRotation = 0;
  let legScale = 1;
  const death = clamp(state.death ?? 0, 0, 1);
  if (death > 0) {
    switch (motion.deathStyle) {
      case 'collapse':
        legScale = 1 - 0.5 * death;
        p.y -= c.legH * 0.5 * death;
        p.lean += 0.9 * sstep(0, 0.6, death);
        p.headX += 0.5 * death;
        p.swing = 0;
        break;
      case 'topple':
        rootRotation = -1.4 * death * death;
        break;
      case 'tumble':
        rootRotation = 2.8 * sstep(0, 0.7, death);
        break;
      case 'pop':
        scaleX *= 1 + 0.3 * Math.sin(clamp(death * 3, 0, 1) * Math.PI);
        scaleY *= 1 + 0.3 * Math.sin(clamp(death * 3, 0, 1) * Math.PI);
        break;
      case 'deflate':
        scaleY *= 1 - 0.45 * death;
        scaleX *= 1 + 0.3 * death;
        break;
      case 'split':
        zombie.rig.lobes.forEach((lobe, i) => {
          lobe.position.x = lobe.userData.baseX + (i ? 1 : -1) * 0.25 * death;
        });
        break;
    }
    const shrink = 1 - sstep(0.75, 1, death);
    scaleX *= shrink;
    scaleY *= shrink;
  }

  zombie.rig.hips.rotation.set(p.lean, p.twist, p.hipsZ);
  zombie.rig.hips.position.set(0, c.legH * legScale + p.y, p.z);
  zombie.rig.hips.scale.set(p.sx, p.sy, p.sx);
  zombie.rig.head.rotation.set(p.headX, p.headY, p.headZ);
  for (let i = 0; i < 2; i += 1) {
    zombie.rig.arms[i].rotation.set(p.ax[i] + steps[i] * p.swing, 0, p.az[i]);
    const drag = i === 1 ? 1 - motion.drag : 1;
    const lift = Math.max(0, Math.cos(phase + i * Math.PI)) * motion.lift * movement * drag;
    zombie.rig.legs[i].rotation.x = -steps[i] * zombie.strideAmplitude * movement * drag * p.legK +
      (i === 0 ? Math.sin(time * 12) * 0.5 * p.paw : 0);
    zombie.rig.legs[i].scale.y = (1 - lift * p.legK) * legScale;
  }
  zombie.rig.root.rotation.x = rootRotation;
  zombie.rig.root.scale.set(zombie.baseScale * scaleX, zombie.baseScale * scaleY, zombie.baseScale * scaleX);
  zombie.group.visible = death < 1;
  if (zombie.elite) {
    zombie.elite.icon.position.y = c.height + 6 + Math.sin(time * 3) * 1.2;
    zombie.elite.icon.rotation.y = time * 2;
  }
}

export function applyElite(zombie: ZombieModel, kind: ZombieEliteKind, radius = zombie.spec.height * 0.5): void {
  clearElite(zombie);
  const colors: Record<ZombieEliteKind, number> = {
    fast: 0xffd166,
    shielded: 0x74aaff,
    regenerating: 0x77d68b,
    explosive: 0xff7b52,
  };
  const material = new THREE.MeshBasicMaterial({ color: colors[kind], transparent: true, opacity: 0.85, depthWrite: false });
  const ring = new THREE.Mesh(geometries.ring, material);
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.2;
  ring.scale.setScalar(radius * 2.2);
  const icon = new THREE.Group();
  const size = zombie.spec.height * 0.16;
  if (kind === 'regenerating') {
    for (const scale of [[1, 0.32, 0.32], [0.32, 1, 0.32]] as [number, number, number][]) {
      const bar = new THREE.Mesh(geometries.box, material);
      bar.scale.set(scale[0] * size, scale[1] * size, scale[2] * size);
      icon.add(bar);
    }
  } else {
    const geometry = kind === 'explosive' ? geometries.octahedron : kind === 'fast' ? geometries.coneSmall : geometries.sphereLo;
    const mark = new THREE.Mesh(geometry, material);
    mark.scale.setScalar(size);
    icon.add(mark);
  }
  zombie.group.add(ring, icon);
  zombie.elite = { ring, icon };
}

export function clearElite(zombie: ZombieModel): void {
  if (!zombie.elite) return;
  zombie.group.remove(zombie.elite.ring, zombie.elite.icon);
  zombie.elite = undefined;
}
