import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Crosshair,
  Download,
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
import {
  getMapAssignments,
  MAP_ASSIGNMENTS_QUERY_KEY,
  replaceMapAssignments,
  groupRegionsByAlliance,
  type RegionAllianceAssignment,
} from '@/lib/mapAssignments';

type Selection = { id: string } | null;
type DragState = { startX: number; startY: number; panX: number; panY: number } | null;
type AssignmentPopup = { regionId: string; x: number; y: number; mapPoint: Point } | null;

const MIN_MAP_ZOOM = 0.75;
const MAX_MAP_ZOOM = 3;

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
  const radius = 5;
  ctx.save();
  ctx.beginPath();
  ctx.arc(city.x, city.y, radius, 0, Math.PI * 2);
  const markerGradient = ctx.createRadialGradient(city.x - 1.5, city.y - 1.5, 0, city.x, city.y, radius);
  markerGradient.addColorStop(0, '#fff0a5');
  markerGradient.addColorStop(1, '#bb841d');
  ctx.fillStyle = markerGradient;
  ctx.fill();
  ctx.strokeStyle = '#49330f';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  if (showLabel) {
    const fontSize = 8;
    const labelHeight = 12;
    const labelTop = city.y + radius + 3;
    ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
    const labelWidth = ctx.measureText(label).width + 10;
    const labelLeft = city.x - labelWidth / 2;
    ctx.fillStyle = '#a83232';
    ctx.fillRect(labelLeft, labelTop, labelWidth, labelHeight);
    ctx.strokeStyle = '#57201d';
    ctx.lineWidth = 1;
    ctx.strokeRect(labelLeft, labelTop, labelWidth, labelHeight);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff8ee';
    ctx.fillText(label, city.x, labelTop + labelHeight / 2);
  }
  ctx.restore();
}

