# 04 — Performance Rules

Target: **60 fps sustained at 1920×1080 on a mid-range laptop with integrated graphics, on battery-limited stage
power, mirrored to a projector.** That is a 16.6 ms frame; we budget **10 ms** and keep 6 ms of headroom for the
compositor, the OS, screen mirroring and the presenter's Zoom-still-running-in-the-background reality.

## Per-frame budget

| Slice | Budget | Notes |
| --- | --- | --- |
| field canvas painters | 4.0 ms | particles/contours/ribbons; half-rate at tier < 2 |
| structure (SVG mutation + style/layout/paint) | 4.0 ms | dominated by *number of animated nodes*, not by geometry complexity |
| type layer | 0.6 ms | transforms + a handful of `textContent` writes |
| glow canvas | 1.0 ms | small coverage only |
| GSAP tween processing | 0.4 ms | ≤ 400 active tweens; timelines are cheap when idle |
| **total JS** | **10 ms** | measured as p95 over a scene, not average |

Per-scene caps (enforced by `cost()` sum at mount, warn in dev, auto-downgrade in prod):

```
particles      ≤ 2400 (tier2) / 1200 (tier1) / 500 (tier0)
canvas drawImage calls ≤ 3000/frame        additive fill coverage ≤ 2.2 × screen area
SVG nodes total ≤ 1400                     SVG nodes animated per frame ≤ 300
DOM text nodes rewritten per frame ≤ 12    active GSAP tweens ≤ 400
Path2D strokes/frame ≤ 120                 contour grid ≤ 64×36 recomputed ≤ every 4 frames
mount-time compute per scene ≤ 8 ms        scene chunk ≤ 60 KB gzip
```

## DPR policy

The projector is DPR 1. The laptop panel may be DPR 2. Mirroring means we might render at either. Policy:

```ts
backingScale = clamp(devicePixelRatio * stageScale, 0.75, DPR_CAP[layer])
DPR_CAP = { field: 1.0, glow: 1.0, structureCanvas: 1.5 }   // SVG/DOM: no cap needed, vector
```

- Field and glow canvases are **hard-capped at 1.0**. A 4× pixel increase for a particle haze is invisible on a
  projector and costs 4× fill rate. Non-negotiable.
- The only canvas allowed 1.5 is a fallback rasteriser for `HorizonBands`/`AtrophyGrid` at high series counts, where
  thin lines alias visibly.
- All *text and crisp geometry lives in SVG/DOM*, so it is resolution-independent for free. This is the main reason
  the layer split is worth its complexity.
- Re-init on `resize` and on `matchMedia('(resolution: 1dppx)')` change, debounced 200 ms. Never per frame. Canvases
  reset their transform and painters get a `resize` callback; nothing else recomputes.

## What to animate

Cheap and allowed freely:
- **canvas**: `drawImage` of pre-baked sprites, `Path2D` strokes, `setTransform`, integer-ish coordinates.
- **DOM/SVG**: `transform` (`translate`/`scale`/`rotate`) and `opacity` — compositor-friendly.
- **SVG**: `stroke-dashoffset` (draw-on), `stroke-opacity`, small-count `cx/cy/r`, `transform` on a `<g>` rather
  than on 200 children.
- **numeric channels**: any number of `Num` tweens — they touch no DOM.

Allowed with limits:
- `stroke-dasharray` changes (≤ 120 elements/frame), `d` attribute rewrites (≤ 40 paths/frame, ≤ 300 points each),
  `textContent` (≤ 12 nodes/frame), `clipPath` rect geometry (≤ 4/frame), `mask` opacity (not geometry).
- `will-change: transform` on at most 6 elements at a time; each one is a GPU layer and VRAM on an integrated GPU is
  the scarce resource.

## What never animates (hard bans)

1. **Blur of any kind per frame** — `feGaussianBlur/stdDeviation`, CSS `filter: blur()`, `backdrop-filter`. Bake
   glows into sprites (`lib/sprites.ts`) or use additive draws on the glow canvas. A single animated 400 px blur
   costs more than the entire particle field.
2. **SVG filters at all** during motion (`feTurbulence`, `feDisplacementMap`, `feMorphology`). If a scene needs
   turbulent edges, pre-bake a noise texture and use it as a mask.
3. **Layout-triggering properties**: `width/height/top/left/margin/padding/font-size`, `x/y` on `<foreignObject>`,
   `viewBox` on the shared SVG root (re-layouts every child).
4. `box-shadow`, `border-radius`, `text-shadow` on animated elements.
5. `clip-path: polygon(...)` with more than 8 points per frame; large `mask-image` geometry changes.
6. Per-particle `ctx.arc()` / `ctx.shadowBlur` / `globalAlpha` churn per particle (batch by alpha bucket instead:
   3 buckets max).
7. `getBoundingClientRect` / `getComputedStyle` / `getTotalLength` / `getPointAtLength` inside the frame loop. All
   measurement happens at mount or on beat change, cached in a `Map`.
