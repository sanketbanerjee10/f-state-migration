import { Link } from 'wouter';
import {
  ArrowRight,
  Compass,
  Gamepad2,
  Info,
  Map,
  MapPin,
  Radio,
  Sparkles,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';

export default function NotFound() {
  const { t } = useTranslation();
  return (
    <main
      className="not-found-page"
      data-testid="not-found-page"
    >
      <div className="not-found-inner">
        <header className="not-found-header">
          <Link href="/" className="not-found-brand">
            <span className="not-found-brand-mark"><Compass size={16} /></span>
            <span>STATE 565</span>
          </Link>
          <span className="not-found-status">
            <Radio size={14} />
            {t('pages.notFound.status')}
          </span>
        </header>

        <section className="not-found-hero">
          <div className="not-found-copy">
            <div className="not-found-kicker">
              <Sparkles size={13} />
              {t('pages.notFound.kicker')}
            </div>
            <p className="not-found-code">
              404
            </p>
            <h1 className="not-found-title">
              {t('pages.notFound.title')}
              <span>{t('pages.notFound.subtitle')}</span>
            </h1>
            <p className="not-found-description">
              {t('pages.notFound.description')}
            </p>
          </div>

          <div className="not-found-map" aria-hidden="true">
            <div className="not-found-map-ring not-found-map-ring-outer" />
            <div className="not-found-map-ring not-found-map-ring-inner" />
            <div className="not-found-map-crosshair" />
            <span className="not-found-map-dot not-found-map-dot-one" />
            <span className="not-found-map-dot not-found-map-dot-two" />
            <div className="not-found-map-pin">
              <MapPin size={38} strokeWidth={1.5} />
            </div>
            <span className="not-found-map-caption">{t('pages.notFound.mapCaption')}</span>
          </div>
        </section>

        <nav
          className="not-found-destinations"
          aria-label={t('pages.notFound.destinations.label')}
        >
          <Link href="/apply" className="not-found-destination">
            <span className="not-found-destination-icon"><MapPin size={18} /></span>
            <span className="not-found-destination-copy">
              <strong>{t('pages.notFound.destinations.migrationTitle')}</strong>
              <span>{t('pages.notFound.destinations.migrationDescription')}</span>
            </span>
            <ArrowRight className="not-found-destination-arrow" size={16} />
          </Link>
          <Link href="/about" className="not-found-destination">
            <span className="not-found-destination-icon"><Info size={18} /></span>
            <span className="not-found-destination-copy">
              <strong>{t('pages.notFound.destinations.aboutTitle')}</strong>
              <span>{t('pages.notFound.destinations.aboutDescription')}</span>
            </span>
            <ArrowRight className="not-found-destination-arrow" size={16} />
          </Link>
          <Link href="/game" className="not-found-destination">
            <span className="not-found-destination-icon"><Gamepad2 size={18} /></span>
            <span className="not-found-destination-copy">
              <strong>{t('pages.notFound.destinations.gameTitle')}</strong>
              <span>{t('pages.notFound.destinations.gameDescription')}</span>
            </span>
            <ArrowRight className="not-found-destination-arrow" size={16} />
          </Link>
          <Link href="/map/city/editor" className="not-found-destination">
            <span className="not-found-destination-icon"><Map size={18} /></span>
            <span className="not-found-destination-copy">
              <strong>{t('pages.notFound.destinations.mapTitle')}</strong>
              <span>{t('pages.notFound.destinations.mapDescription')}</span>
            </span>
            <ArrowRight className="not-found-destination-arrow" size={16} />
          </Link>
        </nav>
      </div>
    </main>
  );
}

export { NotFound };
