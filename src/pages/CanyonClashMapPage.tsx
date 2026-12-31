import { useState } from 'react';
import canyonClashMapJson from '@/lib/maps/canyon-clash-map.json';
import { parseMapData } from '@/lib/interactiveMapData';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

export const canyonClashMapDefinition = parseMapData({
  ...canyonClashMapJson,
  alliances: [],
  cities: canyonClashMapJson.cities.map((city) => ({ ...city, allianceId: null })),
}, 'generic');

export function CanyonClashMapPage() {
  const [structuresReady, setStructuresReady] = useState(false);

  return (
    <OfflineMapEditorPage
          mapKey="state565.offlineMap.canyonClash.players.v1"
          mapName="Canyon Clash"
          mapDefinition={canyonClashMapDefinition}
          initialZoom={1}
          showMapFrame
          showRegionBorders={false}
          structureOnlyAssignment
          playerCentric
          draggableStructures
          showStructureCoordinates={false}
          regionHighlights={[
        {
          regionId: 'region-001',
          border: '#ef4444',
          fill: 'rgba(239, 68, 68, 0.16)',
          box: { left: 0, top: 0, right: 157, bottom: 185 },
        },
        {
          regionId: 'region-003',
          border: '#3b82f6',
          fill: 'rgba(59, 130, 246, 0.16)',
          box: { left: 935, top: 904, right: 1086, bottom: 1086 },
        },
          ]}
          showAssignmentPatterns={false}
          showRegionAllianceLabels={false}
          showAllianceOverlays={false}
          showCursorCoordinates={false}
          showSelectedCityCoordinates={false}
          showAssignmentPopupCoordinates={false}
          assignmentPopupGap={100}
          allowMultiRegionAssignment={false}
          showResetAssignments={false}
          showImageDownload
          includeImageLegend={false}
          allowMultipleMaps
          onStructuresReady={() => setStructuresReady(true)}
          mapStructuresLoading={!structuresReady}
        />
  );
}
