"""Download the county median household income the website's low-income tract flag compares against.

Run once, before 01_export_site_data.py:  uv run python src/site/00_download_county_income.py
Reads CENSUS_API_KEY from .env (as src/prep/00_download_acs.py does). Writes data/raw/acs/acs5_2022_nc_county.csv (gitignored):
ACS 2018-2022 5-year table B19013 (median household income, past 12 months) for every North Carolina county, the same vintage
as the tract values shown on the site (the latest released before the Jan 1, 2024 score date).
"""

import os
from pathlib import Path

import pandas as pd
import requests
from dotenv import load_dotenv

ROOT = Path(__file__).resolve().parents[2]
END_YEAR = 2022
OUT = ROOT / "data" / "raw" / "acs" / f"acs5_{END_YEAR}_nc_county.csv"


def main() -> None:
    load_dotenv(ROOT / ".env")
    key = os.environ.get("CENSUS_API_KEY", "").strip()
    if not key:
        raise SystemExit("CENSUS_API_KEY is not set (put it in .env)")
    params = {"get": "NAME,B19013_001E", "for": "county:*", "in": "state:37", "key": key}
    try:
        r = requests.get(f"https://api.census.gov/data/{END_YEAR}/acs/acs5", params=params, timeout=60)
        r.raise_for_status()
        rows = r.json()
    except (requests.RequestException, ValueError) as e:  # the URL in the message contains the key
        raise SystemExit(f"Census API request failed: {str(e).replace(key, '***')}") from None
    df = pd.DataFrame(rows[1:], columns=rows[0])
    df["geoid"] = df["state"] + df["county"]
    assert len(df) == 100 and "37119" in set(df["geoid"]), f"expected 100 NC counties, got {len(df)}"
    OUT.parent.mkdir(parents=True, exist_ok=True)
    df[["geoid", "NAME", "B19013_001E"]].to_csv(OUT, index=False)
    print(f"wrote {OUT.relative_to(ROOT)}; Mecklenburg median household income: {df.set_index('geoid').at['37119', 'B19013_001E']}")


if __name__ == "__main__":
    main()
