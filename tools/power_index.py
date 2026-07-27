#!/usr/bin/env python3
"""Composite national power index for the Imaginative History Lab.

Reads a scenario or baseline JSON with actor domain scores (0-100) or raw
metrics, and prints/writes composite scores. See _shared/methodology/power-index.md.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path
from typing import Any

WEIGHTS: dict[str, float] = {
    "econ": 0.22,
    "ind": 0.18,
    "mil_conv": 0.20,
    "mil_strat": 0.12,
    "demo": 0.10,
    "tech": 0.10,
    "geo": 0.08,
}

DOMAIN_LABELS = {
    "econ": "Economic mass",
    "ind": "Industrial & shipbuilding",
    "mil_conv": "Conventional military",
    "mil_strat": "Strategic / nuclear",
    "demo": "Demographic mass",
    "tech": "STEM / R&D",
    "geo": "Geographic position",
}


def clamp(x: float, lo: float = 0.0, hi: float = 100.0) -> float:
    return max(lo, min(hi, x))


def score_from_ratio(value: float, reference: float, cap: float = 100.0) -> float:
    if reference <= 0:
        return 0.0
    return clamp(100.0 * (value / reference), 0.0, cap)


def domains_from_metrics(metrics: dict[str, Any], ref: dict[str, Any], geo_score: float) -> dict[str, float]:
    """Map raw metrics to 0-100 domain scores vs a reference metrics dict."""
    return {
        "econ": score_from_ratio(float(metrics["gdp_ppp_usd_tn"]), float(ref["gdp_ppp_usd_tn"])),
        "ind": clamp(
            0.6 * score_from_ratio(float(metrics["manufacturing_index"]), float(ref["manufacturing_index"]))
            + 0.4 * score_from_ratio(float(metrics["shipbuilding_index"]), float(ref["shipbuilding_index"]))
        ),
        "mil_conv": clamp(
            0.35 * score_from_ratio(float(metrics["active_personnel_k"]), float(ref["active_personnel_k"]))
            + 0.25 * score_from_ratio(float(metrics["major_surface_combatants"]), float(ref["major_surface_combatants"]))
            + 0.20 * score_from_ratio(float(metrics["attack_submarines"]), float(ref["attack_submarines"]))
            + 0.20 * score_from_ratio(float(metrics["combat_aircraft"]), float(ref["combat_aircraft"]))
        ),
        "mil_strat": clamp(
            0.55 * score_from_ratio(float(metrics.get("nuclear_warheads", 0)), max(float(ref.get("nuclear_warheads", 1)), 1.0))
            + 0.45 * score_from_ratio(float(metrics.get("ssbn", 0)), max(float(ref.get("ssbn", 1)), 1.0))
        ),
        "demo": score_from_ratio(float(metrics["working_age_m"]), float(ref["working_age_m"])),
        "tech": score_from_ratio(float(metrics["rd_index"]), float(ref["rd_index"])),
        "geo": clamp(float(geo_score)),
    }


def composite(domains: dict[str, float], readiness: float = 1.0) -> float:
    missing = [k for k in WEIGHTS if k not in domains]
    if missing:
        raise KeyError(f"Missing domains: {missing}")
    raw = sum(WEIGHTS[k] * float(domains[k]) for k in WEIGHTS)
    # Readiness haircut applies to military domains only in interpretation;
    # here we apply a mild overall haircut when readiness < 1 for teleported actors.
    if readiness < 1.0:
        mil_share = WEIGHTS["mil_conv"] + WEIGHTS["mil_strat"]
        adjusted = raw - (1.0 - readiness) * mil_share * (
            (float(domains["mil_conv"]) + float(domains["mil_strat"])) / 2.0
        )
        return round(clamp(adjusted), 2)
    return round(clamp(raw), 2)


def band(score: float) -> str:
    if score >= 85:
        return "peer_to_reference"
    if score >= 70:
        return "near_peer"
    if score >= 50:
        return "major_regional"
    if score >= 30:
        return "middle_power"
    return "limited"


def load_json(path: Path) -> dict[str, Any]:
    with path.open(encoding="utf-8") as f:
        return json.load(f)


def evaluate_payload(data: dict[str, Any]) -> dict[str, Any]:
    """Accept either pre-scored domains or metrics+reference structure."""
    results: dict[str, Any] = {"actors": {}, "weights": WEIGHTS}

    if "scores" in data:
        for actor_id, payload in data["scores"].items():
            domains = {k: float(payload["domains"][k]) for k in WEIGHTS}
            readiness = float(payload.get("readiness", 1.0))
            score = composite(domains, readiness=readiness)
            results["actors"][actor_id] = {
                "label": payload.get("label", actor_id),
                "domains": domains,
                "readiness": readiness,
                "composite": score,
                "band": band(score),
            }
        return results

    # metrics mode: data["actors"][id].metrics + data["reference_actor"] + geo_scores
    actors = data["actors"]
    ref_id = data.get("reference_actor", "china")
    ref_metrics = actors[ref_id]["metrics"]
    geo_scores = data.get("geo_scores", {})
    readiness_map = data.get("readiness", {})

    for actor_id, payload in actors.items():
        metrics = payload["metrics"]
        geo = float(geo_scores.get(actor_id, payload.get("geo_score", 50)))
        domains = domains_from_metrics(metrics, ref_metrics, geo)
        readiness = float(readiness_map.get(actor_id, payload.get("readiness", 1.0)))
        score = composite(domains, readiness=readiness)
        results["actors"][actor_id] = {
            "label": payload.get("label", actor_id),
            "domains": {k: round(v, 2) for k, v in domains.items()},
            "readiness": readiness,
            "composite": score,
            "band": band(score),
        }
    return results


def radar_svg(actors: dict[str, Any], out_path: Path, title: str = "Power index radar") -> None:
    """Write a simple multi-actor radar chart as SVG (no external deps)."""
    keys = list(WEIGHTS.keys())
    n = len(keys)
    width, height = 720, 560
    cx, cy = width // 2, height // 2 + 10
    radius = 180
    colors = ["#c45c26", "#1f4e79", "#2f6f4e", "#6b3fa0", "#b08900", "#333333"]

    def point(i: int, value: float) -> tuple[float, float]:
        angle = -math.pi / 2 + (2 * math.pi * i / n)
        r = radius * (value / 100.0)
        return cx + r * math.cos(angle), cy + r * math.sin(angle)

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#f7f3ec"/>',
        f'<text x="{cx}" y="36" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#1a1a1a">{title}</text>',
    ]

    for ring in (25, 50, 75, 100):
        pts = [point(i, ring) for i in range(n)]
        poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        parts.append(f'<polygon points="{poly}" fill="none" stroke="#cfc6b8" stroke-width="1"/>')

    for i, key in enumerate(keys):
        x, y = point(i, 100)
        lx, ly = point(i, 118)
        parts.append(f'<line x1="{cx}" y1="{cy}" x2="{x:.1f}" y2="{y:.1f}" stroke="#cfc6b8"/>')
        parts.append(
            f'<text x="{lx:.1f}" y="{ly:.1f}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="11" fill="#333">{DOMAIN_LABELS[key]}</text>'
        )

    for idx, (actor_id, payload) in enumerate(actors.items()):
        domains = payload["domains"]
        pts = [point(i, float(domains[k])) for i, k in enumerate(keys)]
        poly = " ".join(f"{x:.1f},{y:.1f}" for x, y in pts)
        color = colors[idx % len(colors)]
        parts.append(f'<polygon points="{poly}" fill="{color}" fill-opacity="0.18" stroke="{color}" stroke-width="2"/>')
        parts.append(
            f'<text x="24" y="{520 + idx * 0}" font-size="0"></text>'
        )

    # legend
    legend_y = height - 48
    x0 = 40
    for idx, (actor_id, payload) in enumerate(actors.items()):
        color = colors[idx % len(colors)]
        label = f"{payload.get('label', actor_id)} ({payload['composite']})"
        parts.append(f'<rect x="{x0}" y="{legend_y}" width="14" height="14" fill="{color}"/>')
        parts.append(
            f'<text x="{x0 + 22}" y="{legend_y + 12}" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="13" fill="#222">{label}</text>'
        )
        x0 += 20 + 8 * len(label)

    parts.append("</svg>")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(parts), encoding="utf-8")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Imaginative History Lab power index")
    parser.add_argument("input", type=Path, help="Path to scores or metrics JSON")
    parser.add_argument("-o", "--output", type=Path, help="Write results JSON here")
    parser.add_argument("--radar", type=Path, help="Optional SVG radar output path")
    parser.add_argument("--title", default="Power index radar", help="Radar chart title")
    args = parser.parse_args(argv)

    data = load_json(args.input)
    results = evaluate_payload(data)

    text = json.dumps(results, indent=2)
    print(text)

    if args.output:
        args.output.parent.mkdir(parents=True, exist_ok=True)
        args.output.write_text(text + "\n", encoding="utf-8")

    if args.radar:
        radar_svg(results["actors"], args.radar, title=args.title)

    return 0


if __name__ == "__main__":
    sys.exit(main())
