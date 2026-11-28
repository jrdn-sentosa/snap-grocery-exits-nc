"""The website's 1-mile coverage layer: which SNAP stores count on the score date, and how much of each tract is beyond 1 mile.

Used by 01_export_site_data.py. This is OUR measure (straight-line distance, share of tract AREA), not USDA's food-desert
designation. Only authorization status ON the score date (and, for one model input, grocery ends in the year before it) is used;
no date is written to the export.

Two sets of grocery points, on purpose:
  * coverage uses every SNAP grocery authorized on Jan 1, 2024 in North Carolina AND South Carolina: Mecklenburg borders South
    Carolina, and a household near the line can shop on either side;
  * the model's inputs for a store added in the simulator use North Carolina only, exactly as the model was trained
    (src/prep/05_features.py), so SC stores never enter a score.
"""

import numpy as np
import pandas as pd
import geopandas as gpd
import shapely

MILE_M = 1609.344
RADIUS_MI = 1.00
POINT_BUFFER_MI = 6.0          # points this far outside the county still matter for circles, counts and nearest distance
MOSTLY_UNCOVERED = 0.5         # "mostly outside 1-mile coverage": more than half of the tract's area
POVERTY_AT_LEAST = 0.20        # low income: poverty rate at or above this ...
INCOME_AT_MOST = 0.80          # ... or median household income at or below this multiple of the county median
CRS_M = 32119                  # NC State Plane, metres (as in 05)
SNAP_CSV_NAME = "Historical SNAP Retailer Locator Data 2005-2025.csv"


def sc_groceries(raw_dir, score_date: pd.Timestamp, grocery_types) -> pd.DataFrame:
    """South Carolina grocery-type authorizations active on the score date, read from the national USDA file."""
    cols = ["Record ID", "Store Type", "State", "Latitude", "Longitude", "Authorization Date", "End Date"]
    df = pd.read_csv(raw_dir / SNAP_CSV_NAME, usecols=cols, dtype=str, keep_default_na=False, encoding="utf-8-sig")
    df = df[(df["State"].str.strip().str.upper() == "SC") & df["Store Type"].str.strip().isin(list(grocery_types))]
    start = pd.to_datetime(df["Authorization Date"].str.strip().replace("", None), format="%m/%d/%Y", errors="raise")
    end = pd.to_datetime(df["End Date"].str.strip().replace("", None), format="%m/%d/%Y", errors="raise")
    active = (start.isna() | (start <= score_date)) & (end.isna() | (end >= score_date))
    out = pd.DataFrame({"latitude": pd.to_numeric(df["Latitude"], errors="coerce"), "longitude": pd.to_numeric(df["Longitude"], errors="coerce")})[active]
    # same bounding idea as 02_clean for NC: drop coordinates that cannot be in South Carolina
    ok = out["latitude"].between(31.9, 35.3) & out["longitude"].between(-83.5, -78.4)
    return out[ok].drop_duplicates()


def near(points: pd.DataFrame, area, buffer_mi: float = POINT_BUFFER_MI) -> pd.DataFrame:
    """Points within `buffer_mi` of the area (a shapely geometry in CRS_M)."""
    if not len(points):
        return points
    xy = gpd.GeoSeries(gpd.points_from_xy(points["longitude"], points["latitude"]), crs=4326, index=points.index).to_crs(CRS_M)
    return points[shapely.dwithin(xy.values, area, buffer_mi * MILE_M)]


def uncovered_share(tracts: gpd.GeoDataFrame, groceries: pd.DataFrame) -> pd.Series:
    """Share of each tract's area (TIGER polygon, water included) more than RADIUS_MI from every point, by GEOID."""
    t = tracts.to_crs(CRS_M)
    xy = gpd.GeoSeries(gpd.points_from_xy(groceries["longitude"], groceries["latitude"]), crs=4326).to_crs(CRS_M)
    covered = shapely.union_all(shapely.buffer(xy.values, RADIUS_MI * MILE_M, quad_segs=64))
    area = t.geometry.area
    share = shapely.area(shapely.difference(t.geometry.values, covered)) / area.values
    return pd.Series(np.clip(share, 0, 1), index=t["GEOID"].values)


def low_income(poverty, income, county_median) -> bool | None:
    """True if either test is met; False only if both could be checked and neither is met; otherwise None (unknown)."""
    tests = [None if pd.isna(poverty) else bool(poverty >= POVERTY_AT_LEAST),
             None if pd.isna(income) else bool(income <= INCOME_AT_MOST * county_median)]
    if any(t is True for t in tests):
        return True
    return None if any(t is None for t in tests) else False


def point_rows(df: pd.DataFrame, with_id: bool) -> list[list]:
    """Compact [record_id?, lon, lat] rows, sorted so the export is stable."""
    cols = (["record_id"] if with_id else []) + ["longitude", "latitude"]
    rows = [([str(r[0])] if with_id else []) + [round(float(r[-2]), 6), round(float(r[-1]), 6)] for r in df[cols].itertuples(index=False)]
    return sorted(rows)
