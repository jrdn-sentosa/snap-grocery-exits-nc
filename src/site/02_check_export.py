"""Check frontend/public/data/ before it is committed. Exits non-zero on the first problem.

Run: uv run python src/site/02_check_export.py                                   # the 2026 export at frontend/public/data
     uv run python src/site/02_check_export.py --dir frontend/public/data/years/2023   # a stores-only year export (year control)
A stores-only export (meta.stores_only) gets checks 1 (keys, dates, cohort) and 2 (API readiness); the tract, coverage, rate and site.ts
checks belong to the full 2026 export.

What it guarantees
  1. Test reservation: stores.json holds only the score year's Jan-1 features (meta.score_year; frontend/lib/site.ts must agree), identity, address and context. No key that names an outcome,
     label, QA flag, impact column, bias column or an end date; no date string except the three allowed ones (score date, data cut-off,
     ACS release date). Outcome-derived files (tracts shading, meta rates / pie / gap) are built from years <= 2021 only.
  2. API readiness: every scorable store's `inputs` is exactly the 22 keys of store_prep.FIELD_RULES and passes the same rules the
     API applies (type, range, nullability), so /predict will not answer 422 for exported data; unscorable stores are flagged.
  3. Internal consistency: the tract store-year counts equal the Mecklenburg train+validation store-years 2008-2021 in the parquet.
  4. Coverage layer: the uncovered shares are reproduced independently (a sample grid inside each exported tract, great-circle
     distance to the exported points); the low-income flag and highlight follow their definition; and the simulator's method for a
     store's inputs (counts and nearest distance from coverage.json, great-circle distance) reproduces the inputs of the stores
     already on the map.
"""

import argparse
import json
import re
import sys
from pathlib import Path

import numpy as np
import pyarrow.parquet as pq
import shapely

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prep"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "model"))
sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA_THROUGH, PROCESSED, ROOT  # noqa: E402
from store_prep import FIELD_RULES  # noqa: E402

import importlib  # noqa: E402

export = importlib.import_module("01_export_site_data")

DATA = ROOT / "frontend" / "public" / "data"
# Key tokens (split on "_") that name an outcome or QA/impact/bias/date-of-end information.
FORBIDDEN_TOKENS = {"exit", "exits", "end", "ends", "label", "qa", "impact", "bias", "enddate"}
# Jan-1 feature whose name contains "ends": grocery ends in the 12 months BEFORE the score date (a predictor, allowed).
ALLOWED_STORE_KEYS = {"n_grocery_ends_1mi_prior12m", "n_grocery_ends_1mi_prior12m_points"}
failures: list[str] = []


def fail(msg: str) -> None:
    failures.append(msg)
    print("FAIL:", msg)


def walk_keys(obj, path=""):
    if isinstance(obj, dict):
        for k, v in obj.items():
            yield f"{path}/{k}", k
            yield from walk_keys(v, f"{path}/{k}")
    elif isinstance(obj, list):
        for v in obj:
            yield from walk_keys(v, path)


def valid_value(key: str, v) -> str | None:
    rule = FIELD_RULES[key]
    if v is None:
        return None if rule["nullable"] else "null not allowed"
    kind = rule["kind"]
    if kind == "category":
        return None if isinstance(v, str) else "not a string"
    if isinstance(v, bool):
        return "boolean sent; the API takes numbers"
    if not isinstance(v, (int, float)):
        return "not a number"
    if kind in ("int", "binary") and not isinstance(v, int):
        return "not an integer"
    if kind == "binary" and v not in (0, 1):
        return "not 0/1"
    if kind == "share" and not 0 <= v <= 1:
        return "outside 0-1"
    if "min" in rule and v < rule["min"]:
        return f"below {rule['min']}"
    if "max" in rule and v > rule["max"]:
        return f"above {rule['max']}"
    return None


EARTH_MI = 6371008.8 / 1609.344


