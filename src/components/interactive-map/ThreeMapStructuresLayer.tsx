import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from 'react';
import * as THREE from 'three';
import type { City, Point } from '@/lib/interactiveMapData';
import { getTurretHeadingAngle } from '@/lib/mapStructureTargets';

const CAMERA_ELEVATION = Math.PI / 7;
const CAMERA_DISTANCE = 1_600;

export interface ThreeMapStructuresHandle {
  hitTestMapPoint: (point: Point) => string | null;
  renderToCanvas: (targetCanvas: HTMLCanvasElement, view: MapStructureView) => void;
}

export interface MapStructureView {
  scale: number;
  offsetX: number;
  offsetY: number;
}

interface ThreeMapStructuresLayerProps {
  cities: City[];
  mapWidth: number;
  mapHeight: number;
  zoom: number;
  pan: Point;
  allianceColors: Record<string, string>;
  onRenderError: (error: unknown) => void;
}

interface StructureScene {
  renderer: THREE.WebGLRenderer;
  exportScene: StructureScene | null;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  structures: Map<string, THREE.Group>;
  hitTargets: THREE.Mesh[];
  ownerMaterials: Map<string, OwnedStructureMaterial[]>;
  appliedAllianceColors: Map<string, string | null>;
  raycaster: THREE.Raycaster;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
  sharedMaterials: Map<string, THREE.MeshStandardMaterial>;
}

interface OwnedStructureMaterial {
  material: THREE.MeshStandardMaterial;
  baseColor: THREE.Color;
}

function getUiColor(token: string, fallback: string): string {
  const value = window.getComputedStyle(document.documentElement).getPropertyValue(token).trim();
  return value ? `hsl(${value})` : fallback;
}

function getSharedMaterial(
  sceneState: StructureScene,
  key: string,
  options: THREE.MeshStandardMaterialParameters,
): THREE.MeshStandardMaterial {
  const cached = sceneState.sharedMaterials.get(key);
  if (cached) return cached;
  const material = new THREE.MeshStandardMaterial(options);
  sceneState.sharedMaterials.set(key, material);
  sceneState.materials.add(material);
  return material;
}

function makeStructureMaterialsOwned(
  sceneState: StructureScene,
  structureId: string,
  group: THREE.Group,
): void {
  const materialsBySource = new Map<THREE.MeshStandardMaterial, THREE.MeshStandardMaterial>();
  const ownedMaterials: OwnedStructureMaterial[] = [];

  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    const sourceMaterials = Array.isArray(object.material) ? object.material : [object.material];
    const instanceMaterials = sourceMaterials.map((sourceMaterial) => {
      if (!(sourceMaterial instanceof THREE.MeshStandardMaterial)) return sourceMaterial;
      let material = materialsBySource.get(sourceMaterial);
      if (!material) {
        material = sourceMaterial.clone();
        materialsBySource.set(sourceMaterial, material);
        sceneState.materials.add(material);
        ownedMaterials.push({ material, baseColor: material.color.clone() });
      }
      return material;
    });
    object.material = Array.isArray(object.material) ? instanceMaterials : instanceMaterials[0];
  });

  sceneState.ownerMaterials.set(structureId, ownedMaterials);
}

