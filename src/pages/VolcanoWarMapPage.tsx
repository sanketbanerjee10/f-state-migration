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
  labelPoint: { x: number; y: number };
}> = [
  { id: 'volcano', name: 'Blackridge Volcano', type: 'volcano', regionId: 'region-001', diameter: 125, labelPoint: { x: 550, y: 460 } },
  { id: 'energy', name: 'Energy Tower', type: 'energy-tower', regionId: 'region-002', diameter: 82, labelPoint: { x: 394, y: 300 } },
  { id: 'furnace', name: 'Lava Furnace', type: 'lava-furnace', regionId: 'region-004', diameter: 82, labelPoint: { x: 789, y: 500 } },
  {
    id: 'radiation',
    name: 'Radiation Warehouse',
    type: 'radiation-warehouse',
    regionId: 'region-003',
    diameter: 82,
    labelPoint: { x: 330, y: 590 },
  },
  ...Array.from({ length: 6 }, (_, index) => {
    const regionNumber = index + 5;
    return {
      id: `pool-${regionNumber}`,
      name: `Lava Pool ${regionNumber}`,
      type: 'lava-pool' as const,
      regionId: `region-${String(regionNumber).padStart(3, '0')}`,
      diameter: 90,
      labelPoint: regionNumber === 5
        ? { x: 547, y: 170 }
        : regionNumber === 6
          ? { x: 206, y: 305 }
          : regionNumber === 7
            ? { x: 206, y: 610 }
            : regionNumber === 8
              ? { x: 547, y: 720 }
              : regionNumber === 9
                ? { x: 889, y: 610 }
                : { x: 889, y: 305 },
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
      labelPoint: structure.labelPoint,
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
      showSelectedCityCoordinates={false}
      showAssignmentPopupCoordinates={false}
      assignmentPopupGap={100}
      allowMultiRegionAssignment
      showResetAssignments
      showImageDownload
      includeImageLegend={false}
    />
  );
}