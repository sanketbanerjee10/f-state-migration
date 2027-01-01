import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Map as MapIcon } from 'lucide-react';
import { toast } from 'sonner';
import {
  createInitialMap,
  isCanyonStructureType,
  CANYON_ENERGY_TOWER_HEIGHT,
  CANYON_MAP_ELEVATION_DEGREES,
  type City,
  type MapExport,
  type Point,
  type Region,
} from '@/lib/interactiveMapData';
import { useCachedActiveAlliances } from '@/lib/activeAlliancesCache';
import { useIsMobile } from '@/hooks/use-mobile';
import {
  PLAYBACK_ZOOM_DURATION_MS,
  useMapModePlayback,
} from '@/hooks/use-map-mode-playback';
import { getStageModeQueryValue, useStageView } from '@/hooks/use-stage-view';
import type { MapImageLegendEntry } from '@/components/MapImageDownloadButton';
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
  assignmentsToMap,
  type MapAssignmentStage,
  type MapViewMode,
  type RegionAllianceAssignment,
} from '@/lib/mapAssignments';
import { calculatePinchMapView, constrainMapPan, isMapPointerTap } from '@/lib/mapViewport';
import { MAX_MAP_ZOOM, MIN_MAP_ZOOM } from '@/lib/mapConstants';
import {
  getCanyonBossEventMode,
  isEnergyStationActive,
  isCanyonStructureVisible,
  isMilitaryCenterShieldVisible,
  type CanyonBossEventMode,
} from '@/lib/canyonStructureVisibility';
import { InteractiveMapSidebar } from './InteractiveMapSidebar';
import { InteractiveMapZoomControls } from './InteractiveMapZoomControls';
import { MapStageControl } from './MapStageControl';
import { PersonalMapModeEditorDialog } from './PersonalMapModeEditorDialog';
import {
  AllianceSummaryPanel,
  SelectedRegionPanel,
  type StructureObjectiveKey,
} from './InteractiveMapRegionPanels';
import {
  InteractiveMapAllianceDialog,
  InteractiveMapAllianceDeleteConfirmation,
  InteractiveMapAllianceDetailsDialog,
} from './InteractiveMapAllianceDialogs';
import {
  InteractiveMapBulkPlayersDialog,
  InteractiveMapPlayerDialog,
} from './InteractiveMapPlayerDialogs';
import { PersonalMapAllianceImportDialog } from './PersonalMapAllianceImportDialog';
import { InteractiveMapAssignmentPopup } from './InteractiveMapAssignmentPopup';
import type {
  MapStructureView,
  ThreeMapStructuresHandle,
} from './ThreeMapStructuresLayer';
import type {
  PersonalMapAlliance,
  PersonalMapAllianceInput,
  PersonalMapAssignment,
  PersonalMapData,
  PersonalMapMode,
  PersonalMapModePatternId,
  PersonalMapSummary,
} from '@/lib/personalMapApi';
import {
  DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN,
  DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN,
} from '@/lib/personalMapApi';
import {
  getAllianceGroupBoundarySegments,
  getAllianceGroupLabelCenter,
  getConcentricRegionBand,
  getRegionAdjacencies,
  groupAdjacentAllianceRegions,
} from '@/lib/mapRegionLabels';
import { drawCurvedAllianceLabel } from '@/lib/curvedAllianceLabel';
import { sortModes, type MapStageMode } from '@/lib/mapStageLogic';
import { SerializedSaveQueue } from '@/lib/serializedSaveQueue';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  MAX_PERSONAL_MAP_PLAYERS,
  normalizePersonalAllianceName,
  normalizePersonalAllianceTag,
  validatePersonalAllianceDrafts,
} from '@/lib/personalMapValidation';
import { getPersonalMapAllianceTag } from '@/lib/personalMapApi';
import { deletePlayerImage, readPlayerImage, savePlayerImage } from '@/lib/playerImageStore';
import {
  getPlayerHqDisplayPosition,
  PLAYER_HQ_HIGHLIGHT_DURATION_MS,
  PLAYER_HQ_POSITION_TRANSITION_DURATION_MS,
  PLAYER_AVATAR_RIGHT_OFFSET,
  PLAYER_AVATAR_SIZE,
  type PlayerHqPositionTransition,
} from '@/lib/playerStructureLayout';
import {
  getAssignableMapRegions,
  getCentralStructureAssignmentTargets,
  getStructureAssignmentLabel,
  getStructureAwareRegionSelection,
  getCanyonStructureAssignmentTargets,
  shouldShowStructureNameLabel,
  toggleStructureAllianceAssignment,
  getVolcanoStructureAssignmentTargets,
  isPointInStructureTarget,
} from '@/lib/mapStructureTargets';

type Selection = { id: string } | null;
type DragState = { startX: number; startY: number; panX: number; panY: number } | null;
type AssignmentPopup = {
  regionId: string;
  x: number;
  y: number;
  anchorX: number;
  anchorY: number;
  mapPoint: Point;
  pinned: boolean;
  manuallyPositioned: boolean;
} | null;
type AssignmentPaintAnimation = {
  kind: 'first' | 'additional' | 'removal';
  fromTags: string[];
  progress: number;
};
type AssignmentAnimation = Omit<AssignmentPaintAnimation, 'progress'> & {
  startedAt: number;
};
type StageViewTransition = {
  fromAssignments: Map<string, string[]>;
  fromIsInitialStage: boolean;
  fromPatternId?: PersonalMapModePatternId;
  startedAt: number;
};
const ASSIGNMENT_ANIMATION_DURATION = 520;
const STAGE_TRANSITION_DURATION = 520;
const LOCAL_DRAFT_SAVE_INTERVAL_MS = 5_000;
const VOLCANO_MAP_BORDER_COLOR = '#4F94C7';
export type PersonalMapSaveState = 'idle' | 'saving' | 'saved' | 'error';

export interface PersonalMapToolbarSaveAction {
  state: PersonalMapSaveState;
  autoSaving: boolean;
  save: () => void;
}

