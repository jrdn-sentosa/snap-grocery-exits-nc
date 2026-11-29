"""D6 report figures, drawn from the SAVED predictions of the one test run. No model is loaded, nothing is scored or re-fitted.

    uv run python src/model/13_test_figures.py

Reads : data/processed/test_predictions.parquet   (written once by 12_test_evaluation.py; local only)
        data/processed/val_predictions.parquet    (01_evaluate.py; only to count validation rows and exits)
        docs/test_results.csv, docs/model_results.csv
Writes: figures/test/*.png and figures/test/data/*.csv (the numbers behind each figure)

The top-50 flags are not stored in the predictions file, so they are re-derived with the evaluation's own functions (same rows,
same seed). Before anything is drawn, the script checks that PR-AUC, Brier score and the flag counts equal docs/test_results.csv
and that the group counts equal those printed in docs/test_results.md; it stops if any differ.
"""

import importlib.util
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402
from matplotlib import font_manager  # noqa: E402
from matplotlib.ticker import FuncFormatter  # noqa: E402
from sklearn.metrics import average_precision_score, brier_score_loss, precision_recall_curve  # noqa: E402

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common_model import DOCS, FIGURES, LABELS, PROCESSED  # noqa: E402


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, HERE / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


te = _load("te", "12_test_evaluation.py")     # for_label (flags), MODEL/BASE; importing it runs nothing
fv, cal = te.fv, te.cal                       # majority(), bins()
MODEL, BASE = te.MODEL, te.BASE

OUT = FIGURES / "test"
# same light-mode palette as src/eda/plots.py (validated): blue = frozen model, orange = store-type baseline
SURFACE, INK, INK2, MUTED, GRID, AXIS = "#fcfcfb", "#0b0b0b", "#52514e", "#898781", "#e1e0d9", "#c3c2b7"
BLUE, ORANGE = "#2a78d6", "#eb6834"
TIER_BLUES = ("#9ec5f4", "#5598e7", "#1c5cab")     # one hue, light to dark: the tiers are ordered
FONT = "Segoe UI" if "Segoe UI" in {f.name for f in font_manager.fontManager.ttflist} else "DejaVu Sans"
PCT = FuncFormatter(lambda v, _: f"{v:.0%}")
TITLE = {"exit_12m": "exit_12m (primary)", "exit_12m_strict": "exit_12m_strict (no batch exits)"}
SOURCE = "Test cohorts 2022-2024; saved predictions of the one evaluation run (docs/test_results.md)."
WIDTH = 6.5     # inches: the text width of a report page, so fonts print at the size set here


def style() -> None:
    plt.rcParams.update({
        "font.family": FONT, "font.size": 9, "text.color": INK, "axes.labelcolor": INK2, "axes.titlesize": 9.5,
        "axes.titleweight": "bold", "axes.titlelocation": "left", "axes.edgecolor": AXIS, "axes.linewidth": 0.8,
        "axes.facecolor": SURFACE, "figure.facecolor": SURFACE, "xtick.color": MUTED, "ytick.color": MUTED,
        "xtick.labelcolor": INK2, "ytick.labelcolor": INK2, "axes.spines.top": False, "axes.spines.right": False,
        "axes.spines.left": False, "legend.frameon": False, "legend.fontsize": 8.5, "savefig.facecolor": SURFACE,
    })


def hgrid(ax) -> None:
    ax.set_axisbelow(True)
    ax.yaxis.grid(True, color=GRID, linewidth=0.8)
    ax.tick_params(axis="y", length=0)


def save(fig, name: str, table: pd.DataFrame, note: str = "") -> None:
    fig.text(0.01, 0.005, (note + "\n" if note else "") + SOURCE, fontsize=7.5, color=INK2, va="bottom", ha="left")
    fig.savefig(OUT / f"{name}.png", dpi=220)
    plt.close(fig)
    table.to_csv(OUT / "data" / f"{name}.csv", index=False)
    print(f"figures/test/{name}.png")


