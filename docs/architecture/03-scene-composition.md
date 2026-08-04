# 03 — Scene Composition & Density Ambition

## The density contract

> **Every major scene runs 2–4 simultaneous visual systems, on at least 2 different layers, wired through at least
> one shared channel.**

"Simultaneous" means visible and *alive* at the same time — not sequenced, not decorative. A system counts if it
would still be legible with the others removed. The contract is machine-checked (`scripts/check-density.ts`, run in
CI) against each scene's `meta`:

```ts
// scenes/20-the-offload/meta.ts
export const meta: SceneMeta = {
  id: 'offload', act: 2, order: 20, title: 'The Offload',
  systems: ['OffloadBalance', 'AtrophyGrid', 'FlowSankey', 'ParticleField'],  // ≥2 for tier 'major'
  tier: 'major',
  layers: ['field', 'structure', 'type'],
  wiring: {
    'offload.ratio':  'OffloadBalance.emitTilt → AtrophyGrid.decay, ParticleField.attractors[1].strength',
    'skill.alive':    'AtrophyGrid.emitAlive → NumberMorph.value, ThresholdMeter.value',
  },
  beats: 6, budget: { particles: 1200, svgNodes: 900 },
};
```

Scene tiers: `major` (≥3 systems, gets a full act slot), `beat` (2 systems, a short scene that lands one fact),
`hinge` (1 system permitted — used only for act transitions and the two title cards; max 4 in the deck).

## Four composition patterns

Every dense scene in the deck is one of these. Naming them keeps 8 authors from inventing 8 different layouts.

### P1 — Substrate + Structure + Read-out ("the standard dense scene")
```
 field:      ParticleField (coupled to the structure's emitted channel)
 structure:  the primary primitive in SLOT.hero
 structure:  a secondary quantitative primitive in SLOT.railRight
 type:       ActTitle kicker + NumberMorph + Annotate on the hero
```
Used by most `major` scenes. The rule that keeps it from looking like a dashboard: the field's motion must be
*caused* by the hero (`emitSlope → turbulence`), and the rail's numbers must be *the same numbers* the hero is
drawing.

### P2 — Mirror ("same data, two futures")
`MirrorPair` with `lockErosion=[0,1]`, one primitive instantiated twice, one shared driver, a `delta-bar` between
them, and a `HorizonBands` strip underneath that spans both halves so the eye is forced to compare.

### P3 — Stack ("one subject, three scales")
Three horizontal registers on the same x-axis, sharing one `cursor` channel:
`TimeRiver` (macro, 420 px) / `EchoTimeline` (events, 120 px) / `HorizonBands` (per-series detail, 140 px).
One cursor line, drawn once by the scene on the glow layer, crosses all three. Extremely dense, extremely readable,
because the axis is shared.

### P4 — Constellation ("many small things becoming one thing")
`SmallMultiples` of a cheap primitive, plus `WireBridge` links appearing between cells, plus a `FocusMask` that
walks between cells beat by beat, plus a `Ledger` that names what the eye just found.

## Layering discipline

| Layer | Content | Motion allowed | Typical cost |
| --- | --- | --- | --- |
| `field` (canvas, DPR 1) | particles, contours, ribbons, grain, star fields | continuous, half-rate when tier<2 | ≤ 4 ms |
| `structure` (one SVG) | graphs, curves, rings, trees, knots, meters | beat-driven; ≤ 300 animated nodes | ≤ 4 ms |
| `type` (DOM) | titles, numbers, ledgers, annotations, log lines | transform/opacity only | ≤ 1 ms |
| `glow` (canvas, `lighter`) | wires, cursors, bloom, focus mask | continuous but tiny coverage | ≤ 2 ms |

Hard rules: a primitive lives on exactly one layer (`MirrorPair`, `SmallMultiples`, `BuildTrace` are the sanctioned
multi-layer exceptions and declare it); no scene may have two `L`+ primitives on the same layer; a scene with an
`XL` primitive gets nothing else above cost `S`.

## A complete scene, end to end

