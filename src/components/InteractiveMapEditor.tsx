import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ChevronDown,
  Crosshair,
  Download,
  Search,
  Upload,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  createInitialMap,
  parseMapData,
  type City,
  type MapExport,
  type Point,
  type Region,
  validateMapData,
} from '@/lib/interactiveMapData';
import { useCachedActiveAlliances } from '@/lib/activeAlliancesCache';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  getMapAssignments,
  getCachedPublicMapAssignments,
  getMapAssignmentsQueryOptions,
  MAP_ASSIGNMENTS_QUERY_KEY,
  PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY,
  replaceMapAssignments,
  writePublicMapAssignmentsCache,
  groupRegionsByAlliance,
  isUnassignedInBothStages,
  type MapAssignmentStage,
  type MapViewMode,
  type RegionAllianceAssignment,
} from '@/lib/mapAssignments';
import { constrainMapPan } from '@/lib/mapViewport';

type Selection = { id: string } | null;
type DragState = { startX: number; startY: number; panX: number; panY: number } | null;
type AssignmentPopup = { regionId: string; x: number; y: number; mapPoint: Point } | null;

const MIN_MAP_ZOOM = 0.75;
const MAX_MAP_ZOOM = 3;
const MAP_ZOOM_BUTTON_STEP = 0.05;
const MAP_MODE_QUERY_PARAM = 'mapMode';
const MAP_LEGEND_QUERY_PARAM = 'legend';

interface PinchState {
  startDistance: number;
  startZoom: number;
  anchorMapPoint: Point;
}

function clampMapZoom(zoom: number): number {
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
}

const cloneMap = (data: MapExport): MapExport => JSON.parse(JSON.stringify(data)) as MapExport;

function assignmentsForRegions(regions: MapExport['regions']): RegionAllianceAssignment[] {
  return regions.map((region) => ({
    regionId: region.id,
    allianceTag: region.allianceId,
  }));
}

function getRegionPrimaryCity(region: Region, cities: City[]): City | undefined {
  return cities.find((city) =>
    city.id === region.cityId || (
      region.cityId === undefined &&
      city.regionId === region.id &&
      city.type !== 'trade-hub'
    ));
}

function getRegionLevel(region: Region, cities: City[]): number | undefined {
  return region.level ?? getRegionPrimaryCity(region, cities)?.level;
}

function getCityRegion(regionId: string | null, cityId: string, regions: Region[], cities: City[]): Region | undefined {
  if (regionId) {
    const region = regions.find((item) => item.id === regionId);
    if (region) return region;
  }
  return regions.find((region) =>
    region.cityId === cityId ||
    (!region.cityId && getRegionPrimaryCity(region, cities)?.id === cityId));
}

type CityCaptureBuffType = 'foodProductionSpeed' | 'zentYieldsBonus' | 'constructionSpeed' | 'troopAtk';

const CITY_CAPTURE_BUFFS: Partial<Record<number, { type: CityCaptureBuffType; percent: number }>> = {
  1: { type: 'foodProductionSpeed', percent: 5 },
  2: { type: 'foodProductionSpeed', percent: 10 },
  3: { type: 'zentYieldsBonus', percent: 10 },
  4: { type: 'constructionSpeed', percent: 10 },
  5: { type: 'troopAtk', percent: 10 },
  6: { type: 'troopAtk', percent: 15 },
};

function regionDisplayName(name: string, t: (key: string, options?: Record<string, unknown>) => string): string {
  if (name.startsWith('region-')) {
    const number = Number(name.slice(7));
    if (Number.isFinite(number)) return t('pages.leadership.map.regionName', { number: String(number).padStart(2, '0') });
  }
  return name;
}

function cityTypeKey(type: City['type']): string {
  return `pages.leadership.map.cityTypes.${type}`;
}

function drawTradeHubMarking(
  ctx: CanvasRenderingContext2D,
  city: City,
  label: string,
  showLabel: boolean,
): void {
  const radius = 7;
  ctx.save();
  ctx.beginPath();
  ctx.arc(city.x, city.y, radius, 0, Math.PI * 2);
  ctx.fillStyle = '#164E83';
  ctx.fill();
  ctx.beginPath();
  ctx.arc(city.x, city.y, radius - 1.5, 0, Math.PI * 2);
  ctx.strokeStyle = '#72B7D9';
  ctx.lineWidth = 0.75;
  ctx.stroke();

  if (showLabel) {
    const fontSize = 8;
    const labelHeight = 12;
    const labelTop = city.y + radius + 3;
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
    const labelWidth = ctx.measureText(label).width + 10;
    const labelLeft = city.x - labelWidth / 2;
    ctx.fillStyle = '#263747';
    ctx.fillRect(labelLeft, labelTop, labelWidth, labelHeight);
    ctx.strokeStyle = '#72B7D9';
    ctx.lineWidth = 0.75;
    ctx.strokeRect(labelLeft + 1, labelTop + 1, labelWidth - 2, labelHeight - 2);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, city.x, labelTop + labelHeight / 2);
  }
  ctx.restore();
}

function drawCityMarking(
  ctx: CanvasRenderingContext2D,
  city: City,
  label: string,
  showLabel: boolean,
  zoom: number,
  allianceTagLabel?: string,
  viewScale = zoom,
  allianceTagFontSize = 12,
): void {
  if (city.type === 'trade-hub') {
    drawTradeHubMarking(ctx, city, label, showLabel);
    return;
  }

  const badgeWidth = 24;
  const badgeHeight = 32;
  const x = city.x - badgeWidth / 2;
  const pointsDown = city.y < badgeHeight;
  const y = pointsDown ? city.y : city.y - badgeHeight;
  const badgeBodyHeight = badgeHeight * 0.68;
  const bodyTop = pointsDown ? y + badgeHeight - badgeBodyHeight : y;
  const bodyBottom = pointsDown ? y + badgeHeight : y + badgeBodyHeight;
  const tipY = pointsDown ? y : y + badgeHeight;
  const badgeCenterY = (bodyTop + bodyBottom) / 2;
  ctx.save();

  if (showLabel) {
    const bannerCenterY = badgeCenterY;
    const bannerTop = bodyTop;
    const bannerBottom = bodyBottom;
    ctx.font = '700 8px Inter, Arial, sans-serif';
    const bannerLeft = x + badgeWidth - 2;
    const bannerRight = bannerLeft + ctx.measureText(label).width + 12;

    ctx.shadowColor = '#263747';
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    ctx.beginPath();
    ctx.moveTo(bannerLeft, bannerTop);
    ctx.lineTo(bannerRight - 8, bannerTop);
    ctx.lineTo(bannerRight, bannerCenterY);
    ctx.lineTo(bannerRight - 8, bannerBottom);
    ctx.lineTo(bannerLeft, bannerBottom);
    ctx.closePath();
    ctx.fillStyle = '#263747';
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.beginPath();
    ctx.moveTo(bannerLeft + 1.5, bannerTop + 1.5);
    ctx.lineTo(bannerRight - 8.5, bannerTop + 1.5);
    ctx.lineTo(bannerRight - 1.5, bannerCenterY);
    ctx.lineTo(bannerRight - 8.5, bannerBottom - 1.5);
    ctx.lineTo(bannerLeft + 1.5, bannerBottom - 1.5);
    ctx.closePath();
    ctx.strokeStyle = '#72B7D9';
    ctx.lineWidth = 0.75;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, bannerLeft + 6, bannerCenterY);
  }

  ctx.beginPath();
  if (pointsDown) {
    ctx.moveTo(city.x, tipY);
    ctx.lineTo(x + badgeWidth - 2, bodyTop);
    ctx.lineTo(x + badgeWidth - 2, bodyBottom);
    ctx.lineTo(x + 2, bodyBottom);
    ctx.lineTo(x + 2, bodyTop);
  } else {
    ctx.moveTo(x + 2, bodyTop);
    ctx.lineTo(x + badgeWidth - 2, bodyTop);
    ctx.lineTo(x + badgeWidth - 2, bodyBottom);
    ctx.lineTo(city.x, tipY);
    ctx.lineTo(x + 2, bodyBottom);
  }
  ctx.closePath();
  ctx.fillStyle = '#164E83';
  ctx.fill();
  ctx.beginPath();
  if (pointsDown) {
    ctx.moveTo(city.x, tipY + 2);
    ctx.lineTo(x + badgeWidth - 3, bodyTop + 1.5);
    ctx.lineTo(x + badgeWidth - 3, bodyBottom - 1.5);
    ctx.lineTo(x + 3, bodyBottom - 1.5);
    ctx.lineTo(x + 3, bodyTop + 1.5);
  } else {
    ctx.moveTo(x + 3, bodyTop + 2);
    ctx.lineTo(x + badgeWidth - 3, bodyTop + 2);
    ctx.lineTo(x + badgeWidth - 3, bodyBottom - 1.5);
    ctx.lineTo(city.x, tipY - 2);
    ctx.lineTo(x + 3, bodyBottom - 1.5);
  }
  ctx.closePath();
  ctx.strokeStyle = '#72B7D9';
  ctx.lineWidth = 0.75;
  ctx.lineJoin = 'round';
  ctx.stroke();

  if (city.level !== undefined) {
    const level = String(city.level);
    const zoomOutCompensation = 1 / Math.min(zoom, 1);
    ctx.font = `600 ${14 * zoomOutCompensation}px Inter, Arial, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#263747';
    ctx.lineWidth = zoomOutCompensation;
    ctx.strokeText(level, city.x, badgeCenterY + 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(level, city.x, badgeCenterY + 2);

    if (allianceTagLabel) {
      const tagScale = 1 / viewScale;
      const scaledTagFontSize = allianceTagFontSize * tagScale;
      ctx.font = `700 ${scaledTagFontSize}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const tagHeight = scaledTagFontSize * 1.5;
      const markerBottom = pointsDown ? tipY + badgeHeight : tipY;
      const tagTop = markerBottom + 4 * tagScale;

      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#263747';
      ctx.lineWidth = 2.5 * tagScale;
      ctx.strokeText(allianceTagLabel, city.x, tagTop + tagHeight / 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(allianceTagLabel, city.x, tagTop + tagHeight / 2);
    }
  }
  ctx.restore();
}

