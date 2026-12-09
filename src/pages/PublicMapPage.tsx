import { useRef } from 'react';
import { InteractiveMapEditor } from '../components/interactive-map/InteractiveMapEditor';
import { LanguageSelector } from '../components/LanguageSelector';
import { MapImageDownloadButton } from '../components/MapImageDownloadButton';
import { MapShareButton } from '../components/MapShareButton';

export function PublicMapPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const legendRef = useRef<HTMLElement>(null);
  const exportCanvasRef = useRef<(() => HTMLCanvasElement | null) | null>(null);

  return (
    <main className="public-map-page" data-testid="public-map-page">
      <div className="public-map-language">
        <MapImageDownloadButton canvasRef={canvasRef} legendRef={legendRef} exportCanvasRef={exportCanvasRef} />
        <MapShareButton />
        <LanguageSelector />
      </div>
      <InteractiveMapEditor readOnly canvasRef={canvasRef} legendRef={legendRef} exportCanvasRef={exportCanvasRef} />
    </main>
  );
}
