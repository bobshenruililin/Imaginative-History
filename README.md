# Imaginative History Lab

A reproducible **counterfactual studio** for hypothetical history scenarios: transparent assumptions, quantitative frames, stakeholder perspectives, visualizations, and — above all — a **singular readable report** per scenario (`REPORT.md` + optional `report.pdf`).

This is not fanfiction with a spreadsheet. Every scenario states what is held constant, what changes, how we measure stress or power, and how major capitals would rationally respond.

## How to read a scenario

**Start with `REPORT.md` (or `report.pdf`).** Everything else is an audit trail.

## Design principles

1. **Separate layers of truth** — Baselines, premises, and derived claims never mix without a visible seam.
2. **Operationalize the shock** — Soft language becomes concrete timing, stocks, or commitment constraints.
3. **Order of effects** — First → second → third order.
4. **Stakeholder rooms fold into the report** — Raw memos may exist; readers should not need them.
5. **One report to rule the dossier** — Multi-file support is fine; multi-file *reading* is not the product.

## Repository layout

```text
/
├── AGENTS.md
├── _templates/scenario/REPORT.md   # Primary template
├── _shared/                        # Methodology, baselines, personas
├── scenarios/<YYYY-slug>/
│   ├── REPORT.md                   # READ THIS
│   ├── report.tex / report.pdf     # Typeset edition
│   ├── SCENARIO.md                 # Short premise stub
│   ├── deltas/ figures/ ...        # Audit trail
└── tools/
```

## Scenarios

| Scenario | One-line | Read |
|---|---|---|
| **[2028 China–Taiwan + Iran overstretch](scenarios/2028-china-taiwan-iran-overstretch/)** | China invades Taiwan while the US is already at war with Iran | [`REPORT.md`](scenarios/2028-china-taiwan-iran-overstretch/REPORT.md) · [`report.pdf`](scenarios/2028-china-taiwan-iran-overstretch/report.pdf) |
| [2026 Indonesia–China parity](scenarios/2026-indonesia-china-parity/) | Overnight Indonesia matches China-scale power stocks | Multi-file dossier (legacy format) |

## Quick start — 2028 dual theater

```bash
# Regenerate figures
python3 scenarios/2028-china-taiwan-iran-overstretch/calculations/make_figures.py

# Build PDF (run twice for TOC)
cd scenarios/2028-china-taiwan-iran-overstretch
pdflatex -interaction=nonstopmode report.tex
pdflatex -interaction=nonstopmode report.tex
```

## Adding a new scenario

1. Copy `_templates/scenario/` into `scenarios/YYYY-descriptive-slug/`.
2. Lock premise in `SCENARIO.md` / `assumptions.md`.
3. Encode numbers in `deltas/`; generate `figures/`.
4. Write **`REPORT.md`** as the singular synthesis (stakeholder views condensed inside).
5. Typeset with `report.tex` → `report.pdf`.
