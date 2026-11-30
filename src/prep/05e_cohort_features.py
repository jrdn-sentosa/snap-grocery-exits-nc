"""05e: Jan-1 features for the website cohorts 2025 and 2026 (features only, no outcomes), through the SAME functions as 04/05/05d.

Run:   uv run python src/prep/05e_cohort_features.py               builds 2025 and 2026, after reproducing 2024 exactly
Reads : data/interim/spells.parquet, periods_spells.parquet (from 03); TIGER tract shapefiles; data/raw/acs/* incl. the 2019-2023 sidecar (00b)
        data/processed/store_year_test.parquet: ONLY the whitelisted Jan-1 feature/identity columns of year 2024, for the reproduction check
Writes: data/processed/store_year_2025.parquet, store_year_2026.parquet (gitignored), docs/cohort_2026_features.md
Never writes the existing interim/processed files, and is not part of the cleaning-log pipeline (common.PIPELINE_ORDER).

Membership: a grocery-type Record ID whose spell is active on Jan 1 of t (the definition in store_years.build_store_years), reimplemented
here from spell start/end and the period in force ONLY, so no label, true_exit, ownership_change or qa_* column is read or computed.
The FNS file is current to 2025-12-31, so for Jan 1 2026 "active" means no end date on file (the late-2025 completeness caveat applies).

Features: tracts (04_panel.tract_ids), ACS (05_features.add_acs: latest vintage released before Jan 1 t; 2019-2023 for both 2025 and 2026,
because 2020-2024 was released 2026-01-29), store density and history (05_features.add_store_features), the Jan-1 distance context column
(05d.jan1_distance). The 05c candidate features are not model inputs and are not built.

Proof of the code path: the 2024 cohort is rebuilt by the same functions and must equal the existing 2024 rows of store_year_test.parquet
EXACTLY (membership, store type, tracts, ACS vintage, the 20 model inputs and dist_other_grocery_jan1_mi; floats compared bit for bit).
"""

import importlib
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).parent))
from acs_extra import all_vintages  # noqa: E402
from common import DOCS, GROCERY_TYPES, INTERIM, PROCESSED  # noqa: E402

panel04 = importlib.import_module("04_panel")
feat05 = importlib.import_module("05_features")
ctx05d = importlib.import_module("05d_context_columns")

BUILD_YEARS = (2025, 2026)
CHECK_YEAR = 2024
INPUTS = list(feat05.FEATURES)
CONTEXT = "dist_other_grocery_jan1_mi"
COMPARE = ["record_id", "spell_id", "store_name", "county", "latitude", "longitude", "tract_geoid_2010", "tract_geoid_2020",
           "acs_vintage", "acs_tract_vintage", *INPUTS, CONTEXT]
OUT_COLS = ["record_id", "spell_id", "year", "split", "store_name", "county", "latitude", "longitude", "tract_geoid_2010", "tract_geoid_2020",
            "acs_vintage", "acs_release_date", "acs_tract_vintage", *INPUTS, CONTEXT]
FORBIDDEN_PREFIXES = ("exit_", "qa_", "impact_", "bias_")
EARLIEST = pd.Timestamp("1900-01-01")


def membership(spells: pd.DataFrame, periods: pd.DataFrame, year: int) -> pd.DataFrame:
    """Same rule as store_years.build_store_years, without any outcome column."""
    sp = spells[["spell_id", "record_id", "spell_start", "spell_end"]]
    j1 = pd.Timestamp(year, 1, 1)
    a = sp[(sp["spell_start"].isna() | (sp["spell_start"] <= j1)) & (sp["spell_end"].isna() | (sp["spell_end"] >= j1))].copy()
    a["year"] = year
    a["jan1"] = pd.Timestamp(j1).as_unit("us")
    a["jan1"] = a["jan1"].astype("datetime64[us]")
    attrs = ["store_name", "name_std", "address_key", "zip5", "county", "latitude", "longitude"]
    per = periods[["spell_id", "auth_date", "store_type", *attrs]].copy()
    per["key"] = per["auth_date"].fillna(EARLIEST).astype("datetime64[us]")
    per = per.sort_values("key").drop(columns="auth_date").rename(columns={"store_type": "store_type_jan1"})
    a = pd.merge_asof(a.sort_values("jan1"), per, left_on="jan1", right_on="key", by="spell_id", direction="backward")
    a = a[a["store_type_jan1"].isin(GROCERY_TYPES)]
    out = a[["record_id", "spell_id", "year"]].assign(store_type=a["store_type_jan1"], **{c: a[c] for c in attrs})
    out = out.sort_values(["year", "record_id"]).reset_index(drop=True)
    if out.duplicated(["record_id", "year"]).any():
        raise ValueError("A Record ID has two active spells on the same Jan 1")
    return out


def build(year: int, spells, periods, acs) -> pd.DataFrame:
    sy = membership(spells, periods, year)
    valid = sy["latitude"].notna() & sy["longitude"].notna()
    locs = sy.loc[valid, ["latitude", "longitude"]].drop_duplicates().reset_index(drop=True)
    locs["tract_geoid_2010"] = panel04.tract_ids(locs, "tl_2010_37_tract10.shp", "GEOID10")
    locs["tract_geoid_2020"] = panel04.tract_ids(locs, "tl_2020_37_tract.shp", "GEOID")
    sy = sy.merge(locs, on=["latitude", "longitude"], how="left")
    sy["split"] = f"score_{year}"
    f = feat05.add_store_features(feat05.add_acs(sy, acs), periods, spells)
    f[CONTEXT] = ctx05d.jan1_distance(f, periods)
    return f


