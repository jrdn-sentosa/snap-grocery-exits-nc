"""Export what actually happened to each Mecklenburg store in the 2022, 2023 and 2024 cohorts, for the website's year control.

Run (after 01_export_site_data.py --stores-only for those years):  uv run python src/site/04_export_outcomes.py
Reads : data/processed/store_year_test.parquet, columns record_id, year, county, exit_12m ONLY
        frontend/public/data/years/{year}/stores.json (the stores shown for that year)
Writes: frontend/public/data/years/{year}/outcomes.json, {"record_id": 0 or 1} for every store in that year's stores.json

Why this is allowed now. The 2022-2024 cohorts were the reserved test set; their single planned evaluation ran on 2026-11-28 (D6), its
predictions are published (docs/test_predictions.parquet), and the project owner approved showing per-store outcomes on 2026-11-30. The
model, settings, tiers and labels stay frozen; nothing here feeds back into them. Logged in docs/test_reservation_log.md.

What is written, and what is not:
  * the primary label exit_12m per store: 1 = lost SNAP authorization within the 12 months after Jan 1 of that year (an ownership change
    is not an exit; administrative batch ends count). Nothing else from the test file: no strict label, batch flag, end date or QA column.
  * no count, rate or other summary of outcomes is computed or written; the site shows the yes/no beside each store and nothing aggregated.
  * never for 2025 (the late-2025 records are incomplete) or 2026 (the year has not happened): asserted.
"""

import json
import sys
from pathlib import Path

import pyarrow.parquet as pq

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "prep"))
from common import PROCESSED, ROOT, TEST_YEARS  # noqa: E402

YEARS_DIR = ROOT / "frontend" / "public" / "data" / "years"
COLUMNS = ["record_id", "year", "county", "exit_12m"]
DEFINITION = ("Lost SNAP authorization within the 12 months after Jan 1 of that year (exit_12m: ownership changes are not counted as exits; "
              "administrative batch deauthorizations are).")


def main() -> None:
    t = pq.read_table(PROCESSED / "store_year_test.parquet", columns=COLUMNS).to_pandas()
    assert list(t.columns) == COLUMNS and set(t["year"]) <= set(TEST_YEARS)
    for year in TEST_YEARS:
        assert year <= 2024, "outcomes are exported for 2022-2024 only"
        shown = json.loads((YEARS_DIR / str(year) / "stores.json").read_text(encoding="utf-8"))
        assert shown["score_year"] == year
        ids = [s["record_id"] for s in shown["stores"]]
        rows = t[(t["year"] == year) & (t["county"] == "MECKLENBURG")]
        lab = dict(zip(rows["record_id"].astype(str), rows["exit_12m"].astype(int)))
        missing = [i for i in ids if i not in lab]
        assert not missing, f"{year}: {len(missing)} stores on the site have no row in the test file: {missing[:5]}"
        assert set(lab.values()) <= {0, 1}
        doc = {"year": year, "label": "exit_12m", "definition": DEFINITION, "outcomes": {i: lab[i] for i in sorted(ids)}}
        (YEARS_DIR / str(year) / "outcomes.json").write_text(json.dumps(doc, separators=(",", ":")), encoding="utf-8")
        print(f"{year}: outcomes.json for {len(ids)} stores")          # deliberately no counts of exits
    for year in (2025, 2026):
        assert not (YEARS_DIR / str(year) / "outcomes.json").exists(), f"{year} must not have an outcomes file"


if __name__ == "__main__":
    main()
