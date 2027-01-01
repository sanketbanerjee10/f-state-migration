import * as THREE from 'three';
import {
  CANYON_MAP_ELEVATION_DEGREES,
  type City,
} from './interactiveMapData';
import {
  createCanyonStructureFactory,
  isBaseStructureType,
  type CanyonStructureModel,
} from './canyonStructureModels';
import {
  PLAYER_AVATAR_RIGHT_OFFSET,
  PLAYER_AVATAR_RISE_PX,
  PLAYER_AVATAR_SIZE,
  getPlayerHqDisplayPosition,
  type PlayerHqPositionTransition,
} from './playerStructureLayout';

export interface CanyonMapView {
  scale: number;
  panX: number;
  panY: number;
  width: number;
  height: number;
}

const ELEVATION = THREE.MathUtils.degToRad(CANYON_MAP_ELEVATION_DEGREES);
const MILITARY_SHIELD_TRANSITION_DURATION_MS = 700;
const BOSS_GROUND_TRANSITION_DURATION_MS = 900;
const STRUCTURE_ROTATION_INVERSE = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(ELEVATION - Math.PI / 2, 0, Math.PI / 4),
).invert();

interface GroundTransition {
  from: number;
  to: number;
  startedAt: number;
}

export function getBossGroundTransitionProgress(
  transition: GroundTransition,
  now: number,
): number {
  const progress = Math.min(
    1,
    Math.max(0, (now - transition.startedAt) / BOSS_GROUND_TRANSITION_DURATION_MS),
  );
  const easedProgress = progress * progress * (3 - 2 * progress);
  return transition.from + (transition.to - transition.from) * easedProgress;
}

interface MilitaryShieldTransition {
  from: number;
  to: number;
  startedAt: number;
}

interface RenderedStructure {
  city: City;
  model: CanyonStructureModel;
  militaryShield?: THREE.Group;
  militaryShieldSurface?: THREE.Mesh<THREE.SphereGeometry, THREE.MeshBasicMaterial>;
  militaryShieldRim?: THREE.Mesh<THREE.TorusGeometry, THREE.MeshBasicMaterial>;
  avatar?: THREE.Sprite;
  avatarMaterial?: THREE.SpriteMaterial;
  avatarUrl: string | null;
  avatarRequest: number;
  groundProgress?: number;
  groundTransition?: GroundTransition;
}

