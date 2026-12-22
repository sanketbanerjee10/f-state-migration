export interface LabelPoint {
  x: number;
  y: number;
}

export type LabelPolygon = readonly LabelPoint[];

export interface CurvedAllianceLabelOptions {
  ctx: CanvasRenderingContext2D;
  text: string;
  polygons: readonly LabelPolygon[];
  structureCenter: LabelPoint;
  structureRadius: number;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: number | string;
  fillStyle?: string;
  strokeStyle?: string;
  strokeWidth?: number;
  structureGap?: number;
  minimumArcSpanRadians?: number;
  maximumTextArcRadians?: number;
}

interface ArcGeometry {
  centerAngle: number;
  span: number;
}

const TAU = Math.PI * 2;
const DEFAULT_FONT_FAMILY = 'Inter, Arial, sans-serif';

function positiveAngle(angle: number): number {
  return ((angle % TAU) + TAU) % TAU;
}

function getArcGeometry(
  polygons: readonly LabelPolygon[],
  center: LabelPoint,
): ArcGeometry | null {
  const angles: number[] = [];
  for (const polygon of polygons) {
    for (const point of polygon) {
      if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
      const dx = point.x - center.x;
      const dy = point.y - center.y;
      const radius = Math.hypot(dx, dy);
      if (radius <= 0.001) continue;
      angles.push(positiveAngle(Math.atan2(dy, dx)));
    }
  }

  if (angles.length < 3) return null;

  angles.sort((a, b) => a - b);

  let largestGap = -1;
  let largestGapIndex = -1;
  for (let i = 0; i < angles.length; i += 1) {
    const current = angles[i];
    const next = i === angles.length - 1 ? angles[0] + TAU : angles[i + 1];
    const gap = next - current;
    if (gap > largestGap) {
      largestGap = gap;
      largestGapIndex = i;
    }
  }

  if (largestGapIndex < 0) return null;

  const startIndex = (largestGapIndex + 1) % angles.length;
  const startAngle = angles[startIndex];
  const span = TAU - largestGap;
  const centerAngle = span > Math.PI * 1.65
    ? Math.PI * 1.5
    : positiveAngle(startAngle + span / 2);

  return {
    centerAngle,
    span,
  };
}

function measureTextWidth(
  ctx: CanvasRenderingContext2D,
  characters: readonly string[],
  letterSpacing: number,
): number {
  let width = 0;
  for (const character of characters) {
    width += ctx.measureText(character).width;
  }
  return width + Math.max(0, characters.length - 1) * letterSpacing;
}

export function drawCurvedAllianceLabel(
  options: CurvedAllianceLabelOptions,
): boolean {
  const {
    ctx,
    text,
    polygons,
    structureCenter,
    structureRadius,
    fontSize,
    fontFamily = DEFAULT_FONT_FAMILY,
    fontWeight = 700,
    fillStyle = '#ffffff',
    strokeStyle = '#263747',
    strokeWidth = 2.5,
    structureGap = 1.5,
    minimumArcSpanRadians = 0.55,
    maximumTextArcRadians = 2.8,
  } = options;

  if (!text.trim() || !polygons.length || fontSize <= 0 || structureRadius < 0) {
    return false;
  }

  const geometry = getArcGeometry(polygons, structureCenter);
  if (!geometry || geometry.span < minimumArcSpanRadians) return false;

  const isUpperOrLowerArc = Math.abs(Math.sin(geometry.centerAngle)) >= 0.72;
  if (!isUpperOrLowerArc) return false;

  const characters = Array.from(text);
  if (!characters.length) return false;

  ctx.save();
  ctx.font = `${fontWeight} ${fontSize}px ${fontFamily}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const letterSpacing = Math.max(0, fontSize * 0.12);
  const textWidth = measureTextWidth(ctx, characters, letterSpacing);
  const glyphHalfHeight = fontSize * 0.5 + strokeWidth / 2;
  const safeInnerRadius = structureRadius
    + glyphHalfHeight * 0.35
    + structureGap;
  let radius = safeInnerRadius;
  radius = Math.max(radius, textWidth / maximumTextArcRadians);
  radius = Math.max(radius, safeInnerRadius);

  const isUpper = Math.sin(geometry.centerAngle) < 0;
  const direction = isUpper ? 1 : -1;
  const angularWidth = textWidth / radius;
  const startAngle = geometry.centerAngle - direction * angularWidth / 2;

  let advance = 0;
  for (let i = 0; i < characters.length; i += 1) {
    const character = characters[i];
    const characterWidth = ctx.measureText(character).width;
    const characterAdvance = characterWidth + (i < characters.length - 1 ? letterSpacing : 0);
    const characterCenterDistance = advance + characterWidth / 2;
    const angle = startAngle + direction * (characterCenterDistance / radius);
    const x = structureCenter.x + Math.cos(angle) * radius;
    const y = structureCenter.y + Math.sin(angle) * radius;
    const rotation = angle + (direction === 1 ? Math.PI / 2 : -Math.PI / 2);

    if (character.trim()) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rotation);
      ctx.lineWidth = strokeWidth;
      ctx.strokeStyle = strokeStyle;
      ctx.fillStyle = fillStyle;
      ctx.strokeText(character, 0, 0);
      ctx.fillText(character, 0, 0);
      ctx.restore();
    }

    advance += characterAdvance;
  }

  ctx.restore();
  return true;
}
