import { ArrowLeft, ArrowUpRight, Map, Shield } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Link } from 'wouter';
import { LanguageSelector } from '../components/LanguageSelector';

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
    icon: Shield,
    className: 'map-planner-capital',
  },
];

export function MapPlannerPage() {
  const { t } = useTranslation();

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

            return (
              <Link
                key={planner.number}
                href={planner.href}
                className={`welcome-card ${planner.className}`}
                aria-label={`${title}: ${description}`}
              >
                <div className="welcome-card-top">
                  <span className="welcome-card-icon"><Icon size={21} /></span>
                  <span className="welcome-card-number">{planner.number}</span>
                </div>
                <div className="welcome-card-eyebrow">{t(`${optionKey}.eyebrow`)}</div>
                <h3>{title}</h3>
                <p>{description}</p>
                <span className="welcome-card-action">
                  {t(`${optionKey}.action`)}
                  <ArrowUpRight size={16} />
                </span>
              </Link>
            );
          })}
        </div>
      </section>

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
