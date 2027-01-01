import * as THREE from 'three';
import type { CanyonStructureModel } from './canyonStructureModels';
import {
  CANYON_ENERGY_TOWER_HEIGHT,
  CANYON_MAP_ELEVATION_DEGREES,
} from './interactiveMapData';

export type BeaconLetter = 'A' | 'B' | 'C' | 'D';

const PI = Math.PI;
const SCALE = 0.45;
const MAP_ELEVATION = THREE.MathUtils.degToRad(CANYON_MAP_ELEVATION_DEGREES);
const MAP_HEIGHT_PROJECTION = Math.cos(MAP_ELEVATION);
// Screen-space height of the pole, in unscaled artwork units.
const BEAM_HEIGHT = (CANYON_ENERGY_TOWER_HEIGHT * MAP_HEIGHT_PROJECTION) / SCALE;
const BADGE_SIZE = 27;
// Clear space between the pole tip and the bottom of the letter.
const BADGE_GAP = 8;
// Every upright sprite is anchored here, so they all share one screen position.
const ANCHOR_Z = 1;
const noise = (n: number) => {
  const value = Math.sin(n * 127.1) * 43758.5453;
  return value - Math.floor(value);
};

const LETTERS: Record<BeaconLetter, string> = {
  A: 'M590 28H704L800 365H712L694 298H600L582 365H494Z M622 224L647 125L672 224Z',
  B: 'M500 28H690C745 28 772 65 772 105C772 145 755 170 722 183C770 195 793 228 793 270C793 325 755 365 692 365H500Z'
    + 'M582 94H660C692 94 704 108 704 128C704 150 690 162 660 162H582Z'
    + 'M582 230H674C706 230 722 244 722 266C722 290 706 302 674 302H582Z',
  C: 'M792 130C772 65 722 28 650 28C555 28 500 97 500 196C500 296 555 365 650 365C722 365 774 326 794 262'
    + 'L710 240C700 272 680 290 650 290C610 290 590 255 590 196C590 138 610 103 650 103C682 103 702 122 710 152Z',
  D: 'M500 28H640C740 28 795 95 795 196C795 298 740 365 640 365H500Z'
    + 'M586 104H636C682 104 706 138 706 196C706 255 682 289 636 289H586Z',
};

interface BeaconAssets {
  floorMaterial: THREE.MeshBasicMaterial;
  beamMaterial: THREE.SpriteMaterial;
  flareMaterial: THREE.SpriteMaterial;
  letterMaterials: Map<BeaconLetter, THREE.SpriteMaterial>;
  letterMaterial: (letter: BeaconLetter) => THREE.SpriteMaterial;
  dispose: () => void;
}

