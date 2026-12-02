import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { SiegeRenderFrame, SiegeRenderer } from './SiegeEngine';
import {
  getSiegeGateColor,
  getSiegeGateBounds,
  getSiegeGateScrollSpeed,
} from './SiegeEngine';
import { fitTankModel, disposeTankModel } from '../rendering/three/TankModel';
import {
  clearElite,
  createZombie,
  updateZombie,
} from '../rendering/three/ZombieModels';
import type { ZombieModel } from '../rendering/three/ZombieModels';
import { getSiegeTankFormation, getSiegeDisplayedUnitCount } from './SiegeCombat';
import { formatSiegeCount } from './SiegeFormatting';
import type { SiegeElement, SiegeGate, SiegeLevel } from './SiegeRules';
import {
  SIEGE_ZOMBIE_DEATH_DURATION_SECONDS,
  type SiegeHordeVisual,
} from './SiegeHorde';

const ROAD_WIDTH = 18;
const ROAD_LENGTH = 8000;
const FORWARD_UNITS_PER_PIXEL = 0.045;
const TANK_LENGTH = 2.8;
const GATE_HEIGHT = 56;
const GATE_HALF_HEIGHT = GATE_HEIGHT / 2;
const MAX_RENDERED_BULLETS = 120;
const MAX_GATE_EFFECTS = 8;

interface SpriteLabel {
  readonly sprite: THREE.Sprite;
  readonly material: THREE.SpriteMaterial;
  readonly texture: THREE.CanvasTexture;
  readonly canvas: HTMLCanvasElement;
}

