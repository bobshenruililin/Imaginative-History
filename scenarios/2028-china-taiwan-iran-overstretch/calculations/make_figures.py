#!/usr/bin/env python3
"""Generate figures for 2028 China-Taiwan + Iran overstretch report."""

from __future__ import annotations

import json
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
DATA = json.loads((ROOT / "deltas" / "force_stress.json").read_text(encoding="utf-8"))
FIG = ROOT / "figures"
FIG.mkdir(parents=True, exist_ok=True)

# Warm paper aesthetic (not purple/cream AI cliché — parchment + ink + rust)
BG = "#f4efe6"
INK = "#1c1a16"
ACCENT = "#9a3412"
ACCENT2 = "#1e3a5f"
MUTED = "#6b6560"
GRID = "#d9d0c3"


def style(ax):
    ax.set_facecolor(BG)
    ax.figure.set_facecolor(BG)
    ax.tick_params(colors=INK)
    for spine in ax.spines.values():
        spine.set_color(MUTED)
    ax.xaxis.label.set_color(INK)
    ax.yaxis.label.set_color(INK)
    ax.title.set_color(INK)


def fig_commitment_compare():
    cases = DATA["comparative_cases"]
    labels = ["WestPac\ncommitment\n(D+7)", "Intervention\ncredibility", "Speed of aid\n(inverted days)"]
    taiwan_only = [
        cases["taiwan_only_2028"]["us_westpac_commitment_index_d7"],
        cases["taiwan_only_2028"]["intervention_credibility_index"],
        100 - cases["taiwan_only_2028"]["time_to_meaningful_aid_days"],
    ]
    dual = [
        cases["dual_theater_2028"]["us_westpac_commitment_index_d7"],
        cases["dual_theater_2028"]["intervention_credibility_index"],
        100 - min(cases["dual_theater_2028"]["time_to_meaningful_aid_days"], 100),
    ]
    x = np.arange(len(labels))
    w = 0.36
    fig, ax = plt.subplots(figsize=(8.2, 4.8))
    style(ax)
    ax.bar(x - w / 2, taiwan_only, w, label="Taiwan only (Iran quiet)", color=ACCENT2)
    ax.bar(x + w / 2, dual, w, label="Dual theater (this scenario)", color=ACCENT)
    ax.set_xticks(x)
    ax.set_xticklabels(labels)
    ax.set_ylim(0, 100)
    ax.set_ylabel("Index (0–100)")
    ax.set_title("US capacity to act on Taiwan: quiet Gulf vs active Iran war")
    ax.legend(frameon=False)
    ax.yaxis.grid(True, color=GRID, linestyle="--", linewidth=0.8)
    ax.set_axisbelow(True)
    fig.tight_layout()
    fig.savefig(FIG / "us_commitment_compare.png", dpi=180)
    fig.savefig(FIG / "us_commitment_compare.pdf")
    plt.close(fig)


def fig_stress_radar():
    iran = DATA["theaters"]["iran_gulf"]
    dual = DATA["us_dual_theater"]
    labels = [
        "Precision\nmunitions burn",
        "Interceptor\nburn",
        "Tanker/ISR\nstress",
        "Energy\nshock",
        "Political\nbandwidth",
        "Surge delay\n(scaled)",
    ]
    values = [
        iran["precision_munition_burn_index"],
        iran["interceptor_burn_index"],
        iran["tanker_isr_stress_index"],
        iran["energy_shock_index"],
        dual["political_bandwidth_stress"],
        min(dual["indo_pacific_surge_delay_days"] * 3, 100),
    ]
    angles = np.linspace(0, 2 * np.pi, len(labels), endpoint=False).tolist()
    values_c = values + values[:1]
    angles_c = angles + angles[:1]
    fig, ax = plt.subplots(figsize=(6.5, 6.5), subplot_kw=dict(polar=True))
    fig.set_facecolor(BG)
    ax.set_facecolor(BG)
    ax.plot(angles_c, values_c, color=ACCENT, linewidth=2)
    ax.fill(angles_c, values_c, color=ACCENT, alpha=0.25)
    ax.set_xticks(angles)
    ax.set_xticklabels(labels, color=INK, fontsize=9)
    ax.set_yticks([25, 50, 75, 100])
    ax.set_yticklabels(["25", "50", "75", "100"], color=MUTED, fontsize=8)
    ax.set_ylim(0, 100)
    ax.set_title("US stress at Taiwan D-Day\n(Iran war already active)", color=INK, pad=16)
    fig.tight_layout()
    fig.savefig(FIG / "us_stress_radar.png", dpi=180)
    fig.savefig(FIG / "us_stress_radar.pdf")
    plt.close(fig)


