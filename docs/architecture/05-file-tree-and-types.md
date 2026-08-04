# 05 — File Tree, Config, and Canonical Types

## File tree

```
/
├─ index.html                       # black bg, overflow hidden, #root, font preloads
├─ package.json
├─ vite.config.ts
├─ tsconfig.json
├─ README.md                        # run instructions + projector-day checklist
├─ public/
│  ├─ fonts/                        # self-hosted subset woff2 (one variable sans + one mono)
│  └─ data/
│     ├─ graph-stewardship.json     # precomputed force layout (nodes with x/y)
│     ├─ proof-tree.json
│     ├─ series-capability.json
│     └─ continuity-fallback.json   # lets the coda render when deep-linked
├─ scripts/
│  ├─ precompute-layouts.ts         # tsx script: force sim → JSON, run manually, output committed
│  ├─ bake-sprites.ts               # optional: emit sprite atlas PNG instead of runtime baking
│  ├─ check-density.ts              # CI gate: scene meta density contract
│  ├─ check-contract.ts             # CI gate: primitive contract lint (imports, cost(), primitiveId)
│  └─ perf-report.ts                # optional Playwright frame-time sweep
├─ src/
│  ├─ main.tsx
│  ├─ App.tsx                       # routes: deck | #/lab | #/lab/:name | #/notes | overview overlay
│  ├─ engine/
│  │  ├─ types.ts                   # THE contract file (below) — no imports from viz/ or scenes/
│  │  ├─ Stage.tsx  StageCtx.ts
│  │  ├─ Deck.tsx                   # scene host + transitions + preloading
│  │  ├─ Director.ts
│  │  ├─ SceneRegistry.ts           # import.meta.glob over scenes/**/scene.tsx
│  │  ├─ RenderLoop.ts              # the single gsap.ticker fan-out
│  │  ├─ PerfGovernor.ts  Perf.ts
│  │  ├─ Signals.ts                 # Num + Signal
│  │  ├─ SceneBus.ts
│  │  ├─ AnchorRegistry.ts
│  │  ├─ Continuity.ts
│  │  ├─ ModeProvider.tsx
│  │  ├─ Keyboard.ts  Fullscreen.ts  PresenterChannel.ts  Poster.ts
│  │  ├─ layers/
│  │  │  ├─ CanvasLayer.tsx  FieldLayer.tsx  GlowLayer.tsx
│  │  │  ├─ StructureLayer.tsx      # single <svg viewBox="0 0 1920 1080"> + <defs>
│  │  │  └─ TypeLayer.tsx
│  │  ├─ chrome/ Spine.tsx  ActClock.tsx  DebugHUD.tsx  Blackout.tsx  Overview.tsx
│  │  └─ hooks/
│  │     ├─ useFrame.ts  usePainter.ts  useSceneTimeline.ts  useStage.ts
│  │     ├─ useSignal.ts  useIdleFreeze.ts  useAnchor.ts  useQuality.ts  useModeTokens.ts
│  ├─ lib/
│  │  ├─ math.ts        # lerp, clamp, smoothstep, inv, remap, wrap, damp
│  │  ├─ scales.ts      # linear, log, time, band, ticks, niceDomain
│  │  ├─ easing.ts      # CustomEase registrations: 'imh.enter', 'imh.settle', 'imh.erode'
│  │  ├─ rng.ts         # mulberry32 + shuffle + poissonDisk (seeded, deterministic)
│  │  ├─ noise.ts       # simplex2/3 with permutation table
│  │  ├─ geom.ts        # catmullRom→bezier, offsetPolyline, arcPath, torusKnot, marchingSquares
│  │  ├─ path.ts        # resample(d|points, n), alignStart, morphPoints, buildD
│  │  ├─ sprites.ts     # baked radial/streak/spark atlases per mode
│  │  ├─ layout.ts      # GRID, col, span, frame, SLOT
│  │  ├─ quality.ts     # tier tables
│  │  ├─ format.ts      # cached Intl formatters, pct, si, ordinal
│  │  └─ color.ts       # parse once → [r,g,b], lerpRgb, rgba builder (no per-frame parsing)
│  ├─ design/
│  │  ├─ tokens.ts      # ENHANCE/ERODE token sets + tokensAt(erosion) + type scale + motion
│  │  └─ theme.css      # css vars, layer positioning, font faces, .stage rules
│  ├─ viz/
│  │  ├─ index.ts       # import.meta.glob registry (lab only; scenes import directly)
│  │  ├─ CONTRACT.md
│  │  ├─ ParticleField/  { index.tsx, types.ts, geometry.ts, cost.ts, lab.tsx, notes.md }
│  │  ├─ ContourField/ …  GrainVeil/ …  FlowRibbons/ …
│  │  ├─ NetworkGraph/ …  ProofTree/ …  LatticeMorph/ …  StewardshipKnot/ …
│  │  ├─ WireBridge/ …    HandoffLoop/ …
│  │  ├─ ExponentialCurve/ …  CapabilityRings/ …  HorizonBands/ …  TimeRiver/ …
│  │  ├─ FlowSankey/ …  SwarmScatter/ …  OffloadBalance/ …  AtrophyGrid/ …
│  │  ├─ ThresholdMeter/ …  TwinClock/ …  PhaseSpiral/ …  EchoTimeline/ …
│  │  ├─ BuildTrace/ …  Ledger/ …  ConstellationMap/ …
│  │  ├─ NumberMorph/ …  GlyphErode/ …  Annotate/ …  ActTitle/ …
│  │  └─ MirrorPair/ …  SmallMultiples/ …  FocusMask/ …
│  ├─ scenes/
│  │  ├─ 00-cold-open/      { scene.tsx, meta.ts, data.ts, notes.md }
│  │  ├─ 10-the-curve/ …
│  │  ├─ 11-eras-rhyme/ …
│  │  ├─ 20-the-offload/ …
│  │  ├─ 21-what-we-stopped/ …
│  │  ├─ 22-two-futures/ …
│  │  ├─ 30-claims/ …  31-failing-branch/ …  32-trust-budget/ …
│  │  ├─ 40-two-clocks/ …  41-mirror/ …
│  │  ├─ 50-the-knot/ …  51-who-holds-it/ …  52-untied/ …
│  │  ├─ 60-trace/ …  61-cost-curve/ …  62-what-it-took/ …
│  │  └─ 90-constellation/ …
│  ├─ lab/
│  │  ├─ Lab.tsx           # grid of all primitives; click → isolated harness
│  │  ├─ Harness.tsx       # renders one primitive on a real Stage with all four layers
│  │  └─ controls/ Slider.tsx  Toggle.tsx  Select.tsx  NumChannel.tsx
│  └─ presenter/ Notes.tsx  Timer.tsx
└─ tests/
   ├─ density.test.ts       # scene meta contract
   ├─ contract.test.ts      # every viz dir exports { default, cost, primitiveId }
   ├─ geometry/*.test.ts     # pure geometry per primitive (resample lengths, monotonic scales, …)
   └─ determinism.test.ts   # same seed → identical first 100 frames of positions
```

