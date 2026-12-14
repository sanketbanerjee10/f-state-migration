import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type RefObject,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Menu } from 'lucide-react';
import {
  createInitialMap,
  type City,
  type MapExport,
  type Point,
  type Region,
} from '@/lib/interactiveMapData';
import { useCachedActiveAlliances } from '@/lib/activeAlliancesCache';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  getAllianceDetailsAssignmentStage,
  getCachedPublicMapAssignments,
  getMapAssignments,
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
import { calculatePinchMapView, constrainMapPan } from '@/lib/mapViewport';
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM } from '@/lib/mapConstants';
import { InteractiveMapSidebar } from './InteractiveMapSidebar';
import { InteractiveMapViewControls } from './InteractiveMapViewControls';
import {
  AllianceSummaryPanel,
  SelectedRegionPanel,
} from './InteractiveMapRegionPanels';
import {
  InteractiveMapAllianceDialog,
  InteractiveMapAllianceDeleteConfirmation,
  InteractiveMapAllianceDetailsDialog,
} from './InteractiveMapAllianceDialogs';
import { PersonalMapAllianceImportDialog } from './PersonalMapAllianceImportDialog';
import { InteractiveMapAssignmentPopup } from './InteractiveMapAssignmentPopup';
import type {
  PersonalMapAllianceInput,
  PersonalMapAssignment,
  PersonalMapAssignmentStage,
  PersonalMapData,
  PersonalMapSummary,
} from '@/lib/personalMapApi';
import { SerializedSaveQueue } from '@/lib/serializedSaveQueue';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceName,
  normalizePersonalAllianceTag,
  validatePersonalAllianceDrafts,
} from '@/lib/personalMapValidation';
import { getPersonalMapAllianceTag } from '@/lib/personalMapApi';

type Selection = { id: string } | null;
type DragState = { startX: number; startY: number; panX: number; panY: number } | null;
type AssignmentPopup = { regionId: string; x: number; y: number; mapPoint: Point } | null;
export type PersonalMapSaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface PersonalMapToolbarSaveAction {
  state: PersonalMapSaveState;
  autoSaving: boolean;
  save: () => void;
}

export interface PersonalMapTutorialBridge {
  isCompact: boolean;
  isSidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  isAllianceAddDialogOpen: boolean;
  openAddAllianceDialog: () => void;
}

const MAP_ZOOM_BUTTON_STEP = 0.05;
const AUTO_SAVE_INDICATOR_MINIMUM_MS = 5_000;
const SAVE_RESULT_INDICATOR_MS = 3_000;
const MAP_MODE_QUERY_PARAM = 'mapMode';
const MAP_LEGEND_QUERY_PARAM = 'legend';

async function keepAutoSaveIndicatorVisible(startedAt: number): Promise<void> {
  const remaining = AUTO_SAVE_INDICATOR_MINIMUM_MS - (Date.now() - startedAt);
  if (remaining > 0) {
    await new Promise<void>((resolve) => window.setTimeout(resolve, remaining));
  }
}

interface PinchState {
  startDistance: number;
  startZoom: number;
  anchorMapPoint: Point;
}

