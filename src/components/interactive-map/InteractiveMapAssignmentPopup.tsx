import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { Pin, PinOff, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { Point, Region } from '@/lib/interactiveMapData';
import type { MapAssignmentStage, MapViewMode } from '@/lib/mapAssignments';
import type { InteractiveMapAlliance } from './InteractiveMapSidebar';

interface AssignmentPopupPosition {
  x: number;
  y: number;
  mapPoint: Point;
}

interface AssignmentPopupDrag {
  pointerId: number;
  pointerType: string;
  startX: number;
  startY: number;
  popupX: number;
  popupY: number;
  startedAt: number;
  scrollTarget: HTMLElement | null;
  scrollTop: number;
  captureTarget: HTMLElement;
  didMove: boolean;
  didScroll: boolean;
}

interface InteractiveMapAssignmentPopupProps {
  popupRef: RefObject<HTMLDivElement | null>;
  position: AssignmentPopupPosition;
  isPinned: boolean;
  region: Region;
  regionLabel: string;
  showCoordinates?: boolean;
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
  onMove: (x: number, y: number) => void;
  onTogglePin: () => void;
  onRetryAlliances: () => void;
}

export function InteractiveMapAssignmentPopup({
  popupRef,
  position,
  isPinned,
  region,
  regionLabel,
  showCoordinates = true,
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
  onMove,
  onTogglePin,
  onRetryAlliances,
}: InteractiveMapAssignmentPopupProps) {
  const { t } = useTranslation();
  const [isDragging, setIsDragging] = useState(false);
  const dragRef = useRef<AssignmentPopupDrag | null>(null);
  const suppressClickRef = useRef(false);

  const handlePopupPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    const scrollTarget = event.target instanceof Element
      ? event.target.closest<HTMLElement>('.map-assignment-options, .map-assignment-stage-rows')
      : null;
    const activeScrollTarget = scrollTarget && scrollTarget.scrollHeight > scrollTarget.clientHeight
      ? scrollTarget
      : null;
    dragRef.current = {
      pointerId: event.pointerId,
      pointerType: event.pointerType,
      startX: event.clientX,
      startY: event.clientY,
      popupX: position.x,
      popupY: position.y,
      startedAt: Date.now(),
      scrollTarget: activeScrollTarget,
      scrollTop: activeScrollTarget?.scrollTop ?? 0,
      captureTarget: event.currentTarget,
      didMove: false,
      didScroll: false,
    };
  };

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      const deltaX = event.clientX - drag.startX;
      const deltaY = event.clientY - drag.startY;
      if (drag.pointerType === 'touch' && drag.scrollTarget && !drag.didMove) {
        const heldLongEnough = Date.now() - drag.startedAt >= 350;
        const movedHorizontally = Math.abs(deltaX) > Math.abs(deltaY);
        if (!heldLongEnough && !movedHorizontally) {
          if (Math.abs(deltaY) > 5) {
            drag.didScroll = true;
            drag.scrollTarget.scrollTop = drag.scrollTop - deltaY;
          }
          return;
        }
      }
      if (!drag.didMove && Math.hypot(deltaX, deltaY) <= 5) return;
      if (!drag.didMove) {
        drag.didMove = true;
        setIsDragging(true);
        drag.captureTarget.setPointerCapture(event.pointerId);
      }
      event.preventDefault();
      onMove(drag.popupX + deltaX, drag.popupY + deltaY);
    };

    const finishDrag = (event: PointerEvent, allowClickSuppression: boolean) => {
      const drag = dragRef.current;
      if (!drag || drag.pointerId !== event.pointerId) return;
      dragRef.current = null;
      if (drag.didMove || drag.didScroll) {
        setIsDragging(false);
        if (allowClickSuppression) {
          suppressClickRef.current = true;
          window.setTimeout(() => {
            suppressClickRef.current = false;
          }, 0);
        }
      }
    };
    const handlePointerUp = (event: PointerEvent) => finishDrag(event, true);
    const handlePointerCancel = (event: PointerEvent) => finishDrag(event, false);

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    window.addEventListener('pointercancel', handlePointerCancel);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
      window.removeEventListener('pointercancel', handlePointerCancel);
    };
  }, [onMove]);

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
      className={`map-assignment-stack${isDragging ? ' is-dragging' : ''}`}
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
        onPointerDown={handlePopupPointerDown}
        onClickCapture={(event) => {
          if (!suppressClickRef.current) return;
          event.preventDefault();
          event.stopPropagation();
          suppressClickRef.current = false;
        }}
      >
        <div className="map-assignment-popup-header">
          <strong>
            {showCoordinates
              ? `${regionLabel} (${position.mapPoint.x.toFixed(1)}, ${position.mapPoint.y.toFixed(1)})`
              : regionLabel}
          </strong>
          <button
            type="button"
            className={`map-assignment-close map-assignment-pin${isPinned ? ' is-pinned' : ''}`}
            aria-label={t(isPinned ? 'common.actions.unpin' : 'common.actions.pin')}
            aria-pressed={isPinned}
            title={t(isPinned ? 'common.actions.unpin' : 'common.actions.pin')}
            onClick={(event) => {
              event.stopPropagation();
              onTogglePin();
            }}
          >
            {isPinned
              ? <Pin size={14} aria-hidden="true" />
              : <PinOff size={14} aria-hidden="true" />}
          </button>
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