8. React `setState`, context value changes, or new object props during a frame.
9. Creating objects per particle per frame (no `{x,y}` allocations — SoA typed arrays, reused vectors). GC pauses
   are visible on a projector.

## What to freeze

- **Off-beat systems**: a primitive whose inputs are static for > 0.5 s stops its framer and keeps its pixels
  (`useFrame` returns early via an `idle` check; canvas painters skip the clear so their last frame persists).
  Implemented once in `useIdleFreeze(inputs, {holdMs: 500})` and used by every ambient primitive.
- **Off-stage scenes**: unmounted 400 ms after a transition; their framers are removed on unmount by construction.
- **During transitions**: the outgoing scene is rasterised to a bitmap (`freezeToBitmap`) so a busy scene costs one
  `drawImage` while it fades.
- **The overview grid**: static posters only, zero live scenes.
- **Blackout (`.`/`B`)**: the loop stops entirely (`loop.stop()`), which also makes it a genuine "cool the laptop
  down" key mid-talk.
- **`?static=1&t=`**: renders exactly one frame then parks the ticker — deterministic screenshots for the
  implementing agent and for visual regression.

## Baking and precomputation

| Thing | When | Where |
| --- | --- | --- |
| radial/streak sprite atlas (4 sizes × 3 tints × 2 modes) | app boot, once, off-thread if available | `lib/sprites.ts` |
| force-directed graph layouts | build script | `scripts/precompute-layouts.ts` → `public/data/*.json` |
| streamgraph offsets, sankey ribbon paths, beeswarm packing | build script or mount `useMemo` | `<Name>.geometry.ts` |
| path resampling for morphs (`resample(path, 256)`) | mount, memoised in a module-level `Map` keyed by `d` | `lib/path.ts` |
| Catmull-Rom → cubic Bézier conversion | mount | `lib/geom.ts` |
| noise permutation tables | module init | `lib/noise.ts` |
| `Intl.NumberFormat` instances | module init, cached by format key | `lib/format.ts` |

Path morphing does **not** use `MorphSVGPlugin` for data-driven shapes: our shapes are generated, so we resample
both to the same vertex count once and lerp arrays per frame (one `d` string build, no plugin, deterministic). The
plugin is available (free since gsap 3.13) and is the right tool for *hand-drawn* icon morphs only.

## The governor

```ts
export type QualityTier = 0 | 1 | 2;                     // 0 safe, 1 reduced, 2 full

// engine/PerfGovernor.ts
// - samples the last 90 frame deltas, keeps p50 and p95
// - downgrade when p95 > 22ms AND p50 > 15ms for 45 consecutive frames
// - never upgrade mid-scene; may upgrade once on scene entry if p50 < 11ms for 120 frames
// - at most one downgrade per scene (prevents oscillation)
// - overridable: ?q=0|1|2 pins the tier; ?safe=1 == q=0
```

Tier effects (each primitive reads `quality` and applies its own table; defaults live in `lib/quality.ts`):

| | tier 2 | tier 1 | tier 0 |
| --- | --- | --- | --- |
| particle count | 100 % | 55 % | 22 % |
| field layer rate | 60 fps | 30 fps | 30 fps |
| trails | on | on | off |
| contour resolution | 48 | 32 | 24 (lines only) |
| glow layer | on | reduced coverage | off |
| grain veil | on | on | off |
| small-multiples cells | all | all | ≤ 12 |
| `GlyphErode` | per-char | per-word | static |
| number morphs | all | all | snap to final |

Tier 0 must still tell the whole story: **no primitive may become unreadable at tier 0**, only less alive. Reviewers
check this by loading every scene with `?safe=1`.

## Measurement protocol (the implementing agent must run this)

1. `npm run build && npm run preview` — always measure production builds; dev-mode React is 2–4× slower.
2. For each scene: `#/s/<id>/0` then hold `→` to the end, with the debug HUD on (`?hud=1`).
3. Record p50/p95 frame time per beat. `scripts/perf-report.ts` drives this with Playwright if available and writes
   `perf/report.json`; otherwise it is a manual pass with the HUD.
4. Gates: p95 ≤ 20 ms at tier 2 on the dev machine; no scene may trigger more than one auto-downgrade; no GC pause
   > 12 ms during a beat (check the allocation rate — it should be ~flat inside a scene).
5. Rehearse once on the actual projector at the actual resolution with the actual power profile. Then set
   `DEFAULT_TIER` accordingly and commit it.

## Projector-day checklist (goes in the README)

- Chrome/Edge, fullscreen, extensions off, hardware acceleration on, `chrome://flags` untouched.
- Plugged in; OS power mode "best performance"; battery saver off (it silently caps to 30 fps).
- Display scaling 100 %, refresh 60 Hz, **mirrored at 1920×1080** (extended-desktop mismatch is the #1 stutter
  cause; if the panel is 4K, set the laptop panel to 1920×1080 too).
- Load the deck once and press `Home` (warms every shader/sprite path), then `.` to blackout until go-time.
- Wi-Fi off is safe: no network requests after boot.
- Keep `?safe=1` in the address bar history as the escape hatch.
