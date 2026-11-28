"""D6: the ONE evaluation of the frozen model on the reserved test cohorts 2022-2024. Definitions: docs/test_evaluation_plan.md.

    uv run --group api python src/model/12_test_evaluation.py --dry-run <folder>   # code check on validation rows; test file not read
    uv run --group api python src/model/12_test_evaluation.py                      # the real run, once

Frozen model models/pipeline.joblib (trained 2012-2021) and the store-type historical-rate baseline (rates from 2012-2021), scored on
the same test store-years, for exit_12m (primary) and exit_12m_strict. Nothing is fitted, tuned or chosen on test rows.
The real run refuses to start if docs/test_results.md exists, if the model or data files differ from the hashes in the plan, or if
this script or the plan has uncommitted changes; it logs the read in docs/test_reservation_log.md before opening the test file.
Writes docs/test_results.md, docs/test_results.csv and data/processed/test_predictions.parquet (gitignored).
"""

import argparse
import hashlib
import importlib.util
import subprocess
import sys
from datetime import date
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.metrics import average_precision_score, brier_score_loss, roc_auc_score

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from common_model import DOCS, LABELS, PROCESSED, ROOT, TOP_K_MECK, TOP_K_STATE, TRAINVAL, top_k_flags  # noqa: E402
from serving import BUNDLE_FILE, MODELS, Bundle  # noqa: E402
from store_prep import FEATURES, INPUT_COLUMNS  # noqa: E402


def _load(name: str, file: str):
    spec = importlib.util.spec_from_file_location(name, HERE / file)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


ev = _load("ev", "01_evaluate.py")             # StoreTypeRate, bootstrap: the validation code itself
fv = _load("fv", "04_fairness_variant.py")     # majority(): tract majority race/ethnicity
cal = _load("cal", "05_calibration.py")        # slope_intercept, bins

TEST = PROCESSED / "store_year_test.parquet"
PLAN = DOCS / "test_evaluation_plan.md"
LOG = DOCS / "test_reservation_log.md"
OUT_MD, OUT_CSV = DOCS / "test_results.md", DOCS / "test_results.csv"
HASHES = {
    MODELS / BUNDLE_FILE: "c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983",
    TEST: "6d816dce4b33e38593864499f28f2b8b658f8a231265956c7cba844855c7dba8",
    TRAINVAL: "1b4ce96e100faaeb1f3fc6b299d96e87aab7a8006fa3ca1a106054a61ac846dd",
}
BASE_YEARS = range(2012, 2022)
MODEL, BASE = "p_model", "p_baseline"
NAMES = {MODEL: "Frozen model (trees)", BASE: "Store-type baseline"}
TIERS = ("low", "medium", "high")


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def git(*args: str) -> str:
    return subprocess.run(["git", *args], cwd=ROOT, capture_output=True, text=True, check=True).stdout.strip()


# ---------------------------------------------------------------- small formatting helpers
def table(header: list[str], rows: list[list]) -> list[str]:
    return ["| " + " | ".join(header) + " |", "|" + "---|" * len(header)] + ["| " + " | ".join(str(c) for c in r) + " |" for r in rows] + [""]


def pct(num, den, digits=1) -> str:
    return "-" if den == 0 else f"{num / den:.{digits}%}"


def frac(num, den, digits=1) -> str:
    return f"{pct(num, den, digits)} ({int(num)}/{int(den)})"


# ---------------------------------------------------------------- scoring
def score(rows: pd.DataFrame, bundle: Bundle, history: pd.DataFrame) -> tuple[pd.DataFrame, dict]:
    X = rows[list(INPUT_COLUMNS)].copy()
    for c in FEATURES:
        X[c] = X[c].astype("category") if c == "store_type" else pd.to_numeric(X[c], errors="coerce").astype(float)
    out = rows.copy()
    out[MODEL] = bundle.pipeline.predict_proba(X)[:, 1]
    out["tier"] = bundle.tier(out[MODEL])
    rates = {}
    for label in LABELS:
        h = history[history[label].notna()]
        m = ev.StoreTypeRate().fit(h, h[label].astype(int))
        out[f"{BASE}_{label}"] = m.predict_proba(out)[:, 1]
        rates[label] = {"rates": m.rates_, "overall": m.overall_, "n": h.groupby("store_type").size(),
                        "exits": h.groupby("store_type")[label].sum().astype(int)}
    return out, rates