def layout(fig, note_lines: int, top: float = 1.0) -> None:
    fig.tight_layout(rect=(0, 0.045 + 0.027 * note_lines * (3.4 / fig.get_figheight()), 1, top), w_pad=2.0, h_pad=1.6)


# ---------------------------------------------------------------- load and check
def load() -> dict:
    scored = pd.read_parquet(PROCESSED / "test_predictions.parquet")
    published = pd.read_csv(DOCS / "test_results.csv").set_index(["label", "model"])
    frames = {label: te.for_label(scored, label) for label in LABELS}
    for label, d in frames.items():
        y = d[label].astype(bool)
        for col in (MODEL, BASE):
            r = published.loc[(label, te.NAMES[col])]
            got = (len(d), int(y.sum()), int((y & d[f"top50_{col}"]).sum()), int((y & d[f"meck_{col}"]).sum()))
            want = tuple(int(r[k]) for k in ("store_years", "exits", "top50_exits", "meck_exits"))
            assert got == want, f"{label} {col}: counts {got} differ from docs/test_results.csv {want}"
            assert abs(average_precision_score(y, d[col]) - r["pr_auc"]) < 1e-12, f"{label} {col}: PR-AUC differs"
            assert abs(brier_score_loss(y, d[col]) - r["brier"]) < 1e-12, f"{label} {col}: Brier score differs"
    # group counts as printed in docs/test_results.md (exit_12m)
    d = frames["exit_12m"]
    y, g = d["exit_12m"].astype(bool), fv.majority(d)
    for name, col, flagged_wrong, nonexits in (("Black", MODEL, 34, 726), ("White", MODEL, 55, 3974), ("Black", BASE, 22, 726), ("White", BASE, 69, 3974)):
        i = g == name
        assert (int((i & ~y & d[f"top50_{col}"]).sum()), int((i & ~y).sum())) == (flagged_wrong, nonexits), (name, col)
    print("saved predictions reproduce the published counts, PR-AUC and Brier scores")
    return frames


# ---------------------------------------------------------------- figures
def pr_curves(frames: dict) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(WIDTH, 3.5), sharey=True)
    rows = []
    for ax, label in zip(axes, LABELS):
        d = frames[label]
        y = d[label]
        for col, color, dash in ((MODEL, BLUE, "-"), (BASE, ORANGE, (0, (4, 2)))):
            p, r, _ = precision_recall_curve(y, d[col])
            p, r = p[:-1], r[:-1]     # drop sklearn's added end point (recall 0, precision 1): no store is flagged there
            ap = average_precision_score(y, d[col])
            ax.plot(r, p, color=color, lw=1.8, ls=dash, drawstyle="steps-post", label=f"{'Model' if col == MODEL else 'Baseline'}  {ap:.3f}")
            rows += [{"label": label, "series": te.NAMES[col], "recall": a, "precision": b} for a, b in zip(r, p)]
        rate = y.mean()
        ax.axhline(rate, color=MUTED, lw=1, ls=":", label=f"Exit rate  {rate:.1%}")
        ax.set_title(f"{TITLE[label]}\n{len(d):,} store-years, {int(y.sum())} exits")
        ax.set_xlabel("Recall (share of exits found)")
        ax.set_xlim(0, 1)
        ax.set_ylim(0, 0.3)
        ax.xaxis.set_major_formatter(PCT)
        ax.yaxis.set_major_formatter(PCT)
        hgrid(ax)
        ax.legend(title="PR-AUC", title_fontsize=8.5, loc="upper right")
    axes[0].set_ylabel("Precision (share of flagged that exit)")
    clipped = max(precision_recall_curve(frames[lab][lab], frames[lab][c])[0][:-1].max() for lab in LABELS for c in (MODEL, BASE))
    note = f"Precision axis stops at 30%; the few points above it (up to {clipped:.0%}, at the smallest recall) are cut off." if clipped > 0.3 else ""
    layout(fig, 1 if note else 0)
    save(fig, "pr_curves", pd.DataFrame(rows), note)


