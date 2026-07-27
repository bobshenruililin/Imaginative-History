# Quantitative deltas — Indonesia → China parity

**Layer:** premise (after) vs baseline (before)  
**Source file:** [`power_stocks.json`](power_stocks.json)  
**Reference:** China ~2024–2025 lab stocks

## Headline overwrites

| Metric | Indonesia before | Indonesia after | China (ref) |
|---|---:|---:|---:|
| GDP nominal (US$ tn) | 1.4 | 18.0 | 18.0 |
| GDP PPP (US$ tn) | 4.4 | 35.0 | 35.0 |
| Working-age population (m) | 185 | 980 | 980 |
| Manufacturing index | 12 | 100 | 100 |
| Shipbuilding index | 8 | 100 | 100 |
| R&D index | 6 | 100 | 100 |
| Active personnel (k) | 400 | 2000 | 2000 |
| Major surface combatants | 12 | 90 | 90 |
| Attack submarines | 4 | 60 | 60 |
| SSBNs | 0 | 12 | 12 |
| Combat aircraft | 110 | 3000 | 3000 |
| Nuclear warheads | 0 | 500 | 500 |
| Defense budget (US$ bn) | 10 | 300 | 300 |

## Non-teleported adjustments

| Field | Value | Rationale |
|---|---|---|
| `geo` Indonesia before | 72 | Archipelagic chokepoint relevance, limited continental depth |
| `geo` Indonesia after | 78 | Same geography + ability to *use* fleets at chokepoints raises strategic weight slightly |
| `geo` China | 88 | Continental depth + East Asian industrial core geography |
| `readiness` Indonesia after | 0.75 | Default teleport haircut (first 90 days) |

## Interpretation seed

Stocks match China; **position does not**. A China-scale navy based in the Malay Archipelago is a different strategic animal than the PLAN opposite Taiwan and the First Island Chain — more immediately entangled with Malacca politics, Australia’s near north, and Indian Ocean approaches.
