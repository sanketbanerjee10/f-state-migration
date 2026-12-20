import { createPortal } from 'react-dom';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { TourStepId, TourPlacement } from './tourSteps';
import { TOUR_TARGETS } from './tourTargets';
import type { TargetRect } from './useTargetRect';

interface TourOverlayProps<TStepId extends string = TourStepId> {
  open: boolean;
  stepId: TStepId;
  title: string;
  body: ReactNode;
  progress: string;
  announcement: string;
  targets: TargetRect[];
  placement: TourPlacement;
  blockBackgroundInteractions?: boolean;
  canGoBack: boolean;
  primaryLabel: string;
  backLabel: string;
  skipLabel: string;
  focusToken: number;
  onBack: () => void;
  onPrimary: () => void;
  onSkip: () => void;
}

interface Position {
  left: number;
  top: number;
}

function overlaps(
  first: { left: number; top: number; right: number; bottom: number },
  second: { left: number; top: number; right: number; bottom: number },
): boolean {
  return first.left < second.right
    && first.right > second.left
    && first.top < second.bottom
    && first.bottom > second.top;
}

function getProtectedRects(): DOMRect[] {
  const elements = document.querySelectorAll<HTMLElement>(
    '[data-tour="tour-help"], [data-tour="sidebar-toggle"], [data-tour="map-zoom"], [data-tour="map-modes"], [data-tour="save"], .map-persistence-status, .map-cursor-coordinates, [data-sonner-toast], .dismissible-toast',
  );
  return Array.from(elements)
    .filter((element) => element.isConnected && element.getBoundingClientRect().width > 0)
    .map((element) => element.getBoundingClientRect());
}

function placeCard(
  card: DOMRect,
  targets: TargetRect[],
  placement: TourPlacement,
  viewport: { width: number; height: number },
): Position {
  const margin = 12;
  const width = Math.min(card.width, viewport.width - margin * 2);
  const height = Math.min(card.height, viewport.height - margin * 2);
  const bounds = { width, height, right: width, bottom: height };
  const first = targets[0];
  if (!first) return { left: margin, top: margin };

  const gap = 12;
  const target = first;
  const candidates: Position[] = placement === 'inside'
    ? [
      { left: target.left + gap, top: target.bottom - height - gap },
      { left: target.right - width - gap, top: target.bottom - height - gap },
      { left: target.left + gap, top: target.top + gap },
      { left: target.right - width - gap, top: target.top + gap },
    ]
    : placement === 'top'
      ? [{ left: target.left + (target.width - width) / 2, top: target.top - height - gap }]
      : placement === 'left'
        ? [{ left: target.left - width - gap, top: target.top + (target.height - height) / 2 }]
        : placement === 'right'
          ? [{ left: target.right + gap, top: target.top + (target.height - height) / 2 }]
          : [
            { left: target.left + (target.width - width) / 2, top: target.bottom + gap },
            { left: target.left + (target.width - width) / 2, top: target.top - height - gap },
            { left: target.right + gap, top: target.top + (target.height - height) / 2 },
            { left: target.left - width - gap, top: target.top + (target.height - height) / 2 },
          ];

  const protectedRects = getProtectedRects();
  const targetRects = targets.map((item) => ({
    left: item.left,
    top: item.top,
    right: item.right,
    bottom: item.bottom,
  }));
  const exclusions = [
    ...protectedRects,
    ...targetRects.filter((_, index) =>
      placement !== 'inside' || targets[index].hook !== 'map-canvas'),
  ];
  const avoidanceCandidates = placement === 'inside'
    ? protectedRects.flatMap((rect) => [
      { left: target.left + gap, top: rect.top - height - gap },
      { left: target.right - width - gap, top: rect.top - height - gap },
      { left: rect.right + gap, top: target.bottom - height - gap },
      { left: rect.left - width - gap, top: target.bottom - height - gap },
    ])
    : [];
  const clamped = [...avoidanceCandidates, ...candidates].map(({ left, top }) => ({
    left: Math.max(margin, Math.min(left, viewport.width - bounds.right - margin)),
    top: Math.max(margin, Math.min(top, viewport.height - bounds.bottom - margin)),
  }));
  return clamped.find((candidate) => {
    const candidateRect = {
      left: candidate.left,
      top: candidate.top,
      right: candidate.left + width,
      bottom: candidate.top + height,
    };
    return !exclusions.some((rect) => overlaps(candidateRect, rect));
  }) ?? clamped[0];
}