Scene order comes from the **directory name prefix** (`10-the-curve` → order 10), and the registry is built with
`import.meta.glob`. There is no central array of scenes and no central array of primitives, so eight agents adding
files never touch the same line. Insert a scene between 10 and 11 by naming it `10.5-…`.

## `package.json`

```json
{
  "name": "imaginative-history",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "vite",
    "build": "tsc -b && vite build",
    "preview": "vite preview --port 4173",
    "test": "vitest run",
    "check": "tsc -b && vitest run && tsx scripts/check-density.ts && tsx scripts/check-contract.ts",
    "precompute": "tsx scripts/precompute-layouts.ts"
  },
  "dependencies": {
    "react": "^19.2.0",
    "react-dom": "^19.2.0",
    "gsap": "^3.15.0"
  },
  "devDependencies": {
    "@types/react": "^19.2.0",
    "@types/react-dom": "^19.2.0",
    "@vitejs/plugin-react": "^5.0.0",
    "typescript": "~5.9.0",
    "vite": "^8.0.0",
    "vitest": "^3.0.0",
    "tsx": "^4.19.0"
  }
}
```

Three runtime dependencies, total. GSAP plugins used (all included in the single `gsap` package, all free since
3.13): `CustomEase` (signature easings), `SplitText` (title lines), `Flip` (`flip-continuity` transitions),
`MorphSVGPlugin` (hand-drawn icon morphs only). Register once in `lib/easing.ts` / `engine/Deck.tsx`.

TypeScript is pinned to `~5.9` deliberately: `typescript@7` (the native port) is available but the toolchain around
`tsc -b` + `vitest` + editor plugins should not be a variable while eight agents work in parallel. Upgrade after the
deck runs.

## `vite.config.ts`

```ts
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  build: {
    target: 'chrome120',          // presentation machine is known; no legacy transpile
    assetsInlineLimit: 0,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('/src/scenes/')) return undefined;   // one chunk per lazy scene
          if (id.includes('node_modules/gsap')) return 'gsap';
          if (id.includes('/src/viz/')) return 'viz';          // shared primitives in one warm chunk
        },
      },
    },
  },
  server: { host: true },
});
```

