import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Brush,
  Check,
  Clipboard,
  Download,
  ImagePlus,
  RotateCcw,
  Undo2,
} from 'lucide-react';
import { Link } from 'wouter';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { PageHeader } from '../components/PageHeader';
import { SiteFooter } from '../components/SiteFooter';
import {
  convert,
  decode,
  DEFAULTS,
  detectBackground,
  layout,
  type BannerOptions,
  type BannerResult,
  type LayoutBlock,
} from '../lib/signature-creation/banner-core.js';
import './SignatureCreationPage.css';

type SourceImage = {
  fileName: string;
  url: string;
  image: ImageData;
  originalWidth: number;
  originalHeight: number;
};

type Point = { x: number; y: number };
type CropBox = { x: number; y: number; w: number; h: number };
type Settings = {
  width: number;
  height: number;
  fit: 'auto' | 'parts' | 'fit' | 'fill' | 'stretch';
  maxStretch: number;
  position: number;
  mode: 'sharp' | 'smooth';
  colors: number;
  keepThinLines: boolean;
  background: string | null;
  limit: number;
  tags: { size: string; mspace: string; lineHeight: string; fill: string };
};

const initialSettings: Settings = {
  ...DEFAULTS,
  tags: { ...DEFAULTS.tags },
};

const colorChoices = [
  { value: 4 },
  { value: 6 },
  { value: 8 },
  { value: 12 },
  { value: 16 },
  { value: 24 },
  { value: 32 },
  { value: 64 },
  { value: 0 },
];

function readImage(file: File): Promise<{ image: ImageData; width: number; height: number }> {
  return createImageBitmap(file).then((bitmap) => {
    try {
      const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) {
        throw new Error('Unable to access the image canvas.');
      }

      context.imageSmoothingEnabled = false;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const image = context.getImageData(0, 0, canvas.width, canvas.height);
      return { image, width: bitmap.width, height: bitmap.height };
    } finally {
      bitmap.close();
    }
  });
}

function isSupportedImage(file: File): boolean {
  return file.type.startsWith('image/');
}