def for_label(scored: pd.DataFrame, label: str) -> pd.DataFrame:
    """Rows with this label, with its baseline column, the flags and the gap indicator. Flags are ranked within these rows."""
    d = scored[scored[label].notna()].copy()
    d[label] = d[label].astype(int)
    d[BASE] = d[f"{BASE}_{label}"]
    meck = d["county"] == "MECKLENBURG"
    for col in (MODEL, BASE):
        d[f"top50_{col}"] = top_k_flags(d[col], d["year"], TOP_K_STATE)
        mk = pd.Series(False, index=d.index)
        mk[meck] = top_k_flags(d.loc[meck, col], d.loc[meck, "year"], TOP_K_MECK)
        d[f"meck_{col}"] = mk
    dist = d["impact_dist_nearest_other_grocery_mi"]
    d["gap"] = (d[label] == 1) & (dist.round(2) > 1.00)          # docs/gap_rule.md
    d["no_dist"] = (d[label] == 1) & dist.isna()
    return d


# ---------------------------------------------------------------- report sections
def headline(d: pd.DataFrame, label: str) -> tuple[list[str], list[dict]]:
    y = d[label]
    boot = ev.bootstrap(d, [MODEL, BASE], label)
    diff = boot[MODEL] - boot[BASE]
    recs = []
    for col in (MODEL, BASE):
        yb = y.astype(bool)
        f, mk = d[f"top50_{col}"], d[f"meck_{col}"]
        meck_exits = int((yb & (d["county"] == "MECKLENBURG")).sum())
        recs.append({
            "label": label, "model": NAMES[col], "store_years": len(d), "exits": int(y.sum()),
            "pr_auc": average_precision_score(y, d[col]), "pr_auc_lo": np.percentile(boot[col], 2.5), "pr_auc_hi": np.percentile(boot[col], 97.5),
            "diff_vs_baseline": average_precision_score(y, d[col]) - average_precision_score(y, d[BASE]) if col == MODEL else np.nan,
            "diff_lo": np.percentile(diff, 2.5) if col == MODEL else np.nan, "diff_hi": np.percentile(diff, 97.5) if col == MODEL else np.nan,
            "share_boot_beats_baseline": float((diff > 0).mean()) if col == MODEL else np.nan, "n_boot": len(diff),
            "roc_auc": roc_auc_score(y, d[col]), "brier": brier_score_loss(y, d[col]),
            "mean_pred": float(d[col].mean()), "observed_rate": float(y.mean()),
            "top50_flags": int(f.sum()), "top50_exits": int((f & yb).sum()),
            "meck_flags": int(mk.sum()), "meck_exits": int((mk & yb).sum()), "meck_exits_total": meck_exits,
        })
    L = [f"{len(d):,} store-years, {int(y.sum())} exits ({y.mean():.2%}).", ""]
    L += table(["Model", "PR-AUC (95% CI)", "ROC-AUC", "Brier", "Top-50/yr precision", "Top-50/yr recall", "Meck top-10/yr precision",
                "Meck top-10/yr recall"],
               [[r["model"], f"{r['pr_auc']:.3f} ({r['pr_auc_lo']:.3f}-{r['pr_auc_hi']:.3f})", f"{r['roc_auc']:.3f}", f"{r['brier']:.4f}",
                 frac(r["top50_exits"], r["top50_flags"]), frac(r["top50_exits"], r["exits"]),
                 frac(r["meck_exits"], r["meck_flags"]), frac(r["meck_exits"], r["meck_exits_total"])] for r in recs])
    m = recs[0]
    L += [f"**PR-AUC, model minus baseline: {m['diff_vs_baseline']:+.3f} (95% CI {m['diff_lo']:+.3f} to {m['diff_hi']:+.3f}); model ahead in "
          f"{m['share_boot_beats_baseline']:.1%} of {m['n_boot']:,} store-level resamples.**", ""]
    return L, recs


