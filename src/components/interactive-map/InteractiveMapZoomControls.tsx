import type { PointerEvent as ReactPointerEvent } from 'react';
import { Search, ZoomIn, ZoomOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface InteractiveMapZoomControlsProps {
  zoom: number;
  minZoom: number;
  maxZoom: number;
  zoomSliderId: string;
  isZoomSliderOpen: boolean;
  onZoomSliderChange: (zoom: number) => void;
  onOpenZoomSlider: () => void;
  onZoomButtonClick: (direction: 1 | -1) => void;
  onStartZoomButtonHold: (direction: 1 | -1, event: ReactPointerEvent<HTMLButtonElement>) => void;
  onClearZoomHold: () => void;
  onCancelZoomHold: () => void;
}

export function InteractiveMapZoomControls({
  zoom,
  minZoom,
  maxZoom,
  zoomSliderId,
  isZoomSliderOpen,
  onZoomSliderChange,
  onOpenZoomSlider,
  onZoomButtonClick,
  onStartZoomButtonHold,
  onClearZoomHold,
  onCancelZoomHold,
}: InteractiveMapZoomControlsProps) {
  const { t } = useTranslation();

  return (
    <div
      className={`map-zoom-slider-control${isZoomSliderOpen ? ' is-open' : ''}`}
      data-tour="map-zoom"
    >
      <button
        type="button"
        className="map-zoom-toggle"
        aria-label={t('pages.leadership.map.zoomIn')}
        aria-expanded={isZoomSliderOpen}
        aria-controls={zoomSliderId}
        onClick={() => {
          if (isZoomSliderOpen) onZoomButtonClick(1);
          else onOpenZoomSlider();
        }}
        onPointerDown={isZoomSliderOpen
          ? (event) => onStartZoomButtonHold(1, event)
          : undefined}
        onPointerUp={onClearZoomHold}
        onPointerCancel={onCancelZoomHold}
      >
        {isZoomSliderOpen
          ? <ZoomIn size={16} aria-hidden="true" />
          : <Search size={16} aria-hidden="true" />}
      </button>
      <div id={zoomSliderId} className="map-zoom-slider-track">
        <input
          type="range"
          min={minZoom}
          max={maxZoom}
          step="0.01"
          value={zoom}
          aria-label={`${t('pages.leadership.map.zoomOut')} / ${t('pages.leadership.map.zoomIn')}`}
          aria-valuetext={`${Math.round(zoom * 100)}%`}
          onChange={(event) => onZoomSliderChange(Number(event.currentTarget.value))}
        />
        <button
          type="button"
          className="map-zoom-step"
          aria-label={t('pages.leadership.map.zoomOut')}
          onClick={() => onZoomButtonClick(-1)}
          onPointerDown={(event) => onStartZoomButtonHold(-1, event)}
          onPointerUp={onClearZoomHold}
          onPointerCancel={onCancelZoomHold}
        >
          <ZoomOut size={16} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
