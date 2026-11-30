"""Recompute the website's what-if coverage shares in Python and compare them with what the browser showed.

    uv run python src/site/03_check_scenario_shares.py results.json

The browser adjusts the exported shares by the area a scenario covers or uncovers, measured on the simplified map polygons. Here
every tract is recomputed from scratch with the export's own function (coverage.uncovered_share) on full-resolution TIGER polygons,
using the committed grocery points with the scenario applied: one store removed or added, or (kind "scenario") several stores removed
and several added at once. A multi-change scenario is recomputed from the combined set of stores, never by adding up single changes, so
it checks that the browser does the same (e.g. two neighboring closures that only leave a gap together).

The browser results come from frontend/tests/scenario-shares.mjs, which runs the scenarios on the site and reads the map.

results.json: [{"kind": "close", "record_id": "...", "label": "...", "shares": {geoid: share}, "flagged": [geoid]},
               {"kind": "add", "lon": -80.9, "lat": 35.2, ...},
               {"kind": "scenario", "closed": ["record id", ...], "added": [[lon, lat], ...], ...}]
`shares` and `flagged` are read from the map after the scenario; an entry with kind "none" is the map with no scenario.
Needs data/raw/ (the 2020 tract shapefile). Exits non-zero if any share differs by more than TOLERANCE or any highlight differs.
"""

import json
import sys
from pathlib import Path

import geopandas as gpd
import pandas as pd

sys.path.insert(0, str(Path(__file__).resolve().parent))
import coverage as cov  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "frontend" / "public" / "data"
# One percentage point of a tract's area. The two methods are not identical: the browser measures the changed area on the simplified map
# polygons with spherical (great-circle) circles, this script on full-resolution polygons in NC State Plane. Largest difference seen
# on the examples of 2026-11-29: 0.0067.
TOLERANCE = 0.01
COUNTY_FIPS = "119"


def main() -> None:
    results = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    points = json.loads((PUBLIC / "coverage.json").read_text(encoding="utf-8"))
    props = {f["properties"]["geoid"]: f["properties"] for f in json.loads((PUBLIC / "tracts.geojson").read_text(encoding="utf-8"))["features"]}
    threshold = json.loads((PUBLIC / "meta.json").read_text(encoding="utf-8"))["coverage"]["mostly_uncovered_over"]
    full = gpd.read_file(ROOT / "data" / "raw" / "tl_2020_37_tract.shp")
    full = full[full["COUNTYFP"] == COUNTY_FIPS][["GEOID", "geometry"]]

    def shares(nc: list, added: list | None = None) -> pd.Series:
        """Uncovered shares with the NC points `nc`, all SC points and the added [lon, lat] points, recomputed from scratch."""
        rows = [(r[2], r[1]) for r in nc] + [(r[1], r[0]) for r in points["sc_groceries"]] + [(a[1], a[0]) for a in (added or [])]
        return cov.uncovered_share(full, pd.DataFrame(rows, columns=["latitude", "longitude"]))

    base = shares(points["groceries"])
    failed = False
    for r in results:
        if r["kind"] == "close":
            want = shares([g for g in points["groceries"] if g[0] != r["record_id"]])
        elif r["kind"] == "add":
            want = shares(points["groceries"], [[r["lon"], r["lat"]]])
        elif r["kind"] == "scenario":   # several changes at once: all closed stores removed and all added stores included together
            want = shares([g for g in points["groceries"] if g[0] not in set(r["closed"])], r["added"])
        else:
            want = base
        got = pd.Series({k: float(v) for k, v in r["shares"].items()}).reindex(want.index)
        assert got.notna().all() and len(got) == len(props), "the browser results do not cover every tract"
        diff = (got - want.round(4)).abs()
        flags = {g for g in want.index if props[g]["low_income"] is True and round(float(want[g]), 4) > threshold}
        changed = (want.round(4) - base.round(4)).abs() > 0.00005
        wrong = sorted(flags ^ set(r["flagged"]))
        print(f"{r['label']}: {int(changed.sum())} tracts change in Python; max |share diff| {diff.max():.4f} (all {len(diff)} tracts), "
              f"on changed tracts {diff[changed].max() if changed.any() else 0:.4f}; highlighted {len(r['flagged'])} browser / {len(flags)} Python"
              + (f"; DIFFER on {wrong}" if wrong else ""))
        for g in want.index[changed]:
            print(f"    {props[g]['name']}: before {props[g]['uncovered_share']:.4f}, browser {got[g]:.4f}, Python {want[g]:.4f}")
        failed |= bool(diff.max() > TOLERANCE or wrong)
    print("FAIL" if failed else f"PASS: every share within {TOLERANCE} and every highlight identical")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