def calibration(d: pd.DataFrame, label: str) -> list[str]:
    y, p = d[label].to_numpy(), d[MODEL].to_numpy()
    slope, icpt = cal.slope_intercept(p, y)
    ratio = p.mean() / y.mean()
    miscal = not (0.8 <= ratio <= 1.25) or not (0.7 <= slope <= 1.3)
    rows = [["Model", f"{brier_score_loss(y, p):.4f}", f"{p.mean():.2%}", f"{y.mean():.2%}", f"{ratio:.2f}", f"{slope:.2f}", f"{icpt:+.2f}"],
            ["Baseline", f"{brier_score_loss(y, d[BASE]):.4f}", f"{d[BASE].mean():.2%}", f"{y.mean():.2%}",
             f"{d[BASE].mean() / y.mean():.2f}", "-", "-"]]
    L = table(["Predictions", "Brier", "Mean predicted", "Observed", "Predicted / observed", "Slope", "Intercept"], rows)
    L += [f"Model miscalibrated by the validation rule (ratio outside 0.8-1.25 or slope outside 0.7-1.3): **{'yes' if miscal else 'no'}**. "
          "Nothing is recalibrated." + (" The model predicts `exit_12m`, a broader outcome than this label, so this is descriptive."
                                        if label == "exit_12m_strict" else ""), ""]
    b = cal.bins(p, y)
    L += ["Model, by predicted decile:", ""]
    L += table(["Decile", "Store-years", "Mean predicted", "Observed", "Exits"],
               [[i + 1, int(r["n"]), f"{r['mean_pred']:.2%}", f"{r['observed']:.2%}", int(round(r["observed"] * r["n"]))] for i, r in b.iterrows()])
    return L


def tier_table(d: pd.DataFrame, label: str, base_rate: float) -> list[str]:
    y, overall = d[label], d[label].mean()
    rows = []
    for t in TIERS:
        s = d["tier"] == t
        n, k = int(s.sum()), int(y[s].sum())
        rate = k / n if n else np.nan
        rows.append([t, f"{n:,}", pct(n, len(d)), k, pct(k, n), f"{rate / overall:.2f}x" if n else "-",
                     f"{rate / base_rate:.2f}x" if n else "-", frac(k, y.sum(), 0), int((s & d["gap"]).sum())])
    return table(["Tier", "Store-years", "Share", "Exits", "Observed exit rate", "vs test rate", "vs 4.22% (2012-2018)",
                  "Share of all exits", "Gap exits"], rows)


def by_year(d: pd.DataFrame, label: str) -> list[str]:
    rows = []
    for yr, g in d.groupby("year"):
        y = g[label].astype(bool)
        batch = g["exit_is_batch"].fillna(False).astype(bool) & y
        rows.append([yr, f"{len(g):,}", int(y.sum()), int(batch.sum()), f"{average_precision_score(y, g[MODEL]):.3f}",
                     f"{average_precision_score(y, g[BASE]):.3f}",
                     f"{int((y & g[f'top50_{MODEL}']).sum())} / {int((y & g[f'top50_{BASE}']).sum())}",
                     f"{int((y & g[f'meck_{MODEL}']).sum())} / {int((y & g[f'meck_{BASE}']).sum())}",
                     f"{g[MODEL].mean():.2%}", f"{y.mean():.2%}"])
    L = table(["Year", "Store-years", "Exits", "Batch exits", "Model PR-AUC", "Baseline PR-AUC", "Top-50 catches (model / baseline)",
               "Meck top-10 catches (model / baseline)", "Model mean predicted", "Observed"], rows)
    L += ["Model tiers by year:", ""]
    L += table(["Year"] + [f"{t}: share; exit rate (exits/store-years)" for t in TIERS],
               [[yr] + [f"{pct((g['tier'] == t).sum(), len(g))}; {frac(g.loc[g['tier'] == t, label].sum(), (g['tier'] == t).sum())}" for t in TIERS]
                for yr, g in d.groupby("year")])
    return L


