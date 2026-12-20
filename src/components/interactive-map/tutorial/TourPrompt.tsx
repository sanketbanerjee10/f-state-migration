import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

interface TourPromptProps {
  open: boolean;
  onStart: () => void;
  onSkip: () => void;
  copy?: {
    title: string;
    body: string;
    start: string;
    skip: string;
  };
}

export function TourPrompt({ open, onStart, onSkip, copy }: TourPromptProps) {
  const { t } = useTranslation();
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <aside className="map-tour-prompt" data-tour-ui="true" aria-labelledby="map-tour-prompt-title">
      <h2 id="map-tour-prompt-title">{copy?.title ?? t('mapTutorial.prompt.title')}</h2>
      <p>{copy?.body ?? t('mapTutorial.prompt.body')}</p>
      <div className="map-tour-prompt-actions">
        <button type="button" className="map-tour-primary" onClick={onStart}>
          {copy?.start ?? t('mapTutorial.prompt.start')}
        </button>
        <button type="button" className="map-tour-secondary" onClick={onSkip}>
          {copy?.skip ?? t('mapTutorial.prompt.skip')}
        </button>
      </div>
    </aside>,
    document.body,
  );
}
