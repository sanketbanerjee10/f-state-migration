# Siege Environment Generation: Complete Technical Context

This document describes how the Siege game's roadside environment is selected,
generated, loaded, and rendered. It is intended to be usable as background
context by an engineer or AI agent that cannot inspect the source repository.
It records the current implementation rather than an idealized design.

> **Implementation status:** Sections 9–13 preserve the earlier renderer
> description and historical guidance. The performance implementation below
> supersedes their loading, LOD, instancing, visibility, quality, and lifecycle
> details. Use Section 14 as the current runtime reference.

## 1. Purpose and scope

The Siege environment is a visual decoration layer around a forward-moving
battlefield. It uses GLB trees, shrubs, flowers, bamboo, and boulders to make
the view feel populated without changing Siege rules.

Environment placements:

- Do not have collision, hitboxes, health, interaction, or gameplay effects.
- Do not change the road, lanes, gate placement, tank movement, or enemy logic.
- Are instanced meshes created from GLB model geometry.
- Are generated along both sides of the road, outside its visual surface.
- Are separated into a detailed near-road band and a tree-only distant band.
- Are organized and activated in longitudinal chunks to bound live scene work.

This is not procedural terrain generation. It is a deterministic placement
layout plus asynchronous rendering of a finite catalog of supplied GLB assets.
The battlefield, road and grass tiles, road details, gates, tanks, effects, and
sky have their own renderer logic.

## 2. Source of truth and relevant files

Within the application package:

- `src/game/siege/SiegeEnvironment.ts` — placement types, theme profiles,
  seeded random-number generator, weighted selection, and layout generation.
- `src/game/siege/SiegeThreeRenderer.ts` — camera/road constants, asset URL
  discovery, GLB loading and simplification, instancing, chunk activation, and
  cleanup.
- `src/components/game/SiegePlaySession.tsx` — mounts the renderer when an
  actual gameplay session starts.
- `src/game/siege/SiegeRules.ts` — `SiegeLevel` type; a level's `theme` selects
  the environment profile.
- `tests/frontend/game/siege/SiegeEnvironment.test.ts` — focused tests for
  deterministic layouts, variation, valid bounds, theme behavior, asset
  coverage, density, and far-tree selection.
- `docs/tank/siege map/assets/` — canonical source GLB files.

The source files are TypeScript. The implementation details below correspond
to the current checked-in behavior and should be rechecked against these files
before making code changes.

## 3. Level and renderer integration

Each Siege level has a `theme` string. Examples include:

```json
{
  "id": "easy-01",
  "name": "Flooded Foundry",
  "theme": "industrial_complex"
}
```

The Impossible level `impossible-01` currently uses
`underground_bunker`. That theme has an outdoor vegetation profile in the
current implementation. This was intentional to ensure that the Impossible
gameplay screen also gets the forest environment; do not assume that the
`underground_bunker` name suppresses vegetation.

The environment renderer is constructed by `SiegePlaySession`, which creates a
`SiegeThreeRenderer(canvas, run.level)`. The level-selection/difficulty screen
does not create this renderer. Therefore, a browser session on a route that
only displays Siege difficulty/level selection will not request the environment
GLBs. Start a level to enter gameplay and trigger the environment load.

The renderer currently uses these important constants:

```ts
const ROAD_WIDTH = 18;                    // gameplay/lane coordinate width
const ROAD_SURFACE_WIDTH = 24;             // visible road surface width
const ROAD_LENGTH = 8000;                 // renderer's world-space course length
const ENVIRONMENT_INSTANCE_CHUNK_LENGTH = 256;
const ENVIRONMENT_SPAWN_AHEAD_DISTANCE = 512;
const ENVIRONMENT_VIEW_DISTANCE = 380;
const MAX_ENVIRONMENT_ASSET_VERTICES = 3000;
```

The visible surface is 24 world units wide even though the gameplay road width
is 18. Environment placement uses the surface width, not the narrower gameplay
width. The scenery starts at:

```ts
minimumX = roadWidth / 2 + sideClearance
sideClearance = 4
```

With the renderer's surface width of 24, the minimum lateral distance is
`12 + 4 = 16` units from the centerline on either side. A tree or understory
placement never gets closer to the centerline than this bound.

## 4. Asset catalog

There are 18 canonical GLBs in `docs/tank/siege map/assets/`:

1. `acanthus-scatter.glb`
2. `apple-tree.glb`
3. `arborvitae-conifer.glb`
4. `autumn-field-boulder.glb`
5. `bamboo-clump.glb`
6. `bamboo-grove-clump-01.glb`
7. `birch-tree.glb`
8. `black-pine-01.glb`
9. `boulder.glb`
10. `bush.glb`
11. `cedar-sugi-01.glb`
12. `heather-shrub.glb`
13. `lily-pad-cluster.glb`
14. `lineside-oak.glb`
15. `lineside-pine.glb`
16. `lineside-shrub.glb`
17. `wildflower.glb`
18. `windbreak-poplar.glb`

The `model` identifier in a placement is the filename without `.glb`. For
example, `model: 'lineside-pine'` resolves to `lineside-pine.glb`.

These are natural/environmental assets. There are not currently separate
industrial-building, bunker-interior, or urban-ruin structure assets in this
catalog. Every supported theme uses vegetation/ground cover, though the
selected model variants differ by theme.

## 5. Placement data model

The generator returns a read-only array of placements with this shape:

```ts
export interface SiegeEnvironmentPlacement {
  readonly model: string;
  readonly height: number;
  readonly x: number;
  readonly z: number;
  readonly scale: number;
  readonly rotation: number;
}
```

Meaning of each value:

- `model`: GLB key, without the `.glb` suffix.
- `height`: target base height in world units before the randomized scale
  multiplier is applied.
- `x`: signed lateral world coordinate. Negative and positive values are the
  two roadside sides.
- `z`: longitudinal world coordinate, increasing forward along the course.
- `scale`: randomized multiplier in the profile's scale range.
- `rotation`: randomized yaw in radians from 0 inclusive to `2 * PI` exclusive.

There is no per-placement vertical coordinate. The renderer grounds each
instanced model at world `y = 0`.

## 6. Theme profiles and weights

The profile records in `SiegeEnvironment.ts` specify:

- `spacing`: longitudinal distance between candidate placement segments.
- `scale`: random multiplier range for tree placements.
- `nearTrees`: weighted tree catalog for the band nearest the road.
- `distantTrees`: weighted low-detail tree catalog for the outer band.
- `understory`: weighted shrubs, flowers, rocks, or other ground-cover catalog.
- `understoryScale`: random multiplier range for understory placements.

All five current profiles use a nominal longitudinal spacing of 10 world units.
The four non-contaminated profiles use tree scales from `0.85` to `1.3`.
`contaminated_zone` uses tree scales from `0.9` to `1.35`. All profiles use
understory scales from `1.0` to `1.55`.

Weights are relative probabilities, not percentages. For example, weight 3 in
a list with total weight 12 gives that entry approximately 25% of selections.
Selection is weighted independently for every generated placement.

### 6.1 Shared distant-tree catalog

Every supported theme uses this same outer-band tree catalog:

| Model | Weight | Base height |
|---|---:|---:|
| `lineside-pine` | 3 | 8 |
| `birch-tree` | 2 | 7 |
| `arborvitae-conifer` | 2 | 6 |
| `lineside-oak` | 2 | 7 |

No shrubs, flowers, boulders, bamboo, poplar, or other near-only tree choices
are selected for the outer band. Understory is only generated for near-tree
rows.

### 6.2 `military_outpost`

Tree scale: `0.85–1.3`. Understory scale: `1.0–1.55`.

Near trees:

| Model | Weight | Base height |
|---|---:|---:|
| `lineside-pine` | 3 | 9 |
| `windbreak-poplar` | 2 | 8 |
| `lineside-oak` | 2 | 7 |
| `arborvitae-conifer` | 2 | 6 |
| `birch-tree` | 2 | 7 |

Understory:

| Model | Weight | Base height |
|---|---:|---:|
| `lineside-shrub` | 3 | 2 |
| `bush` | 2 | 2 |
| `heather-shrub` | 2 | 1.8 |
| `acanthus-scatter` | 2 | 1.5 |
| `autumn-field-boulder` | 1 | 2 |
| `wildflower` | 3 | 1.2 |

### 6.3 `urban_ruins`

Tree scale: `0.85–1.3`. Understory scale: `1.0–1.55`.

Near trees:

| Model | Weight | Base height |
|---|---:|---:|
| `birch-tree` | 3 | 7 |
| `apple-tree` | 2 | 6 |
| `arborvitae-conifer` | 2 | 6 |
| `lineside-oak` | 2 | 7 |
| `windbreak-poplar` | 1 | 8 |

Understory:

| Model | Weight | Base height |
|---|---:|---:|
| `bush` | 3 | 2 |
| `lineside-shrub` | 2 | 2 |
| `boulder` | 1 | 1.8 |
| `autumn-field-boulder` | 1 | 2 |
| `acanthus-scatter` | 2 | 1.5 |
| `heather-shrub` | 2 | 1.8 |
| `wildflower` | 3 | 1.2 |