function createCapital(
  sceneState: StructureScene,
  city: City,
  defaultAccentColor: string,
): THREE.Group {
  const { scene, geometries, materials } = sceneState;
  const group = new THREE.Group();
  group.userData.structureId = city.id;
  const ownershipAccent = new THREE.MeshStandardMaterial({
    color: defaultAccentColor,
    metalness: 0.4,
    roughness: 0.46,
  });
  materials.add(ownershipAccent);
  const sharedMaterials = {
    concrete: getSharedMaterial(sceneState, 'capital-concrete', { color: '#526276', roughness: 0.92 }),
    concreteDark: getSharedMaterial(sceneState, 'capital-concrete-dark', { color: '#303e51', roughness: 0.88 }),
    metal: getSharedMaterial(sceneState, 'capital-metal', { color: '#3d5065', metalness: 0.68, roughness: 0.42 }),
    metalLight: getSharedMaterial(sceneState, 'capital-metal-light', { color: '#9aaabd', metalness: 0.55, roughness: 0.48 }),
    dome: getSharedMaterial(sceneState, 'capital-dome', { color: '#405f7c', metalness: 0.5, roughness: 0.36 }),
    window: getSharedMaterial(sceneState, 'capital-window', {
      color: '#d8e3f0',
      emissive: '#374d67',
      emissiveIntensity: 0.24,
      roughness: 0.55,
    }),
  };

  const box = (width: number, depth: number, height: number) => {
    const key = `box:${width}:${depth}:${height}`;
    let geometry = [...geometries].find((item) => item.name === key);
    if (!geometry) {
      geometry = new THREE.BoxGeometry(width, depth, height);
      geometry.name = key;
      geometries.add(geometry);
    }
    return geometry;
  };
  const cylinder = (top: number, bottom: number, height: number, segments: number) => {
    const key = `cylinder:${top}:${bottom}:${height}:${segments}`;
    let geometry = [...geometries].find((item) => item.name === key);
    if (!geometry) {
      geometry = new THREE.CylinderGeometry(top, bottom, height, segments);
      geometry.rotateX(Math.PI / 2);
      geometry.name = key;
      geometries.add(geometry);
    }
    return geometry;
  };
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotationZ = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.z = rotationZ;
    group.add(mesh);
    return mesh;
  };

  add(cylinder(32, 35, 7, 12), sharedMaterials.concrete, 0, 0, 3.5, Math.PI / 12);
  add(cylinder(29.5, 29.5, 1.2, 12), sharedMaterials.metal, 0, 0, 7.3, Math.PI / 12);
  add(cylinder(25, 27, 6, 12), sharedMaterials.concreteDark, 0, 0, 10.8, Math.PI / 12);
  add(cylinder(22.5, 23.5, 1.5, 32), sharedMaterials.metalLight, 0, 0, 14.3);

  const dome = new THREE.SphereGeometry(20, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2);
  dome.rotateX(Math.PI / 2);
  geometries.add(dome);
  add(dome, sharedMaterials.dome, 0, 0, 15);

  for (let index = 0; index < 8; index += 1) {
    const angle = (index / 8) * Math.PI * 2;
    const x = Math.cos(angle);
    const y = Math.sin(angle);
    add(box(7, 6, 8), sharedMaterials.concrete, x * 27, y * 27, 11, angle);
    add(box(3.2, 1.2, 2.2), sharedMaterials.window, x * 27, y * 27, 12.5, angle);
    add(box(4.2, 1.4, 2.8), ownershipAccent, x * 27, y * 27, 9.2, angle);

    const ribPoints = Array.from({ length: 10 }, (_, step) => {
      const progress = step / 9;
      const domeAngle = progress * Math.PI / 2;
      const radius = 19.5 * Math.sin(domeAngle);
      return new THREE.Vector3(
        Math.cos(angle) * radius,
        Math.sin(angle) * radius,
        15 + 19.5 * Math.cos(domeAngle),
      );
    });
    const ribGeometry = new THREE.TubeGeometry(
      new THREE.CatmullRomCurve3(ribPoints),
      16,
      0.48,
      5,
      false,
    );
    geometries.add(ribGeometry);
    group.add(new THREE.Mesh(ribGeometry, sharedMaterials.metalLight));
  }

  add(cylinder(2.4, 2.8, 3, 10), sharedMaterials.metal, 0, 0, 36.3);
  add(cylinder(0.7, 0.9, 8, 8), sharedMaterials.metalLight, 0, 0, 41.8);

  scene.add(group);
  return group;
}

