import type { RefObject } from 'react';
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
  popupRef: RefObject<HTMLDivElement | null>;
  position: AssignmentPopupPosition;
  region: Region;
  regionLabel: string;
  selectedRegionCount: number;
  allianceTags: string[];
  isUnassigned: boolean;
  alliances: InteractiveMapAlliance[];
  isAllianceLoading: boolean;
  isAllianceError: boolean;
  hasAllianceData: boolean;
  mapMode: MapViewMode;
  stageAllianceTags: Record<MapAssignmentStage, string[]>;
  stageAllianceUnassigned: Record<MapAssignmentStage, boolean>;
  isSaving: boolean;
  isPersonalMap: boolean;
  allianceLimitReached: boolean;
  onAssign: (regionId: string, allianceId: string | null, stage?: MapAssignmentStage) => void;
  onAddAlliance: () => void;
  onDismiss: () => void;
  onRetryAlliances: () => void;
}

export function InteractiveMapAssignmentPopup({
  popupRef,
  position,
  region,
  regionLabel,
  selectedRegionCount,
  allianceTags,
  isUnassigned,
  alliances,
  isAllianceLoading,
  isAllianceError,
  hasAllianceData,
  mapMode,
  stageAllianceTags,
  stageAllianceUnassigned,
  isSaving,
  isPersonalMap,
  allianceLimitReached,
  onAssign,
  onAddAlliance,
  onDismiss,
  onRetryAlliances,
}: InteractiveMapAssignmentPopupProps) {
  const { t } = useTranslation();
  const renderAllianceOptions = (tags: string[], unassigned: boolean, stage?: MapAssignmentStage) => {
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
        className={unassigned ? 'selected' : ''}
        aria-pressed={unassigned}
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
    <div
      ref={popupRef}
      className="map-assignment-stack"
      style={{ left: position.x, top: position.y }}
    >
      {selectedRegionCount > 1 && (
        <div
          className="map-assignment-selection-pill"
          data-testid="map-assignment-selection"
          aria-label={t('pages.leadership.map.regionCount', { count: selectedRegionCount })}
        >
          <strong>{t('pages.leadership.map.regionCount', { count: selectedRegionCount })}</strong>
          <button type="button" aria-label={t('common.actions.close')} onClick={onDismiss}>
            <X size={14} aria-hidden="true" />
          </button>
        </div>
      )}
      <section
        className="map-assignment-popup"
        data-testid="map-assignment-popup"
        data-tour="assignment-popup"
        data-tour-nonblocking="true"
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
                    {renderAllianceOptions(stageAllianceTags[stage], stageAllianceUnassigned[stage], stage)}
                  </section>
                ))}
              </div>
            )}
            {mapMode !== 'both' && renderAllianceOptions(allianceTags, isUnassigned)}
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
    </div>
  );
}