### 6.4 `industrial_complex`

Tree scale: `0.85–1.3`. Understory scale: `1.0–1.55`.

Near trees:

| Model | Weight | Base height |
|---|---:|---:|
| `windbreak-poplar` | 2 | 8 |
| `lineside-oak` | 2 | 7 |
| `lineside-pine` | 2 | 8 |
| `birch-tree` | 2 | 7 |
| `apple-tree` | 1 | 6 |
| `arborvitae-conifer` | 1 | 6 |

Understory:

| Model | Weight | Base height |
|---|---:|---:|
| `bush` | 2 | 2 |
| `lineside-shrub` | 2 | 2 |
| `heather-shrub` | 2 | 1.8 |
| `acanthus-scatter` | 2 | 1.5 |
| `boulder` | 1 | 1.8 |
| `autumn-field-boulder` | 1 | 2 |
| `wildflower` | 3 | 1.2 |
| `lily-pad-cluster` | 1 | 0.7 |

### 6.5 `underground_bunker`

Tree scale: `0.85–1.3`. Understory scale: `1.0–1.55`.

This profile intentionally adds outdoor vegetation despite its name.

Near trees:

| Model | Weight | Base height |
|---|---:|---:|
| `lineside-pine` | 3 | 9 |
| `arborvitae-conifer` | 2 | 7 |
| `birch-tree` | 2 | 7 |
| `windbreak-poplar` | 2 | 8 |
| `lineside-oak` | 1 | 7 |

Understory:

| Model | Weight | Base height |
|---|---:|---:|
| `lineside-shrub` | 3 | 2 |
| `bush` | 2 | 2 |
| `heather-shrub` | 2 | 1.8 |
| `acanthus-scatter` | 2 | 1.5 |
| `wildflower` | 3 | 1.2 |
| `boulder` | 1 | 1.8 |

### 6.6 `contaminated_zone`

Tree scale: `0.9–1.35`. Understory scale: `1.0–1.55`.

Near trees:

| Model | Weight | Base height |
|---|---:|---:|
| `black-pine-01` | 2 | 9 |
| `cedar-sugi-01` | 2 | 8 |
| `bamboo-clump` | 2 | 6 |
| `bamboo-grove-clump-01` | 2 | 7 |
| `lineside-pine` | 1 | 8 |
| `arborvitae-conifer` | 1 | 6 |

Understory:

| Model | Weight | Base height |
|---|---:|---:|
| `heather-shrub` | 2 | 1.8 |
| `acanthus-scatter` | 2 | 1.5 |
| `wildflower` | 3 | 1.2 |
| `boulder` | 1 | 1.8 |
| `autumn-field-boulder` | 1 | 1.8 |
| `bush` | 2 | 2 |
| `lineside-shrub` | 1 | 2 |
| `lily-pad-cluster` | 1 | 0.7 |

## 7. Seeded randomness and variation

The layout generator is reproducible for a fixed combination of:

```text
theme + levelId + variation
```

It uses an FNV-1a-style 32-bit string hash followed by a Mulberry32-style
pseudorandom generator. The implementation does not call `Math.random()` for
individual layout choices.

The relevant seed construction is:

```ts
const random = createRandom(hashSeed(`${theme}:${levelId}:${variation}`));
```

The hash and random-number generator currently used by the helper are:

```ts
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
```

The exported helper defaults `variation` to `levelId`, so direct calls with
identical inputs return identical placement arrays. In the actual renderer,
`environmentSeed` is created once per renderer instance:

```ts
private readonly environmentSeed = Math.random().toString(36).slice(2);
```

The renderer passes that value as `variation`. This gives each newly created
gameplay renderer a different layout, while that one renderer's generated
layout remains stable. In practical terms, calling the helper with its default
and starting a game are not the same randomness policy: the helper defaults
to repeatable level layouts; a fresh renderer uses a fresh run seed.

Weighted choice totals are memoized in a `WeakMap` keyed by the immutable asset
option arrays. This avoids summing the same profile weights for every tree or
understory item.

Weighted selection subtracts each option's weight from a random value in the
total weight range:

```ts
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
```

## 8. Spatial generation algorithm

The generator signature is:

```ts
createSiegeEnvironmentLayout(
  levelId: string,
  theme: string,
  roadLength: number,
  roadWidth: number,
  variation = levelId,
  viewHalfWidth = 160,
): readonly SiegeEnvironmentPlacement[]
```

### 8.1 Theme lookup and validation

