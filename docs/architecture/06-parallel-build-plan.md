# 06 — Parallel Build Plan

## The primitive contract (`src/viz/CONTRACT.md`)

Every primitive directory contains exactly this shape:

```
src/viz/<Name>/
├─ index.tsx        # the component + static metadata; the ONLY file scenes import
├─ types.ts         # <Name>Props (exported); no imports from viz/* or scenes/*
├─ geometry.ts      # pure functions, no React, no canvas, fully unit-testable
├─ cost.ts          # cost(props, tier): CostEstimate
├─ lab.tsx          # labProps + control definitions for the harness
└─ notes.md         # what it means, how to drive it, what it looks like in Erode
```

Rules, all machine-checkable by `scripts/check-contract.ts`:

1. **Imports**: may import from `@/engine`, `@/lib`, `@/design`, and its own directory. May **not** import from
   `@/scenes/*` or from another `@/viz/*`. (Exception: the three meta-primitives `MirrorPair`, `SmallMultiples`,
   `FocusMask`, which take children/components as props rather than importing them.)
2. **Exports**: `index.tsx` default-exports nothing; it named-exports the component with `primitiveId`, `layer`,
   `cost` attached, matching `VizPrimitive<P>`.
3. **No frame-time React**: no `setState`/`useReducer` call inside `useFrame`/`usePainter`. Enforced by lint rule and
   by review.
4. **No global reads**: mode via `useModeTokens()`/`f.erosion`, quality via `useQuality()`, time via `f.t`. Never
   `Date.now()`, never `performance.now()`, never `Math.random()` (use `useSeededRng`).
5. **No window measurement**: geometry comes from `props.frame` only.
6. **Layer honesty**: renders only into the layer(s) declared in `layer`. A structure primitive returns SVG
   elements; a field primitive returns `null` and paints via `usePainter`.
7. **Degrades**: must render legibly at `quality = 0` and with empty/short data arrays (the lab renders it with
   `labProps` and with `{...labProps, data: []}`).
8. **Mode**: must visibly differ between `erosion = 0` and `erosion = 1`, and the difference must be a continuous
   function of erosion (screenshot at 0, 0.5, 1 — no popping).
9. **Frozen**: when `frozen` is true or `useIdleFreeze` returns true, it must stop consuming frame time.
10. **Emits**: any value another system might want is published via `emit(channel, value)` with the channel name
    coming from a prop (`emitSlope="curve.slope"`), never hard-coded.

## Lab harness (built in W1, before any primitive)

`#/lab` lists every primitive found by `import.meta.glob('./viz/*/index.tsx')` with a live thumbnail.
`#/lab/NetworkGraph` renders one primitive on a real `Stage` with all four layers present, plus:

- sliders for every `Num` channel (drag = scrub the driver), and a play/pause "sweep 0→1" button
- an erosion slider (0…1) independent of the deck's mode
- a quality-tier selector (2/1/0) and a "show cost estimate vs. measured p95" read-out
- a `frame` editor (x/y/w/h) with a grid overlay, so authors can check the primitive is frame-honest
- a seed field, and a `?static&t=` link generator for screenshot verification
- toggle: render alone / render over a reference `ParticleField` (checks contrast at the real background)

**This harness is the reason parallelism works.** A primitive author never opens a scene file, never waits for
another primitive, and verifies their work with a deterministic screenshot URL.

## Work packages

Dependencies are strict left-to-right; everything inside a package row can be done concurrently by different agents.

