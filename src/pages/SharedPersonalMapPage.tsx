import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { Link, useRoute } from 'wouter';
import { useTranslation } from 'react-i18next';
import { InteractiveMapEditor } from '@/components/interactive-map/InteractiveMapEditor';
import { LanguageSelector } from '@/components/LanguageSelector';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import { PageLoader } from '@/components/PageLoader';
import { getSharedPersonalMap } from '@/lib/personalMapApi';

const SHARED_MAP_QUERY_KEY = ['shared-personal-map'] as const;

export function SharedPersonalMapPage() {
  const { t } = useTranslation();
  const [matches, params] = useRoute('/map/shared/:token');
  const token = matches ? params?.token : undefined;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const query = useQuery({
    queryKey: [...SHARED_MAP_QUERY_KEY, token],
    queryFn: ({ signal }) => getSharedPersonalMap(token ?? '', signal),
    enabled: Boolean(token),
    retry: false,
    staleTime: 0,
    gcTime: 0,
  });

  useEffect(() => {
    let meta = document.querySelector<HTMLMetaElement>('meta[name="referrer"]');
    const previousContent = meta?.content;
    if (!meta) {
      meta = document.createElement('meta');
      meta.name = 'referrer';
      document.head.append(meta);
    }
    meta.content = 'no-referrer';
    return () => {
      if (meta && previousContent !== undefined) meta.content = previousContent;
      else meta?.remove();
    };
  }, []);

  if (query.isPending) return <PageLoader />;
  if (query.isError || !query.data) {
    return (
      <main className="personal-map-page personal-map-gate">
        <section className="personal-map-message-card">
          <h1>{t('personalMap.sharedMapNotFoundTitle')}</h1>
          <p>{t('personalMap.sharedMapNotFoundDescription')}</p>
          <Link className="button button-primary" href="/map">{t('personalMap.openEditor')}</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="interactive-map-page personal-map-page" data-testid="shared-personal-map-page">
      <header className="interactive-map-header">
        <Link href="/map" className="button button-secondary interactive-map-back" aria-label={t('personalMap.openEditor')}>
          <ArrowLeft size={16} />
        </Link>
        <h1 className="personal-map-page-title">{t('personalMap.sharedMapTitle')}</h1>
        <div className="interactive-map-header-actions">
          <MapImageDownloadButton
            canvasRef={canvasRef}
            legendRef={legendRef}
            exportCanvasRef={exportCanvasRef}
          />
          <LanguageSelector />
        </div>
      </header>
      <InteractiveMapEditor
        readOnly
        personalMap={{ ...query.data, shared: false }}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
      />
    </main>
  );
}
