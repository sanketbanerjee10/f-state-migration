import * as THREE from 'three';
import type { SiegeGate, SiegeOperation } from './SiegeRules';
import { getSiegeGateAnimationState } from './SiegeGateAnimation';

export const SIEGE_GATE_SPAWN_DURATION_SECONDS = 0.7;
export const SIEGE_GATE_LABEL_REVEAL_DURATION_SECONDS = 0.36;

export type SiegeGateVisualType =
  | 'add'
  | 'multiply'
  | 'subtract'
  | 'divide'
  | 'special'
  | 'neutral';

type GateVisualState = 'spawn' | 'idle' | 'collect' | 'reject' | 'done';

interface GateUniforms {
  [uniform: string]: THREE.IUniform;
  readonly uColor: { value: THREE.Color };
  readonly uColor2: { value: THREE.Color };
  readonly uTime: { value: number };
  readonly uIntensity: { value: number };
  readonly uDissolve: { value: number };
  readonly uAlpha: { value: number };
  readonly uType: { value: number };
  readonly uAspect: { value: number };
  readonly uTier: { value: number };
}

interface GuideUniforms {
  [uniform: string]: THREE.IUniform;
  readonly uColor: { value: THREE.Color };
  readonly uTime: { value: number };
  readonly uIntensity: { value: number };
  readonly uDir: { value: number };
  readonly uAlpha: { value: number };
}

export interface SiegeGateVisualOptions {
  readonly type: SiegeGateVisualType;
  readonly text: string;
  readonly color: string;
  readonly tier: 1 | 2 | 3;
  readonly width: number;
  readonly height?: number;
  readonly delay?: number;
  readonly phase?: number;
}

export interface SiegeGatePostVisual {
  readonly group: THREE.Group;
  update(timeSeconds: number): void;
}

export function getSiegeGatePostBoundaries(
  gates: readonly Pick<SiegeGate, 'lane' | 'span'>[],
  laneCount: number,
): number[] {
  if (gates.length === 0) return [];

  const boundaries: number[] = [];
  for (let boundary = 0; boundary <= laneCount; boundary += 1) {
    const insideGate = gates.some((gate) => (
      gate.lane < boundary && boundary < gate.lane + (gate.span ?? 1)
    ));
    if (!insideGate) boundaries.push(boundary);
  }
  return boundaries;
}

const GATE_TYPE_IDS: Readonly<Record<SiegeGateVisualType, number>> = {
  add: 0,
  multiply: 1,
  subtract: 2,
  divide: 3,
  special: 4,
  neutral: 5,
};

const GATE_TYPE_COLORS: Readonly<Record<SiegeGateVisualType, string>> = {
  add: '#4fbf7f',
  multiply: '#d9a441',
  subtract: '#c8505a',
  divide: '#8a63c8',
  special: '#4aa8c8',
  neutral: '#8794a3',
};

const GATE_TYPE_SECONDARY_COLORS: Readonly<Record<SiegeGateVisualType, string>> = {
  add: '#9fe0b8',
  multiply: '#f0cf8a',
  subtract: '#e69aa1',
  divide: '#c2a8e8',
  special: '#9ad4e8',
  neutral: '#c3ccd6',
};

