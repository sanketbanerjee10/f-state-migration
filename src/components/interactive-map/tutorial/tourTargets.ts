export const TOUR_TARGETS = {
  help: 'tour-help',
  canvas: 'map-canvas',
  zoom: 'map-zoom',
  modes: 'map-modes',
  stageList: 'map-stage-list',
  stageCompare: 'map-stage-compare',
  stageAdd: 'map-stage-add',
  mapSelector: 'map-selector',
  mapCreate: 'map-create',
  sidebarToggle: 'sidebar-toggle',
  allianceList: 'alliance-list',
  allianceAdd: 'alliance-add',
  allianceImport: 'alliance-import',
  allianceEdit: 'alliance-edit',
  unassignedLevels: 'unassigned-levels',
  assignmentPopup: 'assignment-popup',
  save: 'save',
  download: 'download',
  share: 'share',
  capitalReset: 'capital-reset',
  capitalMapTransfer: 'capital-map-transfer',
  mapRename: 'map-rename',
  mapDelete: 'map-delete',
} as const;

export type TourTargetHook = typeof TOUR_TARGETS[keyof typeof TOUR_TARGETS];

export function getTourTargetElements(
  hook: TourTargetHook,
  root: ParentNode = document,
): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(`[data-tour="${hook}"]`));
}

export function isTourTargetAvailable(
  element: HTMLElement,
  viewport: { width: number; height: number } = {
    width: window.innerWidth,
    height: window.innerHeight,
  },
): boolean {
  if (!element.isConnected) return false;

  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (rect.right <= 0 || rect.bottom <= 0 || rect.left >= viewport.width || rect.top >= viewport.height) {
    return false;
  }

  let current: HTMLElement | null = element;
  while (current) {
    if (
      current.hidden
      || current.hasAttribute('inert')
      || current.getAttribute('aria-hidden') === 'true'
    ) {
      return false;
    }

    const style = window.getComputedStyle(current);
    if (style.display === 'none' || style.visibility === 'hidden') return false;
    current = current.parentElement;
  }

  return true;
}

export function getAvailableTourTargets(
  hook: TourTargetHook,
  root: ParentNode = document,
): HTMLElement[] {
  return getTourTargetElements(hook, root).filter((element) => isTourTargetAvailable(element));
}
