# 02 — Primitive Catalog (33)

Every primitive is a directory under `src/viz/<Name>/` and satisfies the contract in
[06-parallel-build-plan.md](./06-parallel-build-plan.md). All of them accept `VizCommonProps`:

```ts
export interface VizCommonProps {
  frame: Frame;                              // placement in 1920×1080 stage units
  reveal?: Num;                              // 0..1 entrance/reveal channel (from the scene timeline)
  inputs?: Record<string, Num>;              // named per-frame drivers from the SceneBus
  emit?: (channel: string, value: number) => void;  // primitive → bus (write-only)
  seed?: number;                             // default 1; all randomness must derive from it
  frozen?: boolean;                          // stop animating, keep last pixels
  quality?: QualityTier;                      // override governor for this instance
  z?: number;                                // paint order within its layer
  className?: string;
  debug?: boolean;                           // draw frame box, anchors, cost readout
  onReady?: () => void;
}
```

Cost classes: **XS** <0.2 ms/frame · **S** <0.5 ms · **M** <1.5 ms · **L** <3 ms · **XL** <6 ms (max one XL per
scene). Values are for tier 2 at 1920×1080, DPR 1.

Layer legend: `F` field canvas · `S` structure SVG · `T` type DOM · `G` glow canvas.

---

## Family A — Substrate (ambient, canvas, always coupled to something)

### A1. `ParticleField` — F · L
The deck's connective tissue. Present in most scenes at low opacity; becomes a foreground actor when driven hard.

```ts
interface ParticleFieldProps {
  count?: number;                    // default 1600, governor-scaled
  behaviour: 'drift' | 'attract' | 'orbit' | 'flock' | 'dissolve' | 'stream';
  /** attractors in stage units; may be bound to another primitive's anchors */
  attractors?: Array<{ x: number; y: number; strength: number; radius: number }>;
  field?: 'noise' | 'radial' | 'shear' | ((x: number, y: number, t: number) => [number, number]);
  turbulence?: Num;                  // 0..1 — typically wired to a curve's slope
  coherence?: Num;                   // 0..1 — 1 = aligned streaks, 0 = brownian dust
  speed?: number;                    // stage units/sec at coherence 1, default 34
  sprite?: 'dot' | 'streak' | 'glyph' | 'spark';
  size?: [number, number];           // min/max px, default [1.2, 3.4]
  colorRamp?: [string, string];      // sampled by particle age; defaults to mode tokens
  trail?: number;                    // 0 = clear each frame, 0..0.95 = motion-blur via alpha wash
  bounds?: 'wrap' | 'respawn' | 'clamp';
  mask?: Path2D | Frame;             // confine to a shape (e.g. inside the curve's area)
}
```
Implementation: SoA `Float32Array` for x,y,vx,vy,age; one pre-baked radial sprite atlas (4 sizes × 3 colours) blitted
with `drawImage`; **never** `arc()` per particle. `trail > 0` replaces `clearRect` with a translucent
`fillRect` wash (requires the layer's clear framer to be disabled for that canvas — set `trail` and the layer skips
its clear).
Mode: `e↑` → coherence −0.8, size variance +, colour → ash, 6 % of particles per second stop updating and become
"dead" static dots that slowly fade. Erode looks like the field forgetting how to move.

### A2. `ContourField` — F · M
Marching-squares iso-contours over a scalar field. Cheap, unusual, reads as "terrain of a state space".
```ts
interface ContourFieldProps {
  scalar: (x: number, y: number, t: number) => number;   // or Float32Array + dims
  resolution?: number;               // grid cells across, default 48 (cost ∝ n²)
  levels?: number | number[];        // default 9
  bandFill?: boolean;                // filled bands vs. lines only
  morph?: Num;                       // 0..1 blend between two scalar fields
  lineWidth?: number; alpha?: number;
  recomputeEvery?: number;           // frames between marching-squares passes, default 4
}
```
Contours recompute every N frames and are cached as `Path2D`; only the stroke happens per frame. Mode: `e↑` breaks
contours into dashes and lowers level count (loss of resolution = loss of understanding).

