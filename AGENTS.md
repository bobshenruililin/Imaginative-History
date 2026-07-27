# Agent operating manual — Imaginative History Lab

Instructions for AI agents (and humans) working in this repository.

## Mission

Produce **publishable counterfactual dossiers**: crisp premise, auditable numbers, conflicting great-power perspectives, and implications — delivered first as a **singular readable report**.

## Primary deliverable (read this first)

Every scenario’s reader-facing output is:

1. **`REPORT.md`** — one narrative report (executive summary → implications)
2. **`report.pdf`** (optional but preferred) — LaTeX build with figures

Supporting folders (`deltas/`, `figures/`, `stakeholders/`, `calculations/`) are **audit trails**, not the reading path. Do not force readers to open eight memos to understand the scenario.

## Truth layers (never collapse these)

| Layer | Where it lives | Rule |
|---|---|---|
| **Baseline** | `_shared/baselines/`, scenario `deltas/` “before” columns | Real-world reference data with sources/notes |
| **Premise** | `SCENARIO.md`, `assumptions.md`, `deltas/` “after” columns | Counterfactual overwrite; must be explicit |
| **Derived** | `analysis/`, `calculations/outputs/`, `stakeholders/`, `content/` | Downstream of premise; cite the delta file |

If a sentence could be true in our world *or* only in the scenario, label which.

## Workflow for a scenario

1. **Lock the premise** — Write `SCENARIO.md` + `assumptions.md` (short stubs OK if fully restated in the report).
2. **Encode deltas** — Quantitative before/after in JSON/CSV under `deltas/`.
3. **Calculate & figure** — Scripts under `calculations/`; PNGs under `figures/`.
4. **Stakeholder work** — Optional raw memos under `stakeholders/`; **fold conclusions into `REPORT.md`**.
5. **Write `REPORT.md`** — Singular readable synthesis (this is the product).
6. **Build `report.pdf`** — Compile `report.tex` with embedded figures.
7. **Content briefs** — Only after the report exists; scripts pull from the report.

## Stakeholder subagent protocol

Each national room returns a memo with:

- Threat / opportunity assessment
- Red lines
- Likely first **90-day** moves
- Alliance asks
- Risks of miscalculation

Do not break character into generic essay voice. Do not invent secret treaties not in the brief. Do not change the quantitative premise.

## Content rules

- Analysis is the source of truth; content is marketing of that truth.
- Numbers in scripts must match `deltas/` and calculation outputs.
- Prefer documentary tone over sensationalism; the shock is the premise itself.

## File hygiene

- Prefer markdown + JSON/CSV + Python. Avoid binary blobs unless generated figures are committed under `visualizations/`.
- Name scenarios `YYYY-descriptive-slug`.
- When adding baselines, note approximate year and uncertainty; do not pretend precision the sources lack.