def tier_rates(frames: dict) -> None:
    fig, axes = plt.subplots(1, 2, figsize=(WIDTH, 3.2), sharey=True)
    rows = []
    for ax, label in zip(axes, LABELS):
        d = frames[label]
        stats = [(t, int(d.loc[d["tier"] == t, label].sum()), int((d["tier"] == t).sum())) for t in te.TIERS]
        rates = [k / n for _, k, n in stats]
        ax.bar(range(3), rates, width=0.62, color=TIER_BLUES)
        for i, (t, k, n) in enumerate(stats):
            ax.text(i, rates[i] + 0.002, f"{rates[i]:.1%}\n{k} / {n:,}", ha="center", va="bottom", fontsize=8.5)
            rows.append({"label": label, "tier": t, "exits": k, "store_years": n, "exit_rate": rates[i]})
        ax.axhline(d[label].mean(), color=MUTED, lw=1, ls=":")
        ax.text(-0.42, d[label].mean() + 0.0015, f"all stores {d[label].mean():.1%}", fontsize=7.5, color=INK2)
        ax.set_xticks(range(3), ["Low\nunder 2.1%", "Medium\n2.1% to <8.4%", "High\n8.4% or more"])
        ax.set_title(TITLE[label])
        ax.set_ylim(0, 0.14)
        ax.yaxis.set_major_formatter(PCT)
        hgrid(ax)
    axes[0].set_ylabel("Observed exit rate")
    layout(fig, 1)
    save(fig, "tier_rates", pd.DataFrame(rows), "Bar labels: rate, then exits / store-years. Tier cutoffs were fixed on 2019-2021.")


def calibration(frames: dict) -> None:
    fig, axes = plt.subplots(2, 1, figsize=(WIDTH, 5.8), sharex=True)
    rows = []
    for ax, label in zip(axes, LABELS):
        d = frames[label]
        y, p = d[label].to_numpy(), d[MODEL].to_numpy()
        b = cal.bins(p, y)
        x = np.arange(1, len(b) + 1)
        ax.bar(x, b["observed"], width=0.62, color=BLUE, label="Observed exit rate")
        ax.plot(x, b["mean_pred"], color=INK, lw=1.2, marker="o", ms=5, mec=SURFACE, mew=1.2, label="Mean predicted")
        for i, r in b.iterrows():
            k = int(round(r["observed"] * r["n"]))
            ax.text(i + 0.82, max(r["observed"], r["mean_pred"]) + 0.005, f"{k}/{int(r['n'])}", ha="center", va="bottom", fontsize=8)
            rows.append({"label": label, "decile": i + 1, "store_years": int(r["n"]), "exits": k, "mean_predicted": r["mean_pred"], "observed": r["observed"]})
        slope, _ = cal.slope_intercept(p, y)
        ax.set_title(f"{TITLE[label]}: predicted {p.mean():.2%} vs observed {y.mean():.2%} overall; slope {slope:.2f}")
        ax.set_ylim(0, 0.18)
        ax.set_yticks(np.arange(0, 0.19, 0.03))
        ax.yaxis.set_major_formatter(PCT)
        ax.set_ylabel("Exit rate")
        hgrid(ax)
    axes[0].legend(loc="upper left")
    axes[1].set_xticks(range(1, 11))
    axes[1].set_xlabel("Decile of predicted probability (1 = lowest)")
    layout(fig, 2)
    save(fig, "calibration_deciles", pd.DataFrame(rows),
         "Numbers above bars: exits / store-years. The model predicts exit_12m, so on the strict label\nits probabilities refer to a broader outcome. Nothing was recalibrated.")