function createTurret(
  sceneState: StructureScene,
  city: City,
  capital: City,
  defaultAccentColor: string,
): THREE.Group {
  const { scene, geometries, materials } = sceneState;
  const group = new THREE.Group();
  group.userData.structureId = city.id;
  const concrete = getSharedMaterial(sceneState, 'turret-concrete', {
    color: '#56687c',
    roughness: 0.9,
  });
  const darkMetal = getSharedMaterial(sceneState, 'turret-dark-metal', {
    color: '#2f4055',
    metalness: 0.72,
    roughness: 0.4,
  });
  const steel = getSharedMaterial(sceneState, 'turret-steel', {
    color: '#9aaabd',
    metalness: 0.65,
    roughness: 0.38,
  });
  const neutralAccent = new THREE.MeshStandardMaterial({
    color: defaultAccentColor,
    metalness: 0.38,
    roughness: 0.52,
  });
  for (const material of [concrete, darkMetal, steel, neutralAccent]) materials.add(material);

  const box = (width: number, depth: number, height: number) => {
    const key = `box:${width}:${depth}:${height}`;
    let geometry = [...geometries].find((item) => item.name === key);
    if (!geometry) {
      geometry = new THREE.BoxGeometry(width, depth, height);
      geometry.name = key;
      geometries.add(geometry);
    }
    return geometry;
  };
  const cylinder = (top: number, bottom: number, height: number, segments: number) => {
    const key = `cylinder:${top}:${bottom}:${height}:${segments}`;
    let geometry = [...geometries].find((item) => item.name === key);
    if (!geometry) {
      geometry = new THREE.CylinderGeometry(top, bottom, height, segments);
      geometry.rotateX(Math.PI / 2);
      geometry.name = key;
      geometries.add(geometry);
    }
    return geometry;
  };
  const add = (
    geometry: THREE.BufferGeometry,
    material: THREE.Material,
    x: number,
    y: number,
    z: number,
    rotationZ = 0,
    rotationY = 0,
  ) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.rotation.set(0, rotationY, rotationZ);
    group.add(mesh);
    return mesh;
  };
  const horizontalCylinder = (
    radius: number,
    length: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
  ) => add(cylinder(radius, radius, length, 16), material, x, y, z, 0, Math.PI / 2);

  add(cylinder(18, 20, 6, 8), concrete, 0, 0, 3, Math.PI / 8);
  add(cylinder(17, 17, 1.2, 32), darkMetal, 0, 0, 6.6);
  add(cylinder(13, 15, 3.5, 10), steel, 0, 0, 8.8, Math.PI / 10);
  add(cylinder(12, 12, 1.3, 32), darkMetal, 0, 0, 11.2);
  add(cylinder(10.5, 11.5, 8, 12), concrete, 0, 0, 15.8, Math.PI / 12);
  add(cylinder(11, 11, 1.2, 32), steel, 0, 0, 20.4);
  add(cylinder(7.5, 9.5, 2.4, 10), darkMetal, 0, 0, 22.2, Math.PI / 10);

  for (let index = 0; index < 4; index += 1) {
    const angle = (index / 4) * Math.PI / 2 + Math.PI / 4;
    const x = Math.cos(angle) * 14;
    const y = Math.sin(angle) * 14;
    const armor = add(box(5.5, 2.4, 5), concrete, x, y, 4.5, angle);
    armor.rotation.x = 0.06;
  }

  add(box(12, 8, 5), darkMetal, 7.5, 0, 20);
  add(box(5, 4, 6), steel, 12, 0, 20);
  horizontalCylinder(2.7, 17, 20, 0, 19.3, steel);
  horizontalCylinder(3.3, 2.3, 27.3, 0, 19.3, darkMetal);
  horizontalCylinder(1.7, 0.25, 28.5, 0, 19.3, concrete);
  horizontalCylinder(0.8, 0.4, 6.2, -5.8, 20, darkMetal);
  add(box(6.5, 1.4, 3.2), neutralAccent, 0, -10.8, 16.5);
  add(box(5.2, 1.2, 2.4), neutralAccent, 0, -17.2, 4.2);
  add(box(1.2, 2, 3.8), steel, -5, -10.4, 15.4);
  add(cylinder(0.4, 0.55, 7, 8), darkMetal, -7, 5, 25.7);

  group.rotation.z = getTurretHeadingAngle(city, capital);

  scene.add(group);
  return group;
}

function createStructureScene(
  canvas: HTMLCanvasElement,
  cities: City[],
  preserveDrawingBuffer = false,
): StructureScene {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    preserveDrawingBuffer,
  });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, CAMERA_DISTANCE * 3);
  const defaultAccentColor = getUiColor('--primary', '#448fdf');
  const structureScene: StructureScene = {
    renderer,
    exportScene: null,
    scene,
    camera,
    structures: new Map(),
    hitTargets: [],
    ownerMaterials: new Map(),
    appliedAllianceColors: new Map(),
    raycaster: new THREE.Raycaster(),
    geometries: new Set(),
    materials: new Set(),
    sharedMaterials: new Map(),
  };
  scene.add(new THREE.HemisphereLight('#d5e0dc', '#263038', 2.1));
  const keyLight = new THREE.DirectionalLight('#fff0d6', 2.5);
  keyLight.position.set(-180, -260, 420);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#9ab7c8', 0.9);
  fillLight.position.set(220, 180, 260);
  scene.add(fillLight);

  const capital = cities.find((city) => city.type === 'capital');
  if (!capital) return structureScene;
  const capitalGroup = createCapital(structureScene, capital, defaultAccentColor);
  makeStructureMaterialsOwned(structureScene, capital.id, capitalGroup);
  structureScene.structures.set(capital.id, capitalGroup);

  for (const city of cities.filter((item) => item.type === 'turret')) {
    const turretGroup = createTurret(
      structureScene,
      city,
      capital,
      defaultAccentColor,
    );
    makeStructureMaterialsOwned(structureScene, city.id, turretGroup);
    structureScene.structures.set(city.id, turretGroup);
  }

  const hitMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  structureScene.materials.add(hitMaterial);
  for (const city of cities.filter((item) => structureScene.structures.has(item.id))) {
    const group = structureScene.structures.get(city.id)!;
    const hitGeometry = new THREE.CylinderGeometry(
      Math.max(city.width, city.height) / 2,
      Math.max(city.width, city.height) / 2,
      70,
      32,
    );
    hitGeometry.rotateX(Math.PI / 2);
    structureScene.geometries.add(hitGeometry);
    const hitTarget = new THREE.Mesh(hitGeometry, hitMaterial);
    hitTarget.position.z = 35;
    hitTarget.userData.structureId = city.id;
    group.add(hitTarget);
    structureScene.hitTargets.push(hitTarget);
  }

  return structureScene;
}