export interface PersonalMapToolbarPlaybackAction {
  isPlaying: boolean;
  isPaused: boolean;
  isCompleted: boolean;
  playbackDurationMs: number;
  toggle: () => void;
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
const ThreeMapStructuresLayer = lazy(() =>
  import('./ThreeMapStructuresLayer').then((module) => ({
    default: module.ThreeMapStructuresLayer,
  })));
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

const FIXED_CANYON_BASE_CITY_IDS = new Set(['city-002', 'city-003']);

function canDragStructure(city: City): boolean {
  return city.type !== 'base'
    && city.type !== 'power-furnace'
    && city.type !== 'mutant-brute'
    && !FIXED_CANYON_BASE_CITY_IDS.has(city.id);
}

function getRegionPrimaryCity(region: Region, cities: City[]): City | undefined {
  return cities.find((city) =>
    city.id === region.cityId || (
      region.cityId == null &&
      city.regionId === region.id &&
      city.type !== 'trade-hub'
    ));
}

function getRegionLevel(region: Region, cities: City[]): number | undefined {
  return region.level ?? getRegionPrimaryCity(region, cities)?.level;
}

function getRegionCenter(region: Region): Point {
  if (!region.points.length) return { x: 0, y: 0 };
  const total = region.points.reduce(
    (center, point) => ({ x: center.x + point.x, y: center.y + point.y }),
    { x: 0, y: 0 },
  );
  return { x: total.x / region.points.length, y: total.y / region.points.length };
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

const CANYON_STRUCTURE_OBJECTIVE_KEYS: Partial<
  Record<City['type'], StructureObjectiveKey>
> = {
  'command-tent': 'militaryBase',
  'field-hospital': 'fieldHospital',
  'water-plant': 'waterRefinery',
  'power-furnace': 'energyCell',
};

const CANYON_BOSS_OBJECTIVE_KEYS: Record<CanyonBossEventMode, StructureObjectiveKey> = {
  minute5: 'canyonCaptainMinute5',
  minute15: 'canyonCaptainMinute15',
  minute25: 'canyonCaptainMinute25',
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
  allianceColor?: string,
): void {
  if (city.type === 'trade-hub') {
    drawTradeHubMarking(ctx, city, label, showLabel);
    return;
  }

  if (city.representation === 'circle') {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(city.x, city.y, city.width / 2, city.height / 2, 0, 0, Math.PI * 2);
    ctx.fillStyle = allianceColor ? `${allianceColor}66` : 'rgba(22, 78, 131, 0.28)';
    ctx.fill();
    ctx.strokeStyle = allianceColor ?? '#72B7D9';
    ctx.lineWidth = 2 / viewScale;
    ctx.stroke();
    if (showLabel) {
      ctx.font = '700 12px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#263747';
      ctx.lineWidth = 3 / viewScale;
      ctx.strokeText(label, city.x, city.y);
      ctx.fillText(label, city.x, city.y);
    }
    if (allianceTagLabel) {
      ctx.font = `700 ${allianceTagFontSize / viewScale}px Inter, Arial, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#263747';
      ctx.lineWidth = 2 / viewScale;
      ctx.strokeText(allianceTagLabel, city.x, city.y + city.height / 2 + 3 / viewScale);
      ctx.fillText(allianceTagLabel, city.x, city.y + city.height / 2 + 3 / viewScale);
    }
    ctx.restore();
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

function drawStructureLabel(
  ctx: CanvasRenderingContext2D,
  city: City,
  label: string,
  viewScale: number,
  fontSize: number,
  position: 'bottom' | 'top' | 'top-left',
  visualScale = 1,
  gap = 11,
  fixedPoint?: Point,
  devicePixelRatio = 1,
  labelOffsetX = 0,
): void {
  ctx.save();
  const screenCompensatedScale = viewScale * devicePixelRatio;
  ctx.font = `400 ${fontSize / screenCompensatedScale}px Inter, Arial, sans-serif`;
  ctx.textAlign = position === 'top-left' ? 'right' : 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#263747';
  ctx.lineWidth = 2.5 / screenCompensatedScale;
  const halfWidth = city.width * visualScale / 2;
  const halfHeight = city.height * visualScale / 2;
  const labelX = position === 'top-left'
    ? city.x - halfWidth + 28 / screenCompensatedScale
    : city.x + labelOffsetX;
  const topLabelOffset = position === 'top' ? 20 : 11;
  const labelY = position === 'bottom'
    ? city.y + halfHeight + gap / screenCompensatedScale
    : city.type === 'canyon-beacon'
      ? city.y
        - (CANYON_ENERGY_TOWER_HEIGHT * city.width
          * Math.cos((CANYON_MAP_ELEVATION_DEGREES * Math.PI) / 180)) / 100
        - 8 / screenCompensatedScale
      : city.y - halfHeight - topLabelOffset / screenCompensatedScale;
  const textX = fixedPoint?.x ?? labelX;
  const textY = fixedPoint?.y ?? labelY;
  if (fixedPoint?.z) {
    ctx.translate(textX, textY);
    ctx.rotate(fixedPoint.z);
    ctx.translate(-textX, -textY);
  }
  if (fixedPoint) {
    const paddingX = 7 / screenCompensatedScale;
    const paddingY = 4 / screenCompensatedScale;
    const textWidth = ctx.measureText(label).width;
    const textHeight = fontSize / screenCompensatedScale * 1.25;
    ctx.beginPath();
    ctx.roundRect(
      textX - textWidth / 2 - paddingX,
      textY - textHeight / 2 - paddingY,
      textWidth + paddingX * 2,
      textHeight + paddingY * 2,
      5 / screenCompensatedScale,
    );
    ctx.fillStyle = 'rgba(12, 23, 36, 0.92)';
    ctx.fill();
    ctx.strokeStyle = '#263747';
    ctx.lineWidth = 1.5 / screenCompensatedScale;
    ctx.stroke();
  }
  ctx.strokeText(label, textX, textY);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, textX, textY);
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

function drawRegionAllianceSegments(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  allianceTags: string[],
  getColor: (tag: string) => string,
  scale: number,
  initialStage = false,
  animation?: AssignmentPaintAnimation,
  patternId?: PersonalMapModePatternId,
  transitionOpacity = 1,
): void {
  if ((!allianceTags.length && animation?.kind !== 'removal') || scale <= 0) return;

  const minX = Math.min(...points.map(({ x }) => x));
  const maxX = Math.max(...points.map(({ x }) => x));
  const minY = Math.min(...points.map(({ y }) => y));
  const maxY = Math.max(...points.map(({ y }) => y));
  const width = maxX - minX;
  const height = maxY - minY;
  if (width <= 0 || height <= 0) return;

  ctx.save();
  ctx.beginPath();
  points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
  ctx.closePath();
  ctx.clip();
  if (animation?.kind === 'first') {
    ctx.beginPath();
    ctx.rect(minX, minY, width * animation.progress, height);
    ctx.clip();
  }

  const orderedTags = [...allianceTags].sort((first, second) =>
    first < second ? -1 : first > second ? 1 : 0);
  const previousTags = animation && animation.kind !== 'first'
    ? [...animation.fromTags].sort((first, second) => first < second ? -1 : first > second ? 1 : 0)
    : [];
  orderedTags.forEach((tag, index) => {
    let segmentStart = index / orderedTags.length;
    let segmentEnd = (index + 1) / orderedTags.length;
    if (animation && animation.kind !== 'first') {
      const previousIndex = previousTags.indexOf(tag);
      const previousStart = previousIndex < 0
        ? (segmentStart + segmentEnd) / 2
        : previousIndex / previousTags.length;
      const previousEnd = previousIndex < 0
        ? previousStart
        : (previousIndex + 1) / previousTags.length;
      segmentStart = previousStart + (segmentStart - previousStart) * animation.progress;
      segmentEnd = previousEnd + (segmentEnd - previousEnd) * animation.progress;
    }
    const segmentX = minX + width * segmentStart;
    const segmentWidth = width * (segmentEnd - segmentStart);
    drawAllianceSegment(
      ctx,
      points,
      segmentX,
      minY,
      segmentWidth,
      height,
      scale,
      getColor(tag),
      initialStage,
      transitionOpacity,
      patternId,
    );
  });
  if (animation?.kind === 'removal') {
    previousTags.forEach((tag, index) => {
      if (orderedTags.includes(tag)) return;
      const collapsePoint = orderedTags.length
        ? orderedTags.filter((currentTag) => currentTag < tag).length / orderedTags.length
        : 0.5;
      const previousStart = index / previousTags.length;
      const previousEnd = (index + 1) / previousTags.length;
      const segmentStart = previousStart + (collapsePoint - previousStart) * animation.progress;
      const segmentEnd = previousEnd + (collapsePoint - previousEnd) * animation.progress;
      drawAllianceSegment(
        ctx,
        points,
        minX + width * segmentStart,
        minY,
        width * (segmentEnd - segmentStart),
        height,
        scale,
        getColor(tag),
        initialStage,
        (1 - animation.progress) * transitionOpacity,
        patternId,
      );
    });
  }
  ctx.restore();
}

function drawAllianceSegment(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  segmentX: number,
  minY: number,
  segmentWidth: number,
  height: number,
  scale: number,
  color: string,
  _initialStage: boolean,
  opacity = 1,
  patternId?: PersonalMapModePatternId,
): void {
  if (segmentWidth <= 0 || opacity <= 0) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(segmentX, minY, segmentWidth, height);
  ctx.clip();
  ctx.globalAlpha = opacity;
  ctx.fillStyle = color;
  ctx.fillRect(segmentX, minY, segmentWidth, height);
  if (patternId) {
    ctx.globalAlpha = opacity;
    drawRegionPattern(ctx, points, patternId, scale);
  }
  ctx.restore();
}

function drawRegionPattern(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  patternId: PersonalMapModePatternId,
  scale: number,
): void {
  const patternNumber = Number(patternId.slice(-2));
  if (patternNumber <= 1 || scale <= 0) return;
  const minX = Math.min(...points.map(({ x }) => x));
  const maxX = Math.max(...points.map(({ x }) => x));
  const minY = Math.min(...points.map(({ y }) => y));
  const maxY = Math.max(...points.map(({ y }) => y));
  const step = 9 / scale;
  const lineWidth = 1.2 / scale;

  ctx.save();
  ctx.beginPath();
  points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
  ctx.closePath();
  ctx.clip();
  ctx.strokeStyle = 'rgba(8, 18, 30, 0.62)';
  ctx.fillStyle = 'rgba(8, 18, 30, 0.62)';
  ctx.lineWidth = lineWidth;

  const drawHorizontal = (dashed = false) => {
    ctx.setLineDash(dashed ? [step * 0.55, step * 0.45] : []);
    for (let y = minY + step / 2; y < maxY; y += step) {
      ctx.beginPath();
      ctx.moveTo(minX, y);
      ctx.lineTo(maxX, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };
  const drawVertical = (dashed = false) => {
    ctx.setLineDash(dashed ? [step * 0.55, step * 0.45] : []);
    for (let x = minX + step / 2; x < maxX; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, minY);
      ctx.lineTo(x, maxY);
      ctx.stroke();
    }
    ctx.setLineDash([]);
  };
  const drawDiagonal = (reverse: boolean) => {
    for (let offset = -maxY + minX; offset < maxX - minY; offset += step) {
      ctx.beginPath();
      if (reverse) {
        ctx.moveTo(offset + minY, minY);
        ctx.lineTo(offset + maxY, maxY);
      } else {
        ctx.moveTo(offset + minY, maxY);
        ctx.lineTo(offset + maxY, minY);
      }
      ctx.stroke();
    }
  };

  if (patternNumber === 2) drawDiagonal(false);
  if (patternNumber === 3) drawHorizontal();
  if (patternNumber === 4) drawVertical();
  if (patternNumber === 5) {
    drawHorizontal();
    drawVertical();
  }
  if (patternNumber === 6) {
    const radius = 1.5 / scale;
    for (let y = minY + step / 2; y < maxY; y += step) {
      for (let x = minX + step / 2; x < maxX; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  if (patternNumber === 7) drawDiagonal(true);
  if (patternNumber === 8) {
    for (let y = minY; y < maxY; y += step) {
      for (let x = minX; x < maxX; x += step) {
        if ((Math.floor((x - minX) / step) + Math.floor((y - minY) / step)) % 2 === 0) {
          ctx.fillRect(x, y, step / 2, step / 2);
        }
      }
    }
  }
  if (patternNumber === 9) drawHorizontal(true);
  if (patternNumber === 10) drawVertical(true);
  ctx.restore();
}

export interface InteractiveMapEditorProps {
  readOnly?: boolean;
  defaultCompare?: boolean;
  canvasRef?: RefObject<HTMLCanvasElement | null>;
  legendRef?: RefObject<HTMLElement | null>;
  legendEntriesRef?: RefObject<MapImageLegendEntry[] | null>;
  exportCanvasRef?: RefObject<(() => HTMLCanvasElement | null) | null>;
  personalMap?: PersonalMapData;
  mapDefinition?: MapExport;
  initialZoom?: number;
  showMapFrame?: boolean;
  showRegionBorders?: boolean;
  structureOnlyAssignment?: boolean;
  playerCentric?: boolean;
  draggableStructures?: boolean;
  showCanyonBeacons?: boolean;
  onCanyonBeaconPlace?: (beaconId: string, position: Point) => void;
  onStructurePositionChange?: (
    cityId: string,
    position: Point,
    positions: Record<string, Point>,
  ) => void;
  savedStructurePositions?: Record<string, Point>;
  requestedModeId?: string;
  previewModeId?: string;
  onSelectedModeChange?: (modeId: string) => void;
  showStructureCoordinates?: boolean;
  regionHighlights?: Array<{
    regionId: string;
    fill?: string;
    box: { left: number; top: number; right: number; bottom: number };
    border: string;
  }>;
  showAssignmentPatterns?: boolean;
  showRegionAllianceLabels?: boolean;
  curvedAllianceLabels?: boolean;
  showAllianceOverlays?: boolean;
  showCursorCoordinates?: boolean;
  showSelectedCityCoordinates?: boolean;
  showAssignmentPopupCoordinates?: boolean;
  showMapModes?: boolean;
  canManageModes?: boolean;
  showStagePatterns?: boolean;
  showStageCompare?: boolean;
  stageDialogTitle?: string;
  modeLabels?: Record<string, string>;
  modeDescriptions?: Record<string, string>;
  assignmentPopupGap?: number;
  allowMultiRegionAssignment?: boolean;
  separateAllianceGroupsByRegionBand?: boolean;
  fixedOuterRegionPatternId?: PersonalMapModePatternId;
  mapStageActions?: ReactNode;
  showUnassignedCities?: boolean;
  hideStructureNameLabelsForTypes?: readonly City['type'][];
  showCanyonStructureDetails?: boolean;
  showStructureAssignmentPopup?: boolean;
  availablePersonalMaps?: PersonalMapSummary[];
  selectedMapId?: string | null;
  mapsLoading?: boolean;
  onMapChange?: (mapId: string) => void;
  onCreateMap?: () => void;
  mapName?: string;
  isRenamingMap?: boolean;
  renameMapValue?: string;
  renameMapBusy?: boolean;
  renameMapError?: string | null;
  onRenameMap?: () => void;
  onRenameMapValueChange?: (value: string) => void;
  onSaveMapName?: () => void;
  onCancelMapRename?: () => void;
  localOnly?: boolean;
  localDraftDirty?: boolean;
  onSavePersonalAssignments?: (
    modeId: string,
    assignments: PersonalMapAssignment[],
    expectedVersion: number,
  ) => Promise<PersonalMapMode>;
  onCreatePersonalMapMode?: (
    input: Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>,
  ) => Promise<PersonalMapMode>;
  onUpdatePersonalMapMode?: (
    modeId: string,
    input: Pick<PersonalMapMode, 'name' | 'patternId' | 'startDate' | 'endDate'>,
  ) => Promise<PersonalMapMode>;
  onReorderPersonalMapModes?: (modeIds: string[]) => Promise<void>;
  onDeletePersonalMapMode?: (modeId: string) => Promise<void>;
  onSaveActionChange?: (action: PersonalMapToolbarSaveAction | null) => void;
  onStructuresReady?: () => void;
  mapStructuresLoading?: boolean;
  onPlaybackActionChange?: (action: PersonalMapToolbarPlaybackAction | null) => void;
  onSaveLocalDraft?: () => Promise<void>;
  onLocalDraftChange?: () => void;
  loadPersonalMapAlliances?: (mapId: string) => Promise<PersonalMapAlliance[]>;
  onAddPersonalAlliance?: (alliance: PersonalMapAllianceInput) => Promise<string>;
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
  defaultCompare = false,
  canvasRef: externalCanvasRef,
  legendRef,
  legendEntriesRef,
  exportCanvasRef,
  personalMap,
  mapDefinition,
  initialZoom = 1,
  showMapFrame = true,
  showRegionBorders = true,
  structureOnlyAssignment = false,
  playerCentric = false,
  draggableStructures = false,
  showCanyonBeacons = false,
  onCanyonBeaconPlace,
  onStructurePositionChange,
  savedStructurePositions,
  requestedModeId,
  previewModeId,
  onSelectedModeChange,
  showStructureCoordinates = true,
  regionHighlights = [],
  showAssignmentPatterns = true,
  showRegionAllianceLabels = false,
  curvedAllianceLabels = false,
  showAllianceOverlays = true,
  showCursorCoordinates = true,
  showSelectedCityCoordinates = true,
  showAssignmentPopupCoordinates = true,
  showMapModes = true,
  canManageModes = true,
  showStagePatterns = true,
  showStageCompare = true,
  stageDialogTitle,
  modeLabels = {},
  modeDescriptions = {},
  assignmentPopupGap = 12,
  allowMultiRegionAssignment = true,
  separateAllianceGroupsByRegionBand = false,
  fixedOuterRegionPatternId,
  mapStageActions,
  showUnassignedCities = true,
  hideStructureNameLabelsForTypes = [],
  showCanyonStructureDetails = false,
  showStructureAssignmentPopup = true,
  availablePersonalMaps = [],
  selectedMapId,
  mapsLoading = false,
  onMapChange,
  onCreateMap,
  mapName,
  isRenamingMap = false,
  renameMapValue = '',
  renameMapBusy = false,
  renameMapError,
  onRenameMap,
  onRenameMapValueChange,
  onSaveMapName,
  onCancelMapRename,
  localOnly = false,
  localDraftDirty = false,
  onSavePersonalAssignments,
  onCreatePersonalMapMode,
  onUpdatePersonalMapMode,
  onReorderPersonalMapModes,
  onDeletePersonalMapMode,
  onSaveActionChange,
  onStructuresReady,
  mapStructuresLoading = false,
  onPlaybackActionChange,
  onSaveLocalDraft,
  onLocalDraftChange,
  loadPersonalMapAlliances,
  onAddPersonalAlliance,
  onUpdatePersonalAlliance,
  onDeletePersonalAlliance,
  onTutorialBridgeChange,
  onTutorialReadyChange,
  tutorialAddAllianceGuide = false,
  tutorialHighlightAssignmentRegion = false,
}: InteractiveMapEditorProps) {
  const { t } = useTranslation();
  const personalMapEntryLimit = playerCentric
    ? MAX_PERSONAL_MAP_PLAYERS
    : MAX_PERSONAL_MAP_ALLIANCES;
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
        name: playerCentric ? name : name ? `${alliance.tag} · ${name}` : alliance.tag,
        color: alliance.color,
      };
    })
    : alliancesQuery.data, [alliancesQuery.data, personalMap?.alliances, playerCentric]);
  const isAllianceLoading = !isPersonalMap && alliancesQuery.isLoading;
  const isAllianceError = !isPersonalMap && alliancesQuery.isError;
  const getAllianceColor = useCallback((tag: string, fallback = '#718096') =>
    allianceData?.find((alliance) => alliance.tag === tag)?.color ?? fallback,
  [allianceData]);
  const getAllianceDisplayName = useCallback((tag: string) => {
    const alliance = allianceData?.find((item) => item.tag === tag);
    if (!alliance) return tag;
    return isPersonalMap ? alliance.name : `${alliance.tag} ${alliance.name}`;
  }, [allianceData, isPersonalMap]);
  const mapAssignmentsQuery = useQuery({
    ...getMapAssignmentsQueryOptions(readOnly),
    queryFn: ({ signal }) => readOnly
      ? getCachedPublicMapAssignments(signal)
      : getMapAssignments(signal),
    enabled: !isPersonalMap,
  });
  const mapAssignmentsData = mapAssignmentsQuery.data;
  const mapAssignmentsLoaded = isPersonalMap || mapAssignmentsQuery.isSuccess;
  const mapAssignmentsLoading = !isPersonalMap && mapAssignmentsQuery.isLoading;
  const mapAssignmentsError = !isPersonalMap && mapAssignmentsQuery.isError && !mapAssignmentsQuery.data;
  const internalCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const canvasRef = externalCanvasRef ?? internalCanvasRef;
  const playerStructureLabelsCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const threeStructuresRef = useRef<ThreeMapStructuresHandle | null>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [data, setData] = useState<MapExport>(() => {
    const map = mapDefinition ?? createInitialMap();
    return personalMap
      ? {
        ...map,
        alliances: personalMap.alliances.map(({ id, color }) => ({ id, color })),
        regions: map.regions.map((region) => ({ ...region, allianceId: null })),
        cities: map.cities.map((city) => ({ ...city, allianceId: null })),
      }
      : map;
  });
  useEffect(() => {
    if (!mapDefinition) return;
    const cityPositions = new Map(mapDefinition.cities.map((city) => [city.id, city]));
    setData((current) => {
      let changed = false;
      const currentCityIds = new Set(current.cities.map(({ id }) => id));
      const cities = current.cities.map((city) => {
        const positionedCity = cityPositions.get(city.id);
        if (
          !positionedCity
          || (city.x === positionedCity.x && city.y === positionedCity.y)
        ) {
          return city;
        }
        changed = true;
        return { ...city, x: positionedCity.x, y: positionedCity.y };
      });
      const newBeacons = mapDefinition.cities.filter((city) =>
        city.type === 'canyon-beacon' && !currentCityIds.has(city.id));
      if (newBeacons.length > 0) changed = true;
      return changed ? { ...current, cities: [...cities, ...newBeacons] } : current;
    });
  }, [mapDefinition]);
  const centralStructureTargets = useMemo(
    () => getCentralStructureAssignmentTargets(data.regions, data.cities),
    [data.cities, data.regions],
  );
  const volcanoStructureTargets = useMemo(
    () => getVolcanoStructureAssignmentTargets(data.regions, data.cities),
    [data.cities, data.regions],
  );
  const canyonStructureTargets = useMemo(
    () => getCanyonStructureAssignmentTargets(data.regions, data.cities),
    [data.cities, data.regions],
  );
  const structureTargets = useMemo(
    () => [...centralStructureTargets, ...volcanoStructureTargets, ...canyonStructureTargets],
    [centralStructureTargets, volcanoStructureTargets, canyonStructureTargets],
  );
  const structureCities = useMemo(
    () => structureTargets.map(({ city }) => city),
    [structureTargets],
  );
  const unassignableCentralRegionId = centralStructureTargets[0]?.centralRegionId;
  const assignmentRegions = useMemo(
    () => getAssignableMapRegions(data.regions, structureTargets),
    [data.regions, structureTargets],
  );
  const assignmentCities = data.cities;
  const stageModes = useMemo<MapStageMode[]>(() => personalMap
    ? personalMap.modes
    : [
      {
        id: 'initial',
        kind: 'initial',
        name: t('pages.leadership.map.assignmentModes.startName'),
        patternId: DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN,
        startDate: null,
        endDate: null,
        order: 0,
      },
      {
        id: 'final',
        kind: 'final',
        name: t('pages.leadership.map.assignmentModes.endName'),
        patternId: DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN,
        startDate: null,
        endDate: null,
        order: 1,
      },
    ], [personalMap?.modes, t]);
  const { selectedModeId, compare, selectMode, setCompare } = useStageView(stageModes, { defaultCompare });
  useEffect(() => {
    if (selectedModeId) onSelectedModeChange?.(selectedModeId);
  }, [onSelectedModeChange, selectedModeId]);
  const orderedModeIds = useMemo(
    () => sortModes(stageModes).map(({ id }) => id),
    [stageModes],
  );
  const activePersonalStageMode = stageModes.find(({ id }) => id === selectedModeId);
  const selectedPersonalModeQueryValue = isPersonalMap && activePersonalStageMode
    ? getStageModeQueryValue(activePersonalStageMode)
    : null;
  const [assignmentStage, setAssignmentStage] = useState<MapAssignmentStage>('final');
  const [assignmentSets, setAssignmentSets] = useState<Record<string, Map<string, string[]>>>({
    initial: new Map(),
    final: new Map(),
  });
  const [selection, setSelection] = useState<Selection>(null);
  const [selectedRegionIds, setSelectedRegionIds] = useState<string[]>([]);
  const [selectedStructureIds, setSelectedStructureIds] = useState<string[]>([]);
  const [assignmentPopup, setAssignmentPopup] = useState<AssignmentPopup>(null);
  const assignmentPopupElementRef = useRef<HTMLDivElement | null>(null);
  const [highlightedUnassignedLevel, setHighlightedUnassignedLevel] = useState<number | null>(null);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [isDesktopSidebarCollapsed, setIsDesktopSidebarCollapsed] = useState(false);
  const [isCompactSidebarLayout, setIsCompactSidebarLayout] = useState(() => window.innerWidth <= 850);
  const [viewingAllianceTag, setViewingAllianceTag] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get(MAP_LEGEND_QUERY_PARAM));
  const [isAllianceDetailsOpen, setIsAllianceDetailsOpen] = useState(false);
  const [isAllianceSummaryExpanded, setIsAllianceSummaryExpanded] = useState(false);
  const allianceSummaryContentId = useId();
  const zoomSliderId = useId();
  const [isZoomSliderOpen, setIsZoomSliderOpen] = useState(false);
  const hasInitializedViewingAlliance = useRef(false);
  const [hover, setHover] = useState<Selection>(null);
  const [zoom, setZoom] = useState(readOnly ? 1.75 : clampMapZoom(initialZoom));
  const zoomRef = useRef(zoom);
  const [pan, setPan] = useState<Point>({ x: 0, y: 0 });
  const [drag, setDrag] = useState<DragState>(null);
  const [isDraggingStructure, setIsDraggingStructure] = useState(false);
  const structureDragRef = useRef<{
    cityIds: string[];
    clickedCityId: string;
    pointerId: number;
    startClient: Point;
    startPointerMap: Point;
    startPositions: Record<string, Point>;
    positions: Record<string, Point>;
    selectionModifier: boolean;
    selectionBeforeDrag: string[];
  } | null>(null);
  const [cursorPosition, setCursorPosition] = useState<Point | null>(null);
  const [mapSaveState, setMapSaveState] = useState<PersonalMapSaveState>('idle');
  const [isAutoSaving, setIsAutoSaving] = useState(false);
  const [mapSaveError, setMapSaveError] = useState<string | null>(null);
  const [dirtyModes, setDirtyModes] = useState<Set<string>>(() => new Set());
  const dirtyModesRef = useRef(new Set<string>());
  const assignmentSetsRef = useRef(assignmentSets);
  const localDraftDirtyRef = useRef(localDraftDirty);
  const assignmentVersionsRef = useRef<Record<string, number>>({ initial: 0, final: 0 });
  const serverAssignmentVersionsRef = useRef<Record<string, number>>({ initial: 0, final: 0 });
  const assignmentAnimationsRef = useRef(new Map<string, AssignmentAnimation>());
  const stageViewTransitionRef = useRef<StageViewTransition | null>(null);
  const playerHqPositionTransitionRef = useRef<PlayerHqPositionTransition | null>(null);
  const savePromiseRef = useRef<Promise<void> | null>(null);
  const saveResultTimeoutRef = useRef<number | null>(null);
  const saveQueueRef = useRef(new SerializedSaveQueue());
  const [allianceDialog, setAllianceDialog] = useState<{
    allianceId: string | null;
    tag: string;
    name: string;
    color: string;
  } | null>(null);
  const [playerImageFile, setPlayerImageFile] = useState<File | null>(null);
  const [playerExistingImageUrl, setPlayerExistingImageUrl] = useState<string | null>(null);
  const [playerImageRemoved, setPlayerImageRemoved] = useState(false);
  const [playerImageUrls, setPlayerImageUrls] = useState<Map<string, string>>(new Map());
  const [playerImageRefresh, setPlayerImageRefresh] = useState(0);
  const [recentlyAddedPlayerStructureIds, setRecentlyAddedPlayerStructureIds] =
    useState<Set<string>>(() => new Set());
  const playerStructureHighlightTimeoutsRef = useRef(new Map<string, number>());
  const [bulkPlayersDialogOpen, setBulkPlayersDialogOpen] = useState(false);
  const [bulkPlayersDialogError, setBulkPlayersDialogError] = useState<string | null>(null);
  const [bulkPlayersDialogBusy, setBulkPlayersDialogBusy] = useState(false);
  const [bulkPlayersProgress, setBulkPlayersProgress] = useState<{
    created: number;
    total: number;
  } | null>(null);
  const [allianceDialogError, setAllianceDialogError] = useState<string | null>(null);
  const [allianceDialogBusy, setAllianceDialogBusy] = useState(false);
  const [allianceImportDialogOpen, setAllianceImportDialogOpen] = useState(false);
  const [isAllianceDeleteConfirmationOpen, setIsAllianceDeleteConfirmationOpen] = useState(false);
  const [modeEditorRequest, setModeEditorRequest] = useState<{
    requestId: number;
    modeId?: string;
    focusPattern?: boolean;
  } | null>(null);
  const modeEditorRequestIdRef = useRef(0);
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
  const playbackZoomFrameRef = useRef<number | null>(null);

  useEffect(() => () => {
    if (playbackZoomFrameRef.current !== null) {
      window.cancelAnimationFrame(playbackZoomFrameRef.current);
    }
  }, []);

  const openAddAllianceDialog = useCallback(() => {
    setAssignmentPopup(null);
    setSelectedRegionIds([]);
    setSelection(null);
    setAllianceDialogError(null);
    setPlayerImageFile(null);
    setPlayerExistingImageUrl(null);
    setPlayerImageRemoved(false);
    setAllianceDialog({ allianceId: null, tag: '', name: '', color: '#718096' });
  }, []);

  const openBulkPlayersDialog = useCallback(() => {
    setBulkPlayersDialogError(null);
    setBulkPlayersDialogOpen(true);
  }, []);

  useEffect(() => {
    if (!playerCentric || !personalMap) {
      setPlayerImageUrls(new Map());
      return;
    }
    let cancelled = false;
    const urls = new Map<string, string>();
    void Promise.all(personalMap.alliances.map(async (alliance) => {
      try {
        const image = await readPlayerImage(alliance.id);
        if (image) urls.set(alliance.id, URL.createObjectURL(image));
      } catch (imageError) {
        console.error(`Unable to load player image for ${alliance.id}.`, imageError);
      }
    })).then(() => {
      if (cancelled) {
        urls.forEach((url) => URL.revokeObjectURL(url));
      } else {
        setPlayerImageUrls(urls);
      }
    });
    return () => {
      cancelled = true;
      urls.forEach((url) => URL.revokeObjectURL(url));
    };
  }, [personalMap, playerCentric, playerImageRefresh]);

  useEffect(() => {
    if (!playerCentric || !personalMap) return;
    setData((current) => {
      const currentPlayerCities = new Map(
        current.cities
          .filter((city) => city.id.startsWith('player-structure-'))
          .map((city) => [city.id, city]),
      );
      const waterTower = current.cities.find((city) => city.type === 'water-plant');
      const structureWidth = (waterTower?.width ?? 60.9375) * 0.71875;
      const structureHeight = (waterTower?.height ?? 60.9375) * 0.71875;
      const playerCities = personalMap.alliances.map((player, index) => {
        const id = `player-structure-${player.id}`;
        const existing = currentPlayerCities.get(id);
        return existing
          ? {
            ...existing,
            x: savedStructurePositions?.[id]?.x ?? existing.x,
            y: savedStructurePositions?.[id]?.y ?? existing.y,
            name: player.name,
            width: structureWidth,
            height: structureHeight,
            playerImageUrl: playerImageUrls.get(player.id),
          }
          : {
            id,
            name: player.name,
            type: 'command-base' as const,
            x: savedStructurePositions?.[id]?.x
              ?? Math.max(55, current.mapWidth - 65 - (index % 4) * 120),
            y: savedStructurePositions?.[id]?.y
              ?? Math.max(55, current.mapHeight - 80 - Math.floor(index / 4) * 125),
            width: structureWidth,
            height: structureHeight,
            allianceId: null,
            regionId: null,
            playerImageUrl: playerImageUrls.get(player.id),
          };
      });
      const mapCities = current.cities.filter((city) =>
        !city.id.startsWith('player-structure-'));
      return {
        ...current,
        cities: [...mapCities, ...playerCities],
      };
    });
  }, [
    personalMap?.alliances,
    playerCentric,
    playerImageUrls,
    savedStructurePositions,
  ]);

  useEffect(() => () => {
    playerStructureHighlightTimeoutsRef.current.forEach((timeoutId) =>
      window.clearTimeout(timeoutId));
    playerStructureHighlightTimeoutsRef.current.clear();
  }, []);

  useEffect(() => () => {
    if (playerExistingImageUrl) URL.revokeObjectURL(playerExistingImageUrl);
  }, [playerExistingImageUrl]);

  useEffect(() => {
    const compactLayoutQuery = window.matchMedia('(max-width: 850px)');
    const updateCompactLayout = () => {
      const isCompact = compactLayoutQuery.matches;
      setIsCompactSidebarLayout(isCompact);
      if (!isCompact) setIsDesktopSidebarCollapsed(false);
    };
    updateCompactLayout();
    compactLayoutQuery.addEventListener('change', updateCompactLayout);
    return () => compactLayoutQuery.removeEventListener('change', updateCompactLayout);
  }, []);

  const isSidebarOpen = isCompactSidebarLayout
    ? isMobileSidebarOpen
    : !isDesktopSidebarCollapsed;
  const setTutorialSidebarOpen = useCallback((open: boolean) => {
    if (isCompactSidebarLayout) {
      setIsMobileSidebarOpen(open);
    } else {
      setIsDesktopSidebarCollapsed(!open);
    }
  }, [isCompactSidebarLayout]);

  useEffect(() => {
    onTutorialBridgeChange?.({
      isCompact: isCompactSidebarLayout,
      isSidebarOpen,
      setSidebarOpen: setTutorialSidebarOpen,
      isAllianceAddDialogOpen: allianceDialog?.allianceId === null,
      openAddAllianceDialog,
    });
  }, [
    allianceDialog?.allianceId,
    isCompactSidebarLayout,
    isSidebarOpen,
    onTutorialBridgeChange,
    openAddAllianceDialog,
    setTutorialSidebarOpen,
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

  useEffect(() => {
    if (!personalMap) return;
    for (const mode of personalMap.modes) {
      serverAssignmentVersionsRef.current[mode.id] = mode.assignmentsVersion;
      if (assignmentVersionsRef.current[mode.id] === undefined) {
        assignmentVersionsRef.current[mode.id] = mode.assignmentsVersion;
      }
    }
  }, [personalMap?.id, personalMap?.modes]);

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
        initial: assignmentsToMap(response.initialAssignments),
        final: assignmentsToMap(response.finalAssignments),
      });
      assignmentSetsRef.current = {
        initial: assignmentsToMap(response.initialAssignments),
        final: assignmentsToMap(response.finalAssignments),
      };
      setMapSaveError(null);
      setMapSaveState('saved');
    },
    onError: () => {
      setMapSaveError(t('pages.leadership.map.savedMapSaveFailed'));
      toast.error(t('personalMap.autoSaveFailed'));
      setMapSaveState('error');
    },
  });
  const saveDirtyPersonalAssignments = useCallback(async (isAutoSave = false) => {
    const hasLocalDraftChanges = localOnly && localDraftDirtyRef.current;
    if (!isPersonalMap || (dirtyModesRef.current.size === 0 && !hasLocalDraftChanges)) return;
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
        while (dirtyModesRef.current.size > 0) {
          const modeId = dirtyModesRef.current.values().next().value as string | undefined;
          if (!modeId) break;
          if (!onSavePersonalAssignments) {
            throw new Error(t('personalMap.saveUnavailable'));
          }
          const version = assignmentVersionsRef.current[modeId];
          const assignments = [...(assignmentSetsRef.current[modeId] ?? new Map())]
            .filter(([regionId]) => regionId !== unassignableCentralRegionId)
            .flatMap(([regionId, allianceIds]) =>
            allianceIds.map((allianceId) => ({ regionId, allianceId })));
          const savedMode = await saveQueueRef.current.enqueue(
            () => onSavePersonalAssignments(
              modeId,
              assignments,
              serverAssignmentVersionsRef.current[modeId],
            ),
          );
          serverAssignmentVersionsRef.current[modeId] = savedMode.assignmentsVersion;
          if (assignmentVersionsRef.current[modeId] === version) {
            dirtyModesRef.current.delete(modeId);
          }
          setDirtyModes(new Set(dirtyModesRef.current));
        }
        if (localOnly) {
          if (!onSaveLocalDraft) throw new Error(t('personalMap.saveUnavailable'));
          await onSaveLocalDraft();
          localDraftDirtyRef.current = false;
        }
        if (isAutoSave) await keepAutoSaveIndicatorVisible(startedAt);
        if (dirtyModesRef.current.size === 0 && !(localOnly && localDraftDirtyRef.current)) {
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
  }, [isPersonalMap, localOnly, onSaveLocalDraft, onSavePersonalAssignments, showSaveResult, t, unassignableCentralRegionId]);

  const saveLocalDraftOnly = useCallback(async () => {
    if (!localDraftDirtyRef.current || !onSaveLocalDraft) return;
    try {
      await onSaveLocalDraft();
      localDraftDirtyRef.current = false;
      setMapSaveError(null);
      setMapSaveState((current) => current === 'error' ? 'idle' : current);
    } catch {
      setMapSaveError(t('pages.leadership.map.savedMapSaveFailed'));
      toast.error(t('personalMap.autoSaveFailed'));
      showSaveResult('error');
    }
  }, [onSaveLocalDraft, showSaveResult, t]);

  useEffect(() => {
    if (!isPersonalMap || !localOnly || !onSaveLocalDraft) return;
    const intervalId = window.setInterval(() => {
      void saveLocalDraftOnly();
    }, LOCAL_DRAFT_SAVE_INTERVAL_MS);
    return () => window.clearInterval(intervalId);
  }, [isPersonalMap, localOnly, onSaveLocalDraft, saveLocalDraftOnly]);

  useEffect(() => {
    if (!isPersonalMap || localOnly) return;
    const intervalId = window.setInterval(() => {
      if (dirtyModesRef.current.size > 0) {
        void saveDirtyPersonalAssignments(true);
      }
    }, 60_000);
    return () => window.clearInterval(intervalId);
  }, [isPersonalMap, localOnly, saveDirtyPersonalAssignments]);

  useEffect(() => {
    if (dirtyModes.size === 0 && !(localOnly && localDraftDirty)) return;
    const warnBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', warnBeforeUnload);
    return () => window.removeEventListener('beforeunload', warnBeforeUnload);
  }, [dirtyModes, localDraftDirty, localOnly]);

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

  const resetMapView = useCallback(() => {
    clearZoomSliderCollapseTimeout();
    clearZoomHoldTimers();
    setIsZoomSliderOpen(false);
    const startZoom = zoomRef.current;
    const startPan = pan;
    if (playbackZoomFrameRef.current !== null) {
      window.cancelAnimationFrame(playbackZoomFrameRef.current);
      playbackZoomFrameRef.current = null;
    }
    if (startZoom === 1 && startPan.x === 0 && startPan.y === 0) return false;

    const startedAt = window.performance.now();
    const animateZoomOut = (timestamp: number) => {
      const progress = Math.min((timestamp - startedAt) / PLAYBACK_ZOOM_DURATION_MS, 1);
      const easedProgress = progress * progress * (3 - 2 * progress);
      const nextZoom = Math.exp(Math.log(startZoom) * (1 - easedProgress));
      zoomRef.current = nextZoom;
      setZoom(nextZoom);
      setPan({
        x: startPan.x * (1 - easedProgress),
        y: startPan.y * (1 - easedProgress),
      });

      if (progress < 1) {
        playbackZoomFrameRef.current = window.requestAnimationFrame(animateZoomOut);
      } else {
        playbackZoomFrameRef.current = null;
      }
    };
    playbackZoomFrameRef.current = window.requestAnimationFrame(animateZoomOut);
    return true;
  }, [clearZoomHoldTimers, clearZoomSliderCollapseTimeout, pan]);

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
    const raycastStructureId = threeStructuresRef.current?.hitTestMapPoint(point);
    const structureTarget = raycastStructureId
      ? structureTargets.find(({ city }) => city.id === raycastStructureId)
      : [...structureTargets].reverse().find((target) =>
        isPointInStructureTarget(point, target));
    if (structureTarget) return { id: structureTarget.region.id };
    if (structureOnlyAssignment) return null;
    const region = [...assignmentRegions].reverse().find((item) =>
      item.id !== unassignableCentralRegionId &&
      item.visible !== false &&
      pointInPolygon(point, item.points));
    return region ? { id: region.id } : null;
  }, [assignmentRegions, structureOnlyAssignment, structureTargets, unassignableCentralRegionId]);
  const initialPersonalMode = personalMap?.modes.find(({ kind }) => kind === 'initial');
  const finalPersonalMode = personalMap?.modes.find(({ kind }) => kind === 'final');
  const initialStagePatternId = showAssignmentPatterns
    ? stageModes.find(({ kind }) => kind === 'initial')?.patternId
      ?? DEFAULT_INITIAL_PERSONAL_MAP_MODE_PATTERN
    : undefined;
  const finalStagePatternId = showAssignmentPatterns
    ? stageModes.find(({ kind }) => kind === 'final')?.patternId
      ?? DEFAULT_FINAL_PERSONAL_MAP_MODE_PATTERN
    : undefined;
  const getRegionAssignmentPatternId = (
    regionId: string,
    patternId: PersonalMapModePatternId | undefined,
  ): PersonalMapModePatternId | undefined =>
    fixedOuterRegionPatternId &&
    getConcentricRegionBand(regionId) === 'outer'
      ? fixedOuterRegionPatternId
      : showAssignmentPatterns
        ? patternId
        : undefined;
  const renderModeId = previewModeId && stageModes.some(({ id }) => id === previewModeId)
    ? previewModeId
    : selectedModeId;
  const selectedPersonalMode = personalMap?.modes.find(({ id }) => id === renderModeId);
  const selectedStageMode = stageModes.find(({ id }) => id === renderModeId);
  const actualStageMode = stageModes.find(({ id }) => id === selectedModeId);
  const visibleStructureTargets = useMemo(
    () => showCanyonStructureDetails
      ? structureTargets.filter(({ city }) =>
        isCanyonStructureVisible(city.type, selectedStageMode?.name))
      : structureTargets,
    [selectedStageMode?.name, showCanyonStructureDetails, structureTargets],
  );
  const visibleStructureCities = useMemo(
    () => visibleStructureTargets.map(({ city }) => city),
    [visibleStructureTargets],
  );
  const mapMode: MapViewMode = compare
    ? 'both'
    : actualStageMode?.kind === 'initial' ? 'initial' : 'final';
  const isBothView = compare;
  const activeAssignmentStage: MapAssignmentStage = isBothView
    ? assignmentStage
    : selectedStageMode?.kind === 'initial' ? 'initial' : 'final';
  const activePersonalModeKind = isBothView ? assignmentStage : activeAssignmentStage;
  const activeAssignmentKey = personalMap
    ? selectedPersonalMode?.id
      ?? personalMap.modes.find(({ kind }) => kind === activePersonalModeKind)?.id
      ?? activePersonalModeKind
    : activePersonalModeKind;
  const initialAssignmentKey = initialPersonalMode?.id ?? 'initial';
  const finalAssignmentKey = finalPersonalMode?.id ?? 'final';
  const initialAssignmentSet = assignmentSets[initialAssignmentKey] ?? assignmentSets.initial;
  const finalAssignmentSet = assignmentSets[finalAssignmentKey] ?? assignmentSets.final;
  const activeAssignmentSet = assignmentSets[activeAssignmentKey] ?? new Map<string, string[]>();
  const structureAllianceColors = useMemo<Record<string, string | readonly string[]>>(() => {
    const colors: Record<string, string | readonly string[]> = {};
    for (const { city, region } of structureTargets) {
      const allianceTag = activeAssignmentSet.get(region.id)?.[0];
      if (allianceTag) colors[city.id] = getAllianceColor(allianceTag);
    }
    return colors;
  }, [activeAssignmentSet, getAllianceColor, structureTargets]);
  const capitalMapRegionAdjacencies = useMemo(
    () => getRegionAdjacencies(assignmentRegions),
    [assignmentRegions],
  );
  const capitalMapAllianceGroups = useMemo(
    () => groupAdjacentAllianceRegions(
      assignmentRegions,
      capitalMapRegionAdjacencies,
      activeAssignmentSet,
      separateAllianceGroupsByRegionBand,
    ),
    [activeAssignmentSet, assignmentRegions, capitalMapRegionAdjacencies, separateAllianceGroupsByRegionBand],
  );
  const capitalMapAllianceGroupBoundaries = useMemo(
    () => capitalMapAllianceGroups.map((group) => ({
      group,
      segments: getAllianceGroupBoundarySegments(
        assignmentRegions,
        capitalMapRegionAdjacencies,
        group.regionIds,
      ),
    })),
    [assignmentRegions, capitalMapAllianceGroups, capitalMapRegionAdjacencies],
  );
  const allianceGroupLabelCenters = useMemo(() => {
    const boundariesByGroup = new Map(
      capitalMapAllianceGroupBoundaries.map(({ group, segments }) => [
        group.regionIds.join('\u001f'),
        segments,
      ]),
    );
    const centers = new Map<string, Point>();
    for (const group of capitalMapAllianceGroups) {
      const regionIds = new Set(group.regionIds);
      const obstacles = structureCities
        .filter((city) => city.regionId && regionIds.has(city.regionId))
        .map((city) => ({
          point: city,
          radius: Math.max(city.width, city.height) * 0.3,
        }));
      const key = group.regionIds.join('\u001f');
      centers.set(key, getAllianceGroupLabelCenter(
        group,
        assignmentRegions,
        boundariesByGroup.get(key) ?? [],
        obstacles,
      ));
    }
    return centers;
  }, [
    assignmentRegions,
    capitalMapAllianceGroupBoundaries,
    capitalMapAllianceGroups,
    structureCities,
  ]);
  const regionsById = useMemo(
    () => new Map(assignmentRegions.map((region) => [region.id, region])),
    [assignmentRegions],
  );

  const redraw = useCallback((targetCanvas?: HTMLCanvasElement, useDefaultView = false) => {
    // Keep dialog previews on the export canvas without changing the visible map.
    if (!targetCanvas && previewModeId) return;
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
    const playerLabelsCanvas = isExport ? null : playerStructureLabelsCanvasRef.current;
    if (
      playerLabelsCanvas
      && (
        playerLabelsCanvas.width !== Math.round(bounds.width * dpr)
        || playerLabelsCanvas.height !== Math.round(bounds.height * dpr)
      )
    ) {
      playerLabelsCanvas.width = Math.round(bounds.width * dpr);
      playerLabelsCanvas.height = Math.round(bounds.height * dpr);
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const playerLabelsCtx = playerLabelsCanvas?.getContext('2d') ?? null;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bounds.width, bounds.height);
    if (playerLabelsCtx) {
      playerLabelsCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      playerLabelsCtx.clearRect(0, 0, bounds.width, bounds.height);
    }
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
        if (
          region.id === unassignableCentralRegionId ||
          region.visible === false ||
          region.points.length === 0
        ) continue;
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
    playerLabelsCtx?.translate(view.offsetX, view.offsetY);
    playerLabelsCtx?.scale(view.scale, view.scale);

    ctx.fillStyle = '#0d151f';
    ctx.fillRect(0, 0, data.mapWidth, data.mapHeight);
    if (showMapFrame) {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2 / view.scale;
      ctx.strokeRect(0, 0, data.mapWidth, data.mapHeight);
    }

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const allianceGlowPulse = prefersReducedMotion ? 0.9 : 0.42 + (Math.sin(Date.now() / 240) + 1) * 0.26;
    const selectedRegionGlowPulse = prefersReducedMotion || isExport
      ? 0.7
      : 0.5 + (Math.sin(Date.now() / 330) + 1) * 0.25;
    const stageTransition = !prefersReducedMotion
      ? stageViewTransitionRef.current
      : null;
    const stageTransitionProgress = stageTransition
      ? Math.min(1, Math.max(
        0,
        (window.performance.now() - stageTransition.startedAt) / STAGE_TRANSITION_DURATION,
      ))
      : 1;
    const easedStageTransitionProgress = stageTransitionProgress ** 2
      * (3 - 2 * stageTransitionProgress);
    const isStageTransitionActive = Boolean(stageTransition && stageTransitionProgress < 1);
    const getAssignmentAnimation = (
      stage: string,
      regionId: string,
    ): AssignmentPaintAnimation | undefined => {
      if (isExport || prefersReducedMotion) return undefined;
      const animation = assignmentAnimationsRef.current.get(`${stage}:${regionId}`);
      if (!animation) return undefined;
      const progress = Math.min(
        1,
        Math.max(0, (window.performance.now() - animation.startedAt) / ASSIGNMENT_ANIMATION_DURATION),
      );
      return {
        kind: animation.kind,
        fromTags: animation.fromTags,
        progress: 1 - (1 - progress) ** 3,
      };
    };
    if (showRegionBorders) {
      for (const region of data.regions) {
      if (region.visible === false) continue;
      if (volcanoStructureTargets.length > 0 && region.points.length >= 3) {
        ctx.save();
        ctx.beginPath();
        region.points.forEach((point, index) =>
          index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
        ctx.closePath();
        ctx.fillStyle = '#101923';
        ctx.fill();
        ctx.strokeStyle = volcanoStructureTargets.length > 0 ? VOLCANO_MAP_BORDER_COLOR : '#ffffff';
        ctx.lineWidth = 1.25 / view.scale;
        ctx.stroke();
        ctx.restore();
      }
      }
    }
    for (const region of assignmentRegions) {
      if (!showRegionBorders) continue;
      if (region.visible === false) continue;
      if (region.points.length < 3) continue;
      if (region.id === unassignableCentralRegionId) {
        ctx.save();
        ctx.beginPath();
        region.points.forEach((point, index) =>
          index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
        ctx.closePath();
        ctx.fillStyle = 'rgba(100, 116, 139, 0.48)';
        ctx.fill();
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2 / view.scale;
        ctx.setLineDash([6 / view.scale, 4 / view.scale]);
        ctx.stroke();
        ctx.restore();
        continue;
      }
      const initialAllianceTags = initialAssignmentSet.get(region.id) ?? [];
      const finalAllianceTags = finalAssignmentSet.get(region.id) ?? [];
      const allianceTags = isBothView
        ? finalAllianceTags
        : activeAssignmentSet.get(region.id) ?? [];
      const isSelected = selection?.id === region.id || (!readOnly && selectedRegionIds.includes(region.id));
      const activeAllianceTag = activeAssignmentSet.get(region.id)?.[0];
      const regionBorderColor = isSelected
        ? '#7dd3fc'
        : showRegionAllianceLabels && activeAllianceTag
          ? getAllianceColor(activeAllianceTag)
          : volcanoStructureTargets.length > 0 ? VOLCANO_MAP_BORDER_COLOR : '#ffffff';
      const isHovered = hover?.id === region.id;
      const isAllianceHighlighted = (isBothView
        ? initialAllianceTags.includes(viewingAllianceTag ?? '') || finalAllianceTags.includes(viewingAllianceTag ?? '')
        : allianceTags.includes(viewingAllianceTag ?? '')) && viewingAllianceTag !== null;
      const isUnassignedLevelHighlighted = (isBothView
        ? isUnassignedInBothStages(region.id, initialAssignmentSet, finalAssignmentSet)
        : allianceTags.length === 0) &&
        highlightedUnassignedLevel !== null &&
        getRegionLevel(region, data.cities) === highlightedUnassignedLevel;
      const initialAssignmentAnimation = getAssignmentAnimation(initialAssignmentKey, region.id);
      const finalAssignmentAnimation = getAssignmentAnimation(finalAssignmentKey, region.id);
      ctx.beginPath();
      region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
      ctx.closePath();
      if (isBothView) {
        if (isStageTransitionActive && stageTransition) {
          ctx.fillStyle = '#6f829020';
          ctx.fill();

          const previousAllianceTags = stageTransition.fromAssignments.get(region.id) ?? [];
          if (previousAllianceTags.length) {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              previousAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              stageTransition.fromIsInitialStage,
              undefined,
              getRegionAssignmentPatternId(region.id, stageTransition.fromPatternId),
              1 - easedStageTransitionProgress,
            );
          }
          if (finalAllianceTags.length || finalAssignmentAnimation?.kind === 'removal') {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              finalAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              false,
              finalAssignmentAnimation,
              getRegionAssignmentPatternId(region.id, finalStagePatternId),
              easedStageTransitionProgress,
            );
          }
          if (initialAllianceTags.length || initialAssignmentAnimation?.kind === 'removal') {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              initialAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              true,
              initialAssignmentAnimation,
              getRegionAssignmentPatternId(region.id, initialStagePatternId),
              easedStageTransitionProgress,
            );
          }
        } else {
          if (finalAllianceTags.length) {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              finalAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              false,
              finalAssignmentAnimation,
              getRegionAssignmentPatternId(region.id, finalStagePatternId),
            );
          } else if (!initialAllianceTags.length) {
            ctx.fillStyle = '#6f829020';
            ctx.fill();
          }
          if (!finalAllianceTags.length && finalAssignmentAnimation?.kind === 'removal') {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              finalAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              false,
              finalAssignmentAnimation,
              getRegionAssignmentPatternId(region.id, finalStagePatternId),
            );
          }
          if (initialAllianceTags.length || initialAssignmentAnimation?.kind === 'removal') {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              initialAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              true,
              initialAssignmentAnimation,
              getRegionAssignmentPatternId(region.id, initialStagePatternId),
            );
          }
        }
        ctx.beginPath();
        region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
        ctx.closePath();
        ctx.strokeStyle = regionBorderColor;
        ctx.lineWidth = showRegionAllianceLabels && activeAllianceTag
          ? (isSelected ? 3 : 2.5) / view.scale
          : (isSelected ? 3 : isHovered ? 1.5 : 1) / view.scale;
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
          ctx.strokeStyle = regionBorderColor;
          ctx.lineWidth = showRegionAllianceLabels && activeAllianceTag ? 2 / view.scale : 5 / view.scale;
          ctx.shadowColor = highlightColor;
          ctx.shadowBlur = showRegionAllianceLabels && activeAllianceTag ? 0 : 28;
          if (!showRegionAllianceLabels || !activeAllianceTag) ctx.stroke();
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
          ctx.strokeStyle = regionBorderColor;
          ctx.lineWidth = 5 / view.scale;
          ctx.shadowColor = '#00aaff';
          ctx.shadowBlur = 28;
          ctx.stroke();
          ctx.restore();
        }
      } else {
        if (isStageTransitionActive && stageTransition) {
          ctx.fillStyle = isUnassignedLevelHighlighted
            ? 'rgba(0, 174, 255, 0.28)'
            : '#6f829020';
          ctx.fill();

          const previousAllianceTags = stageTransition.fromAssignments.get(region.id) ?? [];
          if (previousAllianceTags.length) {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              previousAllianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              stageTransition.fromIsInitialStage,
              undefined,
              getRegionAssignmentPatternId(region.id, stageTransition.fromPatternId),
              1 - easedStageTransitionProgress,
            );
          }
          const assignmentAnimation = getAssignmentAnimation(activeAssignmentKey, region.id);
          if (allianceTags.length || assignmentAnimation?.kind === 'removal') {
            drawRegionAllianceSegments(
              ctx,
              region.points,
              allianceTags,
              (tag) => getAllianceColor(tag),
              view.scale,
              selectedStageMode?.kind === 'initial',
              assignmentAnimation,
              getRegionAssignmentPatternId(
                region.id,
                showAssignmentPatterns && isPersonalMap ? selectedPersonalMode?.patternId : undefined,
              ),
              easedStageTransitionProgress,
            );
          }
        } else if (allianceTags.length) {
          drawRegionAllianceSegments(
            ctx,
            region.points,
            allianceTags,
            (tag) => getAllianceColor(tag),
            view.scale,
            false,
            getAssignmentAnimation(activeAssignmentKey, region.id),
          );
        } else {
          ctx.fillStyle = isUnassignedLevelHighlighted
            ? 'rgba(0, 174, 255, 0.28)'
            : '#6f829020';
          ctx.fill();
        }
        const assignmentAnimation = getAssignmentAnimation(activeAssignmentKey, region.id);
        if (!isStageTransitionActive && !allianceTags.length && assignmentAnimation?.kind === 'removal') {
          drawRegionAllianceSegments(
            ctx,
            region.points,
            allianceTags,
            (tag) => getAllianceColor(tag),
            view.scale,
            false,
            assignmentAnimation,
          );
        }
        // Fill helpers leave their clipping rectangle as the current path.
        ctx.beginPath();
        region.points.forEach((point, index) => index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y));
        ctx.closePath();
      }
      if (!isBothView) {
        if (isAllianceHighlighted) {
          ctx.save();
          ctx.fillStyle = getAllianceColor(viewingAllianceTag ?? '');
          ctx.globalAlpha = allianceGlowPulse * 0.5;
          ctx.fill();
          ctx.globalAlpha = allianceGlowPulse;
          ctx.strokeStyle = regionBorderColor;
          ctx.lineWidth = showRegionAllianceLabels && activeAllianceTag ? 2 / view.scale : 5 / view.scale;
          ctx.shadowColor = getAllianceColor(viewingAllianceTag ?? '');
          ctx.shadowBlur = showRegionAllianceLabels && activeAllianceTag ? 0 : 28;
          if (!showRegionAllianceLabels || !activeAllianceTag) ctx.stroke();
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
          ctx.strokeStyle = regionBorderColor;
          ctx.lineWidth = showRegionAllianceLabels && activeAllianceTag
            ? (isSelected ? 3 : 2) / view.scale
            : (isSelected ? 3 : 1) / view.scale;
          ctx.stroke();
        }
      }
      if (
        (showAssignmentPatterns || fixedOuterRegionPatternId)
        && !isBothView
        && !isStageTransitionActive
        && allianceTags.length
      ) {
        const regionPatternId = getRegionAssignmentPatternId(
          region.id,
          selectedPersonalMode?.patternId,
        );
        if (regionPatternId) {
          drawRegionPattern(ctx, region.points, regionPatternId, view.scale);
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

    for (const highlight of regionHighlights) {
      ctx.save();
      if (highlight.fill) {
        ctx.fillStyle = highlight.fill;
        ctx.fillRect(
          highlight.box.left,
          highlight.box.top,
          highlight.box.right - highlight.box.left,
          highlight.box.bottom - highlight.box.top,
        );
      }
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      ctx.rect(
        highlight.box.left + 2 / view.scale,
        highlight.box.top + 2 / view.scale,
        highlight.box.right - highlight.box.left - 4 / view.scale,
        highlight.box.bottom - highlight.box.top - 4 / view.scale,
      );
      ctx.clip();
      ctx.strokeStyle = highlight.border;
      ctx.lineWidth = 2 / view.scale;
      ctx.setLineDash([8 / view.scale, 6 / view.scale]);
      ctx.stroke();
      ctx.restore();
    }

    for (const { group, segments } of capitalMapAllianceGroupBoundaries) {
      if (group.regionIds.every((regionId) =>
        structureTargets.some((target) => target.region.id === regionId))) continue;
      const isSelectedAllianceGroup = showRegionAllianceLabels &&
        viewingAllianceTag !== null &&
        group.allianceTags.includes(viewingAllianceTag);
      ctx.save();
      ctx.beginPath();
      for (const { start, end } of segments) {
        ctx.moveTo(start.x, start.y);
        ctx.lineTo(end.x, end.y);
      }
      const selectedAllianceColor = isSelectedAllianceGroup && viewingAllianceTag !== null
        ? getAllianceColor(viewingAllianceTag)
        : null;
      ctx.strokeStyle = volcanoStructureTargets.length > 0 ? VOLCANO_MAP_BORDER_COLOR : '#ffffff';
      ctx.globalAlpha = selectedAllianceColor ? allianceGlowPulse : 1;
      ctx.lineWidth = (selectedAllianceColor ? 5 : showRegionAllianceLabels ? 2.5 : 1) / view.scale;
      if (selectedAllianceColor) {
        ctx.shadowColor = selectedAllianceColor;
        ctx.shadowBlur = 28;
      }
      ctx.stroke();
      ctx.restore();
    }

    const selectedRegionIdsToOutline = new Set(selectedRegionIds);
    if (selection) selectedRegionIdsToOutline.add(selection.id);
    for (const region of assignmentRegions) {
      if (!selectedRegionIdsToOutline.has(region.id)) continue;
      if (structureTargets.some((target) => target.region.id === region.id)) continue;
      ctx.save();
      ctx.beginPath();
      region.points.forEach((point, index) => {
        if (index === 0) ctx.moveTo(point.x, point.y);
        else ctx.lineTo(point.x, point.y);
      });
      ctx.closePath();
      ctx.fillStyle = `rgba(56, 189, 248, ${0.035 + selectedRegionGlowPulse * 0.055})`;
      ctx.fill();
      ctx.globalAlpha = 0.55 + selectedRegionGlowPulse * 0.35;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = (8 + selectedRegionGlowPulse * 12) / view.scale;
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = (4 + selectedRegionGlowPulse * 2) / view.scale;
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.5 / view.scale;
      ctx.stroke();
      ctx.restore();
    }

    const allianceTagFontSize = (window.matchMedia('(max-width: 680px)').matches ? 14 : 12)
      * (isExport && showRegionAllianceLabels ? 1.5 : 1);
    for (const city of data.cities) {
      if (structureTargets.some((target) => target.city.id === city.id)) continue;
      const region = getCityRegion(city.regionId, city.id, data.regions, data.cities);
      let allianceTagLabel: string | undefined;
      if (!showRegionAllianceLabels && isPersonalMap && region && city.level !== undefined) {
        const getAllianceLabels = (allianceIds: string[]) => allianceIds
          .map((allianceId) => getPersonalMapAllianceTag(allianceId, personalMap?.alliances ?? []))
          .filter((tag): tag is string => tag !== null);
        if (isBothView) {
          const initialTags = getAllianceLabels(initialAssignmentSet.get(region.id) ?? []);
          const finalTags = getAllianceLabels(finalAssignmentSet.get(region.id) ?? []);
          if (initialTags.length || finalTags.length) {
          allianceTagLabel = Array.from(new Set([...initialTags, ...finalTags])).join(' / ');
          }
        } else {
          allianceTagLabel = getAllianceLabels(activeAssignmentSet.get(region.id) ?? []).join(' / ') || undefined;
        }
      }
      drawCityMarking(
        ctx,
        city,
        city.type === 'turret' || isCanyonStructureType(city.type)
          ? city.name
          : t(cityTypeKey(city.type)),
        showCityLabels,
        viewZoom,
        allianceTagLabel,
        view.scale,
        allianceTagFontSize,
      );
    }
    for (const target of visibleStructureTargets) {
      const position = getPlayerHqDisplayPosition(
        target.city,
        playerHqPositionTransitionRef.current,
        window.performance.now(),
      );
      const deltaX = position.x - target.city.x;
      const deltaY = position.y - target.city.y;
      const displayTarget = deltaX === 0 && deltaY === 0
        ? target
        : {
          ...target,
          city: { ...target.city, ...position },
          labelPoint: target.labelPoint
            ? {
              x: target.labelPoint.x + deltaX,
              y: target.labelPoint.y + deltaY,
            }
            : undefined,
        };
      if (isCanyonStructureType(displayTarget.city.type)) {
        drawCityMarking(
          ctx,
          displayTarget.city,
          displayTarget.city.name,
          false,
          viewZoom,
          undefined,
          view.scale,
          allianceTagFontSize,
        );
      }
      const currentTags = activeAssignmentSet.get(displayTarget.region.id) ?? [];
      const displayTags = isBothView
        ? Array.from(new Set([
          ...(initialAssignmentSet.get(displayTarget.region.id) ?? []),
          ...(finalAssignmentSet.get(displayTarget.region.id) ?? []),
        ]))
        : currentTags;
      const displayAllianceTags = displayTags.map(getAllianceDisplayName);
      const isPlayerStructure = displayTarget.city.id.startsWith('player-structure-');
      const isCanyonBeacon = displayTarget.city.type === 'canyon-beacon';
      const allianceTagLabel = isCanyonBeacon
        ? getStructureAssignmentLabel(displayTarget.city.name, displayAllianceTags, false)
        : getStructureAssignmentLabel(
          displayTarget.city.name,
          displayAllianceTags,
          shouldShowStructureNameLabel(
            displayTarget.city,
            hideStructureNameLabelsForTypes,
          ),
        );
      const labelPosition = isCanyonBeacon
        ? 'bottom'
        : displayTarget.city.name === 'Turret 1'
        ? 'top'
        : displayTarget.city.name === 'Turret 3'
          ? 'top-left'
          : 'bottom';
      const labelContext = isPlayerStructure && playerLabelsCtx ? playerLabelsCtx : ctx;
      if (allianceTagLabel) {
        drawStructureLabel(
          labelContext,
          displayTarget.city,
          allianceTagLabel,
          view.scale,
          allianceTagFontSize,
          labelPosition,
          displayTarget.hitScale ?? 1,
          isPlayerStructure ? 11 : displayTarget.hitScale ? 3 : 11,
          displayTarget.labelPoint,
          dpr,
          isPlayerStructure && displayTarget.city.playerImageUrl
            ? (displayTarget.city.width
              * (2 * PLAYER_AVATAR_RIGHT_OFFSET + PLAYER_AVATAR_SIZE - 100)) / 400
            : 0,
        );
      }
    }

    if (showRegionAllianceLabels) {
      for (const group of capitalMapAllianceGroups) {
        const label = group.allianceTags.map(getAllianceDisplayName).join(' / ');
        if (!label) continue;
        const groupRegions = group.regionIds
          .map((regionId) => regionsById.get(regionId))
          .filter((region): region is Region => Boolean(region));
        if (!groupRegions.length) continue;
        if (group.regionIds.every((regionId) =>
          structureTargets.some((target) => target.region.id === regionId))) continue;
        const groupPoints = groupRegions.flatMap((region) => region.points);
        const groupWidth = Math.max(...groupPoints.map(({ x }) => x))
          - Math.min(...groupPoints.map(({ x }) => x));
        const groupHeight = Math.max(...groupPoints.map(({ y }) => y))
          - Math.min(...groupPoints.map(({ y }) => y));
        const desiredFontSize = allianceTagFontSize
          * Math.min(2.5, 1 + 0.3 * Math.log2(group.regionIds.length));
        ctx.font = `700 ${desiredFontSize / view.scale}px Inter, Arial, sans-serif`;
        const measuredWidth = ctx.measureText(label).width * view.scale;
        const availableWidth = groupWidth * view.scale * 0.85;
        const availableHeight = groupHeight * view.scale * 0.35;
        const fontSize = Math.min(
          desiredFontSize,
          measuredWidth > 0 ? desiredFontSize * availableWidth / measuredWidth : desiredFontSize,
          availableHeight,
        );
        if (fontSize <= 0) continue;

        let curvedLabelRendered = false;
        if (curvedAllianceLabels) {
          for (const target of visibleStructureTargets) {
            const matchesAssignment = groupRegions.some((region) =>
              target.sectorRegions?.some((sectorRegion) => sectorRegion.id === region.id));
            if (!matchesAssignment) continue;
            const curvedPolygons = groupRegions;
            const sectorPoints = groupRegions.flatMap((region) => region.points);
            const sectorMinX = Math.min(...sectorPoints.map(({ x }) => x));
            const sectorMaxX = Math.max(...sectorPoints.map(({ x }) => x));
            const sectorMinY = Math.min(...sectorPoints.map(({ y }) => y));
            const sectorMaxY = Math.max(...sectorPoints.map(({ y }) => y));
            const sectorWidth = sectorMaxX - sectorMinX;
            const sectorHeight = sectorMaxY - sectorMinY;
            const structureDiameter = Math.max(target.city.width, target.city.height);
            const regionRelativeFontSize = Math.min(
              structureDiameter * 0.18,
              sectorWidth * 0.18,
              sectorHeight * 0.18,
            );
            const curvedFontSize = Math.max(
              7,
              Math.min(fontSize / view.scale, regionRelativeFontSize),
            );
            ctx.save();
            ctx.beginPath();
            for (const region of groupRegions) {
              region.points.forEach((point, index) => {
                if (index === 0) ctx.moveTo(point.x, point.y);
                else ctx.lineTo(point.x, point.y);
              });
              ctx.closePath();
            }
            ctx.clip('evenodd');
            curvedLabelRendered = drawCurvedAllianceLabel({
              ctx,
              text: label,
              polygons: curvedPolygons.map((region) => region.points),
              structureCenter: target.city,
              structureRadius: Math.max(target.city.width, target.city.height) / 2,
              fontSize: curvedFontSize,
              strokeWidth: Math.min(2, fontSize * 0.18) / view.scale,
              structureGap: 1.5,
            });
            ctx.restore();
            if (curvedLabelRendered) break;
          }
          if (!curvedLabelRendered) continue;
        }
        if (curvedLabelRendered) continue;

        ctx.save();
        ctx.beginPath();
        for (const region of groupRegions) {
          region.points.forEach((point, index) => {
            if (index === 0) ctx.moveTo(point.x, point.y);
            else ctx.lineTo(point.x, point.y);
          });
          ctx.closePath();
        }
        ctx.clip('evenodd');
        ctx.font = `700 ${fontSize / view.scale}px Inter, Arial, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = '#263747';
        ctx.lineWidth = Math.min(2, fontSize * 0.18) / view.scale;
        const labelCenter = allianceGroupLabelCenters.get(group.regionIds.join('\u001f')) ?? group.center;
        ctx.strokeText(label, labelCenter.x, labelCenter.y);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(label, labelCenter.x, labelCenter.y);
        ctx.restore();
      }
    }
    const highlightedStructureIds = new Set([
      ...selectedStructureIds,
      ...recentlyAddedPlayerStructureIds,
    ]);
    for (const city of data.cities) {
      if (city.type === 'canyon-beacon' || !highlightedStructureIds.has(city.id)) continue;
      ctx.save();
      ctx.beginPath();
      ctx.arc(city.x, city.y, Math.max(city.width, city.height) * 0.64, 0, Math.PI * 2);
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3 / view.scale;
      ctx.shadowColor = '#38bdf8';
      ctx.shadowBlur = 12 / view.scale;
      ctx.stroke();
      ctx.restore();
    }
  }, [activeAssignmentKey, activeAssignmentSet, allianceGroupLabelCenters, assignmentRegions, assignmentSets, assignmentStage, capitalMapAllianceGroupBoundaries, capitalMapAllianceGroups, capitalMapRegionAdjacencies, curvedAllianceLabels, data, finalAssignmentKey, finalAssignmentSet, finalStagePatternId, getAllianceColor, getAllianceDisplayName, getView, highlightedUnassignedLevel, hover, initialAssignmentKey, initialAssignmentSet, initialStagePatternId, isBothView, isPersonalMap, mapMode, personalMap?.alliances, previewModeId, readOnly, recentlyAddedPlayerStructureIds, regionHighlights, regionsById, selectedPersonalMode, selectedStageMode, selectedRegionIds, selectedStructureIds, selection, showAssignmentPatterns, showMapFrame, showRegionAllianceLabels, showRegionBorders, structureTargets, visibleStructureTargets, t, tutorialHighlightAssignmentRegion, unassignableCentralRegionId, viewingAllianceTag, zoom]);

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
      const viewScale = Math.min(
        (exportCanvas.width - 2) / data.mapWidth,
        (exportCanvas.height - 2) / data.mapHeight,
      );
      const exportView: MapStructureView = {
        scale: viewScale,
        offsetX: (exportCanvas.width - data.mapWidth * viewScale) / 2,
        offsetY: (exportCanvas.height - data.mapHeight * viewScale) / 2,
      };
      redraw(exportCanvas, true);
      threeStructuresRef.current?.renderToCanvas(exportCanvas, exportView);
      return exportCanvas;
    };
    return () => {
      exportCanvasRef.current = null;
    };
  }, [data.mapHeight, data.mapWidth, exportCanvasRef, redraw]);

  useLayoutEffect(() => {
    redraw();
  }, [redraw]);

  useEffect(() => () => {
    clearZoomSliderCollapseTimeout();
    clearZoomHoldTimers();
  }, []);

  useEffect(() => {
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const animateAllianceGlow = !prefersReducedMotion &&
      (Boolean(viewingAllianceTag) || highlightedUnassignedLevel !== null);
    const hasSelectedMapRegion = selectedRegionIds.some((regionId) =>
      !structureTargets.some((target) => target.region.id === regionId)) ||
      Boolean(selection && !structureTargets.some((target) => target.region.id === selection.id));
    const animateSelectedRegions = !prefersReducedMotion &&
      hasSelectedMapRegion;
    const hasActiveAssignmentAnimations = () => {
      const now = window.performance.now();
      for (const [key, animation] of assignmentAnimationsRef.current) {
        if (now - animation.startedAt >= ASSIGNMENT_ANIMATION_DURATION) {
          assignmentAnimationsRef.current.delete(key);
        }
      }
      return assignmentAnimationsRef.current.size > 0;
    };
    const hasActiveStageTransition = () => {
      const transition = stageViewTransitionRef.current;
      if (!transition) return false;
      if (window.performance.now() - transition.startedAt >= STAGE_TRANSITION_DURATION) {
        stageViewTransitionRef.current = null;
        return false;
      }
      return true;
    };
    const hasActivePlayerHqPositionTransition = () => {
      const transition = playerHqPositionTransitionRef.current;
      if (!transition?.fromPositions.size) return false;
      if (
        window.performance.now() - transition.startedAt >=
        PLAYER_HQ_POSITION_TRANSITION_DURATION_MS
      ) {
        playerHqPositionTransitionRef.current = null;
        return false;
      }
      return true;
    };
    if (
      !animateAllianceGlow &&
      !animateSelectedRegions &&
      !hasActiveAssignmentAnimations() &&
      !hasActiveStageTransition() &&
      !hasActivePlayerHqPositionTransition()
    ) return;
    let frameId = 0;
    const animate = () => {
      redraw();
      if (
        animateAllianceGlow ||
        animateSelectedRegions ||
        hasActiveAssignmentAnimations() ||
        hasActiveStageTransition() ||
        hasActivePlayerHqPositionTransition()
      ) {
        frameId = window.requestAnimationFrame(animate);
      }
    };
    frameId = window.requestAnimationFrame(animate);
    return () => window.cancelAnimationFrame(frameId);
  }, [
    assignmentStage,
    compare,
    highlightedUnassignedLevel,
    redraw,
    selectedModeId,
    selectedRegionIds,
    selection,
    structureTargets,
    viewingAllianceTag,
  ]);

  useEffect(() => {
    const observer = new ResizeObserver(() => {
      setPan((current) => constrainPan(current, zoom));
      redraw();
    });
    if (stageRef.current) observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, [constrainPan, redraw, zoom]);

  useEffect(() => {
    if (personalMap) {
      const nextSets: Record<string, Map<string, string[]>> = {
        initial: new Map(),
        final: new Map(),
      };
      for (const mode of personalMap.modes) {
        const assignments = assignmentsToMap(mode.assignments.map(({ regionId, allianceId }) => ({
          regionId,
          allianceTags: [allianceId],
        })));
        nextSets[mode.id] = assignments;
        if (mode.kind === 'initial' || mode.kind === 'final') {
          nextSets[mode.kind] = assignments;
        }
      }
      assignmentSetsRef.current = nextSets;
      setAssignmentSets(nextSets);
      return;
    }
    if (!mapAssignmentsLoaded || !mapAssignmentsData || mapAssignmentsLoadedRef.current) return;
    mapAssignmentsLoadedRef.current = true;
    const nextSets: Record<string, Map<string, string[]>> = {
      initial: assignmentsToMap(mapAssignmentsData.initialAssignments),
      final: assignmentsToMap(mapAssignmentsData.finalAssignments),
    };
    assignmentSetsRef.current = nextSets;
    setAssignmentSets(nextSets);
  }, [mapAssignmentsData, mapAssignmentsLoaded, personalMap?.id, personalMap?.modes]);

  useEffect(() => () => {
    if (cursorUpdateFrameRef.current !== null) {
      window.cancelAnimationFrame(cursorUpdateFrameRef.current);
    }
  }, []);

  const dismissAssignment = useCallback(() => {
    setAssignmentPopup(null);
    setSelection(null);
    setSelectedRegionIds([]);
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
    if (compare) return;
    const mapPoint = screenToMap(clientX, clientY);
    const region = hitTest(mapPoint);
    if (
      region
      && !showStructureAssignmentPopup
      && structureTargets.some(({ region: targetRegion }) => targetRegion.id === region.id)
    ) {
      setSelection(region);
      setAssignmentPopup(null);
      setSelectedRegionIds([]);
      return;
    }
    if (region && mapAssignmentsLoaded && stageRef.current) {
      const bounds = stageRef.current.getBoundingClientRect();
      const anchorX = clientX - bounds.left;
      const anchorY = clientY - bounds.top;
      const selectedRegionIndex = selectedRegionIds.indexOf(region.id);
      if (selectedRegionIndex >= 0) {
        const remainingRegionIds = selectedRegionIds.filter((regionId) => regionId !== region.id);
        setSelectedRegionIds(remainingRegionIds);
        if (!remainingRegionIds.length) {
          setSelection(null);
          setAssignmentPopup(null);
          return;
        }
        const nextActiveRegionId = assignmentPopup?.regionId === region.id
          ? remainingRegionIds[remainingRegionIds.length - 1]
          : assignmentPopup?.regionId ?? remainingRegionIds[remainingRegionIds.length - 1];
        const nextActiveRegion = assignmentRegions.find(({ id }) => id === nextActiveRegionId);
        if (!nextActiveRegion) return;
        const keepPosition = assignmentPopup?.pinned ?? false;
        setSelection({ id: nextActiveRegion.id });
        setAssignmentPopup({
          regionId: nextActiveRegion.id,
          mapPoint: nextActiveRegion.id === region.id ? mapPoint : getRegionCenter(nextActiveRegion),
          x: keepPosition && assignmentPopup ? assignmentPopup.x : anchorX + 12,
          y: keepPosition && assignmentPopup ? assignmentPopup.y : anchorY + 12,
          anchorX,
          anchorY,
          pinned: keepPosition,
          manuallyPositioned: keepPosition,
        });
        return;
      }
      const structureRegionIds = new Set(structureTargets.map(({ region: structureRegion }) =>
        structureRegion.id));
      const nextSelectedRegionIds = getStructureAwareRegionSelection(
        selectedRegionIds,
        region.id,
        structureRegionIds,
        allowMultiRegionAssignment,
      );
      setSelection(region);
      setSelectedRegionIds(nextSelectedRegionIds);
      const keepPosition = assignmentPopup?.pinned ?? false;
      setAssignmentPopup({
        regionId: region.id,
        mapPoint,
        x: keepPosition && assignmentPopup ? assignmentPopup.x : anchorX + 12,
        y: keepPosition && assignmentPopup ? assignmentPopup.y : anchorY + 12,
        anchorX,
        anchorY,
        pinned: keepPosition,
        manuallyPositioned: keepPosition,
      });
    } else {
      setSelection(region);
      setAssignmentPopup(null);
      setSelectedRegionIds([]);
    }
  };

  const handlePointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);
    activePointersRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    pointerStartPositionsRef.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const mapPoint = screenToMap(event.clientX, event.clientY);
    const hitStructureId = draggableStructures
      ? threeStructuresRef.current?.hitTestMapPoint(mapPoint)
      : null;
    const target = draggableStructures
      ? (hitStructureId
        ? structureTargets.find((candidate) =>
          candidate.city.id === hitStructureId && canDragStructure(candidate.city))
        : undefined)
        ?? structureTargets.find((candidate) =>
          canDragStructure(candidate.city) && isPointInStructureTarget(mapPoint, candidate))
      : undefined;
    if (target) {
      const selectionModifier = event.shiftKey || event.ctrlKey || event.metaKey;
      const selectedIds = selectedStructureIds.includes(target.city.id)
        ? selectedStructureIds
        : selectionModifier
          ? [...selectedStructureIds, target.city.id]
          : [target.city.id];
      const dragCityIds = [...new Set(selectedIds)].filter((cityId) => {
        const city = data.cities.find((candidate) => candidate.id === cityId);
        return city !== undefined && canDragStructure(city);
      });
      const startPositions = Object.fromEntries(data.cities
        .filter((city) => dragCityIds.includes(city.id))
        .map(({ id, x, y }) => [id, { x, y }]));
      structureDragRef.current = {
        cityIds: dragCityIds,
        clickedCityId: target.city.id,
        pointerId: event.pointerId,
        startClient: { x: event.clientX, y: event.clientY },
        startPointerMap: mapPoint,
        startPositions,
        positions: startPositions,
        selectionModifier,
        selectionBeforeDrag: selectedStructureIds,
      };

      setSelectedStructureIds(dragCityIds);
      setDrag(null);
      setIsDraggingStructure(true);
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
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
          setSelectedRegionIds([]);
        }
      }
      setDrag(null);
    } else {
      setDrag({ startX: event.clientX, startY: event.clientY, panX: pan.x, panY: pan.y });
    }
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const placeCanyonBeacon = (letter: string) => {
    const id = `canyon-beacon-${letter}`;
    if (data.cities.some((city) => city.id === id)) return;
    const beaconSize = data.cities.find((city) => city.name === 'Energy Tower')?.width ?? 150;
    const position = {
      x: data.mapWidth / 2
        + (['A', 'B', 'C', 'D'].indexOf(letter) - 1.5) * beaconSize * 1.2,
      y: data.mapHeight / 2,
    };
    const beacon: City = {
      id,
      name: letter,
      type: 'canyon-beacon',
      x: position.x,
      y: position.y,
      width: beaconSize,
      height: beaconSize,
      allianceId: null,
      regionId: null,
    };
    setData((current) => ({ ...current, cities: [...current.cities, beacon] }));
    onCanyonBeaconPlace?.(id, position);
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    updateCursorPosition(event.clientX, event.clientY, event.currentTarget);
    const structureDrag = structureDragRef.current;
    if (structureDrag?.pointerId === event.pointerId) {
      if (Math.hypot(
        event.clientX - structureDrag.startClient.x,
        event.clientY - structureDrag.startClient.y,
      ) <= 5) return;
      const mapPoint = screenToMap(event.clientX, event.clientY);
      const desiredDelta = {
        x: mapPoint.x - structureDrag.startPointerMap.x,
        y: mapPoint.y - structureDrag.startPointerMap.y,
      };
      const startingPositions = Object.values(structureDrag.startPositions);
      const minX = Math.min(...startingPositions.map(({ x }) => x));
      const maxX = Math.max(...startingPositions.map(({ x }) => x));
      const minY = Math.min(...startingPositions.map(({ y }) => y));
      const maxY = Math.max(...startingPositions.map(({ y }) => y));
      const delta = {
        x: Math.max(-minX, Math.min(data.mapWidth - maxX, desiredDelta.x)),
        y: Math.max(-minY, Math.min(data.mapHeight - maxY, desiredDelta.y)),
      };
      structureDrag.positions = Object.fromEntries(
        Object.entries(structureDrag.startPositions).map(([cityId, position]) => [
          cityId,
          { x: position.x + delta.x, y: position.y + delta.y },
        ]),
      );
      setData((current) => ({
        ...current,
        cities: current.cities.map((city) => {
          const position = structureDrag.positions[city.id];
          return position ? { ...city, ...position } : city;
        }),
      }));
      return;
    }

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
    const structureDrag = structureDragRef.current;
    if (structureDrag?.pointerId === event.pointerId) {
      const isTap = isMapPointerTap(
        pointerStartPositionsRef.current.get(event.pointerId),
        { x: event.clientX, y: event.clientY },
        event.pointerType,
        event.button,
      );
      const moved = structureDrag.cityIds.some((cityId) => {
        const start = structureDrag.startPositions[cityId];
        const position = structureDrag.positions[cityId];
        return start.x !== position.x || start.y !== position.y;
      });
      if (moved && !isTap) {
        const primaryCityId = structureDrag.clickedCityId;
        const positions = Object.fromEntries(data.cities.map(({ id, x, y }) => [
          id,
          structureDrag.positions[id] ?? { x, y },
        ]));
        onStructurePositionChange?.(
          primaryCityId,
          structureDrag.positions[primaryCityId],
          positions,
        );
      }
      structureDragRef.current = null;
      setIsDraggingStructure(false);
      pointerStartPositionsRef.current.delete(event.pointerId);
      activePointersRef.current.delete(event.pointerId);
      setDrag(null);
      if (isTap) {
        if (structureDrag.selectionModifier) {
          setSelectedStructureIds(structureDrag.selectionBeforeDrag.includes(
            structureDrag.clickedCityId,
          )
            ? structureDrag.selectionBeforeDrag.filter((cityId) =>
              cityId !== structureDrag.clickedCityId)
            : [...structureDrag.selectionBeforeDrag, structureDrag.clickedCityId]);
        } else {
          setSelectedStructureIds([structureDrag.clickedCityId]);
          openAssignmentAt(event.clientX, event.clientY);
        }
      } else {
        setSelectedStructureIds([]);
        const draggedPlayerStructureIds = structureDrag.cityIds.filter((cityId) =>
          recentlyAddedPlayerStructureIds.has(cityId));
        if (draggedPlayerStructureIds.length) {
          setRecentlyAddedPlayerStructureIds((current) => {
            const next = new Set(current);
            draggedPlayerStructureIds.forEach((cityId) => next.delete(cityId));
            return next;
          });
          draggedPlayerStructureIds.forEach((cityId) => {
            const timeoutId = playerStructureHighlightTimeoutsRef.current.get(cityId);
            if (timeoutId !== undefined) window.clearTimeout(timeoutId);
            playerStructureHighlightTimeoutsRef.current.delete(cityId);
          });
        }
      }
      return;
    }
    const pointerStart = pointerStartPositionsRef.current.get(event.pointerId);
    const wasPinch = pinchGestureRef.current;
    const isTap = isMapPointerTap(
      pointerStart,
      { x: event.clientX, y: event.clientY },
      event.pointerType,
      event.button,
    );
    if (isTap && !wasPinch) {
      if (readOnly) {
        setSelection(hitTest(screenToMap(event.clientX, event.clientY)));
      } else if (!compare) {
        setSelectedStructureIds([]);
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
    const structureDrag = structureDragRef.current;
    if (structureDrag?.pointerId === event.pointerId) {
      const moved = structureDrag.cityIds.some((cityId) => {
        const start = structureDrag.startPositions[cityId];
        const position = structureDrag.positions[cityId];
        return start.x !== position.x || start.y !== position.y;
      });
      if (moved) {
        const primaryCityId = structureDrag.clickedCityId;
        const positions = Object.fromEntries(data.cities.map(({ id, x, y }) => [
          id,
          structureDrag.positions[id] ?? { x, y },
        ]));
        onStructurePositionChange?.(
          primaryCityId,
          structureDrag.positions[primaryCityId],
          positions,
        );
        setSelectedStructureIds([]);
        const draggedPlayerStructureIds = structureDrag.cityIds.filter((cityId) =>
          recentlyAddedPlayerStructureIds.has(cityId));
        if (draggedPlayerStructureIds.length) {
          setRecentlyAddedPlayerStructureIds((current) => {
            const next = new Set(current);
            draggedPlayerStructureIds.forEach((cityId) => next.delete(cityId));
            return next;
          });
          draggedPlayerStructureIds.forEach((cityId) => {
            const timeoutId = playerStructureHighlightTimeoutsRef.current.get(cityId);
            if (timeoutId !== undefined) window.clearTimeout(timeoutId);
            playerStructureHighlightTimeoutsRef.current.delete(cityId);
          });
        }
      } else {
        setSelectedStructureIds(structureDrag.cityIds);
      }
      structureDragRef.current = null;
      setIsDraggingStructure(false);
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
    ? assignmentRegions.find((region) => region.id === assignmentPopup.regionId)
    : undefined;
  const getCommonAllianceTags = (assignments: Map<string, string[]>) => {
    if (!selectedRegionIds.length) return [];
    const firstRegionTags = assignments.get(selectedRegionIds[0]) ?? [];
    return firstRegionTags.filter((tag) =>
      selectedRegionIds.every((regionId) => (assignments.get(regionId) ?? []).includes(tag)));
  };
  const areAllSelectedUnassigned = (assignments: Map<string, string[]>) =>
    selectedRegionIds.length > 0 && selectedRegionIds.every((regionId) =>
      (assignments.get(regionId) ?? []).length === 0);
  const selectedRegionData = selection
    ? assignmentRegions.find((region) => region.id === selection.id)
    : undefined;
  const popupRegionAlliance = popupRegion ? getCommonAllianceTags(activeAssignmentSet) : [];
  const moveAssignmentPopup = useCallback((x: number, y: number) => {
    const stage = stageRef.current;
    const popup = assignmentPopupElementRef.current;
    if (!stage || !popup) return;
    const stageBounds = stage.getBoundingClientRect();
    const popupBounds = popup.getBoundingClientRect();
    const padding = 8;
    const maxX = Math.max(padding, stageBounds.width - popupBounds.width - padding);
    const maxY = Math.max(padding, stageBounds.height - popupBounds.height - padding);
    setAssignmentPopup((current) => current ? {
      ...current,
      x: Math.min(Math.max(padding, x), maxX),
      y: Math.min(Math.max(padding, y), maxY),
      manuallyPositioned: true,
    } : current);
  }, []);

  const toggleAssignmentPopupPin = useCallback(() => {
    setAssignmentPopup((current) => current ? { ...current, pinned: !current.pinned } : current);
  }, []);

  useLayoutEffect(() => {
    if (!assignmentPopup) return;
    const stage = stageRef.current;
    const popup = assignmentPopupElementRef.current;
    if (!stage || !popup) return;

    const stageBounds = stage.getBoundingClientRect();
    const popupBounds = popup.getBoundingClientRect();
    const padding = 8;
    if (assignmentPopup.pinned || assignmentPopup.manuallyPositioned) {
      const x = Math.min(
        Math.max(padding, assignmentPopup.x),
        Math.max(padding, stageBounds.width - popupBounds.width - padding),
      );
      const y = Math.min(
        Math.max(padding, assignmentPopup.y),
        Math.max(padding, stageBounds.height - popupBounds.height - padding),
      );
      setAssignmentPopup((current) => {
        if (!current || current.regionId !== assignmentPopup.regionId) return current;
        if (Math.abs(current.x - x) < 1 && Math.abs(current.y - y) < 1) return current;
        return { ...current, x, y };
      });
      return;
    }

    const gap = assignmentPopupGap;
    const rightX = assignmentPopup.anchorX + gap;
    const leftX = assignmentPopup.anchorX - popupBounds.width - gap;
    const x = Math.min(
      Math.max(padding, rightX + popupBounds.width <= stageBounds.width - padding ? rightX : leftX),
      Math.max(padding, stageBounds.width - popupBounds.width - padding),
    );
    const spaceBelow = stageBounds.height - assignmentPopup.anchorY - gap - padding;
    const spaceAbove = assignmentPopup.anchorY - gap - padding;
    const placeBelow = popupBounds.height <= spaceBelow || spaceBelow >= spaceAbove;
    const preferredY = placeBelow
      ? assignmentPopup.anchorY + gap
      : assignmentPopup.anchorY - popupBounds.height - gap;
    const y = Math.min(
      Math.max(padding, preferredY),
      Math.max(padding, stageBounds.height - popupBounds.height - padding),
    );

    setAssignmentPopup((current) => {
      if (!current || current.regionId !== assignmentPopup.regionId) return current;
      if (Math.abs(current.x - x) < 1 && Math.abs(current.y - y) < 1) return current;
      return { ...current, x, y };
    });
  }, [
    assignmentPopup,
    assignmentPopupGap,
    popupRegionAlliance.join(','),
    allianceData,
    isAllianceError,
    isAllianceLoading,
    mapMode,
    selectedRegionIds,
  ]);
  const selectedRegion = selectedRegionData
    ? {
      ...selectedRegionData,
      allianceId: activeAssignmentSet.get(selectedRegionData.id)?.[0] ?? null,
    }
    : undefined;
  const initialSelectedAllianceTag = selectedRegionData
    ? initialAssignmentSet.get(selectedRegionData.id) ?? []
    : [];
  const finalSelectedAllianceTag = selectedRegionData
    ? finalAssignmentSet.get(selectedRegionData.id) ?? []
    : [];
  const selectedRegionCity = selectedRegion
    ? getRegionPrimaryCity(selectedRegion, assignmentCities)
    : undefined;
  const selectedBossEventMode = getCanyonBossEventMode(selectedStageMode?.name);
  const selectedStructureObjectiveDetails = showCanyonStructureDetails && selectedRegionCity
    ? selectedRegionCity.type === 'mutant-brute'
      ? selectedBossEventMode
        ? CANYON_BOSS_OBJECTIVE_KEYS[selectedBossEventMode]
        : undefined
      : CANYON_STRUCTURE_OBJECTIVE_KEYS[selectedRegionCity.type]
    : undefined;
  const selectedRegionLevel = selectedRegion
    ? getRegionLevel(selectedRegion, assignmentCities)
    : undefined;
  const selectedRegionName = selectedRegionCity && selectedRegionLevel !== undefined
    ? t('pages.leadership.map.levelCity', {
      level: selectedRegionLevel,
      city: selectedRegionCity.name,
    })
    : selectedRegionCity?.name ?? (selectedRegion ? regionDisplayName(selectedRegion.name, t) : '');
  const getAssignmentDisplayName = (allianceIds: readonly string[]) => {
    if (!allianceIds.length) return t('pages.leadership.map.unassigned');
    return allianceIds.map((allianceId) => {
      const alliance = allianceData?.find((item) => item.tag === allianceId);
      if (isPersonalMap) return alliance?.name ?? allianceId;
      return alliance ? `${alliance.tag} ${alliance.name}` : allianceId;
    }).join(', ');
  };
  const currentAllianceName = getAssignmentDisplayName(
    selectedRegion ? activeAssignmentSet.get(selectedRegion.id) ?? [] : [],
  );
  const viewingAlliance = viewingAllianceTag
    ? allianceData?.find((alliance) => alliance.tag === viewingAllianceTag)
    : undefined;
  const viewingAllianceLabel = viewingAlliance
    ? isPersonalMap ? viewingAlliance.name : `${viewingAlliance.tag} ${viewingAlliance.name}`
    : isPersonalMap ? '' : viewingAllianceTag;
  const viewingAllianceStage = getAllianceDetailsAssignmentStage(isBothView ? 'both' : activeAssignmentStage);
  const viewingAllianceAssignmentSet = isBothView
    ? finalAssignmentSet
    : activeAssignmentSet;
  const viewingAllianceRegions = viewingAllianceTag
    ? assignmentRegions
      .filter((region) => (viewingAllianceAssignmentSet.get(region.id) ?? []).includes(viewingAllianceTag))
      .sort((first, second) =>
        (getRegionLevel(second, assignmentCities) ?? 0) - (getRegionLevel(first, assignmentCities) ?? 0))
    : [];
  const viewingAllianceLevelCounts = new Map<number, number>();
  for (const region of viewingAllianceRegions) {
    const level = getRegionLevel(region, assignmentCities);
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
    const level = getRegionLevel(region, assignmentCities);
    const buff = level === undefined ? undefined : CITY_CAPTURE_BUFFS[level];
    if (buff) viewingAllianceBuffTotals[buff.type] += buff.percent;
  }
  const viewingAllianceBuffTotalEntries = Object.entries(viewingAllianceBuffTotals)
    .filter(([, percent]) => percent > 0) as [CityCaptureBuffType, number][];
  const viewingAllianceRegionDetails = viewingAllianceRegions.map((region) => {
    const primaryCity = getRegionPrimaryCity(region, assignmentCities);
    const level = getRegionLevel(region, assignmentCities);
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
  const markPlayerStructureAsNew = (playerId: string) => {
    const structureId = `player-structure-${playerId}`;
    const previousTimeout = playerStructureHighlightTimeoutsRef.current.get(structureId);
    if (previousTimeout !== undefined) window.clearTimeout(previousTimeout);
    setRecentlyAddedPlayerStructureIds((current) => new Set(current).add(structureId));
    const timeoutId = window.setTimeout(() => {
      setRecentlyAddedPlayerStructureIds((current) => {
        if (!current.has(structureId)) return current;
        const next = new Set(current);
        next.delete(structureId);
        return next;
      });
      playerStructureHighlightTimeoutsRef.current.delete(structureId);
    }, PLAYER_HQ_HIGHLIGHT_DURATION_MS);
    playerStructureHighlightTimeoutsRef.current.set(structureId, timeoutId);
  };
  const selectViewingAlliance = (tag: string) => {
    const nextTag = viewingAllianceTag === tag ? null : tag;
    setViewingAllianceTag(nextTag);
    setSelectedStructureIds(
      playerCentric && nextTag ? [`player-structure-${nextTag}`] : [],
    );
    setIsAllianceDetailsOpen(false);
    setIsAllianceSummaryExpanded(false);
    setAssignmentPopup(null);
    setSelectedRegionIds([]);
    setSelection(null);
  };
  const legendRegions = isBothView
    ? assignmentRegions.flatMap((region) => Array.from(new Set([
      ...(initialAssignmentSet.get(region.id) ?? []),
      ...(finalAssignmentSet.get(region.id) ?? []),
    ]))
      .map((allianceId) => ({ ...region, allianceId })))
    : assignmentRegions.flatMap((region) =>
      (activeAssignmentSet.get(region.id) ?? [])
        .map((allianceId) => ({ ...region, allianceId })));
  const legendGroups = groupRegionsByAlliance(legendRegions, allianceData ?? []);
  const exportLegendEntries = useMemo(() => legendGroups.map((group) => {
    const allianceKey = group.tag ?? group.id;
    return {
      tag: isPersonalMap
        ? getPersonalMapAllianceTag(allianceKey, personalMap?.alliances ?? []) ?? allianceKey
        : allianceKey,
      count: String(group.regions.length),
      color: group.color,
    };
  }), [isPersonalMap, legendGroups, personalMap?.alliances]);
  useEffect(() => {
    if (!legendEntriesRef) return undefined;
    legendEntriesRef.current = exportLegendEntries;
    return () => {
      legendEntriesRef.current = null;
    };
  }, [exportLegendEntries, legendEntriesRef]);

  useEffect(() => {
    if (hasInitializedViewingAlliance.current) return;
    if (!legendGroups.length) return;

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
    } else if (requestedLegend) {
      setViewingAllianceTag(null);
    }
  }, [isPersonalMap, legendGroups, personalMap?.alliances]);

  useEffect(() => {
    const url = new URL(window.location.href);
    url.searchParams.set(
      MAP_MODE_QUERY_PARAM,
      selectedPersonalModeQueryValue ?? mapMode,
    );
    const legendQueryValue = isPersonalMap
      ? personalMap?.alliances.find((alliance) => alliance.id === viewingAllianceTag)?.tag
      : viewingAllianceTag;
    if (legendQueryValue) {
      url.searchParams.set(MAP_LEGEND_QUERY_PARAM, legendQueryValue);
    } else {
      url.searchParams.delete(MAP_LEGEND_QUERY_PARAM);
    }
    window.history.replaceState(window.history.state, '', url);
  }, [
    isPersonalMap,
    mapMode,
    personalMap?.alliances,
    selectedPersonalModeQueryValue,
    viewingAllianceTag,
  ]);

  const unassignedRegionsByLevel = Array.from({ length: 6 }, (_, index) => {
    const level = index + 1;
    const count = assignmentRegions.filter((region) =>
      (isBothView
        ? isUnassignedInBothStages(region.id, initialAssignmentSet, finalAssignmentSet)
        : (activeAssignmentSet.get(region.id)?.length ?? 0) === 0) &&
      getRegionLevel(region, assignmentCities) === level).length;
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

  const assignAlliance = (
    regionId: string,
    allianceId: string | null,
    stageOverride?: MapAssignmentStage,
  ) => {
    if (compare) return;
    const stage = stageOverride ?? activeAssignmentStage;
    const assignmentKey = isPersonalMap
      ? stageOverride === undefined
        ? activeAssignmentKey
        : stage === 'initial' ? initialAssignmentKey : finalAssignmentKey
      : stage;
    if (stageOverride) setAssignmentStage(stageOverride);
    const nextAssignments = new Map(
      [...(assignmentSetsRef.current[assignmentKey] ?? new Map())]
        .filter(([assignedRegionId]) => assignedRegionId !== unassignableCentralRegionId),
    );
    const regionIds = allowMultiRegionAssignment && selectedRegionIds.includes(regionId)
      ? selectedRegionIds
      : [regionId];
    const removeAllianceFromAll = allianceId !== null && regionIds.every((selectedRegionId) =>
      (nextAssignments.get(selectedRegionId) ?? []).includes(allianceId));
    for (const selectedRegionId of regionIds) {
      const currentAllianceIds = nextAssignments.get(selectedRegionId) ?? [];
      const isStructureRegion = structureTargets.some((target) =>
        target.region.id === selectedRegionId);
      const nextAllianceIds = isStructureRegion
        ? toggleStructureAllianceAssignment(currentAllianceIds, allianceId)
        : allianceId === null
          ? []
          : removeAllianceFromAll
            ? currentAllianceIds.filter((currentAllianceId) => currentAllianceId !== allianceId)
            : currentAllianceIds.includes(allianceId)
              ? currentAllianceIds
              : [...currentAllianceIds, allianceId];
      const animationKey = `${assignmentKey}:${selectedRegionId}`;
      const animationKind = nextAllianceIds.length > currentAllianceIds.length
        ? currentAllianceIds.length === 0 ? 'first' : 'additional'
        : nextAllianceIds.length < currentAllianceIds.length ? 'removal' : null;
      if (animationKind) {
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        if (prefersReducedMotion) {
          assignmentAnimationsRef.current.delete(animationKey);
        } else {
          assignmentAnimationsRef.current.set(animationKey, {
            kind: animationKind,
            fromTags: [...currentAllianceIds],
            startedAt: window.performance.now(),
          });
        }
      } else {
        assignmentAnimationsRef.current.delete(animationKey);
      }
      nextAssignments.set(selectedRegionId, nextAllianceIds);
    }
    const nextSets = { ...assignmentSetsRef.current, [assignmentKey]: nextAssignments };
    assignmentSetsRef.current = nextSets;
    setAssignmentSets(nextSets);
    if (allianceId && !data.alliances.some((alliance) => alliance.id === allianceId)) {
      setData((current) => ({
        ...current,
        alliances: [...current.alliances, { id: allianceId, color: getAllianceColor(allianceId) }],
      }));
    }
    if (isPersonalMap) {
      dirtyModesRef.current.add(assignmentKey);
      assignmentVersionsRef.current[assignmentKey] = (assignmentVersionsRef.current[assignmentKey] ?? 0) + 1;
      setDirtyModes(new Set(dirtyModesRef.current));
      setMapSaveState('idle');
      setMapSaveError(null);
      if (localOnly) {
        localDraftDirtyRef.current = true;
        onLocalDraftChange?.();
        if (onSavePersonalAssignments) {
          const assignments = [...nextAssignments]
            .filter(([assignedRegionId]) => assignedRegionId !== unassignableCentralRegionId)
            .flatMap(([assignedRegionId, assignedAllianceIds]) =>
            assignedAllianceIds.map((assignedAllianceId) => ({
              regionId: assignedRegionId,
              allianceId: assignedAllianceId,
            })));
          const version = assignmentVersionsRef.current[assignmentKey];
          void saveQueueRef.current.enqueue(() => onSavePersonalAssignments(
            assignmentKey,
            assignments,
            serverAssignmentVersionsRef.current[assignmentKey],
          )).then((savedMode) => {
            serverAssignmentVersionsRef.current[assignmentKey] = savedMode.assignmentsVersion;
            if (assignmentVersionsRef.current[assignmentKey] === version) {
              dirtyModesRef.current.delete(assignmentKey);
              setDirtyModes(new Set(dirtyModesRef.current));
            }
          }).catch(() => {
            setMapSaveError(t('pages.leadership.map.savedMapSaveFailed'));
            showSaveResult('error');
            toast.error(t('personalMap.autoSaveFailed'));
          });
        }
      }
    } else {
      persistAssignments(stage, assignmentRegions.map((region) => ({
        regionId: region.id,
        allianceTags: nextAssignments.get(region.id) ?? [],
      })));
    }
    if (regionIds.length > 1) dismissAssignment();
  };

  const saveAlliance = async () => {
    if (!allianceDialog) return;
    if (
      !allianceDialog.allianceId
      && personalMap
      && personalMap.alliances.length >= personalMapEntryLimit
    ) {
      setAllianceDialogError(t(playerCentric ? 'personalMap.playerLimit' : 'personalMap.allianceLimit'));
      return;
    }
    const name = normalizePersonalAllianceName(allianceDialog.name);
    const hasPlayerImage = Boolean(playerImageFile)
      || Boolean(playerExistingImageUrl && !playerImageRemoved);
    if (playerCentric && !name && !hasPlayerImage) {
      setAllianceDialogError(t('personalMap.playerDialog.nameOrImageRequired'));
      return;
    }
    const tag = playerCentric
      ? `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`
        .toUpperCase()
        .slice(0, 4)
      : normalizePersonalAllianceTag(allianceDialog.tag);
    const allianceInput = {
      tag,
      name,
      color: playerCentric ? '#718096' : allianceDialog.color.toUpperCase(),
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
      let playerId = allianceDialog.allianceId;
      if (allianceDialog.allianceId) {
        if (!onUpdatePersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
        await onUpdatePersonalAlliance(allianceDialog.allianceId, allianceInput);
      } else {
        if (!onAddPersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
        const createdId = await onAddPersonalAlliance(allianceInput);
        playerId = createdId ?? null;
        if (playerCentric && createdId) markPlayerStructureAsNew(createdId);
      }
      if (playerCentric && playerId && playerImageFile) {
        await savePlayerImage(playerId, playerImageFile);
        setPlayerImageRefresh((version) => version + 1);
      }
      if (playerCentric && playerId && playerImageRemoved) {
        await deletePlayerImage(playerId);
        setPlayerImageRefresh((version) => version + 1);
      }
      if (localOnly) localDraftDirtyRef.current = true;
      setAllianceDialog(null);
      setAllianceActionError(null);
    } catch {
      setAllianceDialogError(null);
      toast.error(t('personalMap.allianceSaveFailed'));
    } finally {
      setAllianceDialogBusy(false);
    }
  };

  const addBulkPlayers = async (files: File[]) => {
    if (!files.length) return;
    if (!onAddPersonalAlliance) {
      setBulkPlayersDialogError(t('personalMap.allianceSaveUnavailable'));
      return;
    }

    const currentAlliances = personalMap?.alliances ?? [];
    const remainingSlots = personalMapEntryLimit - currentAlliances.length;
    if (files.length > remainingSlots) {
      setBulkPlayersDialogError(
        t('personalMap.bulkPlayersDialog.tooManyPlayers', { count: remainingSlots }),
      );
      return;
    }

    const usedTags = new Set(currentAlliances.map((alliance) =>
      normalizePersonalAllianceTag(alliance.tag)));
    let createdCount = 0;
    setBulkPlayersDialogBusy(true);
    setBulkPlayersProgress({ created: 0, total: files.length });
    setBulkPlayersDialogError(null);
    try {
      for (const file of files) {
        let tag = '';
        do {
          tag = `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 4)}`
            .toUpperCase()
            .slice(0, 4);
        } while (usedTags.has(tag));
        usedTags.add(tag);

        const allianceInput = { tag, name: '', color: '#718096' };
        const validationError = validatePersonalAllianceDrafts([allianceInput]);
        if (validationError) throw new Error('A player tag could not be generated.');
        const playerId = await onAddPersonalAlliance(allianceInput);
        if (!playerId) throw new Error('The player could not be saved.');
        markPlayerStructureAsNew(playerId);
        createdCount += 1;
        setBulkPlayersProgress({ created: createdCount, total: files.length });
        await savePlayerImage(playerId, file);
        setPlayerImageRefresh((version) => version + 1);
      }
      setBulkPlayersDialogOpen(false);
    } catch {
      const progress = createdCount > 0
        ? ` ${t('personalMap.bulkPlayersDialog.partialFailure', { count: createdCount })}`
        : '';
      setBulkPlayersDialogError(`${t('personalMap.bulkPlayersDialog.failed')}${progress}`);
    } finally {
      setBulkPlayersDialogBusy(false);
      setBulkPlayersProgress(null);
    }
  };

  const assignedRegionCount = allianceDialog?.allianceId
    ? new Set(
      (personalMap ? personalMap.modes.map((mode) => mode.id) : ['initial', 'final'])
        .flatMap((modeId) =>
        [...(assignmentSets[modeId] ?? new Map())]
          .filter(([, allianceIds]) => allianceIds.includes(allianceDialog.allianceId!))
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
      const clearAssignedAlliance = () => {
        const nextSets = { ...assignmentSetsRef.current };
        let assignmentsChanged = false;
        const modeIds = personalMap
          ? personalMap.modes.map((mode) => mode.id)
          : ['initial', 'final'];
        for (const modeId of modeIds) {
          const assignments = new Map(nextSets[modeId] ?? new Map());
          let stageChanged = false;
          for (const [regionId, assignedAllianceIds] of assignments) {
            if (assignedAllianceIds.includes(allianceId)) {
              assignments.set(regionId, assignedAllianceIds.filter((assignedId) => assignedId !== allianceId));
              stageChanged = true;
            }
          }
          if (stageChanged) {
            nextSets[modeId] = assignments;
            assignmentVersionsRef.current[modeId] = (assignmentVersionsRef.current[modeId] ?? 0) + 1;
            assignmentsChanged = true;
          }
        }
        if (assignmentsChanged) {
          assignmentSetsRef.current = nextSets;
          setAssignmentSets(nextSets);
        }
      };

      await onDeletePersonalAlliance(allianceId);
      clearAssignedAlliance();
      if (playerCentric) {
        try {
          await deletePlayerImage(allianceId);
        } catch (imageError) {
          console.error('The player was deleted, but its profile image could not be removed.', imageError);
          toast.error(t('personalMap.deletePlayerImageFailed'));
        }
      }
      if (viewingAllianceTag === allianceId) {
        setViewingAllianceTag(null);
        setIsAllianceDetailsOpen(false);
      }
      setIsAllianceDeleteConfirmationOpen(false);
      setAllianceDialog(null);
      setAllianceActionError(null);
    } catch (error) {
      console.error('Unable to delete the personal-map entry.', error);
      const message = playerCentric
        ? t('personalMap.deletePlayerFailed')
        : t('personalMap.allianceDeleteFailed');
      setAllianceDialogError(message);
      toast.error(message);
    } finally {
      setAllianceDialogBusy(false);
    }
  };

  const deletePersonalMode = useCallback(async (modeId: string) => {
    if (dirtyModesRef.current.has(modeId)) {
      await saveDirtyPersonalAssignments();
      if (dirtyModesRef.current.has(modeId)) {
        throw new Error(t('personalMap.modeManager.unsavedAssignmentsError'));
      }
    }
    if (!onDeletePersonalMapMode) {
      throw new Error(t('personalMap.modeManager.actionUnavailable'));
    }
    await onDeletePersonalMapMode(modeId);
  }, [onDeletePersonalMapMode, saveDirtyPersonalAssignments, t]);

  const openPersonalModeEditor = useCallback((modeId?: string, focusPattern = false) => {
    if (!isPersonalMap || readOnly) return;
    modeEditorRequestIdRef.current += 1;
    setModeEditorRequest({
      requestId: modeEditorRequestIdRef.current,
      ...(modeId ? { modeId } : {}),
      focusPattern,
    });
  }, [isPersonalMap, readOnly]);
  const handleModeEditorRequestHandled = useCallback(() => {
    setModeEditorRequest(null);
  }, []);

  const stageModeActions = useMemo(() => {
    if (!isPersonalMap || readOnly || !personalMap) return undefined;
    return {
      reorderModes: async (orderedCustomIds: string[]) => {
        if (!onReorderPersonalMapModes) {
          throw new Error(t('personalMap.modeManager.actionUnavailable'));
        }
        const fixedModeIds = sortModes(personalMap.modes)
          .filter((mode) => mode.kind !== 'custom')
          .map((mode) => mode.id);
        const initialModeIds = fixedModeIds.filter((modeId) =>
          personalMap.modes.find((mode) => mode.id === modeId)?.kind === 'initial');
        const finalModeIds = fixedModeIds.filter((modeId) =>
          personalMap.modes.find((mode) => mode.id === modeId)?.kind === 'final');
        await onReorderPersonalMapModes([...initialModeIds, ...orderedCustomIds, ...finalModeIds]);
      },
      deleteMode: deletePersonalMode,
    };
  }, [
    deletePersonalMode,
    isPersonalMap,
    onReorderPersonalMapModes,
    personalMap,
    readOnly,
    t,
  ]);
  const startStageViewTransition = useCallback(() => {
    if (compare || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      stageViewTransitionRef.current = null;
      return;
    }
    const fromAssignments = new Map<string, string[]>();
    activeAssignmentSet.forEach((tags, regionId) => {
      fromAssignments.set(regionId, [...tags]);
    });
    stageViewTransitionRef.current = {
      fromAssignments,
      fromIsInitialStage: selectedStageMode?.kind === 'initial',
      fromPatternId: isPersonalMap ? selectedPersonalMode?.patternId : undefined,
      startedAt: window.performance.now(),
    };
  }, [
    activeAssignmentSet,
    compare,
    isPersonalMap,
    selectedPersonalMode?.patternId,
    selectedStageMode?.kind,
  ]);
  const startPlayerHqPositionTransition = useCallback(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      playerHqPositionTransitionRef.current = null;
      return;
    }
    const startedAt = window.performance.now();
    const fromPositions = new Map(
      data.cities
        .filter((city) => city.id.startsWith('player-structure-'))
        .map((city) => [
          city.id,
          getPlayerHqDisplayPosition(
            city,
            playerHqPositionTransitionRef.current,
            startedAt,
          ),
        ]),
    );
    playerHqPositionTransitionRef.current = { fromPositions, startedAt };
  }, [data.cities]);
  const handlePersonalModeCreated = useCallback((mode: PersonalMapMode) => {
    startStageViewTransition();
    const nextSets = { ...assignmentSetsRef.current, [mode.id]: new Map<string, string[]>() };
    assignmentSetsRef.current = nextSets;
    setAssignmentSets(nextSets);
    assignmentVersionsRef.current[mode.id] = mode.assignmentsVersion;
    serverAssignmentVersionsRef.current[mode.id] = mode.assignmentsVersion;
    selectMode(mode.id);
    setAssignmentStage('final');
    setAssignmentPopup(null);
    setSelectedRegionIds([]);
    setSelection(null);
  }, [selectMode, startStageViewTransition]);
  const handleSelectStageMode = useCallback((modeId: string) => {
    const mode = stageModes.find(({ id }) => id === modeId);
    if (!mode) return;
    if (!compare && modeId !== selectedModeId) {
      startStageViewTransition();
      startPlayerHqPositionTransition();
    } else if (compare) {
      stageViewTransitionRef.current = null;
    }
    selectMode(modeId);
    setAssignmentStage(mode.kind === 'initial' ? 'initial' : 'final');
    setAssignmentPopup(null);
    setSelectedRegionIds([]);
    setSelection(null);
  }, [
    compare,
    selectMode,
    selectedModeId,
    stageModes,
    startPlayerHqPositionTransition,
    startStageViewTransition,
  ]);
  const requestedModeHandlerRef = useRef(handleSelectStageMode);
  requestedModeHandlerRef.current = handleSelectStageMode;
  const selectedModeIdRef = useRef(selectedModeId);
  selectedModeIdRef.current = selectedModeId;
  // The parent echoes local selections back; only a changed request should drive the editor.
  useEffect(() => {
    if (requestedModeId && requestedModeId !== selectedModeIdRef.current) {
      requestedModeHandlerRef.current(requestedModeId);
    }
  }, [requestedModeId]);
  const handleCompareChange = useCallback((nextCompare: boolean) => {
    if (nextCompare && !compare) startStageViewTransition();
    setCompare(nextCompare);
    setAssignmentPopup(null);
    setSelectedRegionIds([]);
    setSelection(null);
  }, [compare, setCompare, startStageViewTransition]);
  const modePlayback = useMapModePlayback({
    modeIds: orderedModeIds,
    resetView: resetMapView,
    selectMode: handleSelectStageMode,
    setCompare: handleCompareChange,
  });

  useEffect(() => {
    if (!isPersonalMap) {
      onPlaybackActionChange?.(null);
      return;
    }
    onPlaybackActionChange?.({
      isPlaying: modePlayback.isPlaying,
      isPaused: modePlayback.isPaused,
      isCompleted: modePlayback.isCompleted,
      playbackDurationMs: modePlayback.playbackDurationMs,
      toggle: modePlayback.toggle,
    });
  }, [
    isPersonalMap,
    modePlayback.isCompleted,
    modePlayback.isPlaying,
    modePlayback.isPaused,
    modePlayback.playbackDurationMs,
    modePlayback.toggle,
    onPlaybackActionChange,
  ]);
  useEffect(() => () => onPlaybackActionChange?.(null), [onPlaybackActionChange]);

  const isSaving = mapSaveMutation.isPending || mapSaveState === 'saving';
  const saveActionHandlerRef = useRef<() => Promise<void>>(saveDirtyPersonalAssignments);
  saveActionHandlerRef.current = saveDirtyPersonalAssignments;
  const handleToolbarSave = useCallback(() => {
    if (
      !savePromiseRef.current
      && dirtyModesRef.current.size === 0
      && !(localOnly && localDraftDirtyRef.current)
    ) {
      toast.info(t('personalMap.alreadySaved'));
      return;
    }
    void saveActionHandlerRef.current();
  }, [localOnly, t]);

  useEffect(() => {
    if (readOnly || !isPersonalMap) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 's') {
        event.preventDefault();
        handleToolbarSave();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [handleToolbarSave, isPersonalMap, readOnly]);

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
      <div
        className={`map-workspace${readOnly ? ' map-workspace-readonly' : ''}${!readOnly && isSidebarOpen ? ' has-open-sidebar' : ''}`}
      >
        {!readOnly && (
          <InteractiveMapSidebar
            isMobileOpen={isMobileSidebarOpen}
            onCloseMobile={() => setIsMobileSidebarOpen(false)}
            isCollapsed={!isSidebarOpen}
            isDesktopCollapsed={isDesktopSidebarCollapsed}
            onToggleDesktop={() => {
              if (isCompactSidebarLayout) {
                setIsMobileSidebarOpen((open) => !open);
              } else {
                setIsDesktopSidebarCollapsed((collapsed) => !collapsed);
              }
            }}
            personalMaps={availablePersonalMaps}
            selectedMapId={selectedMapId ?? personalMap?.id ?? null}
            mapsLoading={mapsLoading}
            onMapChange={onMapChange}
            onCreateMap={onCreateMap}
            mapName={mapName}
            isRenamingMap={isRenamingMap}
            renameMapValue={renameMapValue}
            renameMapBusy={renameMapBusy}
            renameMapError={renameMapError}
            onRenameMap={onRenameMap}
            onRenameMapValueChange={onRenameMapValueChange}
            onSaveMapName={onSaveMapName}
            onCancelMapRename={onCancelMapRename}
            autoFocusRename={isCompactSidebarLayout}
            alliances={allianceData ?? []}
            isPersonalMap={isPersonalMap}
            playerCentric={playerCentric}
            showCanyonBeacons={showCanyonBeacons}
            placedCanyonBeacons={data.cities
              .filter((city) => city.type === 'canyon-beacon')
              .map((city) => city.id.slice('canyon-beacon-'.length))}
            onPlaceCanyonBeacon={showCanyonBeacons ? placeCanyonBeacon : undefined}
            playerImageUrls={playerImageUrls}
            showUnassignedCities={showUnassignedCities}
            allianceLimitReached={(personalMap?.alliances.length ?? 0) >= personalMapEntryLimit}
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
            onBulkAddPlayers={playerCentric ? openBulkPlayersDialog : undefined}
            onImportAlliances={
              isPersonalMap
              && (selectedMapId ?? personalMap?.id)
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
              setPlayerImageFile(null);
              setPlayerExistingImageUrl(null);
              setPlayerImageRemoved(false);
              if (playerCentric && personalAlliance) {
                void readPlayerImage(personalAlliance.id).then((image) => {
                  if (image) setPlayerExistingImageUrl(URL.createObjectURL(image));
                });
              }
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
          <canvas
            ref={canvasRef}
            className={readOnly ? (drag ? 'map-canvas-grabbing' : 'map-canvas-grab') : undefined}
            style={{
              cursor: isDraggingStructure
                ? 'move'
                : drag
                  ? 'grabbing'
                  : draggableStructures && hover && structureTargets.some((target) =>
                    target.region.id === hover.id && canDragStructure(target.city))
                    ? 'move'
                    : hover && structureTargets.some((target) => target.region.id === hover.id)
                      ? 'pointer'
                      : 'grab',
            }}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerLeave={handlePointerLeave}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerCancel}
            data-testid="interactive-map-canvas"
          />
          {draggableStructures && showStructureCoordinates && (
            <div className="map-coordinate-panel" style={{
              position: 'absolute',
              top: 12,
              right: 12,
              zIndex: 20,
              width: 230,
              maxHeight: 'calc(100% - 24px)',
              overflow: 'auto',
              padding: 10,
              borderRadius: 8,
              border: '1px solid rgba(148, 163, 184, 0.55)',
              background: 'rgba(15, 23, 42, 0.92)',
              color: '#e2e8f0',
              fontSize: 12,
              boxShadow: '0 8px 24px rgba(0, 0, 0, 0.35)',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <strong>{t('personalMap.structureCoordinates')}</strong>
                <button
                  type="button"
                  className="button button-secondary"
                  onClick={() => {
                    const coordinates = Object.fromEntries(data.cities
                      .filter((city) => isCanyonStructureType(city.type))
                      .map((city) => [city.id, { name: city.name, x: city.x, y: city.y }]));
                    void navigator.clipboard.writeText(JSON.stringify(coordinates, null, 2));
                  }}
                >
                  Copy
                </button>
              </div>
              <pre style={{ margin: '8px 0', whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {JSON.stringify(Object.fromEntries(data.cities
                  .filter((city) => isCanyonStructureType(city.type))
                  .map((city) => [city.id, { name: city.name, x: city.x, y: city.y }])), null, 2)}
              </pre>
              <button
                type="button"
                className="button button-secondary"
                onClick={() => {
                  const defaults = mapDefinition ?? createInitialMap();
                  setData((current) => ({
                    ...current,
                    cities: current.cities.map((city) => {
                      const defaultCity = defaults.cities.find(({ id }) => id === city.id);
                      return defaultCity
                        ? { ...city, x: defaultCity.x, y: defaultCity.y }
                        : city;
                    }),
                  }));
                }}
              >
                Reset positions
              </button>
            </div>
          )}
          {structureCities.length > 0 && (
            <Suspense fallback={null}>
              <ThreeMapStructuresLayer
                ref={threeStructuresRef}
                cities={visibleStructureCities}
                energyStationActive={showCanyonStructureDetails &&
                  isEnergyStationActive(selectedStageMode)}
                playerHqPositionTransition={playerHqPositionTransitionRef.current}
                showMilitaryCenterShield={showCanyonStructureDetails &&
                  isMilitaryCenterShieldVisible(selectedStageMode)}
                mapWidth={data.mapWidth}
                mapHeight={data.mapHeight}
                zoom={zoom}
                pan={pan}
                allianceColors={structureAllianceColors}
                onRenderError={(error) => {
                  console.error('Unable to render Three.js map structures.', error);
                }}
                onReady={onStructuresReady}
              />
            </Suspense>
          )}
          {playerCentric && (
            <canvas
              ref={playerStructureLabelsCanvasRef}
              className="map-player-structure-label-canvas"
              aria-hidden="true"
            />
          )}
          {mapStructuresLoading && (
            <div
              className="personal-map-full-state map-canvas-loading-state"
              style={{ position: 'absolute', inset: 0, zIndex: 15 }}
              role="status"
              aria-live="polite"
              aria-label={t('personalMap.loadingMap')}
            >
              <div className="personal-map-swap-loader" aria-hidden="true">
                <MapIcon className="personal-map-swap-loader-icon" size={64} strokeWidth={1.75} />
                <div className="personal-map-swap-loader-indicator">
                  <span className="personal-map-swap-loader-dot" />
                  <span className="personal-map-swap-loader-pulse" />
                </div>
              </div>
            </div>
          )}
          {mapStageActions ?? (showMapModes ? (
            <MapStageControl
              modes={stageModes}
              selectedModeId={selectedModeId}
              compare={compare}
              canManage={!readOnly && isPersonalMap && canManageModes}
              showPatterns={showStagePatterns}
              showCompare={showStageCompare}
              dialogTitle={stageDialogTitle}
              modeLabels={modeLabels}
              modeDescriptions={modeDescriptions}
              actions={stageModeActions}
              onOpenModeEditor={openPersonalModeEditor}
              onSelectMode={(modeId) => {
                modePlayback.stop();
                handleSelectStageMode(modeId);
              }}
              onCompareChange={(nextCompare) => {
                modePlayback.stop();
                handleCompareChange(nextCompare);
              }}
            />
          ) : null)}
          <InteractiveMapZoomControls
            zoom={zoom}
            minZoom={MIN_MAP_ZOOM}
            maxZoom={MAX_MAP_ZOOM}
            zoomSliderId={zoomSliderId}
            isZoomSliderOpen={isZoomSliderOpen}
            onZoomSliderChange={(nextZoom) => {
              modePlayback.stop();
              handleZoomSliderChange(nextZoom);
            }}
            onOpenZoomSlider={openZoomSlider}
            onZoomButtonClick={(direction) => {
              modePlayback.stop();
              handleZoomButtonClick(direction);
            }}
            onStartZoomButtonHold={(direction, event) => {
              modePlayback.stop();
              startZoomButtonHold(direction, event);
            }}
            onClearZoomHold={clearZoomHoldTimers}
            onCancelZoomHold={() => {
              clearZoomHoldTimers();
              zoomButtonDidRepeatRef.current = false;
            }}
          />
          {readOnly && (
            <aside ref={legendRef} className="map-public-legend" aria-label={t('pages.leadership.map.alliances')}>
              <div className="map-public-legend-content">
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
              </div>
            </aside>
          )}
          {selectedRegion && (readOnly || selectedStructureObjectiveDetails) && (
            <SelectedRegionPanel
              regionName={selectedRegionName}
              city={selectedRegionCity}
              objectiveDetails={selectedStructureObjectiveDetails}
              viewingAllianceTag={viewingAllianceTag}
              mapMode={mapMode}
              initialAllianceName={getAssignmentDisplayName(initialSelectedAllianceTag)}
              finalAllianceName={getAssignmentDisplayName(finalSelectedAllianceTag)}
              currentAllianceName={currentAllianceName}
              showCityCoordinates={showSelectedCityCoordinates}
              onClose={dismissAssignment}
            />
          )}
          {showAllianceOverlays && viewingAlliance && (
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
          {showCursorCoordinates && cursorPosition && cursorMapPosition && cursorInMapBounds && cursorTooltipPosition && (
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
          {!readOnly && !compare && assignmentPopup && popupRegion && (
            <InteractiveMapAssignmentPopup
              popupRef={assignmentPopupElementRef}
              position={assignmentPopup}
              isPinned={assignmentPopup.pinned}
              region={popupRegion}
              regionLabel={`${popupRegion.level !== undefined ? `${popupRegion.level} ` : ''}${regionDisplayName(popupRegion.name, t)}`}
              showCoordinates={showAssignmentPopupCoordinates}
              selectedRegionCount={selectedRegionIds.length}
              allianceTags={popupRegionAlliance}
              isUnassigned={areAllSelectedUnassigned(activeAssignmentSet)}
              alliances={allianceData ?? []}
              isAllianceLoading={isAllianceLoading}
              isAllianceError={isAllianceError}
              hasAllianceData={Boolean(allianceData)}
              mapMode={mapMode}
              stageAllianceTags={{
                initial: getCommonAllianceTags(initialAssignmentSet),
                final: getCommonAllianceTags(finalAssignmentSet),
              }}
              stageAllianceUnassigned={{
                initial: areAllSelectedUnassigned(initialAssignmentSet),
                final: areAllSelectedUnassigned(finalAssignmentSet),
              }}
              isSaving={isSaving}
              isPersonalMap={isPersonalMap}
              allianceLimitReached={(personalMap?.alliances.length ?? 0) >= personalMapEntryLimit}
              onAssign={assignAlliance}
              onAddAlliance={openAddAllianceDialog}
              onDismiss={dismissAssignment}
              onMove={moveAssignmentPopup}
              onTogglePin={toggleAssignmentPopupPin}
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
                      else persistAssignments(activeAssignmentStage, assignmentRegions.map((region) => ({
                        regionId: region.id,
                        allianceTags: assignmentSets[activeAssignmentStage].get(region.id) ?? [],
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
            <span>{t('pages.leadership.map.regionCount', { count: assignmentRegions.length })}</span>
            <span>{t('pages.leadership.map.zoomPercent', { percent: Math.round(zoom * 100) })}</span>
          </div>
        </div>

      </div>
      {isPersonalMap && !readOnly && personalMap && (
        <PersonalMapModeEditorDialog
          modes={personalMap.modes}
          editorRequest={modeEditorRequest}
          onEditorRequestHandled={handleModeEditorRequestHandled}
          onCreateMode={(input) => {
            if (!onCreatePersonalMapMode) {
              return Promise.reject(new Error(t('personalMap.modeManager.actionUnavailable')));
            }
            return onCreatePersonalMapMode(input);
          }}
          onUpdateMode={(modeId, input) => {
            if (!onUpdatePersonalMapMode) {
              return Promise.reject(new Error(t('personalMap.modeManager.actionUnavailable')));
            }
            return onUpdatePersonalMapMode(modeId, input);
          }}
          onDeleteMode={deletePersonalMode
            ? (modeId) => deletePersonalMode(modeId)
            : undefined}
          onReorderModes={async (modeIds) => {
            if (!onReorderPersonalMapModes) {
              throw new Error(t('personalMap.modeManager.actionUnavailable'));
            }
            await onReorderPersonalMapModes(modeIds);
          }}
          onModeCreated={handlePersonalModeCreated}
        />
      )}
      {playerCentric ? (
        <InteractiveMapPlayerDialog
          open={Boolean(allianceDialog)}
          isEditing={Boolean(allianceDialog?.allianceId)}
          name={allianceDialog?.name ?? ''}
          existingImageUrl={playerExistingImageUrl}
          error={allianceDialogError}
          busy={allianceDialogBusy}
          onDelete={() => {
            setAllianceDialogError(null);
            setIsAllianceDeleteConfirmationOpen(true);
          }}
          onOpenChange={(open) => {
            if (!open && !allianceDialogBusy) {
              setAllianceDialog(null);
              setAllianceDialogError(null);
              setPlayerImageFile(null);
              setPlayerExistingImageUrl(null);
              setPlayerImageRemoved(false);
            }
          }}
          onNameChange={(name) => {
            if (allianceDialog) setAllianceDialog({ ...allianceDialog, name });
            setAllianceDialogError(null);
          }}
          onImageChange={(image) => {
            setPlayerImageFile(image);
            if (image) setPlayerImageRemoved(false);
          }}
          onImageRemove={() => {
            setPlayerExistingImageUrl(null);
            setPlayerImageRemoved(true);
          }}
          onSave={() => { void saveAlliance(); }}
        />
      ) : (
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
      )}
      {playerCentric && (
        <InteractiveMapBulkPlayersDialog
          open={bulkPlayersDialogOpen}
          busy={bulkPlayersDialogBusy}
          progress={bulkPlayersProgress}
          error={bulkPlayersDialogError}
          remainingSlots={Math.max(
            0,
            personalMapEntryLimit - (personalMap?.alliances.length ?? 0),
          )}
          onOpenChange={(open) => {
            if (!bulkPlayersDialogBusy) {
              setBulkPlayersDialogOpen(open);
              if (!open) setBulkPlayersDialogError(null);
            }
          }}
          onAdd={addBulkPlayers}
        />
      )}
      <PersonalMapAllianceImportDialog
        open={allianceImportDialogOpen}
        onOpenChange={setAllianceImportDialogOpen}
        personalMaps={availablePersonalMaps}
        currentMapId={selectedMapId ?? personalMap?.id ?? null}
        currentAlliances={personalMap?.alliances ?? []}
        playerCentric={playerCentric}
        loadMapAlliances={loadPersonalMapAlliances}
        onImportAlliance={async (alliance, sourceAlliance) => {
          if (!onAddPersonalAlliance) throw new Error(t('personalMap.allianceSaveUnavailable'));
          const createdId = await onAddPersonalAlliance(alliance);
          if (playerCentric && createdId) {
            markPlayerStructureAsNew(createdId);
            const image = await readPlayerImage(sourceAlliance.id);
            if (image) {
              await savePlayerImage(createdId, image);
              setPlayerImageRefresh((version) => version + 1);
            }
          }
        }}
      />
      <InteractiveMapAllianceDeleteConfirmation
        open={isAllianceDeleteConfirmationOpen}
        allianceName={allianceDialog?.name ?? ''}
        assignedRegionCount={assignedRegionCount}
        playerCentric={playerCentric}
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
      {showAllianceOverlays && (
        <InteractiveMapAllianceDetailsDialog
          open={isAllianceDetailsOpen && Boolean(viewingAllianceTag)}
          title={viewingAllianceLabel ?? ''}
          stage={viewingAllianceStage}
          showFinalModeNote={isPersonalMap
            ? isBothView || selectedPersonalMode?.kind === 'final'
            : viewingAllianceStage === 'final'}
          regions={viewingAllianceRegionDetails}
          buffTotals={viewingAllianceBuffTotalEntries.map(([type, percent]) => ({ type, percent }))}
          onOpenChange={setIsAllianceDetailsOpen}
        />
      )}
    </div>
  );
}
