export interface SiegeEnvironmentPlacement {
  readonly model: string;
  readonly height: number;
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotation: number;
}

interface EnvironmentAssetOption {
  readonly model: string;
  readonly weight: number;
  readonly height: number;
}

interface EnvironmentProfile {
  readonly spacing: number;
  readonly scale: readonly [number, number];
  readonly nearTrees: readonly EnvironmentAssetOption[];
  readonly distantTrees: readonly EnvironmentAssetOption[];
  readonly understory: readonly EnvironmentAssetOption[];
  readonly understoryScale: readonly [number, number];
}

const distantForestTrees: readonly EnvironmentAssetOption[] = [
  { model: 'lineside-pine', weight: 3, height: 8 },
  { model: 'birch-tree', weight: 2, height: 7 },
  { model: 'arborvitae-conifer', weight: 2, height: 6 },
  { model: 'lineside-oak', weight: 2, height: 7 },
];

const profiles: Readonly<Record<string, EnvironmentProfile>> = {
  military_outpost: {
    spacing: 10,
    scale: [0.85, 1.3],
    nearTrees: [
      { model: 'lineside-pine', weight: 3, height: 9 },
      { model: 'windbreak-poplar', weight: 2, height: 8 },
      { model: 'lineside-oak', weight: 2, height: 7 },
      { model: 'arborvitae-conifer', weight: 2, height: 6 },
      { model: 'birch-tree', weight: 2, height: 7 },
      { model: 'black-pine-01', weight: 3, height: 9 },
      { model: 'cedar-sugi-01', weight: 3, height: 8 },
    ],
    distantTrees: distantForestTrees,
    understory: [
      { model: 'lineside-shrub', weight: 3, height: 2 },
      { model: 'bush', weight: 2, height: 2 },
      { model: 'heather-shrub', weight: 2, height: 1.8 },
      { model: 'acanthus-scatter', weight: 2, height: 1.5 },
      { model: 'autumn-field-boulder', weight: 1, height: 2 },
      { model: 'wildflower', weight: 3, height: 1.2 },
    ],
    understoryScale: [1, 1.55],
  },
  urban_ruins: {
    spacing: 10,
    scale: [0.85, 1.3],
    nearTrees: [
      { model: 'birch-tree', weight: 3, height: 7 },
      { model: 'apple-tree', weight: 2, height: 6 },
      { model: 'arborvitae-conifer', weight: 2, height: 6 },
      { model: 'lineside-oak', weight: 2, height: 7 },
      { model: 'windbreak-poplar', weight: 1, height: 8 },
      { model: 'black-pine-01', weight: 3, height: 9 },
      { model: 'cedar-sugi-01', weight: 3, height: 8 },
    ],
    distantTrees: distantForestTrees,
    understory: [
      { model: 'bush', weight: 3, height: 2 },
      { model: 'lineside-shrub', weight: 2, height: 2 },
      { model: 'boulder', weight: 1, height: 1.8 },
      { model: 'autumn-field-boulder', weight: 1, height: 2 },
      { model: 'acanthus-scatter', weight: 2, height: 1.5 },
      { model: 'heather-shrub', weight: 2, height: 1.8 },
      { model: 'wildflower', weight: 3, height: 1.2 },
    ],
    understoryScale: [1, 1.55],
  },
  industrial_complex: {
    spacing: 10,
    scale: [0.85, 1.3],
    nearTrees: [
      { model: 'windbreak-poplar', weight: 2, height: 8 },
      { model: 'lineside-oak', weight: 2, height: 7 },
      { model: 'lineside-pine', weight: 2, height: 8 },
      { model: 'birch-tree', weight: 2, height: 7 },
      { model: 'apple-tree', weight: 1, height: 6 },
      { model: 'arborvitae-conifer', weight: 1, height: 6 },
      { model: 'black-pine-01', weight: 3, height: 9 },
      { model: 'cedar-sugi-01', weight: 3, height: 8 },
    ],
    distantTrees: distantForestTrees,
    understory: [
      { model: 'bush', weight: 2, height: 2 },
      { model: 'lineside-shrub', weight: 2, height: 2 },
      { model: 'heather-shrub', weight: 2, height: 1.8 },
      { model: 'acanthus-scatter', weight: 2, height: 1.5 },
      { model: 'boulder', weight: 1, height: 1.8 },
      { model: 'autumn-field-boulder', weight: 1, height: 2 },
      { model: 'wildflower', weight: 3, height: 1.2 },
      { model: 'lily-pad-cluster', weight: 1, height: 0.7 },
    ],
    understoryScale: [1, 1.55],
  },
  underground_bunker: {
    spacing: 10,
    scale: [0.85, 1.3],
    nearTrees: [
      { model: 'lineside-pine', weight: 3, height: 9 },
      { model: 'arborvitae-conifer', weight: 2, height: 7 },
      { model: 'birch-tree', weight: 2, height: 7 },
      { model: 'windbreak-poplar', weight: 2, height: 8 },
      { model: 'lineside-oak', weight: 1, height: 7 },
      { model: 'black-pine-01', weight: 3, height: 9 },
      { model: 'cedar-sugi-01', weight: 3, height: 8 },
    ],
    distantTrees: distantForestTrees,
    understory: [
      { model: 'lineside-shrub', weight: 3, height: 2 },
      { model: 'bush', weight: 2, height: 2 },
      { model: 'heather-shrub', weight: 2, height: 1.8 },
      { model: 'acanthus-scatter', weight: 2, height: 1.5 },
      { model: 'wildflower', weight: 3, height: 1.2 },
      { model: 'boulder', weight: 1, height: 1.8 },
    ],
    understoryScale: [1, 1.55],
  },
  contaminated_zone: {
    spacing: 10,
    scale: [0.9, 1.35],
    nearTrees: [
      { model: 'black-pine-01', weight: 2, height: 9 },
      { model: 'cedar-sugi-01', weight: 2, height: 8 },
      { model: 'bamboo-clump', weight: 2, height: 6 },
      { model: 'bamboo-grove-clump-01', weight: 2, height: 7 },
      { model: 'lineside-pine', weight: 1, height: 8 },
      { model: 'arborvitae-conifer', weight: 1, height: 6 },
    ],
    distantTrees: distantForestTrees,
    understory: [
      { model: 'heather-shrub', weight: 2, height: 1.8 },
      { model: 'acanthus-scatter', weight: 2, height: 1.5 },
      { model: 'wildflower', weight: 3, height: 1.2 },
      { model: 'boulder', weight: 1, height: 1.8 },
      { model: 'autumn-field-boulder', weight: 1, height: 1.8 },
      { model: 'bush', weight: 2, height: 2 },
      { model: 'lineside-shrub', weight: 1, height: 2 },
      { model: 'lily-pad-cluster', weight: 1, height: 0.7 },
    ],
    understoryScale: [1, 1.55],
  },
};

