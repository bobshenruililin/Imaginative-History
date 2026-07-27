# Imaginative History Lab

A reproducible **counterfactual studio** for hypothetical history scenarios: transparent assumptions, quantitative power deltas, multi-stakeholder simulations, visualizations, and content briefs ready for digital distribution.

This is not fanfiction with a spreadsheet. Every scenario states what is held constant, what is overwritten overnight, how power is measured, and how major capitals would rationally respond.

## Design principles

1. **Separate layers of truth** — Real baselines, counterfactual premises, and derived claims never mix without a visible seam.
2. **Operationalize “strong”** — Soft language becomes a concrete overnight overwrite of measurable stocks (GDP, industry, forces, demographics, tech base), with explicit caveats about what geography and history cannot teleport.
3. **Order of effects** — Capability shock → regional military balance → alliance politics → global system response.
4. **Stakeholder rooms** — Parallel national voices (MoFA / MoD / NSC) return structured memos under a sealed brief.
5. **Content is a derivation** — Video scripts and shorts pull from analysis; analysis never pulls from the script.

## Repository layout

```text
/
├── AGENTS.md                 # How agents work in this lab
├── _templates/               # Copy-paste spines for new scenarios
├── _shared/
│   ├── methodology/          # Power index + counterfactual rules
│   ├── baselines/            # Real-world reference snapshots (cited)
│   └── stakeholders/         # Reusable national persona cards
├── scenarios/
│   └── <YYYY-slug>/          # One folder per scenario dossier
└── tools/
    └── power_index.py        # Shared scoring utilities
```

## Scenario artifact contract

Every scenario folder should contain:

| Artifact | Role |
|---|---|
| `SCENARIO.md` | Hook, formal premise, out-of-scope list |
| `assumptions.md` | What teleports; what does not |
| `deltas/` | Before/after tables (JSON/CSV + notes) |
| `analysis/` | Expert synthesis |
| `stakeholders/` | Structured memos from key capitals |
| `calculations/` | Transparent math behind charts |
| `visualizations/` | Chart specs and generated figures |
| `content/` | Long-form scripts, shorts, thumbnail notes |

See [`_templates/scenario/`](_templates/scenario/) to start a new dossier.

## Flagship scenario

**[2026 Indonesia–China parity](scenarios/2026-indonesia-china-parity/)** — Overnight, Indonesia’s national power stocks are overwritten to match contemporary China’s on a defined scorecard, while geography, borders, neighbors, and treaty networks remain Indonesian.

## Quick start

```bash
# Score a scenario deltas file against the shared power index
python3 tools/power_index.py scenarios/2026-indonesia-china-parity/deltas/power_stocks.json

# Regenerate charts for the flagship scenario
python3 scenarios/2026-indonesia-china-parity/calculations/run_analysis.py
```

## Adding a new scenario

1. Copy `_templates/scenario/` into `scenarios/YYYY-descriptive-slug/`.
2. Fill `SCENARIO.md` and `assumptions.md` before any analysis.
3. Encode quantitative overwrites in `deltas/`.
4. Run calculations → stakeholder roundtable → synthesis → content briefs.
5. Keep baselines cited in `_shared/baselines/` when you introduce new reference data.