### A3. `GrainVeil` — F or G · XS
Full-stage animated grain/vignette. One 512×512 pre-baked noise tile, `drawImage`d at 4 random offsets per frame,
alpha 0.02–0.06. Costs nothing, removes the "flat CSS gradient" look on a projector.
```ts
interface GrainVeilProps { intensity?: Num; vignette?: number; scanline?: boolean; }
```

### A4. `FlowRibbons` — F · L
Long advected streaklines through a vector field: 40–120 ribbons of 60 points, drawn as tapered polylines.
```ts
interface FlowRibbonsProps {
  ribbons?: number; length?: number;
  field: 'noise' | 'converge' | 'diverge' | ((x,y,t)=>[number,number]);
  width?: [number, number]; seedRegion?: Frame; renderEvery?: number;
  colorBy?: 'speed' | 'age' | 'index';
}
```
Use where `ParticleField` would be too granular — ribbons show *direction of history*.

---

## Family B — Relational structure (SVG)

### B1. `NetworkGraph` — S · L
```ts
interface NetworkGraphProps {
  nodes: GraphNode[];                // { id, x, y, r?, group?, label?, weight? } — PRECOMPUTED positions
  edges: GraphEdge[];                // { a, b, w?, kind? }
  layout?: 'fixed' | 'radial' | 'layered';    // 'fixed' = use given x/y (default; no runtime physics)
  reveal?: Num;                      // grows nodes then edges by graph distance from `focusId`
  focusId?: string;
  pulse?: { from: string; speed: number; decay: number };  // BFS wavefront travelling the edges
  edgeStyle?: 'line' | 'arc' | 'bundled';    // 'bundled' uses precomputed control points
  activeEdges?: number;              // how many edges animate dash-flow (cap 120)
  labels?: 'none' | 'hubs' | 'all';
  degradeAbove?: number;             // edges above this count go into one static Path2D
  breathe?: number;                  // subtle node radius oscillation amplitude
  onNodeAnchor?: (id: string, pt: Point) => void;   // lets WireBridge attach
}
```
Static edges are stroked as **one** `<path>` with a concatenated `d` (or one `Path2D` on the glow canvas if
>800 edges); only `activeEdges` get individual elements. Pulse travel is a `stroke-dashoffset` animation on the
active set plus a radial gradient sprite on the wavefront nodes.
Mode: `e↑` → edges fray (dasharray grows, opacity falls), isolated nodes drift off their layout position by
`jitter`, hub labels lose characters (see `GlyphErode`).

### B2. `ProofTree` — S · M
A DAG of claims/lemmas, laid out in layers, with per-node verification state. The visual argument for
"machine-checked".
```ts
interface ProofTreeProps {
  nodes: ProofNode[];                // { id, depth, label, kind: 'axiom'|'lemma'|'theorem', deps: string[] }
  state?: Record<string, 'unknown' | 'checking' | 'verified' | 'failed'>;
  reveal?: Num;                      // depth-first illumination front
  checkOrder?: string[];             // deterministic verification sequence for the beat
  showSpine?: boolean;               // highlight the critical path to the theorem
  compact?: boolean; nodeShape?: 'pill' | 'diamond' | 'bracket';
  onVerified?: (count: number, total: number) => void;   // → NumberMorph via bus
}
```
Verification is animated as a travelling front: a node's border draws (`stroke-dashoffset`), fills, then emits a
pulse to dependents. Failure paints a hairline red and *reverses* its subtree's fill.

### B3. `LatticeMorph` — S · M
A point lattice that morphs between three configurations (regular grid → distorted lattice → free mesh) with the
Delaunay-ish connectivity precomputed offline. Reads as "structure being imposed, or lost".
```ts
interface LatticeMorph {
  shapes: LatticeShape[];            // 2–4 precomputed point sets, all same length
  morph: Num;                        // 0..shapes.length-1, fractional
  connect?: 'grid' | 'triangulated' | 'nearest-k';
  k?: number; nodeSize?: number; showNodes?: boolean;
}
```

