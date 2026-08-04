# 01 — The Visualization Engine

The engine is ~1,400 lines of infrastructure that every scene and primitive depends on. It must be built **first and
alone** (work package W0) because 33 primitives are written against its contract.

```
                        ┌───────────────────────────── App ─────────────────────────────┐
                        │  HashRouter (deck | lab | overview)                           │
                        │  ModeProvider (mode, erosion:Num)   PerfGovernor (quality)    │
                        │  KeyboardBindings   FullscreenController   PresenterChannel    │
                        └───────────────────────────────┬──────────────────────────────┘
                                                        │
                        ┌───────────────────────────── Deck ────────────────────────────┐
                        │  SceneRegistry (import.meta.glob, lazy chunks)                │
                        │  Director  ── owns beat/scene index, drives scene timelines    │
                        │  Transition (cut | wipe | field-handoff | flip-continuity)     │
                        └───────────────────────────────┬──────────────────────────────┘
                                                        │
                        ┌──────────────────────────── Stage ────────────────────────────┐
                        │  1920×1080 design box, CSS-scaled + letterboxed               │
                        │  ┌ FieldLayer   <canvas>  z0  ambient particles/contours ───┐ │
                        │  │ StructureLayer <svg>   z1  graphs, curves, rings, trees  │ │
                        │  │ TypeLayer    <div>     z2  numbers, labels, callouts     │ │
                        │  │ GlowLayer    <canvas>  z3  additive bloom / wires        │ │
                        │  └ Spine + ActClock + DebugHUD (persistent chrome) ─────────┘ │
                        └───────────────────────────────────────────────────────────────┘
                                                        │
                        ┌──────────── Scene (lazy) ─────────────────────────────────────┐
                        │  meta{ id, act, systems[], beats }                            │
                        │  useSceneTimeline(build)  → labelled beats                    │
                        │  SceneBus channels: Num values shared by all its primitives    │
                        │  <VizPrimitive frame={...} inputs={{drive: bus.num('x')}} />   │
                        └───────────────────────────────────────────────────────────────┘
```

---

## 1. Stage: one fixed coordinate system

Every geometry decision in the deck is made in **stage units**, where the stage is exactly `1920 × 1080`. The stage
element is scaled with a single CSS transform. Consequences: primitives can hard-code beautiful coordinates, the
grid is shared, SVG needs no responsive maths, and a 4K laptop screen costs nothing extra.

```tsx
// engine/Stage.tsx
export const STAGE = { w: 1920, h: 1080 } as const;

export function Stage({ children }: { children: React.ReactNode }) {
  const [box, setBox] = useState(() => fit(window.innerWidth, window.innerHeight));
  useEffect(() => {
    const onResize = debounce(() => setBox(fit(window.innerWidth, window.innerHeight)), 200);
    window.addEventListener('resize', onResize);
    return () => { window.removeEventListener('resize', onResize); onResize.cancel(); };
  }, []);
  return (
    <div className="stage-viewport">
      <div
        className="stage"
        style={{
          width: STAGE.w, height: STAGE.h,
          transform: `translate(${box.x}px, ${box.y}px) scale(${box.scale})`,
          transformOrigin: '0 0',
        }}
      >
        <StageCtx.Provider value={box}>{children}</StageCtx.Provider>
      </div>
    </div>
  );
}

function fit(vw: number, vh: number): StageBox {
  const scale = Math.min(vw / STAGE.w, vh / STAGE.h);
  return { scale, x: (vw - STAGE.w * scale) / 2, y: (vh - STAGE.h * scale) / 2, vw, vh };
}
```

### Layout grid (`lib/layout.ts`)

A 12-column grid so that independently authored primitives land on shared alignments — the single most important
thing for making a 4-system scene look designed instead of collaged.

```ts
export const GRID = { margin: 96, cols: 12, gutter: 32 };      // col width = 116
export const col = (i: number, span = 1) => GRID.margin + i * (116 + GRID.gutter);
export const span = (n: number) => n * 116 + (n - 1) * GRID.gutter;
export const frame = (c: number, n: number, y: number, h: number): Frame =>
  ({ x: col(c), y, w: span(n), h });

/** Named slots used across the deck — scenes should prefer these over ad-hoc numbers. */
export const SLOT = {
  full:      { x: 0,    y: 0,   w: 1920, h: 1080 },
  hero:      frame(0, 8, 180, 640),      // main system
  railRight: frame(8, 4, 180, 640),      // secondary system / read-outs
  railLeft:  frame(0, 3, 180, 640),
  center:    frame(2, 8, 160, 700),
  strip:     frame(0, 12, 860, 140),     // small-multiples ribbon along the bottom
  kicker:    frame(0, 6, 96,  64),       // act label
  title:     frame(0, 9, 150, 180),
  gutter:    frame(9, 3, 900, 120),      // footnote / source
  spine:     { x: 0, y: 1040, w: 1920, h: 40 },
} as const;
```

