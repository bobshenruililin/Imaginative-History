# NEWDAY — Keep the Seam

Fullscreen cinematic dialogue for the **Nansen East-West Dialogue Academy** (NEWDAY), Lillehammer.

**Live site (GitHub Pages):**  
https://bobshenruililin.github.io/Imaginative-History/

**Question:** Is artificial intelligence enhancing or eroding the capabilities of the next generation?

**Thesis:** The question is not how much AI you use. It is whether your thinking still has **seams**. A fused system cannot be unplugged, because there is no seam to unplug at.

## Deploy (GitHub Pages)

Already wired: [`.github/workflows/deploy-pages.yml`](.github/workflows/deploy-pages.yml) builds with `VITE_BASE=/Imaginative-History/` and deploys on push to `main` or this branch.

**One-time repo setting** (required once — CI cannot enable this for you):

1. GitHub → **Settings → Pages**
2. **Source:** GitHub Actions
3. Push (or Actions → “Deploy GitHub Pages” → Run workflow) — site appears at the URL above

Verify the production base path locally:

```bash
npm run pages && npx vite preview --base /Imaginative-History/
```

Then open `http://localhost:4173/Imaginative-History/`

## Present locally

```bash
npm install
npm run dev
```

Or production preview:

```bash
npm run build && npm run preview
```

Open Chrome. Press **F** for fullscreen.

| Key / gesture | Action |
| --- | --- |
| `→` / Space (tap) / tap screen | Next act |
| `←` / swipe right | Previous |
| **Hold** Space / long-press | Unplug |
| `F` | Fullscreen |
| `0` | Projector calibration |
| `1`–`9` | Jump to act |
| `R` | Rehearse (Act 2) |
| `n` | Next phase (Act 7) |

Design frame is **1920×1080**, letterboxed and scaled. Fonts are self-hosted (no Google CDN).

## Acts

1. The Subtraction — output ≠ capability  
2. The Interval — rock beneath snow  
3. Ratchet & Muscle — judgment has no external ratchet  
4. The Proof That Walks — Napoleon’s theorem + vector certificate  
5. Compression Chamber — adaptation interval collapses  
6. The Ladder — apprenticeship hollowed  
7. Two Classrooms — same model, opposite outcome (design is the variable)  
8. Unrehearsed — live decision experiment  
9. Calibration Debt — positive-part overconfidence  
10. Anastomosis — reticulum vs neuropil / 虚实  
11. Build Trace — this deck submits to its own test  
12. Keep the Seam — load test, three words, pact  
13. The Denominator — Shanghai / Beijing / Shenzhen: size is not productivity (`n` cycles the denominator)  

**5-minute speaker script:** [`docs/SPEAKER_SCRIPT.md`](docs/SPEAKER_SCRIPT.md)

## Stack

Vite · React · TypeScript · GSAP · KaTeX · Canvas/SVG · @fontsource

## Research

See [`docs/THESIS.md`](docs/THESIS.md), [`docs/newday-creative-direction.md`](docs/newday-creative-direction.md), and [`docs/architecture/`](docs/architecture/).
