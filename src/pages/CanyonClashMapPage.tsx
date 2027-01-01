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
import canyonClashMapJson from '@/lib/maps/canyon-clash-map.json';
import {
  acknowledgeCanyonClashMapDisclaimer,
  hasAcknowledgedCanyonClashMapDisclaimer,
} from '@/lib/capitalMapDisclaimer';
import { parseMapData } from '@/lib/interactiveMapData';
import { OfflineMapEditorPage } from './OfflineMapEditorPage';

export const canyonClashMapDefinition = parseMapData({
  ...canyonClashMapJson,
  alliances: [],
  cities: canyonClashMapJson.cities.map((city) => ({ ...city, allianceId: null })),
}, 'generic');

export function CanyonClashMapPage() {
  const { t } = useTranslation();
  const [, navigate] = useLocation();
  const [hasAcknowledgedDisclaimer, setHasAcknowledgedDisclaimer] = useState(
    () => hasAcknowledgedCanyonClashMapDisclaimer(),
  );
  const [structuresReady, setStructuresReady] = useState(false);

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
              <DialogTitle>{t('canyonClashMapDisclaimer.title')}</DialogTitle>
              <DialogDescription>{t('canyonClashMapDisclaimer.intro')}</DialogDescription>
            </DialogHeader>
            <div className="shrink-0">
              <LanguageSelector />
            </div>
          </div>
          <div className="space-y-4 text-sm leading-6">
            <p>{t('canyonClashMapDisclaimer.sensitivity')}</p>
            <p>
              {t('canyonClashMapDisclaimer.securityLead')}{' '}
              <strong>{t('canyonClashMapDisclaimer.localData')}</strong>
            </p>
            <p>{t('canyonClashMapDisclaimer.responsibility')}</p>
            <p>{t('canyonClashMapDisclaimer.recovery')}</p>
            <p><strong>{t('canyonClashMapDisclaimer.acknowledgment')}</strong></p>
          </div>
          <DialogFooter className="flex-col-reverse gap-2 sm:flex-row">
            <button
              type="button"
              className="button button-secondary"
              onClick={() => navigate('/map')}
            >
              {t('canyonClashMapDisclaimer.goBack')}
            </button>
            <button
              type="button"
              className="button button-primary"
              onClick={() => {
                acknowledgeCanyonClashMapDisclaimer();
                setHasAcknowledgedDisclaimer(true);
              }}
            >
              {t('canyonClashMapDisclaimer.continue')}
            </button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
      <OfflineMapEditorPage
        mapKey="state565.offlineMap.canyonClash.players.v1"
        mapName="Canyon Clash"
        mapDefinition={canyonClashMapDefinition}
        initialZoom={1}
        showMapFrame
        showRegionBorders={false}
        structureOnlyAssignment
        showCanyonStructureDetails
        showStructureAssignmentPopup={false}
        hideStructureNameLabelsForTypes={[
          'power-furnace',
          'water-plant',
          'field-hospital',
          'command-tent',
          'mutant-brute',
        ]}
        playerCentric
        draggableStructures
        showCanyonBeacons
        persistStructurePositions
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
        showMapModes
        canManageModes={false}
        showStagePatterns={false}
        showStageCompare={false}
        stageDialogTitle={t('canyonClashMap.modeSelectorTitle')}
        modeLabels={{
          'Minute 5': t('canyonClashMap.modes.minute5'),
          'Minute 10': t('canyonClashMap.modes.minute10'),
          'Minute 15': t('canyonClashMap.modes.minute15'),
          'Minute 20': t('canyonClashMap.modes.minute20'),
          'Minute 25': t('canyonClashMap.modes.minute25'),
        }}
        presetModes={[
          {
            name: 'Minute 5',
            patternId: 'pattern-02',
            description: t('canyonClashMap.modeDescriptions.minute5'),
          },
          {
            name: 'Minute 10',
            patternId: 'pattern-03',
            description: t('canyonClashMap.modeDescriptions.minute10'),
          },
          {
            name: 'Minute 15',
            patternId: 'pattern-04',
            description: t('canyonClashMap.modeDescriptions.minute15'),
          },
          {
            name: 'Minute 20',
            patternId: 'pattern-06',
            description: t('canyonClashMap.modeDescriptions.minute20'),
          },
          {
            name: 'Minute 25',
            patternId: 'pattern-07',
            description: t('canyonClashMap.modeDescriptions.minute25'),
          },
        ]}
        showRegionAllianceLabels={false}
        showAllianceOverlays={false}
        showCursorCoordinates={false}
        showSelectedCityCoordinates={false}
        showAssignmentPopupCoordinates={false}
        assignmentPopupGap={100}
        allowMultiRegionAssignment={false}
        showResetAssignments={false}
        showImageDownload
        imageDownloadModes={[
          {
            id: 'initial',
            name: 'Initial',
            label: t('pages.leadership.map.assignmentModes.startName'),
          },
          { id: 'offline-preset-minute-5', name: 'Minute 5', label: t('canyonClashMap.modes.minute5') },
          { id: 'offline-preset-minute-10', name: 'Minute 10', label: t('canyonClashMap.modes.minute10') },
          { id: 'offline-preset-minute-15', name: 'Minute 15', label: t('canyonClashMap.modes.minute15') },
          { id: 'offline-preset-minute-20', name: 'Minute 20', label: t('canyonClashMap.modes.minute20') },
          { id: 'offline-preset-minute-25', name: 'Minute 25', label: t('canyonClashMap.modes.minute25') },
          {
            id: 'final',
            name: 'Final',
            label: t('pages.leadership.map.assignmentModes.endName'),
          },
        ]}
        includeImageLegend={false}
        allowMultipleMaps
        onStructuresReady={() => setStructuresReady(true)}
        mapStructuresLoading={!structuresReady}
      />
  );
}