1. Look up the theme as an own property of the profile record.
2. If the theme is unsupported, return an empty array.
3. For supported themes, reject invalid inputs:
   - `roadLength` must be finite and greater than 24.
   - `roadWidth` must be finite and positive.
   - `viewHalfWidth` must be finite and greater than `roadWidth / 2 + 7`.
4. Create a seeded random generator and produce placements.

Because unknown themes return before dimension validation, invalid dimensions
for an unknown theme result in an empty array rather than a `RangeError`.

### 8.2 Longitudinal spacing

Generation starts 8 world units down the road and stops at `roadLength - 12`.
Each profile uses `spacing = 10`. For each segment, the nominal Z coordinate is
perturbed by up to 35% of the spacing in either direction:

```ts
const start = 8;
const jitter = profile.spacing * 0.35;

const z = Math.min(
  roadLength - 12,
  Math.max(start, segmentStart + (random() * 2 - 1) * jitter),
);
```

For the renderer's `roadLength = 8000`, the loop has 798 candidate segment
starts (`8`, `18`, ..., `7978`); each generated Z is clamped to `[8, 7988]`.
Tree rows are generated on both sides for every segment. Nearby understory Z
values can move by up to half the profile spacing, then are clamped to the same
course limits.

### 8.3 Lateral near/far bands

The generator computes:

```ts
const sideClearance = 4;
const minimumX = roadWidth / 2 + sideClearance;
const lateralSpacing = 14;
const nearBandWidth = Math.min(viewHalfWidth - minimumX, 32);
const nearTreeRows = Math.ceil(nearBandWidth / 8);
const outerBandWidth = viewHalfWidth - minimumX - nearBandWidth;
const outerTreeRows = outerBandWidth > 0
  ? Math.ceil(outerBandWidth / lateralSpacing)
  : 0;
```

For each side (`-1` and `+1`):

- Near tree rows fill up to 32 units laterally beyond the road clearance.
- Near rows are spaced at approximately 8 units.
- Outer rows fill the rest of the supplied view half-width at approximately
  14-unit intervals.
- Each row gets a small random offset from its nominal lateral slot.
- Near rows select from the current theme's `nearTrees` list.
- Outer rows select only from the shared `distantTrees` list.
- Each near tree creates 2, 3, or 4 understory placements.
- Outer tree rows create no understory.

The key catalog switch is effectively:

```ts
const isNearTree = row < nearTreeRows;
const asset = chooseAsset(
  isNearTree ? profile.nearTrees : profile.distantTrees,
  random,
);

if (!isNearTree) continue; // Only near rows spawn understory.
```

The actual row X calculation uses a small random offset within each row's
width. The absolute X coordinate is multiplied by the current side (`-1` or
`+1`):

```ts
const x = row < nearTreeRows
  ? minimumX +
    ((row + random() * 0.8) / nearTreeRows) * nearBandWidth
  : minimumX +
    nearBandWidth +
    ((row - nearTreeRows + random() * 0.8) / outerTreeRows) * outerBandWidth;
```

Understory's X coordinate is offset around its associated near tree, but
clamped to the near band. This prevents flowers/shrubs from spreading into the
outer distance rows. There is no mesh-aware overlap test, collision avoidance,
or per-asset exclusion radius; the row structure and random jitter provide the
layout rather than a physics/spatial occupancy system.

### 8.4 Camera-dependent view width

The renderer calculates the layout's half-width once, when it loads props:

```ts
const viewHalfWidth =
  Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) *
  viewAspect *
  ENVIRONMENT_VIEW_DISTANCE;
```

Current camera FOV is 54 degrees and `ENVIRONMENT_VIEW_DISTANCE` is 380 world
units. `viewAspect` is measured from the canvas's client width/height during
renderer construction, with `16 / 9` used if either dimension is zero. This
approximates the camera's horizontal half-frustum width at the chosen distance.

The camera aspect is updated by `resize()`, but environment placements are not
regenerated on resize. Thus, if the viewport aspect changes substantially
after renderer construction, the camera frustum can become wider or narrower
than the originally generated lateral coverage. This is a current limitation.

Example with the pure generator's default `viewHalfWidth = 160` and the
renderer surface width 24:

- `minimumX = 16`
- `nearBandWidth = 32`
- `nearTreeRows = 4`
- `outerBandWidth = 112`
- `outerTreeRows = 8`
- 12 tree rows per side at each longitudinal segment

For a 16:9 renderer canvas at construction, the formula produces a larger
half-width (about 344 units), resulting in 4 near rows and about 22 outer rows
per side. The actual generated count therefore depends on the initial canvas
aspect ratio, and a wide canvas can produce many more positions than a narrow
one.

### 8.5 Approximate generated position count