### B4. `StewardshipKnot` — S · M
A closed braided path (torus knot / trefoil family) rendered as 3 interleaved strands with over/under crossings, and
**tension nodes** at crossings. Morphs between `tied → strained → untied`. This is the deck's emblem.
```ts
interface StewardshipKnotProps {
  strands?: 3 | 4 | 5;
  topology?: 'trefoil' | 'figure8' | 'ring' | 'open';
  tension?: Num;                     // 0..1 — crossings glow and the knot tightens
  untie?: Num;                       // 0..1 — strands separate and fall away
  rotate?: number;                   // deg/sec, keep ≤ 6
  labels?: Array<{ at: number; text: string }>;   // t along the strand → annotation anchor
  strandWidth?: number; crossingGap?: number;
}
```
Geometry is parametric (`p,q` torus knot sampled to 480 points), depth-sorted for crossings by projected `z`, drawn
as 3 paths with masked gaps at crossings. No 3D library: a fixed isometric projection is enough and looks
intentional.

### B5. `WireBridge` — G · S(cost)
Draws animated connective wires between arbitrary **anchors** published by other primitives or DOM nodes. The
element that makes a 4-system scene feel wired together rather than tiled.
```ts
interface WireBridgeProps {
  links: Array<{ from: AnchorRef; to: AnchorRef; curvature?: number; kind?: 'signal' | 'data' | 'weak' }>;
  reveal?: Num; flow?: Num;          // dash-flow speed
  measure?: 'once' | 'on-beat';      // NEVER 'per-frame'
  arrow?: 'none' | 'end' | 'both';
}
type AnchorRef = { kind: 'stage'; x: number; y: number }
               | { kind: 'anchor'; id: string }          // registered via AnchorRegistry
               | { kind: 'dom'; selector: string };      // measured with getBoundingClientRect, cached
```
`AnchorRegistry` (engine) lets primitives publish named points in stage units; DOM measurement happens on mount and
on beat change only, converted through the known stage scale — never per frame.

### B6. `HandoffLoop` — S · S
Two poles (human / machine) with a circulating loop between them; throughput, latency and loss are all readable.
```ts
interface HandoffLoopProps {
  throughput: Num;                   // packets/sec along the loop
  loss?: Num;                        // 0..1 fraction that falls out of the loop mid-flight
  poles?: [string, string]; radius?: number; packetSize?: number;
  direction?: 'cw' | 'ccw' | 'both'; showQueue?: boolean;   // queue bars at each pole
}
```

---

## Family C — Quantitative (the read-outs)

### C1. `ExponentialCurve` — S · M  *(signature primitive)*
The point is not the curve; it is the **axis morph**: the same series shown on a linear axis (terrifying hockey
stick) then morphed to a log axis (boring straight line) and back. Nothing else in the deck lands the argument as
economically.
```ts
interface ExponentialCurveProps {
  series: Series[];                  // { id, points: [x, y][], label?, kind?: 'actual'|'projection' }
  xScale?: 'linear' | 'time';
  yMorph: Num;                       // 0 = linear axis, 1 = log axis (axes + curve morph together)
  reveal?: Num;                      // 0..1 draws along the path (stroke-dashoffset)
  bands?: Array<{ from: number; to: number; label?: string; kind?: 'uncertainty' | 'era' }>;
  markers?: Array<{ x: number; label: string; kind?: 'event' | 'threshold' }>;
  projectionFrom?: number;           // x beyond which the stroke becomes dashed + fanned
  fan?: number;                      // projection cone half-width in y units
  gridlines?: 'none' | 'x' | 'y' | 'both';
  emitSlope?: string;                // bus channel: dy/dx at the reveal front (drives the particle field)
  emitValue?: string;                // bus channel: y at the reveal front (drives NumberMorph)
  areaFill?: boolean; tickFormat?: (v: number) => string;
}
```
Both axis systems are precomputed as point arrays; the render lerps per point (`resamplePath` not needed — the
series is already sampled). Tick labels cross-fade in place; tick *positions* tween. `emitSlope` is the canonical
example of a primitive feeding the bus.