function useImagePaste(onImage: (file: File) => void) {
  useEffect(() => {
    const handlePaste = (event: ClipboardEvent) => {
      const file = Array.from(event.clipboardData?.items ?? [])
        .find((item) => item.type.startsWith('image/'))
        ?.getAsFile();
      if (file) {
        event.preventDefault();
        onImage(file);
      }
    };
    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [onImage]);
}

export function SignatureCreationPage() {
  const { t } = useTranslation();
  const promptTemplate = `${t('pages.signatureCreation.prompt.template')}\n\n${t('pages.signatureCreation.prompt.outputOnly')}`;
  const [settings, setSettings] = useState(initialSettings);
  const [widthDraft, setWidthDraft] = useState(String(initialSettings.width));
  const [heightDraft, setHeightDraft] = useState(String(initialSettings.height));
  const [source, setSource] = useState<SourceImage | null>(null);
  const [crop, setCrop] = useState<CropBox | null>(null);
  const [parts, setParts] = useState<CropBox[]>([]);
  const [edits, setEdits] = useState<Map<string, string>>(new Map());
  const [result, setResult] = useState<BannerResult | null>(null);
  const [error, setError] = useState('');
  const [isConverting, setIsConverting] = useState(false);
  const [selection, setSelection] = useState<{ start: Point; end: Point } | null>(null);
  const [editColor, setEditColor] = useState('#FFFFFF');
  const [pixelRow, setPixelRow] = useState(0);
  const [pixelColumn, setPixelColumn] = useState(0);
  const [fallbackHint, setFallbackHint] = useState(false);
  const [undoCount, setUndoCount] = useState(0);
  const [prompt, setPrompt] = useState(promptTemplate);
  const lastPromptTemplate = useRef(promptTemplate);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const sourceWrapRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const codeRef = useRef<HTMLTextAreaElement>(null);
  const undoStack = useRef<Map<string, string>[]>([]);
  const activeStroke = useRef<{
    start: Map<string, string>;
    edits: Map<string, string>;
    changed: boolean;
  } | null>(null);
  const loadSequence = useRef(0);

  useEffect(() => {
    const previousPromptTemplate = lastPromptTemplate.current;
    setPrompt((current) => current === previousPromptTemplate ? promptTemplate : current);
    lastPromptTemplate.current = promptTemplate;
  }, [promptTemplate]);

  const loadFile = useCallback(async (file: File) => {
    if (!isSupportedImage(file)) {
      setError(t('pages.signatureCreation.source.invalidFile'));
      return;
    }
    const sequence = ++loadSequence.current;
    setError('');
    try {
      const loaded = await readImage(file);
      if (sequence !== loadSequence.current) return;
      const url = URL.createObjectURL(file);
      setSource({
        fileName: file.name || t('pages.signatureCreation.source.pastedImage'),
        url,
        image: loaded.image,
        originalWidth: loaded.width,
        originalHeight: loaded.height,
      });
      setCrop(null);
      setParts([]);
      setSelection(null);
      setEdits(new Map());
      undoStack.current = [];
      setUndoCount(0);
      setResult(null);
    } catch (loadError) {
      if (sequence !== loadSequence.current) return;
      console.error(t('pages.signatureCreation.source.readLog'), loadError);
      setError(t('pages.signatureCreation.source.readError'));
    }
  }, [t]);

  useImagePaste(loadFile);

  useEffect(() => {
    return () => {
      if (source) URL.revokeObjectURL(source.url);
    };
  }, [source]);

  useEffect(() => {
    if (!source) return;
    setIsConverting(true);
    const timeout = window.setTimeout(() => {
      try {
        const options: BannerOptions = { ...settings, crop, parts: parts.length ? parts : null, edits };
        setResult(convert(source.image, options));
        setError('');
      } catch (conversionError) {
        console.error(t('pages.signatureCreation.source.convertLog'), conversionError);
        setError(t('pages.signatureCreation.source.convertError'));
      } finally {
        setIsConverting(false);
      }
    }, 120);
    return () => window.clearTimeout(timeout);
  }, [source, settings, crop, parts, edits, t]);

  const layoutBlocks = useMemo(() => {
    if (!source) return [];
    const options: BannerOptions & { background: string } = {
      ...DEFAULTS,
      ...settings,
      crop,
      parts: parts.length ? parts : null,
      background: settings.background ?? detectBackground(source.image),
    };
    return layout(source.image, options);
  }, [source, settings, crop, parts]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !result) return;
    const grid = decode(result.code);
    const width = grid[0]?.length ?? 0;
    const height = grid.length;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context || !width || !height) return;
    const frame = context.createImageData(width, height);
    grid.forEach((row, y) => row.forEach((hex, x) => {
      const color = Number.parseInt(hex.slice(1), 16);
      const offset = (y * width + x) * 4;
      frame.data[offset] = color >> 16;
      frame.data[offset + 1] = (color >> 8) & 255;
      frame.data[offset + 2] = color & 255;
      frame.data[offset + 3] = 255;
    }));
    context.putImageData(frame, 0, 0);
  }, [result]);

  const updateSettings = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    setSettings((current) => ({ ...current, [key]: value }));
    if (key === 'width') setPixelColumn((current) => Math.min(current, Number(value) - 1));
    if (key === 'height') setPixelRow((current) => Math.min(current, Number(value) - 1));
    if (key === 'fit') {
      setCrop(null);
      setParts([]);
    }
    if (key === 'width' || key === 'height' || key === 'fit' || key === 'position') {
      setEdits(new Map());
      undoStack.current = [];
      setUndoCount(0);
    }
  };

  const updateTag = (key: keyof Settings['tags'], value: string) => {
    setSettings((current) => ({ ...current, tags: { ...current.tags, [key]: value } }));
  };

  const getImagePoint = (event: React.PointerEvent<HTMLDivElement>): Point | null => {
    const bounds = sourceWrapRef.current?.getBoundingClientRect();
    if (!bounds || !source) return null;
    return {
      x: Math.max(0, Math.min(source.image.width, (event.clientX - bounds.left) / bounds.width * source.image.width)),
      y: Math.max(0, Math.min(source.image.height, (event.clientY - bounds.top) / bounds.height * source.image.height)),
    };
  };

  const beginCrop = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const point = getImagePoint(event);
    if (!point) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setSelection({ start: point, end: point });
  };

  const moveCrop = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!selection) return;
    const point = getImagePoint(event);
    if (point) setSelection((current) => current && { ...current, end: point });
  };

  const finishCrop = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!selection || !source) return;
    const point = getImagePoint(event);
    const end = point ?? selection.end;
    const x = Math.floor(Math.min(selection.start.x, end.x));
    const y = Math.floor(Math.min(selection.start.y, end.y));
    const right = Math.ceil(Math.max(selection.start.x, end.x));
    const bottom = Math.ceil(Math.max(selection.start.y, end.y));
    setSelection(null);
    if (right - x < 2 || bottom - y < 2) return;
    const selected = { x, y, w: right - x, h: bottom - y };
    if (settings.fit === 'parts') {
      setParts((current) => [...current, selected].sort((a, b) => a.x - b.x));
    } else {
      setCrop(selected);
    }
    setEdits(new Map());
    undoStack.current = [];
    setUndoCount(0);
  };

  const startStroke = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.button !== 0) return;
    const start = new Map(edits);
    activeStroke.current = { start, edits: new Map(start), changed: false };
    paintCell(event);
  };

  const paintCell = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !activeStroke.current || !result) return;
    const bounds = canvas.getBoundingClientRect();
    const column = Math.max(0, Math.min(settings.width - 1, Math.floor((event.clientX - bounds.left) / bounds.width * settings.width)));
    const row = Math.max(0, Math.min(settings.height - 1, Math.floor((event.clientY - bounds.top) / bounds.height * settings.height)));
    const key = `${row},${column}`;
    const currentEdit = activeStroke.current.edits.get(key);
    if (currentEdit === editColor || (!currentEdit && result.grid[row]?.[column] === editColor)) return;
    if (result.grid[row]?.[column] === editColor) activeStroke.current.edits.delete(key);
    else activeStroke.current.edits.set(key, editColor);
    activeStroke.current.changed = true;
    setEdits(new Map(activeStroke.current.edits));
  };

  const finishStroke = () => {
    if (activeStroke.current?.changed) {
      undoStack.current.push(activeStroke.current.start);
      setUndoCount(undoStack.current.length);
    }
    activeStroke.current = null;
  };

  const undoEdit = () => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    setEdits(previous);
    setUndoCount(undoStack.current.length);
  };

  const applyKeyboardPixel = () => {
    const key = `${pixelRow},${pixelColumn}`;
    const currentEdit = edits.get(key);
    if (currentEdit === editColor || (!currentEdit && result?.grid[pixelRow]?.[pixelColumn] === editColor)) return;
    undoStack.current.push(new Map(edits));
    setUndoCount(undoStack.current.length);
    setEdits((current) => {
      const next = new Map(current);
      if (result?.grid[pixelRow]?.[pixelColumn] === editColor) next.delete(key);
      else next.set(key, editColor);
      return next;
    });
  };

  const copyCode = async () => {
    if (!result) return;
    try {
      if (!navigator.clipboard?.writeText) throw new Error(t('pages.signatureCreation.output.clipboardUnavailable'));
      await navigator.clipboard.writeText(result.code);
      setFallbackHint(false);
      toast.success(t('pages.signatureCreation.output.copied'));
    } catch (copyError) {
      console.error(t('pages.signatureCreation.output.copyLog'), copyError);
      codeRef.current?.focus();
      codeRef.current?.select();
      setFallbackHint(true);
      toast.info(t('pages.signatureCreation.output.copyFallback'));
    }
  };

  const copyPrompt = async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error(t('pages.signatureCreation.output.clipboardUnavailable'));
      await navigator.clipboard.writeText(prompt);
      toast.success(t('pages.signatureCreation.prompt.copied'));
    } catch (copyError) {
      console.error(t('pages.signatureCreation.prompt.copyLog'), copyError);
      promptRef.current?.focus();
      promptRef.current?.select();
      toast.info(t('pages.signatureCreation.prompt.copyFallback'));
    }
  };

  const downloadCode = () => {
    if (!result) return;
    const blob = new Blob([result.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = t('pages.signatureCreation.output.filename');
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const sourceSelectionStyle = () => {
    if (!source || !selection) return undefined;
    const left = Math.min(selection.start.x, selection.end.x) / source.image.width * 100;
    const top = Math.min(selection.start.y, selection.end.y) / source.image.height * 100;
    const width = Math.abs(selection.end.x - selection.start.x) / source.image.width * 100;
    const height = Math.abs(selection.end.y - selection.start.y) / source.image.height * 100;
    return { left: `${left}%`, top: `${top}%`, width: `${width}%`, height: `${height}%` };
  };

  const renderedCropStyle = () => {
    if (!source || !crop) return undefined;
    return {
      left: `${crop.x / source.image.width * 100}%`,
      top: `${crop.y / source.image.height * 100}%`,
      width: `${crop.w / source.image.width * 100}%`,
      height: `${crop.h / source.image.height * 100}%`,
    };
  };

  const renderedLayoutStyle = (block: LayoutBlock) => {
    if (!source) return undefined;
    return {
      left: `${block.s.x / source.image.width * 100}%`,
      top: `${block.s.y / source.image.height * 100}%`,
      width: `${block.s.w / source.image.width * 100}%`,
      height: `${block.s.h / source.image.height * 100}%`,
    };
  };

  const sourceWasScaled = Boolean(
    source && (source.originalWidth !== source.image.width || source.originalHeight !== source.image.height),
  );
  const characterCount = result?.code.length ?? 0;
  const statusText = result?.overLimit
    ? t('pages.signatureCreation.preview.statusOverLimit', {
        limit: settings.limit.toLocaleString(),
        overBy: (characterCount - settings.limit).toLocaleString(),
      })
    : result?.exact && !sourceWasScaled
      ? t('pages.signatureCreation.preview.statusExact')
      : result
        ? t('pages.signatureCreation.preview.statusReduced')
        : t('pages.signatureCreation.preview.statusEmpty');

  return (
    <main className="signature-page">
      <PageHeader
        backHref="/"
        backLabel={t('pages.signatureCreation.header.back')}
        backAriaLabel={t('pages.signatureCreation.header.backAria')}
        className="signature-page-header"
        eyebrow={t('pages.signatureCreation.header.eyebrow')}
        title={t('pages.signatureCreation.header.title')}
        description={t('pages.signatureCreation.header.description')}
      />

      <section className="signature-card signature-prompt-card" aria-labelledby="signature-prompt-title">
        <div className="signature-card-heading">
          <div>
            <span className="signature-step">{t('pages.signatureCreation.prompt.kicker')}</span>
            <h2 id="signature-prompt-title">{t('pages.signatureCreation.prompt.title')}</h2>
          </div>
          <button type="button" className="signature-primary-button" onClick={() => void copyPrompt()}>
            <Clipboard size={16} /> {t('pages.signatureCreation.prompt.copy')}
          </button>
        </div>
        <p className="signature-prompt-intro">
          {t('pages.signatureCreation.prompt.description')}
        </p>
        <textarea
          ref={promptRef}
          className="signature-prompt-text"
          value={prompt}
          onChange={(event) => setPrompt(event.target.value)}
          aria-label={t('pages.signatureCreation.prompt.label')}
          spellCheck={false}
        />
      </section>

      <div className="signature-workspace">
        <section className="signature-card signature-source-card" aria-labelledby="signature-source-title">
          <div className="signature-card-heading">
            <div>
              <span className="signature-step">{t('pages.signatureCreation.source.step')}</span>
              <h2 id="signature-source-title">{t('pages.signatureCreation.source.title')}</h2>
            </div>
            <span className="signature-private"><Check size={14} /> {t('pages.signatureCreation.source.private')}</span>
          </div>

          <input
            ref={fileInputRef}
            className="signature-file-input"
            type="file"
            accept="image/*"
            aria-label={t('pages.signatureCreation.source.fileInput')}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              if (file) void loadFile(file);
              event.currentTarget.value = '';
            }}
          />
          {!source ? (
            <button
              type="button"
              className="signature-dropzone"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                const file = event.dataTransfer.files[0];
                if (file) void loadFile(file);
              }}
            >
              <span className="signature-drop-icon"><ImagePlus size={23} /></span>
              <strong>{t('pages.signatureCreation.source.dropTitle')}</strong>
              <span>{t('pages.signatureCreation.source.dropDescription')}</span>
              <span className="signature-file-types">{t('pages.signatureCreation.source.fileTypes')}</span>
            </button>
          ) : (
            <div className="signature-source-content">
              <div
                ref={sourceWrapRef}
                className={`signature-source-image-wrap${selection ? ' is-selecting' : ''}`}
                style={{
                  width: `min(100%, ${390 * source.image.width / source.image.height}px)`,
                  aspectRatio: `${source.image.width} / ${source.image.height}`,
                }}
                onPointerDown={beginCrop}
                onPointerMove={moveCrop}
                onPointerUp={finishCrop}
                onPointerCancel={() => setSelection(null)}
                onDragOver={(event) => event.preventDefault()}
                onDrop={(event) => {
                  event.preventDefault();
                  const file = event.dataTransfer.files[0];
                  if (file) void loadFile(file);
                }}
                role="img"
                aria-label={t('pages.signatureCreation.source.sourceAlt', { fileName: source.fileName })}
              >
                <img src={source.url} alt="" draggable={false} />
                {crop && <span className="signature-crop-box" style={renderedCropStyle()} />}
                {layoutBlocks.map((block, index) => (
                  <span
                    key={`${block.s.x}-${block.s.y}-${block.s.w}-${block.s.h}-${index}`}
                    className="signature-layout-outline"
                    style={renderedLayoutStyle(block)}
                    aria-hidden="true"
                  />
                ))}
                {selection && <span className="signature-crop-selection" style={sourceSelectionStyle()} />}
              </div>
              <div className="signature-source-tools">
                <span className="signature-file-name" title={source.fileName}>{source.fileName}</span>
                <button type="button" className="signature-text-button" onClick={() => fileInputRef.current?.click()}>
                  <ImagePlus size={14} /> {t('pages.signatureCreation.source.replace')}
                </button>
                {crop && (
                  <button
                    type="button"
                    className="signature-text-button"
                    onClick={() => {
                      setCrop(null);
                      setEdits(new Map());
                      undoStack.current = [];
                      setUndoCount(0);
                    }}
                  >
                    <RotateCcw size={14} /> {t('pages.signatureCreation.source.resetCrop')}
                  </button>
                )}
                {parts.length > 0 && (
                  <button
                    type="button"
                    className="signature-text-button"
                    onClick={() => {
                      setParts([]);
                      setEdits(new Map());
                      undoStack.current = [];
                      setUndoCount(0);
                    }}
                  >
                    <RotateCcw size={14} /> {t('pages.signatureCreation.source.clearParts', { count: parts.length })}
                  </button>
                )}
              </div>
              <p className="signature-crop-hint">
                {settings.fit === 'parts'
                  ? t(parts.length ? 'pages.signatureCreation.source.partsHelp_some' : 'pages.signatureCreation.source.partsHelp_none', { count: parts.length })
                  : settings.fit === 'auto'
                    ? t('pages.signatureCreation.source.autoHelp')
                    : t('pages.signatureCreation.source.cropHelp')}
                {' '}{t('pages.signatureCreation.source.conversionSizeNote')}
              </p>
            </div>
          )}
          {error && <p className="signature-error" role="alert">{error}</p>}
        </section>

        {/* <section className="signature-card signature-settings-card" aria-labelledby="signature-settings-title">
          <div className="signature-card-heading">
            <div>
              <span className="signature-step">{t('pages.signatureCreation.settings.step')}</span>
              <h2 id="signature-settings-title">{t('pages.signatureCreation.settings.title')}</h2>
            </div>
          </div>
          <div className="signature-control-grid">
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.width')} <small>{t('pages.signatureCreation.settings.widthRange')}</small></span>
              <input
                type="number"
                min={8}
                max={400}
                step={1}
                value={widthDraft}
                onChange={(event) => {
                  const value = event.target.value;
                  setWidthDraft(value);
                  const parsed = Number(value);
                  if (Number.isInteger(parsed) && parsed >= 8 && parsed <= 400) updateSettings('width', parsed);
                }}
                onBlur={() => {
                  const value = Number(widthDraft);
                  if (value < 8 || value > 400 || !Number.isInteger(value)) setWidthDraft(String(settings.width));
                }}
              />
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.height')} <small>{t('pages.signatureCreation.settings.heightRange')}</small></span>
              <input
                type="number"
                min={4}
                max={200}
                step={1}
                value={heightDraft}
                onChange={(event) => {
                  const value = event.target.value;
                  setHeightDraft(value);
                  const parsed = Number(value);
                  if (Number.isInteger(parsed) && parsed >= 4 && parsed <= 200) updateSettings('height', parsed);
                }}
                onBlur={() => {
                  const value = Number(heightDraft);
                  if (value < 4 || value > 200 || !Number.isInteger(value)) setHeightDraft(String(settings.height));
                }}
              />
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.fit')}</span>
              <select value={settings.fit} onChange={(event) => updateSettings('fit', event.target.value as Settings['fit'])}>
                <option value="auto">{t('pages.signatureCreation.settings.fitAuto')}</option>
                <option value="parts">{t('pages.signatureCreation.settings.fitParts')}</option>
                <option value="fit">{t('pages.signatureCreation.settings.fitContain')}</option>
                <option value="fill">{t('pages.signatureCreation.settings.fitFill')}</option>
                <option value="stretch">{t('pages.signatureCreation.settings.fitStretch')}</option>
              </select>
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.maxStretch')} <small>{settings.maxStretch.toFixed(2)}×</small></span>
              <input
                type="range"
                min={1}
                max={2}
                step={0.05}
                value={settings.maxStretch}
                onChange={(event) => updateSettings('maxStretch', Number(event.target.value))}
                aria-label={t('pages.signatureCreation.settings.maxStretchAria')}
              />
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.position')} <small>{Math.round(settings.position * 100)}%</small></span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={settings.position}
                onChange={(event) => updateSettings('position', Number(event.target.value))}
                aria-label={t('pages.signatureCreation.settings.positionAria')}
              />
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.mode')}</span>
              <select value={settings.mode} onChange={(event) => updateSettings('mode', event.target.value as Settings['mode'])}>
                <option value="sharp">{t('pages.signatureCreation.settings.modeSharp')}</option>
                <option value="smooth">{t('pages.signatureCreation.settings.modeSmooth')}</option>
              </select>
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.colors')}</span>
              <select value={settings.colors} onChange={(event) => updateSettings('colors', Number(event.target.value))}>
                {colorChoices.map((choice) => (
                  <option key={choice.value} value={choice.value}>
                    {choice.value ? t('pages.signatureCreation.settings.colorCount', { count: choice.value }) : t('pages.signatureCreation.settings.colorAll')}
                  </option>
                ))}
              </select>
            </label>
            <label className="signature-control">
              <span>{t('pages.signatureCreation.settings.characterLimit')} <small>{t('pages.signatureCreation.settings.noLimit')}</small></span>
              <input type="number" min={0} value={settings.limit} onChange={(event) => {
                const value = Number(event.target.value);
                if (value >= 0) updateSettings('limit', value);
              }} />
            </label>
          </div>

          <label className="signature-check-control">
            <input
              type="checkbox"
              checked={settings.keepThinLines}
              onChange={(event) => updateSettings('keepThinLines', event.target.checked)}
            />
            <span>
              <strong>{t('pages.signatureCreation.settings.keepThinLines')}</strong>
              <small>{t('pages.signatureCreation.settings.keepThinLinesHelp')}</small>
            </span>
          </label>

          <div className="signature-subsection">
            <h3>{t('pages.signatureCreation.settings.backgroundTitle')}</h3>
            <div className="signature-background-control">
              <label className="signature-check-control">
                <input
                  type="checkbox"
                  checked={settings.background === null}
                  onChange={(event) => updateSettings('background', event.target.checked ? null : '#000000')}
                />
                <span><strong>{t('pages.signatureCreation.settings.detectBackground')}</strong></span>
              </label>
              {settings.background !== null && (
                <label className="signature-color-field">
                  <span className="signature-visually-hidden">{t('pages.signatureCreation.settings.chooseBackground')}</span>
                  <input type="color" value={settings.background} onChange={(event) => updateSettings('background', event.target.value)} />
                  <code>{settings.background.toUpperCase()}</code>
                </label>
              )}
            </div>
          </div>

          <div className="signature-subsection">
            <h3>{t('pages.signatureCreation.settings.tagsTitle')}</h3>
            <div className="signature-control-grid signature-tag-grid">
              <label className="signature-control">
                <span>{t('pages.signatureCreation.settings.tagSize')}</span>
                <input value={settings.tags.size} onChange={(event) => updateTag('size', event.target.value)} />
              </label>
              <label className="signature-control">
                <span>{t('pages.signatureCreation.settings.tagMspace')}</span>
                <input value={settings.tags.mspace} onChange={(event) => updateTag('mspace', event.target.value)} />
              </label>
              <label className="signature-control">
                <span>{t('pages.signatureCreation.settings.tagLineHeight')}</span>
                <input value={settings.tags.lineHeight} onChange={(event) => updateTag('lineHeight', event.target.value)} />
              </label>
              <label className="signature-control">
                <span>{t('pages.signatureCreation.settings.tagFill')}</span>
                <input maxLength={1} value={settings.tags.fill} onChange={(event) => updateTag('fill', event.target.value)} />
              </label>
            </div>
          </div>
        </section> */}

        <section className="signature-card signature-preview-card" aria-labelledby="signature-preview-title">
          <div className="signature-card-heading">
            <div>
              <span className="signature-step">{t('pages.signatureCreation.preview.step')}</span>
              <h2 id="signature-preview-title">{t('pages.signatureCreation.preview.title')}</h2>
            </div>
            {result && <span className="signature-dimensions">{settings.width} × {settings.height}</span>}
          </div>
          {result ? (
            <>
              <div className="signature-preview-stage">
                <canvas
                  ref={previewCanvasRef}
                  className="signature-preview-canvas"
                  aria-label={t('pages.signatureCreation.preview.aria', {
                    width: settings.width,
                    height: settings.height,
                  })}
                  onPointerDown={(event) => {
                    event.currentTarget.setPointerCapture(event.pointerId);
                    startStroke(event);
                  }}
                  onPointerMove={(event) => {
                    if (activeStroke.current) paintCell(event);
                  }}
                  onPointerUp={(event) => {
                    paintCell(event);
                    finishStroke();
                  }}
                  onPointerCancel={finishStroke}
                />
              </div>
              <div className="signature-status" role="status">
                <span className={result.exact && !sourceWasScaled ? 'signature-status-dot is-exact' : 'signature-status-dot'} />
                <span>{isConverting ? t('pages.signatureCreation.preview.statusUpdating') : statusText}</span>
              </div>
              {result.colorsUsed !== settings.colors && (
                <p className="signature-substatus">
                  {t('pages.signatureCreation.preview.colorsLowered', { count: result.colorsUsed })}
                </p>
              )}
              {sourceWasScaled && (
                <p className="signature-substatus">
                  {t('pages.signatureCreation.preview.sourceScaled', {
                    width: source?.image.width,
                    height: source?.image.height,
                  })}
                </p>
              )}

              <div className="signature-touchup">
                <div className="signature-touchup-title"><Brush size={15} /> {t('pages.signatureCreation.preview.touchUp')}</div>
                <label className="signature-color-field">
                  <span className="signature-visually-hidden">{t('pages.signatureCreation.preview.brushColor')}</span>
                  <input type="color" value={editColor} onChange={(event) => setEditColor(event.target.value.toUpperCase())} />
                  <code>{editColor}</code>
                </label>
                <button
                  type="button"
                  className="signature-icon-button"
                  onClick={undoEdit}
                  disabled={!undoCount}
                  aria-label={t('pages.signatureCreation.preview.undoAria')}
                >
                  <Undo2 size={15} /> {t('pages.signatureCreation.preview.undo')}
                </button>
                <button
                  type="button"
                  className="signature-icon-button"
                  onClick={() => {
                    setEdits(new Map());
                    undoStack.current = [];
                    setUndoCount(0);
                  }}
                  disabled={!edits.size}
                >
                  {t('pages.signatureCreation.preview.clearEdits')}
                </button>
              </div>
              <div className="signature-keyboard-paint">
                <label className="signature-control">
                  <span>{t('pages.signatureCreation.preview.row')}</span>
                  <input type="number" min={0} max={settings.height - 1} value={pixelRow} onChange={(event) => setPixelRow(Math.max(0, Math.min(settings.height - 1, Number(event.target.value))))} />
                </label>
                <label className="signature-control">
                  <span>{t('pages.signatureCreation.preview.column')}</span>
                  <input type="number" min={0} max={settings.width - 1} value={pixelColumn} onChange={(event) => setPixelColumn(Math.max(0, Math.min(settings.width - 1, Number(event.target.value))))} />
                </label>
                <button type="button" className="signature-text-button" onClick={applyKeyboardPixel}>
                  {t('pages.signatureCreation.preview.paintSelected')}
                </button>
              </div>
              <p className="signature-crop-hint">{t('pages.signatureCreation.preview.paintHelp')}</p>
            </>
          ) : (
            <div className="signature-preview-empty">
              <span className="signature-empty-mark">565</span>
              <p>{t('pages.signatureCreation.preview.emptyPreview')}</p>
            </div>
          )}
        </section>

        <section className="signature-card signature-output-card" aria-labelledby="signature-output-title">
          <div className="signature-card-heading">
            <div>
              <span className="signature-step">{t('pages.signatureCreation.output.step')}</span>
              <h2 id="signature-output-title">{t('pages.signatureCreation.output.title')}</h2>
            </div>
            <span className="signature-character-count">
              {t('pages.signatureCreation.output.characters', { count: characterCount.toLocaleString() })}
            </span>
          </div>
          <textarea
            ref={codeRef}
            className="signature-code"
            value={result?.code ?? ''}
            readOnly
            aria-label={t('pages.signatureCreation.output.codeLabel')}
            placeholder={t('pages.signatureCreation.output.placeholder')}
            spellCheck={false}
          />
          {fallbackHint && <p className="signature-substatus">{t('pages.signatureCreation.output.copyFallback')}</p>}
          <div className="signature-export-actions">
            <button type="button" className="signature-primary-button" onClick={() => void copyCode()} disabled={!result}>
              <Clipboard size={16} /> {t('pages.signatureCreation.output.copy')}
            </button>
            <button type="button" className="signature-secondary-button" onClick={downloadCode} disabled={!result}>
              <Download size={16} /> {t('pages.signatureCreation.output.download')}
            </button>
          </div>
          <p className="signature-privacy-note">{t('pages.signatureCreation.output.privacy')}</p>
        </section>
      </div>
      <Link href="/" className="signature-back-home">
        <ArrowLeft size={15} /> {t('pages.signatureCreation.output.back')}
      </Link>
      <SiteFooter />
    </main>
  );
}
