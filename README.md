# NEWDAY — Keep the Seam

Fullscreen cinematic dialogue for the **Nansen East-West Dialogue Academy** (NEWDAY), Lillehammer.

**Question:** Is artificial intelligence enhancing or eroding the capabilities of the next generation?

**Thesis:** The question is not how much AI you use. It is whether your thinking still has **seams**. A fused system cannot be unplugged, because there is no seam to unplug at.

## Present (projector day)

```bash
npm install
npm run dev
```

Open the local URL in Chrome. Press **F** for fullscreen.

| Key | Action |
| --- | --- |
| `→` / Space (tap) / `.` (tap) | Next act |
| `←` / Backspace | Previous act |
| **Hold** Space or `.` | Unplug — remove the machine from the current visual |
| `F` | Fullscreen |
| `0` | Projector calibration |
| `1`–`9` | Jump to act |
| `R` | Rehearse (Act 2 ridge only) |
| `n` / click | Next phase (Act 7 Unrehearsed) |

Production preview:

```bash
npm run build && npm run preview
```

Design frame is **1920×1080**, letterboxed and scaled to the viewport.

## Acts

1. The Subtraction — output ≠ capability  
2. The Interval — rock beneath snow  
3. Ratchet & Muscle — judgment has no external ratchet  
4. The Proof That Walks — search vs taste  
5. Compression Chamber — exponential = lost adaptation interval  
6. The Ladder — apprenticeship + fluency trap  
7. Unrehearsed — live experiment on the room  
8. Calibration Debt — same accuracy, higher certainty  
9. Anastomosis — reticulum vs neuropil / 虚实  
10. Build Trace — this deck submits to its own test  
11. Keep the Seam — load test, three words, pact, Nansen 1887  

## Stack

Vite · React · TypeScript · GSAP · Canvas/SVG (no Three.js, no chart libs)

## Research

See [`docs/THESIS.md`](docs/THESIS.md), [`docs/newday-creative-direction.md`](docs/newday-creative-direction.md), and [`docs/architecture/`](docs/architecture/).
