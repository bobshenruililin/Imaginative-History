# Composite national power index (lab standard)

A transparent, **illustrative** scorecard for comparing national power stocks inside this lab. It is not a prediction engine and not identical to any single academic index (CINC, GFP, etc.).

## Domains and weights

| Code | Domain | Weight | What it proxies |
|---|---|---|---|
| `econ` | Economic mass | 0.22 | GDP (PPP or MER as labeled), fiscal capacity |
| `ind` | Industrial & shipbuilding | 0.18 | Manufacturing value-add, yards, dual-use base |
| `mil_conv` | Conventional military | 0.20 | Personnel, major platforms, sustainment |
| `mil_strat` | Strategic / nuclear & long-range | 0.12 | Nuclear forces, strategic missiles, SSBNs |
| `demo` | Demographic working-age mass | 0.10 | Working-age population scale |
| `tech` | STEM / R&D | 0.10 | R&D spend, STEM graduates, tech ecosystem |
| `geo` | Geographic strategic position | 0.08 | Chokepoints, depth, maritime posture *as situated* |

Weights sum to **1.00**.

## Scoring

1. Pick a **reference peak** for each domain (usually contemporary China in China-parity scenarios, or the global max in multi-polar comparisons).
2. Score each actor’s domain on **0–100** relative to that reference (`100` = reference level for that domain).
3. Composite:

\[
P = \sum_d w_d \cdot s_d
\]

4. Report both **composite** and **domain radar** — composites hide maritime vs continental differences.

## Geography rule

`geo` is scored for the **host geography**, not teleported. An archipelagic Indonesia with China-scale fleets scores differently on `geo` than continental China even if fleet tallies match.

## Nuclear / strategic rule

If the premise grants strategic parity, `mil_strat` may reach 100. Always state command-and-control and no-first-use / posture assumptions in `assumptions.md`.

## Interpretation bands (composite)

| Band | Rough meaning |
|---|---|
| 85–100 | Peer to reference great power on stocks |
| 70–84 | Near-peer; theater-shaping |
| 50–69 | Major regional power |
| 30–49 | Middle power |
| <30 | Limited power stocks |

## Implementation

See [`tools/power_index.py`](../../tools/power_index.py).
