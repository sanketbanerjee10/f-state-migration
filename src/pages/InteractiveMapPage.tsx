import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useLocation } from 'wouter';
import { ArrowLeft } from 'lucide-react';
import { Link } from 'wouter';
import { useLeadershipSession } from '../lib/auth';
import { PageLoader } from '../components/PageLoader';
import { LanguageSelector } from '../components/LanguageSelector';
import { InteractiveMapEditor } from '../components/InteractiveMapEditor';
import { MapImageDownloadButton } from '../components/MapImageDownloadButton';

export function InteractiveMapPage() {
  const { t } = useTranslation();
  const { session, loading } = useLeadershipSession();
  const [, setLocation] = useLocation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const legendRef = useRef<HTMLElement>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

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
        <div className="interactive-map-header-actions">
          <MapImageDownloadButton canvasRef={canvasRef} legendRef={legendRef} exportCanvasRef={exportCanvasRef} />
          <LanguageSelector />
        </div>
      </header>
      <InteractiveMapEditor canvasRef={canvasRef} legendRef={legendRef} exportCanvasRef={exportCanvasRef} />
    </main>
  );
}
