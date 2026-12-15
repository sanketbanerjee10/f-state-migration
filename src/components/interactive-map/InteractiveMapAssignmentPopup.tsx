import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Point, Region } from '@/lib/interactiveMapData';
import type { MapAssignmentStage, MapViewMode } from '@/lib/mapAssignments';
import type { InteractiveMapAlliance } from './InteractiveMapSidebar';

interface AssignmentPopupPosition {
  x: number;
  y: number;
  mapPoint: Point;
}

interface InteractiveMapAssignmentPopupProps {
  position: AssignmentPopupPosition;
  region: Region;
  regionLabel: string;
  allianceTags: string[];
  alliances: InteractiveMapAlliance[];
  isAllianceLoading: boolean;
  isAllianceError: boolean;
  hasAllianceData: boolean;
  mapMode: MapViewMode;
  assignmentStage: MapAssignmentStage;
  isSaving: boolean;
  isPersonalMap: boolean;
  onStageChange: (stage: MapAssignmentStage) => void;
  onAssign: (regionId: string, allianceId: string | null) => void;
  onDismiss: () => void;
  onRetryAlliances: () => void;
}

export function InteractiveMapAssignmentPopup({
  position,
  region,
  regionLabel,
  allianceTags,
  alliances,
  isAllianceLoading,
  isAllianceError,
  hasAllianceData,
  mapMode,
  assignmentStage,
  isSaving,
  isPersonalMap,
  onStageChange,
  onAssign,
  onDismiss,
  onRetryAlliances,
}: InteractiveMapAssignmentPopupProps) {
  const { t } = useTranslation();

  return (
    <section
      className="map-assignment-popup"
      data-testid="map-assignment-popup"
      data-tour="assignment-popup"
      data-tour-nonblocking="true"
      style={{ left: position.x, top: position.y }}
      aria-label={t('pages.leadership.map.alliance')}
      role="dialog"
    >
      <div className="map-assignment-popup-header">
        <strong>
          {regionLabel} ({position.mapPoint.x.toFixed(1)}, {position.mapPoint.y.toFixed(1)})
        </strong>
        <button
          type="button"
          className="map-assignment-close"
          aria-label={t('common.actions.close')}
          onClick={onDismiss}
        >
          <X size={14} />
        </button>
      </div>
      {isAllianceLoading ? (
        <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>
      ) : isAllianceError && !hasAllianceData ? (
        <div className="map-assignment-message map-assignment-error">
          <p>{t('components.dashboard.alliancesFailed')}</p>
          <button type="button" onClick={onRetryAlliances}>{t('common.actions.retry')}</button>
        </div>
      ) : alliances.length ? (
        <>
          {mapMode === 'both' && (
            <div
              className="map-assignment-stage-controls"
              role="group"
              aria-label={t('pages.leadership.map.assignmentModes.label')}
            >
              {(['initial', 'final'] as const).map((stage) => (
                <button
                  type="button"
                  key={stage}
                  className={assignmentStage === stage ? 'selected' : ''}
                  aria-pressed={assignmentStage === stage}
                  onClick={() => onStageChange(stage)}
                >
                  {t(`pages.leadership.map.assignmentModes.${stage}`)}
                </button>
              ))}
            </div>
          )}
          <div
            className="map-assignment-options"
            role="group"
            aria-label={t('pages.leadership.map.alliance')}
          >
            <button
              type="button"
              className={allianceTags.length === 0 ? 'selected' : ''}
              aria-pressed={allianceTags.length === 0}
              disabled={isSaving}
              onClick={() => onAssign(region.id, null)}
            >
              {t('pages.leadership.map.unassigned')}
            </button>
            {alliances.map((alliance) => (
              <button
                type="button"
                key={alliance.id}
                className={allianceTags.includes(alliance.tag) ? 'selected' : ''}
                aria-pressed={allianceTags.includes(alliance.tag)}
                disabled={isSaving}
                onClick={() => onAssign(region.id, alliance.tag)}
              >
                <span className="map-color-dot" style={{ background: alliance.color }} />
                {isPersonalMap ? alliance.name : `${alliance.tag} ${alliance.name}`}
              </button>
            ))}
          </div>
        </>
      ) : (
        <p className="map-assignment-message">{t('components.dashboard.noAlliances')}</p>
      )}
    </section>
  );
}
