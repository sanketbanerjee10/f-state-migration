import { CircleHelp } from 'lucide-react';
import { useTranslation } from 'react-i18next';

interface TourHelpButtonProps {
  onOpenHelp: () => void;
}

export function TourHelpButton({ onOpenHelp }: TourHelpButtonProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      className="button button-secondary language-selector-companion map-image-download map-tour-help"
      data-tour="tour-help"
      aria-label={t('mapTutorial.help.label')}
      title={t('mapTutorial.help.tooltip')}
      onClick={onOpenHelp}
    >
      <CircleHelp size={16} aria-hidden="true" />
    </button>
  );
}
