import mapJson from '../../docs/map/svs/svs_map.json';
import { parseMapData } from '@/lib/interactiveMapData';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

const capitalWarMap = parseMapData(mapJson, 'generic');

export function CapitalWarMapPage() {
  return (
    <OfflineMapEditorPage
      mapKey="state565.offlineMap.capitalWar.svs.v1"
      mapName="Capital War"
      mapDefinition={capitalWarMap}
      showMapFrame={false}
      showAssignmentPatterns={false}
      showRegionAllianceLabels
      showResetAssignments
      allowMultipleMaps
    />
  );
}
