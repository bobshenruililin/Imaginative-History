# Agent operating manual — Imaginative History Lab

Instructions for AI agents (and humans) working in this repository.

## Mission

Produce **publishable counterfactual dossiers**: crisp premise, auditable numbers, conflicting great-power memos, an implication matrix, and a ready-to-film narrative spine.

## Truth layers (never collapse these)

| Layer | Where it lives | Rule |
|---|---|---|
| **Baseline** | `_shared/baselines/`, scenario `deltas/` “before” columns | Real-world reference data with sources/notes |
| **Premise** | `SCENARIO.md`, `assumptions.md`, `deltas/` “after” columns | Counterfactual overwrite; must be explicit |
| **Derived** | `analysis/`, `calculations/outputs/`, `stakeholders/`, `content/` | Downstream of premise; cite the delta file |

If a sentence could be true in our world *or* only in the scenario, label which.

## Workflow for a scenario

1. **Lock the premise** — Write `SCENARIO.md` + `assumptions.md` before stakeholder work.
2. **Encode deltas** — Quantitative before/after in JSON/CSV under `deltas/`.
3. **Calculate** — Run `tools/power_index.py` and scenario `calculations/` scripts; commit outputs.
4. **Seal the brief** — Stakeholders receive the same premise + deltas + rules; no secret side-lore.
5. **Roundtable** — Parallel national memos using `_templates/stakeholder-memo.md` and persona cards in `_shared/stakeholders/`.
6. **Synthesize** — Strength assessment, regional balance, foreign-policy matrix in `analysis/`.
7. **Derive content** — Scripts and shorts in `content/` pull *from* analysis only.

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
