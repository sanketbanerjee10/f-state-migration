import {
  forwardRef,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type Ref,
} from 'react';
import * as THREE from 'three';
import { isVolcanoStructureType, type City, type Point } from '@/lib/interactiveMapData';
import { getTurretHeadingAngle } from '@/lib/mapStructureTargets';
import {
  createVolcanoStructureFactory,
  type VolcanoStructureFactory,
  type VolcanoStructureModel,
} from '@/lib/volcanoStructureModels';
import {
  createCanyonStructureLayer,
  type CanyonMapView,
} from '@/lib/canyonStructureLayer';
import type { PlayerHqPositionTransition } from '@/lib/playerStructureLayout';
import {
  applyOwnership,
  buildStructure,
  disposeSharedStructureMaterials,
  type OwnershipRig,
  type StructureModel,
} from '@/lib/threeStructureModels';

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
  energyStationActive?: boolean;
  playerHqPositionTransition?: PlayerHqPositionTransition | null;
  showMilitaryCenterShield?: boolean;
  mapWidth: number;
  mapHeight: number;
  zoom: number;
  pan: Point;
  allianceColors: Record<string, string | readonly string[]>;
  onRenderError: (error: unknown) => void;
  onReady?: () => void;
}

interface StructureScene {
  renderer: THREE.WebGLRenderer;
  exportScene: StructureScene | null;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  structures: Map<string, THREE.Group>;
  hitTargets: THREE.Mesh[];
  structureModels: Map<string, StructureModel>;
  volcanoModels: Map<string, VolcanoStructureModel>;
  volcanoFactory: VolcanoStructureFactory | null;
  ownershipRigs: Map<string, OwnershipRig>;
  appliedAllianceColors: Map<string, string | null>;
  raycaster: THREE.Raycaster;
  geometries: Set<THREE.BufferGeometry>;
  materials: Set<THREE.Material>;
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
  const structureScene: StructureScene = {
    renderer,
    exportScene: null,
    scene,
    camera,
    structures: new Map(),
    hitTargets: [],
    structureModels: new Map(),
    volcanoModels: new Map(),
    volcanoFactory: null,
    ownershipRigs: new Map(),
    appliedAllianceColors: new Map(),
    raycaster: new THREE.Raycaster(),
    geometries: new Set(),
    materials: new Set(),
  };
  scene.add(new THREE.HemisphereLight('#d5e0dc', '#263038', 2.1));
  const keyLight = new THREE.DirectionalLight('#fff0d6', 2.5);
  keyLight.position.set(-180, -260, 420);
  scene.add(keyLight);
  const fillLight = new THREE.DirectionalLight('#9ab7c8', 0.9);
  fillLight.position.set(220, 180, 260);
  scene.add(fillLight);

  const capital = cities.find((city) => city.type === 'capital');
  if (capital) {
    const capitalModel = buildStructure('capital');
    capitalModel.group.userData.structureId = capital.id;
    scene.add(capitalModel.group);
    structureScene.structureModels.set(capital.id, capitalModel);
    structureScene.ownershipRigs.set(capital.id, capitalModel.rig);
    structureScene.structures.set(capital.id, capitalModel.group);

    for (const city of cities.filter((item) => item.type === 'turret')) {
      const turretModel = buildStructure('turret');
      turretModel.group.userData.structureId = city.id;
      turretModel.group.rotation.z = getTurretHeadingAngle(city, capital);
      scene.add(turretModel.group);
      structureScene.structureModels.set(city.id, turretModel);
      structureScene.ownershipRigs.set(city.id, turretModel.rig);
      structureScene.structures.set(city.id, turretModel.group);
    }
  }

  const volcanoCities = cities.filter(({ type }) => isVolcanoStructureType(type));
  if (volcanoCities.length) {
    const factory = createVolcanoStructureFactory();
    structureScene.volcanoFactory = factory;
    for (const city of volcanoCities) {
      const model = factory.build(city);
      model.group.userData.structureId = city.id;
      scene.add(model.group);
      structureScene.volcanoModels.set(city.id, model);
      structureScene.structures.set(city.id, model.group);
      structureScene.hitTargets.push(model.hit);
    }
  }

