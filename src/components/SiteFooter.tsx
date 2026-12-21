import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { Link, useLocation } from 'wouter';

export function SiteFooter() {
  const { t } = useTranslation();
  const [location] = useLocation();
  const isHome = location === '/';
  const isMigration = location === '/apply' || location.startsWith('/apply/') ||
    location.startsWith('/track') || location.startsWith('/status') ||
    location.startsWith('/application-submitted/');
  const isAbout = location === '/about' || location === '/about-565';
  const isGame = location === '/game' || location.startsWith('/game/');
  const isMap = location === '/map' || location.startsWith('/map/');

  const links = [
    {
      href: '/apply',
      label: 'Migration',
      hidden: isHome || isMigration,
    },
    {
      href: '/about',
      label: t('common.navigation.about'),
      hidden: isHome || isAbout,
    },
    {
      href: '/game',
      label: 'Play the game',
      hidden: isHome || isGame,
    },
    {
      href: '/map',
      label: 'Map editor',
      hidden: isHome || isMap,
    },
  ].filter((link) => !link.hidden);

  return (
    <footer className="footer-note welcome-footer site-footer">
      {links.length > 0 && (
        <div className="welcome-footer-links site-footer-links">
          {links.map((link, index) => (
            <Fragment key={link.href}>
              {index > 0 && <span aria-hidden="true">·</span>}
              <Link href={link.href}>{link.label}</Link>
            </Fragment>
          ))}
        </div>
      )}
      <div>{t('wizard.layout.credit')}</div>
    </footer>
  );
}