For an 8000-unit road, the current generator creates 798 longitudinal
segments. With the pure helper's default half-width of 160:

- Trees: `798 segments * 2 sides * 12 rows = 19,152`.
- Near trees: `798 * 2 * 4 = 6,384`.
- Understory: 2–4 per near tree, or 12,768–25,536.
- Total: approximately 31,920–44,688 placements, depending on random
  understory counts.

With a 16:9 renderer canvas, the camera-derived half-width is larger and the
outer row count rises; the total number of layout records can exceed 54,000.
These are layout records for the whole course, not all simultaneously active
rendered meshes. Instance chunking limits which groups are attached to the
scene at once, but it does not avoid generating the full placement array or
starting loads for all model types present in that array.

## 9. Rendering, loading, and instancing

### 9.1 Asset discovery and requests

The renderer uses Vite's URL glob for all supplied GLBs:

```ts
const SIEGE_ENVIRONMENT_ASSETS = import.meta.glob<string>(
  '../../../docs/tank/siege map/assets/*.glb',
  { eager: true, query: '?url', import: 'default' },
);
```

This makes the assets part of the production build and gives the renderer
bundler-generated URLs. During a level, generated placements are first grouped
by model. The renderer finds the matching GLB and starts loading each unique
model present anywhere in the generated course layout.

Important network implication: GLB loading is not deferred until the camera
reaches a particular 256-unit chunk. The layout is generated for the whole
road, grouped by model, and each used model is requested during renderer
initialization. Chunk activation controls instanced scene objects, not which
model files are fetched.

The environment uses the same configured `GLTFLoader` as the road/grass
terrain setup. A `DRACOLoader` is configured with the app's `draco/` decoder
path. Environment source scenes are cached in a module-level map of promises
keyed by model name, so multiple renderer instances can reuse an already
loaded model. The cache is module-level and has no current eviction policy;
loaded source scenes can therefore remain resident after a gameplay renderer
is disposed. Chunk disposal releases active instance buffers, not these shared
cached source assets.

Missing model registration, empty asset URLs, GLB load errors, and instance
preparation errors are written to `console.error`. These optional scenery
errors do not intentionally prevent the Siege gameplay engine from running.

### 9.2 Geometry simplification

After an environment GLB loads, each mesh is checked independently. If its
position-attribute count exceeds 3000 vertices, `SimplifyModifier` is asked to
remove enough vertices to target 3000. Smaller meshes are left as-is. The
original geometry is disposed after replacement.

This is a common simplification cap, not two separately authored mesh LODs:

- Near and far placements do not have different geometry versions selected
  from the camera distance.
- Near/far LOD is primarily a catalog choice in the placement generator.
- Near-only choices may have their source mesh simplified to at most 3000
  position vertices per mesh.
- The distant catalog uses four simpler-looking tree assets and does not
  include the more costly ground-cover assets.

Therefore, avoid describing the current implementation as billboard LOD,
continuous distance LOD, or a switch between two versions of the same model.
There is no such mechanism currently.

### 9.3 Instance transforms

For each asset and 256-unit chunk, the renderer builds an `InstancedMesh` from
the loaded source mesh. All instances of that source mesh in that asset/chunk
share the same geometry and material.

The renderer:

1. Computes the model's bounding box and vertical dimensions.
2. Rejects assets with invalid height or no mesh.
3. Centers the asset on X/Z and grounds it at its bounding-box minimum Y.
4. Computes uniform scale as
   `(placement.height * placement.scale) / modelBoundsHeight`.
5. Applies lateral/longitudinal translation, random Y rotation, scale, and
   source-mesh world transform to each instance matrix.
6. Disables cast and receive shadows for environment instances.
7. Computes the instanced mesh bounding sphere and adds it to the scene.

Environment meshes are decorative and deliberately avoid the additional
rendering cost of their own shadows.

### 9.4 Active chunk window

Placements are grouped by:

```ts
chunk = Math.floor(placement.z / 256)
```

On each renderer update, the current camera Z determines the first active
chunk. The active end is the chunk containing `cameraZ + 512`. For each model,
the renderer creates instanced groups only for chunks in this range, removes
groups outside it, and disposes their `InstancedMesh` instances. The model
source geometry/material remains in the shared source cache.

This bounds the live instance groups to the camera's current forward area and
approximately 512 units ahead. Chunking does not remove the layout data, reduce
the number of unique GLB assets requested at startup, or guarantee that all
instances in a chunk are visible in the camera frustum. Three.js frustum culling
operates on the resulting instanced meshes.

### 9.5 Lifecycle and cleanup