### C2. `CapabilityRings` — S · M
Concentric rings = capability domains; angular sweep = time or coverage; radial thickness = depth. A radar/rose
hybrid that holds ~8 domains × 5 eras legibly.
```ts
interface CapabilityRingsProps {
  domains: Array<{ id: string; label: string; values: number[] }>;   // values per era, 0..1
  era: Num;                          // fractional era index; rings grow as it advances
  ringGap?: number; innerRadius?: number;
  sweep?: [number, number];          // start/end angle in deg, default [-100, 100] for a half-rose
  highlight?: string[];              // domain ids drawn at full contrast, others dimmed
  ghost?: boolean;                   // show the previous era as a hairline outline
  labelPlacement?: 'radial' | 'legend' | 'none';
  emitCoverage?: string;             // mean value → bus
}
```

### C3. `HorizonBands` — S or F · S  *(density workhorse)*
Small-multiples horizon chart: 12–40 series stacked in a 140 px strip. Puts an entire dataset in the gutter of a
scene that is already busy — the cheapest density you can buy.
```ts
interface HorizonBandsProps {
  series: Array<{ id: string; label?: string; values: number[] }>;
  bands?: number;                    // fold count, default 3
  rowHeight?: number;                // default 20
  cursor?: Num;                      // 0..1 position of a shared time cursor
  reveal?: Num;                      // rows appear staggered
  sortBy?: 'given' | 'peak' | 'final';
  highlight?: string[]; mirrorNegative?: boolean;
}
```
Renders to canvas when `series.length * values.length > 4000`, otherwise SVG paths (crisper). Same props either way.

### C4. `TimeRiver` — S · M
Custom streamgraph (`wiggle` offset computed offline) with a movable cursor and per-layer labels that ride the
thickest point of each ribbon.
```ts
interface TimeRiverProps {
  layers: Array<{ id: string; label: string; values: number[] }>;
  offset?: 'zero' | 'wiggle' | 'silhouette';
  cursor?: Num; reveal?: Num;        // reveal sweeps left→right with a clip rect
  smoothing?: number;                // Catmull-Rom tension
  emphasise?: string[]; annotate?: Array<{ layer: string; at: number; text: string }>;
}
```

### C5. `FlowSankey` — S · M
Two- or three-stage ribbon flow (where effort/attention/work goes). Node order and ribbon paths precomputed.
```ts
interface FlowSankeyProps {
  stages: Array<{ id: string; nodes: Array<{ id: string; label: string; value: number }> }>;
  flows: Array<{ from: string; to: string; value: number; kind?: string }>;
  reveal?: Num;                      // ribbons fill from source to sink
  rebalance?: Num;                   // 0..1 morph between two flow datasets (before/after)
  ribbonAlpha?: number; showValues?: boolean; nodeWidth?: number;
}
```
`rebalance` is the interesting prop: the *same* diagram morphing from "human does it" to "human reviews it".

### C6. `SwarmScatter` — S/F · M
Deterministic beeswarm (no force sim — a precomputed collision-avoidance pass at mount), for showing distributions
of many items with identity.
```ts
interface SwarmScatterProps {
  items: Array<{ id: string; x: number; group?: string; r?: number; label?: string }>;
  axis?: { min: number; max: number; label?: string; ticks?: number[] };
  orientation?: 'horizontal' | 'vertical';
  spread?: Num;                      // 0 = collapsed on the axis, 1 = fully packed swarm
  groupBy?: 'none' | 'row' | 'colour';
  highlight?: string[]; jitterSeed?: number;
  reorder?: Num;                     // morph to a second `x` field (e.g. before/after)
}
```