def fig_timeline():
    fig, ax = plt.subplots(figsize=(9.5, 3.6))
    style(ax)
    ax.set_xlim(-100, 100)
    ax.set_ylim(0, 3)
    ax.axhline(1.5, color=MUTED, linewidth=1.2)
    events = [
        (-90, "Iran crisis\nescalates", 2.2),
        (-56, "Major Gulf\ncombat ~8 wks", 0.7),
        (0, "D-Day:\nPLA opens\nTaiwan campaign", 2.2),
        (7, "Allied\ndecisions", 0.7),
        (21, "US delayed\nWestPac surge", 2.2),
        (30, "Lodgement /\nstalemate fork", 0.7),
        (90, "D+90\npolitical endgames", 2.2),
    ]
    for x, label, y in events:
        ax.plot([x], [1.5], "o", color=ACCENT if x >= 0 else ACCENT2, markersize=9)
        ax.annotate(
            label,
            xy=(x, 1.5),
            xytext=(x, y),
            ha="center",
            va="center",
            fontsize=8,
            color=INK,
            arrowprops=dict(arrowstyle="-", color=GRID),
        )
    ax.set_yticks([])
    ax.set_xlabel("Days relative to Taiwan D-Day")
    ax.set_title("Dual-theater clock (lab scenario)")
    for spine in ["left", "right", "top"]:
        ax.spines[spine].set_visible(False)
    fig.tight_layout()
    fig.savefig(FIG / "dual_theater_timeline.png", dpi=180)
    fig.savefig(FIG / "dual_theater_timeline.pdf")
    plt.close(fig)


def fig_pathways():
    paths = DATA["campaign_pathways"]
    labels = [
        "Contested\nlanding",
        "Blockade +\ncoerce",
        "Failed assault\n+ attrition",
        "Rapid\nfait accompli",
    ]
    weights = [
        paths["mainline_contested_landing"]["prob_weight_illustrative"],
        paths["blockade_plus_coerce"]["prob_weight_illustrative"],
        paths["failed_assault_attrition"]["prob_weight_illustrative"],
        paths["rapid_fait_accompli"]["prob_weight_illustrative"],
    ]
    colors = [ACCENT, ACCENT2, MUTED, "#7f1d1d"]
    fig, ax = plt.subplots(figsize=(7.5, 4.8))
    style(ax)
    ax.bar(labels, [w * 100 for w in weights], color=colors)
    ax.set_ylabel("Illustrative weight (%)")
    ax.set_ylim(0, 50)
    ax.set_title("Campaign pathway weights (not forecasts — lab priors)")
    ax.yaxis.grid(True, color=GRID, linestyle="--", linewidth=0.8)
    ax.set_axisbelow(True)
    fig.tight_layout()
    fig.savefig(FIG / "pathway_weights.png", dpi=180)
    fig.savefig(FIG / "pathway_weights.pdf")
    plt.close(fig)


def fig_attention_split():
    """Stacked feel: US attention contested between theaters."""
    fig, ax = plt.subplots(figsize=(7.2, 3.8))
    style(ax)
    stages = ["D−30\n(Iran only)", "D-Day", "D+7", "D+30"]
    iran = [70, 45, 40, 35]
    taiwan = [5, 40, 45, 50]
    other = [25, 15, 15, 15]
    x = np.arange(len(stages))
    ax.bar(x, iran, label="Iran / Gulf", color=ACCENT)
    ax.bar(x, taiwan, bottom=iran, label="Taiwan / WestPac", color=ACCENT2)
    ax.bar(x, other, bottom=np.array(iran) + np.array(taiwan), label="Other / domestic", color=MUTED)
    ax.set_xticks(x)
    ax.set_xticklabels(stages)
    ax.set_ylabel("Illustrative attention share (%)")
    ax.set_ylim(0, 100)
    ax.set_title("US strategic attention under dual crisis")
    ax.legend(frameon=False, ncol=3, loc="upper center", bbox_to_anchor=(0.5, -0.18))
    fig.tight_layout()
    fig.savefig(FIG / "attention_split.png", dpi=180, bbox_inches="tight")
    fig.savefig(FIG / "attention_split.pdf", bbox_inches="tight")
    plt.close(fig)


def main():
    fig_commitment_compare()
    fig_stress_radar()
    fig_timeline()
    fig_pathways()
    fig_attention_split()
    print(f"Wrote figures to {FIG}")


if __name__ == "__main__":
    main()