`SiegePlaySession` disposes the `SiegeEngine` when the gameplay component is
unmounted. The engine disposes its renderer. The renderer:

- Removes listeners and disposes its Three.js rendering/composer resources.
- Removes environment instanced groups and disposes their instance buffers.
- Does not dispose shared cached source model assets as if it owned them.
- Uses a `disposed` guard in async load completions so a renderer unmounted
  while a model is loading does not attach new scene objects afterward.

## 10. Performance characteristics and known tradeoffs

The environment is optimized relative to creating a separate Three.js mesh for
every prop, but it is not free:

- The whole-course placement array is generated up front.
- Every unique model used in that layout begins asynchronous loading up front.
- Many instances may be represented by one draw submission per source mesh,
  model, and active chunk rather than one submission per prop.
- Near rows add 2–4 understory instances per near tree.
- Mesh simplification only affects assets whose individual mesh exceeds 3000
  vertices; it does not cap total scene vertices or total draw calls.
- The camera-derived lateral width increases placement rows on wider screens.
- Three.js renderer, terrain, arena sky, tanks, gates, effects, and postprocessing
  also contribute to frame cost. Environment optimization alone does not prove
  a target frame rate.

The original design goal is to preserve richer vegetation near the road while
using only four tree choices at distance, reducing the cost of representing a
lush view. No specific FPS improvement or device performance guarantee is
asserted by the layout tests.

## 11. Test coverage and how to verify behavior

The focused test file currently checks:

- Same level/theme/variation yields the same pure-helper layout.
- Changing the variation changes the layout.
- Different level IDs sharing a theme can generate different layouts.
- Unknown themes (including `constructor`) return no placements.
- `underground_bunker` produces trees and understory.
- Placements stay outside the supplied road width and within the battlefield
  length/view-width bounds.
- Full roadside density and all 18 models are exercised across the configured
  forest themes.
- Prominent scenery is present near the beginning of a level.
- Placements beyond the near band use only the shared four-model distant tree
  catalog.
- Invalid dimensions for a supported theme throw `RangeError`.

Useful package commands from `artifacts/state-565-migration/`:

```powershell
pnpm exec vitest run tests/frontend/game/siege/SiegeEnvironment.test.ts
pnpm run typecheck
pnpm run build
```

For browser/network diagnosis, make sure the app has entered an actual Siege
gameplay session. The selection screen does not construct
`SiegeThreeRenderer`; the renderer is created after the player starts a level.
On gameplay startup, expect the terrain and environment requests to occur
asynchronously. The exact environment GLB set depends on the selected theme and
which model IDs occur in that renderer's randomized layout.

No screenshot-based check is required to understand this system. If visual
verification is performed, use the actual in-gameplay route and avoid
conflating a difficulty-selection screen with the renderer scene.

## 12. Safe change guidance for a future engineer

When adding or changing environment behavior:

1. Keep profile model IDs aligned exactly with `.glb` basenames.
2. Update the profile tables and this document when adding a theme or changing
   weights, heights, scales, or the near/far catalog.
3. Add a focused test for any new placement rule, especially bounds, theme
   behavior, and near/far separation.
4. Preserve unsupported-theme behavior unless an explicit fallback profile is
   intended. Do not silently map unknown themes to an unrelated environment.
5. Consider source geometry cost, material count, texture payload, and
   instance count together; a 3000-vertex cap is per mesh, not per model.
6. If adding true distance LOD, make the two geometry/catalog paths explicit
   and avoid accidentally reusing one simplified source for both quality
   levels.
7. If changing viewport behavior, decide whether resize should regenerate the
   layout or whether fixed world coverage is desired. Current code computes
   environment width only during renderer construction.
8. If reducing startup network cost, note that current model loads are driven
   by model IDs anywhere in the full-course layout. Chunk-based streaming would
   require changing the asset loading lifecycle, not only the active mesh
   window.
9. Keep decorative props out of the gameplay corridor. The current algorithm
   uses a four-unit clearance beyond half the visual road width and clamps
   understory to the near band.
10. Do not claim deterministic retries for the actual game unless the renderer
    run seed policy is changed; the pure helper is deterministic for fixed
    inputs, while each new renderer currently creates a fresh variation seed.

## 13. Historical note

`siege-environment-variation-plan.md` is an earlier planning document. Its
suggestion to suppress outdoor vegetation for `underground_bunker` and its
retry-determinism acceptance language do not fully describe the current
implementation:

- `underground_bunker` currently has a forest profile.
- A new renderer currently uses a fresh random variation seed.
- The current near/distant tree catalog split and common 3000-vertex
  simplification behavior are implementation details added after that plan.