---

## 2. One ticker, many painters

`gsap.ticker` is the app's only rAF. `RenderLoop` fans it out to *painters* (canvas draw functions) and *framers*
(cheap per-frame mutators used by SVG/DOM primitives). Ordering is explicit and stable, so a slow primitive can
never be the reason another one stutters unpredictably.

```ts
// engine/RenderLoop.ts
import gsap from 'gsap';

export interface FrameInfo {
  t: number;            // seconds since loop start (deterministic when ?static)
  dt: number;           // delta seconds, clamped to 1/20
  frame: number;        // integer counter, used for half-rate work
  erosion: number;      // current mode scalar, 0..1
  quality: QualityTier; // 2 full | 1 reduced | 0 safe
}

type Framer = { id: string; z: number; halfRate?: boolean; fn: (f: FrameInfo) => void };

class Loop {
  private framers: Framer[] = [];
  private t = 0; private frame = 0; private running = false;
  private staticFrame: number | null = readStaticTime();   // ?static=1&t=

  add(f: Framer): () => void {
    this.framers.push(f);
    this.framers.sort((a, b) => a.z - b.z);
    this.start();
    return () => { this.framers = this.framers.filter(x => x !== f); if (!this.framers.length) this.stop(); };
  }

  private tick = (_time: number, deltaMs: number) => {
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.t = this.staticFrame ?? this.t + dt;
    this.frame++;
    const info: FrameInfo = {
      t: this.t, dt: this.staticFrame ? 0 : dt, frame: this.frame,
      erosion: modeChannel.v, quality: governor.tier,
    };
    Perf.beginFrame();
    for (const f of this.framers) {
      if (f.halfRate && info.quality < 2 && this.frame % 2) continue;
      f.fn(info);
    }
    Perf.endFrame(deltaMs);
    if (this.staticFrame !== null) this.stop();   // render exactly one frame, then park
  };

  start() { if (!this.running) { gsap.ticker.add(this.tick); this.running = true; } }
  stop()  { if (this.running) { gsap.ticker.remove(this.tick); this.running = false; } }
}
export const loop = new Loop();
gsap.ticker.lagSmoothing(500, 33);
```

### `useFrame` — the only way to animate per frame

```ts
// engine/hooks/useFrame.ts
export function useFrame(fn: (f: FrameInfo) => void, opts: { z?: number; halfRate?: boolean; on?: boolean } = {}) {
  const ref = useLatest(fn);
  useEffect(() => {
    if (opts.on === false) return;
    return loop.add({ id: useId(), z: opts.z ?? 0, halfRate: opts.halfRate, fn: f => ref.current(f) });
  }, [opts.on, opts.z, opts.halfRate]);
}
```

SVG primitives use it to write attributes on refs; canvas primitives use `usePainter`, which is `useFrame` plus a
context lookup:

```ts
// engine/hooks/usePainter.ts
export function usePainter(draw: (ctx: CanvasRenderingContext2D, f: FrameInfo) => void, o?: PainterOpts) {
  const layer = useCanvasLayer();          // throws with a clear message if used outside a canvas layer
  useFrame(f => { const c = layer.ctx; if (!c) return; c.save(); draw(c, f); c.restore(); },
           { z: (layer.zBase) + (o?.z ?? 0), halfRate: o?.halfRate });
}
```

### Canvas layers

One canvas per layer, shared by all painters in it. The layer registers a clearing framer at the lowest z, sets the
backing-store transform so children draw in stage units, and exposes the context via React context.

```tsx
// engine/layers/CanvasLayer.tsx
export function CanvasLayer({ id, zBase, dprCap, blend = 'source-over', children }: CanvasLayerProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [holder] = useState(() => ({ ctx: null as CanvasRenderingContext2D | null, zBase }));
  const stage = useStage();

  useEffect(() => {
    const el = canvas.current!;
    const bs = clamp(window.devicePixelRatio * stage.scale, 0.75, dprCap);   // see 04-performance
    el.width = Math.round(STAGE.w * bs);
    el.height = Math.round(STAGE.h * bs);
    const ctx = el.getContext('2d', { alpha: true, desynchronized: true })!;
    ctx.setTransform(bs, 0, 0, bs, 0, 0);
    ctx.globalCompositeOperation = blend;
    holder.ctx = ctx;
    return loop.add({ id: `${id}:clear`, z: zBase - 0.5, fn: () => ctx.clearRect(0, 0, STAGE.w, STAGE.h) });
  }, [stage.scale, dprCap]);

  return (<>
    <canvas ref={canvas} className={`layer layer-${id}`} width={STAGE.w} height={STAGE.h} />
    <CanvasLayerCtx.Provider value={holder}>{children}</CanvasLayerCtx.Provider>
  </>);
}
```