def gaps(d: pd.DataFrame, label: str) -> list[str]:
    total = int(d["gap"].sum())
    L = [f"{total} of {int(d[label].sum())} exits left a gap (next SNAP grocery more than 1.00 mile away, two decimals); "
         f"{int(d['no_dist'].sum())} exits have no distance and are not counted as gaps. Mecklenburg: "
         f"{int((d['gap'] & (d['county'] == 'MECKLENBURG')).sum())} gap exits.", ""]
    meck = d["county"] == "MECKLENBURG"
    L += table(["Model", "Gap exits caught, top 50/yr", "Gap exits caught, Meck top 10/yr"],
               [[NAMES[c], frac((d["gap"] & d[f"top50_{c}"]).sum(), total), frac((d["gap"] & d[f"meck_{c}"]).sum(), (d["gap"] & meck).sum())]
                for c in (MODEL, BASE)])
    return L


def batch_split(d: pd.DataFrame, label: str) -> list[str]:
    y = d[label].astype(bool)
    batch = d["exit_is_batch"].fillna(False).astype(bool)
    return table(["Exit kind", "Exits", "Caught by model top 50/yr", "Caught by baseline top 50/yr"],
                 [[name, int(s.sum()), frac((s & d[f"top50_{MODEL}"]).sum(), s.sum()), frac((s & d[f"top50_{BASE}"]).sum(), s.sum())]
                  for name, s in (("Batch", y & batch), ("Non-batch", y & ~batch))])


def race_check(d: pd.DataFrame, label: str) -> list[str]:
    y = d[label].astype(bool)
    grp = fv.majority(d)
    rows = []
    for g in ("Black", "White", "Hispanic", "Other/none", "Missing"):
        i = grp == g
        for c in (MODEL, BASE):
            f = d[f"top50_{c}"]
            rows.append([g, NAMES[c], f"{int(i.sum()):,}", int((i & y).sum()), int((i & ~y).sum()), int((i & f).sum()), int((i & f & y).sum()),
                         frac((i & f & ~y).sum(), (i & ~y).sum()), frac((i & f & y).sum(), (i & f).sum())])
    return table(["Tract majority", "Model", "Store-years", "Exits", "Non-exits", "Flagged", "Exits caught",
                  "False-positive rate", "Precision"], rows)


def independent_check(d: pd.DataFrame, label: str) -> list[str]:
    y = d[label].astype(bool)
    small = d["store_type"].astype(str) == "Small Grocery Store"
    size = pd.to_numeric(d["chain_size"], errors="coerce").astype(float)
    kind = pd.Series(np.select([size == 1, size >= 2], ["chain size 1", "chain size 2+"], "chain size missing"), index=d.index)
    cells = [(f"{s}, {k}" + (" (**small independent**)" if s == "Small Grocery Store" and k == "chain size 1" else ""),
              (small if s == "Small Grocery Store" else ~small) & (kind == k))
             for s in ("Small Grocery Store", "Other store type") for k in ("chain size 1", "chain size 2+", "chain size missing")]
    cells = [(n, i) for n, i in cells if i.any()]
    L = ["Share of store-years, exits and flags in each cell (flag = top 50 statewide per year):", ""]
    L += table(["Group", "Share of store-years", "Share of exits", "Share of model flags", "Share of baseline flags", "Share of model high tier"],
               [[n, frac(i.sum(), len(d)), frac((i & y).sum(), y.sum()), frac((i & d[f"top50_{MODEL}"]).sum(), d[f"top50_{MODEL}"].sum()),
                 frac((i & d[f"top50_{BASE}"]).sum(), d[f"top50_{BASE}"].sum()),
                 frac((i & (d["tier"] == "high")).sum(), (d["tier"] == "high").sum())] for n, i in cells])
    rows = []
    for n, i in cells:
        for c in (MODEL, BASE):
            f = d[f"top50_{c}"]
            rows.append([n, NAMES[c], int((i & f).sum()), int((i & f & y).sum()), frac((i & f & y).sum(), (i & f).sum()),
                         frac((i & f & ~y).sum(), (i & ~y).sum())])
    L += table(["Group", "Model", "Flagged", "Exits caught", "Precision", "False-positive rate"], rows)
    return L