When the old plan and current code differ, treat `SiegeEnvironment.ts`,
`SiegeThreeRenderer.ts`, tests, and this current-state reference as the more
recent description.

## 14. Current performance implementation

This section describes the optimized runtime now implemented in
`SiegeThreeRenderer.ts`. The pure layout generator remains responsible for
deterministic, theme-specific positions. Tier filtering, LOD selection, cell
visibility, and asset loading are separate renderer concerns; the generator's
placement behavior is not replaced by a lower-density layout.

### 14.1 Runtime flags and tier selection

The renderer reads these optional query parameters from the page URL:

| Parameter | Effect |
|---|---|
| `perf=1` | Adds a DOM overlay with renderer draw calls, triangles, frame average, frame p95, and active tier/override state. |
| `seed=<string>` | Fixes the layout variation for repeatable runs. |
| `env=0` | Disables environment GLB and atlas requests and all environment scenery. Terrain, sky, tanks, and gameplay continue. |
| `tier=low`, `tier=medium`, or `tier=high` | Forces a manual quality tier and disables automatic tier changes for that run. |

Without a manual `tier`, desktop starts at Medium. A coarse-pointer viewport
no wider than 700 CSS pixels starts at Low. Unknown themes have no environment
profile and therefore do not request scenery. The `underground_bunker` theme
is a supported outdoor-vegetation profile, including in Impossible mode.

The performance overlay collects up to 240 frame durations. It updates about
every 250 ms and reports the 95th-percentile sample. Renderer info uses
`autoReset = false`, with a single reset per frame so render and composer passes
are included. Low tier skips the postprocessing composer; other tiers use it.

### 14.2 Density filtering and rendering limits

The renderer derives the layout half-width from the initial camera aspect
(with a 16:9 minimum), vertical FOV, initial tier's forward visibility range,
and a 48-unit visibility pad. This lets the field reach the far horizontal
view, including wider initial viewports. The initial quality tier selects the
scenery density once for the run;
`filterForTier` deterministically filters placements using model ID and world
coordinates. Automatic quality changes do not re-filter or rebuild scenery.

| Setting | Low | Medium | High |
|---|---:|---:|---:|
| Near-tree keep fraction | 2/4 | 3/4 | 1 |
| Outer-tree keep fraction | 1/6 | 3/6 | 5/6 |
| Understory keep fraction | 2/12 | 4/12 | 8/12 |
| Tree view distance | 350 | 500 | 650 |
| Understory view distance | 60 | 100 | 140 |
| Roadside LOD0 band | 48 units | 48 units | 48 units |
| Mid-forest LOD1 band | 48-96 units | 48-96 units | 48-96 units |
| Outer-forest LOD | Impostors | Impostors | Impostors |
| Pixel-ratio cap | 1.0 | 1.5 | 2.0 |

Tree mesh LOD is based on lateral distance from the road, not forward camera
distance. Trees within 48 units of the road centerline use optimized LOD0;
trees from 48 to 96 units use LOD1; outer-forest trees use atlas impostors.
This keeps an instance's mesh quality stable as the camera travels past it.
Forward distance controls visibility only: each tier uses its tree view
distance, and understory uses LOD0 only up to its shorter tier-specific
distance. The first 48 units are derived from half the 24-unit road width,
four units of road-edge clearance, and the 32-unit near-road placement band.
Black pine and cedar, which retain substantially more source detail than the
older roadside-only tree choices, are now included in the near-road catalogs
for the normal forest themes as well as the contaminated theme.

The plan's scenery-only draw-call and triangle limits are not live-device
measurements. Unit tests check the theoretical scenery pool/draw-call budget;
the browser overlay reports the entire scene, including terrain, tanks, gates,
effects, and postprocessing. A controlled scenery-on minus scenery-off
comparison at identical game state is still required to certify the plan's
runtime budgets.

### 14.3 Optimized GLBs and lazy requests

The 18 source GLBs remain unchanged in `docs/tank/siege map/assets/`. The
offline optimizer writes variants into
`docs/tank/siege map/optimized/`: each source has a LOD0 candidate, and tree
models have a LOD1 candidate. The impostor atlas is generated into the same
directory. The budget checker enforces:

- Tree LOD0: at most 3,000 triangles; tree LOD1: at most 300.
- Small foliage LOD0: at most 600 triangles; other non-tree LOD0: at most 1,000.

At runtime, Vite globs for optimized GLBs and the atlas are lazy, not eager.
Their URL modules are invoked only for models selected by the current theme and
tier; this matters for `env=0`, which must not trigger eager requests. The
renderer groups current placements by model, requests LOD0 first, and then
requests LOD1 for selected tree models in every tier. The atlas is requested
only when environment scenery is enabled.

