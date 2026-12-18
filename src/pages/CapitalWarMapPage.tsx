import { useCallback, useRef, useState } from 'react';
import attackMapJson from '../../docs/map/svs/attack_svs_map.json';
import defenceMapJson from '../../docs/map/svs/defence_svs_map.json';
import { parseMapData, type MapExport } from '@/lib/interactiveMapData';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

const MAP_CONTENT_PADDING = 4;

function fitMapCanvasToContent(map: MapExport): MapExport {
  const contentPoints = [
    ...map.regions.flatMap(({ points }) => points),
    ...map.cities.flatMap(({ x, y, width, height }) => [
      { x: x - width / 2, y: y - height / 2 },
      { x: x + width / 2, y: y + height / 2 },
    ]),
  ];
  const minX = Math.min(...contentPoints.map(({ x }) => x)) - MAP_CONTENT_PADDING;
  const minY = Math.min(...contentPoints.map(({ y }) => y)) - MAP_CONTENT_PADDING;
  const maxX = Math.max(...contentPoints.map(({ x }) => x)) + MAP_CONTENT_PADDING;
  const maxY = Math.max(...contentPoints.map(({ y }) => y)) + MAP_CONTENT_PADDING;

  return {
    ...map,
    mapWidth: maxX - minX,
    mapHeight: maxY - minY,
    regions: map.regions.map((region) => ({
      ...region,
      points: region.points.map(({ x, y }) => ({ x: x - minX, y: y - minY })),
    })),
    cities: map.cities.map((city) => ({
      ...city,
      x: city.x - minX,
      y: city.y - minY,
    })),
  };
}

const capitalWarAttackMap = fitMapCanvasToContent(parseMapData(attackMapJson, 'generic'));
const capitalWarDefenceMap = parseMapData(defenceMapJson, 'generic');
const capitalWarAllianceStorageKey = 'state565.offlineMap.capitalWar.svs.alliances.v1';
const MAP_FADE_OUT_DURATION_MS = 220;
const MAP_FADE_IN_DURATION_MS = 280;

function waitForMapTransition(duration: number): Promise<void> {
  const delay = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : duration;
  return new Promise((resolve) => window.setTimeout(resolve, delay));
}

export function CapitalWarMapPage() {
  const [activeMap, setActiveMap] = useState<'attack' | 'defence'>('attack');
  const [isSwitching, setIsSwitching] = useState(false);
  const [hasSwitchedMaps, setHasSwitchedMaps] = useState(false);
  const [mapTransition, setMapTransition] = useState<'idle' | 'fade-out' | 'fade-in'>('idle');
  const saveDraftRef = useRef<(() => Promise<void>) | null>(null);
  const registerSaveDraft = useCallback((saveDraft: (() => Promise<void>) | null) => {
    saveDraftRef.current = saveDraft;
  }, []);

  const handleModeChange = (nextMap: 'attack' | 'defence') => {
    if (nextMap === activeMap || isSwitching) return;
    const saveDraft = saveDraftRef.current;
    if (!saveDraft) {
      console.error('Unable to switch the Capital War map before its save handler is ready.');
      return;
    }

    setIsSwitching(true);
    void saveDraft()
      .then(async () => {
        setMapTransition('fade-out');
        await waitForMapTransition(MAP_FADE_OUT_DURATION_MS);
        setHasSwitchedMaps(true);
        setActiveMap(nextMap);
        setMapTransition('fade-in');
        await waitForMapTransition(MAP_FADE_IN_DURATION_MS);
        setMapTransition('idle');
      })
      .catch((error: unknown) => {
        console.error('Unable to save the current Capital War map before switching.', error);
      })
      .finally(() => setIsSwitching(false));
  };

  const renderModeSelector = () => (
    <div
      className="capital-war-mode-selector"
      data-active-map={activeMap}
      data-has-switched={hasSwitchedMaps}
      data-tour="map-modes"
      role="group"
      aria-label="Capital War map mode"
    >
      <span className="capital-war-mode-selector-indicator" aria-hidden="true" />
      <button
        type="button"
        className="button"
        aria-label="Attack map"
        aria-pressed={activeMap === 'attack'}
        data-testid="capital-war-attack-mode"
        disabled={isSwitching}
        onClick={() => handleModeChange('attack')}
      >
        Attack
      </button>
      <button
        type="button"
        className="button"
        aria-label="Defence map"
        aria-pressed={activeMap === 'defence'}
        data-testid="capital-war-defence-mode"
        disabled={isSwitching}
        onClick={() => handleModeChange('defence')}
      >
        Defence
      </button>
    </div>
  );

  return (
    <div className="capital-war-map-transition" data-transition={mapTransition}>
      <OfflineMapEditorPage
        key={activeMap}
        mapKey={activeMap === 'attack'
          ? 'state565.offlineMap.capitalWar.svs.v1'
          : 'state565.offlineMap.capitalWar.svs.defence.v1'}
        mapName={activeMap === 'attack' ? 'Capital War' : 'Capital War Defence'}
        mapDefinition={activeMap === 'attack' ? capitalWarAttackMap : capitalWarDefenceMap}
        initialZoom={activeMap === 'attack' ? 1 : undefined}
        sharedAllianceStorageKey={capitalWarAllianceStorageKey}
        showMapFrame={false}
        showAssignmentPatterns={false}
        showRegionAllianceLabels
        showCursorCoordinates={false}
        showResetAssignments
        showImageDownload
        includeImageLegend={false}
        allowMultipleMaps
        mapStageActions={renderModeSelector()}
        onSaveDraftReady={registerSaveDraft}
      />
    </div>
  );
}
