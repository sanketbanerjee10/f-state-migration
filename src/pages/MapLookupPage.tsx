import { useState, type FormEvent } from 'react';
import { Search } from 'lucide-react';
import { useLocation } from 'wouter';
import { useTranslation } from 'react-i18next';
import { LanguageSelector } from '@/components/LanguageSelector';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

export function MapLookupPage() {
  const { t } = useTranslation();
  const [, setLocation] = useLocation();
  const [reference, setReference] = useState('');

  const openMap = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedReference = reference.trim();
    if (!trimmedReference) return;
    setLocation(`/map/shared/${encodeURIComponent(trimmedReference)}`);
  };

  return (
    <main className="public-map-page map-lookup-page" data-testid="map-lookup-page">
      <div className="map-lookup-empty-display" aria-hidden="true">
        <div className="map-lookup-grid" />
        <div className="map-lookup-scan-ring map-lookup-scan-ring-outer" />
        <div className="map-lookup-scan-ring map-lookup-scan-ring-inner" />
        <div className="map-lookup-crosshair" />
      </div>
      <div className="public-map-language">
        <LanguageSelector />
      </div>
      <Dialog open>
        <DialogContent
          className="map-lookup-dialog"
          overlayClassName="map-lookup-dialog-overlay"
          showCloseButton={false}
          aria-describedby="map-lookup-description"
        >
          <DialogHeader className="map-lookup-dialog-header">
            <div className="map-lookup-icon" aria-hidden="true">
              <Search size={20} />
            </div>
            <DialogTitle>{t('personalMap.mapLookupTitle')}</DialogTitle>
            <DialogDescription id="map-lookup-description">
              {t('personalMap.mapLookupDescription')}
            </DialogDescription>
          </DialogHeader>
          <form className="map-lookup-form" onSubmit={openMap}>
            <label htmlFor="map-lookup-reference">
              {t('personalMap.mapLookupLabel')}
            </label>
            <input
              id="map-lookup-reference"
              autoFocus
              autoComplete="off"
              maxLength={128}
              required
              value={reference}
              onChange={(event) => setReference(event.currentTarget.value)}
              placeholder={t('personalMap.mapLookupPlaceholder')}
            />
            <button type="submit" className="button button-primary" disabled={!reference.trim()}>
              {t('personalMap.mapLookupSubmit')}
            </button>
          </form>
        </DialogContent>
      </Dialog>
    </main>
  );
}