function renderStructureScene(
  sceneState: StructureScene,
  canvas: HTMLCanvasElement,
  cities: City[],
  mapWidth: number,
  mapHeight: number,
  zoom: number,
  pan: Point,
  allianceColors: Record<string, string>,
  pixelRatio = window.devicePixelRatio || 1,
  exportView?: MapStructureView,
): void {
  const width = canvas.clientWidth || canvas.width;
  const height = canvas.clientHeight || canvas.height;
  if (!width || !height) return;
  sceneState.renderer.setPixelRatio(pixelRatio);
  sceneState.renderer.setSize(width, height, false);
  sceneState.camera.left = -width / 2;
  sceneState.camera.right = width / 2;
  sceneState.camera.top = height / 2;
  sceneState.camera.bottom = -height / 2;
  sceneState.camera.position.set(
    0,
    -Math.sin(CAMERA_ELEVATION) * CAMERA_DISTANCE,
    Math.cos(CAMERA_ELEVATION) * CAMERA_DISTANCE,
  );
  sceneState.camera.lookAt(0, 0, 0);
  sceneState.camera.updateProjectionMatrix();

  const scale = exportView?.scale ?? Math.min(width / mapWidth, height / mapHeight) * zoom;
  const offsetX = exportView?.offsetX ?? (width - mapWidth * scale) / 2 + pan.x;
  const offsetY = exportView?.offsetY ?? (height - mapHeight * scale) / 2 + pan.y;
  const cosElevation = Math.cos(CAMERA_ELEVATION);
  for (const city of cities) {
    const group = sceneState.structures.get(city.id);
    if (!group) continue;
    group.position.set(
      offsetX + city.x * scale - width / 2,
      -(offsetY + city.y * scale - height / 2) / cosElevation,
      0,
    );
    const modelScale = city.type === 'capital' ? 1.08 : 1.15;
    group.scale.set(
      scale * modelScale,
      (scale * modelScale) / cosElevation,
      scale * modelScale,
    );
    const allianceColor = allianceColors[city.id] ?? null;
    if (sceneState.appliedAllianceColors.get(city.id) !== allianceColor) {
      const ownerMaterials = sceneState.ownerMaterials.get(city.id) ?? [];
      const allianceHsl = allianceColor
        ? new THREE.Color(allianceColor).getHSL({ h: 0, s: 0, l: 0 })
        : null;
      for (const ownedMaterial of ownerMaterials) {
        if (!allianceHsl) {
          ownedMaterial.material.color.copy(ownedMaterial.baseColor);
          continue;
        }
        const baseHsl = ownedMaterial.baseColor.getHSL({ h: 0, s: 0, l: 0 });
        ownedMaterial.material.color.setHSL(
          allianceHsl.h,
          allianceHsl.s * 0.82,
          Math.max(0.24, Math.min(0.88, allianceHsl.l * (0.56 + baseHsl.l * 0.82))),
        );
      }
      sceneState.appliedAllianceColors.set(city.id, allianceColor);
    }
  }
  sceneState.renderer.render(sceneState.scene, sceneState.camera);
}

function disposeStructureScene(sceneState: StructureScene): void {
  for (const geometry of sceneState.geometries) geometry.dispose();
  for (const material of sceneState.materials) material.dispose();
  if (sceneState.exportScene) disposeStructureScene(sceneState.exportScene);
  sceneState.renderer.dispose();
}