### C7. `OffloadBalance` — S · S
A balance beam: left pan = done by hand, right pan = delegated. The beam tilts, the pans deform under load, and the
fulcrum stresses. Reads instantly, and it is *physical*, which the rest of the deck is not.
```ts
interface OffloadBalanceProps {
  ratio: Num;                        // -1 .. 1 (all human ← → all delegated); tilt = asin-ish easing
  weights?: { left: Num; right: Num };     // absolute load → pan size + beam bend
  items?: Array<{ side: 'left' | 'right'; label: string; value: number }>;  // stacked chips in the pans
  labels?: [string, string];
  strain?: Num;                      // 0..1 fulcrum stress: hairline cracks + creak micro-jitter
  tickMarks?: boolean;
  emitTilt?: string;
}
```
Beam bend is a quadratic Bézier whose control point tracks load; chips settle with a short `elastic.out`. Cap chip
count at 24.

### C8. `AtrophyGrid` — S/F · S
A grid of small cells (skills, muscles, practices) that brighten with use and decay without it. In Erode mode this
is the scene's clock.
```ts
interface AtrophyGridProps {
  cells: Array<{ id: string; label?: string; group?: string; value: number }>;
  cols?: number; cellSize?: number; gap?: number;
  decay?: Num;                       // 0..1 global decay pressure
  practice?: string[];               // ids kept alive (re-brighten with a pulse)
  order?: 'given' | 'value' | 'group';
  showLabels?: 'none' | 'group' | 'hover';
  emitAlive?: string;                // fraction of cells above threshold → bus → NumberMorph
}
```
Decay per cell uses a seeded per-cell rate so the pattern is organic but reproducible. >600 cells → canvas path.

### C9. `ThresholdMeter` — S · XS
A single vertical/horizontal bar with a threshold marker, overshoot glow and a trailing ghost of its previous peak.
Tiny, stackable, ideal as the third or fourth system in a scene.
```ts
interface ThresholdMeterProps {
  value: Num; threshold?: number; max?: number;
  label?: string; unit?: string;
  orientation?: 'vertical' | 'horizontal';
  ghostPeak?: boolean; ticks?: number[];
  onCross?: (dir: 1 | -1) => void;   // fires a bus pulse the frame it crosses
}
```

### C10. `TwinClock` — S · S
Two dials sharing a face: one hand for human time, one for machine time, running at different rates, with a drift
wedge that accumulates between them. Watch it for eight seconds and the whole argument is made.
```ts
interface TwinClockProps {
  rates: [Num, Num];                 // revolutions/sec for hand A and B
  labels?: [string, string];
  driftFill?: boolean;               // shaded wedge between the hands, grows monotonically
  ticks?: number; radius?: number;
  markers?: Array<{ at: number; label: string }>;   // fixed points on the face
  emitDrift?: string;                // accumulated angle difference / 2π → bus
  resetOn?: string;                  // bus pulse name that snaps the hands together
}
```

### C11. `PhaseSpiral` — S · M
An Archimedean spiral timeline: one turn per era, so 400 years fit in 600 px without a squashed axis, and events
at the same phase across eras line up radially (that alignment *is* the insight).
```ts
interface PhaseSpiralProps {
  events: Array<{ t: number; label?: string; weight?: number; kind?: string }>;
  turns?: number; t0?: number; t1?: number;
  reveal?: Num;                      // sweeps along the spiral
  radial?: boolean;                  // draw radial guides connecting same-phase events
  labelEvery?: number; spiralWidth?: number;
  emitPhase?: string;
}
```

