import * as THREE from 'three';
import type { City } from './interactiveMapData';
import {
  createCanyonStructureFactory,
  isBaseStructureType,
  type CanyonStructureModel,
} from './canyonStructureModels';

export interface CanyonMapView {
  scale: number;
  panX: number;
  panY: number;
  width: number;
  height: number;
}

const ELEVATION = THREE.MathUtils.degToRad(35.264);

interface RenderedStructure {
  city: City;
  model: CanyonStructureModel;
  avatar?: THREE.Sprite;
  avatarMaterial?: THREE.SpriteMaterial;
  avatarUrl: string | null;
  avatarRequest: number;
}

function createAvatarTexture(image?: HTMLImageElement): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the player avatar preview.');
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.save();
  context.beginPath();
  context.arc(64, 64, 62, 0, Math.PI * 2);
  context.clip();
  if (image) {
    const side = Math.min(image.naturalWidth, image.naturalHeight);
    const left = (image.naturalWidth - side) / 2;
    const top = (image.naturalHeight - side) / 2;
    context.drawImage(image, left, top, side, side, 0, 0, 128, 128);
  } else {
    const gradient = context.createLinearGradient(0, 0, 128, 128);
    gradient.addColorStop(0, '#405875');
    gradient.addColorStop(1, '#1b2636');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 128, 128);
    context.fillStyle = '#b7c9dc';
    context.beginPath();
    context.arc(64, 44, 22, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.ellipse(64, 116, 42, 38, 0, Math.PI, 0);
    context.fill();
  }
  context.restore();
  context.beginPath();
  context.arc(64, 64, 61, 0, Math.PI * 2);
  context.strokeStyle = '#d7e6f4';
  context.lineWidth = 5;
  context.stroke();
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCanyonStructureLayer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
  });
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 40000);
  camera.position.z = 20000;
  const sun = new THREE.DirectionalLight(0xfff0d8, 2);
  sun.position.set(-0.7, 0.8, 0.7);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7660, 1.7), sun);

  const factory = createCanyonStructureFactory();
  const models = new Map<string, RenderedStructure>();
  const raycaster = new THREE.Raycaster();
  let view: CanyonMapView = { scale: 1, panX: 0, panY: 0, width: 1, height: 1 };

  const toScreen = (city: City) => ({
    x: city.x * view.scale + view.panX,
    y: city.y * view.scale + view.panY,
  });

  const setAvatar = (entry: RenderedStructure, url: string | undefined) => {
    if (!entry.avatarMaterial) return;
    const nextUrl = url ?? null;
    if (entry.avatarUrl === nextUrl) return;
    entry.avatarUrl = nextUrl;
    const requestId = ++entry.avatarRequest;
    const updateTexture = (image?: HTMLImageElement) => {
      if (requestId !== entry.avatarRequest) return;
      const texture = createAvatarTexture(image);
      entry.avatarMaterial?.map?.dispose();
      if (!entry.avatarMaterial) return;
      entry.avatarMaterial.map = texture;
      entry.avatarMaterial.needsUpdate = true;
    };
    if (!nextUrl) {
      updateTexture();
      return;
    }
    const image = new Image();
    image.onload = () => updateTexture(image);
    image.onerror = (error) => {
      console.error('Unable to load the player avatar for its map structure.', error);
    };
    image.src = nextUrl;
  };

  const disposeEntry = (entry: RenderedStructure) => {
    entry.avatarRequest += 1;
    entry.avatarMaterial?.map?.dispose();
    entry.avatarMaterial?.dispose();
    entry.model.dispose();
  };

  return {
    setStructures(structures: City[]) {
      const next = new Map(structures
        .filter((city) => isBaseStructureType(city.type))
        .map((city) => [city.id, city]));
      models.forEach((entry, id) => {
        if (next.get(id)?.type !== entry.city.type) {
          disposeEntry(entry);
          models.delete(id);
        }
      });
      next.forEach((city, id) => {
        const entry = models.get(id);
        if (entry) {
          entry.city = city;
          setAvatar(entry, city.playerImageUrl);
          return;
        }
        const model = factory.build(city);
        const avatarMaterial = city.id.startsWith('player-structure-')
          ? new THREE.SpriteMaterial({
            map: createAvatarTexture(),
            transparent: true,
            depthTest: false,
            depthWrite: false,
          })
          : undefined;
        const avatar = avatarMaterial ? new THREE.Sprite(avatarMaterial) : undefined;
        if (avatar) {
          avatar.position.set(0, 0, model.height + 34);
          avatar.scale.set(32, 32, 1);
          model.group.add(avatar);
        }
        scene.add(model.group);
        const rendered: RenderedStructure = {
          city,
          model,
          avatar,
          avatarMaterial,
          avatarUrl: null,
          avatarRequest: 0,
        };
        models.set(id, rendered);
        setAvatar(rendered, city.playerImageUrl);
      });
    },
    setAssignments(colorsById: Record<string, readonly string[]>) {
      models.forEach(({ model }, id) => model.setOwner(colorsById[id]));
    },
    render(nextView: CanyonMapView, seconds: number) {
      if (
        nextView.width !== view.width
        || nextView.height !== view.height
        || camera.right === 1
      ) {
        renderer.setPixelRatio(Math.min(window.devicePixelRatio * 2, 3));
        renderer.setSize(nextView.width, nextView.height, false);
        camera.right = nextView.width;
        camera.bottom = -nextView.height;
        camera.updateProjectionMatrix();
      }
      view = nextView;
      models.forEach(({ city, model }) => {
        const { x, y } = toScreen(city);
        model.group.position.set(x, -y, y / Math.tan(ELEVATION));
        model.group.rotation.set(ELEVATION - Math.PI / 2, 0, Math.PI / 4);
        model.group.scale.setScalar((city.width / 100) * view.scale);
        model.animate(seconds);
      });
      renderer.render(scene, camera);
    },
    hitTest(x: number, y: number): string | null {
      scene.updateMatrixWorld();
      raycaster.setFromCamera(
        new THREE.Vector2((x / view.width) * 2 - 1, 1 - (y / view.height) * 2),
        camera,
      );
      const [first] = raycaster.intersectObjects(
        [...models.values()].map(({ model }) => model.hit),
        false,
      );
      return first ? (first.object.userData.structureId as string) : null;
    },
    dispose() {
      models.forEach(disposeEntry);
      models.clear();
      factory.dispose();
      renderer.dispose();
    },
  };
}