function ThreeMapStructuresLayerComponent(
  {
    cities,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
    onRenderError,
  }: ThreeMapStructuresLayerProps,
  ref: Ref<ThreeMapStructuresHandle>,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<StructureScene | null>(null);
  const propsRef = useRef({
    cities,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
  });
  const onRenderErrorRef = useRef(onRenderError);
  const [renderFailed, setRenderFailed] = useState(false);

  propsRef.current = {
    cities,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
  };
  onRenderErrorRef.current = onRenderError;

  useImperativeHandle(ref, () => ({
    renderToCanvas(targetCanvas, view) {
      const currentScene = sceneRef.current;
      if (!currentScene) {
        throw new Error('Unable to render map structures for image export.');
      }

      const { cities: currentCities, mapWidth: currentMapWidth, mapHeight: currentMapHeight, allianceColors: currentAllianceColors } =
        propsRef.current;
      const canvas = currentScene.exportScene?.renderer.domElement ?? document.createElement('canvas');
      canvas.width = targetCanvas.width;
      canvas.height = targetCanvas.height;
      canvas.style.width = `${targetCanvas.width}px`;
      canvas.style.height = `${targetCanvas.height}px`;
      const exportScene = currentScene.exportScene ?? createStructureScene(canvas, currentCities, true);
      currentScene.exportScene = exportScene;
      renderStructureScene(
        exportScene,
        canvas,
        currentCities,
        currentMapWidth,
        currentMapHeight,
        1,
        { x: 0, y: 0 },
        currentAllianceColors,
        1,
        view,
      );

      const context = targetCanvas.getContext('2d');
      if (!context) {
        throw new Error('Unable to access the map image export canvas.');
      }
      context.save();
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.drawImage(canvas, 0, 0, targetCanvas.width, targetCanvas.height);
      context.restore();
    },
    hitTestMapPoint(point) {
      const canvas = canvasRef.current;
      const sceneState = sceneRef.current;
      if (!canvas || !sceneState) return null;
      const {
        cities: currentCities,
        mapWidth: currentMapWidth,
        mapHeight: currentMapHeight,
        zoom: currentZoom,
        pan: currentPan,
      } = propsRef.current;
      const width = canvas.clientWidth;
      const height = canvas.clientHeight;
      if (!width || !height) return null;
      const scale = Math.min(width / currentMapWidth, height / currentMapHeight) * currentZoom;
      const offsetX = (width - currentMapWidth * scale) / 2 + currentPan.x;
      const offsetY = (height - currentMapHeight * scale) / 2 + currentPan.y;
      const screenX = offsetX + point.x * scale;
      const screenY = offsetY + point.y * scale;
      sceneState.raycaster.setFromCamera(
        new THREE.Vector2((screenX / width) * 2 - 1, 1 - (screenY / height) * 2),
        sceneState.camera,
      );
      const hits = sceneState.raycaster.intersectObjects(sceneState.hitTargets, false);
      const cityIds = new Set(currentCities.map(({ id }) => id));
      const hitId = hits[0]?.object.userData.structureId;
      return typeof hitId === 'string' && cityIds.has(hitId) ? hitId : null;
    },
  }), []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sceneRef.current) return;
    const current = propsRef.current;
    try {
      sceneRef.current = createStructureScene(canvas, current.cities);
      renderStructureScene(
        sceneRef.current,
        canvas,
        current.cities,
        current.mapWidth,
        current.mapHeight,
        current.zoom,
        current.pan,
        current.allianceColors,
      );
    } catch (error) {
      setRenderFailed(true);
      onRenderErrorRef.current(error);
      return;
    }

    const resizeObserver = new ResizeObserver(() => {
      const sceneState = sceneRef.current;
      const current = propsRef.current;
      if (!sceneState) return;
      renderStructureScene(
        sceneState,
        canvas,
        current.cities,
        current.mapWidth,
        current.mapHeight,
        current.zoom,
        current.pan,
        current.allianceColors,
      );
    });
    resizeObserver.observe(canvas);
    return () => {
      resizeObserver.disconnect();
      if (sceneRef.current) disposeStructureScene(sceneRef.current);
      sceneRef.current = null;
    };
  }, []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    const sceneState = sceneRef.current;
    if (!canvas || !sceneState) return;
    renderStructureScene(
      sceneState,
      canvas,
      cities,
      mapWidth,
      mapHeight,
      zoom,
      pan,
      allianceColors,
    );
  }, [allianceColors, cities, mapHeight, mapWidth, pan, zoom]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="map-structures-three-canvas"
        aria-hidden="true"
        data-testid="map-structures-three-canvas"
      />
      {renderFailed && (
        <div className="map-structures-render-error" role="alert">
          3D map structures could not be rendered. Enable WebGL and reload the editor.
        </div>
      )}
    </>
  );
}

export const ThreeMapStructuresLayer = forwardRef(ThreeMapStructuresLayerComponent);