export function TourOverlay<TStepId extends string = TourStepId>({
  open,
  stepId,
  title,
  body,
  progress,
  announcement,
  targets,
  placement,
  blockBackgroundInteractions = false,
  canGoBack,
  primaryLabel,
  backLabel,
  skipLabel,
  focusToken,
  onBack,
  onPrimary,
  onSkip,
}: TourOverlayProps<TStepId>) {
  const maskId = `map-tour-mask-${useId().replace(/:/g, '')}`;
  const headingId = `${maskId}-heading`;
  const bodyId = `${maskId}-body`;
  const headingRef = useRef<HTMLHeadingElement>(null);
  const cardRef = useRef<HTMLElement>(null);
  const [position, setPosition] = useState<Position>({ left: 12, top: 12 });

  useEffect(() => {
    if (open) headingRef.current?.focus();
  }, [focusToken, open]);

  useEffect(() => {
    if (!open || !blockBackgroundInteractions) return undefined;
    const stopBackgroundInteraction = (event: Event) => {
      const target = event.target;
      if (target instanceof Element && target.closest('[data-tour-ui="true"]')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    };
    document.addEventListener('pointerdown', stopBackgroundInteraction, true);
    document.addEventListener('click', stopBackgroundInteraction, true);
    return () => {
      document.removeEventListener('pointerdown', stopBackgroundInteraction, true);
      document.removeEventListener('click', stopBackgroundInteraction, true);
    };
  }, [blockBackgroundInteractions, open]);

  useLayoutEffect(() => {
    if (!open || !cardRef.current || targets.length === 0) return;
    const cardRect = cardRef.current.getBoundingClientRect();
    const next = placeCard(
      cardRect,
      targets,
      placement,
      {
        width: window.visualViewport?.width ?? window.innerWidth,
        height: window.visualViewport?.height ?? window.innerHeight,
      },
    );
    setPosition(next);
  }, [open, placement, stepId, targets]);

  if (!open || typeof document === 'undefined') return null;

  const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
  const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
  return createPortal(
    <div className="map-tour-layer" data-tour-ui="true">
      {blockBackgroundInteractions && (
        <div className="map-tour-click-shield" data-tour-ui="true" aria-hidden="true" />
      )}
      <svg
        className="map-tour-mask"
        width="100%"
        height="100%"
        viewBox={`0 0 ${viewportWidth} ${viewportHeight}`}
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <mask id={maskId}>
            <rect width={viewportWidth} height={viewportHeight} fill="white" />
            {targets.map(({ hook, left, top, width, height }, index) => (
              <rect
                key={`${hook}-${index}`}
                x={Math.max(0, left - 8)}
                y={Math.max(0, top - 8)}
                width={Math.min(viewportWidth, width + 16)}
                height={Math.min(viewportHeight, height + 16)}
                rx="8"
                fill="black"
              />
            ))}
          </mask>
        </defs>
        <rect
          width={viewportWidth}
          height={viewportHeight}
          fill="rgba(3, 8, 14, 0.72)"
          mask={`url(#${maskId})`}
        />
      </svg>
      <section
        ref={cardRef}
        className="map-tour-card"
        role="dialog"
        aria-modal="false"
        aria-labelledby={headingId}
        aria-describedby={bodyId}
        data-tour-ui="true"
        style={{
          left: `max(${position.left}px, env(safe-area-inset-left, 0px))`,
          top: `max(${position.top}px, env(safe-area-inset-top, 0px))`,
        }}
        onKeyDown={(event) => {
          if (
            event.key === 'Escape'
            && !event.defaultPrevented
            && !document.querySelector(`[data-tour="${TOUR_TARGETS.assignmentPopup}"]`)
          ) {
            event.stopPropagation();
            onSkip();
          }
        }}
      >
        <p className="map-tour-progress">{progress}</p>
        <h2 id={headingId} ref={headingRef} tabIndex={-1}>{title}</h2>
        <div id={bodyId} className="map-tour-body">{body}</div>
        <div className="map-tour-footer">
          <button type="button" className="map-tour-skip" onClick={onSkip}>{skipLabel}</button>
          <div className="map-tour-actions">
            {canGoBack && <button type="button" className="map-tour-secondary" onClick={onBack}>{backLabel}</button>}
            <button type="button" className="map-tour-primary" onClick={onPrimary}>{primaryLabel}</button>
          </div>
        </div>
      </section>
      <span className="sr-only" aria-live="polite" data-tour-ui="true">{announcement}</span>
    </div>,
    document.body,
  );
}
