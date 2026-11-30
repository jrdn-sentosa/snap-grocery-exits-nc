"""10: bundle model-v1.1 = model-v1 + income references for the 2025 and 2026 cohorts. Nothing is re-fitted.

Run: uv run python src/model/10_bundle_v1_1.py        (after src/prep/05e_cohort_features.py)
Reads : models/pipeline.joblib (model-v1, SHA-256 c2a7ba53..., opened read-only and never rewritten)
        data/processed/store_year_2025.parquet, store_year_2026.parquet (05e; Jan-1 features only)
        data/processed/store_year_trainval.parquet and store_year_test.parquet: ONLY `year`, the 20 inputs and dist_other_grocery_jan1_mi
        (identity check; the test years were evaluated in D6 on 2026-11-28, this is a plain feature read, logged in docs/test_reservation_log.md)
Writes: models/v1.1/pipeline.joblib + metadata.json (gitignored, like models/); docs/model_examples_d4.json (ex10 appended, bad2 -> 2027);
        docs/bundle_v1_1.md (the identity proof)

What changes: StoreFeaturePrep.income_reference_ gains keys 2025 and 2026, built by the SAME rule as 2012-2024 in 09_final_refit.py: the sorted,
non-missing tract median household incomes of every NC grocery store-year of that cohort (a Jan-1 feature; ACS 2019-2023, released 2024-12-12, for
both years). Each cohort's percentile reads only its own array, so the new keys cannot change any 2012-2024 output. The metadata records the new
years, the version and the source bundle's hash; one fixed example (ex10, a 2026 Mecklenburg store-year, no label) is added so the startup
self-check exercises the new reference.

Identity proof (every item asserted, no tolerance):
  1. the trees model's pickle bytes are identical (memo-free, see canon()); every StoreFeaturePrep attribute is identical except the two new reference arrays; every
     2012-2024 reference array is identical; reference contributions, impact reference and examples ex1-ex9 identical; metadata differs only in
     the listed keys;
  2. on every 2012-2021 row and every 2022-2024 row: raw score, probability, tier, impact, priority, reasons and per-feature contributions are
     bit-identical between model-v1 and model-v1.1;
  3. year 2026 scores with v1.1 and raises ValueError with v1; year 2027 raises with both; a fresh `python -I` process passes v1.1's self-check,
     which still fails on a perturbed expected value;
  4. models/pipeline.joblib has the same SHA-256 before and after.
"""

import copy
import hashlib
import io
import json
import pickle
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).parent))
from common_model import DOCS, PROCESSED  # noqa: E402
from serving import BUNDLE_FILE, MODELS, Bundle  # noqa: E402
from store_prep import FEATURES, INPUT_COLUMNS  # noqa: E402

V1_SHA = "c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983"
NEW_YEARS = (2025, 2026)
OUT_DIR = MODELS / "v1.1"
CONTEXT = "dist_other_grocery_jan1_mi"
COLS = list(INPUT_COLUMNS) + [CONTEXT]
META_CHANGED = {"income_reference_years", "income_reference_n", "bundle_version", "derived_from", "v1_1_created", "v1_1_note"}


def canon(obj) -> bytes:
    """Pickle bytes with the memo off (Pickler.fast). Ordinary pickle bytes of two loads of the SAME file can differ, because the memo records
    which objects happen to be shared (e.g. an interned parameter-name string); with the memo off the bytes depend on content only. Checked to
    be equal for two loads of model-v1 and to change when one tree value moves by one ulp."""
    f = io.BytesIO()
    pk = pickle.Pickler(f, protocol=5)
    pk.fast = True
    pk.dump(obj)
    return f.getvalue()