  const hitMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
  structureScene.materials.add(hitMaterial);
  for (const city of cities.filter((item) =>
    structureScene.structures.has(item.id) && !structureScene.volcanoModels.has(item.id))) {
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
  allianceColors: Record<string, string | readonly string[]>,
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
    const modelScale = isVolcanoStructureType(city.type) ? 1 : city.type === 'capital' ? 1.08 : 1.15;
    group.scale.set(
      scale * modelScale,
      (scale * modelScale) / cosElevation,
      scale * modelScale,
    );
    const ownershipColors = allianceColors[city.id] ?? null;
    const ownershipKey = typeof ownershipColors === 'string'
      ? ownershipColors
      : ownershipColors?.join('\u001f') ?? null;
    if (sceneState.appliedAllianceColors.get(city.id) !== ownershipKey) {
      const volcanoModel = sceneState.volcanoModels.get(city.id);
      const rig = sceneState.ownershipRigs.get(city.id);
      if (volcanoModel) {
        volcanoModel.setOwner(
          typeof ownershipColors === 'string'
            ? [ownershipColors]
            : ownershipColors ?? [],
        );
      } else if (rig) {
        applyOwnership(rig, ownershipColors);
      }
      sceneState.appliedAllianceColors.set(city.id, ownershipKey);
    }
  }
  const seconds = performance.now() / 1000;
  sceneState.volcanoModels.forEach((model) => model.animate(seconds));
  sceneState.renderer.render(sceneState.scene, sceneState.camera);
}

function disposeStructureScene(sceneState: StructureScene): void {
  for (const geometry of sceneState.geometries) geometry.dispose();
  for (const material of sceneState.materials) material.dispose();
  for (const model of sceneState.structureModels.values()) model.dispose();
  for (const model of sceneState.volcanoModels.values()) model.dispose();
  sceneState.volcanoFactory?.dispose();
  if (sceneState.exportScene) disposeStructureScene(sceneState.exportScene);
  sceneState.renderer.dispose();
  if (!sceneState.exportScene) disposeSharedStructureMaterials();
}

