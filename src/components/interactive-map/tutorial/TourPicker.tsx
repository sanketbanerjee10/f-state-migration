import {
  PanelsTopLeft,
  Compass,
  Copy,
  Download,
  Eye,
  Lock,
  Layers,
  Map,
  MapPin,
  Move,
  Play,
  Search,
  UserPlus,
  Users,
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
import { TOUR_TOPICS, type TourTopicId } from './tourSteps';

interface TourPickerProps {
  open: boolean;
  isAuthenticated: boolean;
  hasOtherMaps: boolean;
  hasAlliances: boolean;
  canAddAlliance: boolean;
  onOpenChange: (open: boolean) => void;
  onSelect: (topicId: TourTopicId) => void;
}

type TopicCardConfig = {
  id: Exclude<TourTopicId, 'full'>;
  icon: LucideIcon;
};

type TopicGroupConfig = {
  id: 'mapBasics' | 'alliances' | 'regionManagement' | 'sharingExport';
  icon: LucideIcon;
  topics: TopicCardConfig[];
};

// Presentation metadata only. The actual step mapping and availability rules
// remain in tourSteps.ts and the existing component props.
const TOPIC_GROUPS: TopicGroupConfig[] = [
  {
    id: 'mapBasics',
    icon: Compass,
    topics: [
      { id: 'navigate', icon: Move },
      { id: 'stageSelector', icon: PanelsTopLeft },
      { id: 'mapManagement', icon: Map },
    ],
  },
  {
    id: 'alliances',
    icon: Users,
    topics: [
      { id: 'alliances', icon: Eye },
      { id: 'addAlliance', icon: UserPlus },
      { id: 'importAlliances', icon: Copy },
    ],
  },
  {
    id: 'regionManagement',
    icon: Layers,
    topics: [
      { id: 'assign', icon: MapPin },
      { id: 'unassigned', icon: Search },
    ],
  },
  {
    id: 'sharingExport',
    icon: Download,
    topics: [{ id: 'saveShare', icon: Download }],
  },
];

export function TourPicker({
  open,
  isAuthenticated,
  hasOtherMaps,
  hasAlliances,
  canAddAlliance,
  onOpenChange,
  onSelect,
}: TourPickerProps) {
  const { t } = useTranslation();
  const fullTour = TOUR_TOPICS.find((topic) => topic.id === 'full');

  const isUnavailable = (topicId: TourTopicId) => {
    const topic = TOUR_TOPICS.find(({ id }) => id === topicId);
    if (!topic) return false;

    return (
      (topic.requiresOwner === true && !isAuthenticated) ||
      (topic.requiresOtherMaps === true && !hasOtherMaps) ||
      (topic.requiresAllianceSlot === true && !canAddAlliance) ||
      (topic.requiresAlliances === true && !hasAlliances)
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="map-tour-picker"
        data-tour-ui="true"
        aria-modal="true"
      >
        <DialogHeader className="map-tour-picker-header">
          <div className="map-tour-picker-heading-copy">
            <DialogTitle>{t('mapTutorial.picker.title')}</DialogTitle>
            <DialogDescription>
              {t('mapTutorial.picker.description')}
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="map-tour-picker-content">
          {fullTour && (
            <button
              type="button"
              className="map-tour-picker-featured"
              data-tour-topic="full"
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
                      {t('mapTutorial.picker.featuredLabel')}
                    </span>
                    <span className="map-tour-picker-featured-title">
                      {t(`mapTutorial.topics.${fullTour.id}.title`)}
                    </span>
                  </span>
                </span>
                <span className="map-tour-picker-featured-description">
                  {t(`mapTutorial.topics.${fullTour.id}.description`)}
                </span>
              </span>
              <span className="map-tour-picker-featured-action">
                <Play size={16} fill="currentColor" aria-hidden="true" />
                {t('mapTutorial.picker.startTour')}
              </span>
            </button>
          )}

          <div className="map-tour-picker-groups">
            {TOPIC_GROUPS.map((group) => {
              const GroupIcon = group.icon;

              return (
                <section
                  className={`map-tour-picker-group map-tour-picker-group-${group.id}`}
                  key={group.id}
                  aria-labelledby={`map-tour-picker-group-${group.id}`}
                >
                  <div className="map-tour-picker-group-heading">
                    <span className="map-tour-picker-group-icon" aria-hidden="true">
                      <GroupIcon size={19} />
                    </span>
                    <h3 id={`map-tour-picker-group-${group.id}`}>
                      {t(`mapTutorial.picker.categories.${group.id}`)}
                    </h3>
                    <span className="map-tour-picker-group-rule" />
                  </div>

                  <div className="map-tour-picker-topic-grid">
                    {group.topics
                      .filter(({ id }) => {
                        const topic = TOUR_TOPICS.find((item) => item.id === id);
                        return !(topic?.requiresOwner && !isAuthenticated);
                      })
                      .map(({ id, icon: TopicIcon }) => {
                      const unavailable = isUnavailable(id);
                      const descriptionKey = unavailable
                        ? `mapTutorial.topics.${id}.unavailable`
                        : `mapTutorial.topics.${id}.description`;

                      return (
                        <button
                          type="button"
                          className="map-tour-picker-topic"
                          data-tour-topic={id}
                          disabled={unavailable}
                          key={id}
                          onClick={() => onSelect(id)}
                        >
                          <span className="map-tour-picker-topic-copy">
                            <span className="map-tour-picker-topic-title">
                              <span className="map-tour-picker-topic-icon" aria-hidden="true">
                                <TopicIcon size={16} />
                              </span>
                              <span>{t(`mapTutorial.topics.${id}.title`)}</span>
                            </span>
                            <span className="map-tour-picker-topic-description">
                              {t(descriptionKey)}
                            </span>
                          </span>

                          {unavailable && (
                            <span className="map-tour-picker-topic-trailing" aria-hidden="true">
                              <Lock className="map-tour-picker-topic-lock" size={15} />
                            </span>
                          )}
                        </button>
                      );
                      })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
