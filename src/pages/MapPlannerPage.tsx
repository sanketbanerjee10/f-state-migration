import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowUpRight, Copy, Dices, Map, Swords } from 'lucide-react';
import { GiVolcano } from 'react-icons/gi';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { toast } from 'sonner';
import { LanguageSelector } from '../components/LanguageSelector';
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
    href: '/map/city/editor',
    icon: GiVolcano,
    className: 'map-planner-volcano',
  },
];

export function MapPlannerPage() {
  const { t } = useTranslation();
  const [volcanoDialogOpen, setVolcanoDialogOpen] = useState(false);
  const [complimentIndex, setComplimentIndex] = useState(0);
  const [isRollingCompliment, setIsRollingCompliment] = useState(false);
  const compliments = t('pages.mapPlanner.volcanoDialog.compliments', {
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

      setComplimentIndex(Math.floor(Math.random() * compliments.length));
      setIsRollingCompliment(false);
    }, 95);

    return () => window.clearInterval(interval);
  }, [compliments.length, isRollingCompliment]);

  const rollCompliment = () => {
    if (!isRollingCompliment) setIsRollingCompliment(true);
  };

  const copyCompliment = async () => {
    try {
      if (!navigator.clipboard?.writeText) {
        throw new Error('Clipboard access is unavailable.');
      }
      await navigator.clipboard.writeText(compliments[complimentIndex]);
      toast.success(t('pages.mapPlanner.volcanoDialog.copySuccess'));
    } catch (error) {
      console.error('Unable to copy the volcano planner compliment.', error);
      toast.error(t('pages.mapPlanner.volcanoDialog.copyFailed'));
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
            const isUnavailable = planner.key === 'volcano';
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
                  {t(`${optionKey}.action`)}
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
                  aria-label={`${title}: ${t(`${optionKey}.action`)}`}
                  aria-disabled="true"
                  aria-haspopup="dialog"
                  onClick={() => setVolcanoDialogOpen(true)}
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

      <Dialog open={volcanoDialogOpen} onOpenChange={setVolcanoDialogOpen}>
        <DialogContent className="map-volcano-dialog">
          <DialogHeader className="map-volcano-header">
            <div className="map-volcano-heading-row">
              <DialogTitle className="map-volcano-title">
                {t('pages.mapPlanner.volcanoDialog.title')}
              </DialogTitle>
            </div>
            <DialogDescription className="map-volcano-subtitle">
              {t('pages.mapPlanner.volcanoDialog.subtitle')}
            </DialogDescription>
          </DialogHeader>
          <div className="map-volcano-announcement">
            <p>{t('pages.mapPlanner.volcanoDialog.message')}</p>
            <p>{t('pages.mapPlanner.volcanoDialog.motivation')}</p>
          </div>
          <section className="map-volcano-bribery" aria-labelledby="map-volcano-bribery-title">
            <h3 id="map-volcano-bribery-title">
              {t('pages.mapPlanner.volcanoDialog.briberyTitle')}
            </h3>
            <div className="map-volcano-bribery-options">
              <div className="map-volcano-bribery-option">
                <span aria-hidden="true">💐</span>
                <div>
                  <strong>{t('pages.mapPlanner.volcanoDialog.flowersTitle')}</strong>
                </div>
              </div>
              <div className="map-volcano-bribery-option">
                <span aria-hidden="true">💬</span>
                <div>
                  <strong>{t('pages.mapPlanner.volcanoDialog.complimentsTitle')}</strong>
                </div>
              </div>
            </div>
          </section>
          <section className="map-volcano-profile" aria-label={t('pages.mapPlanner.volcanoDialog.profileLabel')}>
            <div className="map-volcano-profile-avatar" aria-hidden="true">S</div>
            <div className="map-volcano-profile-main">
              <strong>{t('pages.mapPlanner.volcanoDialog.developerName')}</strong>
              <span>{t('pages.mapPlanner.volcanoDialog.stateLabel')} 565</span>
            </div>
            <div className="map-volcano-profile-details">
              <span>{t('pages.mapPlanner.volcanoDialog.allianceLabel')}: <strong>Tutu</strong></span>
              <span>{t('pages.mapPlanner.volcanoDialog.rankLabel')}: <strong>R4</strong></span>
              <small>{t('pages.mapPlanner.volcanoDialog.rankAside')}</small>
            </div>
          </section>
          <section className="map-volcano-compliment-picker" aria-labelledby="map-volcano-compliment-title">
            <div className="map-volcano-compliment-heading">
              <h3 id="map-volcano-compliment-title">
                {t('pages.mapPlanner.volcanoDialog.complimentPickerTitle')}
              </h3>
              <button
                type="button"
                className="button button-secondary map-volcano-roll"
                aria-label={t('pages.mapPlanner.volcanoDialog.roll')}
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
                ? t('pages.mapPlanner.volcanoDialog.rolling')
                : `${t('pages.mapPlanner.volcanoDialog.copyCompliment')}: ${compliments[complimentIndex]}`}
              title={isRollingCompliment
                ? undefined
                : t('pages.mapPlanner.volcanoDialog.copyCompliment')}
              disabled={isRollingCompliment}
              onClick={() => { void copyCompliment(); }}
            >
              <span>{compliments[complimentIndex]}</span>
              <Copy size={16} aria-hidden="true" />
            </button>
          </section>
          <DialogFooter className="map-volcano-footer">
            <div className="map-volcano-footer-copy">
              <p>{t('pages.mapPlanner.volcanoDialog.disclaimer')}</p>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <footer className="footer-note welcome-footer">
        <div className="welcome-footer-links">
          <Link href="/apply">Migration</Link>
          <span aria-hidden="true">·</span>
          <Link href="/about">{t('common.navigation.about')}</Link>
          <span aria-hidden="true">·</span>
          <Link href="/game">Play the game</Link>
          <span aria-hidden="true">·</span>
          <Link href="/map">Map editor</Link>
        </div>
        <div>{t('wizard.layout.credit')}</div>
      </footer>
    </main>
  );
}