Earlier Impossible/`underground_bunker` Low tier checks confirmed requests
were limited to selected theme assets, and an `env=0` check observed no
optimized environment requests. Recheck network behavior after changes to the
selected model set; these are local browser observations, not CDN or device
certification.

### 14.4 Pooled instances and cell visibility

Placement transforms are precomputed, and persistent `InstancedMesh` pools are
created per model and LOD. Pool capacity is based on the full relevant
placement set rather than silently truncating visible instances. Instance
matrices are refreshed when the camera enters a new 32-unit world cell, not on
every frame. Reusing pools avoids repeatedly allocating chunk meshes.

Placements are grouped into 32-by-32-unit cells. A precomputed V-shaped set of
cell offsets approximates the camera frustum using vertical FOV, aspect ratio,
the fixed scenery tier's view distance, a 16-unit model-radius pad, one
32-unit travel margin, and the same aspect-derived lateral bound as the layout.
The mask is rebuilt when the viewport changes; world placements remain fixed.
The layout is sized at initialization, so a later resize to a wider aspect
ratio than the initial view can exceed the generated field. Current camera
movement is forward along Z with fixed orientation and no reverse or camera
sway. Re-check camera behavior before changing this assumption.

Far-tree impostors share a single instanced draw pool with per-instance atlas
UV rectangles. The continuous treeline backdrop strips were removed after
visual review because the full-atlas planes produced a repeated silhouette
sheet at the horizon. The generated atlas contains eight silhouette tiles; it
is a visual approximation, not a fully rendered per-model billboard. The
current mask and LOD boundary behavior have focused unit tests. Screenshots
after resize and visual edge-gap review remain human checks.

### 14.5 Adaptive quality

Automatic quality ignores the first three seconds, then evaluates two-second
windows using p95 frame time. It downgrades after two slow windows, using a
target of 33.3 ms for Low and 16.7 ms otherwise, plus 1.5 ms timer tolerance.
After 20 good seconds it tries one tier higher; a slow trial reverts. These
changes affect render resolution and whether postprocessing is used, not
scenery membership or per-instance LOD, preventing mid-run scenery rebuilds.
Hidden-tab time is excluded and resets the current measurement window. A
manual `tier` query override bypasses this controller.

The quality controller has unit tests for the transitions. This algorithm
responds to observed JavaScript renderer-frame samples; it is not a guarantee
of a particular device frame rate or thermal behavior.

### 14.6 Preparation, errors, and asset lifecycle

`SiegePlaySession` waits for `renderer.ready` before constructing
`SiegeEngine`. While preparation is pending, the renderer displays a static
loading backdrop. Preparation waits for the current environment loads, atlas,
terrain/tank assets, and `renderer.compileAsync`. Compilation errors and
optional environment-load failures are logged; scenery failures do not
intentionally block gameplay. A disposed renderer is guarded in async
completion paths.

Environment source scenes are cached by model and LOD with reference counts.
Changing tiers or disposing a renderer releases unused references; geometry,
materials, and textures are disposed when the last owner releases a loaded
scene. The cache and disposal behavior has not yet been validated through five
repeated real-browser mount/unmount cycles with stable `renderer.info.memory`.

### 14.7 Validation status

The implemented validation includes deterministic tier-filter tests, cell-mask
coverage tests, LOD boundary and adaptive-quality tests, a theoretical
per-tier draw-call budget test, TypeScript checking, production build, and the
offline optimized-asset budget checker. A local browser check confirmed
successful gameplay startup, no page errors, no optimized-asset requests with
`env=0`, and tier-selected optimized requests with scenery enabled.

The complete Siege test suite still has one unrelated rules expectation
failure, with 130 tests passing, and six unhandled `onGameStart is not a
function` errors in UI tests. Focused environment tests and the renderer-ready
gating test pass. No screenshots were captured because screenshot capture had
previously caused problems in the user's environment.

The following are explicitly **not verified, human required**:

- Visual approval of the integrated simplified assets, impostor silhouettes,
  and screen-edge coverage.
- Frame rate on a budget Android phone, mid-range phone, or
  integrated-graphics laptop.
- No frame over 100 ms after loading.
- Ten-minute thermal and memory behavior.
- Stable renderer memory across five mount/unmount cycles.

For manual checks, start a Siege game and append `?perf=1&seed=review` to the
URL. Compare scenery with `&env=0`; force quality with `&tier=low`,
`&tier=medium`, or `&tier=high`. Keep the same seed and viewport when comparing.
