import type {
  PersonalMapAlliance,
  PersonalMapData,
  SharedPersonalMapData,
} from './personalMapApi';
import type { LocalPersonalMapCollection } from './localPersonalMapStore';
import {
  MAX_PERSONAL_MAP_ALLIANCES,
  normalizePersonalAllianceTag,
} from './personalMapValidation';

function createOfflineId(prefix: string): string {
  return globalThis.crypto?.randomUUID?.()
    ?? `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function importPersonalMapIntoCollection(
  importedMapData: SharedPersonalMapData,
  collection: LocalPersonalMapCollection,
  fallbackMapName: string,
  sharedAlliances?: PersonalMapAlliance[],
  maxCount = MAX_PERSONAL_MAP_ALLIANCES,
  entryType: 'alliance' | 'player' = 'alliance',
): { collection: LocalPersonalMapCollection; sharedAlliances?: PersonalMapAlliance[] } {
  const importedAllianceByTag = new Map(importedMapData.alliances.map((alliance) => [
    normalizePersonalAllianceTag(alliance.tag),
    alliance,
  ]));
  let alliances = importedMapData.alliances;

  if (sharedAlliances) {
    alliances = sharedAlliances.map((alliance) => {
      const imported = importedAllianceByTag.get(normalizePersonalAllianceTag(alliance.tag));
      if (!imported) return alliance;
      importedAllianceByTag.delete(normalizePersonalAllianceTag(imported.tag));
      return { ...alliance, ...imported, id: alliance.id };
    });
    for (const alliance of importedAllianceByTag.values()) {
      alliances.push({ ...alliance, id: createOfflineId('offline') });
    }
  }
  if (alliances.length > maxCount) {
    throw new Error(entryType === 'player'
      ? 'The imported map would exceed the player limit for this map collection.'
      : 'The imported map would exceed the alliance limit for this map collection.');
  }

  const importedAllianceIds = new Map(importedMapData.alliances.map((alliance) => {
    const sharedAlliance = alliances.find((item) =>
      normalizePersonalAllianceTag(item.tag) === normalizePersonalAllianceTag(alliance.tag));
    if (!sharedAlliance) throw new Error('An imported alliance could not be matched.');
    return [alliance.id, sharedAlliance.id];
  }));
  const now = new Date().toISOString();
  const importedMap: PersonalMapData = {
    ...importedMapData,
    exists: true,
    id: undefined,
    mapName: importedMapData.mapName?.trim() || fallbackMapName,
    createdAt: now,
    updatedAt: now,
    shareToken: null,
    passwordProtected: false,
    alliances,
    modes: importedMapData.modes.map((mode) => ({
      ...mode,
      assignments: mode.assignments.map((assignment) => {
        const allianceId = importedAllianceIds.get(assignment.allianceId);
        if (!allianceId) throw new Error('An imported assignment could not be matched to its alliance.');
        return { ...assignment, allianceId };
      }),
    })),
  };
  const mapEntry = { id: createOfflineId('offline-map'), map: importedMap };
  return {
    collection: {
      selectedMapId: mapEntry.id,
      maps: [
        ...collection.maps.map((entry) => sharedAlliances
          ? { ...entry, map: { ...entry.map, alliances } }
          : entry),
        mapEntry,
      ],
    },
    ...(sharedAlliances ? { sharedAlliances: alliances } : {}),
  };
}