`viz` deliberately ships as one chunk: primitives are shared across scenes and the whole deck is ~200 KB, so
per-primitive splitting buys nothing and risks a first-use hitch mid-talk.

---

## Canonical types — `src/engine/types.ts`

This file is the contract. It must be written in W0 and changed only by an explicit amendment, because every other
work package compiles against it.

```ts
import type * as React from 'react';
import type gsap from 'gsap';

/* ────────────────────────── geometry & stage ────────────────────────── */

export interface Point { x: number; y: number }
export interface Frame { x: number; y: number; w: number; h: number }
export interface StageBox { scale: number; x: number; y: number; vw: number; vh: number }
export const STAGE_W = 1920;
export const STAGE_H = 1080;

/* ────────────────────────── channels & signals ──────────────────────── */

/** Per-frame numeric channel. GSAP-tweenable. Read `.v` inside frame callbacks. Never triggers React. */
export type Num = { v: number };

/** Discrete subscribable state (scene, beat, mode name, blackout). Changes rarely. */
export interface Signal<T> {
  peek(): T;
  set(next: T): void;
  subscribe(fn: (v: T) => void): () => void;
}

export interface SceneBus {
  num(name: string, initial?: number): Num;
  pulse(name: string, payload?: number): void;
  onPulse(name: string, fn: (payload: number) => void): () => void;
  snapshot(): Record<string, number>;
}

/* ────────────────────────── mode ────────────────────────────────────── */

export type Mode = 'enhance' | 'erode';

export interface ModeTokens {
  bg: string; ink: string; inkDim: string; inkFaint: string;
  accent: string; accentAlt: string; warn: string; ok: string;
  edge: string; edgeDim: string; glow: string;
  particle: { color: string; alpha: number; size: [number, number]; coherence: number; drag: number };
  line: { width: number; dash: number[] | null; cap: CanvasLineCap };
  motion: { enter: string; exit: string; settle: string; enterDur: number; exitDur: number; stagger: number; jitter: number };
  type: { display: string; mono: string; weight: [number, number]; tracking: number };
}

/** Numeric interpolation of the two token sets — safe to call per frame (returns a cached object). */
export declare function tokensAt(erosion: number): ModeTokens;

export interface ModeState {
  mode: Signal<Mode>;
  /** 0 = enhance … 1 = erode; tweened over 900ms on flip */
  erosion: Num;
  tokens: ModeTokens;                 // discrete snapshot for React render paths
}

/* ────────────────────────── frame loop ──────────────────────────────── */

export type QualityTier = 0 | 1 | 2;

export interface FrameInfo {
  t: number;            // seconds since loop start (fixed when ?static)
  dt: number;           // clamped delta seconds (0 when ?static)
  frame: number;        // integer frame counter
  erosion: number;      // modeChannel.v, snapshotted once per frame
  quality: QualityTier;
}

export interface Framer {
  id: string;
  z: number;
  halfRate?: boolean;
  fn: (f: FrameInfo) => void;
}

export interface CanvasLayerHandle {
  ctx: CanvasRenderingContext2D | null;
  zBase: number;
  /** set by a painter that owns trails; suppresses the layer's clear */
  suppressClear: boolean;
}

/* ────────────────────────── primitives ─────────────────────────────── */

export type LayerId = 'field' | 'structure' | 'type' | 'glow';
export type CostClass = 'XS' | 'S' | 'M' | 'L' | 'XL';

export interface CostEstimate {
  particles?: number;
  drawCalls?: number;
  svgNodes?: number;
  animatedNodes?: number;
  textWrites?: number;
  fillScreens?: number;             // additive coverage in units of full screens
  class: CostClass;
}

export type AnchorRef =
  | { kind: 'stage'; x: number; y: number }
  | { kind: 'anchor'; id: string }
  | { kind: 'dom'; selector: string };

export interface VizCommonProps {
  frame: Frame;
  reveal?: Num;
  inputs?: Record<string, Num>;
  emit?: (channel: string, value: number) => void;
  seed?: number;
  frozen?: boolean;
  quality?: QualityTier;
  z?: number;
  className?: string;
  debug?: boolean;
  onReady?: () => void;
}

/** Every primitive is a function component with static metadata attached. */
export interface VizPrimitive<P> {
  (props: P & VizCommonProps): React.ReactElement | null;
  primitiveId: string;
  layer: LayerId | LayerId[];
  cost(props: P & VizCommonProps, tier: QualityTier): CostEstimate;
  /** props used by the lab harness; must render something meaningful with no data */
  labProps?: Partial<P & VizCommonProps>;
  displayName?: string;
}

/* ────────────────────────── scenes ─────────────────────────────────── */

export type SceneTier = 'major' | 'beat' | 'hinge';
export type TransitionKind = 'cut' | 'wipe-type' | 'field-handoff' | 'flip-continuity';

export interface SceneMeta {
  id: string;                        // stable, used in #/s/<id>/<beat>
  act: number;
  order: number;                     // from directory prefix
  title: string;
  subtitle?: string;
  tier: SceneTier;
  /** density contract: primitiveIds of the simultaneous systems. major ⇒ length ≥ 3, beat ⇒ ≥ 2 */
  systems: string[];
  layers: LayerId[];
  /** documentation + debug HUD: channel → "producer → consumers" */
  wiring?: Record<string, string>;
  beats?: number;                    // optional; authoritative count comes from timeline labels
  transitionIn?: TransitionKind;
  transitionOut?: TransitionKind;
  continuityPublishes?: string[];
  continuityReads?: string[];
  budget?: Partial<Record<keyof CostEstimate, number>>;
  notes?: string;                    // presenter notes (markdown)
  holdAfterLastBeat?: boolean;       // don't auto-advance on the final beat
}

export interface SceneProps {
  bus: SceneBus;
  mode: ModeState;
  stage: StageBox;
  quality: QualityTier;
  director: Director;
}

export interface SceneModule {
  meta: SceneMeta;
  default: (props: SceneProps) => React.ReactElement | null;
}

export interface TimelineCtx {
  bus: SceneBus;
  mode: ModeState;
  /** append a beat label at the current end of the timeline */
  mark: (label: string) => void;
  /** convenience: gsap.utils.selector scoped to the scene root */
  q: (sel: string) => Element[];
}

export interface Director {
  readonly scene: Signal<number>;
  readonly beat: Signal<number>;
  readonly blackout: Signal<boolean>;
  readonly scenes: ReadonlyArray<SceneMeta>;
  registerTimeline(tl: gsap.core.Timeline, labels: string[]): () => void;
  next(): void;
  prev(): void;
  goToBeat(index: number, opts?: { instant?: boolean }): void;
  goToScene(target: string | number, opts?: { beat?: number; instant?: boolean }): void;
  goToAct(act: number): void;
  restartScene(): void;
  setMode(next: Mode | 'toggle', opts?: { instant?: boolean }): void;
  toggleBlackout(): void;
}

/* ────────────────────────── continuity ─────────────────────────────── */

export interface ContinuityStore {
  publish<T>(key: string, value: T): void;
  read<T>(key: string): T | undefined;
  keys(): string[];
}
```

