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
  readonly assets: readonly EnvironmentAssetOption[];
}

const profiles: Readonly<Record<string, EnvironmentProfile>> = {
  military_outpost: {
    spacing: 26,
    scale: [0.8, 1.2],
    assets: [
      { model: 'lineside-pine', weight: 4, height: 6 },
      { model: 'windbreak-poplar', weight: 2, height: 7 },
      { model: 'lineside-oak', weight: 2, height: 5 },
      { model: 'autumn-field-boulder', weight: 2, height: 1.7 },
      { model: 'lineside-shrub', weight: 2, height: 1.6 },
    ],
  },
  urban_ruins: {
    spacing: 30,
    scale: [0.75, 1.2],
    assets: [
      { model: 'boulder', weight: 3, height: 1.8 },
      { model: 'bush', weight: 3, height: 1.7 },
      { model: 'birch-tree', weight: 1, height: 6 },
      { model: 'lineside-shrub', weight: 2, height: 1.5 },
      { model: 'autumn-field-boulder', weight: 2, height: 1.7 },
    ],
  },
  industrial_complex: {
    spacing: 34,
    scale: [0.7, 1.05],
    assets: [
      { model: 'lineside-shrub', weight: 3, height: 1.4 },
      { model: 'heather-shrub', weight: 2, height: 1.2 },
      { model: 'acanthus-scatter', weight: 2, height: 0.9 },
      { model: 'boulder', weight: 2, height: 1.6 },
      { model: 'wildflower', weight: 1, height: 0.8 },
    ],
  },
  contaminated_zone: {
    spacing: 22,
    scale: [0.8, 1.3],
    assets: [
      { model: 'black-pine-01', weight: 2, height: 6 },
      { model: 'cedar-sugi-01', weight: 2, height: 6 },
      { model: 'bamboo-clump', weight: 2, height: 4 },
      { model: 'bamboo-grove-clump-01', weight: 1, height: 5 },
      { model: 'heather-shrub', weight: 2, height: 1.4 },
      { model: 'acanthus-scatter', weight: 2, height: 1 },
      { model: 'wildflower', weight: 2, height: 0.9 },
      { model: 'boulder', weight: 2, height: 1.8 },
    ],
  },
};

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
  const totalWeight = assets.reduce((total, asset) => total + asset.weight, 0);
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
): readonly SiegeEnvironmentPlacement[] {
  const profile = Object.hasOwn(profiles, theme) ? profiles[theme] : undefined;
  if (!profile) return [];
  if (!Number.isFinite(roadLength) || roadLength <= 24) {
    throw new RangeError('Siege environment road length must be greater than 24.');
  }
  if (!Number.isFinite(roadWidth) || roadWidth <= 0) {
    throw new RangeError('Siege environment road width must be positive.');
  }

  const random = createRandom(hashSeed(`${theme}:${levelId}`));
  const placements: SiegeEnvironmentPlacement[] = [];
  const start = 16;
  const jitter = profile.spacing * 0.2;
  const sideClearance = 7;
  const roadsideWidth = 14;
  const [minimumScale, maximumScale] = profile.scale;

  for (const side of [-1, 1]) {
    for (let segmentStart = start; segmentStart < roadLength - 12; segmentStart += profile.spacing) {
      const asset = chooseAsset(profile.assets, random);
      const z = Math.min(
        roadLength - 12,
        Math.max(start, segmentStart + (random() * 2 - 1) * jitter),
      );
      placements.push({
        model: asset.model,
        height: asset.height,
        x: side * (
          roadWidth / 2 +
          sideClearance +
          random() * roadsideWidth
        ),
        z,
        scale: minimumScale + random() * (maximumScale - minimumScale),
        rotation: random() * Math.PI * 2,
      });
    }
  }

  return placements;
}
