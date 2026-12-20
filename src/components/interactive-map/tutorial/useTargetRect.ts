import { useEffect, useState } from 'react';
import {
  getTourTargetElements,
  isTourTargetAvailable,
  type TourTargetHook,
} from './tourTargets';

export interface TargetRect {
  hook: TourTargetHook;
  element: HTMLElement;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

function sameRects(left: TargetRect[], right: TargetRect[]): boolean {
  return left.length === right.length && left.every((item, index) => {
    const other = right[index];
    return item.element === other.element
      && item.left === other.left
      && item.top === other.top
      && item.width === other.width
      && item.height === other.height;
  });
}

export function useTargetRect(
  hooks: readonly TourTargetHook[],
  enabled = true,
  root?: ParentNode,
): TargetRect[] {
  const [rects, setRects] = useState<TargetRect[]>([]);
  const hooksKey = hooks.join('|');

  useEffect(() => {
    if (!enabled) {
      setRects([]);
      return undefined;
    }

    setRects([]);
    let frame: number | null = null;
    let disposed = false;
    const targetRoot = root ?? document;
    const resizeObserver = typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(scheduleUpdate);

    const collect = (): TargetRect[] => {
      const viewportWidth = window.visualViewport?.width ?? window.innerWidth;
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight;
      return hooks.flatMap((hook) => getTourTargetElements(hook, targetRoot)
        .filter((element) => isTourTargetAvailable(element, {
          width: viewportWidth,
          height: viewportHeight,
        }))
        .map((element) => {
          const rect = element.getBoundingClientRect();
          const left = Math.max(0, rect.left);
          const top = Math.max(0, rect.top);
          const right = Math.min(viewportWidth, rect.right);
          const bottom = Math.min(viewportHeight, rect.bottom);
          return {
            hook,
            element,
            left,
            top,
            right,
            bottom,
            width: right - left,
            height: bottom - top,
          };
        }));
    };

    function scheduleUpdate() {
      if (frame !== null) window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        frame = null;
        if (disposed) return;
        const next = collect();
        resizeObserver?.disconnect();
        next.forEach(({ element }) => resizeObserver?.observe(element));
        setRects((current) => sameRects(current, next) ? current : next);
      });
    }

    const mutationObserver = new MutationObserver(scheduleUpdate);
    mutationObserver.observe(document.body, {
      attributes: true,
      attributeFilter: ['aria-hidden', 'class', 'data-tour', 'hidden', 'inert', 'style'],
      childList: true,
      subtree: true,
    });
    window.addEventListener('resize', scheduleUpdate);
    window.addEventListener('scroll', scheduleUpdate, true);
    window.visualViewport?.addEventListener('resize', scheduleUpdate);
    window.visualViewport?.addEventListener('scroll', scheduleUpdate);
    scheduleUpdate();

    return () => {
      disposed = true;
      if (frame !== null) window.cancelAnimationFrame(frame);
      resizeObserver?.disconnect();
      mutationObserver.disconnect();
      window.removeEventListener('resize', scheduleUpdate);
      window.removeEventListener('scroll', scheduleUpdate, true);
      window.visualViewport?.removeEventListener('resize', scheduleUpdate);
      window.visualViewport?.removeEventListener('scroll', scheduleUpdate);
    };
  }, [enabled, hooksKey, root]);

  return enabled ? rects : [];
}