| WP | Content | Depends on | Notes |
| --- | --- | --- | --- |
| **W0** | `engine/types.ts`, Signals, RenderLoop, Stage, layers, hooks, PerfGovernor, ModeProvider, Director, SceneRegistry, Deck, Keyboard, Fullscreen, `lib/*`, `design/tokens.ts` | — | **one agent, no parallelism**; ends with a smoke scene proving beats + layers + mode + fps HUD |
| **W1** | Lab + Harness + controls, `check-contract.ts`, `check-density.ts`, CI | W0 | one agent |
| **W2** | `ParticleField`, `GrainVeil`, `ContourField`, `FlowRibbons` | W0+W1 | field family; the particle author also owns `lib/sprites.ts` |
| **W3** | `ExponentialCurve`, `HorizonBands`, `TimeRiver`, `PhaseSpiral`, `EchoTimeline` | W0+W1 | shares `lib/scales.ts` (extend, don't fork) |
| **W4** | `NetworkGraph`, `ProofTree`, `LatticeMorph`, `StewardshipKnot` | W0+W1 | owns `scripts/precompute-layouts.ts` |
| **W5** | `OffloadBalance`, `HandoffLoop`, `TwinClock`, `ThresholdMeter`, `AtrophyGrid` | W0+W1 | the "physical" family; shared easing feel |
| **W6** | `FlowSankey`, `SwarmScatter`, `CapabilityRings`, `BuildTrace`, `Ledger` | W0+W1 | |
| **W7** | `NumberMorph`, `GlyphErode`, `Annotate`, `ActTitle`, `Spine` | W0 | typography; also owns `theme.css` + font subsetting |
| **W8** | `MirrorPair`, `SmallMultiples`, `FocusMask`, `WireBridge`, `AnchorRegistry` wiring | W0+W1, and any one primitive to compose | meta-primitives |
| **W9** | `ConstellationMap` + `Continuity` integration | W0, W2, W3 | needs the field and a curve to recall |
| **W10** | Scenes 00–11 (Acts 0–I) | W2, W3, W7 | one agent per act, scenes are independent files |
| **W11** | Scenes 20–22 (Act II) | W5, W6, W8 | |
| **W12** | Scenes 30–32 (Act III) | W4, W5 | |
| **W13** | Scenes 40–41 (Act IV) | W5, W6, W8 | |
| **W14** | Scenes 50–52 (Act V) | W2, W4, W6 | |
| **W15** | Scenes 60–62 (Act VI) | W4, W6 | |
| **W16** | Coda 90 | W9 + all acts published continuity keys | |
| **W17** | Presenter tooling (notes window, timer, overview posters), README, projector checklist | W0 | |
| **W18** | Perf pass: measure every scene, tune tiers, `perf/report.json`, fix hot spots | all scenes | last, single agent |

Merge-conflict surface is deliberately near zero: no central registry arrays, one directory per unit of work, and
`engine/types.ts` frozen after W0. The only shared files are `lib/scales.ts`, `lib/geom.ts`, `design/tokens.ts` and
`theme.css` — each has a single named owner (W3, W4, W7, W7) and everyone else opens a request rather than editing.

## Definition of done, per primitive

- Renders in the lab with `labProps`, at tiers 2/1/0, at erosion 0/0.5/1, and with degenerate data.
- `cost()` within 30 % of measured (HUD comparison at tier 2).
- p95 frame contribution within its declared cost class, measured alone in the lab.
- Unit tests for `geometry.ts` (deterministic given a seed; correct lengths; monotonic where claimed).
- `notes.md` written for the scene authors: what channels it wants, what it emits, what it looks like eroded.
- Zero `setState` in frame paths; zero bans from [04-performance.md](./04-performance.md).

## Definition of done, per scene

- Satisfies the density contract for its tier and declares `systems`, `layers`, `wiring`.
- Every beat is reachable forwards and backwards; `#/s/<id>/<n>` renders correctly cold (no dependence on having
  played earlier beats).
- Mode flip at any beat looks deliberate.
- p95 ≤ 20 ms at tier 2, ≤ 14 ms at tier 0, in a production build.
- Presenter notes in `meta.notes`; continuity keys published.
- Reads as **one** picture: at least one channel where a primitive's output drives another's input.

## CI gates (`npm run check`)

1. `tsc -b` — zero errors, `strict: true`, `noUncheckedIndexedAccess: true`.
2. `vitest run` — geometry + determinism + contract + density tests.
3. `check-contract.ts` — the ten rules above, by AST scan of `src/viz/*`.
4. `check-density.ts` — every `tier: 'major'` scene has ≥ 3 systems on ≥ 2 layers; ≥ 1 wiring entry; total
   `hinge` scenes ≤ 4; every declared system's `primitiveId` exists.
5. `vite build` — succeeds; each scene chunk ≤ 60 KB gzip; total ≤ 700 KB.

## Recommended scaffold order for the implementing agent

```
1.  npm create vite@latest . -- --template react-ts   (then prune, add gsap, set aliases)
2.  engine/types.ts  ← verbatim from 05-file-tree-and-types.md
3.  lib/math, color, rng, easing, layout, quality      (pure, no deps, fast)
4.  Signals → RenderLoop → Stage → CanvasLayer/StructureLayer/TypeLayer/GlowLayer
5.  ModeProvider + design/tokens + theme.css           (get Enhance/Erode visible immediately)
6.  useFrame / usePainter / useSceneTimeline / useStage / useIdleFreeze
7.  Director + SceneRegistry + Deck + Keyboard + Fullscreen + DebugHUD
8.  A smoke scene: ParticleField-lite + one SVG circle on a 3-beat timeline.
    GATE: 60fps, arrows/space work, F fullscreen, M erodes, ?static&t= reproducible.
9.  Lab + Harness + contract/density scripts.
    GATE: `#/lab` lists the smoke primitive and scrubs its channels.
10. Fan out W2–W9 (primitives), then W10–W16 (scenes), then W17–W18.
```

Steps 1–9 are the critical path and must not be parallelised. Everything after step 9 can run as wide as there are
agents.

## Risks and their mitigations

| Risk | Mitigation |
| --- | --- |
| Dense scenes become dashboards | the wiring requirement (≥1 coupled channel per scene) + `Annotate`/`FocusMask` doing editorial work |
| A primitive quietly eats the frame budget | `cost()` + governor + per-primitive p95 in the lab + W18 perf pass |
| Eight authors, eight visual languages | tokens-only colours, 12-col `SLOT` grid, three named easings, four composition patterns |
| Beat nav breaks after a refactor | every beat deep-linkable + a smoke test that walks every scene's beats forward and back |
| Mode flip pops | erosion is continuous; screenshot at 0/0.5/1 is a review gate |
| Presenter's laptop is slower than the dev box | tiers, `?safe=1`, blackout key, rehearsal-set `DEFAULT_TIER` |
| Coda depends on all acts | `continuity-fallback.json` so it renders standalone |
| Fonts/network fail on the day | self-hosted subset woff2, no runtime fetches, works offline |
