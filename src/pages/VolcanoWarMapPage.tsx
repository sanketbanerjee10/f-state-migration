import {
  fitMapCanvasToContent,
  parseMapData,
  type VolcanoStructureType,
} from '@/lib/interactiveMapData';
import { getMostInteriorPoint } from '@/lib/mapRegionLabels';
import volcanoWarMapJson from '@/lib/maps/volcano-war-map.json';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

const volcanoStructureAssignments: Array<{
  id: string;
  name: string;
  type: VolcanoStructureType;
  regionId: string;
  diameter: number;
}> = [
  { id: 'volcano', name: 'Blackridge Volcano', type: 'volcano', regionId: 'region-001', diameter: 170 },
  { id: 'energy', name: 'Energy Tower', type: 'energy-tower', regionId: 'region-002', diameter: 110 },
  { id: 'furnace', name: 'Lava Furnace', type: 'lava-furnace', regionId: 'region-004', diameter: 110 },
  {
    id: 'radiation',
    name: 'Radiation Warehouse',
    type: 'radiation-warehouse',
    regionId: 'region-003',
    diameter: 110,
  },
  ...Array.from({ length: 6 }, (_, index) => {
    const regionNumber = index + 5;
    return {
      id: `pool-${regionNumber}`,
      name: `Lava Pool ${regionNumber}`,
      type: 'lava-pool' as const,
      regionId: `region-${String(regionNumber).padStart(3, '0')}`,
      diameter: 90,
    };
  }),
];

export const volcanoWarMapDefinition = fitMapCanvasToContent(parseMapData({
  ...volcanoWarMapJson,
  regions: volcanoWarMapJson.regions.map((region) => {
    const structure = volcanoStructureAssignments.find(({ regionId }) => regionId === region.id);
    if (!structure) throw new Error(`No volcano structure is assigned to ${region.id}.`);
    return { ...region, name: structure.name, cityId: structure.id };
  }),
  cities: volcanoStructureAssignments.map((structure) => {
    const region = volcanoWarMapJson.regions.find(({ id }) => id === structure.regionId);
    if (!region) throw new Error(`The volcano map is missing ${structure.regionId}.`);
    const city = volcanoWarMapJson.cities.find(({ regionId }) => regionId === structure.regionId);
    if (!city) throw new Error(`The volcano map has no structure anchor in ${structure.regionId}.`);
    const position = structure.type === 'lava-pool'
      ? region.centroid
      : getMostInteriorPoint(region.points);
    return {
      ...city,
      id: structure.id,
      name: structure.name,
      type: structure.type,
      x: position.x,
      y: position.y,
      width: structure.diameter,
      height: structure.diameter,
      regionId: structure.regionId,
    };
  }),
}, 'generic'));

export function VolcanoWarMapPage() {
  return (
    <OfflineMapEditorPage
      mapKey="state565.offlineMap.volcanoWar.v1"
      mapName="Volcano War"
      mapDefinition={volcanoWarMapDefinition}
      initialZoom={1}
      showMapFrame={false}
      showAssignmentPatterns={false}
      showRegionAllianceLabels
      showAllianceOverlays={false}
      showCursorCoordinates={false}
      assignmentPopupGap={100}
      allowMultiRegionAssignment={false}
      showResetAssignments
      showImageDownload
      includeImageLegend={false}
    />
  );
}