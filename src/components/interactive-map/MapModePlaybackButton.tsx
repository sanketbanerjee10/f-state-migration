import { Check, Pause, Play } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface MapModePlaybackButtonProps {
  className: string;
  isPlaying: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  playbackDurationMs: number;
  onClick: () => void;
  showLabel?: boolean;
}

export function MapModePlaybackButton({
  className,
  isPlaying,
  isPaused,
  isCompleted,
  playbackDurationMs,
  onClick,
  showLabel = false,
}: MapModePlaybackButtonProps) {
  const { t } = useTranslation();
  const label = t(isPlaying
    ? 'personalMap.pauseModePlayback'
    : isPaused
      ? 'personalMap.resumeModePlayback'
      : 'personalMap.playModes');
  const isActive = isPlaying || isPaused;

  return (
    <button
      type="button"
      className={`map-mode-playback-button${isActive ? ' is-playing' : ''}${isPaused ? ' is-paused' : ''}${isCompleted ? ' is-completed' : ''} ${className}`}
      aria-label={label}
      aria-pressed={isActive}
      title={label}
      onClick={onClick}
    >
      <span
        className="map-mode-playback-progress"
        aria-hidden="true"
        style={{ animationDuration: `${playbackDurationMs}ms` }}
      />
      <span className="map-mode-playback-content">
        {isCompleted
          ? <Check size={16} aria-hidden="true" />
          : isPaused
            ? <Play size={16} aria-hidden="true" />
            : isPlaying
              ? <Pause size={16} aria-hidden="true" />
            : <Play size={16} aria-hidden="true" />}
        {showLabel && <span>{label}</span>}
      </span>
    </button>
  );
}