const PANEL_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const PANEL_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform vec3 uColor2;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uDissolve;
  uniform float uAlpha;
  uniform float uType;
  uniform float uAspect;
  uniform float uTier;
  varying vec2 vUv;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    float n = noise(vUv * vec2(18.0, 11.0) + 3.0);
    float dissolveField = n * 0.75 + (1.0 - vUv.y) * 0.25;
    float cut = uDissolve * 1.05;
    if (dissolveField < cut) discard;
    float burn = (1.0 - smoothstep(cut, cut + 0.07, dissolveField)) *
      step(0.001, uDissolve);

    float edge = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
    float edgeWidth = mix(0.035, 0.055, clamp((uTier - 1.0) * 0.5, 0.0, 1.0));
    float rim = 1.0 - smoothstep(0.0, edgeWidth, edge);
    float gradient = mix(0.45, 0.12, vUv.y);
    float pattern = 0.0;
    float highlight = 0.0;

    if (uType < 0.5) {
      float stripe = (vUv.y + abs(vUv.x - 0.5) * 0.6) * 5.0 - uTime * 0.5;
      float flow = fract(stripe);
      pattern = smoothstep(0.0, 0.08, flow) *
        (1.0 - smoothstep(0.08, 0.3, flow));
    } else if (uType < 1.5) {
      vec2 p = vec2(vUv.x * uAspect, vUv.y) * 5.0;
      vec2 q = abs(fract(p) - 0.5);
      pattern = (1.0 - smoothstep(0.0, 0.05, abs(q.x + q.y - 0.5))) * 0.6;
      float sweep = fract(vUv.x * 0.7 + vUv.y * 0.5 - uTime * 0.2);
      highlight = smoothstep(0.0, 0.05, sweep) *
        (1.0 - smoothstep(0.05, 0.18, sweep));
    } else if (uType < 2.5) {
      float stripe = fract((vUv.x * uAspect + vUv.y) * 2.5 + uTime * 0.2);
      pattern = step(0.5, stripe) * 0.55;
      highlight = step(
        0.975,
        hash(vec2(floor(vUv.y * 22.0), floor(uTime * 9.0)))
      );
    } else if (uType < 3.5) {
      float row = floor(vUv.y * 16.0);
      float block = step(0.78, hash(vec2(row, floor(uTime * 2.0))));
      float scan = 0.5 + 0.5 * sin(vUv.y * 240.0 + uTime * 4.0);
      pattern = block * 0.6 + scan * 0.15;
    } else if (uType < 4.5) {
      vec2 grid = vUv * vec2(9.0 * uAspect, 9.0);
      float cell = hash(floor(grid));
      float twinkle = pow(max(0.0, sin(uTime * 1.6 + cell * 6.28)), 10.0);
      float distanceToCell = length(fract(grid) - 0.5);
      pattern = twinkle * (1.0 - smoothstep(0.0, 0.28, distanceToCell)) *
        step(0.6, cell) * 1.2;
    } else {
      pattern = (0.5 + 0.5 * sin(vUv.y * 200.0)) * 0.15;
    }

    vec3 color = uColor * (0.22 + gradient * 0.7 + pattern * 0.22 +
      rim * 0.78) * (1.0 + uIntensity * 0.35);
    color += uColor2 * highlight * 0.22;
    color += vec3(1.0, 0.85, 0.6) * burn * 0.9;
    color = clamp(color, 0.0, 1.0);
    float alpha = (0.30 + gradient * 0.14 + pattern * 0.07 + rim * 0.35 +
      highlight * 0.08 + uIntensity * 0.10) * uAlpha;
    alpha = max(alpha, burn * uAlpha * 0.8);

    gl_FragColor = vec4(color, clamp(alpha, 0.0, 1.0));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const GUIDE_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uTime;
  uniform float uIntensity;
  uniform float uDir;
  uniform float uAlpha;
  varying vec2 vUv;
  void main() {
    float stripe = vUv.y * 4.0 + abs(vUv.x - 0.5) * 2.2 -
        uTime * 0.8 * uDir;
    float flow = fract(stripe);
    float chevron = smoothstep(0.0, 0.1, flow) *
      (1.0 - smoothstep(0.1, 0.32, flow));
    float sideFade = smoothstep(0.0, 0.18, vUv.x) *
      (1.0 - smoothstep(0.82, 1.0, vUv.x));
    float alpha = chevron * vUv.y * sideFade *
      (0.12 + uIntensity * 0.25) * uAlpha;
    gl_FragColor = vec4(uColor, alpha);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

function randomBetween(min: number, max: number): number {
  return Math.random() * (max - min) + min;
}

interface GateLabelData {
  text: string;
  hex: string;
}

function drawLabel(canvas: HTMLCanvasElement, { text, hex }: GateLabelData): void {
  const { width, height } = canvas;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to draw a Siege gate label.');
  context.clearRect(0, 0, width, height);

  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.lineJoin = 'round';
  let fontSize = 250;
  context.font = `900 ${fontSize}px "Rubik", "Arial Black", "Segoe UI", system-ui, sans-serif`;
  const maxWidth = width - 90;
  const textWidth = context.measureText(text).width;
  if (textWidth > maxWidth) {
    fontSize = Math.floor(fontSize * (maxWidth / textWidth));
    context.font = `900 ${fontSize}px "Rubik", "Arial Black", "Segoe UI", system-ui, sans-serif`;
  }
  context.lineWidth = Math.max(12, fontSize * 0.075);
  context.strokeStyle = 'rgba(9,13,19,0.88)';
  context.strokeText(text, width / 2, height / 2 + 8);
  context.lineWidth = Math.max(2, fontSize * 0.018);
  context.strokeStyle = hex;
  context.strokeText(text, width / 2, height / 2 + 8);
  context.fillStyle = '#ffffff';
  context.fillText(text, width / 2, height / 2 + 8);
}

function makeHazardTexture(color: THREE.Color, repeatX: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 16;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create a Siege gate hazard stripe.');
  context.fillStyle = '#1a0e10';
  context.fillRect(0, 0, 64, 16);
  context.fillStyle = `#${color.getHexString()}`;
  for (let x = -16; x < 80; x += 32) {
    context.beginPath();
    context.moveTo(x, 16);
    context.lineTo(x + 16, 16);
    context.lineTo(x + 32, 0);
    context.lineTo(x + 16, 0);
    context.closePath();
    context.fill();
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(repeatX, 1);
  return texture;
}

export function getSiegeGateVisualType(
  operation: SiegeOperation,
  value: number,
): SiegeGateVisualType {
  switch (operation) {
    case 'add':
      return 'add';
    case 'mul':
    case 'pow':
      return 'multiply';
    case 'sub':
      return 'subtract';
    case 'div':
      return 'divide';
    case 'pct':
      return value < 0 ? 'subtract' : 'multiply';
    case 'sqrt':
    case 'mod':
    case 'fact':
    case 'log':
    case 'abs':
    case 'sin':
    case 'fib':
      return 'special';
  }
}

export function getSiegeGateVisualColor(type: SiegeGateVisualType): string {
  return GATE_TYPE_COLORS[type];
}

export function getSiegeGateVisualTier(
  operation: SiegeOperation,
  value: number,
): 1 | 2 | 3 {
  const magnitude = Math.abs(value);
  let tierTwoThreshold = 5;
  let tierThreeThreshold = 10;

  if (operation === 'mul' || operation === 'pow') {
    tierTwoThreshold = 1.5;
    tierThreeThreshold = 3;
  } else if (operation === 'div') {
    tierTwoThreshold = 2;
    tierThreeThreshold = 4;
  } else if (operation === 'pct') {
    tierTwoThreshold = 40;
    tierThreeThreshold = 100;
  }

  if (magnitude >= tierThreeThreshold) return 3;
  if (magnitude >= tierTwoThreshold) return 2;
  return 1;
}

export class SiegeGateVisual {
  readonly group = new THREE.Group();
  readonly type: SiegeGateVisualType;
  readonly tier: 1 | 2 | 3;
  readonly gateIndex: number;
  readonly width: number;
  readonly uniforms: GateUniforms;
  readonly guideUniforms: GuideUniforms;
  readonly hazardTexture: THREE.CanvasTexture | null;
  readonly barMaterial: THREE.MeshBasicMaterial;
  readonly bracketMaterial: THREE.MeshBasicMaterial;
  readonly labelMaterial: THREE.MeshBasicMaterial;
  readonly label: THREE.Mesh;
  readonly frame = new THREE.Group();

  private readonly phase: number;
  private readonly labelTexture: THREE.CanvasTexture;
  private readonly labelCanvas: HTMLCanvasElement;
  private readonly labelData: GateLabelData;
  private readonly bursts: Array<{
    readonly points: THREE.Points;
    readonly geometry: THREE.BufferGeometry;
    readonly material: THREE.PointsMaterial;
    readonly positions: Float32Array;
    readonly velocities: readonly THREE.Vector3[];
    readonly origin: THREE.Vector3;
    elapsedSeconds: number;
    readonly lifetimeSeconds: number;
  }> = [];
  private readonly panelMaterial: THREE.ShaderMaterial;
  private readonly guideMaterial: THREE.ShaderMaterial;
  private readonly barBaseColor: THREE.Color;
  private readonly barDim: number;
  private readonly height: number;
  private spawnElapsedSeconds = -0;
  private collectElapsedSeconds = 0;
  private rejectElapsedSeconds = 0;
  private revealElapsedSeconds = 0;
  private revealText: string | null = null;
  private hasRevealedText = false;
  private approachIntensity = 0;
  private state: GateVisualState = 'spawn';
  private isFinished = false;
  private reducedMotion = false;

  constructor(
    {
      type,
      text,
      color: colorHex,
      tier,
      width,
      height = 2.4,
      delay = 0,
      phase = 0,
    }: SiegeGateVisualOptions,
    gateIndex = 0,
  ) {
    const color = new THREE.Color(colorHex);
    const color2 = new THREE.Color(GATE_TYPE_SECONDARY_COLORS[type]);
    const y0 = 0.3;
    const y1 = y0 + height;
    const centerY = y0 + height / 2;

    this.type = type;
    this.tier = tier;
    this.gateIndex = gateIndex;
    this.group.userData.gateIndex = gateIndex;
    this.width = width;
    this.height = height;
    this.phase = phase;
    this.spawnElapsedSeconds = -delay;
    this.barDim = type === 'neutral' ? 0.78 : 1;
    this.barBaseColor = color.clone();
    this.group.scale.y = 0.001;
    this.group.add(this.frame);

    this.uniforms = {
      uColor: { value: color },
      uColor2: { value: color2 },
      uTime: { value: 0 },
      uIntensity: { value: 0 },
      uDissolve: { value: 0 },
      uAlpha: { value: 0 },
      uType: { value: GATE_TYPE_IDS[type] },
      uAspect: { value: width / height },
      uTier: { value: tier },
    };
    this.panelMaterial = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: PANEL_VERTEX_SHADER,
      fragmentShader: PANEL_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(width, height),
      this.panelMaterial,
    );
    panel.position.y = centerY;
    this.group.add(panel);

    this.hazardTexture = type === 'subtract' ? makeHazardTexture(color, width * 2) : null;
    this.barMaterial = new THREE.MeshBasicMaterial({
      color: this.barBaseColor.clone().multiplyScalar(0.9),
      map: this.hazardTexture,
      toneMapped: false,
    });
    const barGeometry = new THREE.BoxGeometry(width, type === 'subtract' ? 0.12 : 0.06, 0.1);
    const topBar = new THREE.Mesh(barGeometry, this.barMaterial);
    const bottomBar = new THREE.Mesh(barGeometry, this.barMaterial);
    topBar.position.y = y1;
    bottomBar.position.y = y0;
    this.frame.add(topBar, bottomBar);

    this.bracketMaterial = new THREE.MeshBasicMaterial({
      color: color2.clone().multiplyScalar(0.86),
      toneMapped: false,
    });
    const bracketLength = 0.42;
    const bracketThickness = 0.08;
    const horizontalGeometry = new THREE.BoxGeometry(
      bracketLength,
      bracketThickness,
      bracketThickness,
    );
    const verticalGeometry = new THREE.BoxGeometry(
      bracketThickness,
      bracketLength,
      bracketThickness,
    );
    for (const sideX of [-1, 1]) {
      for (const sideY of [-1, 1]) {
        const cornerX = (sideX * width) / 2;
        const cornerY = sideY > 0 ? y1 : y0;
        const horizontal = new THREE.Mesh(horizontalGeometry, this.bracketMaterial);
        const vertical = new THREE.Mesh(verticalGeometry, this.bracketMaterial);
        horizontal.position.set(
          cornerX - (sideX * bracketLength) / 2,
          cornerY,
          0,
        );
        vertical.position.set(
          cornerX,
          cornerY - (sideY * bracketLength) / 2,
          0,
        );
        this.frame.add(horizontal, vertical);
      }
    }

    this.labelData = { text, hex: colorHex };
    this.labelCanvas = document.createElement('canvas');
    this.labelCanvas.width = 768;
    this.labelCanvas.height = 384;
    drawLabel(this.labelCanvas, this.labelData);
    this.labelTexture = new THREE.CanvasTexture(this.labelCanvas);
    this.labelTexture.colorSpace = THREE.SRGBColorSpace;
    this.labelTexture.anisotropy = 8;
    this.labelMaterial = new THREE.MeshBasicMaterial({
      map: this.labelTexture,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const labelWidth = Math.min(width * 0.92, height * 0.85 * 2);
    this.label = new THREE.Mesh(
      new THREE.PlaneGeometry(labelWidth, labelWidth * 0.5),
      this.labelMaterial,
    );
    this.label.position.set(0, centerY, -0.08);
    this.label.rotation.y = Math.PI;
    this.label.renderOrder = 10;
    this.group.add(this.label);

    this.guideUniforms = {
      uColor: { value: color.clone() },
      uTime: this.uniforms.uTime,
      uIntensity: this.uniforms.uIntensity,
      uDir: { value: type === 'subtract' || type === 'divide' ? -1 : 1 },
      uAlpha: { value: 0 },
    };
    this.guideMaterial = new THREE.ShaderMaterial({
      uniforms: this.guideUniforms,
      vertexShader: PANEL_VERTEX_SHADER,
      fragmentShader: GUIDE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const guideGeometry = new THREE.PlaneGeometry(width * 0.9, 7);
    guideGeometry.rotateX(-Math.PI / 2);
    const guide = new THREE.Mesh(guideGeometry, this.guideMaterial);
    guide.position.set(0, 0.2, -3.5);
    this.group.add(guide);
  }

  get finished(): boolean {
    return this.isFinished;
  }

  setLabel(patch: Partial<GateLabelData>): void {
    if (patch.text !== undefined) this.labelData.text = patch.text;
    if (patch.hex !== undefined) this.labelData.hex = patch.hex;
    this.revealText = null;
    drawLabel(this.labelCanvas, this.labelData);
    this.labelTexture.needsUpdate = true;
  }

  revealLabel(text: string): void {
    if (this.reducedMotion) {
      this.setLabel({ text });
      return;
    }
    this.revealText = text;
    this.revealElapsedSeconds = 0;
    this.hasRevealedText = false;
  }

  update(
    deltaSeconds: number,
    timeSeconds: number,
    proximity = 0,
    aligned = false,
    reducedMotion = false,
  ): void {
    if (this.isFinished) return;
    this.reducedMotion = reducedMotion;
    if (reducedMotion && this.revealText !== null) {
      this.setLabel({ text: this.revealText });
    }
    this.uniforms.uTime.value = timeSeconds;

    if (reducedMotion && (this.state === 'collect' || this.state === 'reject')) {
      this.#finish();
      return;
    }

    if (this.state === 'spawn') {
      this.spawnElapsedSeconds += deltaSeconds;
      if (this.spawnElapsedSeconds >= 0) {
        const progress = reducedMotion
          ? 1
          : Math.min(1, this.spawnElapsedSeconds / SIEGE_GATE_SPAWN_DURATION_SECONDS);
        this.group.scale.y = reducedMotion
          ? 1
          : Math.max(0.001, this.#outBack(progress));
        this.uniforms.uAlpha.value = reducedMotion ? 1 : Math.min(1, progress * 1.4);
        this.guideUniforms.uAlpha.value = this.uniforms.uAlpha.value;
        if (progress >= 1) this.state = 'idle';
      }
    }

    const animationTime = reducedMotion ? 0 : timeSeconds;
    if (reducedMotion) this.uniforms.uTime.value = 0;
    if (this.state === 'spawn' || this.state === 'idle') {
      const target = proximity * (aligned ? 1 : 0.35);
      this.approachIntensity +=
        (target - this.approachIntensity) * (1 - Math.exp(-8 * deltaSeconds));
      const ambient = getSiegeGateAnimationState(
        animationTime,
        null,
        reducedMotion,
        this.phase,
      ).ambientPulse;
      this.uniforms.uIntensity.value = THREE.MathUtils.clamp(
        this.approachIntensity + (ambient - 0.5) * 0.04,
        0,
        1,
      );

      const alignedPulse = aligned && !reducedMotion
        ? 0.05 * Math.sin(animationTime * 6)
        : 0;
      this.barMaterial.color
        .copy(this.barBaseColor)
        .multiplyScalar(
          Math.min(1, 0.78 + this.approachIntensity * 0.16 + alignedPulse) *
          this.barDim,
        );
      this.bracketMaterial.color
        .copy(this.uniforms.uColor2.value)
        .multiplyScalar(
          Math.min(1, 0.76 + this.approachIntensity * 0.16 + alignedPulse) *
          this.barDim,
        );

      const bob = reducedMotion ? 0 : Math.sin(animationTime * 2.2 + this.phase);
      this.label.scale.setScalar(1 + this.approachIntensity * 0.08);
      this.label.position.y = 0.3 + this.height / 2 + bob * 0.02;

      if (this.hazardTexture) this.hazardTexture.offset.x = -(animationTime * 0.4) % 1;
    }

    if (this.state === 'collect') {
      this.collectElapsedSeconds += deltaSeconds;
      const collectProgress = Math.min(1, this.collectElapsedSeconds / 0.6);
      const animation = getSiegeGateAnimationState(
        this.collectElapsedSeconds,
        0,
        reducedMotion,
        this.phase,
      );
      this.uniforms.uDissolve.value = collectProgress * collectProgress;
      this.frame.scale.x = Math.max(0.001, 1 - collectProgress * collectProgress);
      this.guideUniforms.uAlpha.value = 0;
      this.label.position.y =
        0.3 + this.height / 2 + collectProgress * 1.8;
      this.label.scale.setScalar(1.2 + collectProgress * 0.7);
      this.labelMaterial.opacity = 1 - Math.min(1, this.collectElapsedSeconds / 0.8);
      this.group.scale.setScalar(1 - animation.recoil * 0.015);
      if (this.collectElapsedSeconds >= 0.9) this.state = 'done';
    }

    if (this.state === 'reject') {
      this.rejectElapsedSeconds += deltaSeconds;
      const progress = Math.min(1, this.rejectElapsedSeconds / 0.45);
      const eased = progress * progress;
      this.group.scale.y = Math.max(0.001, 1 - eased);
      this.uniforms.uAlpha.value = 1 - progress;
      this.labelMaterial.opacity = 1 - progress;
      this.guideUniforms.uAlpha.value = 1 - progress;
      if (progress >= 1) this.state = 'done';
    }

    this.updateLabelReveal(deltaSeconds);
    this.#updateBursts(deltaSeconds);
    if (this.state === 'done' && this.bursts.length === 0) this.#finish();
  }

  collect(): void {
    if (this.state === 'collect' || this.state === 'reject' || this.state === 'done') return;
    if (this.reducedMotion) {
      this.#finish();
      return;
    }
    this.state = 'collect';
    this.collectElapsedSeconds = 0;
    this.#spawnBurst();
  }

  reject(): void {
    if (this.state === 'collect' || this.state === 'reject' || this.state === 'done') return;
    if (this.reducedMotion) {
      this.#finish();
      return;
    }
    this.state = 'reject';
    this.rejectElapsedSeconds = 0;
  }

  getLabelWorldPosition(target = new THREE.Vector3()): THREE.Vector3 {
    return this.label.getWorldPosition(target);
  }

  private updateLabelReveal(deltaSeconds: number): void {
    if (this.revealText === null) return;

    this.revealElapsedSeconds = Math.min(
      SIEGE_GATE_LABEL_REVEAL_DURATION_SECONDS,
      this.revealElapsedSeconds + deltaSeconds,
    );
    const progress =
      this.revealElapsedSeconds / SIEGE_GATE_LABEL_REVEAL_DURATION_SECONDS;
    if (!this.hasRevealedText && progress >= 0.5) {
      this.labelData.text = this.revealText;
      drawLabel(this.labelCanvas, this.labelData);
      this.labelTexture.needsUpdate = true;
      this.hasRevealedText = true;
    }

    this.label.scale.x *= Math.max(0.04, Math.abs(Math.cos(progress * Math.PI)));
    if (progress >= 1) this.revealText = null;
  }

  dispose(): void {
    this.group.removeFromParent();
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    this.group.traverse((object) => {
      if (!(object instanceof THREE.Mesh || object instanceof THREE.Points)) return;
      geometries.add(object.geometry);
      const objectMaterials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of objectMaterials) {
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof THREE.Texture) textures.add(value);
        }
      }
    });
    for (const texture of textures) texture.dispose();
    for (const geometry of geometries) geometry.dispose();
    for (const material of materials) material.dispose();
    this.bursts.length = 0;
  }

  #outBack(progress: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * (progress - 1) ** 3 + c1 * (progress - 1) ** 2;
  }

  #spawnBurst(): void {
    const count = 30 + this.tier * 10;
    const origin = this.label.position.clone();
    const positions = new Float32Array(count * 3);
    const velocities = Array.from({ length: count }, () =>
      new THREE.Vector3(
        randomBetween(-3.5, 3.5),
        randomBetween(1.5, 6.5),
        randomBetween(-3.5, 3.5),
      ));
    for (let index = 0; index < count; index += 1) {
      positions.set([origin.x, origin.y, origin.z], index * 3);
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const material = new THREE.PointsMaterial({
      color: this.uniforms.uColor2.value,
      size: 0.14,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
    });
    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);
    this.bursts.push({
      points,
      geometry,
      material,
      positions,
      velocities,
      origin,
      elapsedSeconds: 0,
      lifetimeSeconds: 0.75,
    });
  }

  #updateBursts(deltaSeconds: number): void {
    for (let index = this.bursts.length - 1; index >= 0; index -= 1) {
      const burst = this.bursts[index]!;
      burst.elapsedSeconds += deltaSeconds;
      const progress = Math.min(1, burst.elapsedSeconds / burst.lifetimeSeconds);
      for (let particle = 0; particle < burst.velocities.length; particle += 1) {
        const velocity = burst.velocities[particle]!;
        burst.positions[particle * 3] =
          burst.origin.x + velocity.x * burst.elapsedSeconds;
        burst.positions[particle * 3 + 1] =
          burst.origin.y + velocity.y * burst.elapsedSeconds -
          4.5 * burst.elapsedSeconds ** 2;
        burst.positions[particle * 3 + 2] =
          burst.origin.z + velocity.z * burst.elapsedSeconds;
      }
      burst.geometry.getAttribute('position').needsUpdate = true;
      burst.material.opacity = 1 - progress;
      if (progress >= 1) {
        this.group.remove(burst.points);
        burst.geometry.dispose();
        burst.material.dispose();
        this.bursts.splice(index, 1);
      }
    }
  }

  #finish(): void {
    this.state = 'done';
    this.isFinished = true;
    this.group.visible = false;
    for (const burst of this.bursts) {
      this.group.remove(burst.points);
      burst.geometry.dispose();
      burst.material.dispose();
    }
    this.bursts.length = 0;
  }
}