def bias_tracts(frames: dict) -> None:
    fig, axes = plt.subplots(2, 2, figsize=(WIDTH, 5.4), sharey="col")
    rows = []
    for r, label in enumerate(LABELS):
        d = frames[label]
        y, g = d[label].astype(bool), fv.majority(d)
        for c, (metric, title) in enumerate((("fpr", "False-positive rate"), ("precision", "Precision"))):
            ax = axes[r, c]
            for j, (col, color, name) in enumerate(((MODEL, BLUE, "Model"), (BASE, ORANGE, "Baseline"))):
                for i, group in enumerate(("Black", "White")):
                    s, f = g == group, d[f"top50_{col}"]
                    k, n = (int((s & f & ~y).sum()), int((s & ~y).sum())) if metric == "fpr" else (int((s & f & y).sum()), int((s & f).sum()))
                    x = i + (j - 0.5) * 0.4
                    ax.bar(x, k / n, width=0.37, color=color, label=name if i == 0 else None)
                    ax.text(x, k / n, f"{k / n:.1%}\n{k}/{n:,}", ha="center", va="bottom", fontsize=7.8)
                    rows.append({"label": label, "metric": metric, "tract_majority": group, "series": name, "numerator": k, "denominator": n, "value": k / n})
            ax.set_xticks([0, 1], ["Majority Black", "Majority White"])
            ax.set_title(f"{title}\n{'exit_12m' if label == 'exit_12m' else 'strict label'}")
            ax.set_ylim(0, 0.075 if metric == "fpr" else 0.26)
            ax.yaxis.set_major_formatter(PCT)
            hgrid(ax)
    axes[0, 0].legend(loc="upper right")
    layout(fig, 2)
    save(fig, "bias_tract_majority", pd.DataFrame(rows),
         "Flag = top 50 statewide per year. False-positive rate = flagged non-exits / non-exits; precision =\nexits caught / flags. Counts are small. Other, Hispanic-majority and missing tracts are not shown.")


def bias_independent(frames: dict) -> None:
    label = "exit_12m"
    d = frames[label]
    y = d[label].astype(bool)
    small = d["store_type"].astype(str) == "Small Grocery Store"
    size = pd.to_numeric(d["chain_size"], errors="coerce").astype(float)
    cells = [("Small grocery, independent", small & (size == 1)), ("Small grocery, 2+ same name", small & (size >= 2)),
             ("Other types, independent", ~small & (size == 1)), ("Other types, 2+ same name", ~small & (size >= 2))]
    series = [("Share of store-years", pd.Series(True, index=d.index), "#c3c2b7"), ("Share of exits", y, "#52514e"),
              ("Share of model flags", d[f"top50_{MODEL}"], BLUE), ("Share of baseline flags", d[f"top50_{BASE}"], ORANGE)]
    fig, ax = plt.subplots(figsize=(WIDTH, 5.0))
    rows, h = [], 0.2
    for j, (name, mask, color) in enumerate(series):
        total = int(mask.sum())
        for i, (cell, s) in enumerate(cells):
            k = int((s & mask).sum())
            pos = i + (j - 1.5) * h
            ax.barh(pos, k / total, height=h * 0.9, color=color, label=name if i == 0 else None)
            ax.text(k / total + 0.008, pos, f"{k / total:.1%}  ({k:,}/{total:,})", va="center", fontsize=7.8)
            rows.append({"group": cell, "series": name, "count": k, "total": total, "share": k / total})
    ax.set_yticks(range(len(cells)), [c for c, _ in cells])
    ax.invert_yaxis()
    ax.set_xlim(0, 1.2)
    ax.set_xticks([0, 0.25, 0.5, 0.75, 1.0])
    ax.xaxis.set_major_formatter(PCT)
    ax.xaxis.grid(True, color=GRID, linewidth=0.8)
    ax.set_axisbelow(True)
    ax.tick_params(axis="y", length=0)
    ax.spines["bottom"].set_visible(False)
    ax.set_title("Where the top-50 flags fall, exit_12m", loc="left")
    ax.legend(loc="lower right")
    missing = size.isna()
    first = cells[0][1]
    fpr = int((first & d[f"top50_{MODEL}"] & ~y).sum()), int((first & ~y).sum())
    layout(fig, 3)
    save(fig, "bias_small_independent", pd.DataFrame(rows),
         f"Independent = no other NC SNAP retailer with the same name on Jan 1. Not shown: chain size missing\n({int(missing.sum())} store-years, {int((missing & y).sum())} exits, {int((missing & d[f'top50_{BASE}']).sum())} baseline flag). "
         f"Model false-positive rate for small independents: {fpr[0] / fpr[1]:.1%} ({fpr[0]}/{fpr[1]}).")