def miles(lon: float, lat: float, pts: np.ndarray) -> np.ndarray:
    """Great-circle miles from one point to an array of [lon, lat] (the same formula as frontend/lib/geo.ts)."""
    if not len(pts):
        return np.empty(0)
    p1, p2 = np.radians(lat), np.radians(pts[:, 1])
    a = np.sin((p2 - p1) / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(np.radians(pts[:, 0] - lon) / 2) ** 2
    return 2 * EARTH_MI * np.arcsin(np.sqrt(a))


def check_coverage(stores: list, tracts: dict, meta: dict, doc: dict) -> None:
    c = meta["coverage"]
    xy = lambda rows: np.array([r[-2:] for r in rows], dtype=float).reshape(-1, 2)
    nc, sc, conv = xy(doc["groceries"]), xy(doc["sc_groceries"]), xy(doc["convenience"])
    ids = np.array([r[0] for r in doc["groceries"]])
    ended = doc["n_grocery_ends_1mi_prior12m_points"]
    end_xy, end_ids = xy(ended), np.array([r[0] for r in ended])
    if len(set(ids)) != len(ids) or (len(nc), len(sc)) != (c["nc_groceries"], c["sc_groceries"]):
        fail("coverage.json grocery points: duplicate ids or counts differ from meta")

    # ---- tract shares, flags
    everyone = np.vstack([nc, sc])
    diffs = []
    for f in tracts["features"]:
        p = f["properties"]
        geom = shapely.from_geojson(json.dumps(f["geometry"]))
        x0, y0, x1, y1 = geom.bounds
        gx, gy = np.meshgrid(np.linspace(x0, x1, 90), np.linspace(y0, y1, 90))
        inside = shapely.contains_xy(geom, gx.ravel(), gy.ravel())
        sx, sy = gx.ravel()[inside], gy.ravel()[inside]
        near_pts = everyone[(everyone[:, 0] > x0 - 0.03) & (everyone[:, 0] < x1 + 0.03) & (everyone[:, 1] > y0 - 0.02) & (everyone[:, 1] < y1 + 0.02)]
        covered = np.zeros(len(sx), dtype=bool)
        for lon, lat in near_pts:
            covered |= miles(lon, lat, np.column_stack([sx, sy])) <= c["radius_mi"]
        diffs.append(abs((1 - covered.mean()) - p["uncovered_share"]))
        pov, inc = p["inputs"]["pct_poverty"], p["inputs"]["median_hh_income"]
        tests = [None if pov is None else pov >= c["poverty_at_least"], None if inc is None else inc <= c["income_at_most_share_of_county"] * c["county_median_hh_income"]]
        want = True if True in tests else (None if None in tests else False)
        if p["low_income"] != want:
            fail(f"tract {p['geoid']}: low_income {p['low_income']} but the definition gives {want}")
        if p["low_income_uncovered"] != (want is True and p["uncovered_share"] > c["mostly_uncovered_over"]):
            fail(f"tract {p['geoid']}: highlight flag does not follow the rule")
        if not shapely.contains_xy(geom.buffer(0.0005), *p["center"]):
            fail(f"tract {p['geoid']}: center is outside the tract")
    worst, mean = max(diffs), float(np.mean(diffs))
    print(f"coverage shares vs an independent grid sample: max |diff| {worst:.3f}, mean {mean:.4f} over {len(diffs)} tracts")
    if worst > 0.025 or mean > 0.006:
        fail("uncovered shares disagree with the independent sample")
    if c["tracts_highlighted"] != sum(f["properties"]["low_income_uncovered"] for f in tracts["features"]):
        fail("meta highlighted-tract count differs")

    # ---- the simulator's way of computing inputs, against the stores' own inputs
    n = 0
    off = {k: 0 for k in ("n_grocery_05mi", "n_grocery_1mi", "n_convenience_1mi", "n_grocery_ends_1mi_prior12m", "dist_other_grocery_jan1_mi")}
    for s in stores:
        if s["lat"] is None:
            continue
        n += 1
        other = ids != s["record_id"]
        d = miles(s["lon"], s["lat"], nc[other])
        got = {"n_grocery_05mi": int((d <= 0.5).sum()), "n_grocery_1mi": int((d <= 1.0).sum()),
               "n_convenience_1mi": int((miles(s["lon"], s["lat"], conv) <= 1.0).sum()),
               "n_grocery_ends_1mi_prior12m": int((miles(s["lon"], s["lat"], end_xy[end_ids != s["record_id"]]) <= 1.0).sum())}
        for k, v in got.items():
            off[k] += s["inputs"][k] is not None and v != s["inputs"][k]
        want_d = s["inputs"]["dist_other_grocery_jan1_mi"]
        off["dist_other_grocery_jan1_mi"] += want_d is not None and abs(d.min() - want_d) > 0.01
    print(f"simulator input method vs the {n} mapped stores' own inputs, stores that differ: {off}")
    if any(v > 0.02 * n for v in off.values()):
        fail("the simulator's input method does not reproduce the stores' inputs")


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--dir", default=str(DATA), help="export folder (default frontend/public/data)")
    folder = Path(ap.parse_args().dir)
    meta_path = folder / "meta.json"
    stores_only = meta_path.exists() and bool(json.loads(meta_path.read_text(encoding="utf-8")).get("stores_only"))
    names = ("stores.json", "meta.json") if stores_only else ("stores.json", "tracts.geojson", "meta.json", "coverage.json")
    files = {n: folder / n for n in names}
    for n, p in files.items():
        if not p.exists():
            fail(f"{n} missing; run 01_export_site_data.py")
    if failures:
        sys.exit(1)
    stores_doc = json.loads(files["stores.json"].read_text(encoding="utf-8"))
    meta = json.loads(files["meta.json"].read_text(encoding="utf-8"))
    stores = stores_doc["stores"]
    tracts = None if stores_only else json.loads(files["tracts.geojson"].read_text(encoding="utf-8"))
    cover = {} if stores_only else json.loads(files["coverage.json"].read_text(encoding="utf-8"))

    # ---- the export script's own test-file whitelist
    for c in export.TEST_COLUMNS:
        if c.startswith(export.FORBIDDEN_PREFIXES) or ("date" in c and c != "auth_date_placeholder") or c.endswith("_end"):   # the placeholder flag is a 0/1 model input
            fail(f"TEST_COLUMNS contains {c}")

    # ---- 1. test reservation: keys and dates
    for fname, doc in (("stores.json", stores_doc), ("coverage.json", cover)):
        for path, key in walk_keys(doc):
            if key in ALLOWED_STORE_KEYS:
                continue
            if set(re.split(r"[_\W]+", key.lower())) & FORBIDDEN_TOKENS:
                fail(f"{fname}: forbidden key {path}")
    for path, key in walk_keys(tracts or {}):
        if key in ("exit_share_0821",):          # train+validation shading, 2008-2021 only (checked below)
            continue
        if set(re.split(r"[_\W]+", key.lower())) & FORBIDDEN_TOKENS:
            fail(f"tracts.geojson: forbidden key {path}")
    year = meta["score_year"]
    allowed_dates = {f"{year}-01-01", str(DATA_THROUGH), meta["acs"]["release_date"]}
    for n, p in files.items():
        for d in set(re.findall(r"\d{4}-\d{2}-\d{2}", p.read_text(encoding="utf-8"))):
            if d not in allowed_dates:
                fail(f"{n}: unexpected date {d}")
    if year not in export.SCORE_YEARS or stores_doc["score_year"] != year or {s["inputs"]["year"] for s in stores} != {year} or meta["scored_on"] != f"{year}-01-01":
        fail(f"stores.json / meta.json must hold the {year} cohort only")
    if stores_only:
        api_readiness(stores, meta)
        return finish(stores, meta, None, stores_only)
    # the site's hard-coded facts must match the export (frontend/lib/site.ts)
    site_ts = (ROOT / "frontend" / "lib" / "site.ts").read_text(encoding="utf-8")
    m_year = re.search(r"export const SCORE_YEAR = (\d{4});", site_ts)
    m_acs = re.search(r'export const ACS_YEARS = "(\d{4})–(\d{4})";', site_ts)
    if not m_year or int(m_year.group(1)) != year:
        fail(f"frontend/lib/site.ts SCORE_YEAR {m_year and m_year.group(1)} != meta.score_year {year}")
    if not m_acs or f"{m_acs.group(1)}-{m_acs.group(2)}" != meta["acs"]["vintage"]:
        fail(f"frontend/lib/site.ts ACS_YEARS {m_acs and m_acs.groups()} != meta.acs.vintage {meta['acs']['vintage']}")
    m_fc = re.search(r"export const FORECAST_NOTE =\s*`([^`]*)`;", site_ts)
    if year > max(export.TEST_YEARS) and not (m_fc and "Outcomes not yet known" in m_fc.group(1)):
        fail("frontend/lib/site.ts needs FORECAST_NOTE ('... Outcomes not yet known.') for a forecast score year")
    for k, hi in (("shading", meta["shading"]["years"][1]), ("type_rates", meta["type_rates"]["years"][1]), ("past_exit_gap", meta["past_exit_gap"]["years"][1])):
        if hi > 2021:
            fail(f"meta.{k} uses years after 2021")
    if meta["pie"]["through"] > str(DATA_THROUGH):
        fail("pie counts ends after the data cut-off")

    api_readiness(stores, meta)
    consistency(tracts, meta)
    check_coverage(stores, tracts, meta, cover)
    finish(stores, meta, tracts, stores_only)


def api_readiness(stores: list, meta: dict) -> None:
    # ---- 2. API readiness
    expected = set(export.API_INPUTS)
    ids = [s["record_id"] for s in stores]
    if len(ids) != len(set(ids)):
        fail("duplicate record_id")
    for s in stores:
        if set(s["inputs"]) != expected:
            fail(f"{s['record_id']}: inputs keys differ from the API's 22 keys")
            continue
        problems = {k: m for k in expected if (m := valid_value(k, s["inputs"][k]))}
        if s["scorable"] and problems:
            fail(f"{s['record_id']} flagged scorable but API would reject: {problems}")
        if not s["scorable"] and not problems:
            fail(f"{s['record_id']} flagged unscorable but passes the rules")
        if len(s["alternatives"]) > 2 or any(a["record_id"] == s["record_id"] for a in s["alternatives"]):
            fail(f"{s['record_id']}: bad alternatives")
        if s["lat"] is not None and not (34.9 < s["lat"] < 35.6 and -81.1 < s["lon"] < -80.5):
            fail(f"{s['record_id']}: coordinates outside Mecklenburg")
    if meta["counts"]["stores_scorable"] != sum(s["scorable"] for s in stores):
        fail("meta scorable count disagrees with stores.json")


def consistency(tracts: dict, meta: dict) -> None:
    # ---- 3. consistency with the train+validation parquet
    tv = pq.read_table(PROCESSED / "store_year_trainval.parquet", columns=["year", "county", "tract_geoid_2020"]).to_pandas()
    if tv["year"].max() > 2021:
        fail("trainval parquet has cohorts after 2021")
    # Two Record IDs filed under Mecklenburg sit in a Cabarrus County tract (37025...); their 13 store-years have no tract to shade here.
    n_meck = int(((tv["county"] == "MECKLENBURG") & (tv["year"] >= 2008) & tv["tract_geoid_2020"].str.startswith("37119", na=False)).sum())
    n_tract = sum(f["properties"]["store_years_0821"] for f in tracts["features"])
    if n_meck != n_tract:
        fail(f"tract store-years {n_tract} != Mecklenburg train+validation store-years {n_meck}")
    for f in tracts["features"]:
        p = f["properties"]
        # the tract picker on the Check page sends these straight to the API: each must pass the API's own rule for its field
        if set(p["inputs"]) != set(export.TRACT_INPUT_KEYS):
            fail(f"tract {p['geoid']}: input keys differ")
        for k, v in p["inputs"].items():
            if (m := valid_value(k, v)):
                fail(f"tract {p['geoid']} {k}: {m}")
        if (p["shade_status"] == "ok") != (p["exit_share_0821"] is not None):
            fail(f"tract {p['geoid']}: shade_status and exit_share disagree")
        if p["shade_status"] == "ok" and p["store_years_0821"] < meta["shading"]["min_store_years"]:
            fail(f"tract {p['geoid']}: shaded below the store-year threshold")
    for t, v in meta["type_rates"]["by_type"].items():
        if abs(v["exits"] / v["store_years"] - v["rate"]) > 1e-4:
            fail(f"rate for {t} is inconsistent")
    for scope in ("statewide", "mecklenburg"):
        pie = meta["pie"][scope]
        if sum(pie[k]["n"] for k in ("other_exit", "batch", "ownership_change")) != pie["ended"]:
            fail(f"pie {scope} does not add up")


def finish(stores: list, meta: dict, tracts: dict | None, stores_only: bool) -> None:
    if failures:
        print(f"\n{len(failures)} problem(s)")
        sys.exit(1)
    what = f"{meta['score_year']} stores-only export" if stores_only else f"{len(tracts['features'])} tracts"
    print(f"OK: {len(stores)} stores ({meta['counts']['stores_scorable']} scorable), {what}; no outcome, label or end date in the export; "
          f"every scorable record passes the API's rules")


if __name__ == "__main__":
    main()
