import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as THREE from 'three';
import { THREE_STRESS_CONFIG } from '@/game/rendering/three/ThreeStressConfig';
import './three-stress.css';

export function ThreeStressTestPage() {
  const { t } = useTranslation();
  const hostRef = useRef<HTMLDivElement>(null);
  const metricsRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const host = hostRef.current;
    const metrics = metricsRef.current;
    if (!host || !metrics) return;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        powerPreference: 'high-performance',
      });
    } catch (error) {
      metrics.textContent = t('game.stressTest.webglUnavailable', {
        error: error instanceof Error ? error.message : String(error),
      });
      return;
    }

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, THREE_STRESS_CONFIG.maxPixelRatio));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;
    host.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#17201e');

    const hemisphere = new THREE.HemisphereLight('#d8e9df', '#26342f', 1.1);
    const directional = new THREE.DirectionalLight('#fff4d6', 1.35);
    directional.position.set(180, 420, 260);
    scene.add(hemisphere, directional);

    const floorGeometry = new THREE.PlaneGeometry(
      THREE_STRESS_CONFIG.arenaWidth,
      THREE_STRESS_CONFIG.arenaHeight,
    );
    const floorMaterial = new THREE.MeshLambertMaterial({ color: '#31443b' });
    const floor = new THREE.Mesh(floorGeometry, floorMaterial);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const enemyGeometry = new THREE.BoxGeometry(18, 28, 18);
    const enemyMaterial = new THREE.MeshLambertMaterial({ color: '#a8bd72' });
    const enemies = new THREE.InstancedMesh(
      enemyGeometry,
      enemyMaterial,
      THREE_STRESS_CONFIG.enemyCount,
    );
    enemies.frustumCulled = false;
    scene.add(enemies);

    const projectileGeometry = new THREE.SphereGeometry(4, 8, 6);
    const projectileMaterial = new THREE.MeshLambertMaterial({ color: '#ffd37a' });
    const projectiles = new THREE.InstancedMesh(
      projectileGeometry,
      projectileMaterial,
      THREE_STRESS_CONFIG.projectileCount,
    );
    projectiles.frustumCulled = false;
    scene.add(projectiles);

    const camera = new THREE.PerspectiveCamera(
      THREE_STRESS_CONFIG.fieldOfViewDegrees,
      1,
      1,
      3000,
    );

    const enemyX = new Float32Array(THREE_STRESS_CONFIG.enemyCount);
    const enemyZ = new Float32Array(THREE_STRESS_CONFIG.enemyCount);
    const enemyVX = new Float32Array(THREE_STRESS_CONFIG.enemyCount);
    const enemyVZ = new Float32Array(THREE_STRESS_CONFIG.enemyCount);
    const projectileX = new Float32Array(THREE_STRESS_CONFIG.projectileCount);
    const projectileZ = new Float32Array(THREE_STRESS_CONFIG.projectileCount);
    const projectileVX = new Float32Array(THREE_STRESS_CONFIG.projectileCount);
    const projectileVZ = new Float32Array(THREE_STRESS_CONFIG.projectileCount);

    for (let index = 0; index < THREE_STRESS_CONFIG.enemyCount; index += 1) {
      enemyX[index] = (Math.random() - 0.5) * THREE_STRESS_CONFIG.arenaWidth;
      enemyZ[index] = (Math.random() - 0.5) * THREE_STRESS_CONFIG.arenaHeight;
      enemyVX[index] = (Math.random() - 0.5) * 55;
      enemyVZ[index] = (Math.random() - 0.5) * 55;
    }

    for (let index = 0; index < THREE_STRESS_CONFIG.projectileCount; index += 1) {
      projectileX[index] = (Math.random() - 0.5) * THREE_STRESS_CONFIG.arenaWidth;
      projectileZ[index] = (Math.random() - 0.5) * THREE_STRESS_CONFIG.arenaHeight;
      projectileVX[index] = (Math.random() - 0.5) * 260;
      projectileVZ[index] = (Math.random() - 0.5) * 260;
    }

    const matrix = new THREE.Object3D();
    let frameRequest = 0;
    let previousTime = 0;
    let lastStatsTime = performance.now();
    let fpsFrames = 0;
    let contextLost = false;
    const frameTimes: number[] = [];

    const resize = () => {
      const bounds = host.getBoundingClientRect();
      if (bounds.width <= 0 || bounds.height <= 0) return;
      renderer.setPixelRatio(
        Math.min(window.devicePixelRatio || 1, THREE_STRESS_CONFIG.maxPixelRatio),
      );
      renderer.setSize(bounds.width, bounds.height, false);
      camera.aspect = bounds.width / bounds.height;

      const pitch = THREE_STRESS_CONFIG.cameraPitchDegreesFromHorizontal *
        Math.PI / 180;
      const horizontalFit = (THREE_STRESS_CONFIG.arenaWidth / 2) /
        (Math.tan(THREE.MathUtils.degToRad(
          THREE_STRESS_CONFIG.fieldOfViewDegrees / 2,
        )) * camera.aspect);
      const verticalFit = (THREE_STRESS_CONFIG.arenaHeight / 2) /
        Math.tan(THREE.MathUtils.degToRad(
          THREE_STRESS_CONFIG.fieldOfViewDegrees / 2,
        ));
      const distance = Math.max(horizontalFit, verticalFit) * 1.08;
      camera.position.set(
        0,
        Math.sin(pitch) * distance,
        Math.cos(pitch) * distance,
      );
      camera.lookAt(0, 0, 0);
      camera.updateProjectionMatrix();
    };

    const handleContextLost = (event: Event) => {
      event.preventDefault();
      contextLost = true;
      metrics.textContent = t('game.stressTest.contextLost');
    };
    const handleContextRestored = () => {
      contextLost = false;
      metrics.textContent = t('game.stressTest.contextRestored');
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    resize();

    const animate = (time: number) => {
      frameRequest = window.requestAnimationFrame(animate);
      if (contextLost) return;

      const frameStart = performance.now();
      const deltaSeconds = previousTime === 0
        ? 0
        : Math.min((time - previousTime) / 1000, 0.05);
      previousTime = time;
      const simulationStart = performance.now();

      const halfWidth = THREE_STRESS_CONFIG.arenaWidth / 2 -
        THREE_STRESS_CONFIG.movementBoundsPadding;
      const halfHeight = THREE_STRESS_CONFIG.arenaHeight / 2 -
        THREE_STRESS_CONFIG.movementBoundsPadding;

      for (let index = 0; index < THREE_STRESS_CONFIG.enemyCount; index += 1) {
        enemyX[index] += enemyVX[index] * deltaSeconds;
        enemyZ[index] += enemyVZ[index] * deltaSeconds;
        if (enemyX[index] < -halfWidth || enemyX[index] > halfWidth) {
          enemyVX[index] *= -1;
          enemyX[index] = THREE.MathUtils.clamp(enemyX[index], -halfWidth, halfWidth);
        }
        if (enemyZ[index] < -halfHeight || enemyZ[index] > halfHeight) {
          enemyVZ[index] *= -1;
          enemyZ[index] = THREE.MathUtils.clamp(enemyZ[index], -halfHeight, halfHeight);
        }
        matrix.position.set(enemyX[index], 14, enemyZ[index]);
        matrix.rotation.set(0, time * 0.0004 + index * 0.013, 0);
        matrix.updateMatrix();
        enemies.setMatrixAt(index, matrix.matrix);
      }
      enemies.instanceMatrix.needsUpdate = true;

      for (let index = 0; index < THREE_STRESS_CONFIG.projectileCount; index += 1) {
        projectileX[index] += projectileVX[index] * deltaSeconds;
        projectileZ[index] += projectileVZ[index] * deltaSeconds;
        if (projectileX[index] < -halfWidth || projectileX[index] > halfWidth) {
          projectileVX[index] *= -1;
          projectileX[index] = THREE.MathUtils.clamp(projectileX[index], -halfWidth, halfWidth);
        }
        if (projectileZ[index] < -halfHeight || projectileZ[index] > halfHeight) {
          projectileVZ[index] *= -1;
          projectileZ[index] = THREE.MathUtils.clamp(projectileZ[index], -halfHeight, halfHeight);
        }
        matrix.position.set(projectileX[index], 28 + (index % 7) * 3, projectileZ[index]);
        matrix.rotation.set(0, 0, 0);
        matrix.updateMatrix();
        projectiles.setMatrixAt(index, matrix.matrix);
      }
      projectiles.instanceMatrix.needsUpdate = true;
      const simulationMs = performance.now() - simulationStart;

      const renderStart = performance.now();
      renderer.render(scene, camera);
      const renderMs = performance.now() - renderStart;
      const frameMs = performance.now() - frameStart;
      frameTimes.push(frameMs);
      if (frameTimes.length > 240) frameTimes.shift();
      fpsFrames += 1;

      if (time - lastStatsTime >= THREE_STRESS_CONFIG.statsPublishIntervalMs) {
        const elapsed = time - lastStatsTime;
        const fps = Math.round(fpsFrames * 1000 / elapsed);
        let frameTotal = 0;
        for (let index = 0; index < frameTimes.length; index += 1) {
          frameTotal += frameTimes[index];
        }
        const averageMs = frameTimes.length > 0
          ? frameTotal / frameTimes.length
          : 0;
        const sortedTimes = [...frameTimes].sort((left, right) => left - right);
        const percentileIndex = Math.min(
          sortedTimes.length - 1,
          Math.floor(sortedTimes.length * 0.95),
        );
        const p95Ms = sortedTimes[percentileIndex] ?? 0;
        const triangles =
          enemyGeometry.index?.count
            ? enemyGeometry.index.count / 3 * THREE_STRESS_CONFIG.enemyCount
            : enemyGeometry.attributes.position.count / 3 * THREE_STRESS_CONFIG.enemyCount;
        const projectileTriangles =
          projectileGeometry.index?.count
            ? projectileGeometry.index.count / 3 * THREE_STRESS_CONFIG.projectileCount
            : projectileGeometry.attributes.position.count / 3 * THREE_STRESS_CONFIG.projectileCount;

        metrics.textContent = [
          t('game.stressTest.version', { version: THREE_STRESS_CONFIG.version }),
          t('game.stressTest.fps', { fps }),
          t('game.stressTest.frame', {
            average: averageMs.toFixed(2),
            p95: p95Ms.toFixed(2),
          }),
          t('game.stressTest.simulation', { milliseconds: simulationMs.toFixed(2) }),
          t('game.stressTest.render', { milliseconds: renderMs.toFixed(2) }),
          t('game.stressTest.drawCalls', { count: renderer.info.render.calls }),
          t('game.stressTest.triangles', { count: Math.round(triangles + projectileTriangles) }),
          t('game.stressTest.entities', {
            enemies: THREE_STRESS_CONFIG.enemyCount,
            projectiles: THREE_STRESS_CONFIG.projectileCount,
          }),
        ].join('\n');
        fpsFrames = 0;
        lastStatsTime = time;
      }
    };
    frameRequest = window.requestAnimationFrame(animate);

    return () => {
      window.cancelAnimationFrame(frameRequest);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      scene.remove(floor, enemies, projectiles);
      floorGeometry.dispose();
      floorMaterial.dispose();
      enemyGeometry.dispose();
      enemyMaterial.dispose();
      projectileGeometry.dispose();
      projectileMaterial.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, [t]);

  return (
    <main className="three-stress-page">
      <div
        ref={hostRef}
        className="three-stress-host"
        aria-label={t('game.stressTest.scene')}
      />
      <pre ref={metricsRef} className="three-stress-metrics">
        {t('game.stressTest.initializing')}
      </pre>
    </main>
  );
}
