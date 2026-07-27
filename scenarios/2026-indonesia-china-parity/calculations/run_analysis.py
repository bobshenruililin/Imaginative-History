#!/usr/bin/env python3
"""Run power-index scoring and emit charts for 2026-indonesia-china-parity."""

from __future__ import annotations

import csv
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(ROOT / "tools"))

from power_index import evaluate_payload, load_json, radar_svg  # noqa: E402

SCENARIO = Path(__file__).resolve().parents[1]
DELTAS = SCENARIO / "deltas" / "power_stocks.json"
OUT_DIR = Path(__file__).resolve().parent / "outputs"
VIZ_DIR = SCENARIO / "visualizations"


def bar_svg(actors: dict, out_path: Path, title: str) -> None:
    width, height = 720, 420
    margin_l, margin_r, margin_t, margin_b = 200, 40, 60, 50
    chart_w = width - margin_l - margin_r
    chart_h = height - margin_t - margin_b
    items = list(actors.items())
    n = len(items)
    bar_h = chart_h / max(n, 1) * 0.65
    gap = chart_h / max(n, 1)
    colors = {
        "china": "#c45c26",
        "indonesia_before": "#8a8a8a",
        "indonesia_after": "#1f4e79",
        "united_states": "#2f6f4e",
    }

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#f7f3ec"/>',
        f'<text x="{width/2}" y="36" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#1a1a1a">{title}</text>',
        f'<line x1="{margin_l}" y1="{margin_t}" x2="{margin_l}" y2="{height-margin_b}" stroke="#333"/>',
        f'<line x1="{margin_l}" y1="{height-margin_b}" x2="{width-margin_r}" y2="{height-margin_b}" stroke="#333"/>',
    ]

    for tick in (0, 25, 50, 75, 100):
        x = margin_l + chart_w * (tick / 100)
        parts.append(f'<line x1="{x}" y1="{margin_t}" x2="{x}" y2="{height-margin_b}" stroke="#ddd"/>')
        parts.append(
            f'<text x="{x}" y="{height-margin_b+18}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="11" fill="#555">{tick}</text>'
        )

    for i, (actor_id, payload) in enumerate(items):
        y = margin_t + gap * i + (gap - bar_h) / 2
        w = chart_w * (float(payload["composite"]) / 100.0)
        color = colors.get(actor_id, "#444")
        parts.append(f'<rect x="{margin_l}" y="{y}" width="{w}" height="{bar_h}" fill="{color}"/>')
        parts.append(
            f'<text x="{margin_l-12}" y="{y + bar_h*0.72}" text-anchor="end" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="13" fill="#222">{payload["label"]}</text>'
        )
        parts.append(
            f'<text x="{margin_l + w + 8}" y="{y + bar_h*0.72}" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="13" fill="#222">{payload["composite"]}</text>'
        )

    parts.append("</svg>")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text("\n".join(parts), encoding="utf-8")


def force_ratio_svg(data: dict, out_path: Path) -> None:
    """Simple grouped comparison of selected military metrics before/after vs China."""
    metrics = [
        ("major_surface_combatants", "Surface combatants"),
        ("attack_submarines", "Attack subs"),
        ("combat_aircraft", "Combat aircraft /10"),
        ("nuclear_warheads", "Nuclear warheads /5"),
    ]
    scale = {
        "combat_aircraft": 10,
        "nuclear_warheads": 5,
    }
    before = data["actors"]["indonesia_before"]["metrics"]
    after = data["actors"]["indonesia_after"]["metrics"]
    china = data["actors"]["china"]["metrics"]

    width, height = 760, 440
    margin_l, margin_b, margin_t = 70, 70, 60
    group_w = (width - margin_l - 40) / len(metrics)
    bar_w = group_w / 4.2
    max_val = 100

    parts = [
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{width}" height="{height}" viewBox="0 0 {width} {height}">',
        '<rect width="100%" height="100%" fill="#f7f3ec"/>',
        f'<text x="{width/2}" y="36" text-anchor="middle" font-family="Georgia, serif" font-size="20" fill="#1a1a1a">Force stocks (scaled units)</text>',
    ]

    series = [
        ("ID before", before, "#8a8a8a"),
        ("ID after", after, "#1f4e79"),
        ("China", china, "#c45c26"),
    ]

    chart_h = height - margin_t - margin_b
    for i, (key, label) in enumerate(metrics):
        x0 = margin_l + i * group_w
        parts.append(
            f'<text x="{x0 + group_w/2}" y="{height-28}" text-anchor="middle" font-family="Helvetica, Arial, sans-serif" '
            f'font-size="12" fill="#333">{label}</text>'
        )
        for j, (s_label, metrics_dict, color) in enumerate(series):
            raw = float(metrics_dict[key]) / float(scale.get(key, 1))
            h = chart_h * min(raw / max_val, 1.0)
            x = x0 + (j + 0.6) * bar_w
            y = margin_t + chart_h - h
            parts.append(f'<rect x="{x}" y="{y}" width="{bar_w}" height="{h}" fill="{color}"/>')

    # legend
    lx = margin_l
    for label, _, color in series:
        parts.append(f'<rect x="{lx}" y="{height-52}" width="12" height="12" fill="{color}"/>')
        parts.append(
            f'<text x="{lx+18}" y="{height-41}" font-family="Helvetica, Arial, sans-serif" font-size="12">{label}</text>'
        )
        lx += 110

    parts.append("</svg>")
    out_path.write_text("\n".join(parts), encoding="utf-8")


def write_csv(results: dict, path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    domains = list(next(iter(results["actors"].values()))["domains"].keys())
    with path.open("w", encoding="utf-8", newline="") as f:
        writer = csv.writer(f)
        writer.writerow(["actor", "label", "composite", "band", "readiness", *domains])
        for actor_id, payload in results["actors"].items():
            writer.writerow(
                [
                    actor_id,
                    payload["label"],
                    payload["composite"],
                    payload["band"],
                    payload["readiness"],
                    *[payload["domains"][d] for d in domains],
                ]
            )


def main() -> int:
    data = load_json(DELTAS)
    # evaluate_payload expects geo_scores keyed by actor id — already present
    results = evaluate_payload(data)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    VIZ_DIR.mkdir(parents=True, exist_ok=True)

    out_json = OUT_DIR / "power_index_results.json"
    out_json.write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
    write_csv(results, OUT_DIR / "power_index_results.csv")

    radar_svg(
        results["actors"],
        VIZ_DIR / "power_radar.svg",
        title="Indonesia–China parity: power radar",
    )
    bar_svg(results["actors"], VIZ_DIR / "composite_bars.svg", title="Composite power index")
    force_ratio_svg(data, VIZ_DIR / "force_stocks.svg")

    summary = OUT_DIR / "summary.md"
    lines = [
        "# Calculation summary — 2026-indonesia-china-parity",
        "",
        "Generated by `run_analysis.py`. Composites use lab weights; Indonesia-after applies readiness 0.75.",
        "",
        "| Actor | Composite | Band | Readiness |",
        "|---|---:|---|---:|",
    ]
    for actor_id, payload in results["actors"].items():
        lines.append(
            f"| {payload['label']} | {payload['composite']} | {payload['band']} | {payload['readiness']} |"
        )
    lines.append("")
    lines.append("See `visualizations/` for radar, bar, and force-stock charts.")
    lines.append("")
    summary.write_text("\n".join(lines), encoding="utf-8")

    print(summary.read_text(encoding="utf-8"))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