def acs_with_sidecar():
    """05_features.Acs with the 2019-2023 sidecar vintage appended (manifest.json itself is unchanged)."""
    acs = feat05.Acs()
    allv = all_vintages()
    extra = pd.DataFrame([{"label": k, **d} for k, d in allv.items() if int(d["end_year"]) not in acs.vintages.index])
    if len(extra):
        extra["release_date"] = pd.to_datetime(extra["release_date"])
        acs.vintages = pd.concat([acs.vintages, extra.set_index("end_year")[acs.vintages.columns.intersection(extra.columns)]])
    return acs


def same(a: pd.Series, b: pd.Series) -> bool:
    """Exact equality with missing == missing (floats bit for bit, no tolerance)."""
    if a.dtype.kind == "f" or b.dtype.kind == "f" or str(a.dtype) in ("Float64", "Int64") or str(b.dtype) in ("Float64", "Int64"):
        x, y = pd.to_numeric(a, errors="raise").astype("float64").to_numpy(), pd.to_numeric(b, errors="raise").astype("float64").to_numpy()
        return bool(np.array_equal(np.isnan(x), np.isnan(y)) and np.array_equal(x[~np.isnan(x)].view(np.int64), y[~np.isnan(y)].view(np.int64)))
    x, y = a.astype("object"), b.astype("object")
    na = x.isna().to_numpy() & y.isna().to_numpy()
    return bool((na | (x.to_numpy() == y.to_numpy())).all())


def main() -> None:
    spells = pd.read_parquet(INTERIM / "spells.parquet")
    periods = pd.read_parquet(INTERIM / "periods_spells.parquet")
    acs = acs_with_sidecar()
    for y in (2024, 2025, 2026):
        print(f"ACS vintage for {y}: end year {acs.vintage_for_year(y)}")
    assert acs.vintage_for_year(2024) == 2022 and acs.vintage_for_year(2025) == 2023 and acs.vintage_for_year(2026) == 2023
    assert 2024 not in acs.vintages.index, "2020-2024 (released 2026-01-29) must not be loaded"

    # ---- 1. reproduce 2024 exactly
    whitelist = [c for c in COMPARE + ["year"] if c != "split"]
    assert not any(c.startswith(FORBIDDEN_PREFIXES) for c in whitelist)
    old = pq.read_table(PROCESSED / "store_year_test.parquet", columns=whitelist, filters=[("year", "=", CHECK_YEAR)]).to_pandas()
    new = build(CHECK_YEAR, spells, periods, acs)
    old, new = old.sort_values("record_id").reset_index(drop=True), new.sort_values("record_id").reset_index(drop=True)
    assert len(old) == len(new) and (old["record_id"].to_numpy() == new["record_id"].to_numpy()).all(), f"membership differs: {len(old)} vs {len(new)}"
    bad = [c for c in COMPARE if not same(old[c], new[c])]
    assert not bad, f"2024 rebuild differs from store_year_test.parquet in {bad}"
    print(f"REPRODUCTION PASSED: 2024 rebuilt through the same functions equals the existing {len(old)} rows exactly in {len(COMPARE)} columns")

    # ---- 2. build 2025 and 2026
    lines = []
    for y in BUILD_YEARS:
        f = build(y, spells, periods, acs)
        assert (f["acs_end_year"] == 2023).all() and (f["acs_release_date"] < pd.Timestamp(y, 1, 1)).all()
        out = f[OUT_COLS].copy()
        assert not any(c.startswith(FORBIDDEN_PREFIXES) for c in out.columns)
        out.to_parquet(PROCESSED / f"store_year_{y}.parquet", index=False)
        meck = int((out["county"] == "MECKLENBURG").sum())
        miss = (100 * out[INPUTS + [CONTEXT]].isna().mean()).round(1)
        print(f"store_year_{y}.parquet: {len(out)} store-years ({meck} Mecklenburg); missing % > 0: {miss[miss > 0].to_dict()}")
        lines.append(f"| {y} | {len(out):,} | {meck} | {out['acs_vintage'].iloc[0]} (released {out['acs_release_date'].iloc[0].date()}) | "
                     + ", ".join(f"{k} {v}%" for k, v in miss[miss > 0].items()) + " |")

    DOCS.joinpath("cohort_2026_features.md").write_text("\n".join([
        "# Website cohorts 2025 and 2026: Jan-1 features (no outcomes)", "",
        "Generated by `src/prep/05e_cohort_features.py`; do not edit by hand.", "",
        f"- **Code-path proof:** the 2024 cohort rebuilt by the same functions equals the existing {len(old):,} rows of `store_year_test.parquet` exactly "
        f"(membership and {len(COMPARE)} columns: identity, tracts, ACS vintage, the 20 model inputs and `{CONTEXT}`; floats bit for bit).",
        "- **ACS:** 2019-2023 (released 2024-12-12, 2020 tracts) for both cohorts; 2020-2024 was released 2026-01-29, after Jan 1 2026, and is not used.",
        "- **Membership:** grocery Record IDs with a spell active on Jan 1 (same rule as `store_years.py`), from spell start/end only; no label or `qa_*` column is read.",
        "- **Data cut-off:** the FNS file is current to 2025-12-31. Stores that closed in late 2025 but were not yet recorded would still appear (October 2025 is unusually thin).", "",
        "| Cohort | Store-years (NC) | Mecklenburg | ACS vintage | Inputs with missing values |", "|---|---:|---:|---|---|", *lines, "",
    ]), encoding="utf-8")


if __name__ == "__main__":
    main()
