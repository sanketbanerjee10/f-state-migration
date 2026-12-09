import { useCallback, useEffect, useRef, useState } from 'react';
import { Dices, Pencil } from 'lucide-react';
import ColorWheel from '@uiw/react-color-wheel';
import { useTranslation } from 'react-i18next';
import { getRandomDistinctAllianceColor } from '@/lib/allianceColor';

interface AllianceColorWheelProps {
  color: string;
  existingColors?: string[];
  disabled?: boolean;
  randomizeOnMount?: boolean;
  onChange: (color: string) => void;
}

const COLOR_ROLL_FRAME_DELAYS_MS = [60, 80, 110, 150, 200, 270, 360, 470];

export function AllianceColorWheel({
  color,
  existingColors = [],
  disabled = false,
  randomizeOnMount = false,
  onChange,
}: AllianceColorWheelProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [hexInput, setHexInput] = useState(color);
  const [isRolling, setIsRolling] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const timeoutRef = useRef<number | null>(null);
  const isRollingRef = useRef(false);
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const existingColorsRef = useRef(existingColors);
  existingColorsRef.current = existingColors;

  useEffect(() => {
    if (!open) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [open]);

  useEffect(() => {
    setHexInput(color);
  }, [color]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
    };
  }, []);

  const startRoll = useCallback(() => {
    if (isRollingRef.current) return;
    setOpen(false);

    const finalColor = getRandomDistinctAllianceColor(existingColorsRef.current);
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    if (reduceMotion) {
      onChangeRef.current(finalColor);
      return;
    }

    isRollingRef.current = true;
    setIsRolling(true);
    let frame = 0;
    const advanceRoll = () => {
      if (frame === COLOR_ROLL_FRAME_DELAYS_MS.length) {
        onChangeRef.current(finalColor);
        isRollingRef.current = false;
        setIsRolling(false);
        timeoutRef.current = null;
        return;
      }

      onChangeRef.current(getRandomDistinctAllianceColor(existingColorsRef.current));
      timeoutRef.current = window.setTimeout(advanceRoll, COLOR_ROLL_FRAME_DELAYS_MS[frame]!);
      frame += 1;
    };

    advanceRoll();
  }, []);

  useEffect(() => {
    if (!randomizeOnMount) return;
    startRoll();
    return () => {
      if (timeoutRef.current !== null) window.clearTimeout(timeoutRef.current);
      timeoutRef.current = null;
      isRollingRef.current = false;
      setIsRolling(false);
    };
  }, [randomizeOnMount, startRoll]);

  return (
    <div className="personal-map-color-controls" aria-busy={isRolling}>
      <div className="personal-map-color-picker" ref={rootRef}>
        <button
          type="button"
          className="personal-map-color-trigger"
          aria-label={t('personalMap.chooseColor')}
          aria-expanded={open}
          disabled={disabled || isRolling}
          onClick={() => setOpen((current) => !current)}
        >
          <span className="personal-map-color-swatch" style={{ backgroundColor: color }} />
          <span className="personal-map-color-value">
            <span>{color.toUpperCase()}</span>
            <Pencil size={14} aria-hidden="true" />
          </span>
        </button>
        {open && (
          <div className="personal-map-color-popover" role="dialog" aria-label={t('personalMap.chooseColor')}>
            <ColorWheel
              color={color}
              width={180}
              height={180}
              onChange={(nextColor) => onChange(nextColor.hex.toUpperCase())}
            />
            <label className="personal-map-color-hex">
              <span>{t('personalMap.customColor')}</span>
              <input
                type="text"
                value={hexInput}
                maxLength={7}
                spellCheck={false}
                aria-label={t('personalMap.customColor')}
                onChange={(event) => {
                  const value = event.currentTarget.value;
                  setHexInput(value);
                  if (/^#?[0-9a-f]{6}$/i.test(value)) {
                    onChange((value.startsWith('#') ? value : `#${value}`).toUpperCase());
                  }
                }}
                onBlur={() => setHexInput(color)}
                disabled={disabled || isRolling}
              />
            </label>
          </div>
        )}
      </div>
      <button
        type="button"
        className={`personal-map-color-randomize${isRolling ? ' is-rolling' : ''}`}
        aria-label={t('personalMap.randomizeColor')}
        title={t('personalMap.randomizeColor')}
        disabled={disabled || isRolling}
        onClick={startRoll}
      >
        <Dices size={16} aria-hidden="true" />
      </button>
    </div>
  );
}
