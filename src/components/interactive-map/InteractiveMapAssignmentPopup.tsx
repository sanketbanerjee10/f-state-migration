import { Plus, X } from 'lucide-react';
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
  stageAllianceTags: Record<MapAssignmentStage, string[]>;
  isSaving: boolean;
  isPersonalMap: boolean;
  allianceLimitReached: boolean;
  onAssign: (regionId: string, allianceId: string | null, stage?: MapAssignmentStage) => void;
  onAddAlliance: () => void;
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
  stageAllianceTags,
  isSaving,
  isPersonalMap,
  allianceLimitReached,
  onAssign,
  onAddAlliance,
  onDismiss,
  onRetryAlliances,
}: InteractiveMapAssignmentPopupProps) {
  const { t } = useTranslation();
  const renderAllianceOptions = (tags: string[], stage?: MapAssignmentStage) => {
    const assign = (allianceId: string | null) => {
      if (stage) onAssign(region.id, allianceId, stage);
      else onAssign(region.id, allianceId);
    };
    return (
    <div
      className="map-assignment-options"
      role="group"
      aria-label={t('pages.leadership.map.alliance')}
    >
      <button
        type="button"
        className={tags.length === 0 ? 'selected' : ''}
        aria-pressed={tags.length === 0}
        disabled={isSaving}
        onClick={() => assign(null)}
      >
        {t('pages.leadership.map.unassigned')}
      </button>
      {alliances.map((alliance) => (
        <button
          type="button"
          key={alliance.id}
          className={tags.includes(alliance.tag) ? 'selected' : ''}
          aria-pressed={tags.includes(alliance.tag)}
          disabled={isSaving}
          onClick={() => assign(alliance.tag)}
        >
          <span className="map-color-dot" style={{ background: alliance.color }} />
          {isPersonalMap ? alliance.name : `${alliance.tag} ${alliance.name}`}
        </button>
      ))}
    </div>
    );
  };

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
            <div className="map-assignment-stage-rows">
              {(['initial', 'final'] as const).map((stage) => (
                <section
                  key={stage}
                  className={`map-assignment-stage-row map-assignment-stage-${stage}`}
                  aria-label={t(`pages.leadership.map.assignmentModes.${stage}`)}
                >
                  <h3>{t(`pages.leadership.map.assignmentModes.${stage}`)}</h3>
                  {renderAllianceOptions(stageAllianceTags[stage], stage)}
                </section>
              ))}
            </div>
          )}
          {mapMode !== 'both' && renderAllianceOptions(allianceTags)}
        </>
      ) : (
        isPersonalMap ? (
          <div className="map-alliance-empty" data-testid="map-alliance-empty">
            <p>{t('personalMap.emptyAlliancePrompt')}</p>
            <button
              type="button"
              className="map-alliance-add map-alliance-empty-action"
              disabled={isSaving || allianceLimitReached}
              onClick={onAddAlliance}
            >
              <Plus size={14} aria-hidden="true" />
              {t('personalMap.addAlliance')}
            </button>
          </div>
        ) : (
          <p className="map-assignment-message">{t('components.dashboard.noAlliances')}</p>
        )
      )}
    </section>
  );
}
