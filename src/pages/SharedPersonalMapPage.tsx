import { useEffect, useRef, useState, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { LockKeyhole } from 'lucide-react';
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
import { InteractiveMapEditor } from '@/components/interactive-map/InteractiveMapEditor';
import { MapModePlaybackButton } from '@/components/interactive-map/MapModePlaybackButton';
import type { PersonalMapToolbarPlaybackAction } from '@/components/interactive-map/InteractiveMapEditor';
import { LanguageSelector } from '@/components/LanguageSelector';
import { MapImageDownloadButton } from '@/components/MapImageDownloadButton';
import { PageLoader } from '@/components/PageLoader';
import { ApiError } from '@/lib/api-client/custom-fetch';
import {
  getSharedPersonalMap,
  MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH,
  unlockSharedPersonalMap,
} from '@/lib/personalMapApi';

const SHARED_MAP_QUERY_KEY = ['shared-personal-map'] as const;

function getApiErrorCode(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null;
  const { data } = error;
  if (!data || typeof data !== 'object' || !('code' in data)) return null;
  return typeof data.code === 'string' ? data.code : null;
}

export function SharedPersonalMapPage() {
  const { t } = useTranslation();
  const [matches, params] = useRoute('/map/city/share/:token');
  const token = matches ? params?.token : undefined;
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const legendRef = useRef<HTMLElement | null>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [playbackAction, setPlaybackAction] = useState<PersonalMapToolbarPlaybackAction | null>(null);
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

  const submitUnlock = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!token || !unlockPassword || unlockBusy) return;
    setUnlockBusy(true);
    setUnlockError(null);
    try {
      await unlockSharedPersonalMap(token, unlockPassword);
      setUnlockPassword('');
      const result = await query.refetch();
      if (result.isError) throw result.error;
    } catch (error) {
      if (getApiErrorCode(error) === 'invalid_password') {
        setUnlockError(t('personalMap.sharedMapPasswordIncorrect'));
      } else {
        console.error('Unable to unlock the shared personal map.', error);
        setUnlockError(t('personalMap.sharedMapUnlockFailed'));
      }
    } finally {
      setUnlockBusy(false);
    }
  };

  if (query.isPending) return <PageLoader />;
  const passwordRequired = query.isError
    && getApiErrorCode(query.error) === 'map_password_required';
  if (passwordRequired) {
    return (
      <main className="shared-map-password-page">
        <Link
          href="/map/city/editor"
          className="button button-secondary language-selector-companion interactive-map-back shared-map-back"
          aria-label={t('common.actions.back')}
          title={t('common.actions.back')}
        >
          <ArrowLeft size={16} aria-hidden="true" />
        </Link>
        <div className="public-map-language">
          <LanguageSelector />
        </div>
        <section className="shared-map-password-card" aria-labelledby="shared-map-password-title">
          <div className="shared-map-password-icon" aria-hidden="true">
            <LockKeyhole size={24} />
          </div>
          <h1 id="shared-map-password-title">{t('personalMap.sharedMapPasswordTitle')}</h1>
          <p>{t('personalMap.sharedMapPasswordDescription')}</p>
          <form onSubmit={(event) => { void submitUnlock(event); }}>
            <label htmlFor="shared-map-password">{t('personalMap.sharePasswordLabel')}</label>
            <input
              id="shared-map-password"
              type="password"
              autoComplete="current-password"
              maxLength={MAX_PERSONAL_MAP_SHARE_PASSWORD_LENGTH}
              required
              value={unlockPassword}
              onChange={(event) => {
                setUnlockPassword(event.currentTarget.value);
                setUnlockError(null);
              }}
              aria-invalid={Boolean(unlockError)}
              aria-describedby={unlockError ? 'shared-map-password-error' : undefined}
            />
            {unlockError && (
              <p id="shared-map-password-error" className="personal-map-form-error" role="alert">
                {unlockError}
              </p>
            )}
            <button type="submit" className="button button-primary" disabled={unlockBusy || !unlockPassword}>
              {unlockBusy
                ? t('common.actions.loading')
                : t('personalMap.sharedMapUnlock')}
            </button>
          </form>
        </section>
      </main>
    );
  }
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

  return (
    <main className="public-map-page shared-personal-map-page" data-testid="shared-personal-map-page">
      <Link
        href="/map/city/editor"
        className="button button-secondary language-selector-companion interactive-map-back shared-map-back"
        aria-label={t('common.actions.back')}
        title={t('common.actions.back')}
      >
        <ArrowLeft size={16} aria-hidden="true" />
      </Link>
      <div className="public-map-language">
        {playbackAction && (
          <MapModePlaybackButton
            className="button button-secondary language-selector-companion shared-map-playback-button"
            isPlaying={playbackAction.isPlaying}
            isPaused={playbackAction.isPaused}
            isCompleted={playbackAction.isCompleted}
            playbackDurationMs={playbackAction.playbackDurationMs}
            onClick={playbackAction.toggle}
          />
        )}
        <MapImageDownloadButton
          canvasRef={canvasRef}
          legendRef={legendRef}
          exportCanvasRef={exportCanvasRef}
          mapName={query.data.mapName}
          defaultMapName="Personal Map"
        />
        <LanguageSelector />
      </div>
      <InteractiveMapEditor
        readOnly
        defaultCompare
        personalMap={{ ...query.data, shareToken: null, passwordProtected: false }}
        canvasRef={canvasRef}
        legendRef={legendRef}
        exportCanvasRef={exportCanvasRef}
        onPlaybackActionChange={setPlaybackAction}
      />
    </main>
  );
}