`FieldLayer = CanvasLayer{ id:'field', zBase:0, dprCap:1.0 }`,
`GlowLayer = CanvasLayer{ id:'glow', zBase:300, dprCap:1.0, blend:'lighter' }`,
`StructureLayer` is a single `<svg viewBox="0 0 1920 1080">` at z1 shared by all SVG primitives,
`TypeLayer` is a plain absolutely-positioned `<div>` at z2.

> Why one shared SVG rather than one per primitive: a single `<svg>` root keeps `<defs>`/gradients/masks in one
> place, guarantees paint order across primitives, and lets `WireBridge` connect two primitives' geometry without
> cross-root coordinate maths.

---

## 3. Numeric channels vs. discrete signals

Two deliberately different mechanisms. Getting this distinction right is what keeps React out of the frame loop.

```ts
// engine/Signals.ts

/** Per-frame numeric channel. GSAP-tweenable, read by value in draw code. NEVER triggers React. */
export type Num = { v: number };
export const num = (v = 0): Num => ({ v });

/** Discrete, subscribable state. Changes a few times per minute: beat, scene, mode name. */
export interface Signal<T> {
  peek(): T;
  set(next: T): void;
  subscribe(fn: (v: T) => void): () => void;
}
export function signal<T>(initial: T): Signal<T>;
/** React binding for discrete state only. */
export function useSignal<T>(s: Signal<T>): T;
```

Timelines tween `Num`s directly, which is the bridge between beat-driven choreography and continuous systems:

```ts
tl.to(bus.num('curve.progress'), { v: 1, duration: 2.4, ease: 'power2.inOut' }, 'b2');
tl.to(bus.num('field.turbulence'), { v: 0.8, duration: 1.2 }, 'b2+=0.6');
```

### SceneBus — the wiring board

Primitives never import each other. They read and write **named channels** owned by the scene. This is how three
systems become one organism: the particle field's turbulence *is* the curve's second derivative; the proof tree's
verified count *is* the number morph's target.

```ts
// engine/SceneBus.ts
export interface SceneBus {
  /** get-or-create a numeric channel */
  num(name: string, initial?: number): Num;
  /** one-shot event, e.g. 'node.commit' → primitives spawn ripples */
  pulse(name: string, payload?: number): void;
  onPulse(name: string, fn: (payload: number) => void): () => void;
  /** debug HUD support */
  snapshot(): Record<string, number>;
}
```

Every scene declares its wiring in `meta.wiring` for documentation and for the debug HUD:

```ts
wiring: {
  'curve.progress':   'ExponentialCurve.reveal → ParticleField.attract, NumberMorph.drive',
  'curve.slope':      'ExponentialCurve emits → ParticleField.turbulence, ThresholdMeter.value',
  'offload.ratio':    'OffloadBalance emits → AtrophyGrid.decay',
}
```

---

## 4. Mode: Enhance / Erode as a single scalar

```ts
export type Mode = 'enhance' | 'erode';

export const modeChannel = num(0);          // 0 = enhance, 1 = erode; tweened on flip
export function useModeTokens(): ModeTokens // discrete palette, re-renders on flip (rare)
export function tokensAt(erosion: number): ResolvedTokens  // per-frame interpolation for canvas
```

Flipping mode tweens one number over 900 ms (`Shift+M` snaps in 0 ms):

```ts
gsap.to(modeChannel, { v: target, duration: 0.9, ease: 'power3.inOut' });
```

Primitives consume it three ways, in order of preference:

1. **Derived colour** — `tokensAt(f.erosion)` returns lerped colours (pre-parsed to arrays; no per-frame string
   parsing — the lerp writes into a cached `rgba()` string builder).
2. **Derived motion** — `coherence = 1 - 0.8*e` (particles lose alignment), `jitter = 2.5*e` px,
   `drag = lerp(0.02, 0.14, e)`, `dash = e > 0 ? [6, 4+8*e] : null`, `alpha = 1 - 0.35*e`.
3. **Derived topology** — a few primitives change structure: `NetworkGraph` drops edges above
   `e * maxEdgeCost`, `ProofTree` un-verifies leaves, `AtrophyGrid` flips cells to decayed, `StewardshipKnot`
   unties. Structural changes must be expressed as a *continuous* function of `e` where possible (edge opacity →
   0 before removal at `e > 0.98`) so the flip animates instead of popping.

Mode is intentionally not "dark mode". Enhance = coherent, converging, warm-accented, sharp strokes. Erode =
divergent, granular, desaturating toward ash, strokes fraying into dashes. The *same* data in both.

---

## 5. Director: beats, not slides

Each scene builds **one** GSAP timeline with labelled beats. The Director never constructs animation; it only moves
a playhead. This gives free backwards nav, free scrubbing, free deep links, and deterministic screenshots.