### C12. `EchoTimeline` — S · S
A linear tick timeline where each event leaves after-images that decay. Enhance = crisp single ticks; Erode = a
smear of echoes. Same data, opposite feeling.
```ts
interface EchoTimelineProps {
  events: Array<{ t: number; label?: string; kind?: string; weight?: number }>;
  window: [number, number]; cursor?: Num;
  echoes?: number;                   // 0..6, scaled by erosion
  echoDecay?: number; tickHeight?: number;
  lanes?: number;                    // multiple rows by event kind
}
```

### C13. `BuildTrace` — S+T · M
A commit/trace log with a branching graph rail on the left and streaming log lines on the right; lines type in,
branches fork and merge, and each merge emits a pulse that other systems can react to.
```ts
interface BuildTraceProps {
  entries: Array<{ id: string; branch: number; parents?: string[]; text: string; kind?: 'commit'|'test'|'deploy'|'fail'; at: number }>;
  cursor: Num;                       // fractional entry index; the log scrolls by transform only
  rail?: boolean; maxVisible?: number;   // default 14 lines — recycle DOM nodes, never grow the list
  typewriter?: boolean;              // reveal via width clip, not per-char DOM writes
  emitCommit?: string;               // bus pulse per entry crossed
  monospace?: boolean;
}
```
Line recycling matters: a fixed pool of `maxVisible + 2` DOM rows, repositioned with `transform: translateY`.

### C14. `Ledger` — T · XS
An animated key/value table: rows enter staggered, values are `NumberMorph`s, a row can be struck through or
promoted. The honest way to show 6 facts at once next to a big visual.
```ts
interface LedgerProps {
  rows: Array<{ id: string; label: string; value: number | string; unit?: string; state?: 'normal'|'struck'|'promoted' }>;
  reveal?: Num; align?: 'left' | 'split'; rule?: boolean; tabular?: boolean;
}
```

### C15. `ConstellationMap` — S+F · L  *(coda payoff)*
A star field in which named points — **reclaimed from earlier acts via the Continuity store** — are connected into a
figure. The audience recognises the shapes: that curve was Act I, that ring was Act V. This is the primitive that
makes the deck memorable, and it only works because every earlier act published its geometry.
```ts
interface ConstellationMapProps {
  stars: Array<{ id: string; x: number; y: number; mag?: number; label?: string }>;
  /** point sets pulled from continuity keys; each is faded in, then morphed into the figure */
  recall?: Array<{ key: string; label: string; tint?: string }>;
  figures: Array<{ id: string; label: string; path: string[] }>;   // ordered star ids
  assemble: Num;                     // 0 = scattered recalled geometry, 1 = final figure
  twinkle?: number; drawFigures?: Num; labelFigures?: boolean;
  emitAssembled?: string;
}
```
Implementation: stars on the field canvas (sprite blit, 600–1200), figure lines in SVG so they stay hair-crisp;
`assemble` lerps each star from its recalled position (resampled to the figure's vertex count with
`lib/path.resample`) to its final position, with per-star delay from a seeded shuffle.

---

## Family D — Typography (DOM, but still primitives)

### D1. `NumberMorph` — T · XS
```ts
interface NumberMorphProps {
  value: Num;                        // read per frame, written with textContent
  format?: (v: number) => string;    // cached Intl.NumberFormat; default groups thousands
  digits?: number; unit?: string; prefix?: string;
  style?: 'tabular' | 'odometer';    // odometer = per-digit vertical roll (max 8 digits)
  size?: number; weight?: number;
  flashOnChange?: boolean; align?: 'left' | 'right' | 'center';
}
```
Rules: `font-variant-numeric: tabular-nums`, fixed width container (no layout thrash), writes only when the
formatted string actually changes, max **8 concurrent instances** per scene.

### D2. `GlyphErode` — T · XS
Text that decays: characters swap to noise glyphs, weight thins, tracking loosens, all as a function of `erosion`
or its own `progress`. Used for titles so that mode is legible in the typography itself.
```ts
interface GlyphErodeProps {
  text: string; progress?: Num;      // defaults to the global erosion channel
  charset?: string; mode?: 'scramble' | 'thin' | 'fragment' | 'dropout';
  perCharDelay?: number; size?: number; weight?: [number, number]; tracking?: [number, number];
}
```
Implementation uses one text node per word (not per char) where possible; `fragment` mode uses a CSS mask with a
pre-baked noise texture instead of per-char DOM.

