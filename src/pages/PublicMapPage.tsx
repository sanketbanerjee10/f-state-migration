import { InteractiveMapEditor } from '../components/InteractiveMapEditor';
import { LanguageSelector } from '../components/LanguageSelector';

export function PublicMapPage() {
  return (
    <main className="public-map-page" data-testid="public-map-page">
      <div className="public-map-language">
        <LanguageSelector />
      </div>
      <InteractiveMapEditor readOnly />
    </main>
  );
}
