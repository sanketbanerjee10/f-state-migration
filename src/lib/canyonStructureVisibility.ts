import type { City } from './interactiveMapData';
import type { MapStageMode } from './mapStageLogic';

const CANYON_BOSS_VISIBLE_MODES = new Set([
  'Minute 5',
  'Minute 15',
  'Minute 25',
]);

export type CanyonBossEventMode = 'minute5' | 'minute15' | 'minute25';

export function getCanyonBossEventMode(
  modeName: string | undefined,
): CanyonBossEventMode | undefined {
  switch (modeName) {
    case 'Minute 5':
      return 'minute5';
    case 'Minute 15':
      return 'minute15';
    case 'Minute 25':
      return 'minute25';
    default:
      return undefined;
  }
}

export function isCanyonStructureVisible(
  type: City['type'],
  modeName: string | undefined,
): boolean {
  return type !== 'mutant-brute' || CANYON_BOSS_VISIBLE_MODES.has(modeName ?? '');
}

export function isMilitaryCenterShieldVisible(
  mode: Pick<MapStageMode, 'kind' | 'name'> | undefined,
): boolean {
  return mode?.kind === 'initial' || mode?.name === 'Minute 5';
}

export function isEnergyStationActive(
  mode: Pick<MapStageMode, 'kind' | 'name'> | undefined,
): boolean {
  return mode?.kind === 'final' ||
    mode?.name === 'Minute 20' ||
    mode?.name === 'Minute 25';
}