function canvasTexture(draw: (context: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 256;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the Canyon beacon artwork.');
  draw(context);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

function createLetterTexture(letter: BeaconLetter): THREE.CanvasTexture {
  return canvasTexture((context) => {
    context.scale(256 / 368, 256 / 368);
    context.translate(-463, -14);
    const path = new Path2D(LETTERS[letter]);
    const gradient = context.createLinearGradient(0, 28, 0, 365);
    gradient.addColorStop(0, '#fff45a');
    gradient.addColorStop(0.6, '#ffd51c');
    gradient.addColorStop(1, '#ffad00');
    context.fillStyle = gradient;
    context.fill(path, 'evenodd');
    context.lineJoin = 'round';
    context.save();
    context.clip(path, 'evenodd');
    context.strokeStyle = '#fff7a8';
    context.lineWidth = 24;
    context.stroke(path);
    context.restore();
    context.strokeStyle = '#8a4a00';
    context.lineWidth = 9;
    context.stroke(path);
  });
}

function createAssets(): BeaconAssets {
  const floorTexture = canvasTexture((context) => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 116);
    gradient.addColorStop(0, 'rgba(255,225,80,0.95)');
    gradient.addColorStop(0.3, 'rgba(255,170,40,0.7)');
    gradient.addColorStop(0.9, 'rgba(245,150,40,0.6)');
    gradient.addColorStop(1, 'rgba(255,200,40,0.9)');
    context.fillStyle = gradient;
    context.beginPath();
    context.arc(128, 128, 116, 0, PI * 2);
    context.fill();
    context.shadowColor = '#ffb000';
    context.shadowBlur = 12;
    context.strokeStyle = '#ffe632';
    context.lineWidth = 5;
    context.stroke();
    context.lineWidth = 1.5;
    for (const radius of [49, 29]) {
      context.beginPath();
      context.arc(128, 128, radius, 0, PI * 2);
      context.stroke();
    }
  });
  const beamTexture = canvasTexture((context) => {
    const gradient = context.createLinearGradient(0, 0, 256, 0);
    const stops = [
      [0, '255,170,0,0'],
      [0.35, '255,180,10,0.25'],
      [0.46, '255,225,50,0.85'],
      [0.5, '255,255,225,1'],
      [0.54, '255,225,50,0.85'],
      [0.65, '255,180,10,0.25'],
      [1, '255,170,0,0'],
    ] as const;
    for (const [stop, color] of stops) {
      gradient.addColorStop(stop, `rgba(${color})`);
    }
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
    context.fillStyle = 'rgba(255,215,40,0.6)';
    for (const x of [98, 112, 149, 160]) context.fillRect(x, 0, 2, 256);
  });
  const glowTexture = canvasTexture((context) => {
    const gradient = context.createRadialGradient(128, 128, 0, 128, 128, 128);
    gradient.addColorStop(0, 'rgba(255,255,235,1)');
    gradient.addColorStop(0.25, 'rgba(255,230,80,0.9)');
    gradient.addColorStop(1, 'rgba(255,170,0,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 256, 256);
  });
  const sprite = (map: THREE.Texture) => new THREE.SpriteMaterial({
    map,
    transparent: true,
    depthWrite: false,
    depthTest: false,
  });
  const floorMaterial = new THREE.MeshBasicMaterial({
    map: floorTexture,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const beamMaterial = sprite(beamTexture);
  const flareMaterial = sprite(glowTexture);
  const letterMaterials = new Map<BeaconLetter, THREE.SpriteMaterial>();
  const letterMaterial = (letter: BeaconLetter) => {
    if (!LETTERS[letter]) throw new Error(`Unsupported Canyon beacon letter: ${letter}`);
    let material = letterMaterials.get(letter);
    if (!material) {
      material = sprite(createLetterTexture(letter));
      letterMaterials.set(letter, material);
    }
    return material;
  };

  return {
    floorMaterial,
    beamMaterial,
    flareMaterial,
    letterMaterials,
    letterMaterial,
    dispose() {
      floorMaterial.map?.dispose();
      floorMaterial.dispose();
      beamMaterial.map?.dispose();
      beamMaterial.dispose();
      flareMaterial.map?.dispose();
      flareMaterial.dispose();
      letterMaterials.forEach((material) => {
        material.map?.dispose();
        material.dispose();
      });
      letterMaterials.clear();
    },
  };
}

function getBeaconLetter(name: string): BeaconLetter {
  if (name === 'A' || name === 'B' || name === 'C' || name === 'D') return name;
  throw new Error(`Unsupported Canyon beacon letter: ${name}`);
}

// Moves a sprite across the screen from its anchor, independent of map rotation.
function offsetSprite(sprite: THREE.Sprite, x: number, y: number) {
  sprite.center.set(0.5 - x / sprite.scale.x, 0.5 - y / sprite.scale.y);
}

export function createCanyonBeaconFactory() {
  let assets: BeaconAssets | null = null;
  const getAssets = () => {
    assets ??= createAssets();
    return assets;
  };

  return {
    build(city: { id: string; name: string; width: number }): CanyonStructureModel {
      const { floorMaterial, beamMaterial, flareMaterial, letterMaterial } = getAssets();
      const letter = getBeaconLetter(city.name);
      const group = new THREE.Group();
      // No extra tilt: the floor stays flat on the map like other structure bases.
      const visual = new THREE.Group();
      visual.scale.setScalar(SCALE);
      group.add(visual);
      const animations: ((seconds: number) => void)[] = [];
      const tintedMaterials: Array<{ material: THREE.MeshBasicMaterial; gold: string }> = [];

      const flat = (color: string) => {
        const material = new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        });
        tintedMaterials.push({ material, gold: color });
        return material;
      };
      const mesh = (
        geometry: THREE.BufferGeometry,
        material: THREE.Material,
        z: number,
        renderOrder: number,
      ) => {
        const object = new THREE.Mesh(geometry, material);
        object.position.z = z;
        object.renderOrder = renderOrder;
        visual.add(object);
        return object;
      };
      const put = (
        material: THREE.SpriteMaterial,
        width: number,
        height: number,
        renderOrder: number,
      ) => {
        const object = new THREE.Sprite(material);
        object.scale.set(width, height, 1);
        object.position.z = ANCHOR_Z;
        object.renderOrder = renderOrder;
        visual.add(object);
        return object;
      };

      mesh(new THREE.PlaneGeometry(88, 88), floorMaterial, 1, 1);
      const notch = flat('#fff04a');
      for (const degrees of [112, 67, 27, -7, -26, -67, -112, -155, -172, 153]) {
        const angle = (degrees * PI) / 180;
        const tab = mesh(new THREE.PlaneGeometry(7, 2.6), notch, 1.4, 2);
        tab.position.set(Math.cos(angle) * 40, Math.sin(angle) * 40, 1.4);
        tab.rotation.z = angle + PI / 2;
      }

      for (let index = 0; index < 4; index += 1) {
        const material = flat('#fff27a');
        const wave = mesh(new THREE.RingGeometry(0.93, 1, 64), material, 1.8, 2);
        animations.push((seconds) => {
          const progress = (((seconds * 0.4 - index / 4) % 1) + 1) % 1;
          wave.scale.setScalar(3 + progress * 35);
          material.opacity = Math.min(1, progress * 8) * (1 - progress);
        });
      }

      put(beamMaterial, 20, BEAM_HEIGHT, 3).center.set(0.5, 0);
      const core = put(flareMaterial, 20, 12, 4);
      const badge = put(letterMaterial(letter), BADGE_SIZE, BADGE_SIZE, 5);
      animations.push((seconds) => {
        core.scale.set(20 + Math.sin(seconds * 5) * 2, 12 + Math.sin(seconds * 5), 1);
        const lift = BADGE_SIZE / 2 + BADGE_GAP;
        offsetSprite(badge, 0, BEAM_HEIGHT + lift + Math.sin(seconds * 2) * 0.8);
      });
      for (let index = 0; index < 22; index += 1) {
        const spark = put(flareMaterial, 1.6, 1.6, 4);
        animations.push((seconds) => {
          const progress = (seconds * (0.1 + noise(index) * 0.15) + noise(index + 30)) % 1;
          // Never zero, because the offset is divided by the size.
          spark.scale.setScalar(Math.max(0.05, 2 * (1 - progress)));
          offsetSprite(
            spark,
            (noise(index + 60) - 0.5) * 22,
            progress * BEAM_HEIGHT,
          );
        });
      }

      const radius = (city.width * SCALE) / 2;
      const hitMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
      const hit = new THREE.Mesh(
        new THREE.CylinderGeometry(radius, radius, CANYON_ENERGY_TOWER_HEIGHT, 16)
          .rotateX(PI / 2),
        hitMaterial,
      );
      hit.position.z = CANYON_ENERGY_TOWER_HEIGHT / 2;
      hit.userData.structureId = city.id;
      group.add(hit);

      const animate = (seconds: number) => animations.forEach((animation) => animation(seconds));
      animate(0);
      return {
        group,
        hit,
        height: CANYON_ENERGY_TOWER_HEIGHT,
        setOwner(colors = []) {
          const ownerColor = colors.find(Boolean);
          tintedMaterials.forEach(({ material, gold }) => {
            material.color.set(ownerColor ?? gold);
          });
        },
        setActive() {},
        animate,
        dispose() {
          group.traverse((object) => {
            if (object instanceof THREE.Mesh) object.geometry.dispose();
          });
          tintedMaterials.forEach(({ material }) => material.dispose());
          hitMaterial.dispose();
          group.removeFromParent();
        },
      };
    },
    dispose() {
      assets?.dispose();
      assets = null;
    },
  };
}