```tsx
// src/scenes/20-the-offload/scene.tsx
import { SLOT, frame } from '@/lib/layout';
import { useSceneTimeline } from '@/engine/hooks/useSceneTimeline';
import { FieldLayer, StructureLayer, TypeLayer, GlowLayer } from '@/engine/layers';
import { ParticleField } from '@/viz/ParticleField';
import { OffloadBalance } from '@/viz/OffloadBalance';
import { AtrophyGrid } from '@/viz/AtrophyGrid';
import { FlowSankey } from '@/viz/FlowSankey';
import { NumberMorph } from '@/viz/NumberMorph';
import { Annotate } from '@/viz/Annotate';
import { FocusMask } from '@/viz/FocusMask';
import { DATA } from './data';
export { meta } from './meta';

export default function Offload({ bus }: SceneProps) {
  // channels: created once, tweened by the timeline, read per frame by primitives
  const ratio    = bus.num('offload.ratio', -1);
  const decay    = bus.num('skill.decay', 0);
  const alive    = bus.num('skill.alive', 1);
  const rebal    = bus.num('flow.rebalance', 0);
  const turb     = bus.num('field.turbulence', 0.1);
  const revealHero = bus.num('reveal.hero', 0);
  const revealRail = bus.num('reveal.rail', 0);
  const [focus, setFocus] = useState<string | null>(null);

  useSceneTimeline((tl, { mark }) => {
    mark('b0');                                   // cold: field only
    tl.to(revealHero, { v: 1, duration: 0.9, ease: 'expo.out' });
    mark('b1');                                   // the balance tips
    tl.to(ratio, { v: 0.35, duration: 1.6, ease: 'power2.inOut' })
      .to(turb,  { v: 0.45, duration: 1.6 }, '<');
    mark('b2');                                   // the grid appears and starts decaying
    tl.to(revealRail, { v: 1, duration: 0.7, stagger: 0 })
      .to(decay, { v: 0.55, duration: 3.0, ease: 'none' }, '<0.3')
      .call(() => setFocus('grid'));
    mark('b3');                                   // the flows re-route
    tl.call(() => setFocus(null))
      .to(rebal, { v: 1, duration: 1.8, ease: 'power3.inOut' })
      .to(ratio, { v: 0.8, duration: 1.8 }, '<');
    mark('b4');                                   // the number lands
    tl.to(turb, { v: 0.9, duration: 0.8 })
      .fromTo('.offload-figure', { opacity: 0, y: 18 }, { opacity: 1, y: 0, duration: 0.6 }, '<');
    mark('b5');                                   // hold, mode-flip invitation
  }, []);

  return (
    <>
      <FieldLayer>
        <ParticleField
          frame={SLOT.full} count={1200} behaviour="stream" coherence={inv(decay)}
          turbulence={turb} trail={0.82}
          attractors={[{ x: 1480, y: 520, strength: 1, radius: 420 }]}
        />
      </FieldLayer>

      <StructureLayer>
        <OffloadBalance frame={SLOT.hero} ratio={ratio} reveal={revealHero}
          items={DATA.items} labels={['by hand', 'delegated']} strain={decay}
          emitTilt="offload.ratio" />
        <AtrophyGrid frame={frame(8, 4, 180, 320)} cells={DATA.skills} cols={8}
          decay={decay} practice={DATA.keptAlive} reveal={revealRail} emitAlive="skill.alive" />
        <FlowSankey frame={frame(8, 4, 540, 280)} stages={DATA.stages} flows={DATA.flows}
          rebalance={rebal} reveal={revealRail} />
      </StructureLayer>

      <TypeLayer>
        <ActTitle frame={SLOT.kicker} act={2} title="The Offload" persistent />
        <div className="offload-figure" style={pos(frame(8, 4, 860, 120))}>
          <NumberMorph value={alive} format={pct} size={96} style="tabular" />
          <span className="caption">of practised skills still warm</span>
        </div>
        <Annotate anchor={{ kind: 'anchor', id: 'balance.fulcrum' }} reveal={revealHero}
          text="Every delegation is a bet about what you will still be able to do." side="bottom" />
      </TypeLayer>

      <GlowLayer>
        <FocusMask regions={{ grid: frame(8, 4, 180, 320) }} active={focus} strength={num(0.7)} />
      </GlowLayer>
    </>
  );
}
```

Note what the scene file does *not* do: no rAF, no imperative drawing, no per-frame state, no cross-primitive
imports, no window measurement, no colour literals (all from tokens). It is a wiring diagram plus a timeline. That
is the whole reason many primitives can be built in parallel and dropped in.

## Transitions between scenes

At most **one heavy canvas alive at a time**, so no crossfading of two live scenes. Four sanctioned transitions:

| Name | When | Mechanism | Cost |
| --- | --- | --- | --- |
| `cut` | default, within an act | outgoing scene freezes to a bitmap, 180 ms wipe on the type layer, unmount after 400 ms | free |
| `wipe-type` | new act | type layer slides, field persists (shared `ParticleField` instance hoisted to the Deck) | free |
| `field-handoff` | when the ambient system carries meaning across | outgoing scene calls `continuity.publish('field.state', positions)`; incoming `ParticleField` seeds from it | ~1 frame |
| `flip-continuity` | when one element must persist visibly (a ring becoming a clock) | GSAP `Flip.getState()` on the shared element before unmount, `Flip.from()` after mount | ~2 frames |

`freezeToBitmap()`: copy each canvas into an offscreen canvas, replace the live canvas with a static `<img>`-like
draw, remove all framers. This is what makes a cut cost nothing even from the busiest scene.

Preloading: at beat `n-1` of every scene the Deck `import()`s the next scene's chunk during
`requestIdleCallback`, so a scene change never waits on the network/disk. Chunks are ~10–30 KB each.

---

## Density ambition — act by act

Assumed narrative (content is placeholder; **the structure and the wiring are the deliverable**). Eight acts,
~22 scenes, 28–34 minutes.