def validation_vs_test() -> None:
    val = pd.read_csv(DOCS / "model_results.csv").set_index(["label", "model"])
    test = pd.read_csv(DOCS / "test_results.csv").set_index(["label", "model"])
    vp = pd.read_parquet(PROCESSED / "val_predictions.parquet", columns=["label_name", "y"])
    fig, axes = plt.subplots(1, 2, figsize=(WIDTH, 3.9), sharey=True)
    rows = []
    for ax, label in zip(axes, LABELS):
        n_val, k_val = int((vp["label_name"] == label).sum()), int(vp.loc[vp["label_name"] == label, "y"].sum())
        n_test, k_test = int(test.loc[(label, te.NAMES[MODEL]), "store_years"]), int(test.loc[(label, te.NAMES[MODEL]), "exits"])
        for j, (name, color, marker) in enumerate((("Model", BLUE, "o"), ("Baseline", ORANGE, "D"))):
            v = val.loc[(label, "Gradient-boosted trees" if name == "Model" else "Store-type baseline")]
            t = test.loc[(label, te.NAMES[MODEL if name == "Model" else BASE])]
            for i, (period, ap, lo, hi) in enumerate((("Validation", v["val_pr_auc"], v["val_pr_auc_lo"], v["val_pr_auc_hi"]),
                                                      ("Test", t["pr_auc"], t["pr_auc_lo"], t["pr_auc_hi"]))):
                x = i + (j - 0.5) * 0.34
                ax.errorbar(x, ap, yerr=[[ap - lo], [hi - ap]], fmt=marker, color=color, ms=6.5, capsize=3, lw=1.3, label=name if i == 0 else None)
                ax.text(x + 0.05, ap, f"{ap:.3f}", va="center", fontsize=8.5)
                rows.append({"label": label, "period": period, "series": name, "pr_auc": ap, "lo": lo, "hi": hi,
                             "store_years": n_val if i == 0 else n_test, "exits": k_val if i == 0 else k_test})
        ax.set_xticks([0, 1], [f"Validation\n2019-2021\n{k_val} exits / {n_val:,}\n({k_val / n_val:.2%})",
                               f"Test\n2022-2024\n{k_test} exits / {n_test:,}\n({k_test / n_test:.2%})"])
        ax.set_xlim(-0.5, 1.6)
        ax.set_ylim(0, 0.21)
        ax.set_title(TITLE[label])
        hgrid(ax)
    axes[0].set_ylabel("PR-AUC (95% interval)")
    axes[0].legend(loc="upper right")
    layout(fig, 2)
    fig.text(0.01, 0.005, "Not like for like: validation scores a model fit on 2012-2018, test the final model fit on 2012-2021, and the exit\n"
             "rate (the PR-AUC of a random ranking) differs. Sources: docs/model_results.csv, docs/test_results.csv.", fontsize=7.5, color=INK2, va="bottom")
    fig.savefig(OUT / "validation_vs_test_prauc.png", dpi=220)
    plt.close(fig)
    pd.DataFrame(rows).to_csv(OUT / "data" / "validation_vs_test_prauc.csv", index=False)
    print("figures/test/validation_vs_test_prauc.png")


def main() -> None:
    style()
    (OUT / "data").mkdir(parents=True, exist_ok=True)
    frames = load()
    pr_curves(frames)
    tier_rates(frames)
    calibration(frames)
    bias_tracts(frames)
    bias_independent(frames)
    validation_vs_test()


if __name__ == "__main__":
    main()