```ts
// engine/Director.ts
export interface Director {
  readonly scene: Signal<number>;        // index into ordered scene list
  readonly beat: Signal<number>;         // index into current scene's labels
  readonly blackout: Signal<boolean>;
  registerTimeline(tl: gsap.core.Timeline, labels: string[]): void;   // called by useSceneTimeline
  next(): void; prev(): void;
  goToBeat(i: number, opts?: { instant?: boolean }): void;
  goToScene(idOrIndex: string | number, opts?: { beat?: number; instant?: boolean }): void;
  restartScene(): void;
  setMode(m: Mode | 'toggle', opts?: { instant?: boolean }): void;
}
```

Navigation semantics:

| Action | Implementation | Notes |
| --- | --- | --- |
| next beat | `tl.tweenTo(labels[i+1])` | plays at natural speed (duration defaults to the gap) |
| next beat, last beat | `director.goToScene(index+1)` | scene boundary is implicit |
| prev beat | `tl.tweenTo(labels[i-1], { duration: 0.35, ease: 'power2.inOut' })` | fast rewind reads as "undo" |
| mashed keys (<180 ms apart) | `tl.seek(label)` + `tl.pause()` | **key-mash coalescing**; prevents a queue of nav tweens |
| scene jump | unmount/mount with transition | see 03-scene-composition |
| deep link `#/s/act1/3` | mount scene, `tl.seek(labels[3])` | ambient time also seeded from `?t=` |

Any in-flight nav tween is killed before starting a new one (`navTween?.kill()`). The Director advances
`beat` **after** the tween starts so beat-dependent React state (captions, aria) updates immediately.

```ts
// scenes use exactly this shape
useSceneTimeline((tl, { bus, mark }) => {
  mark('b0');
  tl.from('.title-line', { yPercent: 110, duration: 0.9, stagger: 0.08, ease: 'expo.out' });
  mark('b1');
  tl.to(bus.num('curve.progress'), { v: 0.55, duration: 1.8, ease: 'none' })
    .to(bus.num('field.turbulence'), { v: 0.5, duration: 1.2 }, '<');
  mark('b2');
  tl.to(bus.num('curve.progress'), { v: 1, duration: 2.2, ease: 'power2.in' })
    .to(bus.num('axis.logMorph'), { v: 1, duration: 1.4, ease: 'power2.inOut' }, '<0.4');
});
```

`mark(label)` appends a label at the current end of the timeline and registers it with the Director. Beats are
therefore *derived from the code*, not duplicated in metadata — impossible to desynchronise.

---

## 6. Continuity store (the payoff mechanism)

Geometry computed in one act can be reclaimed later. The coda's `ConstellationMap` literally morphs the audience's
memory of Act I into its final figure, because Act I *published its points*.

```ts
// engine/Continuity.ts
export const continuity = {
  publish<T>(key: string, value: T): void,   // e.g. 'act1.curve.points' → Float32Array
  read<T>(key: string): T | undefined,
  keys(): string[],
};
```

Rules: published payloads are plain typed arrays or point arrays (no DOM nodes, no closures); keys are namespaced by
act; publishing is idempotent; a scene must render correctly when a key is missing (deep-linked directly to the
coda), falling back to a bundled snapshot in `public/data/continuity-fallback.json`.

---

## 7. Chrome, input, and presenter tooling

- **Keyboard** (`engine/Keyboard.ts`): a single `keydown` listener with a declarative map, `preventDefault` on
  everything it owns (crucially `Space`, `PageUp/PageDown`, `F5` — wireless clickers emit these), ignores repeats
  from held keys except for nav, and is disabled while the lab has focus in an input.
- **Fullscreen** (`engine/Fullscreen.ts`): `requestFullscreen()` on the viewport element, auto-hides the cursor
  after 2 s idle, suppresses the context menu, and re-fits the stage on `fullscreenchange`.
- **Spine**: a persistent 40 px strip at `y=1040` — act ticks, beat dots, mode-tinted fill. It is itself a
  primitive (`Spine`), so it erodes with the deck.
- **Overview** (`O`): a 4×3 grid of scene posters. Posters are bitmaps captured the first time each scene reaches
  its last beat (`captureStagePoster()` composites the canvases plus a rasterised SVG snapshot) and cached in
  memory; scenes never visited show a generated placeholder card from `meta`. No live scenes render in overview.
- **PresenterChannel**: `BroadcastChannel('imhist')` publishes `{scene, beat, mode, elapsed}`; `#/notes` opens a
  lightweight second-window view with notes, next-beat preview text and a clock. ~60 lines, no dependency.
- **DebugHUD** (`D`): fps p50/p95, active framers, quality tier, particle count, bus channel snapshot, current
  scene/beat/labels. Dev-only by default, enabled in prod with `?hud=1` (useful during rehearsal on the real
  projector).
