"""00b: download ONE extra ACS vintage, 2019-2023, for the 2025/2026 website cohorts. Existing ACS files are not touched.

Reads : .env (CENSUS_API_KEY); src/prep/reference/release_dates.csv; the two TIGER tract shapefiles (GEOID check)
Writes: data/raw/acs/acs5_2023_nc_tract.csv     the same tables and variables as 00_download_acs.py, exactly as returned + geoid
        data/raw/acs/acs5_2023_nc_county.csv    B19013 (median household income) for every NC county (website low-income flag)
        data/raw/acs/manifest_2023.json         this vintage's manifest entry, in the same shape as manifest.json's entries

Why a separate script and a sidecar manifest: 00_download_acs.py re-fetches every vintage and rewrites manifest.json, which would change
files the frozen model-v1 results were built from. This script imports 00's own functions and variable list (so the request is identical),
refuses to overwrite an existing output, and leaves manifest.json alone. Readers that need 2019-2023 merge the sidecar
(src/prep/acs_extra.py).

Timing (hard rule 2): 2019-2023 was released 2024-12-12, so it is the latest vintage before Jan 1 2025 AND Jan 1 2026 (2020-2024 came out
2026-01-29, after Jan 1 2026; release_dates.csv lists it so the exclusion is explicit).
"""

import importlib
import json
import os
from datetime import datetime, timezone

import geopandas as gpd
import pandas as pd
import requests

from common import RAW, ensure_dirs, load_env, load_release_dates

base = importlib.import_module("00_download_acs")   # fetch(), available_variables(), geoid_match(), FEATURE_VARS, BIAS_ONLY_VARS, thresholds

END = 2023
OUT_DIR = RAW / "acs"
TRACT_CSV = OUT_DIR / f"acs5_{END}_nc_tract.csv"
COUNTY_CSV = OUT_DIR / f"acs5_{END}_nc_county.csv"
SIDE_MANIFEST = OUT_DIR / f"manifest_{END}.json"


def main() -> None:
    ensure_dirs()
    load_env()
    key = os.environ.get("CENSUS_API_KEY", "").strip()
    if not key:
        raise SystemExit("CENSUS_API_KEY is not set (put it in .env)")
    for p in (TRACT_CSV, COUNTY_CSV, SIDE_MANIFEST):
        if p.exists():
            raise SystemExit(f"{p.name} already exists; this script never overwrites (delete it by hand to re-fetch)")
    rel = load_release_dates()
    rel = rel[rel["dataset"] == "acs5"].set_index("end_year")
    if END not in rel.index:
        raise SystemExit(f"No cited release date for ACS vintage ending {END} in release_dates.csv")
    r = rel.loc[END]

    variables = [v for vs in base.FEATURE_VARS.values() for v in vs] + [v for vs in base.BIAS_ONLY_VARS.values() for v in vs]
    have = base.available_variables(END, variables)
    missing = [v for v in variables if v not in have]
    df = base.fetch(END, have, key)

    shp = {"2010": set(gpd.read_file(RAW / "tl_2010_37_tract10.shp")["GEOID10"]), "2020": set(gpd.read_file(RAW / "tl_2020_37_tract.shp")["GEOID"])}
    ids = set(df["geoid"])
    m = {v: base.geoid_match(ids, s) for v, s in shp.items()}
    on = {v: (m[v][0] >= base.MATCH_THRESHOLD and m[v][1] >= base.COVER_THRESHOLD) for v in m}
    geography = "2010" if on["2010"] else "2020" if on["2020"] else "neither (not 2010 or 2020 tracts)"
    assert geography == "2020", f"2019-2023 should be on 2020 tracts, measured: {m}"
    assert not missing, f"variables not published in {END}: {missing}"

    # county medians (same request as src/site/00_download_county_income.py, for this vintage)
    params = {"get": "NAME,B19013_001E", "for": "county:*", "in": "state:37", "key": key}
    try:
        cr = requests.get(base.API.format(year=END), params=params, timeout=60)
        cr.raise_for_status()
        rows = cr.json()
    except (requests.RequestException, ValueError) as e:
        raise SystemExit(f"Census API county request failed: {str(e).replace(key, '***')}") from None
    county = pd.DataFrame(rows[1:], columns=rows[0])
    county["geoid"] = county["state"] + county["county"]
    assert len(county) == 100 and "37119" in set(county["geoid"]), f"expected 100 NC counties, got {len(county)}"

    df.to_csv(TRACT_CSV, index=False)
    county[["geoid", "NAME", "B19013_001E"]].to_csv(COUNTY_CSV, index=False)
    entry = {
        "end_year": END,
        "url": base.API.format(year=END) + "?get=NAME,<variables>&for=tract:*&in=state:37&in=county:*",
        "retrieved_at_utc": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "rows": len(df),
        "variables_unavailable": missing,
        "release_date": r["release_date"].date().isoformat(),
        "release_date_kind": r["date_kind"],
        "release_source_url": r["source_url"],
        "release_corroboration_url": None if pd.isna(r["corroboration_url"]) else r["corroboration_url"],
        "release_note": None if pd.isna(r["note"]) else r["note"],
        "geoid_match": {v: {"acs_tracts_in_shapefile": round(m[v][0], 4), "shapefile_tracts_covered": round(m[v][1], 4)} for v in m},
        "acs_on_2010_tracts": on["2010"],
        "acs_on_2020_tracts": on["2020"],
        "tract_geography": geography,
        "county_file": COUNTY_CSV.name,
        "written_by": "src/prep/00b_download_acs_2023.py (sidecar; manifest.json untouched)",
    }
    SIDE_MANIFEST.write_text(json.dumps({"vintages": {f"{END - 4}-{END}": entry}}, indent=2), encoding="utf-8")
    print(f"{END - 4}-{END}: {len(df)} tracts; in 2010 shp {m['2010'][0]:.1%} covers {m['2010'][1]:.1%}; in 2020 shp {m['2020'][0]:.1%} covers {m['2020'][1]:.1%}; "
          f"geography {geography}; release {entry['release_date']}; Mecklenburg county median {county.set_index('geoid').at['37119', 'B19013_001E']}")


if __name__ == "__main__":
    main()