def sha(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def raw_frame(df: pd.DataFrame) -> pd.DataFrame:
    X = df[COLS].copy()
    for c in COLS:
        if c != "store_type":
            X[c] = pd.to_numeric(X[c], errors="coerce").astype(int if c == "year" else float)
    return X.reset_index(drop=True)


def identical_scores(a: pd.DataFrame, b: pd.DataFrame) -> list[str]:
    bad = [k for k in ("raw_score", "probability", "impact", "priority") if not np.array_equal(a[k].to_numpy(), b[k].to_numpy())]
    bad += [k for k in ("tier",) if not (a[k].to_numpy() == b[k].to_numpy()).all()]
    if list(a["reasons"]) != list(b["reasons"]):
        bad.append("reasons")
    ca, cb = a.attrs["contributions"], b.attrs["contributions"]
    if list(ca.columns) != list(cb.columns) or not np.array_equal(ca.to_numpy(), cb.to_numpy()):
        bad.append("contributions")
    if not np.array_equal(np.asarray(a.attrs["baseline"]), np.asarray(b.attrs["baseline"])):
        bad.append("baseline")
    return bad


def main() -> None:
    v1_path = MODELS / BUNDLE_FILE
    assert sha(v1_path) == V1_SHA, "models/pipeline.joblib is not model-v1"
    if (OUT_DIR / BUNDLE_FILE).exists():
        raise SystemExit(f"{OUT_DIR / BUNDLE_FILE} exists; delete it by hand to rebuild")
    old = joblib.load(v1_path)
    new = copy.deepcopy(old)
    prep_old, prep_new = old["pipeline"].named_steps["prep"], new["pipeline"].named_steps["prep"]

    # ---- the rule, checked on 2024: the existing reference equals the sorted 2024 incomes of the test file's store-years
    t24 = pq.read_table(PROCESSED / "store_year_test.parquet", columns=["year", "median_hh_income"], filters=[("year", "=", 2024)]).to_pandas()
    assert np.array_equal(prep_old.income_reference_[2024], np.sort(t24["median_hh_income"].dropna().to_numpy(dtype=float))), "2024 reference rule mismatch"

    cohorts = {y: pd.read_parquet(PROCESSED / f"store_year_{y}.parquet") for y in NEW_YEARS}
    for y, f in cohorts.items():
        assert (f["year"] == y).all() and f["acs_vintage"].eq("2019-2023").all()
        prep_new.income_reference_[y] = np.sort(pd.to_numeric(f["median_hh_income"], errors="coerce").dropna().to_numpy(dtype=float))

    m = new["metadata"] = dict(old["metadata"])
    m["income_reference_years"] = sorted(prep_new.income_reference_)
    m["income_reference_n"] = {str(k): int(len(v)) for k, v in sorted(prep_new.income_reference_.items())}
    m["bundle_version"] = "model-v1.1"
    m["derived_from"] = {"bundle": "models/pipeline.joblib", "git_tag": "model-v1", "sha256": V1_SHA}
    m["v1_1_created"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
    m["v1_1_note"] = ("model-v1 plus income reference distributions for cohorts 2025 and 2026 (ACS 2019-2023, released 2024-12-12; same rule as "
                      "2012-2024). The trees model, its settings, tier cutoffs, unemployment median and every 2012-2024 output are unchanged.")

    # ---- ex10: a 2026 Mecklenburg store-year (inputs only, no label), the median-scoring medium-tier store
    b_new = Bundle.__new__(Bundle)
    b_new.pipeline, b_new.meta, b_new.examples, b_new.reference = new["pipeline"], m, None, pd.Series(new["reference_contributions"])
    from impact import Ranker
    b_new.rankers = {k: Ranker(new["impact_reference"][k]) for k in ("dist", "snap", "veh")}
    b_new.lo, b_new.hi = m["tier_cutoffs"]["low"], m["tier_cutoffs"]["high"]
    meck = cohorts[2026][(cohorts[2026]["county"] == "MECKLENBURG") & cohorts[2026]["chain_size"].notna()].sort_values("record_id").reset_index(drop=True)
    sc = b_new.score(raw_frame(meck))
    med = sc[sc["tier"] == "medium"].sort_values(["probability"], kind="stable")
    i = med.index[len(med) // 2]
    row = raw_frame(meck).loc[i]
    C = sc.attrs["contributions"]
    ex10 = {"id": "ex10", "description": "2026 website cohort (Mecklenburg), medium tier, median score; scored with the 2026 income reference (model-v1.1); no label exists",
            "record_id": int(meck.loc[i, "record_id"]), "cohort_year": 2026,
            "inputs": {c: (str(row[c]) if c == "store_type" else (None if pd.isna(row[c]) else float(row[c]))) for c in FEATURES},
            "context": {CONTEXT: float(row[CONTEXT])},
            "expected": {"raw_score": float(sc.at[i, "raw_score"]), "probability": float(sc.at[i, "probability"]), "tier": sc.at[i, "tier"],
                         "impact": float(sc.at[i, "impact"]), "priority": float(sc.at[i, "priority"]),
                         "reasons": [{"feature": x["feature"], "text": x["text"], "effect": x["effect"]} for x in sc.at[i, "reasons"]],
                         "contributions": {c: float(v) for c, v in C.loc[i].items()}}}
    assert [e["id"] for e in old["examples"]] == [f"ex{k}" for k in range(1, 10)]
    new["examples"] = copy.deepcopy(old["examples"]) + [ex10]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    joblib.dump(new, OUT_DIR / BUNDLE_FILE)
    (OUT_DIR / "metadata.json").write_text(json.dumps(m, indent=1), encoding="utf-8")

    # ---- examples file: ex1-ex9 untouched, ex10 appended; bad2 moves to 2027 (2025/2026 are valid now)
    exf = DOCS / "model_examples_d4.json"
    doc = json.loads(exf.read_text())
    assert [e["id"] for e in doc["examples"]] == [e["id"] for e in old["examples"]] and doc["examples"] == old["examples"]
    doc["examples"].append(ex10)
    for c in doc["invalid_examples"]:
        if c["id"] in ("bad2", "bad3"):
            c["expected_error"]["reason"] = "year must be an integer 2012-2026"
        if c["id"] == "bad2":
            c["payload"]["year"] = 2027
        if c["id"] in ("bad2", "bad3"):   # what model-v1.1's transformer itself does with the year
            try:
                new["pipeline"].predict_proba(pd.DataFrame([c["payload"]]).astype({"store_type": object}))
                c["transformer_behavior"] = "accepted silently (no ValueError): only request validation can reject it"
            except ValueError as exc:
                c["transformer_behavior"] = f"raises ValueError: {str(exc)[:90]}"
            assert c["transformer_behavior"].startswith("raises ValueError"), c
    doc["note"] += " ex10 and the 2025/2026 year range were added by src/model/10_bundle_v1_1.py (model-v1.1: model-v1 + 2025/2026 income references)."
    exf.write_text(json.dumps(doc, indent=1))

    # =============================================================== identity proof
    b1, b11 = Bundle(MODELS), Bundle(OUT_DIR)
    h1, h11 = b1.pipeline.named_steps["hgb"], b11.pipeline.named_steps["hgb"]
    assert canon(h1) == canon(h11), "trees model bytes differ"
    assert canon(old["pipeline"].named_steps["hgb"]) == canon(h11)
    p1, p11 = b1.pipeline.named_steps["prep"], b11.pipeline.named_steps["prep"]
    assert set(p11.income_reference_) == set(p1.income_reference_) | set(NEW_YEARS)
    assert all(np.array_equal(p1.income_reference_[y], p11.income_reference_[y]) for y in p1.income_reference_)
    others = set(vars(p1)) - {"income_reference_"}
    assert others == set(vars(p11)) - {"income_reference_"} and all(canon(vars(p1)[k]) == canon(vars(p11)[k]) for k in others)
    assert [n for n, _ in b11.pipeline.steps] == ["prep", "hgb"]
    assert b1.reference.equals(b11.reference) and old["impact_reference"] == new["impact_reference"] and b11.examples[:9] == b1.examples
    diff_keys = {k for k in set(b1.meta) | set(b11.meta) if b1.meta.get(k) != b11.meta.get(k)}
    assert diff_keys <= META_CHANGED, diff_keys
    print(f"1. trees model pickle identical ({len(canon(h1)):,} bytes, memo-free); prep identical except the 2025/2026 references; metadata changed only in {sorted(diff_keys)}")

    tv = pq.read_table(PROCESSED / "store_year_trainval.parquet", columns=COLS).to_pandas()
    tv = tv[tv["year"] >= 2012]
    te = pq.read_table(PROCESSED / "store_year_test.parquet", columns=COLS).to_pandas()
    counts = {}
    for name, f in (("2012-2021", tv), ("2022-2024", te)):
        X = raw_frame(f)
        bad = identical_scores(b1.score(X), b11.score(X))
        assert not bad, f"{name}: outputs differ in {bad}"
        counts[name] = len(X)
    print(f"2. bit-identical raw score, probability, tier, impact, priority, reasons, contributions on {counts}")

    x26 = raw_frame(meck.head(5))
    b11.score(x26)
    try:
        b1.score(x26)
        raise AssertionError("model-v1 scored 2026")
    except ValueError:
        pass
    for b in (b1, b11):
        try:
            b.score(x26.assign(year=2027))
            raise AssertionError("2027 was scored")
        except ValueError:
            pass
    code = ("import sys; sys.path.insert(0, r'%s'); from serving import Bundle; b = Bundle(r'%s'); ok, p = b.self_check(); print('FRESH_PROCESS_SELF_CHECK', ok, p); "
            "raise SystemExit(0 if ok else 1)" % (Path(__file__).parent, OUT_DIR))
    res = subprocess.run([sys.executable, "-I", "-c", code], capture_output=True, text=True, cwd=str(OUT_DIR))
    assert res.returncode == 0, res.stdout + res.stderr
    assert b11.self_check()[0]
    pert = json.loads(json.dumps(b11.examples)); pert[-1]["expected"]["probability"] += 1e-6
    assert not b11.self_check(pert)[0]
    print("3. 2026 scores with v1.1 and is refused by v1; 2027 refused by both; fresh-process self-check passes (10 examples) and fails when perturbed")

    assert sha(v1_path) == V1_SHA
    v11_sha = sha(OUT_DIR / BUNDLE_FILE)
    print(f"4. models/pipeline.joblib unchanged ({V1_SHA[:12]}...); models/v1.1/pipeline.joblib {v11_sha}")

    n = m["income_reference_n"]
    (DOCS / "bundle_v1_1.md").write_text("\n".join([
        "# Bundle model-v1.1", "",
        "Generated by `src/model/10_bundle_v1_1.py`; do not edit by hand.", "",
        "**model-v1.1 = model-v1 + income reference distributions for the 2025 and 2026 cohorts.** Nothing was re-fitted, re-tuned or re-selected. "
        "The trees model, its settings, the tier cutoffs (0.021 / 0.084), the unemployment median, the reference contributions and the impact reference are those of model-v1. "
        "The 2022-2024 test results (D6) describe this same model and remain the evaluation of record; 2025 and 2026 have no outcomes.", "",
        "| | model-v1 | model-v1.1 |", "|---|---|---|",
        f"| File | `models/pipeline.joblib` (tag `model-v1`, unchanged) | `models/v1.1/pipeline.joblib` |",
        f"| SHA-256 | `{V1_SHA}` | `{v11_sha}` |",
        f"| Income reference years | 2012-2024 | 2012-2026 (2025: {n['2025']:,} store-years, 2026: {n['2026']:,}) |",
        "| API year range | 2012-2024 | 2012-2026 |",
        "| Fixed examples | ex1-ex9 | ex1-ex9 (unchanged) + ex10 (2026 Mecklenburg store-year, no label) |", "",
        "**Reference rule** (as in `09_final_refit.py`): the sorted non-missing tract median household incomes of every NC grocery store-year of the cohort, "
        "from Jan-1 features only. 2025 and 2026 both use ACS 2019-2023 (released 2024-12-12); 2020-2024 was released 2026-01-29, after Jan 1, 2026. "
        "Checked on 2024: the rule reproduces model-v1's 2024 array exactly.", "",
        "## Identity proof (all asserted, no tolerance)", "",
        f"1. The trees model's pickle bytes are identical (memo-free pickle, `canon()`: ordinary pickle bytes differ even between two loads of the same file because of shared-string bookkeeping). Every `StoreFeaturePrep` attribute is identical except the two new arrays, and every 2012-2024 array is identical. Metadata changed only in: {', '.join(f'`{k}`' for k in sorted(diff_keys))}.",
        f"2. Raw score, probability, tier, impact, priority, reasons, per-feature contributions and the baseline are bit-identical on all {counts['2012-2021']:,} store-years of 2012-2021 and all {counts['2022-2024']:,} of 2022-2024.",
        "3. Year 2026 scores with model-v1.1 and is refused by model-v1 (ValueError -> 422 in the API); 2027 is refused by both. A fresh `python -I` process passes model-v1.1's startup self-check on all 10 examples; the check fails on a perturbed expected value.",
        "4. `models/pipeline.joblib` has the same SHA-256 before and after.", "",
    ]), encoding="utf-8")


if __name__ == "__main__":
    main()