function clampMapZoom(zoom: number): number {
  return Math.max(MIN_MAP_ZOOM, Math.min(MAX_MAP_ZOOM, zoom));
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

export interface InteractiveMapEditorProps {
  readOnly?: boolean;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  legendRef?: RefObject<HTMLElement | null>;
  exportCanvasRef?: RefObject<(() => HTMLCanvasElement | null) | null>;
  personalMap?: PersonalMapData;
  availablePersonalMaps?: PersonalMapSummary[];
  selectedMapId?: string | null;
  mapsLoading?: boolean;
  onMapChange?: (mapId: string) => void;
  onCreateMap?: () => void;
  localOnly?: boolean;
  localDraftDirty?: boolean;
  onSavePersonalAssignments?: (
    stage: PersonalMapAssignmentStage,
    assignments: PersonalMapAssignment[],
  ) => Promise<void>;
  onSaveActionChange?: (action: PersonalMapToolbarSaveAction | null) => void;
  onSaveLocalDraft?: () => Promise<void>;
  onLocalDraftChange?: () => void;
  onAddPersonalAlliance?: (alliance: PersonalMapAllianceInput) => Promise<void>;
  onUpdatePersonalAlliance?: (
    allianceId: string,
    alliance: PersonalMapAllianceInput,
  ) => Promise<void>;
  onDeletePersonalAlliance?: (allianceId: string) => Promise<void>;
  onTutorialBridgeChange?: (bridge: PersonalMapTutorialBridge | null) => void;
  onTutorialReadyChange?: (ready: boolean) => void;
  tutorialAddAllianceGuide?: boolean;
  tutorialHighlightAssignmentRegion?: boolean;
}

export function InteractiveMapEditor({
  readOnly = false,
  canvasRef: externalCanvasRef,
  legendRef,
  exportCanvasRef,
  personalMap,
  availablePersonalMaps = [],
  selectedMapId,
  mapsLoading = false,
  onMapChange,
  onCreateMap,
  localOnly = false,
  localDraftDirty = false,
  onSavePersonalAssignments,
  onSaveActionChange,
  onSaveLocalDraft,
  onLocalDraftChange,
  onAddPersonalAlliance,
  onUpdatePersonalAlliance,
  onDeletePersonalAlliance,
  onTutorialBridgeChange,
  onTutorialReadyChange,
  tutorialAddAllianceGuide = false,
  tutorialHighlightAssignmentRegion = false,
}: InteractiveMapEditorProps) {
  const { t } = useTranslation();
  const isMobile = useIsMobile();
  const queryClient = useQueryClient();
  const isPersonalMap = personalMap !== undefined;
  const alliancesQuery = useCachedActiveAlliances(!isPersonalMap);
  const allianceData = useMemo(() => personalMap
    ? personalMap.alliances.map((alliance, index) => {
      const name = normalizePersonalAllianceName(alliance.name);
      return {
        id: index + 1,
        tag: alliance.id,
        name: name ? `${alliance.tag} · ${name}` : alliance.tag,
        color: alliance.color,
      };
    })
    : alliancesQuery.data, [alliancesQuery.data, personalMap?.alliances]);
  const isAllianceLoading = !isPersonalMap && alliancesQuery.isLoading;
  const isAllianceError = !isPersonalMap && alliancesQuery.isError;
  const getAllianceColor = useCallback((tag: string, fallback = '#718096') =>
    allianceData?.find((alliance) => alliance.tag === tag)?.color ?? fallback,
  [allianceData]);
  const mapAssignmentsQuery = useQuery({
    ...getMapAssignmentsQueryOptions(readOnly),
    queryFn: ({ signal }) => readOnly
      ? getCachedPublicMapAssignments(signal)
      : getMapAssignments(signal),
    enabled: !isPersonalMap,
  });
  const mapAssignmentsData = personalMap
    ? {
      initialAssignments: personalMap.initialAssignments.map(({ regionId, allianceId }) => ({
        regionId,
        allianceTag: allianceId,
      })),
      finalAssignments: personalMap.finalAssignments.map(({ regionId, allianceId }) => ({
        regionId,
        allianceTag: allianceId,
      })),
    }
    : mapAssignmentsQuery.data;
  const mapAssignmentsLoaded = isPersonalMap || mapAssignmentsQuery.isSuccess;
  const mapAssignmentsLoading = !isPersonalMap && mapAssignmentsQuery.isLoading;
  const mapAssignmentsError = !isPersonalMap && mapAssignmentsQuery.isError && !mapAssignmentsQuery.data;
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = externalCanvasRef ?? internalCanvasRef;
  const stageRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<MapExport>(() => {
    const map = createInitialMap();
    return personalMap
      ? {
        ...map,
        alliances: personalMap.alliances.map(({ id, color }) => ({ id, color })),
        regions: map.regions.map((region) => ({ ...region, allianceId: null })),
        cities: map.cities.map((city) => ({ ...city, allianceId: null })),
      }
      : map;
  });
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
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isCompactSidebarLayout, setIsCompactSidebarLayout] = useState(false);
  const mobileSidebarTriggerRef = useRef<HTMLButtonElement | null>(null);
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
  const [mapSaveState, setMapSaveState] = useState<PersonalMapSaveState>('idle');
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [mapSaveError, setMapSaveError] = useState<string | null>(null);
  const [dirtyStages, setDirtyStages] = useState<Set<MapAssignmentStage>>(() => new Set());
  const dirtyStagesRef = useRef(new Set<MapAssignmentStage>());
  const assignmentSetsRef = useRef(assignmentSets);
  const localDraftDirtyRef = useRef(localDraftDirty);
  const assignmentVersionsRef = useRef<Record<MapAssignmentStage, number>>({ initial: 0, final: 0 });
  const savePromiseRef = useRef<Promise<void> | null>(null);
  const saveResultTimeoutRef = useRef<number | null>(null);
  const saveQueueRef = useRef(new SerializedSaveQueue());
  const [allianceDialog, setAllianceDialog] = useState<{
    allianceId: string | null;
    tag: string;
    name: string;
    color: string;
  } | null>(null);
  const [allianceDialogError, setAllianceDialogError] = useState<string | null>(null);
  const [allianceDialogBusy, setAllianceDialogBusy] = useState(false);
  const [allianceImportDialogOpen, setAllianceImportDialogOpen] = useState(false);
  const [isAllianceDeleteConfirmationOpen, setIsAllianceDeleteConfirmationOpen] = useState(false);
  const [allianceActionError, setAllianceActionError] = useState<string | null>(null);
  const mapAssignmentsLoadedRef = useRef(false);
  const cursorPositionRef = useRef<Point | null>(null);
  const cursorUpdateFrameRef = useRef<number | null>(null);
  const activePointersRef = useRef(new Map<number, Point>());
  const pointerStartPositionsRef = useRef(new Map<number, Point>());
  const pinchRef = useRef<PinchState | null>(null);
  const pinchGestureRef = useRef(false);
  const zoomSliderCollapseTimeoutRef = useRef<number | null>(null);
  const zoomHoldTimeoutRef = useRef<number | null>(null);
  const zoomHoldIntervalRef = useRef<number | null>(null);
  const zoomHoldActiveRef = useRef(false);
  const zoomButtonDidRepeatRef = useRef(false);

  const openAddAllianceDialog = useCallback(() => {
    setAssignmentPopup(null);
    setAllianceDialogError(null);
    setAllianceDialog({ allianceId: null, tag: '', name: '', color: '#718096' });
  }, []);

  useEffect(() => {
    const updateCompactLayout = () => {
      const trigger = mobileSidebarTriggerRef.current;
      setIsCompactSidebarLayout(
        trigger !== null && window.getComputedStyle(trigger).display !== 'none',
      );
    };
    updateCompactLayout();
    window.addEventListener('resize', updateCompactLayout);
    return () => window.removeEventListener('resize', updateCompactLayout);
  }, []);

  useEffect(() => {
    onTutorialBridgeChange?.({
      isCompact: isCompactSidebarLayout,
      isSidebarOpen: isMobileSidebarOpen,
      setSidebarOpen: setIsMobileSidebarOpen,
      isAllianceAddDialogOpen: allianceDialog?.allianceId === null,
      openAddAllianceDialog,
    });
  }, [
    allianceDialog?.allianceId,
    isCompactSidebarLayout,
    isMobileSidebarOpen,
    onTutorialBridgeChange,
    openAddAllianceDialog,
  ]);

  useEffect(() => () => onTutorialBridgeChange?.(null), [onTutorialBridgeChange]);

  useEffect(() => {
    onTutorialReadyChange?.(
      !readOnly && mapAssignmentsLoaded && !mapAssignmentsLoading && !mapAssignmentsError,
    );
  }, [
    mapAssignmentsError,
    mapAssignmentsLoaded,
    mapAssignmentsLoading,
    onTutorialReadyChange,
    readOnly,
  ]);

  useEffect(() => () => onTutorialReadyChange?.(false), [onTutorialReadyChange]);

  useEffect(() => {
    localDraftDirtyRef.current = localDraftDirty;
  }, [localDraftDirty]);

  const showSaveResult = useCallback((state: 'saved' | 'error') => {
    if (saveResultTimeoutRef.current !== null) {
      window.clearTimeout(saveResultTimeoutRef.current);
    }
    setMapSaveState(state);
    saveResultTimeoutRef.current = window.setTimeout(() => {
      setMapSaveState('idle');
      setIsAutoSaving(false);
      saveResultTimeoutRef.current = null;
    }, SAVE_RESULT_INDICATOR_MS);
  }, []);

  useEffect(() => () => {
    if (saveResultTimeoutRef.current !== null) {
      window.clearTimeout(saveResultTimeoutRef.current);
    }
  }, []);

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
      assignmentSetsRef.current = {
        initial: new Map(response.initialAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
        final: new Map(response.finalAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
      };
      setMapSaveError(null);
      setMapSaveState('saved');
    },
    onError: (error: unknown) => {
      setMapSaveError(error instanceof Error ? error.message : t('pages.leadership.map.savedMapSaveFailed'));
      setMapSaveState('error');
    },
  });
  const saveDirtyPersonalAssignments = useCallback(async (isAutoSave = false) => {
    const hasLocalDraftChanges = localOnly && localDraftDirtyRef.current;
    if (!isPersonalMap || (dirtyStagesRef.current.size === 0 && !hasLocalDraftChanges)) return;
    if (savePromiseRef.current) return savePromiseRef.current;

    const task = (async () => {
      const startedAt = Date.now();
      if (saveResultTimeoutRef.current !== null) {
        window.clearTimeout(saveResultTimeoutRef.current);
        saveResultTimeoutRef.current = null;
      }
      setIsAutoSaving(isAutoSave);
      setMapSaveState('saving');
      setMapSaveError(null);
      try {
        while (dirtyStagesRef.current.size > 0) {
          const stage = dirtyStagesRef.current.values().next().value as MapAssignmentStage | undefined;
          if (!stage) break;
          if (!onSavePersonalAssignments) {
            throw new Error(t('personalMap.saveUnavailable'));
          }
          const version = assignmentVersionsRef.current[stage];
          const assignments = [...assignmentSetsRef.current[stage]].flatMap(([regionId, allianceId]) =>
            allianceId ? [{ regionId, allianceId }] : []);
          await saveQueueRef.current.enqueue(() => onSavePersonalAssignments(stage, assignments));
          if (assignmentVersionsRef.current[stage] === version) {
            dirtyStagesRef.current.delete(stage);
          }
          setDirtyStages(new Set(dirtyStagesRef.current));
        }
        if (localOnly) {
          if (!onSaveLocalDraft) throw new Error(t('personalMap.saveUnavailable'));
          await onSaveLocalDraft();
          localDraftDirtyRef.current = false;
        }
        if (isAutoSave) await keepAutoSaveIndicatorVisible(startedAt);
        if (dirtyStagesRef.current.size === 0 && !(localOnly && localDraftDirtyRef.current)) {
          showSaveResult('saved');
        } else {
          setMapSaveState('idle');
          setIsAutoSaving(false);
        }
      } catch {
        const message = t('pages.leadership.map.savedMapSaveFailed');
        setMapSaveError(message);
        toast.error(t('personalMap.autoSaveFailed'));
        if (isAutoSave) await keepAutoSaveIndicatorVisible(startedAt);
        showSaveResult('error');
      }
    })();

    savePromiseRef.current = task;
    try {
      await task;
    } finally {
      if (savePromiseRef.current === task) savePromiseRef.current = null;
    }
  }, [isPersonalMap, localOnly, onSaveLocalDraft, onSavePersonalAssignments, showSaveResult, t]);

  useEffect(() => {
    if (!isPersonalMap) return;
    const intervalId = window.setInterval(() => {
      if (dirtyStagesRef.current.size > 0 || (localOnly && localDraftDirtyRef.current)) {
        void saveDirtyPersonalAssignments(true);
      }
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [isPersonalMap, localOnly, saveDirtyPersonalAssignments]);

  useEffect(() => {
    if (dirtyStages.size === 0 && !(localOnly && localDraftDirty)) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [dirtyStages, localDraftDirty, localOnly]);

  useEffect(() => {
    if (localOnly && localDraftDirty) setMapSaveState('idle');
  }, [localDraftDirty, localOnly]);

  useEffect(() => {
    if (!personalMap) return;
    const alliances = personalMap.alliances.map(({ id, color }) => ({ id, color }));
    setData((current) => {
      if (
        current.alliances.length === alliances.length
        && current.alliances.every((alliance, index) =>
          alliance.id === alliances[index]?.id && alliance.color === alliances[index]?.color)
      ) {
        return current;
      }
      return { ...current, alliances };
    });
  }, [personalMap?.alliances]);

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
    let tutorialRegionId: string | null = null;
    if (!isExport && tutorialHighlightAssignmentRegion) {
      const screenCenter = { x: bounds.width / 2, y: bounds.height / 2 };
      let closestDistance = Number.POSITIVE_INFINITY;
      for (const region of data.regions) {
        if (region.visible === false || region.points.length === 0) continue;
        const screenPoints = region.points.map((point) => ({
          x: view.offsetX + point.x * view.scale,
          y: view.offsetY + point.y * view.scale,
        }));
        const left = Math.min(...screenPoints.map(({ x }) => x));
        const right = Math.max(...screenPoints.map(({ x }) => x));
        const top = Math.min(...screenPoints.map(({ y }) => y));
        const bottom = Math.max(...screenPoints.map(({ y }) => y));
        if (right < 0 || bottom < 0 || left > bounds.width || top > bounds.height) continue;
        const centerX = (left + right) / 2;
        const centerY = (top + bottom) / 2;
        const distance = (centerX - screenCenter.x) ** 2 + (centerY - screenCenter.y) ** 2;
        if (distance < closestDistance) {
          closestDistance = distance;
          tutorialRegionId = region.id;
        }
      }
    }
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
      const isUnassignedLevelHighlighted = (mapMode === 'both'
        ? isUnassignedInBothStages(region.id, assignmentSets.initial, assignmentSets.final)
        : allianceTag === null) &&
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
        } else if (!initialColor) {
          ctx.fillStyle = '#6f829020';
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
        if (isUnassignedLevelHighlighted) {
          ctx.save();
          ctx.beginPath();
          region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
          ctx.closePath();
          ctx.fillStyle = '#00aeff';
          ctx.globalAlpha = allianceGlowPulse * 0.22;
          ctx.fill();
          ctx.globalAlpha = allianceGlowPulse;
          ctx.strokeStyle = isSelected ? '#7dd3fc' : '#ffffff';
          ctx.lineWidth = 5 / view.scale;
          ctx.shadowColor = '#00aaff';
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
      if (tutorialRegionId === region.id) {
        ctx.save();
        ctx.fillStyle = 'rgba(255, 230, 109, 0.2)';
        ctx.fill();
        ctx.strokeStyle = '#ffe66d';
        ctx.lineWidth = 4 / view.scale;
        ctx.shadowColor = '#ffe66d';
        ctx.shadowBlur = 12 / view.scale;
        ctx.stroke();
        ctx.restore();
      }
    }

    const allianceTagFontSize = window.matchMedia('(max-width: 680px)').matches ? 9 : 12;
    for (const city of data.cities) {
      const region = getCityRegion(city.regionId, city.id, data.regions, data.cities);
      let allianceTagLabel: string | undefined;
      if (region && city.level !== undefined) {
        const initialTag = getPersonalMapAllianceTag(
          assignmentSets.initial.get(region.id) ?? null,
          personalMap?.alliances ?? [],
        );
        const finalTag = getPersonalMapAllianceTag(
          assignmentSets.final.get(region.id) ?? null,
          personalMap?.alliances ?? [],
        );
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
  }, [assignmentSets, data, getAllianceColor, getView, highlightedUnassignedLevel, hover, mapMode, personalMap?.alliances, selection, t, tutorialHighlightAssignmentRegion, viewingAllianceTag, zoom]);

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
    if (
      (!viewingAllianceTag && highlightedUnassignedLevel === null)
      || window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) return;
    let frameId = 0;
    const animate = () => {
      redraw();
      frameId = window.requestAnimationFrame(animate);
    };
    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, [highlightedUnassignedLevel, redraw, viewingAllianceTag]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      setPan((current) => constrainPan(current, zoom));
      redraw();
    });
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [constrainPan, redraw, zoom]);

  useEffect(() => {
    if (!mapAssignmentsLoaded || !mapAssignmentsData || mapAssignmentsLoadedRef.current) return;
    mapAssignmentsLoadedRef.current = true;
    const nextSets = {
      initial: new Map(mapAssignmentsData.initialAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
      final: new Map(mapAssignmentsData.finalAssignments.map(({ regionId, allianceTag }) => [regionId, allianceTag])),
    };
    assignmentSetsRef.current = nextSets;
    setAssignmentSets(nextSets);
  }, [mapAssignmentsData, mapAssignmentsLoaded]);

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

  useEffect(() => {
    if (!isMobileSidebarOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsMobileSidebarOpen(false);
    };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [isMobileSidebarOpen]);

  const openAssignmentAt = (clientX: number, clientY: number) => {
    const mapPoint = screenToMap(clientX, clientY);
    const region = hitTest(mapPoint);
    setSelection(region);
    if (region && mapAssignmentsLoaded && stageRef.current) {
      const bounds = stageRef.current.getBoundingClientRect();
      const popupWidth = Math.min(256, bounds.width - 16);
      const popupHeight = Math.min(360, bounds.height - 16);
      setAssignmentPopup({
        regionId: region.id,
        mapPoint,
        x: Math.max(8, Math.min(clientX - bounds.left + 12, bounds.width - popupWidth - 8)),
        y: Math.max(8, Math.min(clientY - bounds.top + 12, bounds.height - popupHeight - 8)),
      });
    } else {
      setAssignmentPopup(null);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pointerStartPositionsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (activePointersRef.current.size >= 2) {
      if (activePointersRef.current.size === 2) {
        const [first, second] = [...activePointersRef.current.values()];
        const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        pinchRef.current = {
          startDistance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
          startZoom: zoomRef.current,
          anchorMapPoint: screenToMap(midpoint.x, midpoint.y),
        };
        pinchGestureRef.current = true;
        if (!readOnly) {
          setAssignmentPopup(null);
          setSelection(null);
        }
      }
      setDrag(null);
    } else {
      if (!readOnly && event.pointerType !== 'touch') {
        openAssignmentAt(event.clientX, event.clientY);
      }
      setDrag({ startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y });
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);

    if (activePointersRef.current.has(event.pointerId)) {
      activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const points = [...activePointersRef.current.values()];
      const pinch = pinchRef.current;
      if (pinchGestureRef.current && points.length >= 2 && pinch) {
        const [first, second] = points;
        const distance = Math.hypot(second.x - first.x, second.y - first.y);
        const midpoint = { x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 };
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const nextView = calculatePinchMapView({
          startZoom: pinch.startZoom,
          startDistance: pinch.startDistance,
          distance,
          anchorMapPoint: pinch.anchorMapPoint,
          midpointX: midpoint.x - rect.left,
          midpointY: midpoint.y - rect.top,
          viewportWidth: rect.width,
          viewportHeight: rect.height,
          mapWidth: data.mapWidth,
          mapHeight: data.mapHeight,
          minZoom: MIN_MAP_ZOOM,
          maxZoom: MAX_MAP_ZOOM,
        });
        zoomRef.current = nextView.zoom;
        setZoom(nextView.zoom);
        setPan(constrainPan(nextView.pan, nextView.zoom));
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
    const pointerStart = pointerStartPositionsRef.current.get(event.pointerId);
    const wasPinch = pinchGestureRef.current;
    const isTap = pointerStart
      && Math.hypot(event.clientX - pointerStart.x, event.clientY - pointerStart.y) <= 5
      && (event.pointerType === 'touch' || event.button === 0);
    if (isTap && !wasPinch) {
      if (readOnly) {
        setSelection(hitTest(screenToMap(event.clientX, event.clientY)));
      } else if (event.pointerType === 'touch') {
        openAssignmentAt(event.clientX, event.clientY);
      }
    }
    pointerStartPositionsRef.current.delete(event.pointerId);
    activePointersRef.current.delete(event.pointerId);
    pinchRef.current = null;
    const remainingPointer = activePointersRef.current.values().next().value as Point | undefined;
    if (!remainingPointer) pinchGestureRef.current = false;
    setDrag(remainingPointer
      ? { startX: remainingPointer.x, startY: remainingPointer.y, panX: pan.x, panY: pan.y }
      : null);
  };

  const handlePointerCancel = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    pointerStartPositionsRef.current.delete(event.pointerId);
    activePointersRef.current.delete(event.pointerId);
    pinchRef.current = null;
    const remainingPointer = activePointersRef.current.values().next().value as Point | undefined;
    if (!remainingPointer) pinchGestureRef.current = false;
    setDrag(remainingPointer
      ? { startX: remainingPointer.x, startY: remainingPointer.y, panX: pan.x, panY: pan.y }
      : null);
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
    ? allianceData?.find((alliance) => alliance.tag === selectedRegion.allianceId)
    : undefined;
  const selectedRegionName = selectedRegionCity && selectedRegionLevel !== undefined
    ? t('pages.leadership.map.levelCity', {
      level: selectedRegionLevel,
      city: selectedRegionCity.name,
    })
    : selectedRegionCity?.name ?? (selectedRegion ? regionDisplayName(selectedRegion.name, t) : '');
  const currentAllianceName = selectedRegion?.allianceId === null
    ? t('pages.leadership.map.unassigned')
    : isPersonalMap
      ? selectedAlliance?.name ?? t('pages.leadership.map.unassigned')
      : `${selectedRegion?.allianceId} ${selectedAlliance?.name ?? selectedRegion?.allianceId}`;
  const viewingAlliance = viewingAllianceTag
    ? allianceData?.find((alliance) => alliance.tag === viewingAllianceTag)
    : undefined;
  const viewingAllianceLabel = viewingAlliance
    ? isPersonalMap ? viewingAlliance.name : `${viewingAlliance.tag} ${viewingAlliance.name}`
    : isPersonalMap ? '' : viewingAllianceTag;
  const viewingAllianceStage = getAllianceDetailsAssignmentStage(mapMode);
  const getAssignmentDisplayName = (allianceId: string | null) => {
    if (!allianceId) return t('pages.leadership.map.unassigned');
    const alliance = allianceData?.find((item) => item.tag === allianceId);
    if (isPersonalMap) return alliance?.name ?? t('pages.leadership.map.unassigned');
    return alliance ? `${alliance.tag} ${alliance.name}` : allianceId;
  };
  const viewingAllianceRegions = viewingAllianceTag
    ? data.regions
      .filter((region) => assignmentSets[viewingAllianceStage].get(region.id) === viewingAllianceTag)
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
  const viewingAllianceRegionDetails = viewingAllianceRegions.map((region) => {
    const primaryCity = getRegionPrimaryCity(region, data.cities);
    const level = getRegionLevel(region, data.cities);
    const cityLabel = level !== undefined && primaryCity
      ? t('pages.leadership.map.levelCity', { level, city: primaryCity.name })
      : null;
    const buff = level === undefined ? undefined : CITY_CAPTURE_BUFFS[level];
    return {
      id: region.id,
      label: cityLabel ?? regionDisplayName(region.name, t),
      buff: buff
        ? t(`pages.leadership.map.captureBuffs.${buff.type}`, { percent: buff.percent })
        : undefined,
    };
  });
  const selectViewingAlliance = (tag: string) => {
    setViewingAllianceTag((currentTag) => currentTag === tag ? null : tag);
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
  const legendGroups = groupRegionsByAlliance(legendRegions, allianceData ?? []);
  useEffect(() => {
    if (hasInitializedViewingAlliance.current) return;
    const firstAlliance = legendGroups[0];
    if (!firstAlliance) return;

    hasInitializedViewingAlliance.current = true;
    const requestedLegend = new URLSearchParams(window.location.search).get(MAP_LEGEND_QUERY_PARAM);
    const requestedAlliance = requestedLegend
      ? legendGroups.find((group) => {
        const allianceKey = group.tag ?? group.id;
        return allianceKey === requestedLegend || (
          isPersonalMap &&
          getPersonalMapAllianceTag(allianceKey, personalMap?.alliances ?? []) === requestedLegend
        );
      })
      : undefined;
    if (requestedAlliance) {
      setViewingAllianceTag(requestedAlliance.tag ?? requestedAlliance.id);
    } else {
      setViewingAllianceTag(firstAlliance.tag ?? firstAlliance.id);
    }
  }, [isPersonalMap, legendGroups, personalMap?.alliances]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set(MAP_MODE_QUERY_PARAM, mapMode);
    const legendQueryValue = isPersonalMap
      ? personalMap?.alliances.find((alliance) => alliance.id === viewingAllianceTag)?.tag
      : viewingAllianceTag;
    if (legendQueryValue) {
      url.searchParams.set(MAP_LEGEND_QUERY_PARAM, legendQueryValue);
    } else {
      url.searchParams.delete(MAP_LEGEND_QUERY_PARAM);
    }
    window.history.replaceState(window.history.state, '', url);
  }, [isPersonalMap, mapMode, personalMap?.alliances, viewingAllianceTag]);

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
    const stage = activeAssignmentStage;
    const nextAssignments = new Map(assignmentSetsRef.current[stage]);
    nextAssignments.set(regionId, allianceId);
    const nextSets = { ...assignmentSetsRef.current, [stage]: nextAssignments };
    assignmentSetsRef.current = nextSets;
    setAssignmentSets(nextSets);
    if (allianceId && !data.alliances.some((alliance) => alliance.id === allianceId)) {
      setData((current) => ({
        ...current,
        alliances: [...current.alliances, { id: allianceId, color: getAllianceColor(allianceId) }],
      }));
    }
    if (isPersonalMap) {
      dirtyStagesRef.current.add(stage);
      assignmentVersionsRef.current[stage] += 1;
      setDirtyStages(new Set(dirtyStagesRef.current));
      setMapSaveState('idle');
      setMapSaveError(null);
      if (localOnly) {
        localDraftDirtyRef.current = true;
        onLocalDraftChange?.();
        if (onSavePersonalAssignments) {
          const assignments = [...nextAssignments].flatMap(([assignedRegionId, assignedAllianceId]) =>
            assignedAllianceId ? [{ regionId: assignedRegionId, allianceId: assignedAllianceId }] : []);
          void onSavePersonalAssignments(stage, assignments).catch(() => {
            setMapSaveError(t('pages.leadership.map.savedMapSaveFailed'));
            showSaveResult('error');
            toast.error(t('personalMap.autoSaveFailed'));
          });
        }
      }
    } else {
      persistAssignments(stage, data.regions.map((region) => ({
        regionId: region.id,
        allianceTag: nextAssignments.get(region.id) ?? null,
      })));
    }
    dismissAssignment();
  };

  const saveAlliance = async () => {
    if (!allianceDialog) return;
    const tag = normalizePersonalAllianceTag(allianceDialog.tag);
    const name = normalizePersonalAllianceName(allianceDialog.name);
    const allianceInput = {
      tag,
      name,
      color: allianceDialog.color.toUpperCase(),
    };
    const validationError = validatePersonalAllianceDrafts([{
      ...allianceInput,
      name,
    }]);
    const duplicateName = allianceInput.name.length > 0 && personalMap?.alliances.some((alliance) =>
      alliance.id !== allianceDialog.allianceId
      && normalizePersonalAllianceName(alliance.name).toLowerCase()
        === allianceInput.name.toLowerCase());
    const duplicateTag = personalMap?.alliances.some((alliance) =>
      alliance.id !== allianceDialog.allianceId
      && normalizePersonalAllianceTag(alliance.tag) === allianceInput.tag);
    if (validationError || duplicateName || duplicateTag) {
      setAllianceDialogError(t(`personalMap.validation.${duplicateTag ? 'duplicate_tag' : duplicateName ? 'duplicate_name' : validationError}`));
      return;
    }
    setAllianceDialogBusy(true);
    setAllianceDialogError(null);
    try {
      if (allianceDialog.allianceId) {
        if (!onUpdatePersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
        await onUpdatePersonalAlliance(allianceDialog.allianceId, allianceInput);
      } else {
        if (!onAddPersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
        await onAddPersonalAlliance(allianceInput);
      }
      if (localOnly) localDraftDirtyRef.current = true;
      setAllianceDialog(null);
      setAllianceActionError(null);
    } catch (error) {
      setAllianceDialogError(error instanceof Error ? error.message : t('personalMap.allianceSaveFailed'));
    } finally {
      setAllianceDialogBusy(false);
    }
  };

  const assignedRegionCount = allianceDialog?.allianceId
    ? new Set(
      (['initial', 'final'] as const).flatMap((stage) =>
        [...assignmentSets[stage]]
          .filter(([, allianceId]) => allianceId === allianceDialog.allianceId)
          .map(([regionId]) => regionId)),
    ).size
    : 0;

  const deleteAlliance = async () => {
    const allianceId = allianceDialog?.allianceId;
    if (!allianceId) return;
    setAllianceDialogBusy(true);
    setAllianceDialogError(null);
    try {
      if (!onDeletePersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
      const clearAssignedAlliance = (markDirty: boolean) => {
        const nextSets = { ...assignmentSetsRef.current };
        let assignmentsChanged = false;
        for (const stage of ['initial', 'final'] as const) {
          const assignments = new Map(nextSets[stage]);
          let stageChanged = false;
          for (const [regionId, assignedAllianceId] of assignments) {
            if (assignedAllianceId === allianceId) {
              assignments.set(regionId, null);
              stageChanged = true;
            }
          }
          if (stageChanged) {
            nextSets[stage] = assignments;
            if (markDirty) dirtyStagesRef.current.add(stage);
            assignmentVersionsRef.current[stage] += 1;
            assignmentsChanged = true;
          }
        }
        if (assignmentsChanged) {
          assignmentSetsRef.current = nextSets;
          setAssignmentSets(nextSets);
          if (markDirty) setDirtyStages(new Set(dirtyStagesRef.current));
        }
        return assignmentsChanged;
      };

      if (localOnly) {
        if (clearAssignedAlliance(true)) {
          localDraftDirtyRef.current = true;
          onLocalDraftChange?.();
          await saveDirtyPersonalAssignments();
          if (dirtyStagesRef.current.size > 0 || localDraftDirtyRef.current) {
            throw new Error(t('personalMap.deleteAllianceUnassignFailed'));
          }
        }
      }
      // The server deletion also removes assignments, so a separate save must not gate it.
      await onDeletePersonalAlliance(allianceId);
      if (localOnly) {
        localDraftDirtyRef.current = true;
      } else {
        clearAssignedAlliance(false);
      }
      if (viewingAllianceTag === allianceId) {
        setViewingAllianceTag(null);
        setIsAllianceDetailsOpen(false);
      }
      setIsAllianceDeleteConfirmationOpen(false);
      setAllianceDialog(null);
      setAllianceActionError(null);
    } catch (error) {
      setAllianceDialogError(error instanceof Error ? error.message : t('personalMap.allianceDeleteFailed'));
    } finally {
      setAllianceDialogBusy(false);
    }
  };

  const isSaving = mapSaveMutation.isPending || mapSaveState === 'saving';
  const saveActionHandlerRef = useRef<() => Promise<void>>(saveDirtyPersonalAssignments);
  saveActionHandlerRef.current = saveDirtyPersonalAssignments;
  const handleToolbarSave = useCallback(() => {
    if (
      !savePromiseRef.current
      && dirtyStagesRef.current.size === 0
      && !(localOnly && localDraftDirtyRef.current)
    ) {
      toast.info(t('personalMap.alreadySaved'));
      return;
    }
    void saveActionHandlerRef.current();
  }, [localOnly, t]);

  useEffect(() => {
    if (readOnly || !isPersonalMap) {
      onSaveActionChange?.(null);
      return;
    }
    onSaveActionChange?.({
      state: mapSaveState,
      autoSaving: isAutoSaving,
      save: handleToolbarSave,
    });
  }, [
    isPersonalMap,
    isAutoSaving,
    mapSaveState,
    onSaveActionChange,
    readOnly,
    handleToolbarSave,
  ]);
  useEffect(() => {
    return () => onSaveActionChange?.(null);
  }, [onSaveActionChange]);

  return (
    <div className={`map-editor${readOnly ? ' map-editor-readonly' : ''}`} data-testid="interactive-map-editor">
      <div className={`map-workspace${readOnly ? ' map-workspace-readonly' : ''}`}>
        {!readOnly && (
          <InteractiveMapSidebar
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            personalMaps={availablePersonalMaps}
            selectedMapId={selectedMapId ?? personalMap?.id ?? null}
            mapsLoading={mapsLoading}
            onMapChange={onMapChange}
            onCreateMap={onCreateMap}
            alliances={allianceData ?? []}
            isPersonalMap={isPersonalMap}
            allianceLimitReached={(personalMap?.alliances.length ?? 0) >= MAX_PERSONAL_MAP_ALLIANCES}
            viewingAllianceTag={viewingAllianceTag}
            allianceRegionCounts={new Map(legendGroups.map((group) => [
              group.tag ?? group.id,
              group.regions.length,
            ]))}
            isSaving={isSaving}
            isAllianceLoading={isAllianceLoading}
            isAllianceError={isAllianceError}
            hasAllianceData={Boolean(allianceData)}
            allianceActionError={allianceActionError}
            unassignedRegionsByLevel={unassignedRegionsByLevel}
            highlightedUnassignedLevel={highlightedUnassignedLevel}
            onSelectAlliance={(tag) => {
              selectViewingAlliance(tag);
              setIsMobileSidebarOpen(false);
            }}
            onAddAlliance={openAddAllianceDialog}
            onImportAlliances={
              isPersonalMap
              && personalMap?.id
              && onAddPersonalAlliance
              && availablePersonalMaps.length > 1
                ? () => {
                  setIsMobileSidebarOpen(false);
                  setAllianceImportDialogOpen(true);
                }
                : undefined
            }
            onEditAlliance={(alliance) => {
              setAllianceDialogError(null);
              const personalAlliance = personalMap?.alliances.find((item) => item.id === alliance.tag);
              setAllianceDialog({
                allianceId: alliance.tag,
                tag: personalAlliance?.tag ?? alliance.tag,
                name: personalAlliance?.name
                  ?? (alliance.name.includes(' · ') ? alliance.name.replace(/^[^·]+·\s*/, '') : ''),
                color: alliance.color,
              });
            }}
            onToggleUnassignedLevel={(level) => {
              setHighlightedUnassignedLevel((current) => current === level ? null : level);
              setIsMobileSidebarOpen(false);
            }}
            onRetryAlliances={() => { void alliancesQuery.refetch(); }}
          />
        )}

        <div className="map-canvas-stage" ref={stageRef} data-tour="map-canvas">
          {!readOnly && (
            <>
              {isMobileSidebarOpen && (
                <button
                  type="button"
                  className="map-mobile-sidebar-backdrop"
                  aria-label={t('common.actions.close')}
                  onClick={() => setIsMobileSidebarOpen(false)}
                />
              )}
              <button
                ref={mobileSidebarTriggerRef}
                type="button"
                className="map-mobile-sidebar-trigger"
                data-tour="sidebar-toggle"
                aria-controls="map-sidebar"
                aria-expanded={isMobileSidebarOpen}
                onClick={() => setIsMobileSidebarOpen((open) => !open)}
              >
                <Menu size={16} aria-hidden="true" />
                {t('pages.leadership.map.alliances')}
              </button>
            </>
          )}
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
          <InteractiveMapViewControls
            mapMode={mapMode}
            zoom={zoom}
            minZoom={MIN_MAP_ZOOM}
            maxZoom={MAX_MAP_ZOOM}
            zoomSliderId={zoomSliderId}
            isZoomSliderOpen={isZoomSliderOpen}
            onMapModeChange={(mode) => {
              setMapMode(mode);
              setAssignmentPopup(null);
            }}
            onZoomSliderChange={handleZoomSliderChange}
            onOpenZoomSlider={openZoomSlider}
            onZoomButtonClick={handleZoomButtonClick}
            onStartZoomButtonHold={startZoomButtonHold}
            onClearZoomHold={clearZoomHoldTimers}
            onCancelZoomHold={() => {
              clearZoomHoldTimers();
              zoomButtonDidRepeatRef.current = false;
            }}
          />
          {readOnly && (
            <aside ref={legendRef} className="map-public-legend" aria-label={t('pages.leadership.map.alliances')}>
              {isAllianceLoading && (
                <p className="map-assignment-message">{t('common.status.loadingEllipsis')}</p>
              )}
              {isAllianceError && !allianceData && (
                <div className="map-assignment-message map-assignment-error">
                  <p>{t('components.dashboard.alliancesFailed')}</p>
                  <button type="button" onClick={() => { void alliancesQuery.refetch(); }}>
                    {t('common.actions.retry')}
                  </button>
                </div>
              )}
              {legendGroups.map((group) => {
                const allianceKey = group.tag ?? group.id;
                const displayedTag = isPersonalMap
                  ? getPersonalMapAllianceTag(allianceKey, personalMap?.alliances ?? []) ?? allianceKey
                  : allianceKey;
                return (
                  <button
                    type="button"
                    className={`map-public-legend-alliance${viewingAllianceTag === allianceKey ? ' selected' : ''}`}
                    key={group.id}
                    aria-label={`${displayedTag}, ${t('pages.leadership.map.regionCount', { count: group.regions.length })}`}
                    aria-pressed={viewingAllianceTag === allianceKey}
                    onClick={() => selectViewingAlliance(allianceKey)}
                  >
                    <span className="map-color-dot" style={{ background: group.color }} aria-hidden="true" />
                    <span className="map-public-legend-tag">{displayedTag}</span>
                    <span className="map-region-count">{group.regions.length}</span>
                  </button>
                );
              })}
            </aside>
          )}
          {readOnly && selectedRegion && (
            <SelectedRegionPanel
              regionName={selectedRegionName}
              city={selectedRegionCity}
              viewingAllianceTag={viewingAllianceTag}
              mapMode={mapMode}
              initialAllianceName={getAssignmentDisplayName(initialSelectedAllianceTag)}
              finalAllianceName={getAssignmentDisplayName(finalSelectedAllianceTag)}
              currentAllianceName={currentAllianceName}
              onClose={() => setSelection(null)}
            />
          )}
          {viewingAlliance && (
            <AllianceSummaryPanel
              tag={viewingAllianceTag}
              label={viewingAllianceLabel ?? ''}
              color={viewingAlliance.color}
              isMobile={isMobile}
              expanded={isAllianceSummaryExpanded}
              contentId={allianceSummaryContentId}
              levels={viewingAllianceLevels}
              regionCount={viewingAllianceRegions.length}
              onToggleExpanded={() => setIsAllianceSummaryExpanded((expanded) => !expanded)}
              onOpenDetails={() => setIsAllianceDetailsOpen(true)}
              onClose={() => {
                setViewingAllianceTag(null);
                setIsAllianceDetailsOpen(false);
                setIsAllianceSummaryExpanded(false);
              }}
            />
          )}
          {mapAssignmentsLoading && (
            <div className="map-data-notice" role="status">
              {t('pages.leadership.map.loadingSavedMap')}
            </div>
          )}
          {mapAssignmentsError && (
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
            <InteractiveMapAssignmentPopup
              position={assignmentPopup}
              region={popupRegion}
              regionLabel={`${popupRegion.level !== undefined ? `${popupRegion.level} ` : ''}${regionDisplayName(popupRegion.name, t)}`}
              allianceId={popupRegionAlliance}
              alliances={allianceData ?? []}
              isAllianceLoading={isAllianceLoading}
              isAllianceError={isAllianceError}
              hasAllianceData={Boolean(allianceData)}
              mapMode={mapMode}
              assignmentStage={assignmentStage}
              isSaving={isSaving}
              isPersonalMap={isPersonalMap}
              onStageChange={setAssignmentStage}
              onAssign={assignAlliance}
              onDismiss={dismissAssignment}
              onRetryAlliances={() => { void alliancesQuery.refetch(); }}
            />
          )}
          {!readOnly && mapSaveState !== 'idle' && !(localOnly && mapSaveState === 'saved') && (
            <div className={`map-persistence-status map-persistence-${mapSaveState}`} aria-live="polite">
              {mapSaveState === 'saving' && t('pages.leadership.map.savingMap')}
              {mapSaveState === 'saved' && t('pages.leadership.map.mapSaved')}
              {mapSaveState === 'error' && (
                <>
                  <span title={mapSaveError ?? undefined}>{t('pages.leadership.map.savedMapSaveFailed')}</span>
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => {
                      if (isPersonalMap) void saveDirtyPersonalAssignments();
                      else persistAssignments(activeAssignmentStage, data.regions.map((region) => ({
                        regionId: region.id,
                        allianceTag: assignmentSets[activeAssignmentStage].get(region.id) ?? null,
                      })));
                    }}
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
      <InteractiveMapAllianceDialog
        open={Boolean(allianceDialog)}
        isEditing={Boolean(allianceDialog?.allianceId)}
        tag={allianceDialog?.tag ?? ''}
        name={allianceDialog?.name ?? ''}
        color={allianceDialog?.color ?? '#718096'}
        existingColors={personalMap?.alliances
          .filter((alliance) => alliance.id !== allianceDialog?.allianceId)
          .map((alliance) => alliance.color) ?? []}
        error={allianceDialogError}
        busy={allianceDialogBusy}
        onDelete={() => {
          setAllianceDialogError(null);
          setIsAllianceDeleteConfirmationOpen(true);
        }}
        onTagChange={(tag) => {
          if (allianceDialog) setAllianceDialog({ ...allianceDialog, tag });
        }}
        onOpenChange={(open) => {
          if (!open && !allianceDialogBusy) {
            setAllianceDialog(null);
            setAllianceDialogError(null);
          }
        }}
        onNameChange={(name) => {
          if (allianceDialog) setAllianceDialog({ ...allianceDialog, name });
          setAllianceDialogError(null);
        }}
        onColorChange={(color) => {
          if (allianceDialog) setAllianceDialog({ ...allianceDialog, color });
          setAllianceDialogError(null);
        }}
        onSave={() => { void saveAlliance(); }}
        tutorialWalkthrough={tutorialAddAllianceGuide && allianceDialog?.allianceId === null}
      />
      <PersonalMapAllianceImportDialog
        open={allianceImportDialogOpen}
        onOpenChange={setAllianceImportDialogOpen}
        personalMaps={availablePersonalMaps}
        currentMapId={personalMap?.id ?? null}
        currentAlliances={personalMap?.alliances ?? []}
        onImportAlliance={async (alliance) => {
          if (!onAddPersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
          await onAddPersonalAlliance(alliance);
        }}
      />
      <InteractiveMapAllianceDeleteConfirmation
        open={isAllianceDeleteConfirmationOpen}
        allianceName={allianceDialog?.name ?? ''}
        assignedRegionCount={assignedRegionCount}
        error={allianceDialogError}
        busy={allianceDialogBusy}
        onOpenChange={(open) => {
          if (!allianceDialogBusy) {
            setIsAllianceDeleteConfirmationOpen(open);
            if (!open) setAllianceDialogError(null);
          }
        }}
        onConfirm={() => { void deleteAlliance(); }}
      />
      <InteractiveMapAllianceDetailsDialog
        open={isAllianceDetailsOpen && Boolean(viewingAllianceTag)}
        title={viewingAllianceLabel ?? ''}
        stage={viewingAllianceStage}
        regions={viewingAllianceRegionDetails}
        buffTotals={viewingAllianceBuffTotalEntries.map(([type, percent]) => ({ type, percent }))}
        onOpenChange={setIsAllianceDetailsOpen}
      />
    </div>
  );
}