function createTextTexture(
  text: string,
  color: string,
  background: string,
  fontSize = 100,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 192;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create a Siege text texture.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = background;
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.font = `900 ${fontSize}px Arial, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 2;
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255,255,255,0.24)';
  context.strokeText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  context.fillStyle = color;
  context.fillText(text, canvas.width / 2, canvas.height / 2, canvas.width - 24);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function makeLabel(
  text: string,
  color: string,
  background = 'rgba(8, 24, 31, 0.88)',
  fontSize = 100,
): SpriteLabel {
  const texture = createTextTexture(text, color, background, fontSize);
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthWrite: false,
  });
  const sprite = new THREE.Sprite(material);
  return { sprite, material, texture, canvas: texture.image as HTMLCanvasElement };
}

function updateLabel(label: SpriteLabel, text: string, color: string): void {
  const context = label.canvas.getContext('2d');
  if (!context) throw new Error('Unable to update a Siege text texture.');
  context.clearRect(0, 0, label.canvas.width, label.canvas.height);
  context.fillStyle = 'rgba(8, 24, 31, 0.88)';
  context.fillRect(0, 0, label.canvas.width, label.canvas.height);
  context.font = '900 100px Arial, sans-serif';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.shadowColor = color;
  context.shadowBlur = 2;
  context.lineWidth = 2;
  context.strokeStyle = 'rgba(255,255,255,0.24)';
  context.strokeText(text, label.canvas.width / 2, label.canvas.height / 2, label.canvas.width - 24);
  context.fillStyle = color;
  context.fillText(text, label.canvas.width / 2, label.canvas.height / 2, label.canvas.width - 24);
  label.texture.needsUpdate = true;
}

export class SiegeThreeRenderer implements SiegeRenderer {
  private readonly level: SiegeLevel;
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(54, 1, 0.1, 240);
  private readonly tankGroup = new THREE.Group();
  private readonly hordeGroup = new THREE.Group();
  private readonly zombieModels = new Map<SiegeHordeVisual, ZombieModel>();
  private readonly bulletGroup = new THREE.Group();
  private readonly effectGroup = new THREE.Group();
  private readonly sectionGateGroups: THREE.Group[][] = [];
  private readonly completedSectionProgressOffsets = new Map<number, number>();
  private readonly tanks: THREE.Group[] = [];
  private readonly bullets: THREE.Mesh[] = [];
  private readonly gateEffects: THREE.Group[] = [];
  private readonly gateEffectRings: THREE.Mesh[] = [];
  private readonly laneMarkings: THREE.Group[] = [];
  private readonly sprites: SpriteLabel[] = [];
  private readonly labelMaterials = new Set<THREE.SpriteMaterial>();
  private readonly sharedMaterials: THREE.Material[] = [];
  private readonly roadDetail: THREE.Group;
  private readonly tankLabel: SpriteLabel;
  private readonly hordeLabel: SpriteLabel;
  private tankModel: THREE.Object3D | null = null;
  private disposed = false;
  private width = 0;
  private height = 0;
  private shownTroops = -1;
  private shownHorde = -1;
  private cameraProgressPixels = 0;
  private previousRenderTime = 0;
  private progressSectionIndex = -1;
  private currentSectionWallTravelPixels = 0;
  private currentSectionHasWall = false;

  constructor(canvas: HTMLCanvasElement, level: SiegeLevel) {
    this.level = level;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.96;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene.background = new THREE.Color('#86aeb6');
    this.scene.fog = new THREE.FogExp2('#849486', 0.009);
    this.camera.position.set(0, 9.5, -15);
    this.camera.lookAt(0, 1.2, 13);

    this.scene.add(new THREE.HemisphereLight('#d8f4ff', '#3b4034', 1.45));
    const sunlight = new THREE.DirectionalLight('#fff0ce', 2.8);
    sunlight.position.set(-12, 24, 12);
    sunlight.castShadow = true;
    sunlight.shadow.mapSize.set(1024, 1024);
    sunlight.shadow.camera.left = -24;
    sunlight.shadow.camera.right = 24;
    sunlight.shadow.camera.top = 36;
    sunlight.shadow.camera.bottom = -24;
    this.scene.add(sunlight);

    this.createBattlefield();
    this.roadDetail = this.createRoadDetails();
    this.scene.add(this.roadDetail);
    this.scene.add(this.hordeGroup);
    this.createGateGroups();
    this.createTankFallback();
    this.createBulletPool();
    this.createGateEffects();

    this.tankLabel = makeLabel('0 TROOPS', '#ecfbff');
    this.hordeLabel = makeLabel('0', '#ff9284');
    this.sprites.push(this.tankLabel, this.hordeLabel);
    this.labelMaterials.add(this.tankLabel.material);
    this.labelMaterials.add(this.hordeLabel.material);
    this.scene.add(this.tankLabel.sprite, this.hordeLabel.sprite);

    const modelUrl = `${import.meta.env.BASE_URL}models/Tank.glb`;
    void new GLTFLoader().loadAsync(modelUrl).then(
      ({ scene: model }) => {
        if (this.disposed) {
          disposeTankModel(model);
          return;
        }
        try {
          fitTankModel(model, TANK_LENGTH);
          model.rotation.y = Math.PI / 2;
        } catch (error) {
          disposeTankModel(model);
          console.error(`[SiegeThreeRenderer] Unable to prepare tank model "${modelUrl}".`, error);
          return;
        }
        this.tankModel = model;
        this.replaceFallbackTanks();
      },
      (error: unknown) => {
        if (this.disposed) return;
        console.error(`[SiegeThreeRenderer] Unable to load tank model "${modelUrl}".`, error);
      },
    );
  }

  resize(width: number, height: number, pixelRatio: number): void {
    this.width = width;
    this.height = height;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  render(frame: SiegeRenderFrame): void {
    if (this.disposed || this.width <= 0 || this.height <= 0) return;

    const worldScale = ROAD_WIDTH / frame.width;
    const toWorldX = (x: number) => (frame.width / 2 - x) * worldScale;
    const scrollSpeed = getSiegeGateScrollSpeed(
      frame.height,
      frame.gateScrollSpeedPerViewport,
    );
    const gateSpacing = scrollSpeed * frame.gateSpawnIntervalSeconds;
    const gateCrossingDistance = frame.playerY + GATE_HEIGHT;
    this.updateSectionProgress(frame, scrollSpeed, gateCrossingDistance);
    const tankProgress = this.getTankProgress(
      frame,
      gateSpacing,
      scrollSpeed,
      gateCrossingDistance,
    );
    const tankZ = tankProgress * FORWARD_UNITS_PER_PIXEL;
    const toWorldZ = (y: number) =>
      tankZ + (frame.playerY - y) * FORWARD_UNITS_PER_PIXEL;
    const deltaSeconds = Math.max(
      0,
      Math.min(0.1, frame.elapsedSeconds - this.previousRenderTime),
    );
    this.previousRenderTime = frame.elapsedSeconds;
    const cameraFollow = 1 - Math.exp(-deltaSeconds * 2.4);
    this.cameraProgressPixels += (tankProgress - this.cameraProgressPixels) * cameraFollow;
    const cameraZ =
      this.cameraProgressPixels * FORWARD_UNITS_PER_PIXEL - 15;
    this.camera.position.set(toWorldX(frame.playerX) * 0.12, 9.5, cameraZ);
    this.camera.lookAt(toWorldX(frame.playerX) * 0.18, 1.2, tankZ + 13);

    this.updateRoadDetails(tankZ);
    this.updateLaneMarkings(tankZ);
    this.updateGates(frame, gateSpacing, gateCrossingDistance, toWorldX);
    this.updateTanks(frame, toWorldX, toWorldZ);
    this.updateHorde(frame, toWorldX, toWorldZ, deltaSeconds);
    this.updateBullets(frame, toWorldX, toWorldZ);
    this.updateEffects(frame, toWorldX, toWorldZ);
    this.updateLabels(frame, toWorldX, toWorldZ);
    this.renderer.render(this.scene, this.camera);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderer.dispose();
    if (this.tankModel) disposeTankModel(this.tankModel);

    const disposedGeometry = new Set<THREE.BufferGeometry>();
    this.scene.traverse((object) => {
      if (!(object instanceof THREE.Mesh)) return;
      if (!object.geometry.userData.loadedTankAsset && !disposedGeometry.has(object.geometry)) {
        disposedGeometry.add(object.geometry);
        object.geometry.dispose();
      }
      const materials = Array.isArray(object.material)
        ? object.material
        : [object.material];
      for (const material of materials) {
        if (material instanceof THREE.SpriteMaterial) continue;
        if (!this.sharedMaterials.includes(material)) material.dispose();
      }
    });
    this.zombieModels.clear();
    for (const material of new Set(this.sharedMaterials)) material.dispose();
    for (const label of this.sprites) label.texture.dispose();
    for (const material of this.labelMaterials) material.dispose();
  }

  private createBattlefield(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(220, ROAD_LENGTH * 1.8),
      new THREE.MeshStandardMaterial({ color: '#66705d', roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(0, -0.08, ROAD_LENGTH / 2 - 80);
    ground.receiveShadow = true;
    this.scene.add(ground);

    const road = new THREE.Mesh(
      new THREE.PlaneGeometry(ROAD_WIDTH, ROAD_LENGTH + 160),
      new THREE.MeshStandardMaterial({ color: '#515750', roughness: 0.96 }),
    );
    road.rotation.x = -Math.PI / 2;
    road.position.set(0, -0.015, ROAD_LENGTH / 2 - 80);
    road.receiveShadow = true;
    this.scene.add(road);

    const edgeMaterial = new THREE.MeshStandardMaterial({
      color: '#beb99b',
      roughness: 0.86,
    });
    this.sharedMaterials.push(edgeMaterial);
    for (const x of [-ROAD_WIDTH / 2, ROAD_WIDTH / 2]) {
      const edge = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.08, ROAD_LENGTH + 160), edgeMaterial);
      edge.position.set(x, 0.025, ROAD_LENGTH / 2 - 80);
      edge.receiveShadow = true;
      this.scene.add(edge);
    }

    const laneMaterial = new THREE.MeshStandardMaterial({
      color: '#d2cda9',
      emissive: '#655f49',
      emissiveIntensity: 0.18,
      roughness: 0.9,
    });
    this.sharedMaterials.push(laneMaterial);
    const laneCount = this.level.laneCount ?? 3;
    for (let lane = 1; lane < laneCount; lane += 1) {
      const divider = new THREE.Group();
      for (let segment = 0; segment < 18; segment += 1) {
        const dash = new THREE.Mesh(
          new THREE.BoxGeometry(0.055, 0.025, 2.2),
          laneMaterial,
        );
        dash.position.set(
          ROAD_WIDTH / 2 - lane * ROAD_WIDTH / laneCount,
          0.025,
          segment * 9,
        );
        divider.add(dash);
      }
      this.scene.add(divider);
      this.laneMarkings.push(divider);
    }

    const rubbleMaterial = new THREE.MeshStandardMaterial({
      color: '#454a3d',
      roughness: 1,
    });
    const debrisMaterial = new THREE.MeshStandardMaterial({
      color: '#796647',
      roughness: 0.96,
    });
    this.sharedMaterials.push(rubbleMaterial, debrisMaterial);
    for (let index = 0; index < 38; index += 1) {
      const side = index % 2 === 0 ? -1 : 1;
      const z = 12 + (index * 137 % (ROAD_LENGTH - 30));
      const x = side * (11 + (index * 13 % 15));
      const width = 0.35 + (index % 4) * 0.16;
      const rock = new THREE.Mesh(
        new THREE.DodecahedronGeometry(width, 0),
        rubbleMaterial,
      );
      rock.position.set(x, width * 0.56, z);
      rock.rotation.set(index * 0.31, index * 0.77, index * 0.22);
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.scene.add(rock);

      if (index % 5 === 0) {
        const barrier = new THREE.Mesh(
          new THREE.BoxGeometry(1.7, 0.65, 0.72),
          debrisMaterial,
        );
        barrier.position.set(side * (10.4 + (index % 3)), 0.32, z - 2.2);
        barrier.rotation.y = side * 0.08;
        barrier.castShadow = true;
        this.scene.add(barrier);
      }
    }
  }

  private createRoadDetails(): THREE.Group {
    const details = new THREE.Group();
    const stripeMaterial = new THREE.MeshStandardMaterial({
      color: '#817c64',
      roughness: 1,
      transparent: true,
      opacity: 0.36,
    });
    this.sharedMaterials.push(stripeMaterial);
    for (let index = 0; index < 12; index += 1) {
      const stripe = new THREE.Mesh(
        new THREE.BoxGeometry(ROAD_WIDTH - 0.5, 0.012, 0.045),
        stripeMaterial,
      );
      stripe.position.set(0, 0.006, -index * 12);
      details.add(stripe);
    }
    return details;
  }

  private updateRoadDetails(tankZ: number): void {
    const cycle = 144;
    this.roadDetail.position.z = -Math.floor(-tankZ / cycle) * cycle;
  }

  private updateLaneMarkings(tankZ: number): void {
    const cycle = 162;
    const tile = Math.floor((tankZ + 90) / cycle) * cycle;
    for (const markings of this.laneMarkings) markings.position.z = tile;
  }

  private updateSectionProgress(
    frame: SiegeRenderFrame,
    scrollSpeed: number,
    gateCrossingDistance: number,
  ): void {
    if (this.progressSectionIndex !== frame.sectionIndex) {
      if (this.progressSectionIndex >= 0) {
        this.completedSectionProgressOffsets.set(
          this.progressSectionIndex,
          this.currentSectionHasWall
            ? this.currentSectionWallTravelPixels - GATE_HALF_HEIGHT
            : 0,
        );
      }
      this.progressSectionIndex = frame.sectionIndex;
      this.currentSectionWallTravelPixels = 0;
      this.currentSectionHasWall = false;
    }

    const sectionLength = frame.section.elements.length;
    this.currentSectionHasWall =
      this.currentSectionHasWall ||
      frame.phase === 'wall' ||
      (
        frame.phase === 'paused' &&
        frame.rowIndex >= sectionLength &&
        frame.hordeCount > 0
      );
    if (!this.currentSectionHasWall || sectionLength === 0) {
      this.currentSectionWallTravelPixels = 0;
      return;
    }

    const wallStartElapsedSeconds =
      sectionLength * frame.gateSpawnIntervalSeconds +
      (gateCrossingDistance - GATE_HALF_HEIGHT) / scrollSpeed;
    this.currentSectionWallTravelPixels = Math.max(
      0,
      frame.sectionElapsedSeconds - wallStartElapsedSeconds,
    ) * scrollSpeed;
  }

  private getTankProgress(
    frame: SiegeRenderFrame,
    gateSpacing: number,
    scrollSpeed: number,
    gateCrossingDistance: number,
  ): number {
    let sectionStartProgress = 0;
    for (let index = 0; index < frame.sectionIndex; index += 1) {
      const section = this.level.sections[index];
      if (section && section.elements.length > 0) {
        sectionStartProgress +=
          section.elements.length * gateSpacing +
          gateCrossingDistance +
          (this.completedSectionProgressOffsets.get(index) ?? 0);
      }
    }

    const sectionLength = frame.section.elements.length;
    const sectionDistance = sectionLength > 0
      ? sectionLength * gateSpacing + gateCrossingDistance
      : 0;
    const sectionProgress = this.currentSectionHasWall
      ? Math.max(0, sectionDistance - GATE_HALF_HEIGHT) +
        this.currentSectionWallTravelPixels
      : Math.max(
          0,
          Math.min(
            sectionDistance,
            frame.sectionElapsedSeconds * scrollSpeed,
          ),
        );
    return sectionStartProgress + sectionProgress;
  }

  private createGateGroups(): void {
    for (const section of this.level.sections) {
      const sectionGroups: THREE.Group[] = [];
      for (const element of section.elements) {
        const group = new THREE.Group();
        if (element.type === 'gateRow') {
          for (const gate of element.gates) this.addGate(group, gate);
        } else {
          this.addHazard(group, element);
        }
        this.scene.add(group);
        sectionGroups.push(group);
      }
      this.sectionGateGroups.push(sectionGroups);
    }
  }

  private addGate(parent: THREE.Group, gate: SiegeGate): void {
    const color = getSiegeGateColor(gate.op, this.level.gateColors, gate.color);
    const laneWidth = ROAD_WIDTH / (this.level.laneCount ?? 3);
    const bounds = getSiegeGateBounds(
      ROAD_WIDTH,
      this.level.laneCount ?? 3,
      gate,
    );
    const gateWidth = Math.max(1.2, bounds.width - 0.18);
    const center = 0;
    const gateRoot = new THREE.Group();
    gateRoot.userData.gateLane = gate.lane;
    gateRoot.userData.gateSpan = gate.span ?? 1;
    gateRoot.position.x = ROAD_WIDTH / 2 - bounds.center;
    parent.add(gateRoot);
    const postMaterial = new THREE.MeshStandardMaterial({
      color: '#263b42',
      roughness: 0.46,
      metalness: 0.55,
      emissive: '#183943',
      emissiveIntensity: 0.34,
    });
    const glassMaterial = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 1.1,
      transparent: true,
      opacity: 0.56,
      roughness: 0.25,
      metalness: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const frameMaterial = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      roughness: 0.32,
      metalness: 0.3,
    });
    this.sharedMaterials.push(postMaterial, glassMaterial, frameMaterial);

    const postWidth = Math.min(0.42, Math.max(0.28, laneWidth * 0.12));
    for (const side of [-1, 1]) {
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(postWidth, 2.65, 0.36),
        postMaterial,
      );
      post.position.set(center + side * gateWidth / 2, 1.32, 0);
      post.castShadow = true;
      post.receiveShadow = true;
      gateRoot.add(post);
    }

    const panel = new THREE.Mesh(
      new THREE.PlaneGeometry(Math.max(0.72, gateWidth - postWidth * 1.5), 1.85),
      glassMaterial,
    );
    panel.position.set(center, 2.03, 0.04);
    gateRoot.add(panel);

    const topBar = new THREE.Mesh(
      new THREE.BoxGeometry(gateWidth, 0.11, 0.18),
      frameMaterial,
    );
    topBar.position.set(center, 3.28, 0);
    gateRoot.add(topBar);
    const baseBar = new THREE.Mesh(
      new THREE.BoxGeometry(gateWidth, 0.08, 0.22),
      frameMaterial,
    );
    baseBar.position.set(center, 0.12, 0);
    gateRoot.add(baseBar);

    const labelText = `${this.gateSymbol(gate)}${formatSiegeCount(gate.value)}`;
    const label = makeLabel(labelText, '#effcff', 'rgba(0,0,0,0)', 132);
    label.sprite.position.set(center, 2.05, 0.12);
    label.sprite.scale.set(Math.max(0.85, gateWidth - 0.45), 1.12, 1);
    gateRoot.add(label.sprite);
    this.sprites.push(label);
    this.labelMaterials.add(label.material);
  }

  private addHazard(parent: THREE.Group, hazard: Extract<SiegeElement, { type: 'hazard' }>): void {
    const laneCount = this.level.laneCount ?? 3;
    const bounds = getSiegeGateBounds(ROAD_WIDTH, laneCount, hazard);
    const x = 0;
    const color = hazard.kind === 'fuel_drum'
      ? '#f5ad43'
      : hazard.kind === 'toxic_puddle'
        ? '#96d84c'
        : '#f2605a';
    const colorMaterial = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.65,
      transparent: true,
      opacity: 0.76,
    });
    this.sharedMaterials.push(colorMaterial);
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(Math.max(0.7, bounds.width - 0.25), 0.16, 0.9),
      colorMaterial,
    );
    strip.position.set(x, 0.12, 0);
    strip.castShadow = true;
    parent.add(strip);

    if (hazard.kind === 'fuel_drum') {
      const drum = new THREE.Mesh(
        new THREE.CylinderGeometry(0.55, 0.55, 1.15, 12),
        colorMaterial,
      );
      drum.position.set(x, 0.68, 0);
      drum.rotation.z = Math.PI / 2;
      drum.castShadow = true;
      parent.add(drum);
    } else {
      const label = hazard.kind === 'toxic_puddle'
        ? `TOXIC -${hazard.value}/s`
        : `WIRE -${hazard.value}`;
      const sprite = makeLabel(label, '#fff5e4');
      sprite.sprite.position.set(x, 1.5, 0.25);
      sprite.sprite.scale.set(Math.min(4, bounds.width * 0.88), 1, 1);
      parent.add(sprite.sprite);
      this.sprites.push(sprite);
      this.labelMaterials.add(sprite.material);
    }
  }

  private gateSymbol(gate: SiegeGate): string {
    switch (gate.op) {
      case 'add': return '+';
      case 'sub': return '−';
      case 'mul': return '×';
      case 'div': return '÷';
    }
  }

  private createTankFallback(): void {
    for (let index = 0; index < 30; index += 1) {
      const tank = new THREE.Group();
      const hullMaterial = new THREE.MeshStandardMaterial({
        color: index === 0 ? '#637652' : '#56664a',
        roughness: 0.82,
        metalness: 0.2,
      });
      const trackMaterial = new THREE.MeshStandardMaterial({
        color: '#252a26',
        roughness: 0.98,
      });
      const barrelMaterial = new THREE.MeshStandardMaterial({
        color: '#3e4839',
        roughness: 0.7,
        metalness: 0.3,
      });
      this.sharedMaterials.push(hullMaterial, trackMaterial, barrelMaterial);
      const hull = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.62, 1.45), hullMaterial);
      hull.position.y = 0.58;
      hull.castShadow = true;
      tank.add(hull);
      const track = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.42, 1.7), trackMaterial);
      track.position.y = 0.28;
      track.castShadow = true;
      tank.add(track);
      const turret = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.92), hullMaterial);
      turret.position.set(0, 1.06, -0.08);
      turret.castShadow = true;
      tank.add(turret);
      const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.11, 1.15, 8), barrelMaterial);
      barrel.rotation.x = Math.PI / 2;
      barrel.position.set(0, 1.08, 0.83);
      tank.add(barrel);
      tank.visible = index === 0;
      this.tankGroup.add(tank);
      this.tanks.push(tank);
    }
    this.scene.add(this.tankGroup);
  }

  private replaceFallbackTanks(): void {
    const fallbackTanks = [...this.tanks];
    this.tanks.length = 0;
    for (const fallback of fallbackTanks) {
      this.tankGroup.remove(fallback);
      fallback.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) this.sharedMaterials.push(material);
      });
    }
    for (let index = 0; index < 30; index += 1) {
      const tank = new THREE.Group();
      const model = index === 0 ? this.tankModel! : this.tankModel!.clone(true);
      model.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        object.geometry.userData.loadedTankAsset = true;
        object.castShadow = true;
        object.receiveShadow = true;
      });
      tank.add(model);
      tank.visible = index === 0;
      this.tankGroup.add(tank);
      this.tanks.push(tank);
    }
  }

  private createBulletPool(): void {
    const material = new THREE.MeshStandardMaterial({
      color: '#fff2a1',
      emissive: '#ffb24c',
      emissiveIntensity: 2.8,
      roughness: 0.24,
    });
    this.sharedMaterials.push(material);
    for (let index = 0; index < MAX_RENDERED_BULLETS; index += 1) {
      const bullet = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 6), material);
      bullet.visible = false;
      this.bulletGroup.add(bullet);
      this.bullets.push(bullet);
    }
    this.scene.add(this.bulletGroup);
  }

  private createGateEffects(): void {
    for (let index = 0; index < MAX_GATE_EFFECTS; index += 1) {
      const group = new THREE.Group();
      const material = new THREE.MeshStandardMaterial({
        color: '#55f4bd',
        emissive: '#55f4bd',
        emissiveIntensity: 1.4,
        transparent: true,
        opacity: 0.75,
      });
      this.sharedMaterials.push(material);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.055, 6, 32), material);
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.08;
      group.add(ring);
      group.visible = false;
      this.effectGroup.add(group);
      this.gateEffects.push(group);
      this.gateEffectRings.push(ring);
    }
    this.scene.add(this.effectGroup);
  }

  private updateGates(
    frame: SiegeRenderFrame,
    gateSpacing: number,
    gateCrossingDistance: number,
    toWorldX: (x: number) => number,
  ): void {
    let sectionStartProgress = 0;
    for (let sectionIndex = 0; sectionIndex < this.level.sections.length; sectionIndex += 1) {
      const section = this.level.sections[sectionIndex];
      const groups = this.sectionGateGroups[sectionIndex];
      if (!section || !groups) continue;

      for (let index = 0; index < section.elements.length; index += 1) {
        const element = section.elements[index];
        const group = groups[index];
        if (!element || !group) continue;

        const hasSpawned = sectionIndex < frame.sectionIndex ||
          (
            sectionIndex === frame.sectionIndex &&
            (
              index < frame.rowIndex ||
              frame.sectionElapsedSeconds >= (index + 1) * frame.gateSpawnIntervalSeconds
            )
          );
        group.visible = hasSpawned;
        if (!hasSpawned) continue;

        const gateProgress =
          sectionStartProgress + (index + 1) * gateSpacing + gateCrossingDistance;
        const gateZ = gateProgress * FORWARD_UNITS_PER_PIXEL;
        if (element.type === 'hazard') {
          const bounds = getSiegeGateBounds(frame.width, frame.laneCount, element);
          group.position.set(toWorldX(bounds.center), 0, gateZ);
        } else {
          group.position.set(0, 0, gateZ);
        }
      }

      if (section.elements.length > 0) {
        const sectionOffset = sectionIndex < frame.sectionIndex
          ? this.completedSectionProgressOffsets.get(sectionIndex) ?? 0
          : sectionIndex === frame.sectionIndex && this.currentSectionHasWall
            ? this.currentSectionWallTravelPixels - GATE_HALF_HEIGHT
            : 0;
        sectionStartProgress +=
          section.elements.length * gateSpacing +
          gateCrossingDistance +
          sectionOffset;
      }
    }
  }

  private updateTanks(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    const troopVisualCount = getSiegeDisplayedUnitCount(frame.troops);
    const formation = troopVisualCount > 0
      ? getSiegeTankFormation(troopVisualCount)
      : [];
    for (let index = 0; index < this.tanks.length; index += 1) {
      const tank = this.tanks[index];
      const offset = formation[index];
      if (!tank) continue;
      if (!offset) {
        tank.visible = false;
        continue;
      }
      const x = frame.playerX + offset.x;
      const y = frame.playerY + offset.y;
      tank.visible = true;
      tank.position.set(toWorldX(x), 0, toWorldZ(y));
      const scale = index === 0 ? 1 : 0.22;
      tank.scale.setScalar(scale);
      if (frame.phase === 'wall' && frame.hordeCount > 0) {
        const dx = toWorldX(frame.hordeX + offset.x) - tank.position.x;
        const dz = toWorldZ(frame.hordeY) - tank.position.z;
        tank.rotation.y = Math.atan2(dx, dz);
      } else {
        tank.rotation.y = 0;
      }
    }
  }

  private updateHorde(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
    deltaSeconds: number,
  ): void {
    this.hordeGroup.visible = frame.phase === 'wall';
    const activeVisuals = new Set(
      frame.phase === 'wall' ? frame.zombies : [],
    );
    for (const [visual, model] of this.zombieModels) {
      if (activeVisuals.has(visual)) continue;
      this.hordeGroup.remove(model.group);
      this.zombieModels.delete(visual);
    }

    const playerX = toWorldX(frame.playerX);
    const playerZ = toWorldZ(frame.playerY);
    for (const visual of activeVisuals) {
      let model = this.zombieModels.get(visual);
      if (!model) {
        model = createZombie(visual.type);
        model.group.scale.setScalar(FORWARD_UNITS_PER_PIXEL);
        this.zombieModels.set(visual, model);
        this.hordeGroup.add(model.group);
      }

      const simulationX = frame.hordeX + visual.offsetX;
      const simulationY = frame.hordeY + visual.offsetY;
      const worldX = toWorldX(simulationX);
      const worldZ = toWorldZ(simulationY);
      const previousPosition = model.lastSimulationPosition;
      const speed = visual.deathElapsed === null && previousPosition && deltaSeconds > 0
        ? Math.hypot(
            simulationX - previousPosition.x,
            simulationY - previousPosition.y,
          ) / deltaSeconds
        : 0;
      model.lastSimulationPosition = { x: simulationX, y: simulationY };

      model.group.visible = true;
      model.group.position.set(worldX, 0, worldZ);
      model.group.rotation.y = Math.atan2(playerX - worldX, playerZ - worldZ);
      const death = visual.deathElapsed === null
        ? 0
        : Math.min(
            1,
            visual.deathElapsed / SIEGE_ZOMBIE_DEATH_DURATION_SECONDS,
          );
      updateZombie(model, {
        dt: deltaSeconds,
        speed,
        death,
      }, frame.elapsedSeconds);
    }
  }

  private updateBullets(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    for (let index = 0; index < this.bullets.length; index += 1) {
      const mesh = this.bullets[index];
      const bullet = frame.bullets[index];
      if (!mesh) continue;
      mesh.visible = frame.phase === 'wall' && Boolean(bullet);
      if (!bullet) continue;
      mesh.position.set(toWorldX(bullet.x), 0.72, toWorldZ(bullet.y));
    }
  }

  private updateEffects(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    for (let index = 0; index < this.gateEffects.length; index += 1) {
      const group = this.gateEffects[index];
      const effect = frame.gateEffects[index];
      if (!group || !effect) {
        if (group) group.visible = false;
        continue;
      }
      const progress = Math.min(1, effect.elapsedSeconds / 0.85);
      group.visible = true;
      group.position.set(toWorldX(effect.x), 0, toWorldZ(effect.y));
      const ring = this.gateEffectRings[index];
      if (ring) ring.scale.setScalar(1 + progress * 2.4);
      const material = ring?.material;
      if (material instanceof THREE.MeshStandardMaterial) {
        material.opacity = 0.75 * (1 - progress);
        material.color.set(effect.troopChange >= 0 ? '#55f4bd' : '#ff6477');
        material.emissive.set(effect.troopChange >= 0 ? '#55f4bd' : '#ff6477');
      }
    }
  }

  private updateLabels(
    frame: SiegeRenderFrame,
    toWorldX: (x: number) => number,
    toWorldZ: (y: number) => number,
  ): void {
    if (this.shownTroops !== frame.troops) {
      this.shownTroops = frame.troops;
      updateLabel(this.tankLabel, `${formatSiegeCount(frame.troops)} TROOPS`, '#effcff');
    }
    this.tankLabel.sprite.position.set(toWorldX(frame.playerX), 3.6, toWorldZ(frame.playerY));
    this.tankLabel.sprite.scale.set(2.8, 0.82, 1);
    this.tankLabel.sprite.visible = frame.troops > 0;

    if (this.shownHorde !== frame.hordeCount) {
      this.shownHorde = frame.hordeCount;
      updateLabel(this.hordeLabel, formatSiegeCount(frame.hordeCount), '#ffad9d');
    }
    this.hordeLabel.sprite.position.set(toWorldX(frame.hordeX), 3.8, toWorldZ(frame.hordeY));
    this.hordeLabel.sprite.scale.set(2.5, 0.78, 1);
    this.hordeLabel.sprite.visible = frame.phase === 'wall' && frame.hordeCount > 0;
  }
}