### D3. `Annotate` — S+T · XS
Leader-line callout: anchor → elbow → label block, with a draw-on line. The glue between a visualisation and a
claim, and the reason the deck can be dense without being cryptic.
```ts
interface AnnotateProps {
  anchor: AnchorRef; text: string; sub?: string;
  side?: 'auto' | 'left' | 'right' | 'top' | 'bottom';
  reveal?: Num; elbow?: number; width?: number;
  emphasis?: 'normal' | 'strong' | 'quiet'; badge?: string;
}
```

### D4. `ActTitle` — T · XS
Act number, title, and a rule that draws across; supports a "persistent kicker" variant that stays in the corner
for the whole act. Uses SplitText (free in gsap 3.13+) for line-level entrances.

---

## Family E — Compositional meta-primitives

### E1. `MirrorPair` — any · (sum of children)
Renders two children side by side, gives them **one shared driver**, and optionally draws the difference between
them. The canonical Enhance/Erode comparison device, and it turns any primitive into a comparison.
```ts
interface MirrorPairProps {
  left: React.ReactElement; right: React.ReactElement;
  driver: Num; split?: number;               // x of the divider in stage units
  labels?: [string, string];
  diff?: 'none' | 'shade' | 'delta-bar';
  divider?: 'line' | 'wipe' | 'none';
  lockErosion?: [number, number];            // force left=0, right=1 regardless of global mode
}
```
`lockErosion` is the trick: show enhance and erode *simultaneously* rather than sequentially.

### E2. `SmallMultiples` — any · M
A grid of N miniature instances of one primitive with per-cell data and a staggered reveal; caps N and warns if the
per-cell cost class exceeds S.
```ts
interface SmallMultiplesProps<P> {
  of: VizPrimitive<P>; items: Array<Partial<P> & { key: string; title?: string }>;
  cols?: number; gap?: number; reveal?: Num; highlight?: string[]; maxCells?: number;  // default 24
}
```

### E3. `FocusMask` — G · XS
Darkens everything outside a shape (rect / circle / path) with an animated feather, so a dense stage can direct the
eye without deleting context. Beat-driven: `focus` moves between named regions.
```ts
interface FocusMaskProps {
  regions: Record<string, Frame | { cx: number; cy: number; r: number }>;
  active: string | null; strength?: Num; feather?: number; duration?: number;
}
```

### E4. `Spine` — T+S · XS
The persistent bottom chrome: act ticks, beat dots, elapsed hairline, mode tint. Erodes with the deck.
```ts
interface SpineProps { acts: Array<{ id: string; label: string; scenes: number }>;
  scene: number; beat: number; beats: number; elapsed?: Num; show?: boolean; }
```

---

## Selection guide

| Need | Reach for |
| --- | --- |
| ambient life behind anything | `ParticleField` (always coupled to a real channel) |
| "it went vertical" | `ExponentialCurve` with `yMorph` |
| "many things at once, small" | `HorizonBands`, `SmallMultiples`, `AtrophyGrid` |
| "where does the work go" | `FlowSankey` with `rebalance` |
| "who does what" | `OffloadBalance`, `HandoffLoop` |
| "can we trust it" | `ProofTree`, `ThresholdMeter` |
| "different speeds" | `TwinClock`, `EchoTimeline` |
| "history rhymes" | `PhaseSpiral`, `ConstellationMap` (see coda), `TimeRiver` |
| "we are responsible for it" | `StewardshipKnot` |
| "we built it" | `BuildTrace`, `NetworkGraph` |
| tie a busy stage together | `WireBridge`, `Annotate`, `FocusMask` |