export function createSiegeGatePost(height = 3.3): SiegeGatePostVisual {
  const group = new THREE.Group();
  const bodyMaterial = new THREE.MeshStandardMaterial({
    color: '#0b1a22',
    metalness: 0.65,
    roughness: 0.35,
  });
  const stripMaterial = new THREE.MeshBasicMaterial({
    color: '#6fb8c4',
    toneMapped: false,
  });
  const capMaterial = new THREE.MeshBasicMaterial({
    color: '#9ad4e8',
    toneMapped: false,
  });

  const body = new THREE.Mesh(
    new THREE.BoxGeometry(0.34, height, 0.34),
    bodyMaterial,
  );
  body.position.y = height / 2;
  const base = new THREE.Mesh(
    new THREE.BoxGeometry(0.6, 0.25, 0.6),
    bodyMaterial,
  );
  base.position.y = 0.125;
  const collar = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.12, 0.46),
    bodyMaterial,
  );
  collar.position.y = height - 0.1;
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, height * 0.7, 0.02),
    stripMaterial,
  );
  strip.position.set(0, height / 2, 0.18);
  const cap = new THREE.Mesh(
    new THREE.BoxGeometry(0.22, 0.14, 0.22),
    capMaterial,
  );
  cap.position.y = height + 0.05;
  group.add(body, base, collar, strip, cap);

  return {
    group,
    update(timeSeconds) {
      capMaterial.color
        .set('#9ad4e8')
        .multiplyScalar(0.84 + Math.sin(timeSeconds * 2.5) * 0.06);
      stripMaterial.color
        .set('#6fb8c4')
        .multiplyScalar(0.82 + Math.sin(timeSeconds * 1.5) * 0.05);
    },
  };
}