# ---------------------------------------------------------------- report
def report(scored: pd.DataFrame, rates: dict, bundle: Bundle, title: str, provenance: list[str]) -> tuple[str, pd.DataFrame]:
    frames = {label: for_label(scored, label) for label in LABELS}
    heads = {label: headline(frames[label], label) for label in LABELS}
    m = heads["exit_12m"][1][0]
    if m["diff_lo"] > 0:
        answer = "**Yes.** The whole 95% interval of the PR-AUC difference is above 0."
    elif m["diff_hi"] < 0:
        answer = "**No, the baseline was better.** The whole 95% interval of the PR-AUC difference is below 0."
    else:
        answer = "**Not shown.** The 95% interval of the PR-AUC difference includes 0."
    L = [f"# {title}", "", "Generated by `src/model/12_test_evaluation.py`; do not edit by hand. Definitions were fixed before the run in "
         "`docs/test_evaluation_plan.md`. No model, threshold or site text changes in response to these results.", ""] + provenance
    L += ["", "## Answer to the research question", "",
          "Is the frozen model more accurate than the store type's historical exit rate? (`exit_12m`, pooled; rule fixed in the plan)", "",
          answer, "",
          f"Model PR-AUC {m['pr_auc']:.3f}, baseline {heads['exit_12m'][1][1]['pr_auc']:.3f}, difference {m['diff_vs_baseline']:+.3f} "
          f"(95% CI {m['diff_lo']:+.3f} to {m['diff_hi']:+.3f}).", ""]
    L += ["## Baseline rates (2012-2021)", ""]
    types = sorted(rates["exit_12m"]["rates"].index.astype(str))
    L += table(["Store type"] + [f"{label}: rate (exits/store-years)" for label in LABELS],
               [[t] + [frac(rates[label]["exits"][t], rates[label]["n"][t], 2) for label in LABELS] for t in types])
    for label in LABELS:
        d = frames[label]
        role = "primary" if label == "exit_12m" else "secondary"
        L += [f"## `{label}` ({role})", "", "### Headline", ""] + heads[label][0]
        L += ["### Calibration", ""] + calibration(d, label)
        L += ["### Risk tiers (model)", ""] + tier_table(d, label, bundle.meta["tier_cutoffs"]["base_rate_2012_2018"])
        L += ["### By year (descriptive)", ""] + by_year(d, label)
        L += ["### Gap exits", ""] + gaps(d, label)
        if label == "exit_12m":
            L += ["### Batch and non-batch exits", ""] + batch_split(d, label)
        L += ["### Bias check (a): majority-Black vs majority-White tracts", ""] + race_check(d, label)
        L += ["### Bias check (b): small independent stores", ""] + independent_check(d, label)
    csv = pd.DataFrame([r for label in LABELS for r in heads[label][1]])
    return "\n".join(L), csv


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dry-run", metavar="FOLDER", help="run on validation rows 2019-2021 and write to FOLDER; the test file is not read")
    args = ap.parse_args()

    if not args.dry_run:
        if OUT_MD.exists():
            raise SystemExit(f"{OUT_MD.name} exists: the test evaluation has already run. It runs once.")
        dirty = git("status", "--porcelain", "--", str(Path(__file__).resolve()), str(PLAN))
        if dirty:
            raise SystemExit(f"commit the script and the plan before the real run:\n{dirty}")
    for path, want in HASHES.items():
        if sha256(path) != want:
            raise SystemExit(f"{path.name} differs from the file named in the plan (SHA-256 mismatch)")
    bundle = Bundle()
    ok, problems = bundle.self_check()
    if not ok:
        raise SystemExit(f"model self-check failed: {problems}")
    assert bundle.meta["training_years"] == [2012, 2021]
    trainval = pd.read_parquet(TRAINVAL)
    history = trainval[trainval["year"].isin(BASE_YEARS)]
    assert int(history["exit_12m"].sum()) == bundle.meta["n_train_exits"] and len(history) == bundle.meta["n_train_rows"]

    if args.dry_run:
        rows = trainval[trainval["year"].isin([2019, 2020, 2021])].reset_index(drop=True)
        title = "DRY RUN on validation 2019-2021 (in-sample for this model; NOT results)"
        provenance = ["Dry run: code check only."]
    else:
        commit = git("rev-parse", "--short", "HEAD")
        entry = (f"\n### {date.today():%Y-%m-%d}: D6 test evaluation, the planned single read of the 2022-2024 outcomes\n"
                 f"- **What was read:** `src/model/12_test_evaluation.py` (commit `{commit}`) opened `data/processed/store_year_test.parquet` "
                 "(all columns) to score the frozen model and the 2012-2021 store-type baseline and to compute the metrics fixed in "
                 "`docs/test_evaluation_plan.md`.\n"
                 "- **Outputs:** `docs/test_results.md`, `docs/test_results.csv`, `data/processed/test_predictions.parquet` (local only).\n"
                 "- **Use:** reporting only. No model, setting, threshold, label rule or site text changes in response to these results. "
                 "The test set is no longer unseen: any later model change cannot be evaluated on 2022-2024 as a clean test.\n")
        with LOG.open("a", encoding="utf-8") as f:
            f.write(entry)
        rows = pd.read_parquet(TEST)
        assert set(rows["year"]) == {2022, 2023, 2024} and not rows.duplicated(["record_id", "year"]).any()
        assert rows["exit_12m"].notna().all()
        title = "D6 test results: cohorts 2022-2024"
        provenance = [f"- Run: {date.today():%Y-%m-%d}, script at commit `{commit}`",
                      f"- Model: `models/pipeline.joblib`, SHA-256 `{HASHES[MODELS / BUNDLE_FILE]}`, trained on 2012-2021",
                      f"- Test file SHA-256 `{HASHES[TEST]}`: {len(rows):,} store-years"]

    scored, rates = score(rows, bundle, history)
    text, csv = report(scored, rates, bundle, title, provenance)
    if args.dry_run:
        out = Path(args.dry_run)
        out.mkdir(parents=True, exist_ok=True)
        (out / "dry_run_results.md").write_text(text, encoding="utf-8")
        csv.to_csv(out / "dry_run_results.csv", index=False)
        print(text)
        return
    keep = ["record_id", "year", "county", "store_type", "chain_size", *LABELS, "exit_is_batch", "impact_dist_nearest_other_grocery_mi",
            *[c for c in scored.columns if c.startswith("bias_")], MODEL, "tier", *[f"{BASE}_{label}" for label in LABELS]]
    scored[keep].to_parquet(PROCESSED / "test_predictions.parquet", index=False)
    csv.to_csv(OUT_CSV, index=False)
    OUT_MD.write_text(text, encoding="utf-8")
    print(text)


if __name__ == "__main__":
    main()