export const SIEGE_ENVIRONMENT_TREE_MODELS: ReadonlySet<string> = new Set(
  Object.values(profiles).flatMap((profile) => [
    ...profile.nearTrees.map(({ model }) => model),
    ...profile.distantTrees.map(({ model }) => model),
  ]),
);

export const SIEGE_ENVIRONMENT_UNDERSTORY_MODELS: ReadonlySet<string> = new Set(
  Object.values(profiles).flatMap((profile) =>
    profile.understory.map(({ model }) => model),
  ),
);

const assetWeightTotals = new WeakMap<readonly EnvironmentAssetOption[], number>();
const ENVIRONMENT_PLACEMENT_KEEP_FRACTION = 0.8;

export function hasSiegeEnvironmentProfile(theme: string): boolean {
  return Object.hasOwn(profiles, theme);
}

function hashSeed(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function createRandom(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function chooseAsset(
  assets: readonly EnvironmentAssetOption[],
  random: () => number,
): EnvironmentAssetOption {
  let totalWeight = assetWeightTotals.get(assets);
  if (totalWeight === undefined) {
    totalWeight = assets.reduce((total, asset) => total + asset.weight, 0);
    assetWeightTotals.set(assets, totalWeight);
  }
  let choice = random() * totalWeight;
  for (const asset of assets) {
    choice -= asset.weight;
    if (choice < 0) return asset;
  }
  return assets[assets.length - 1]!;
}

export function createSiegeEnvironmentLayout(
  levelId: string,
  theme: string,
  roadLength: number,
  roadWidth: number,
  variation = levelId,
  viewHalfWidth = 160,
): readonly SiegeEnvironmentPlacement[] {
  const profile = hasSiegeEnvironmentProfile(theme) ? profiles[theme] : undefined;
  if (!profile) return [];
  if (!Number.isFinite(roadLength) || roadLength <= 24) {
    throw new RangeError('Siege environment road length must be greater than 24.');
  }
  if (!Number.isFinite(roadWidth) || roadWidth <= 0) {
    throw new RangeError('Siege environment road width must be positive.');
  }
  if (!Number.isFinite(viewHalfWidth) || viewHalfWidth <= roadWidth / 2 + 7) {
    throw new RangeError('Siege environment view width must extend beyond the road.');
  }

  const random = createRandom(hashSeed(`${theme}:${levelId}:${variation}`));
  const placements: SiegeEnvironmentPlacement[] = [];
  const start = 8;
  const jitter = profile.spacing * 0.35;
  const sideClearance = 4;
  const minimumX = roadWidth / 2 + sideClearance;
  const lateralSpacing = 14;
  const nearBandWidth = Math.min(viewHalfWidth - minimumX, 32);
  const nearTreeRows = Math.ceil(nearBandWidth / 8);
  const outerBandWidth = viewHalfWidth - minimumX - nearBandWidth;
  const outerTreeRows = outerBandWidth > 0
    ? Math.ceil(outerBandWidth / lateralSpacing)
    : 0;
  const treeRows = nearTreeRows + outerTreeRows;
  const [minimumScale, maximumScale] = profile.scale;
  const [minimumUnderstoryScale, maximumUnderstoryScale] = profile.understoryScale;

  for (const side of [-1, 1]) {
    for (let segmentStart = start; segmentStart < roadLength - 12; segmentStart += profile.spacing) {
      for (let row = 0; row < treeRows; row += 1) {
        const x = row < nearTreeRows
          ? minimumX +
            ((row + random() * 0.8) / nearTreeRows) * nearBandWidth
          : minimumX +
            nearBandWidth +
            ((row - nearTreeRows + random() * 0.8) / outerTreeRows) * outerBandWidth;
        const z = Math.min(
          roadLength - 12,
          Math.max(start, segmentStart + (random() * 2 - 1) * jitter),
        );
        const isNearTree = row < nearTreeRows;
        const asset = chooseAsset(
          isNearTree ? profile.nearTrees : profile.distantTrees,
          random,
        );
        placements.push({
          model: asset.model,
          height: asset.height,
          x: side * x,
          z,
          scale: minimumScale + random() * (maximumScale - minimumScale),
          rotation: random() * Math.PI * 2,
        });

        if (!isNearTree) continue;

        const understoryCount = 2 + Math.floor(random() * 3);
        for (let index = 0; index < understoryCount; index += 1) {
          const understory = chooseAsset(profile.understory, random);
          placements.push({
            model: understory.model,
            height: understory.height,
            x: side * Math.min(
              minimumX + nearBandWidth,
              Math.max(minimumX, x + (random() * 2 - 1) * lateralSpacing * 0.55),
            ),
            z: Math.min(
              roadLength - 12,
              Math.max(
                start,
                z + (random() * 2 - 1) * profile.spacing * 0.5,
              ),
            ),
            scale: minimumUnderstoryScale +
              random() * (maximumUnderstoryScale - minimumUnderstoryScale),
            rotation: random() * Math.PI * 2,
          });
        }
      }
    }
  }

  const keptPlacementCount = Math.round(
    placements.length * ENVIRONMENT_PLACEMENT_KEEP_FRACTION,
  );
  for (let index = 0; index < keptPlacementCount; index += 1) {
    const selectedIndex = index +
      Math.floor(random() * (placements.length - index));
    [placements[index], placements[selectedIndex]] = [
      placements[selectedIndex]!,
      placements[index]!,
    ];
  }
  placements.length = keptPlacementCount;

  return placements;
}