### Act 0 — Cold Open · "The field" · pattern P1 · 3 systems
`ParticleField` (dissolve→drift, full stage) + `GlyphErode` title + `WireBridge` drawing three wires that will
become Act I's axes. No numbers, no chart. 40 seconds. Ends by publishing `continuity: coldopen.wires`.

### Act I — The Curve · 2 scenes · 4 systems
1. **"Straight line, wrong paper"** — `ExponentialCurve` (hero, `yMorph` 0→1→0) + `HorizonBands` (strip, 24
   series) + `NumberMorph` ×2 + `ParticleField` whose turbulence *is* `emitSlope`. The axis morph is the beat.
2. **"The eras rhyme"** — `PhaseSpiral` (hero) + `TimeRiver` (strip) + `Annotate` ×3 + `GrainVeil`. Radial guides
   snap same-phase events into alignment on beat 3.
   Publishes `act1.curve.points`, `act1.spiral.points`.

### Act II — The Offload · 3 scenes · 3–4 systems
1. **"The balance"** — the scene coded above (`OffloadBalance` + `AtrophyGrid` + `FlowSankey` + field).
2. **"What we stopped doing"** — `SmallMultiples of AtrophyGrid` (12 cells) + `Ledger` + `FocusMask` walking cells
   (P4). Each cell is one practice; the walk names them.
3. **"Two futures of the same hour"** — `MirrorPair(HandoffLoop, HandoffLoop)` with `lockErosion=[0,1]` +
   `ThresholdMeter` ×2 + shared `HorizonBands` (P2). The Erode side loses packets in real time.

### Act III — The Proof · 3 scenes · 3 systems
1. **"Claims"** — `ProofTree` (hero, 60 nodes) + `ThresholdMeter` (coverage) + `NumberMorph` (verified/total) +
   `ParticleField` masked *inside* the verified subtree so the light literally spreads.
2. **"The failing branch"** — same `ProofTree`, `state` flipped on one lemma; `EchoTimeline` of previous failures;
   `Annotate` on the critical path.
3. **"Trust budget"** — `FlowSankey` (`rebalance`: verified vs. asserted) + `Ledger` + `ContourField` behind.

### Act IV — The Twin · 2 scenes · 3–4 systems
1. **"Two clocks"** — `TwinClock` (hero) + `EchoTimeline` (drift events) + `SwarmScatter` (`reorder` before/after) +
   field at low coherence. `emitDrift → NumberMorph`.
2. **"The mirror does not blink"** — `MirrorPair(SwarmScatter, SwarmScatter)` + `LatticeMorph` behind + `Annotate`.

### Act V — Stewardship · 3 scenes · 3–4 systems
1. **"The knot"** — `StewardshipKnot` (hero, tension 0→1) + `CapabilityRings` (rail) + `ContourField` (field) +
   `Annotate` ×3 on strand positions. The knot's `tension` is the rings' `coverage`.
2. **"Who holds it"** — `NetworkGraph` (240 nodes, precomputed layout, BFS pulse) + `HorizonBands` + `Ledger`.
3. **"Untied"** — mode-flip showcase: press `M` and the same three systems erode together
   (`untie → 1`, rings ghost, contours dash). One beat, held long.

### Act VI — The Build · 3 scenes · 3–4 systems
1. **"Trace"** — `BuildTrace` (hero, 90 entries) + `NetworkGraph` of the dependency graph pulsing on each
   `emitCommit` + `ThresholdMeter` (test pass rate) + field sparks on deploy.
2. **"Cost curve"** — `ExponentialCurve` (inverted: cost per unit) + `FlowSankey` + `NumberMorph`.
3. **"What it took"** — `SmallMultiples of ThresholdMeter` (18) + `Ledger` + `WireBridge` (P4).

### Coda — Constellation · 1 scene · 4 systems
`ConstellationMap` recalling `act1.curve.points`, `act1.spiral.points`, `act3.tree.spine`, `act5.knot.strand`,
`act6.graph.hubs` + `ParticleField` (star drift) + `PhaseSpiral` ghost + one line of `GlyphErode` type. Beats:
scatter → recall each act (5 beats, each fading in one act's geometry in its original colour) → assemble → figure
draws → hold. Then the final beat sets `erosion` to a held 0.5 and stops: unresolved on purpose.

### Density audit

| Act | Scenes | Systems/scene | Layers used | Coupled channels |
| --- | --- | --- | --- | --- |
| 0 | 1 | 3 | F,S,T | 1 |
| I | 2 | 4, 4 | F,S,T | 3, 2 |
| II | 3 | 4, 3, 4 | F,S,T,G | 2, 1, 2 |
| III | 3 | 4, 3, 3 | F,S,T | 2, 2, 1 |
| IV | 2 | 4, 3 | F,S,T | 2, 1 |
| V | 3 | 4, 3, 3 | F,S,T,G | 2, 2, 1 |
| VI | 3 | 4, 3, 3 | F,S,T,G | 2, 1, 1 |
| Coda | 1 | 4 | F,S,T | 2 |

Nothing in the deck is a lonely chart. Every scene has at least one channel where system A's output is system B's
input — that coupling, not the number of pixels, is what makes the density feel authored.
