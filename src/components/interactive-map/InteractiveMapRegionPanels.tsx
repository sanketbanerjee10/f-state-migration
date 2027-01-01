import { ChevronDown, Clock, Coins, Sparkles, Timer, Trophy, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { City } from '@/lib/interactiveMapData';
import type { MapViewMode } from '@/lib/mapAssignments';

export type StructureObjectiveKey =
  | 'militaryBase'
  | 'fieldHospital'
  | 'waterRefinery'
  | 'energyCell'
  | 'canyonCaptainMinute5'
  | 'canyonCaptainMinute15'
  | 'canyonCaptainMinute25';

interface SelectedRegionPanelProps {
  regionName: string;
  city?: City;
  objectiveDetails?: StructureObjectiveKey;
  viewingAllianceTag: string | null;
  mapMode: MapViewMode;
  initialAllianceName: string;
  finalAllianceName: string;
  currentAllianceName: string;
  showCityCoordinates?: boolean;
  onClose: () => void;
}

export function SelectedRegionPanel({
  regionName,
  city,
  objectiveDetails,
  viewingAllianceTag,
  mapMode,
  initialAllianceName,
  finalAllianceName,
  currentAllianceName,
  showCityCoordinates = true,
  onClose,
}: SelectedRegionPanelProps) {
  const { t } = useTranslation();
  const objectiveKey = objectiveDetails
    ? `canyonClashMap.structureDetails.objectives.${objectiveDetails}`
    : undefined;
  const buffsGranted = objectiveKey
    ? t(`${objectiveKey}.buffsGranted`, { defaultValue: '' })
    : '';
  const objectiveNote = objectiveKey
    ? t(`${objectiveKey}.note`, { defaultValue: '' })
    : '';
  const timingLabel = objectiveDetails?.startsWith('canyonCaptain')
    ? 'spawnTime'
    : 'openTime';
  const hasPointYields = Boolean(
    objectiveDetails && !objectiveDetails.startsWith('canyonCaptain'),
  );

  return (
    <section
      className={`map-selected-region${viewingAllianceTag ? ' map-selected-region-with-alliance' : ''}${objectiveDetails ? ' map-selected-region-objective' : ''}`}
      aria-live="polite"
      data-testid="map-selected-region"
    >
      <div className="map-selected-region-heading">
        <h2>{objectiveKey ? t(`${objectiveKey}.name`) : regionName}</h2>
        <button
          type="button"
          className="map-assignment-close"
          aria-label={t('common.actions.close')}
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      {objectiveNote && (
        <p className="map-selected-region-objective-note">{objectiveNote}</p>
      )}
      {objectiveDetails ? (
        <dl className="map-selected-region-objective-details">
          <div>
            <dt><Clock size={14} aria-hidden="true" />{t(`canyonClashMap.structureDetails.${timingLabel}`)}</dt>
            <dd>{objectiveKey && t(`${objectiveKey}.spawnOpenTime`)}</dd>
          </div>
          {buffsGranted && (
            <div>
              <dt><Sparkles size={14} aria-hidden="true" />{t('canyonClashMap.structureDetails.buffsGranted')}</dt>
              <dd>{buffsGranted}</dd>
            </div>
          )}
          {hasPointYields && (
            <div>
              <dt><Coins size={14} aria-hidden="true" />{t('canyonClashMap.structureDetails.points')}</dt>
              <dd className={`map-selected-region-point-yields${objectiveDetails === 'energyCell' ? ' map-selected-region-point-yields-single' : ''}`}>
                {objectiveDetails === 'energyCell' ? (
                  <span className="map-selected-region-point-card">
                    <span className="map-selected-region-point-card-heading">
                      <Trophy size={13} aria-hidden="true" />
                      <span>{objectiveKey && t(`${objectiveKey}.returnLabel`)}</span>
                    </span>
                    <strong>{objectiveKey && t(`${objectiveKey}.returnPoints`)}</strong>
                  </span>
                ) : (
                  <>
                    <span className="map-selected-region-point-card">
                      <span className="map-selected-region-point-card-heading">
                        <Trophy size={13} aria-hidden="true" />
                        <span>{t('canyonClashMap.structureDetails.firstCapture')}</span>
                      </span>
                      <strong>{objectiveKey && t(`${objectiveKey}.firstCapturePoints`)}</strong>
                    </span>
                    <span className="map-selected-region-point-card">
                      <span className="map-selected-region-point-card-heading">
                        <Timer size={13} aria-hidden="true" />
                        <span>{t('canyonClashMap.structureDetails.pointsPerMinute')}</span>
                      </span>
                      <strong>{objectiveKey && t(`${objectiveKey}.sustainedPoints`)}</strong>
                    </span>
                  </>
                )}
              </dd>
            </div>
          )}
        </dl>
      ) : (
        <>
          {showCityCoordinates && city && (
            <p data-testid="map-selected-city-coordinates">
              {t('pages.leadership.map.coordinates', {
                x: city.x.toFixed(1),
                y: city.y.toFixed(1),
              })}
            </p>
          )}
          {mapMode === 'both' ? (
            <>
              <p>{t('pages.leadership.map.assignmentModes.initial')}: {initialAllianceName}</p>
              <p>{t('pages.leadership.map.assignmentModes.final')}: {finalAllianceName}</p>
            </>
          ) : (
            <p>{t('pages.leadership.map.alliance')}: {currentAllianceName}</p>
          )}
        </>
      )}
    </section>
  );
}

interface AllianceSummaryPanelProps {
  tag: string | null;
  label: string;
  color: string;
  isMobile: boolean;
  expanded: boolean;
  contentId: string;
  levels: [number, number][];
  regionCount: number;
  onToggleExpanded: () => void;
  onOpenDetails: () => void;
  onClose: () => void;
}

export function AllianceSummaryPanel({
  tag,
  label,
  color,
  isMobile,
  expanded,
  contentId,
  levels,
  regionCount,
  onToggleExpanded,
  onOpenDetails,
  onClose,
}: AllianceSummaryPanelProps) {
  const { t } = useTranslation();
  if (!tag) return null;

  return (
    <section
      className={`map-alliance-summary${isMobile && !expanded ? ' map-alliance-summary-collapsed' : ''}`}
      aria-live="polite"
      data-testid="map-alliance-summary"
      style={{ borderLeftColor: color }}
    >
      <div className="map-alliance-summary-heading">
        {isMobile ? (
          <button
            type="button"
            className="map-alliance-summary-toggle"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={onToggleExpanded}
          >
            <span className="map-color-dot" style={{ background: color }} />
            <h2>{label}</h2>
            <ChevronDown className="map-alliance-summary-chevron" size={15} aria-hidden="true" />
          </button>
        ) : (
          <div className="map-alliance-summary-toggle">
            <span className="map-color-dot" style={{ background: color }} />
            <h2>{label}</h2>
          </div>
        )}
        <button
          type="button"
          className="map-assignment-close"
          aria-label={t('common.actions.close')}
          onClick={onClose}
        >
          <X size={14} />
        </button>
      </div>
      <div
        className="map-alliance-summary-accordion"
        id={contentId}
        aria-hidden={isMobile && !expanded}
        inert={isMobile && !expanded}
      >
        <div className="map-alliance-summary-accordion-inner">
          {levels.length ? (
            <div className="map-alliance-levels">
              {levels.map(([level, count]) => (
                <div className="map-alliance-level" key={level}>
                  <span>{t('pages.leadership.map.level')} {level}</span>
                  <strong>{count}</strong>
                </div>
              ))}
            </div>
          ) : (
            <p className="map-alliance-summary-empty">
              {t('pages.leadership.map.noAssignedRegions')}
            </p>
          )}
          {regionCount > 0 && (
            <button type="button" className="map-alliance-more-detail" onClick={onOpenDetails}>
              {t('pages.leadership.map.moreDetail')}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
