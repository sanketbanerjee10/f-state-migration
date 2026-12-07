import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';
import { useLeadershipSession } from '../lib/auth';
import { PageLoader } from '../components/PageLoader';
import { LanguageSelector } from '../components/LanguageSelector';
import { InteractiveMapEditor } from '../components/InteractiveMapEditor';

export function InteractiveMapPage() {
  const { t } = useTranslation();
  const { session, loading } = useLeadershipSession();
  const [, setLocation] = useLocation();

  useEffect(() => {
    if (!loading && !session) setLocation('/leadership');
  }, [loading, session, setLocation]);

  if (loading) return <PageLoader />;
  if (!session) return null;

  return (
    <main className="interactive-map-page" data-testid="interactive-map-page">
      <header className="interactive-map-header">
        <Link
          href="/leadership/dashboard"
          className="button button-secondary interactive-map-back"
          aria-label={t('common.actions.back')}
          title={t('common.actions.back')}
        >
          <ArrowLeft size={16} />
        </Link>
        <LanguageSelector />
      </header>
      <InteractiveMapEditor />
    </main>
  );
}
