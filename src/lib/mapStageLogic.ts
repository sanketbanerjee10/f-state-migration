import {
  PERSONAL_MAP_MODE_PATTERN_IDS,
  type PersonalMapModeKind,
  type PersonalMapModePatternId,
} from './personalMapApi';

export const MAX_MODES = 10;
export const COUNTER_VISIBLE_FROM = 8;
export const NAME_MAX = 16;
export const PATTERN_ORDER = PERSONAL_MAP_MODE_PATTERN_IDS;
export const RESERVED_NAMES = ['both', 'compare'] as const;

export interface MapStageMode {
  id: string;
  kind: PersonalMapModeKind;
  name: string;
  patternId: PersonalMapModePatternId;
  startDate: string | null;
  endDate: string | null;
  order: number;
  assignments?: readonly unknown[];
}

export type NameError = 'empty' | 'too_long' | 'reserved' | 'duplicate';

export function normalizeName(raw: string): string {
  return raw.trim().normalize('NFC');
}

export function nameKey(raw: string): string {
  return normalizeName(raw).toLowerCase();
}

export function validateName(
  raw: string,
  modes: MapStageMode[],
  editingId?: string,
): NameError | null {
  const name = normalizeName(raw);
  if (!name) return 'empty';
  if ([...name].length > NAME_MAX) return 'too_long';
  if (RESERVED_NAMES.includes(nameKey(name) as typeof RESERVED_NAMES[number])) return 'reserved';
  if (modes.some((mode) =>
    mode.id !== editingId && nameKey(mode.name) === nameKey(name))) {
    return 'duplicate';
  }
  return null;
}

export function usedPatterns(
  modes: MapStageMode[],
  excludeId?: string,
): Set<PersonalMapModePatternId> {
  return new Set(
    modes.filter((mode) => mode.id !== excludeId).map((mode) => mode.patternId),
  );
}

export function nextFreePattern(modes: MapStageMode[]): PersonalMapModePatternId | null {
  const used = usedPatterns(modes);
  return PATTERN_ORDER.find((pattern) => !used.has(pattern)) ?? null;
}

export function canAddMode(
  modes: MapStageMode[],
): { ok: boolean; reason?: 'limit' | 'no_pattern' } {
  if (modes.length >= MAX_MODES) return { ok: false, reason: 'limit' };
  if (!nextFreePattern(modes)) return { ok: false, reason: 'no_pattern' };
  return { ok: true };
}

export function validateDates(
  start?: string | null,
  end?: string | null,
): 'end_before_start' | null {
  if (start && end && end < start) return 'end_before_start';
  return null;
}

export function sortModes<T extends MapStageMode>(modes: T[]): T[] {
  const position = (kind: PersonalMapModeKind) => {
    if (kind === 'initial') return 0;
    if (kind === 'final') return 2;
    return 1;
  };
  return modes
    .map((mode, index) => ({ mode, index }))
    .sort((first, second) =>
      position(first.mode.kind) - position(second.mode.kind)
      || (first.mode.kind === 'custom' && second.mode.kind === 'custom'
        ? first.mode.order - second.mode.order
        : 0)
      || first.index - second.index)
    .map(({ mode }) => mode);
}

export function placeByDate<T extends MapStageMode>(modes: T[], changedId: string): T[] {
  const sorted = sortModes(modes);
  const changedMode = sorted.find((mode) => mode.id === changedId);
  if (!changedMode || changedMode.kind !== 'custom' || !changedMode.startDate) return sorted;

  const customModes = sorted.filter((mode) => mode.kind === 'custom');
  const datedPositions = customModes
    .map((mode, index) => ({ mode, index }))
    .filter(({ mode }) => Boolean(mode.startDate));
  const sortedDatedModes = [...datedPositions]
    .sort((first, second) =>
      first.mode.startDate!.localeCompare(second.mode.startDate!)
      || first.index - second.index)
    .map(({ mode }) => mode);
  datedPositions.forEach(({ index }, sortedIndex) => {
    customModes[index] = sortedDatedModes[sortedIndex];
  });

  let customIndex = 0;
  return sorted.map((mode, order) => {
    const nextMode = mode.kind === 'custom' ? customModes[customIndex++] : mode;
    return { ...nextMode, order } as T;
  });
}

export function reorderCustom<T extends MapStageMode>(
  modes: T[],
  movedId: string,
  toIndexAmongCustom: number,
): T[] {
  const sorted = sortModes(modes);
  const customModes = sorted.filter((mode) => mode.kind === 'custom');
  const fromIndex = customModes.findIndex((mode) => mode.id === movedId);
  if (fromIndex < 0 || !customModes.length) return sorted;

  const [movedMode] = customModes.splice(fromIndex, 1);
  const targetIndex = Math.max(0, Math.min(toIndexAmongCustom, customModes.length));
  customModes.splice(targetIndex, 0, movedMode);
  let customIndex = 0;
  return sorted.map((mode, order) => {
    const nextMode = mode.kind === 'custom' ? customModes[customIndex++] : mode;
    return { ...nextMode, order } as T;
  });
}

function parseLocalDate(value: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return null;
  const [, year, month, day] = match;
  const date = new Date(Number(year), Number(month) - 1, Number(day));
  return date.getFullYear() === Number(year)
    && date.getMonth() === Number(month) - 1
    && date.getDate() === Number(day)
    ? date
    : null;
}

export function formatDateSummary(
  start?: string | null,
  end?: string | null,
  locale?: string,
): string | null {
  const startDate = start ? parseLocalDate(start) : null;
  const endDate = end ? parseLocalDate(end) : null;
  if (!startDate && !endDate) return null;
  const showYear = !startDate || !endDate || startDate.getFullYear() !== endDate.getFullYear();
  const formatter = new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    ...(showYear ? { year: 'numeric' } : {}),
  });
  const format = (date: Date) => formatter.format(date);
  if (startDate && endDate) return `${format(startDate)} - ${format(endDate)}`;
  if (startDate) return format(startDate);
  return format(endDate!);
}

export function neighborAfterDelete(modes: MapStageMode[], deletedId: string): string {
  const sorted = sortModes(modes);
  const deletedIndex = sorted.findIndex((mode) => mode.id === deletedId);
  const previousCustom = sorted
    .slice(0, Math.max(0, deletedIndex))
    .reverse()
    .find((mode) => mode.kind === 'custom');
  if (previousCustom) return previousCustom.id;
  const initialMode = sorted.find((mode) => mode.kind === 'initial' && mode.id !== deletedId);
  if (initialMode) return initialMode.id;
  return sorted.find((mode) => mode.id !== deletedId)?.id ?? 'initial';
}