function createMilitaryCenterShield() {
  const radius = 60;
  const group = new THREE.Group();
  const surfaceMaterial = new THREE.MeshBasicMaterial({
    color: 0x72d9ff,
    transparent: true,
    opacity: 0.2,
    side: THREE.DoubleSide,
    depthWrite: false,
    toneMapped: false,
  });
  const surfaceGeometry = new THREE.SphereGeometry(
    radius,
    40,
    24,
    0,
    Math.PI * 2,
    0,
    Math.PI / 2,
  );
  surfaceGeometry.rotateX(Math.PI / 2);
  const surface = new THREE.Mesh(surfaceGeometry, surfaceMaterial);
  surface.renderOrder = 2;
  group.add(surface);

  const rimMaterial = new THREE.MeshBasicMaterial({
    color: 0x8be4ff,
    transparent: true,
    opacity: 0.75,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const rim = new THREE.Mesh(
    new THREE.TorusGeometry(radius, 1.5, 8, 64),
    rimMaterial,
  );
  rim.position.z = 1;
  rim.renderOrder = 3;
  group.add(rim);
  return { group, surface, rim };
}

function createAvatarTexture(image: HTMLImageElement): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the player avatar preview.');
  const side = Math.min(image.naturalWidth, image.naturalHeight);
  const left = (image.naturalWidth - side) / 2;
  const top = (image.naturalHeight - side) / 2;
  context.drawImage(image, left, top, side, side, 0, 0, 128, 128);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}

export function createCanyonStructureLayer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    preserveDrawingBuffer: true,
  });
  renderer.autoClear = false;
  const scene = new THREE.Scene();
  const playerScene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 0, -1, 1, 40000);
  camera.position.z = 20000;
  const addLighting = (targetScene: THREE.Scene) => {
    const sun = new THREE.DirectionalLight(0xfff0d8, 2);
    sun.position.set(-0.7, 0.8, 0.7);
    targetScene.add(new THREE.HemisphereLight(0xffffff, 0x8a7660, 1.7), sun);
  };
  addLighting(scene);
  addLighting(playerScene);

  const factory = createCanyonStructureFactory();
  const models = new Map<string, RenderedStructure>();
  const raycaster = new THREE.Raycaster();
  let militaryCenterShieldVisible = false;
  let militaryShieldTransition: MilitaryShieldTransition = {
    from: 0,
    to: 0,
    startedAt: 0,
  };
  let energyStationActive = true;
  let playerHqPositionTransition: PlayerHqPositionTransition | null = null;
  let view: CanyonMapView = { scale: 1, panX: 0, panY: 0, width: 1, height: 1 };

  const getGroundProgress = (entry: RenderedStructure, now: number) => (
    entry.groundTransition
      ? getBossGroundTransitionProgress(entry.groundTransition, now)
      : entry.groundProgress ?? 1
  );

  const transitionBossGround = (
    entry: RenderedStructure,
    target: number,
    now: number,
  ) => {
    if (!entry.model.setGroundRiseProgress) return;
    const current = getGroundProgress(entry, now);
    if (current === target) {
      entry.groundProgress = target;
      entry.groundTransition = undefined;
      return;
    }
    entry.groundProgress = current;
    entry.groundTransition = { from: current, to: target, startedAt: now };
  };

  const getMilitaryShieldProgress = (now: number) => {
    const linearProgress = Math.min(
      1,
      Math.max(0, (now - militaryShieldTransition.startedAt) / MILITARY_SHIELD_TRANSITION_DURATION_MS),
    );
    const easedProgress = linearProgress * linearProgress * (3 - 2 * linearProgress);
    return militaryShieldTransition.from
      + (militaryShieldTransition.to - militaryShieldTransition.from) * easedProgress;
  };

  const toScreen = (city: City) => ({
    x: city.x * view.scale + view.panX,
    y: city.y * view.scale + view.panY,
  });

  const setAvatar = (entry: RenderedStructure, url: string | undefined) => {
    const nextUrl = url ?? null;
    if (!nextUrl) {
      entry.avatarRequest += 1;
      entry.avatarMaterial?.map?.dispose();
      entry.avatarMaterial?.dispose();
      entry.avatar?.removeFromParent();
      entry.avatar = undefined;
      entry.avatarMaterial = undefined;
      entry.avatarUrl = null;
      return;
    }
    if (entry.avatarUrl === nextUrl) return;
    entry.avatarUrl = nextUrl;
    const requestId = ++entry.avatarRequest;
    const image = new Image();
    image.onload = () => {
      if (requestId !== entry.avatarRequest || entry.avatarUrl !== nextUrl) return;
      const texture = createAvatarTexture(image);
      if (entry.avatarMaterial && entry.avatar) {
        entry.avatarMaterial.map?.dispose();
        entry.avatarMaterial.map = texture;
        entry.avatarMaterial.needsUpdate = true;
        return;
      }
      const material = new THREE.SpriteMaterial({
        map: texture,
        transparent: true,
        depthTest: false,
        depthWrite: false,
      });
      const avatar = new THREE.Sprite(material);
      avatar.userData.structureId = entry.city.id;
      avatar.scale.set(PLAYER_AVATAR_SIZE, PLAYER_AVATAR_SIZE, 1);
      entry.model.group.add(avatar);
      entry.avatar = avatar;
      entry.avatarMaterial = material;
    };
    image.onerror = (error) => {
      console.error('Unable to load the player avatar for its map structure.', error);
    };
    image.src = nextUrl;
  };

  const disposeEntry = (entry: RenderedStructure) => {
    entry.avatarRequest += 1;
    entry.avatarMaterial?.map?.dispose();
    entry.avatarMaterial?.dispose();
    entry.avatar?.removeFromParent();
    entry.militaryShield?.traverse((object) => {
      if (object instanceof THREE.Mesh) {
        const materials = Array.isArray(object.material)
          ? object.material
          : [object.material];
        materials.forEach((material) => material.dispose());
      }
    });
    entry.model.dispose();
  };

  const resizeRenderer = (width: number, height: number, pixelRatio: number) => {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    camera.right = width;
    camera.bottom = -height;
    camera.updateProjectionMatrix();
  };

  const renderFrame = (nextView: CanyonMapView, seconds: number) => {
    view = nextView;
    const militaryShieldProgress = getMilitaryShieldProgress(seconds * 1000);
    models.forEach((entry) => {
      const { city, model, avatar } = entry;
      if (entry.groundTransition) {
        const progress = getGroundProgress(entry, seconds * 1000);
        entry.groundProgress = progress;
        model.setGroundRiseProgress?.(progress);
        if (progress === entry.groundTransition.to) {
          const target = entry.groundTransition.to;
          entry.groundTransition = undefined;
          if (target === 0) {
            disposeEntry(entry);
            models.delete(city.id);
            return;
          }
        }
      }
      const displayCity = {
        ...city,
        ...getPlayerHqDisplayPosition(
          city,
          playerHqPositionTransition,
          seconds * 1000,
        ),
      };
      const { x, y } = toScreen(displayCity);
      model.group.position.set(x, -y, y / Math.tan(ELEVATION));
      model.group.rotation.set(ELEVATION - Math.PI / 2, 0, Math.PI / 4);
      const structureScale = (city.width / 100) * view.scale;
      model.group.scale.setScalar(structureScale);
      if (avatar) {
        avatar.position.set(
          PLAYER_AVATAR_RIGHT_OFFSET,
          PLAYER_AVATAR_RISE_PX / structureScale,
          model.height * 0.5,
        ).applyQuaternion(STRUCTURE_ROTATION_INVERSE);
      }
      const shieldPulse = 0.5 + 0.5 * Math.sin(seconds * 2.4);
      if (entry.militaryShield) {
        entry.militaryShield.visible = militaryCenterShieldVisible
          || militaryShieldProgress > 0;
        entry.militaryShield.scale.setScalar(0.94 + militaryShieldProgress * 0.06);
      }
      if (entry.militaryShieldSurface) {
        entry.militaryShieldSurface.material.opacity =
          (0.16 + shieldPulse * 0.06) * militaryShieldProgress;
      }
      if (entry.militaryShieldRim) {
        entry.militaryShieldRim.material.opacity =
          (0.58 + shieldPulse * 0.24) * militaryShieldProgress;
      }
      model.animate(seconds);
    });
    scene.updateMatrixWorld();
    playerScene.updateMatrixWorld();
    renderer.clear();
    renderer.render(scene, camera);
    renderer.clearDepth();
    renderer.render(playerScene, camera);
  };

  return {
    setStructures(
      structures: City[],
      positionTransition?: PlayerHqPositionTransition | null,
    ) {
      playerHqPositionTransition = positionTransition ?? null;
      const next = new Map(structures
        .filter((city) => isBaseStructureType(city.type))
        .map((city) => [city.id, city]));
      const now = performance.now();
      models.forEach((entry, id) => {
        const nextCity = next.get(id);
        if (nextCity?.type === entry.city.type) return;
        if (!nextCity && entry.city.type === 'mutant-brute') {
          if (entry.groundTransition?.to !== 0) {
            transitionBossGround(entry, 0, now);
          }
          return;
        }
        disposeEntry(entry);
        models.delete(id);
      });
      next.forEach((city, id) => {
        const entry = models.get(id);
        if (entry) {
          if (city.type === 'mutant-brute' && entry.groundTransition?.to !== 1) {
            transitionBossGround(entry, 1, now);
          }
          entry.city = city;
          setAvatar(entry, city.playerImageUrl);
          return;
        }
        const model = factory.build(city);
        model.setActive(energyStationActive);
        const militaryShield = city.type === 'command-tent' &&
            (city.name === 'Military 1' || city.name === 'Military 2')
          ? createMilitaryCenterShield()
          : undefined;
        if (militaryShield) {
          militaryShield.group.visible = militaryCenterShieldVisible
            || getMilitaryShieldProgress(performance.now()) > 0;
          model.group.add(militaryShield.group);
        }
        const isPlayerStructure = city.id.startsWith('player-structure-');
        const targetScene = isPlayerStructure || city.type === 'canyon-beacon'
          ? playerScene
          : scene;
        targetScene.add(model.group);
        const rendered: RenderedStructure = {
          city,
          model,
          militaryShield: militaryShield?.group,
          militaryShieldSurface: militaryShield?.surface,
          militaryShieldRim: militaryShield?.rim,
          avatarUrl: null,
          avatarRequest: 0,
          ...(city.type === 'mutant-brute' && {
            groundProgress: 0,
            groundTransition: { from: 0, to: 1, startedAt: now },
          }),
        };
        models.set(id, rendered);
        if (rendered.groundProgress !== undefined) {
          model.setGroundRiseProgress?.(rendered.groundProgress);
        }
        setAvatar(rendered, city.playerImageUrl);
      });
    },
    setAssignments(colorsById: Record<string, readonly string[]>) {
      models.forEach(({ model }, id) => model.setOwner(colorsById[id]));
    },
    setMilitaryCenterShield(visible: boolean) {
      if (visible === militaryCenterShieldVisible) return;
      const now = performance.now();
      const currentProgress = getMilitaryShieldProgress(now);
      militaryCenterShieldVisible = visible;
      militaryShieldTransition = {
        from: currentProgress,
        to: visible ? 1 : 0,
        startedAt: now,
      };
      models.forEach(({ militaryShield }) => {
        if (militaryShield) militaryShield.visible = visible || currentProgress > 0;
      });
    },
    setEnergyStationActive(active: boolean) {
      energyStationActive = active;
      models.forEach(({ model }) => model.setActive(active));
    },
    render(nextView: CanyonMapView, seconds: number) {
      if (
        nextView.width !== view.width
        || nextView.height !== view.height
        || camera.right === 1
      ) {
        resizeRenderer(
          nextView.width,
          nextView.height,
          Math.min(window.devicePixelRatio * 2, 3),
        );
      }
      renderFrame(nextView, seconds);
    },
    renderToCanvas(targetCanvas: HTMLCanvasElement, nextView: CanyonMapView, seconds: number) {
      if (!targetCanvas.width || !targetCanvas.height) {
        throw new Error('Unable to render Canyon Clash structures for image export.');
      }
      const liveView = view;
      const pixelRatio = Math.min(window.devicePixelRatio * 2, 3);
      try {
        resizeRenderer(targetCanvas.width, targetCanvas.height, 1);
        renderFrame(nextView, seconds);
        const context = targetCanvas.getContext('2d');
        if (!context) {
          throw new Error('Unable to access the map image export canvas.');
        }
        context.save();
        context.setTransform(1, 0, 0, 1, 0, 0);
        context.drawImage(renderer.domElement, 0, 0, targetCanvas.width, targetCanvas.height);
        context.restore();
      } finally {
        resizeRenderer(liveView.width, liveView.height, pixelRatio);
        renderFrame(liveView, seconds);
      }
    },
    hitTest(x: number, y: number): string | null {
      scene.updateMatrixWorld();
      playerScene.updateMatrixWorld();
      raycaster.setFromCamera(
        new THREE.Vector2((x / view.width) * 2 - 1, 1 - (y / view.height) * 2),
        camera,
      );
      const hitTargets = [...models.values()].flatMap(({ model, avatar }) =>
        avatar ? [model.hit, avatar] : [model.hit]);
      const [first] = raycaster.intersectObjects(hitTargets, false);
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
