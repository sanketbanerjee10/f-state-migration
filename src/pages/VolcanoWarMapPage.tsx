import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { LanguageSelector } from '@/components/LanguageSelector';
import {
  acknowledgeVolcanoMapDisclaimer,
  hasAcknowledgedVolcanoMapDisclaimer,
} from '@/lib/capitalMapDisclaimer';
import {
  fitMapCanvasToContent,
  parseMapData,
  type VolcanoStructureType,
} from '@/lib/interactiveMapData';
import volcanoWarMapJson from '@/lib/maps/volcano-war-map.json';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

const volcanoStructureAssignments: Array<{
  id: string;
  name: string;
  type: VolcanoStructureType;
  regionId: string;
  diameter: number;
  position: { x: number; y: number };
  labelPoint: { x: number; y: number; z: number };
}> = [
  { id: 'volcano', name: 'Blackridge Volcano', type: 'volcano', regionId: 'region-001', diameter: 125, position: { x: 706, y: 548 }, labelPoint: { x: 550, y: 460, z: 0 } },
  { id: 'energy', name: 'Energy Tower', type: 'energy-tower', regionId: 'region-002', diameter: 82, position: { x: 573, y: 390 }, labelPoint: { x: 304, y: 350, z: 0 } },
  { id: 'furnace', name: 'Lava Furnace', type: 'lava-furnace', regionId: 'region-004', diameter: 82, position: { x: 949, y: 544 }, labelPoint: { x: 715, y: 470, z: 0 } },
  {
    id: 'radiation',
    name: 'Radiation Warehouse',
    type: 'radiation-warehouse',
    regionId: 'region-003',
    diameter: 82,
    position: { x: 563, y: 700 },
    labelPoint: { x: 600, y: 590, z: 0 },
  },
  ...Array.from({ length: 6 }, (_, index) => {
    const regionNumber = index + 5;
    const positionByRegion: Record<number, { x: number; y: number }> = {
      5: { x: 707, y: 246.14 },
      6: { x: 365.67, y: 398.57 },
      7: { x: 365.67, y: 703.43 },
      8: { x: 707, y: 855.86 },
      9: { x: 1048.33, y: 703.43 },
      10: { x: 1048.33, y: 398.57 },
    };
    return {
      id: `pool-${regionNumber}`,
      name: `Lava Pool ${regionNumber}`,
      type: 'lava-pool' as const,
      regionId: `region-${String(regionNumber).padStart(3, '0')}`,
      diameter: 81,
      position: positionByRegion[regionNumber],
      labelPoint: regionNumber === 5
        ? { x: 665, y: 115, z: 0 }
        : regionNumber === 6
          ? { x: 156, y: 305, z: 0 }
          : regionNumber === 7
            ? { x: 256, y: 610, z: 0 }
            : regionNumber === 8
              ? { x: 677, y: 715, z: 0 }
              : regionNumber === 9
                ? { x: 829, y: 610, z: 0 }
                : { x: 929, y: 305, z: 0 },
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
    const position = structure.position;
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
  const { t } = useTranslation();
  const [, navigate] = useLocation();
  const [hasAcknowledgedDisclaimer, setHasAcknowledgedDisclaimer] = useState(
    () => hasAcknowledgedVolcanoMapDisclaimer(),
  );

  if (!hasAcknowledgedDisclaimer) {
    return (
      <Dialog open>
        <DialogContent
          className="max-w-2xl gap-5"
          showCloseButton={false}
          onEscapeKeyDown={(event) => event.preventDefault()}
          onPointerDownOutside={(event) => event.preventDefault()}
        >
          <div className="flex items-start justify-between gap-3">
            <DialogHeader className="min-w-0 flex-1 space-y-2">
              <DialogTitle>{t('volcanoMapDisclaimer.title')}</DialogTitle>
              <DialogDescription>{t('volcanoMapDisclaimer.intro')}</DialogDescription>
            </DialogHeader>
            <div className="shrink-0">
              <LanguageSelector />
            </div>
          </div>
          <div className="space-y-4 text-sm leading-6">
            <p>{t('volcanoMapDisclaimer.sensitivity')}</p>
            <p>
              {t('volcanoMapDisclaimer.securityLead')}{' '}
              <strong>{t('volcanoMapDisclaimer.localData')}</strong>
            </p>
            <p>{t('volcanoMapDisclaimer.responsibility')}</p>
            <p>{t('volcanoMapDisclaimer.recovery')}</p>
            <p><strong>{t('volcanoMapDisclaimer.acknowledgment')}</strong></p>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => navigate('/map')}
            >
              {t('volcanoMapDisclaimer.goBack')}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                acknowledgeVolcanoMapDisclaimer();
                setHasAcknowledgedDisclaimer(true);
              }}
            >
              {t('volcanoMapDisclaimer.continue')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <OfflineMapEditorPage
      mapKey="state565.offlineMap.volcanoWar.v1"
      mapName="Volcano War"
      mapDefinition={volcanoWarMapDefinition}
      initialZoom={1}
      showMapFrame={false}
      showAssignmentPatterns={false}
      showRegionAllianceLabels
      curvedAllianceLabels
      showAllianceOverlays={false}
      showCursorCoordinates={false}
      showSelectedCityCoordinates={false}
      showAssignmentPopupCoordinates={false}
      assignmentPopupGap={100}
      allowMultiRegionAssignment
      showResetAssignments
      showImageDownload
      includeImageLegend={false}
      allowMultipleMaps
    />
  );
}