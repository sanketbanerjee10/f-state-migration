import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Dices, Map, Swords } from 'lucide-react';
import { MdOutlineFort } from 'react-icons/md';
import { TbVolcano } from 'react-icons/tb';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { toast } from 'sonner';
import { LanguageSelector } from '../components/LanguageSelector';
import { SiteFooter } from '../components/SiteFooter';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog';

const planners = [
  {
    number: '01',
    key: 'city',
    href: '/map/city/editor',
    icon: Map,
    className: 'map-planner-city',
  },
  {
    number: '02',
    key: 'capital',
    href: '/map/capital-war/editor',
    icon: Swords,
    className: 'map-planner-capital',
  },
  {
    number: '03',
    key: 'volcano',
    href: '/map/volcano-war/editor',
    icon: TbVolcano,
    className: 'map-planner-volcano',
  },
  {
    number: '04',
    key: 'canyonClash',
    href: null,
    icon: MdOutlineFort,
    className: 'map-planner-canyon-clash',
  },
];

function shuffle<T>(items: T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function MapPlannerPage() {
  const { t } = useTranslation();
  const [canyonClashDialogOpen, setCanyonClashDialogOpen] = useState(false);
  const [complimentIndex, setComplimentIndex] = useState(0);
  const [isRollingCompliment, setIsRollingCompliment] = useState(false);
  const complimentCycle = useRef<{
    signature: string;
    remaining: string[];
    lastShown: string;
  } | null>(null);
  const nextComplimentIndex = useRef(0);
  const compliments = t('pages.mapPlanner.canyonClashDialog.compliments', {
    returnObjects: true,
  }) as string[];

  useEffect(() => {
    if (!isRollingCompliment) return;

    let step = 0;
    const interval = window.setInterval(() => {
      step += 1;
      if (step < 18) {
        setComplimentIndex((index) => (index + 1) % compliments.length);
        return;
      }

      setComplimentIndex(nextComplimentIndex.current);
      setIsRollingCompliment(false);
    }, 95);

    return () => window.clearInterval(interval);
  }, [compliments.length, isRollingCompliment]);

  const rollCompliment = () => {
    if (isRollingCompliment) return;

    const uniqueCompliments = [...new Set(compliments)];
    const signature = JSON.stringify(uniqueCompliments);
    let cycle = complimentCycle.current;

    if (!cycle || cycle.signature !== signature) {
      cycle = {
        signature,
        remaining: shuffle(uniqueCompliments.filter(
          (compliment) => compliment !== compliments[complimentIndex],
        )),
        lastShown: compliments[complimentIndex],
      };
      complimentCycle.current = cycle;
    }

    if (cycle.remaining.length === 0) {
      cycle.remaining = shuffle(uniqueCompliments);
      if (cycle.remaining.length > 1 && cycle.remaining[0] === cycle.lastShown) {
        const swapIndex = 1 + Math.floor(Math.random() * (cycle.remaining.length - 1));
        [cycle.remaining[0], cycle.remaining[swapIndex]] = [
          cycle.remaining[swapIndex],
          cycle.remaining[0],
        ];
      }
    }

    const nextCompliment = cycle.remaining.shift();
    if (!nextCompliment) return;

    cycle.lastShown = nextCompliment;
    nextComplimentIndex.current = compliments.indexOf(nextCompliment);
    setIsRollingCompliment(true);
  };

  const copyCompliment = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable.');
      }
      await navigator.clipboard.writeText(compliments[complimentIndex]);
      toast.success(t('pages.mapPlanner.canyonClashDialog.copySuccess'));
    } catch (error) {
      console.error('Unable to copy the Canyon Clash planner compliment.', error);
      toast.error(t('pages.mapPlanner.canyonClashDialog.copyFailed'));
    }
  };

  return (
    <main className="welcome-page map-planner-page" data-testid="map-planner-page">
      <picture className="welcome-hero-art map-planner-background">
        <source
          media="(max-width: 760px)"
          srcSet="https://ik.imagekit.io/c1tiz3nte/Mobile%20Burning%20Capitol%20Over%20Ruined%20City.png"
        />
        <source
          media="(max-width: 1200px)"
          srcSet="https://ik.imagekit.io/c1tiz3nte/Tablet%20Burning%20Capitol%20Over%20Ruined%20City.png"
        />
        <img
          src="https://ik.imagekit.io/c1tiz3nte/Desktop%20Burning%20Capitol%20Over%20Ruined%20City.png"
          alt=""
          aria-hidden="true"
        />
      </picture>
      <div className="welcome-hero-shade map-planner-backdrop" />

      <header className="map-planner-topbar">
        <Link href="/" className="map-planner-back-link">
          <ArrowLeft size={15} />
          {t('pages.mapPlanner.backHome')}
        </Link>
        <LanguageSelector />
      </header>

      <section className="welcome-hero map-planner-hero">
        <div className="welcome-hero-content map-planner-hero-content">
          <div className="welcome-eyebrow">
            <span className="welcome-live-dot" />
            {t('pages.mapPlanner.eyebrow')}
          </div>
          <h1>{t('pages.mapPlanner.title')}</h1>
          <p>{t('pages.mapPlanner.description')}</p>
        </div>
      </section>

      <section className="welcome-destinations map-planner-destinations" aria-labelledby="map-planner-options-title">
        <div className="welcome-section-heading">
          <div>
            <div className="welcome-section-kicker">{t('pages.mapPlanner.sectionKicker')}</div>
            <h2 id="map-planner-options-title">{t('pages.mapPlanner.sectionTitle')}</h2>
          </div>
        </div>

        <div className="welcome-card-grid map-planner-card-grid">
          {planners.map((planner) => {
            const Icon = planner.icon;
            const optionKey = `pages.mapPlanner.options.${planner.key}`;
            const title = t(`${optionKey}.title`);
            const description = t(`${optionKey}.description`);
            const isUnavailable = planner.href === null;
            const action = planner.key === 'volcano'
              ? t('pages.mapPlanner.options.volcano.editorAction')
              : t(`${optionKey}.action`);
            const cardContent = (
              <>
                <div className="welcome-card-top">
                  <span className="welcome-card-icon"><Icon size={21} /></span>
                  <span className="welcome-card-number">{planner.number}</span>
                </div>
                <div className="welcome-card-eyebrow">{t(`${optionKey}.eyebrow`)}</div>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="welcome-card-action">
                  {action}
                  {!isUnavailable && <ArrowUpRight size={16} />}
                </span>
              </>
            );

            return (
              isUnavailable ? (
                <button
                  key={planner.number}
                  type="button"
                  className={`welcome-card ${planner.className} is-unavailable`}
                  aria-label={`${title}: ${action}`}
                  aria-disabled="true"
                  aria-haspopup="dialog"
                  onClick={() => setCanyonClashDialogOpen(true)}
                >
                  {cardContent}
                </button>
              ) : (
                <Link
                  key={planner.number}
                  href={planner.href}
                  className={`welcome-card ${planner.className}`}
                  aria-label={`${title}: ${description}`}
                >
                  {cardContent}
                </Link>
              )
            );
          })}
        </div>
      </section>

      <Dialog open={canyonClashDialogOpen} onOpenChange={setCanyonClashDialogOpen}>
        <DialogContent className="map-volcano-dialog">
          <DialogHeader className="map-volcano-header">
            <div className="map-volcano-heading-row">
              <DialogTitle className="map-volcano-title">
                {t('pages.mapPlanner.canyonClashDialog.title')}
              </DialogTitle>
            </div>
            <DialogDescription className="map-volcano-subtitle">
              {t('pages.mapPlanner.canyonClashDialog.subtitle')}
            </DialogDescription>
          </DialogHeader>
          <div className="map-volcano-announcement">
            <p>{t('pages.mapPlanner.canyonClashDialog.message')}</p>
            <p>{t('pages.mapPlanner.canyonClashDialog.motivation')}</p>
          </div>
          <section className="map-volcano-bribery" aria-labelledby="map-volcano-bribery-title">
            <h3 id="map-volcano-bribery-title">
              {t('pages.mapPlanner.canyonClashDialog.briberyTitle')}
            </h3>
            <div className="map-volcano-bribery-options">
              <div className="map-volcano-bribery-option">
                <span aria-hidden="true">💐</span>
                <div>
                  <strong>{t('pages.mapPlanner.canyonClashDialog.flowersTitle')}</strong>
                </div>
              </div>
              <div className="map-volcano-bribery-option">
                <span aria-hidden="true">💬</span>
                <div>
                  <strong>{t('pages.mapPlanner.canyonClashDialog.complimentsTitle')}</strong>
                </div>
              </div>
            </div>
          </section>
          <section className="map-volcano-profile" aria-label={t('pages.mapPlanner.canyonClashDialog.profileLabel')}>
            <div className="map-volcano-profile-avatar" aria-hidden="true">S</div>
            <div className="map-volcano-profile-main">
              <strong>{t('pages.mapPlanner.canyonClashDialog.developerName')}</strong>
              <span>{t('pages.mapPlanner.canyonClashDialog.stateLabel')} 565</span>
            </div>
            <div className="map-volcano-profile-details">
              <span>{t('pages.mapPlanner.canyonClashDialog.allianceLabel')}: <strong>Tutu</strong></span>
              <span>{t('pages.mapPlanner.canyonClashDialog.rankLabel')}: <strong>R4</strong></span>
              <small>{t('pages.mapPlanner.canyonClashDialog.rankAside')}</small>
            </div>
          </section>
          <section className="map-volcano-compliment-picker" aria-labelledby="map-volcano-compliment-title">
            <div className="map-volcano-compliment-heading">
              <h3 id="map-volcano-compliment-title">
                {t('pages.mapPlanner.canyonClashDialog.complimentPickerTitle')}
              </h3>
              <button
                type="button"
                className="button button-secondary map-volcano-roll"
                aria-label={t('pages.mapPlanner.canyonClashDialog.roll')}
                disabled={isRollingCompliment}
                onClick={rollCompliment}
              >
                <Dices size={16} aria-hidden="true" />
              </button>
            </div>
            <button
              type="button"
              className={`map-volcano-compliment-display${isRollingCompliment ? ' is-rolling' : ''}`}
              aria-live={isRollingCompliment ? 'off' : 'polite'}
              aria-atomic="true"
              aria-label={isRollingCompliment
                ? t('pages.mapPlanner.canyonClashDialog.rolling')
                : `${t('pages.mapPlanner.canyonClashDialog.copyCompliment')}: ${compliments[complimentIndex]}`}
              title={isRollingCompliment
                ? undefined
                : t('pages.mapPlanner.canyonClashDialog.copyCompliment')}
              disabled={isRollingCompliment}
              onClick={() => { void copyCompliment(); }}
            >
              <span>{compliments[complimentIndex]}</span>
              <Copy size={16} aria-hidden="true" />
            </button>
          </section>
          <DialogFooter className="map-volcano-footer">
            <div className="map-volcano-footer-copy">
              <p>{t('pages.mapPlanner.canyonClashDialog.disclaimer')}</p>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <SiteFooter />
    </main>
  );
}
