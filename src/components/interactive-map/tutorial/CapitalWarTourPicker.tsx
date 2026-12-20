import {
  Building2,
  Compass,
  Download,
  Layers,
  Map,
  Move,
  Play,
  Shield,
  Swords,
  UserPlus,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export type CapitalWarTourTopicId =
  | 'full'
  | 'maps'
  | 'alliances'
  | 'attack'
  | 'defence'
  | 'structures'
  | 'toolbar'
  | 'download'
  | 'navigation';

interface CapitalWarTourPickerProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (topic: CapitalWarTourTopicId) => void;
}

interface CapitalTopicCard {
  id: Exclude<CapitalWarTourTopicId, 'full'>;
  icon: LucideIcon;
}

interface CapitalTopicGroup {
  id: 'mapBasics' | 'alliances' | 'capitalPlan' | 'tools';
  icon: LucideIcon;
  topics: CapitalTopicCard[];
}

const TOPIC_GROUPS: readonly CapitalTopicGroup[] = [
  {
    id: 'mapBasics',
    icon: Compass,
    topics: [{ id: 'maps', icon: Map }],
  },
  {
    id: 'alliances',
    icon: Users,
    topics: [{ id: 'alliances', icon: UserPlus }],
  },
  {
    id: 'capitalPlan',
    icon: Layers,
    topics: [
      { id: 'attack', icon: Swords },
      { id: 'defence', icon: Shield },
      { id: 'structures', icon: Building2 },
    ],
  },
  {
    id: 'tools',
    icon: Wrench,
    topics: [
      { id: 'toolbar', icon: Wrench },
      { id: 'download', icon: Download },
      { id: 'navigation', icon: Move },
    ],
  },
];

export function CapitalWarTourPicker({
  open,
  onOpenChange,
  onSelect,
}: CapitalWarTourPickerProps) {
  const { t } = useTranslation();

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="map-tour-picker capital-war-tour-picker"
        data-tour-ui="true"
        aria-modal="true"
      >
        <DialogHeader className="map-tour-picker-header">
          <div className="map-tour-picker-heading-copy">
            <DialogTitle>{t('capitalMapTutorial.picker.title')}</DialogTitle>
            <DialogDescription>{t('capitalMapTutorial.picker.description')}</DialogDescription>
          </div>
        </DialogHeader>

        <div className="map-tour-picker-content">
          <button
            type="button"
            className="map-tour-picker-featured"
            data-capital-topic="full"
            onClick={() => onSelect('full')}
          >
            <span className="map-tour-picker-featured-main">
              <span className="map-tour-picker-featured-heading">
                <span className="map-tour-picker-featured-art" aria-hidden="true">
                  <Map />
                  <span className="map-tour-picker-map-dot map-tour-picker-map-dot-one" />
                  <span className="map-tour-picker-map-dot map-tour-picker-map-dot-two" />
                  <span className="map-tour-picker-map-dot map-tour-picker-map-dot-three" />
                </span>
                <span className="map-tour-picker-featured-copy">
                  <span className="map-tour-picker-eyebrow">
                    {t('capitalMapTutorial.picker.featuredLabel')}
                  </span>
                  <span className="map-tour-picker-featured-title">
                    {t('capitalMapTutorial.topics.full.title')}
                  </span>
                </span>
              </span>
              <span className="map-tour-picker-featured-description">
                {t('capitalMapTutorial.topics.full.description')}
              </span>
            </span>
            <span className="map-tour-picker-featured-action">
              <Play size={16} fill="currentColor" aria-hidden="true" />
              {t('capitalMapTutorial.picker.startTour')}
            </span>
          </button>

          <div className="map-tour-picker-groups">
            {TOPIC_GROUPS.map(({ id, icon: GroupIcon, topics }) => (
              <section
                className={`map-tour-picker-group map-tour-picker-group-${id}`}
                key={id}
                aria-labelledby={`capital-map-tour-group-${id}`}
              >
                <div className="map-tour-picker-group-heading">
                  <span className="map-tour-picker-group-icon" aria-hidden="true">
                    <GroupIcon size={19} />
                  </span>
                  <h3 id={`capital-map-tour-group-${id}`}>
                    {t(`capitalMapTutorial.picker.categories.${id}`)}
                  </h3>
                  <span className="map-tour-picker-group-rule" />
                </div>
                <div className="map-tour-picker-topic-grid">
                  {topics.map(({ id: topicId, icon: TopicIcon }) => (
                    <button
                      type="button"
                      className="map-tour-picker-topic"
                      data-capital-topic={topicId}
                      key={topicId}
                      onClick={() => onSelect(topicId)}
                    >
                      <span className="map-tour-picker-topic-copy">
                        <span className="map-tour-picker-topic-title">
                          <span className="map-tour-picker-topic-icon" aria-hidden="true">
                            <TopicIcon size={16} />
                          </span>
                          <span>{t(`capitalMapTutorial.topics.${topicId}.title`)}</span>
                        </span>
                        <span className="map-tour-picker-topic-description">
                          {t(`capitalMapTutorial.topics.${topicId}.description`)}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            ))}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
