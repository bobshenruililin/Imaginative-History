# Imaginative History — Presentation Architecture

A fullscreen, keyboard-driven, projector-safe presentation engine built on **Vite + React + TypeScript + GSAP**,
designed around a **Visualization Engine** rather than a slide deck. The unit of content is a *Scene* containing
**2–4 simultaneous visual systems**, not one chart per slide.

## Documents

| Doc | Contents |
| --- | --- |
| [01-engine.md](./01-engine.md) | Visualization Engine: stage, layers, single ticker, Director/beats, SceneBus, Mode, Continuity |
| [02-primitives.md](./02-primitives.md) | Catalog of 33 reusable viz primitives with full prop interfaces |
| [03-scene-composition.md](./03-scene-composition.md) | How scenes layer primitives; act-by-act density plan; transitions |
| [04-performance.md](./04-performance.md) | Frame budgets, DPR policy, animate/freeze rules, cost model, governor |
| [05-file-tree-and-types.md](./05-file-tree-and-types.md) | File tree, `package.json`, canonical `engine/types.ts` |
| [06-parallel-build-plan.md](./06-parallel-build-plan.md) | Work packages, primitive contract, lab harness, CI gates |

## The premise

A "cinematic slide deck" fails in two directions: it is either beautiful and empty (one word per slide, fades) or
informative and ugly (bullet lists, stock chart library). This architecture targets the third thing: **a live
instrument** where each act runs several coupled visual systems at once — an ambient field, a structural graph, a
quantitative read-out, and typography — all driven from one clock and one shared set of numeric channels, so they
read as a single organism instead of three widgets parked on a background.

## Ten laws (every implementer must know these)

1. **One clock.** `gsap.ticker` is the only `requestAnimationFrame` in the app. Canvas painters, SVG mutators and
   tweens all advance on the same tick, so nothing can tear or drift.
2. **React renders the skeleton; `useFrame` mutates it.** No component may call `setState` per frame. State changes
   are allowed on scene change, beat change and mode change only — roughly a handful per minute.
3. **Fixed design space.** Everything is authored in a 1920×1080 coordinate system. The stage is CSS-scaled to fit
   the viewport. Primitives receive an explicit `frame: {x,y,w,h}` in stage units and never measure the window.
4. **Three layers, always in the same order.** `field` (canvas, ambient) → `structure` (SVG, crisp geometry) →
   `type` (DOM text) → `glow` (optional additive canvas). Density comes from stacking layers, not from cramming
   one layer.
5. **Mode is a number, not a branch.** `erosion ∈ [0,1]` is tweened when the presenter flips Enhance⇄Erode; every
   primitive derives colour, jitter, coherence and decay from it. Almost no `if (mode === 'erode')` anywhere.
6. **Beats, not slides.** A scene owns one GSAP timeline with labelled beats. Forward nav plays; backward nav
   rewinds fast; mashed keys seek instantly. Scene boundaries are just the ends of timelines.
7. **Determinism.** Seeded RNG, no wall-clock, no `Math.random` outside `lib/rng`. `?static=1&t=4.2` renders an
   exact frame — this is how an agent verifies visuals by screenshot.
8. **Precompute, don't simulate.** Force layouts, contour meshes, path resampling and sprite atlases are computed
   once (build script or mount-time `useMemo`), never per frame. Mount work budget: 8 ms per scene.
9. **Freeze anything that isn't saying something.** Off-beat systems stop their painters and keep their last
   pixels. Off-stage scenes unmount. One heavy canvas alive at a time.
10. **Primitives are strangers.** A primitive may import from `lib/`, `design/`, `engine/` — never from `scenes/`
    or from another primitive. Cross-primitive coupling happens only through named channels on the SceneBus. This
    is what makes 33 primitives buildable in parallel.

## Dependency budget

```
runtime:  react, react-dom, gsap          (gsap 3.13+ ships every plugin free)
dev:      vite, @vitejs/plugin-react, typescript, vitest
```

No chart library, no D3, no Three.js, no state library, no router, no animation library besides GSAP, no CSS
framework. `lib/` hand-rolls the ~600 lines of maths we actually need (scales, easing, simplex noise, seeded RNG,
Catmull-Rom, path resampling, force layout for offline use, marching squares). This is deliberate: the visual
identity of the deck lives in that code, and chart libraries would fight the layering and the frame budget.

## Presenter contract (what the human gets)

- `→ / Space / PageDown` next beat · `← / PageUp` previous beat · `↓ / ↑` next/previous scene
- `F` fullscreen · `M` toggle Enhance/Erode · `.` or `B` blackout · `O` overview · `Home/End` first/last
- `1…9` jump to act · `R` restart scene · `T` timer · `D` debug HUD · `Q` cycle quality · `Esc` exit overlay
- Deep links: `#/s/<sceneId>/<beat>` , `#/lab/<PrimitiveName>` , `?safe=1` , `?q=0|1|2` , `?static=1&t=<sec>`
- Everything is local: self-hosted subset fonts, no network calls at talk time, works with Wi-Fi off.