function drawCityMarking(
  ctx: CanvasRenderingContext2D,
  city: City,
  label: string,
  showLabel: boolean,
): void {
  if (city.type === 'trade-hub') {
    drawTradeHubMarking(ctx, city, label, showLabel);
    return;
  }

  const badgeWidth = 18;
  const badgeHeight = 24;
  const bannerHeight = 18;
  const x = city.x - badgeWidth / 2;
  const y = city.y - badgeHeight / 2;
  const badgeCenterY = y + badgeHeight / 2;
  ctx.save();

  if (showLabel) {
    const bannerCenterY = badgeCenterY;
    const bannerTop = bannerCenterY - bannerHeight / 2;
    const bannerBottom = bannerCenterY + bannerHeight / 2;
    ctx.font = '700 8px Inter, Arial, sans-serif';
    const bannerLeft = x + badgeWidth - 4;
    const bannerRight = bannerLeft + ctx.measureText(label).width + 12;

    ctx.shadowColor = '#080705';
    ctx.shadowBlur = 2;
    ctx.shadowOffsetY = 1;
    ctx.beginPath();
    ctx.moveTo(bannerLeft, bannerTop);
    ctx.lineTo(bannerRight - 8, bannerTop);
    ctx.lineTo(bannerRight, bannerCenterY);
    ctx.lineTo(bannerRight - 8, bannerBottom);
    ctx.lineTo(bannerLeft, bannerBottom);
    ctx.closePath();
    const bannerGradient = ctx.createLinearGradient(0, bannerTop, 0, bannerBottom);
    bannerGradient.addColorStop(0, '#4b321d');
    bannerGradient.addColorStop(0.45, '#352213');
    bannerGradient.addColorStop(1, '#21150c');
    ctx.fillStyle = bannerGradient;
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.strokeStyle = '#160e08';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(bannerLeft + 2, bannerTop + 1.5);
    ctx.lineTo(bannerRight - 7, bannerTop + 1.5);
    ctx.strokeStyle = '#765333';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f6f2ec';
    ctx.fillText(label, bannerLeft + 6, bannerCenterY);
  }

  ctx.beginPath();
  ctx.moveTo(x + 2, y);
  ctx.lineTo(x + badgeWidth - 2, y);
  ctx.lineTo(x + badgeWidth - 2, y + badgeHeight * 0.68);
  ctx.lineTo(city.x, y + badgeHeight);
  ctx.lineTo(x + 2, y + badgeHeight * 0.68);
  ctx.closePath();
  const badgeGradient = ctx.createLinearGradient(x, y, x + badgeWidth, y + badgeHeight);
  badgeGradient.addColorStop(0, '#ffec9a');
  badgeGradient.addColorStop(0.45, '#e8b943');
  badgeGradient.addColorStop(1, '#bb841d');
  ctx.fillStyle = badgeGradient;
  ctx.fill();
  ctx.strokeStyle = '#49330f';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 4, y + 3);
  ctx.lineTo(x + badgeWidth - 4, y + 3);
  ctx.lineTo(x + badgeWidth - 4, y + badgeHeight * 0.63);
  ctx.lineTo(city.x, y + badgeHeight - 3);
  ctx.lineTo(x + 4, y + badgeHeight * 0.63);
  ctx.closePath();
  ctx.strokeStyle = '#fff0a5';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (city.level !== undefined) {
    const level = String(city.level);
    ctx.font = '800 14px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4d3713';
    ctx.lineWidth = 1.8;
    ctx.strokeText(level, city.x, city.y - 1);
    ctx.fillStyle = '#fffdf5';
    ctx.fillText(level, city.x, city.y - 1);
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

export function InteractiveMapEditor({ readOnly = false }: { readOnly?: boolean }) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const alliancesQuery = useCachedActiveAlliances();
  const getAllianceColor = useCallback((tag: string, fallback = '#718096') =>
    alliancesQuery.data?.find((alliance) => alliance.tag === tag)?.color ?? fallback,
  [alliancesQuery.data]);
  const mapAssignmentsQuery = useQuery({
    queryKey: MAP_ASSIGNMENTS_QUERY_KEY,
    queryFn: ({ signal }) => getMapAssignments(signal),
  });
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const importRef = useRef<HTMLInputElement>(null);
  const [data, setData] = useState<MapExport>(() => createInitialMap());
  const [selection, setSelection] = useState<Selection>(null);
  const [assignmentPopup, setAssignmentPopup] = useState<AssignmentPopup>(null);
  const [highlightedUnassignedLevel, setHighlightedUnassignedLevel] = useState<number | null>(null);
  const [viewingAllianceTag, setViewingAllianceTag] = useState<string | null>(null);
  const [hover, setHover] = useState<Selection>(null);
  const [zoom, setZoom] = useState(1);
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

  const mapSaveMutation = useMutation({
    mutationFn: replaceMapAssignments,
    onSuccess: (response) => {
      queryClient.setQueryData(MAP_ASSIGNMENTS_QUERY_KEY, response);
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

  const redraw = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(rect.width * dpr) || canvas.height !== Math.round(rect.height * dpr)) {
      canvas.width = Math.round(rect.width * dpr);
      canvas.height = Math.round(rect.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);
    const view = getView();
    const showCityLabels = zoom >= 2;
    ctx.translate(view.offsetX, view.offsetY);
    ctx.scale(view.scale, view.scale);

    ctx.fillStyle = '#0d151f';
    ctx.fillRect(0, 0, data.mapWidth, data.mapHeight);
    ctx.strokeStyle = '#89a8ca';
    ctx.lineWidth = 2 / view.scale;
    ctx.strokeRect(0, 0, data.mapWidth, data.mapHeight);

    for (const region of data.regions) {
      if (region.visible === false) continue;
      const alliance = data.alliances.find((item) => item.id === region.allianceId);
      const color = region.allianceId
        ? getAllianceColor(region.allianceId, alliance?.color ?? '#718096')
        : alliance?.color;
      const isSelected = selection?.id === region.id;
      const isHovered = hover?.id === region.id;
      const isUnassignedLevelHighlighted = region.allianceId === null &&
        highlightedUnassignedLevel !== null &&
        getRegionLevel(region, data.cities) === highlightedUnassignedLevel;
      ctx.beginPath();
      region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
      ctx.closePath();
      ctx.fillStyle = isUnassignedLevelHighlighted
        ? 'rgba(0, 174, 255, 0.28)'
        : color ? `${color}66` : '#6f829020';
      ctx.fill();
      if (isUnassignedLevelHighlighted) {
        ctx.save();
        ctx.strokeStyle = '#36d9ff';
        ctx.lineWidth = 3 / view.scale;
        ctx.shadowColor = '#00aaff';
        ctx.shadowBlur = 14;
        ctx.stroke();
        ctx.restore();
      } else {
        ctx.strokeStyle = isSelected ? '#ffffff' : isHovered ? '#bde0ff' : '#8394a8';
        ctx.lineWidth = (isSelected ? 3 : 1) / view.scale;
        ctx.stroke();
      }
    }

    for (const city of data.cities) {
      drawCityMarking(ctx, city, t(cityTypeKey(city.type)), showCityLabels);
    }
  }, [data, getAllianceColor, getView, highlightedUnassignedLevel, hover, selection, t, zoom]);

  useEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => {
    const observer = new ResizeObserver(redraw);
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [redraw]);

  useEffect(() => {
    if (!mapAssignmentsQuery.isSuccess || mapAssignmentsLoadedRef.current) return;
    mapAssignmentsLoadedRef.current = true;
    const assignments = new Map(
      mapAssignmentsQuery.data.assignments.map(({ regionId, allianceTag }) => [regionId, allianceTag]),
    );
    setData((current) => ({
      ...current,
      regions: current.regions.map((region) => ({
        ...region,
        allianceId: assignments.get(region.id) ?? null,
      })),
    }));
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
        setZoom(nextZoom);
        setPan({
          x: midpointX - (rect.width - data.mapWidth * nextScale) / 2 - pinch.anchorMapPoint.x * nextScale,
          y: midpointY - (rect.height - data.mapHeight * nextScale) / 2 - pinch.anchorMapPoint.y * nextScale,
        });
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
      setPan({
        x: drag.panX + event.clientX - drag.startX,
        y: drag.panY + event.clientY - drag.startY,
      });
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
    setPan({
      x: mouseX - (rect.width - data.mapWidth * nextScale) / 2 - mapX * nextScale,
      y: mouseY - (rect.height - data.mapHeight * nextScale) / 2 - mapY * nextScale,
    });
    setZoom(nextZoom);
  }, [data.mapWidth, data.mapHeight, getView, zoom]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, [handleWheel]);

  const popupRegion = assignmentPopup
    ? data.regions.find((region) => region.id === assignmentPopup.regionId)
    : undefined;
  const selectedRegion = selection
    ? data.regions.find((region) => region.id === selection.id)
    : undefined;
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
      .filter((region) => region.allianceId === viewingAllianceTag)
      .sort((first, second) => {
        const firstLevel = getRegionLevel(first, data.cities);
        const secondLevel = getRegionLevel(second, data.cities);
        if (firstLevel === undefined) return secondLevel === undefined ? 0 : 1;
        if (secondLevel === undefined) return -1;
        return secondLevel - firstLevel;
      })
    : [];
  const legendGroups = groupRegionsByAlliance(data.regions, alliancesQuery.data ?? []);
  const unassignedRegionsByLevel = Array.from({ length: 6 }, (_, index) => {
    const level = index + 1;
    const count = data.regions.filter((region) =>
      region.allianceId === null && getRegionLevel(region, data.cities) === level).length;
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

  const persistAssignments = (regions: MapExport['regions']) => {
    setMapSaveState('saving');
    setMapSaveError(null);
    mapSaveMutation.mutate(assignmentsForRegions(regions));
  };

  const assignAlliance = (regionId: string, allianceId: string | null) => {
    const nextData = {
      ...data,
      alliances: allianceId && !data.alliances.some((alliance) => alliance.id === allianceId)
        ? [...data.alliances, { id: allianceId, color: getAllianceColor(allianceId) }]
        : data.alliances,
      regions: data.regions.map((region) => region.id === regionId
        ? { ...region, allianceId }
        : region),
    };
    setData(nextData);
    persistAssignments(nextData.regions);
    dismissAssignment();
  };

  const exportMap = () => {
    const payload = cloneMap({
      ...data,
      alliances: data.alliances.map((alliance) => ({
        ...alliance,
        color: getAllianceColor(alliance.id, alliance.color),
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
        setSelection(null);
        setAssignmentPopup(null);
        setZoom(1);
        setPan({ x: 0, y: 0 });
        persistAssignments(parsed.regions);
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
          <button onClick={() => setZoom((value) => clampMapZoom(value * 1.15))} title={t('pages.leadership.map.zoomIn')}><ZoomIn size={16} /></button>
          <button onClick={() => setZoom((value) => clampMapZoom(value * 0.85))} title={t('pages.leadership.map.zoomOut')}><ZoomOut size={16} /></button>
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
            <section>
              <h3>{t('pages.leadership.map.alliances')}</h3>
              {(alliancesQuery.data ?? []).map((alliance) => (
                <button
                  type="button"
                  className="map-list-row map-alliance-row"
                  key={alliance.id}
                  aria-label={`${alliance.tag} ${alliance.name}`}
                  onClick={() => setViewingAllianceTag(alliance.tag)}
                >
                  <span className="map-color-dot" style={{
                    background: alliance.color,
                  }} />
                  <span className="map-alliance-details">
                    <span className="map-alliance-tag">{alliance.tag}</span>
                    <span className="map-alliance-name" title={alliance.name}>{alliance.name}</span>
                  </span>
                  <span className="map-region-count">
                    {data.regions.filter((region) => region.allianceId === alliance.tag).length}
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
          {readOnly && (
            <aside className="map-public-legend" aria-label={t('pages.leadership.map.alliances')}>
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
                  className="map-public-legend-alliance"
                  key={group.id}
                  aria-label={`${group.tag ?? group.id}, ${t('pages.leadership.map.regionCount', { count: group.regions.length })}`}
                  onClick={() => setViewingAllianceTag(group.tag ?? group.id)}
                >
                  <span className="map-color-dot" style={{ background: group.color }} aria-hidden="true" />
                  <span className="map-public-legend-tag">{group.tag ?? group.id}</span>
                  <span className="map-region-count">{group.regions.length}</span>
                </button>
              ))}
            </aside>
          )}
          {readOnly && selectedRegion && (
            <section className="map-selected-region" aria-live="polite" data-testid="map-selected-region">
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
              <p>{selectedRegion.name}</p>
              <p>
                {t('pages.leadership.map.alliance')}:{' '}
                {selectedRegion.allianceId === null
                  ? t('pages.leadership.map.unassigned')
                  : `${selectedRegion.allianceId} ${selectedAlliance?.name ?? selectedRegion.allianceId}`}
              </p>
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
                <div className="map-assignment-options">
                  <button
                    type="button"
                    className={popupRegion.allianceId === null ? 'selected' : ''}
                    disabled={mapSaveMutation.isPending}
                    onClick={() => assignAlliance(popupRegion.id, null)}
                  >
                    {t('pages.leadership.map.unassigned')}
                  </button>
                  {alliancesQuery.data.map((alliance) => (
                    <button
                      type="button"
                      key={alliance.id}
                      className={popupRegion.allianceId === alliance.tag ? 'selected' : ''}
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
                    onClick={() => persistAssignments(data.regions)}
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
        open={Boolean(viewingAllianceTag)}
        onOpenChange={(open) => {
          if (!open) setViewingAllianceTag(null);
        }}
      >
        {viewingAllianceTag && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>
                {viewingAlliance
                  ? `${viewingAlliance.tag} ${viewingAlliance.name}`
                  : viewingAllianceTag}
              </DialogTitle>
              <DialogDescription>
                {t('pages.leadership.map.regionCount', { count: viewingAllianceRegions.length })}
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
                  return (
                    <li key={region.id}>
                      {cityLabel ?? regionName}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="map-alliance-region-empty">
                {t('pages.leadership.map.noAssignedRegions')}
              </p>
            )}
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