### Hook signatures (`src/engine/hooks/*`)

```ts
export function useFrame(fn: (f: FrameInfo) => void, opts?: { z?: number; halfRate?: boolean; on?: boolean }): void;
export function usePainter(draw: (ctx: CanvasRenderingContext2D, f: FrameInfo) => void,
                           opts?: { z?: number; halfRate?: boolean; trails?: boolean }): void;
export function useSceneTimeline(build: (tl: gsap.core.Timeline, ctx: TimelineCtx) => void, deps?: unknown[]): gsap.core.Timeline;
export function useStage(): StageBox;
export function useSignal<T>(s: Signal<T>): T;                 // re-renders on discrete change only
export function useQuality(override?: QualityTier): QualityTier;
export function useModeTokens(): ModeTokens;
export function useIdleFreeze(channels: Num[], opts?: { holdMs?: number; epsilon?: number }): boolean;
export function useAnchor(id: string, point: Point | (() => Point)): void;   // publish for WireBridge/Annotate
export function useAnchors(ids: string[]): Record<string, Point>;
export function useContinuity(): ContinuityStore;
export function useSeededRng(seed?: number): () => number;
```

### `design/tokens.ts` shape

```ts
export const ENHANCE: ModeTokens = { /* coherent, warm accent, sharp 1.5px strokes, tight tracking */ };
export const ERODE:   ModeTokens = { /* desaturated ash, dashed fraying strokes, loose tracking, +jitter */ };
export const TYPE = {
  display: [{ size: 132, weight: 300, tracking: -2 }, { size: 84 }, { size: 54 }, { size: 34 }],
  body: { size: 26, line: 1.35 }, caption: { size: 18 }, mono: { size: 20 },
} as const;
export const MOTION = { enter: 'imh.enter', settle: 'imh.settle', erode: 'imh.erode',
  beat: 0.9, quick: 0.35, slow: 2.2, stagger: 0.06 } as const;
```

Colours are stored as hex strings for CSS **and** pre-parsed `[r,g,b]` arrays for canvas, so no frame ever parses a
colour string (`lib/color.ts` owns both representations).