function ThreeMapStructuresLayerComponent(
  {
    cities,
    showMilitaryCenterShield = false,
    energyStationActive = true,
    playerHqPositionTransition,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
    onRenderError,
    onReady,
  }: ThreeMapStructuresLayerProps,
  ref: Ref<ThreeMapStructuresHandle>,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canyonCanvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<StructureScene | null>(null);
  const canyonLayerRef = useRef<ReturnType<typeof createCanyonStructureLayer> | null>(null);
  const propsRef = useRef({
    cities,
    energyStationActive: energyStationActive ?? true,
    playerHqPositionTransition,
    showMilitaryCenterShield: showMilitaryCenterShield ?? false,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
  });
  const onRenderErrorRef = useRef(onRenderError);
  const onReadyRef = useRef(onReady);
  const [renderFailed, setRenderFailed] = useState(false);

  propsRef.current = {
    cities,
    energyStationActive: energyStationActive ?? true,
    playerHqPositionTransition,
    showMilitaryCenterShield: showMilitaryCenterShield ?? false,
    mapWidth,
    mapHeight,
    zoom,
    pan,
    allianceColors,
  };
  onRenderErrorRef.current = onRenderError;
  onReadyRef.current = onReady;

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
      if (canyonCanvasRef.current && canyonLayerRef.current && propsRef.current.cities.some((city) =>
        city.type === 'radome-tower'
        || city.type === 'water-plant'
        || city.type === 'field-hospital'
        || city.type === 'power-furnace'
        || city.type === 'command-tent'
        || city.type === 'command-base'
        || city.type === 'canyon-beacon')) {
        canyonLayerRef.current.renderToCanvas(targetCanvas, {
          scale: view.scale,
          panX: view.offsetX,
          panY: view.offsetY,
          width: targetCanvas.width,
          height: targetCanvas.height,
        }, performance.now() / 1000);
      }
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
      if (typeof hitId === 'string' && cityIds.has(hitId)) return hitId;
      const canyonHit = canyonLayerRef.current?.hitTest(
        screenX,
        screenY,
      );
      return typeof canyonHit === 'string' && cityIds.has(canyonHit) ? canyonHit : null;
    },
  }), []);

  useLayoutEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || sceneRef.current) return;
    const current = propsRef.current;
    try {
      sceneRef.current = createStructureScene(canvas, current.cities);
      if (canyonCanvasRef.current) {
        canyonLayerRef.current = createCanyonStructureLayer(canyonCanvasRef.current);
        canyonLayerRef.current.setStructures(
          current.cities,
          current.playerHqPositionTransition,
        );
        canyonLayerRef.current.setMilitaryCenterShield(current.showMilitaryCenterShield);
        canyonLayerRef.current.setEnergyStationActive(current.energyStationActive);
      }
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
      if (canyonCanvasRef.current && canyonLayerRef.current) {
        const width = canyonCanvasRef.current.clientWidth;
        const height = canyonCanvasRef.current.clientHeight;
        const scale = Math.min(width / current.mapWidth, height / current.mapHeight) * current.zoom;
        canyonLayerRef.current.render({
          scale,
          panX: (width - current.mapWidth * scale) / 2 + current.pan.x,
          panY: (height - current.mapHeight * scale) / 2 + current.pan.y,
          width,
          height,
        }, performance.now() / 1000);
      }
      onReadyRef.current?.();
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
      const canyonCanvas = canyonCanvasRef.current;
      if (canyonCanvas && canyonLayerRef.current) {
        const width = canyonCanvas.clientWidth;
        const height = canyonCanvas.clientHeight;
        const scale = Math.min(width / current.mapWidth, height / current.mapHeight) * current.zoom;
        canyonLayerRef.current.render({
          scale,
          panX: (width - current.mapWidth * scale) / 2 + current.pan.x,
          panY: (height - current.mapHeight * scale) / 2 + current.pan.y,
          width,
          height,
        }, performance.now() / 1000);
      }
    });
    resizeObserver.observe(canvas);
    if (canyonCanvasRef.current) {
      resizeObserver.observe(canyonCanvasRef.current);
    }
    let animationFrame = 0;
    if (sceneRef.current.volcanoModels.size || canyonLayerRef.current) {
      const animate = () => {
        const sceneState = sceneRef.current;
        if (!sceneState) return;
        const current = propsRef.current;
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
        const canyonCanvas = canyonCanvasRef.current;
        if (canyonCanvas && canyonLayerRef.current) {
          const width = canyonCanvas.clientWidth;
          const height = canyonCanvas.clientHeight;
          const scale = Math.min(width / current.mapWidth, height / current.mapHeight) * current.zoom;
          canyonLayerRef.current.render({
            scale,
            panX: (width - current.mapWidth * scale) / 2 + current.pan.x,
            panY: (height - current.mapHeight * scale) / 2 + current.pan.y,
            width,
            height,
          }, performance.now() / 1000);
        }
        animationFrame = window.requestAnimationFrame(animate);
      };
      animationFrame = window.requestAnimationFrame(animate);
    }
    return () => {
      resizeObserver.disconnect();
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
      if (sceneRef.current) disposeStructureScene(sceneRef.current);
      sceneRef.current = null;
      canyonLayerRef.current?.dispose();
      canyonLayerRef.current = null;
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
    const canyonCanvas = canyonCanvasRef.current;
    if (canyonCanvas && canyonLayerRef.current) {
      const width = canyonCanvas.clientWidth;
      const height = canyonCanvas.clientHeight;
      const scale = Math.min(width / mapWidth, height / mapHeight) * zoom;
      canyonLayerRef.current.setStructures(cities, playerHqPositionTransition);
      canyonLayerRef.current.setMilitaryCenterShield(showMilitaryCenterShield ?? false);
      canyonLayerRef.current.setEnergyStationActive(energyStationActive ?? true);
      canyonLayerRef.current.setAssignments(Object.fromEntries(
        Object.entries(allianceColors).map(([id, colors]) =>
          [id, typeof colors === 'string' ? [colors] : colors]),
      ));
      canyonLayerRef.current.render({
        scale,
        panX: (width - mapWidth * scale) / 2 + pan.x,
        panY: (height - mapHeight * scale) / 2 + pan.y,
        width,
        height,
      }, performance.now() / 1000);
    }
  }, [
    allianceColors,
    cities,
    energyStationActive,
    mapHeight,
    mapWidth,
    pan,
    playerHqPositionTransition,
    showMilitaryCenterShield,
    zoom,
  ]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="map-structures-three-canvas"
        aria-hidden="true"
        data-testid="map-structures-three-canvas"
      />
      <canvas
        ref={canyonCanvasRef}
        className="map-structures-three-canvas"
        aria-hidden="true"
        data-testid="canyon-map-structures-three-canvas"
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
