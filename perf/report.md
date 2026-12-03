# Siege Environment Performance Report

## Summary

Implemented tiered environment filtering, offline optimized GLBs, distance
LODs and impostors, persistent instance pools, cell-based visibility,
adaptive quality, lazy theme/tier asset loading, renderer preparation, and
reference-counted environment asset cleanup.

This work reduces the scenery workload by design, but it does **not** establish
that gameplay lag is fixed on target devices. Real-device, thermal, memory,
and visual checks remain open and are listed below.

## Before and after observations

The pre-change integrated-browser samples are in [baseline.md](./baseline.md).
They used a 1280 x 720 and a 390 x 844 viewport and showed a very large scenery
triangle contribution. Those runs were not device benchmarks.

The post-change values below were read from the in-game `?perf=1` overlay in a
local browser at 682 x 674 CSS pixels, DPR 1.25. The level was Impossible
(`underground_bunker`), seed `perf-report`; readings were taken about eight
seconds after starting each run.

| Tier / scenery | Draw calls | Triangles | Frame avg | Frame p95 |
|---|---:|---:|---:|---:|
| Low / off (`env=0`) | 203 | 406,136 | 7.40 ms | 10.10 ms |
| Low / on | 273 | 418,739 | 8.83 ms | 11.10 ms |
| Medium / on | 273 | 485,242 | 12.09 ms | 17.00 ms |
| High / on | 234 | 578,396 | 10.88 ms | 17.30 ms |

These are non-controlled whole-scene readings: gameplay continued, camera and
horde state were not fixed, and the viewport differs from the baseline. The
draw-call and triangle limits in the plan are scenery-only deltas, so this
table cannot certify those limits or demonstrate a reliable before/after
performance improvement. No screenshots were captured due to the prior
screenshot-related issue.

## Asset and request validation

- `pnpm run siege:check-asset-budgets` passed for all optimized LOD0/LOD1
  variants. Maximum budgets are 1,000 triangles for tree LOD0, 300 for tree
  LOD1, 300 for larger understory, and 100 for flowers/lily pads/scatter.
- With `env=0`, gameplay started and no optimized environment GLB or atlas
  request was observed.
- With scenery enabled in Low tier on `underground_bunker`, only selected
  theme LOD0 assets and the atlas were requested; no LOD1 or unrelated theme
  GLBs were requested.
- Both browser checks reported no page errors. Screenshots were deliberately
  not taken.

## Tests and build

- `pnpm run typecheck` — passed.
- Focused environment, visibility, and quality tests — 25 passed.
- `pnpm run siege:check-asset-budgets` — passed.
- `pnpm run build` — passed; Vite retains its existing large `GamePage` chunk
  warning.
- Full Siege tests — 130 passed, 1 failed, plus 6 unhandled errors. The failure
  is the existing `SiegeRules.test.ts` expectation that `remainingHorde` is 1
  (actual 11). The unhandled UI-test errors are `onGameStart is not a
  function`. Neither is caused by environment-tier logic; the renderer mock in
  the UI tests now implements the new `ready` promise.

## Implementation details and deviations

- `createSiegeEnvironmentLayout` remains the source of deterministic
  placements; filtering is in a separate tier module.
- Runtime layout width is fixed at 120 units.
- Pools use precomputed transforms, maximum placement capacities, and a
  32-unit cell visibility mask.
- Trees use optimized LOD0/LOD1 assets and a shared impostor atlas. The
  continuous horizon backdrop strips have since been removed because they
  displayed the atlas as a conspicuous repeated silhouette sheet; individual
  far-tree impostors remain. The performance samples above predate this
  visual correction.
- Environment and atlas Vite globs are lazy. This fixes an eager-import issue
  that caused optimized assets to be requested even when `env=0`.
- Renderer readiness awaits scene preparation and shader compilation before
  the Siege engine begins. Environment loading errors are logged without
  intentionally blocking gameplay.
- The source GLBs were not modified.
- A controlled scenery-on/off sample at fixed game state, fixed camera, and
  planned 1280 x 720 / 390 x 844 sizes was not captured.
- The plan's screenshot comparison, live-device checks, and five-cycle memory
  check were not completed.

## Not verified, human required

- Visual approval of simplified foliage, impostor silhouettes, and edge
  coverage after resize.
- Frame rate on a budget Android phone, mid-range phone, and
  integrated-graphics laptop.
- No frame over 100 ms after loading.
- Ten-minute thermal and memory behavior.
- Stable `renderer.info.memory` after five mount/unmount cycles.

For manual checks, start a Siege gameplay run and use:

- `?perf=1&seed=review` to show the performance overlay with a repeatable
  environment layout.
- `&env=0` to disable the decorative environment.
- `&tier=low`, `&tier=medium`, or `&tier=high` to select a manual tier.

Keep the seed, viewport, level, camera/game state, and observation duration
identical when comparing scenery on and off. Do not treat headless or
integrated-browser timings as device performance.
