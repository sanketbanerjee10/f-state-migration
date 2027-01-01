import * as THREE from 'three';
import type { City } from './interactiveMapData';
import {
  createCanyonStructureFactory,
  isBaseStructureType,
  type CanyonStructureModel,
} from './canyonStructureModels';
import {
  PLAYER_HQ_AURA_DURATION_MS,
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

const ELEVATION = THREE.MathUtils.degToRad(35.264);
const MILITARY_SHIELD_TRANSITION_DURATION_MS = 700;
const STRUCTURE_ROTATION_INVERSE = new THREE.Quaternion().setFromEuler(
  new THREE.Euler(ELEVATION - Math.PI / 2, 0, Math.PI / 4),
).invert();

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
  aura?: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
  auraExpiresAt?: number;
  auraSelected?: boolean;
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

function createPlayerAuraTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Unable to create the player HQ aura.');
  const gradient = context.createRadialGradient(64, 64, 40, 64, 64, 64);
  gradient.addColorStop(0, 'rgba(0, 130, 255, 0)');
  gradient.addColorStop(0.7, 'rgba(0, 130, 255, 0)');
  gradient.addColorStop(0.82, 'rgba(0, 150, 255, 0.62)');
  gradient.addColorStop(0.92, 'rgba(55, 190, 255, 0.9)');
  gradient.addColorStop(1, 'rgba(0, 130, 255, 0)');
  context.fillStyle = gradient;
  context.fillRect(0, 0, canvas.width, canvas.height);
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

  const removeAura = (entry: RenderedStructure) => {
    if (!entry.aura) return;
    entry.aura.geometry.dispose();
    entry.aura.material.map?.dispose();
    entry.aura.material.dispose();
    entry.aura.removeFromParent();
    entry.aura = undefined;
    entry.auraExpiresAt = undefined;
    entry.auraSelected = false;
  };

  const addAura = (
    entry: RenderedStructure,
    expiresAt: number | undefined,
    selected = false,
  ) => {
    if (!selected && (!expiresAt || expiresAt <= Date.now())) return;
    if (entry.aura) {
      if (selected) {
        entry.auraSelected = true;
        entry.auraExpiresAt = undefined;
      } else if (!entry.auraSelected && expiresAt !== undefined) {
        entry.auraExpiresAt = Math.max(entry.auraExpiresAt ?? 0, expiresAt);
      }
      return;
    }
    const material = new THREE.MeshBasicMaterial({
      map: createPlayerAuraTexture(),
      color: 0x168cff,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    const aura = new THREE.Mesh(new THREE.CircleGeometry(72, 64), material);
    aura.position.z = 1.5;
    aura.renderOrder = 1;
    entry.model.group.add(aura);
    entry.aura = aura;
    entry.auraSelected = selected;
    entry.auraExpiresAt = selected ? undefined : expiresAt;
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
    removeAura(entry);
    entry.model.dispose();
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
      models.forEach((entry, id) => {
        if (next.get(id)?.type !== entry.city.type) {
          disposeEntry(entry);
          models.delete(id);
        }
      });
      next.forEach((city, id) => {
        const entry = models.get(id);
        if (entry) {
          if (entry.aura && (entry.city.x !== city.x || entry.city.y !== city.y)) {
            removeAura(entry);
          }
          entry.city = city;
          if (city.id.startsWith('player-structure-')) {
            if (city.playerStructureAuraSelected) {
              addAura(entry, undefined, true);
            } else {
              if (entry.auraSelected) removeAura(entry);
              addAura(entry, city.playerStructureAuraUntil);
            }
          }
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
        (isPlayerStructure ? playerScene : scene).add(model.group);
        const rendered: RenderedStructure = {
          city,
          model,
          militaryShield: militaryShield?.group,
          militaryShieldSurface: militaryShield?.surface,
          militaryShieldRim: militaryShield?.rim,
          avatarUrl: null,
          avatarRequest: 0,
        };
        models.set(id, rendered);
        if (isPlayerStructure) {
          addAura(
            rendered,
            city.playerStructureAuraUntil,
            city.playerStructureAuraSelected,
          );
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
        renderer.setPixelRatio(Math.min(window.devicePixelRatio * 2, 3));
        renderer.setSize(nextView.width, nextView.height, false);
        camera.right = nextView.width;
        camera.bottom = -nextView.height;
        camera.updateProjectionMatrix();
      }
      view = nextView;
      const militaryShieldProgress = getMilitaryShieldProgress(seconds * 1000);
      models.forEach((entry) => {
        const { city, model, avatar, aura, auraExpiresAt } = entry;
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
        if (aura) {
          if (entry.auraSelected) {
            aura.scale.setScalar(1 + 0.04 * Math.sin(seconds * 6));
          } else if (auraExpiresAt !== undefined) {
            const remaining = auraExpiresAt - Date.now();
            if (remaining <= 0) {
              removeAura(entry);
            } else {
              aura.material.opacity = 0.9 * Math.min(1, remaining / 1500);
              aura.scale.setScalar(1 + 0.04 * Math.sin(seconds * 6));
            }
          }
        }
        model.animate(seconds);
      });
      scene.updateMatrixWorld();
      playerScene.updateMatrixWorld();
      renderer.render(scene, camera);
      renderer.clearDepth();
      renderer.render(playerScene, camera);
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
