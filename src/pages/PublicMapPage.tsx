import { useRef } from 'react';
import { InteractiveMapEditor } from '../components/InteractiveMapEditor';
import { LanguageSelector } from '../components/LanguageSelector';
import { MapImageDownloadButton } from '../components/MapImageDownloadButton';

export function PublicMapPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  return (
    <main className="public-map-page" data-testid="public-map-page">
      <div className="public-map-language">
        <MapImageDownloadButton canvasRef={canvasRef} />
        <LanguageSelector />
      </div>
      <InteractiveMapEditor readOnly canvasRef={canvasRef} />
    </main>
  );
}