function pointInPolygon(point: Point, polygon: Point[]): boolean {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i];
    const b = polygon[j];
    if ((a.y > point.y) !== (b.y > point.y) &&
      point.x < ((b.x - a.x) * (point.y - a.y)) / (b.y - a.y) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

function drawRegionStripes(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  scale: number,
): void {
  if (scale <= 0) return;
  const minX = Math.min(...points.map(({ x }) => x));
  const maxX = Math.max(...points.map(({ x }) => x));
  const minY = Math.min(...points.map(({ y }) => y));
  const maxY = Math.max(...points.map(({ y }) => y));
  const height = maxY - minY;
  const stripeStep = 16 / scale;

  ctx.save();
  ctx.beginPath();
  points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
  ctx.closePath();
  ctx.clip();
  ctx.globalAlpha = 0.5;
  ctx.fillStyle = color;
  ctx.fillRect(minX, minY, maxX - minX, height);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 7 / scale;
  for (let x = minX - height; x <= maxX; x += stripeStep * 2) {
    ctx.beginPath();
    ctx.moveTo(x, minY);
    ctx.lineTo(x + height, maxY);
    ctx.stroke();
  }
  ctx.restore();
}

function darkenAllianceColor(color: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(color);
  if (!match) return color;
  const channels = [0, 2, 4].map((offset) =>
    Math.round(Number.parseInt(match[1].slice(offset, offset + 2), 16) * 0.55));
  return `#${channels.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

export function InteractiveMapEditor({
  readOnly = false,
  canvasRef: externalCanvasRef,
  legendRef,
  exportCanvasRef,
}: {
  readOnly?: boolean;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  legendRef?: RefObject<HTMLElement | null>;
  exportCanvasRef?: RefObject<(() => HTMLCanvasElement | null) | null>;
}) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const alliancesQuery = useCachedActiveAlliances();
  const getAllianceColor = useCallback((tag: string, fallback = '#718096') =>
    alliancesQuery.data?.find((alliance) => alliance.tag === tag)?.color ?? fallback,
  [alliancesQuery.data]);
  const mapAssignmentsQuery = useQuery({
    ...getMapAssignmentsQueryOptions(readOnly),
    queryFn: ({ signal }) => readOnly
      ? getCachedPublicMapAssignments(signal)
      : getMapAssignments(signal),
  });
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = externalCanvasRef ?? internalCanvasRef;
  const stageRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<MapExport>(() => createInitialMap());
  const [mapMode, setMapMode] = useState<MapViewMode>(() => {
    const requestedMode = new URLSearchParams(window.location.search).get(MAP_MODE_QUERY_PARAM);
    return requestedMode === 'initial' || requestedMode === 'final' || requestedMode === 'both'
      ? requestedMode
      : 'both';
  });
  const [assignmentStage, setAssignmentStage] = useState<MapAssignmentStage>('final');
  const [assignmentSets, setAssignmentSets] = useState<Record<MapAssignmentStage, Map<string, string | null>>>({
    initial: new Map(),
    final: new Map(),
  });
  const [selection, setSelection] = useState<Selection>(null);
  const [assignmentPopup, setAssignmentPopup] = useState<AssignmentPopup>(null);
  const [highlightedUnassignedLevel, setHighlightedUnassignedLevel] = useState<number | null>(null);
  const [viewingAllianceTag, setViewingAllianceTag] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get(MAP_LEGEND_QUERY_PARAM));
  const [isAllianceDetailsOpen, setIsAllianceDetailsOpen] = useState(false);
  const [isAllianceSummaryExpanded, setIsAllianceSummaryExpanded] = useState(false);
  const allianceSummaryContentId = useId();
  const zoomSliderId = useId();
  const [isZoomSliderOpen, setIsZoomSliderOpen] = useState(false);
  const hasInitializedViewingAlliance = useRef(false);
  const [hover, setHover] = useState<Selection>(null);
  const [zoom, setZoom] = useState(readOnly ? 1.75 : 1);
  const zoomRef = useRef(zoom);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [drag, setDrag] = useState<DragState>(null);
  const [cursorPosition, setCursorPosition] = useState<Point | null>(null);
  const [mapSaveState, setMapSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [mapSaveError, setMapSaveError] = useState<string | null>(null);
  const mapAssignmentsLoadedRef = useRef(false);
  const cursorPositionRef = useRef<Point | null>(null);
  const cursorUpdateFrameRef = useRef<number | null>(null);
  const activePointersRef = useRef(new Map<number, Point>());
  const pointerStartPositionsRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<PinchState | null>(null);
  const zoomSliderCollapseTimeoutRef = useRef<number | null>(null);
  const zoomHoldTimeoutRef = useRef<number | null>(null);
  const zoomHoldIntervalRef = useRef<number | null>(null);
  const zoomHoldActiveRef = useRef(false);
  const zoomButtonDidRepeatRef = useRef(false);

  const mapSaveMutation = useMutation({
    mutationFn: replaceMapAssignments,
    onSuccess: (response) => {
      queryClient.setQueryData(MAP_ASSIGNMENTS_QUERY_KEY, response);
      queryClient.setQueryData(PUBLIC_MAP_ASSIGNMENTS_QUERY_KEY, response);
      writePublicMapAssignmentsCache(response);
      setAssignmentSets({
        initial: new Map(response.initialAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
        final: new Map(response.finalAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
      });
      setMapSaveError(null);
      setMapSaveState('saved');
    },
    onError: (error: unknown) => {
      setMapSaveError(error instanceof Error ? error.message : t('pages.leadership.map.savedMapSaveFailed'));
      setMapSaveState('error');
    },
  });

  const getView = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return { scale: 1, offsetX: 0, offsetY: 0 };
    const cssWidth = canvas.clientWidth;
    const cssHeight = canvas.clientHeight;
    const scale = Math.min(cssWidth / data.mapWidth, cssHeight / data.mapHeight) * zoom;
    return {
      scale,
      offsetX: (cssWidth - data.mapWidth * scale) / 2 + pan.x,
      offsetY: (cssHeight - data.mapHeight * scale) / 2 + pan.y,
    };
  }, [data.mapWidth, data.mapHeight, zoom, pan]);

  const constrainPan = useCallback((nextPan: Point, nextZoom: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return nextPan;
    return constrainMapPan(
      nextPan,
      nextZoom,
      canvas.clientWidth,
      canvas.clientHeight,
      data.mapWidth,
      data.mapHeight,
    );
  }, [data.mapWidth, data.mapHeight]);

  const changeZoom = (nextZoom: number) => {
    const clampedZoom = clampMapZoom(nextZoom);
    zoomRef.current = clampedZoom;
    setZoom(clampedZoom);
    setPan((current) => constrainPan(current, clampedZoom));
  };

  const clearZoomSliderCollapseTimeout = () => {
    if (zoomSliderCollapseTimeoutRef.current !== null) {
      window.clearTimeout(zoomSliderCollapseTimeoutRef.current);
      zoomSliderCollapseTimeoutRef.current = null;
    }
  };

  const openZoomSlider = () => {
    clearZoomSliderCollapseTimeout();
    setIsZoomSliderOpen(true);
  };

  const adjustZoom = (direction: 1 | -1) => {
    changeZoom(zoomRef.current + direction * MAP_ZOOM_BUTTON_STEP);
  };

  const clearZoomHoldTimers = () => {
    zoomHoldActiveRef.current = false;
    if (zoomHoldTimeoutRef.current !== null) {
      window.clearTimeout(zoomHoldTimeoutRef.current);
      zoomHoldTimeoutRef.current = null;
    }
    if (zoomHoldIntervalRef.current !== null) {
      window.clearInterval(zoomHoldIntervalRef.current);
      zoomHoldIntervalRef.current = null;
    }
  };

  const startZoomButtonHold = (direction: 1 | -1, event: ReactPointerEvent<HTMLButtonElement>) => {
    if (event.button !== 0) return;
    clearZoomSliderCollapseTimeout();
    setIsZoomSliderOpen(true);
    zoomHoldActiveRef.current = true;
    zoomButtonDidRepeatRef.current = false;
    event.currentTarget.setPointerCapture(event.pointerId);
    zoomHoldTimeoutRef.current = window.setTimeout(() => {
      if (!zoomHoldActiveRef.current) return;
      zoomButtonDidRepeatRef.current = true;
      adjustZoom(direction);
      zoomHoldIntervalRef.current = window.setInterval(() => {
        if (zoomHoldActiveRef.current) adjustZoom(direction);
      }, 90);
    }, 350);
  };

  const handleZoomButtonClick = (direction: 1 | -1) => {
    if (zoomButtonDidRepeatRef.current) {
      zoomButtonDidRepeatRef.current = false;
      return;
    }
    clearZoomSliderCollapseTimeout();
    setIsZoomSliderOpen(true);
    adjustZoom(direction);
  };

  const handleZoomSliderChange = (nextZoom: number) => {
    changeZoom(nextZoom);
    setIsZoomSliderOpen(true);
    clearZoomSliderCollapseTimeout();
    zoomSliderCollapseTimeoutRef.current = window.setTimeout(() => {
      setIsZoomSliderOpen(false);
      zoomSliderCollapseTimeoutRef.current = null;
    }, 2500);
  };

  const screenToMap = useCallback((clientX: number, clientY: number): Point => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const view = getView();
    return {
      x: (clientX - rect.left - view.offsetX) / view.scale,
      y: (clientY - rect.top - view.offsetY) / view.scale,
    };
  }, [getView]);

  const updateCursorPosition = useCallback((clientX: number, clientY: number, canvas: HTMLCanvasElement) => {
    const rect = canvas.getBoundingClientRect();
    cursorPositionRef.current = { x: clientX - rect.left, y: clientY - rect.top };
    if (cursorUpdateFrameRef.current !== null) return;
    cursorUpdateFrameRef.current = window.requestAnimationFrame(() => {
      cursorUpdateFrameRef.current = null;
      if (cursorPositionRef.current) setCursorPosition(cursorPositionRef.current);
    });
  }, []);

  const hitTest = useCallback((point: Point): Selection => {
    const region = [...data.regions].reverse().find((item) =>
      item.visible !== false && pointInPolygon(point, item.points));
    return region ? { id: region.id } : null;
  }, [data.regions]);
  const activeAssignmentStage: MapAssignmentStage = mapMode === 'both' ? assignmentStage : mapMode;

  const redraw = useCallback((targetCanvas?: HTMLCanvasElement, useDefaultView = false) => {
    const canvas = targetCanvas ?? canvasRef.current;
    if (!canvas) return;
    const isExport = targetCanvas !== undefined;
    const bounds = isExport
      ? { width: canvas.width, height: canvas.height }
      : canvas.getBoundingClientRect();
    const dpr = isExport ? 1 : window.devicePixelRatio || 1;
    if (!isExport && (canvas.width !== Math.round(bounds.width * dpr) || canvas.height !== Math.round(bounds.height * dpr))) {
      canvas.width = Math.round(bounds.width * dpr);
      canvas.height = Math.round(bounds.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bounds.width, bounds.height);
    const viewZoom = useDefaultView ? 1 : zoom;
    const view = useDefaultView
      ? {
        scale: Math.min(
          (bounds.width - 2) / data.mapWidth,
          (bounds.height - 2) / data.mapHeight,
        ),
        offsetX: (bounds.width - data.mapWidth * Math.min(
          (bounds.width - 2) / data.mapWidth,
          (bounds.height - 2) / data.mapHeight,
        )) / 2,
        offsetY: (bounds.height - data.mapHeight * Math.min(
          (bounds.width - 2) / data.mapWidth,
          (bounds.height - 2) / data.mapHeight,
        )) / 2,
      }
      : getView();
    // Temporarily hide city names next to level markers.
    const showCityLabels = false;
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);

    ctx.fillStyle = '#0d151f';
    ctx.fillRect(0, 0, data.mapWidth, data.mapHeight);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2 / view.scale;
    ctx.strokeRect(0, 0, data.mapWidth, data.mapHeight);

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const allianceGlowPulse = prefersReducedMotion ? 0.9 : 0.42 + (Math.sin(Date.now() / 240) + 1) * 0.26;
    for (const region of data.regions) {
      if (region.visible === false) continue;
      const initialAllianceTag = assignmentSets.initial.get(region.id) ?? null;
      const finalAllianceTag = assignmentSets.final.get(region.id) ?? null;
      const allianceTag = mapMode === 'initial' ? initialAllianceTag : finalAllianceTag;
      const alliance = data.alliances.find((item) => item.id === allianceTag);
      const allianceColor = allianceTag
        ? getAllianceColor(allianceTag, alliance?.color ?? '#718096')
        : alliance?.color;
      const color = allianceColor;
      const isSelected = selection?.id === region.id;
      const isHovered = hover?.id === region.id;
      const isAllianceHighlighted = (mapMode === 'both'
        ? initialAllianceTag === viewingAllianceTag || finalAllianceTag === viewingAllianceTag
        : allianceTag === viewingAllianceTag) && viewingAllianceTag !== null;
      const isUnassignedLevelHighlighted = allianceTag === null &&
        highlightedUnassignedLevel !== null &&
        getRegionLevel(region, data.cities) === highlightedUnassignedLevel;
      ctx.beginPath();
      region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
      ctx.closePath();
      if (mapMode === 'both') {
        const initialColor = initialAllianceTag
          ? getAllianceColor(initialAllianceTag, data.alliances.find((item) => item.id === initialAllianceTag)?.color ?? '#718096')
          : null;
        const finalColor = finalAllianceTag
          ? getAllianceColor(finalAllianceTag, data.alliances.find((item) => item.id === finalAllianceTag)?.color ?? '#718096')
          : null;
        if (finalColor) {
          ctx.fillStyle = `${finalColor}B8`;
          ctx.fill();
        }
        if (initialColor) {
          drawRegionStripes(ctx, region.points, darkenAllianceColor(initialColor), view.scale);
        }
        ctx.beginPath();
        region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
        ctx.closePath();
        ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
        ctx.lineWidth = (isSelected ? 3 : isHovered ? 1.5 : 1) / view.scale;
        ctx.stroke();
        if (isAllianceHighlighted && viewingAllianceTag) {
          const highlightColor = getAllianceColor(viewingAllianceTag);
          ctx.save();
          ctx.beginPath();
          region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
          ctx.closePath();
          ctx.fillStyle = highlightColor;
          ctx.globalAlpha = allianceGlowPulse * 0.22;
          ctx.fill();
          ctx.globalAlpha = allianceGlowPulse;
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
          ctx.lineWidth = 5 / view.scale;
          ctx.shadowColor = highlightColor;
          ctx.shadowBlur = 28;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        ctx.fillStyle = isUnassignedLevelHighlighted
          ? 'rgba(0, 174, 255, 0.28)'
          : color ? `${color}8C` : '#6f829020';
        ctx.fill();
      }
      if (mapMode !== 'both') {
        if (isAllianceHighlighted && color) {
          ctx.save();
          ctx.fillStyle = color;
          ctx.globalAlpha = allianceGlowPulse * 0.5;
          ctx.fill();
          ctx.globalAlpha = allianceGlowPulse;
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
          ctx.lineWidth = 5 / view.scale;
          ctx.shadowColor = color;
          ctx.shadowBlur = 28;
          ctx.stroke();
          ctx.restore();
        } else if (isUnassignedLevelHighlighted) {
          ctx.save();
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
          ctx.lineWidth = 3 / view.scale;
          ctx.shadowColor = '#00aaff';
          ctx.shadowBlur = 14;
          ctx.stroke();
          ctx.restore();
        } else {
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
          ctx.lineWidth = (isSelected ? 3 : 1) / view.scale;
          ctx.stroke();
        }
      }
    }

    const allianceTagFontSize = window.matchMedia('(max-width: 680px)').matches ? 9 : 12;
    for (const city of data.cities) {
      const region = getCityRegion(city.regionId, city.id, data.regions, data.cities);
      let allianceTagLabel: string | undefined;
      if (region && city.level !== undefined) {
        const initialTag = assignmentSets.initial.get(region.id) ?? null;
        const finalTag = assignmentSets.final.get(region.id) ?? null;
        if (mapMode === 'initial') {
          allianceTagLabel = initialTag ?? undefined;
        } else if (mapMode === 'final') {
          allianceTagLabel = finalTag ?? undefined;
        } else if (initialTag || finalTag) {
          allianceTagLabel = Array.from(new Set([initialTag, finalTag].filter((tag): tag is string => tag !== null)))
            .join(' / ');
        }
      }
      drawCityMarking(
        ctx,
        city,
        t(cityTypeKey(city.type)),
        showCityLabels,
        viewZoom,
        allianceTagLabel,
        view.scale,
        allianceTagFontSize,
      );
    }
  }, [assignmentSets, data, getAllianceColor, getView, highlightedUnassignedLevel, hover, mapMode, selection, t, viewingAllianceTag, zoom]);

  useEffect(() => {
    if (!exportCanvasRef) return;
    exportCanvasRef.current = () => {
      const sourceCanvas = canvasRef.current;
      if (!sourceCanvas) return null;
      const scale = Math.min(
        sourceCanvas.width / data.mapWidth,
        sourceCanvas.height / data.mapHeight,
      );
      const exportCanvas = document.createElement('canvas');
      exportCanvas.width = Math.ceil(data.mapWidth * scale) + 2;
      exportCanvas.height = Math.ceil(data.mapHeight * scale) + 2;
      redraw(exportCanvas, true);
      return exportCanvas;
    };
    return () => {
      exportCanvasRef.current = null;
    };
  }, [data.mapHeight, data.mapWidth, exportCanvasRef, redraw]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => () => {
    clearZoomSliderCollapseTimeout();
    clearZoomHoldTimers();
  }, []);

  useEffect(() => {
    if (!viewingAllianceTag || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frameId = 0;
    const animate = () => {
      redraw();
      frameId = window.requestAnimationFrame(animate);
    };
    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, [redraw, viewingAllianceTag]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      setPan((current) => constrainPan(current, zoom));
      redraw();
    });
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [constrainPan, redraw, zoom]);

  useEffect(() => {
    if (!mapAssignmentsQuery.isSuccess || mapAssignmentsLoadedRef.current) return;
    mapAssignmentsLoadedRef.current = true;
    setAssignmentSets({
      initial: new Map(mapAssignmentsQuery.data.initialAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
      final: new Map(mapAssignmentsQuery.data.finalAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
    });
  }, [mapAssignmentsQuery.data, mapAssignmentsQuery.isSuccess]);

  useEffect(() => () => {
    if (cursorUpdateFrameRef.current !== null) {
      window.cancelAnimationFrame(cursorUpdateFrameRef.current);
    }
  }, []);

  const dismissAssignment = useCallback(() => {
    setAssignmentPopup(null);
    setSelection(null);
  }, []);

  useEffect(() => {
    if (!assignmentPopup) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismissAssignment();
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [assignmentPopup, dismissAssignment]);

  const fitMap = () => {
    zoomRef.current = 1;
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);

    if (readOnly) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      pointerStartPositionsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (activePointersRef.current.size === 2) {
        const [first, second] = [...activePointersRef.current.values()];
        const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        pinchRef.current = {
          startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          startZoom: zoom,
          anchorMapPoint: screenToMap(midpoint.x, midpoint.y),
        };
      }
    } else {
      const mapPoint = screenToMap(event.clientX, event.clientY);
      const region = hitTest(mapPoint);
      setSelection(region);
      if (region && mapAssignmentsQuery.isSuccess && stageRef.current) {
        const bounds = stageRef.current.getBoundingClientRect();
        const popupWidth = Math.min(256, bounds.width - 16);
        const popupHeight = Math.min(360, bounds.height - 16);
        setAssignmentPopup({
          regionId: region.id,
          mapPoint,
          x: Math.max(8, Math.min(event.clientX - bounds.left + 12, bounds.width - popupWidth - 8)),
          y: Math.max(8, Math.min(event.clientY - bounds.top + 12, bounds.height - popupHeight - 8)),
        });
      } else {
        setAssignmentPopup(null);
      }
    }
    setDrag({ startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y });
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);

    if (readOnly && activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const points = [...activePointersRef.current.values()];
      const pinch = pinchRef.current;
      if (points.length >= 2 && pinch) {
        const [first, second] = points;
        const distance = Math.hypot(second.x - first.x, second.y - first.y);
        const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const nextZoom = clampMapZoom(pinch.startZoom * distance / pinch.startDistance);
        const nextScale = Math.min(rect.width / data.mapWidth, rect.height / data.mapHeight) * nextZoom;
        const midpointX = midpoint.x - rect.left;
        const midpointY = midpoint.y - rect.top;
        zoomRef.current = nextZoom;
        setZoom(nextZoom);
        setPan(constrainPan({
          x: midpointX - (rect.width - data.mapWidth * nextScale) / 2 - pinch.anchorMapPoint.x * nextScale,
          y: midpointY - (rect.height - data.mapHeight * nextScale) / 2 - pinch.anchorMapPoint.y * nextScale,
        }, nextZoom));
        return;
      }
    }

    if (drag) {
      if (assignmentPopup && Math.hypot(
        event.clientX - drag.startX,
        event.clientY - drag.startY,
      ) > 5) {
        setAssignmentPopup(null);
      }
      setPan(constrainPan({
        x: drag.panX + event.clientX - drag.startX,
        y: drag.panY + event.clientY - drag.startY,
      }, zoom));
      return;
    }
    if (!readOnly) setHover(hitTest(screenToMap(event.clientX, event.clientY)));
  };

  const handlePointerLeave = () => {
    cursorPositionRef.current = null;
    if (cursorUpdateFrameRef.current !== null) {
      window.cancelAnimationFrame(cursorUpdateFrameRef.current);
      cursorUpdateFrameRef.current = null;
    }
    setCursorPosition(null);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if (readOnly) {
      const pointerStart = pointerStartPositionsRef.current.get(event.pointerId);
      if (pointerStart &&
        Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <= 5 &&
        event.button === 0) {
        setSelection(hitTest(screenToMap(event.clientX, event.clientY)));
      }
      pointerStartPositionsRef.current.delete(event.pointerId);
      activePointersRef.current.delete(event.pointerId);
      pinchRef.current = null;
      const remainingPointer = activePointersRef.current.values().next().value as Point | undefined;
      setDrag(remainingPointer
        ? { startX: remainingPointer.x, startY: remainingPointer.y, panX: pan.x, panY: pan.y }
        : null);
      return;
    }
    setDrag(null);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointerStartPositionsRef.current.delete(event.pointerId);
    activePointersRef.current.delete(event.pointerId);
    pinchRef.current = null;
    setDrag(null);
  };

  const handleWheel = useCallback((event: WheelEvent) => {
    event.preventDefault();
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const oldView = getView();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;
    const mapX = (mouseX - oldView.offsetX) / oldView.scale;
    const mapY = (mouseY - oldView.offsetY) / oldView.scale;
    const nextZoom = clampMapZoom(zoom * (event.deltaY > 0 ? 0.9 : 1.1));
    const nextScale = Math.min(rect.width / data.mapWidth, rect.height / data.mapHeight) * nextZoom;
    setPan(constrainPan({
      x: mouseX - (rect.width - data.mapWidth * nextScale) / 2 - mapX * nextScale,
      y: mouseY - (rect.height - data.mapHeight * nextScale) / 2 - mapY * nextScale,
    }, nextZoom));
    zoomRef.current = nextZoom;
    setZoom(nextZoom);
  }, [constrainPan, data.mapWidth, data.mapHeight, getView, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const popupRegion = assignmentPopup
    ? data.regions.find((region) => region.id === assignmentPopup.regionId)
    : undefined;
  const selectedRegionData = selection
    ? data.regions.find((region) => region.id === selection.id)
    : undefined;
  const popupRegionAlliance = popupRegion
    ? assignmentSets[activeAssignmentStage].get(popupRegion.id) ?? null
    : null;
  const selectedRegion = selectedRegionData
    ? { ...selectedRegionData, allianceId: assignmentSets[activeAssignmentStage].get(selectedRegionData.id) ?? null }
    : undefined;
  const initialSelectedAllianceTag = selectedRegionData
    ? assignmentSets.initial.get(selectedRegionData.id) ?? null
    : null;
  const finalSelectedAllianceTag = selectedRegionData
    ? assignmentSets.final.get(selectedRegionData.id) ?? null
    : null;
  const selectedRegionCity = selectedRegion
    ? getRegionPrimaryCity(selectedRegion, data.cities)
    : undefined;
  const selectedRegionLevel = selectedRegion
    ? getRegionLevel(selectedRegion, data.cities)
    : undefined;
  const selectedAlliance = selectedRegion?.allianceId
    ? alliancesQuery.data?.find((alliance) => alliance.tag === selectedRegion.allianceId)
    : undefined;
  const viewingAlliance = viewingAllianceTag
    ? alliancesQuery.data?.find((alliance) => alliance.tag === viewingAllianceTag)
    : undefined;
  const viewingAllianceRegions = viewingAllianceTag
    ? data.regions
      .filter((region) => assignmentSets.final.get(region.id) === viewingAllianceTag)
      .sort((first, second) =>
        (getRegionLevel(second, data.cities) ?? 0) - (getRegionLevel(first, data.cities) ?? 0))
    : [];
  const viewingAllianceLevelCounts = new Map<number, number>();
  for (const region of viewingAllianceRegions) {
    const level = getRegionLevel(region, data.cities);
    if (level !== undefined) {
      viewingAllianceLevelCounts.set(level, (viewingAllianceLevelCounts.get(level) ?? 0) + 1);
    }
  }
  const viewingAllianceLevels = Array.from(viewingAllianceLevelCounts.entries())
    .sort(([firstLevel], [secondLevel]) => secondLevel - firstLevel);
  const viewingAllianceBuffTotals: Record<CityCaptureBuffType, number> = {
    foodProductionSpeed: 0,
    zentYieldsBonus: 0,
    constructionSpeed: 0,
    troopAtk: 0,
  };
  for (const region of viewingAllianceRegions) {
    const level = getRegionLevel(region, data.cities);
    const buff = level === undefined ? undefined : CITY_CAPTURE_BUFFS[level];
    if (buff) viewingAllianceBuffTotals[buff.type] += buff.percent;
  }
  const viewingAllianceBuffTotalEntries = Object.entries(viewingAllianceBuffTotals)
    .filter(([, percent]) => percent > 0) as [CityCaptureBuffType, number][];
  const selectViewingAlliance = (tag: string) => {
    setViewingAllianceTag(tag);
    setIsAllianceDetailsOpen(false);
    setIsAllianceSummaryExpanded(false);
    setAssignmentPopup(null);
  };
  const legendRegions = mapMode === 'both'
    ? data.regions.flatMap((region) => Array.from(new Set([
      assignmentSets.initial.get(region.id) ?? null,
      assignmentSets.final.get(region.id) ?? null,
    ])).filter((tag): tag is string => tag !== null)
      .map((allianceId) => ({ ...region, allianceId })))
    : data.regions.map((region) => ({
      ...region,
      allianceId: assignmentSets[activeAssignmentStage].get(region.id) ?? null,
    }));
  const legendGroups = groupRegionsByAlliance(legendRegions, alliancesQuery.data ?? []);
  useEffect(() => {
    if (hasInitializedViewingAlliance.current) return;
    const firstAlliance = legendGroups[0];
    if (!firstAlliance) return;

    hasInitializedViewingAlliance.current = true;
    const requestedLegend = new URLSearchParams(window.location.search).get(MAP_LEGEND_QUERY_PARAM);
    if (!requestedLegend || !legendGroups.some((group) => (group.tag ?? group.id) === requestedLegend)) {
      setViewingAllianceTag(firstAlliance.tag ?? firstAlliance.id);
    }
  }, [legendGroups]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set(MAP_MODE_QUERY_PARAM, mapMode);
    if (viewingAllianceTag) {
      url.searchParams.set(MAP_LEGEND_QUERY_PARAM, viewingAllianceTag);
    } else {
      url.searchParams.delete(MAP_LEGEND_QUERY_PARAM);
    }
    window.history.replaceState(window.history.state, '', url);
  }, [mapMode, viewingAllianceTag]);

  const unassignedRegionsByLevel = Array.from({ length: 6 }, (_, index) => {
    const level = index + 1;
    const count = data.regions.filter((region) =>
      (mapMode === 'both'
        ? isUnassignedInBothStages(region.id, assignmentSets.initial, assignmentSets.final)
        : (assignmentSets[activeAssignmentStage].get(region.id) ?? null) === null) &&
      getRegionLevel(region, data.cities) === level).length;
    return { level, count };
  });
  const cursorView = cursorPosition ? getView() : null;
  const cursorMapPosition = cursorPosition && cursorView && cursorView.scale > 0
    ? {
      x: (cursorPosition.x - cursorView.offsetX) / cursorView.scale,
      y: (cursorPosition.y - cursorView.offsetY) / cursorView.scale,
    }
    : null;
  const cursorInMapBounds = cursorMapPosition !== null &&
    cursorMapPosition.x >= 0 &&
    cursorMapPosition.x <= data.mapWidth &&
    cursorMapPosition.y >= 0 &&
    cursorMapPosition.y <= data.mapHeight;
  const cursorTooltipPosition = cursorPosition
    ? {
      left: Math.max(8, cursorPosition.x + (assignmentPopup ? -84 : 12)),
      top: Math.max(8, cursorPosition.y + (assignmentPopup ? -52 : 12)),
    }
    : null;

  const persistAssignments = (stage: MapAssignmentStage, assignments: RegionAllianceAssignment[]) => {
    setMapSaveState('saving');
    setMapSaveError(null);
    mapSaveMutation.mutate({ stage, assignments });
  };

  const assignAlliance = (regionId: string, allianceId: string | null) => {
    const nextAssignments = new Map(assignmentSets[activeAssignmentStage]);
    nextAssignments.set(regionId, allianceId);
    setAssignmentSets((current) => ({ ...current, [activeAssignmentStage]: nextAssignments }));
    if (allianceId && !data.alliances.some((alliance) => alliance.id === allianceId)) {
      setData((current) => ({
        ...current,
        alliances: [...current.alliances, { id: allianceId, color: getAllianceColor(allianceId) }],
      }));
    }
    persistAssignments(activeAssignmentStage, data.regions.map((region) => ({
      regionId: region.id,
      allianceTag: nextAssignments.get(region.id) ?? null,
    })));
    dismissAssignment();
  };

  const exportMap = () => {
    const payload = cloneMap({
      ...data,
      alliances: data.alliances.map((alliance) => ({
        ...alliance,
        color: getAllianceColor(alliance.id, alliance.color),
      })),
      regions: data.regions.map((region) => ({
        ...region,
        allianceId: assignmentSets[activeAssignmentStage].get(region.id) ?? null,
      })),
    });
    const errors = validateMapData(payload);
    if (errors.length) {
      window.alert(errors.join('\n'));
      return;
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'state-565-map.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importMap = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseMapData(JSON.parse(String(reader.result)));
        setData(parsed);
        const nextAssignments = new Map(parsed.regions.map((region) => [region.id, region.allianceId]));
        setAssignmentSets((current) => ({ ...current, [activeAssignmentStage]: nextAssignments }));
        setSelection(null);
        setAssignmentPopup(null);
        zoomRef.current = 1;
        setZoom(1);
        setPan({ x: 0, y: 0 });
        persistAssignments(activeAssignmentStage, assignmentsForRegions(parsed.regions));
      } catch (error) {
        window.alert(error instanceof Error ? error.message : String(error));
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  return (
    <div className={`map-editor${readOnly ? ' map-editor-readonly' : ''}`} data-testid="interactive-map-editor">
      {!readOnly && (
        <div className="map-toolbar">
          <button onClick={() => adjustZoom(1)} title={t('pages.leadership.map.zoomIn')}><ZoomIn size={16} /></button>
          <button onClick={() => adjustZoom(-1)} title={t('pages.leadership.map.zoomOut')}><ZoomOut size={16} /></button>
          <button onClick={fitMap} title={t('pages.leadership.map.fit')}><Crosshair size={16} /></button>
          <span className="map-toolbar-divider" />
          <button onClick={exportMap} title={t('pages.leadership.map.export')}><Download size={16} /></button>
          <button
            disabled={mapSaveMutation.isPending || !mapAssignmentsQuery.isSuccess}
            onClick={() => importRef.current?.click()}
            title={t('pages.leadership.map.import')}
          >
            <Upload size={16} />
          </button>
          <input ref={importRef} type="file" accept="application/json" hidden onChange={importMap} />
        </div>
      )}

      <div className={`map-workspace${readOnly ? ' map-workspace-readonly' : ''}`}>
        {!readOnly && (
          <aside className="map-sidebar map-sidebar-left">
            <section>
              <h3>{t('pages.leadership.map.alliances')}</h3>
              {(alliancesQuery.data ?? []).map((alliance) => (
                <button
                  type="button"
                  className={`map-list-row map-alliance-row${viewingAllianceTag === alliance.tag ? ' selected' : ''}`}
                  key={alliance.id}
                  aria-label={`${alliance.tag} ${alliance.name}`}
                  aria-pressed={viewingAllianceTag === alliance.tag}
                  onClick={() => selectViewingAlliance(alliance.tag)}
                >
                  <span className="map-color-dot" style={{
                    background: alliance.color,
                  }} />
                  <span className="map-alliance-details">
                    <span className="map-alliance-tag">{alliance.tag}</span>
                    <span className="map-alliance-name" title={alliance.name}>{alliance.name}</span>
                  </span>
                  <span className="map-region-count">
                    {legendGroups.find((group) => group.tag === alliance.tag)?.regions.length ?? 0}
                  </span>
                </button>
              ))}
              {alliancesQuery.isLoading && (
                <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>
              )}
              {alliancesQuery.isError && !alliancesQuery.data && (
                <div className="map-assignment-message map-assignment-error">
                  <p>{t('components.dashboard.alliancesFailed')}</p>
                  <button type="button" onClick={() => { void alliancesQuery.refetch(); }}>
                    {t('common.actions.retry')}
                  </button>
                </div>
              )}
            </section>
            <section>
              <h3>{t('pages.leadership.map.unassigned')} {t('pages.leadership.map.cities')}</h3>
              {unassignedRegionsByLevel.map(({ level, count }) => (
                <button
                  type="button"
                  className={`map-level-unassigned-row${highlightedUnassignedLevel === level ? ' selected' : ''}`}
                  key={level}
                  aria-pressed={highlightedUnassignedLevel === level}
                  onClick={() => setHighlightedUnassignedLevel((current) => current === level ? null : level)}
                >
                  <span>
                    {t('pages.leadership.map.level')} {level} {t('pages.leadership.map.cities')}
                  </span>
                  <span className="map-region-count">{count}</span>
                </button>
              ))}
            </section>
          </aside>
        )}

        <div className="map-canvas-stage" ref={stageRef}>
          <canvas
            ref={canvasRef}
            className={readOnly ? (drag ? 'map-canvas-grabbing' : 'map-canvas-grab') : undefined}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            data-testid="interactive-map-canvas"
          />
          <nav className="map-view-mode-controls" aria-label={t('pages.leadership.map.assignmentModes.label')}>
            {(['initial', 'final', 'both'] as const).map((mode) => (
              <button
                type="button"
                key={mode}
                className={mapMode === mode ? 'selected' : ''}
                aria-pressed={mapMode === mode}
                onClick={() => {
                  setMapMode(mode);
                  setAssignmentPopup(null);
                }}
              >
                {t(`pages.leadership.map.assignmentModes.${mode}`)}
              </button>
            ))}
          </nav>
          <div className={`map-zoom-slider-control${isZoomSliderOpen ? ' is-open' : ''}`}>
            <button
              type="button"
              className="map-zoom-toggle"
              aria-label={t('pages.leadership.map.zoomIn')}
              aria-expanded={isZoomSliderOpen}
              aria-controls={zoomSliderId}
              onClick={() => {
                if (isZoomSliderOpen) {
                  handleZoomButtonClick(1);
                } else {
                  openZoomSlider();
                }
              }}
              onPointerDown={isZoomSliderOpen
                ? (event) => startZoomButtonHold(1, event)
                : undefined}
              onPointerUp={clearZoomHoldTimers}
              onPointerCancel={() => {
                clearZoomHoldTimers();
                zoomButtonDidRepeatRef.current = false;
              }}
            >
              {isZoomSliderOpen
                ? <ZoomIn size={16} aria-hidden="true" />
                : <Search size={16} aria-hidden="true" />}
            </button>
            <div id={zoomSliderId} className="map-zoom-slider-track">
              <input
                type="range"
                min={MIN_MAP_ZOOM}
                max={MAX_MAP_ZOOM}
                step="0.01"
                value={zoom}
                aria-label={`${t('pages.leadership.map.zoomOut')} / ${t('pages.leadership.map.zoomIn')}`}
                aria-valuetext={`${Math.round(zoom * 100)}%`}
                onChange={(event) => handleZoomSliderChange(Number(event.currentTarget.value))}
              />
              <button
                type="button"
                className="map-zoom-step"
                aria-label={t('pages.leadership.map.zoomOut')}
                onClick={() => handleZoomButtonClick(-1)}
                onPointerDown={(event) => startZoomButtonHold(-1, event)}
                onPointerUp={clearZoomHoldTimers}
                onPointerCancel={() => {
                  clearZoomHoldTimers();
                  zoomButtonDidRepeatRef.current = false;
                }}
              >
                <ZoomOut size={16} aria-hidden="true" />
              </button>
            </div>
          </div>
          {readOnly && (
            <aside ref={legendRef} className="map-public-legend" aria-label={t('pages.leadership.map.alliances')}>
              {alliancesQuery.isLoading && (
                <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>
              )}
              {alliancesQuery.isError && !alliancesQuery.data && (
                <div className="map-assignment-message map-assignment-error">
                  <p>{t('components.dashboard.alliancesFailed')}</p>
                  <button type="button" onClick={() => { void alliancesQuery.refetch(); }}>
                    {t('common.actions.retry')}
                  </button>
                </div>
              )}
              {legendGroups.map((group) => (
                <button
                  type="button"
                  className={`map-public-legend-alliance${viewingAllianceTag === (group.tag ?? group.id) ? ' selected' : ''}`}
                  key={group.id}
                  aria-label={`${group.tag ?? group.id}, ${t('pages.leadership.map.regionCount', { count: group.regions.length })}`}
                  aria-pressed={viewingAllianceTag === (group.tag ?? group.id)}
                  onClick={() => selectViewingAlliance(group.tag ?? group.id)}
                >
                  <span className="map-color-dot" style={{ background: group.color }} aria-hidden="true" />
                  <span className="map-public-legend-tag">{group.tag ?? group.id}</span>
                  <span className="map-region-count">{group.regions.length}</span>
                </button>
              ))}
            </aside>
          )}
          {readOnly && selectedRegion && (
            <section
              className={`map-selected-region${viewingAllianceTag ? ' map-selected-region-with-alliance' : ''}`}
              aria-live="polite"
              data-testid="map-selected-region"
            >
              <div className="map-selected-region-heading">
                <h2>
                  {selectedRegionCity && selectedRegionLevel !== undefined
                    ? t('pages.leadership.map.levelCity', {
                      level: selectedRegionLevel,
                      city: selectedRegionCity.name,
                    })
                    : selectedRegionCity?.name ?? regionDisplayName(selectedRegion.name, t)}
                </h2>
                <button
                  type="button"
                  className="map-assignment-close"
                  aria-label={t('common.actions.close')}
                  onClick={() => setSelection(null)}
                >
                  <X size={14} />
                </button>
              </div>
              {selectedRegionCity && (
                <p data-testid="map-selected-city-coordinates">
                  {t('pages.leadership.map.coordinates', {
                    x: selectedRegionCity.x.toFixed(1),
                    y: selectedRegionCity.y.toFixed(1),
                  })}
                </p>
              )}
              {mapMode === 'both' ? (
                <>
                  <p>
                    {t('pages.leadership.map.assignmentModes.initial')}: {initialSelectedAllianceTag ?? t('pages.leadership.map.unassigned')}
                  </p>
                  <p>
                    {t('pages.leadership.map.assignmentModes.final')}: {finalSelectedAllianceTag ?? t('pages.leadership.map.unassigned')}
                  </p>
                </>
              ) : (
                <p>
                  {t('pages.leadership.map.alliance')}: {selectedRegion.allianceId === null
                    ? t('pages.leadership.map.unassigned')
                    : `${selectedRegion.allianceId} ${selectedAlliance?.name ?? selectedRegion.allianceId}`}
                </p>
              )}
            </section>
          )}
          {viewingAllianceTag && (
            <section
              className={`map-alliance-summary${isMobile && !isAllianceSummaryExpanded ? ' map-alliance-summary-collapsed' : ''}`}
              aria-live="polite"
              data-testid="map-alliance-summary"
              style={{ borderLeftColor: viewingAlliance?.color ?? '#718096' }}
            >
              <div className="map-alliance-summary-heading">
                {isMobile ? (
                  <button
                    type="button"
                    className="map-alliance-summary-toggle"
                    aria-expanded={isAllianceSummaryExpanded}
                    aria-controls={allianceSummaryContentId}
                    onClick={() => setIsAllianceSummaryExpanded((expanded) => !expanded)}
                  >
                    <span className="map-color-dot" style={{ background: viewingAlliance?.color ?? '#718096' }} />
                    <h2>{viewingAlliance ? `${viewingAlliance.tag} ${viewingAlliance.name}` : viewingAllianceTag}</h2>
                    <ChevronDown className="map-alliance-summary-chevron" size={15} aria-hidden="true" />
                  </button>
                ) : (
                  <div className="map-alliance-summary-toggle">
                    <span className="map-color-dot" style={{ background: viewingAlliance?.color ?? '#718096' }} />
                    <h2>{viewingAlliance ? `${viewingAlliance.tag} ${viewingAlliance.name}` : viewingAllianceTag}</h2>
                  </div>
                )}
                <button
                  type="button"
                  className="map-assignment-close"
                  aria-label={t('common.actions.close')}
                  onClick={() => {
                    setViewingAllianceTag(null);
                    setIsAllianceDetailsOpen(false);
                    setIsAllianceSummaryExpanded(false);
                  }}
                >
                  <X size={14} />
                </button>
              </div>
              <div
                className="map-alliance-summary-accordion"
                id={allianceSummaryContentId}
                aria-hidden={isMobile && !isAllianceSummaryExpanded}
                inert={isMobile && !isAllianceSummaryExpanded}
              >
                <div className="map-alliance-summary-accordion-inner">
                  {viewingAllianceLevels.length ? (
                    <div className="map-alliance-levels">
                      {viewingAllianceLevels.map(([level, count]) => (
                        <div className="map-alliance-level" key={level}>
                          <span>{t('pages.leadership.map.level')} {level}</span>
                          <strong>{count}</strong>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="map-alliance-summary-empty">
                      {t('pages.leadership.map.noAssignedRegions')}
                    </p>
                  )}
                  <button
                    type="button"
                    className="map-alliance-more-detail"
                    onClick={() => setIsAllianceDetailsOpen(true)}
                  >
                    {t('pages.leadership.map.moreDetail')}
                  </button>
                </div>
              </div>
            </section>
          )}
          {mapAssignmentsQuery.isLoading && (
            <div className="map-data-notice" role="status">
              {t('pages.leadership.map.loadingSavedMap')}
            </div>
          )}
          {mapAssignmentsQuery.isError && !mapAssignmentsQuery.data && (
            <div className="map-data-notice map-data-error" role="alert">
              <p>{t('pages.leadership.map.savedMapLoadFailed')}</p>
              <button type="button" onClick={() => { void mapAssignmentsQuery.refetch(); }}>
                {t('common.actions.retry')}
              </button>
            </div>
          )}
          {cursorPosition && cursorMapPosition && cursorInMapBounds && cursorTooltipPosition && (
            <div
              className="map-cursor-coordinates"
              data-testid="map-cursor-coordinates"
              style={{
                transform: `translate3d(${cursorTooltipPosition.left}px, ${cursorTooltipPosition.top}px, 0)`,
              }}
            >
              X: {cursorMapPosition.x.toFixed(1)}
              <br />
              Y: {cursorMapPosition.y.toFixed(1)}
            </div>
          )}
          {!readOnly && assignmentPopup && popupRegion && (
            <section
              className="map-assignment-popup"
              data-testid="map-assignment-popup"
              style={{ left: assignmentPopup.x, top: assignmentPopup.y }}
              aria-label={t('pages.leadership.map.alliance')}
              role="dialog"
            >
              <div className="map-assignment-popup-header">
                <strong>
                  {popupRegion.level !== undefined ? `${popupRegion.level} ` : ''}
                  {regionDisplayName(popupRegion.name, t)} ({assignmentPopup.mapPoint.x.toFixed(1)}, {assignmentPopup.mapPoint.y.toFixed(1)})
                </strong>
                <button
                  type="button"
                  className="map-assignment-close"
                  aria-label={t('common.actions.close')}
                  onClick={dismissAssignment}
                >
                  <X size={14} />
                </button>
              </div>
              {alliancesQuery.isLoading ? (
                <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>
              ) : alliancesQuery.isError && !alliancesQuery.data ? (
                <div className="map-assignment-message map-assignment-error">
                  <p>{t('components.dashboard.alliancesFailed')}</p>
                  <button type="button" onClick={() => { void alliancesQuery.refetch(); }}>
                    {t('common.actions.retry')}
                  </button>
                </div>
              ) : alliancesQuery.data?.length ? (
                <>
                  {mapMode === 'both' && (
                    <div
                      className="map-assignment-stage-controls"
                      role="group"
                      aria-label={t('pages.leadership.map.assignmentModes.label')}
                    >
                      {(['initial', 'final'] as const).map((stage) => (
                        <button
                          type="button"
                          key={stage}
                          className={assignmentStage === stage ? 'selected' : ''}
                          aria-pressed={assignmentStage === stage}
                          onClick={() => setAssignmentStage(stage)}
                        >
                          {t(`pages.leadership.map.assignmentModes.${stage}`)}
                        </button>
                      ))}
                    </div>
                  )}
                  <div className="map-assignment-options">
                    <button
                      type="button"
                      className={popupRegionAlliance === null ? 'selected' : ''}
                      disabled={mapSaveMutation.isPending}
                      onClick={() => assignAlliance(popupRegion.id, null)}
                    >
                      {t('pages.leadership.map.unassigned')}
                    </button>
                    {alliancesQuery.data.map((alliance) => (
                      <button
                        type="button"
                        key={alliance.id}
                        className={popupRegionAlliance === alliance.tag ? 'selected' : ''}
                        disabled={mapSaveMutation.isPending}
                        onClick={() => assignAlliance(popupRegion.id, alliance.tag)}
                      >
                        <span
                          className="map-color-dot"
                          style={{
                            background: alliance.color,
                          }}
                        />
                        {alliance.tag} {alliance.name}
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <p className="map-assignment-message">{t('components.dashboard.noAlliances')}</p>
              )}
            </section>
          )}
          {!readOnly && mapSaveState !== 'idle' && (
            <div className={`map-persistence-status map-persistence-${mapSaveState}`} aria-live="polite">
              {mapSaveState === 'saving' && t('pages.leadership.map.savingMap')}
              {mapSaveState === 'saved' && t('pages.leadership.map.mapSaved')}
              {mapSaveState === 'error' && (
                <>
                  <span title={mapSaveError ?? undefined}>{t('pages.leadership.map.savedMapSaveFailed')}</span>
                  <button
                    type="button"
                    disabled={mapSaveMutation.isPending}
                    onClick={() => persistAssignments(activeAssignmentStage, data.regions.map((region) => ({
                      regionId: region.id,
                      allianceTag: assignmentSets[activeAssignmentStage].get(region.id) ?? null,
                    })))}
                  >
                    {t('common.actions.retry')}
                  </button>
                </>
              )}
            </div>
          )}
          <div className="map-status">
            <span>{t('pages.leadership.map.regionCount', { count: data.regions.length })}</span>
            <span>{t('pages.leadership.map.zoomPercent', { percent: Math.round(zoom * 100) })}</span>
          </div>
        </div>

      </div>
      <Dialog
        open={isAllianceDetailsOpen && Boolean(viewingAllianceTag)}
        onOpenChange={setIsAllianceDetailsOpen}
      >
        {viewingAllianceTag && (
          <DialogContent className="map-alliance-details-dialog">
            <DialogHeader>
              <DialogTitle>
                {viewingAlliance
                  ? `${viewingAlliance.tag} ${viewingAlliance.name}`
                  : viewingAllianceTag}
              </DialogTitle>
              <DialogDescription>
                {t('pages.leadership.map.regionCount', { count: viewingAllianceRegions.length })}
              </DialogDescription>
              <DialogDescription>
                {t('pages.leadership.map.finalModeNote')}
              </DialogDescription>
            </DialogHeader>
            {viewingAllianceRegions.length ? (
              <ul className="map-alliance-region-list">
                {viewingAllianceRegions.map((region) => {
                  const primaryCity = getRegionPrimaryCity(region, data.cities);
                  const level = getRegionLevel(region, data.cities);
                  const regionName = regionDisplayName(region.name, t);
                  const cityLabel = level !== undefined && primaryCity
                    ? t('pages.leadership.map.levelCity', { level, city: primaryCity.name })
                    : null;
                  const buff = level === undefined ? undefined : CITY_CAPTURE_BUFFS[level];
                  return (
                    <li key={region.id}>
                      <span>{cityLabel ?? regionName}</span>
                      {buff && (
                        <span className="map-alliance-region-buff">
                          {t(`pages.leadership.map.captureBuffs.${buff.type}`, { percent: buff.percent })}
                        </span>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="map-alliance-region-empty">
                {t('pages.leadership.map.noAssignedRegions')}
              </p>
            )}
            {viewingAllianceBuffTotalEntries.length > 0 && (
              <section className="map-alliance-buff-totals" aria-label={t('pages.leadership.map.captureBuffs.total')}>
                <h3>{t('pages.leadership.map.captureBuffs.total')}</h3>
                <ul>
                  {viewingAllianceBuffTotalEntries.map(([type, percent]) => (
                    <li key={type}>
                      {t(`pages.leadership.map.captureBuffs.${type}`, { percent })}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
