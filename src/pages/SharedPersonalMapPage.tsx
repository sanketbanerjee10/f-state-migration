import { useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  Compass,
  Gamepad2,
  Info,
  Map,
  MapPin,
  Radio,
  Sparkles,
} from 'lucide-react';
import { Link, useRoute } from 'wouter';
import { useTranslation } from 'react-i18next';
import { MapShareButton } from '@/components/MapShareButton';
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
    staleTime: 5 * 60 * 1000,
    gcTime: 10 * 60 * 1000,
    refetchOnMount: false,
    refetchOnWindowFocus: false,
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
      <main className="not-found-page shared-map-unavailable-page" data-testid="shared-map-unavailable-page">
        <div className="not-found-inner">
          <header className="not-found-header">
            <Link href="/" className="not-found-brand">
              <span className="not-found-brand-mark"><Compass size={16} /></span>
              <span>STATE 565</span>
            </Link>
            <span className="not-found-status">
              <Radio size={14} />
              {t('personalMap.sharedMapUnavailableStatus')}
            </span>
          </header>

          <section className="not-found-hero" aria-labelledby="shared-map-unavailable-title">
            <div className="not-found-copy">
              <div className="not-found-kicker">
                <Sparkles size={13} />
                {t('personalMap.sharedMapTitle')}
              </div>
              <p className="not-found-code">404</p>
              <h1 id="shared-map-unavailable-title" className="not-found-title">
                {t('personalMap.sharedMapNotFoundTitle')}
              </h1>
              <p className="not-found-description">
                {t('personalMap.sharedMapNotFoundDescription')}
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
              <span className="not-found-map-caption">
                {t('personalMap.sharedMapUnavailableCaption')}
              </span>
            </div>
          </section>

          <nav className="not-found-destinations" aria-label="Helpful destinations">
            <Link href="/apply" className="not-found-destination">
              <span className="not-found-destination-icon"><MapPin size={18} /></span>
              <span className="not-found-destination-copy">
                <strong>Migration</strong>
                <span>Find your way to State 565</span>
              </span>
              <ArrowRight className="not-found-destination-arrow" size={16} />
            </Link>
            <Link href="/about" className="not-found-destination">
              <span className="not-found-destination-icon"><Info size={18} /></span>
              <span className="not-found-destination-copy">
                <strong>About us</strong>
                <span>Meet the people of 565</span>
              </span>
              <ArrowRight className="not-found-destination-arrow" size={16} />
            </Link>
            <Link href="/game" className="not-found-destination">
              <span className="not-found-destination-icon"><Gamepad2 size={18} /></span>
              <span className="not-found-destination-copy">
                <strong>Play the game</strong>
                <span>Take a break from the search</span>
              </span>
              <ArrowRight className="not-found-destination-arrow" size={16} />
            </Link>
            <Link href="/map" className="not-found-destination">
              <span className="not-found-destination-icon"><Map size={18} /></span>
              <span className="not-found-destination-copy">
                <strong>Map editor</strong>
                <span>Explore and create migration maps</span>
              </span>
              <ArrowRight className="not-found-destination-arrow" size={16} />
            </Link>
          </nav>
        </div>
      </main>
    );
  }

  return (
    <main className="public-map-page shared-personal-map-page" data-testid="shared-personal-map-page">
      <Link
        href="/map"
        className="button button-secondary language-selector-companion interactive-map-back shared-map-back"
        aria-label={t('common.actions.back')}
        title={t('common.actions.back')}
      >
        <ArrowLeft size={16} aria-hidden="true" />
      </Link>
      <div className="public-map-language">
        <MapImageDownloadButton
          canvasRef={canvasRef}
          legendRef={legendRef}
          exportCanvasRef={exportCanvasRef}
        />
        <MapShareButton />
        <LanguageSelector />
      </div>
      <InteractiveMapEditor
        readOnly
        personalMap={{ ...query.data, shareToken: null }}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
      />
    </main>
  );
}
