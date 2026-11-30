/**
 * The request record for a store added in the simulator. It goes through the Check page's own input logic (blankForm, applyTract,
 * buildRecord); only the location-based counts are filled in here, with the model's definitions (src/prep/05_features.py): other
 * North Carolina SNAP stores authorized on the score date (lib/site.ts) within straight-line distance, and grocery exits nearby during the year before it.
 */
import { applyTract, blankForm, buildRecord, asRecord } from "./check";
import { miles } from "./geo";
import { SCORE_YEAR } from "./site";
import type { Coverage, LonLat, PredictRecord, StoreType, TractProps } from "./types";

export interface NewStore {
  lon: number;
  lat: number;
  storeType: StoreType;
  /** stores in the chain in North Carolina; 1 = independent */
  chainSize: number;
}

export function newStoreRecord(s: NewStore, cov: Coverage, tract: TractProps): PredictRecord {
  const here: LonLat = [s.lon, s.lat];
  const groceries = cov.groceries.map((g) => miles(here, [g[1], g[2]]));
  const within = (d: number[], r: number) => d.filter((x) => x <= r).length;
  const form = applyTract(blankForm(), tract);
  form.v.store_type = s.storeType;
  form.v.n_grocery_05mi = String(within(groceries, 0.5));
  form.v.n_grocery_1mi = String(within(groceries, 1));
  form.v.n_convenience_1mi = String(within(cov.convenience.map((p) => miles(here, p)), 1));
  form.v.n_grocery_ends_1mi_prior12m = String(within(cov.n_grocery_ends_1mi_prior12m_points.map((p) => miles(here, [p[1], p[2]])), 1));
  form.v.dist_other_grocery_jan1_mi = groceries.length ? String(Math.round(Math.min(...groceries) * 10000) / 10000) : "";
  form.chain = s.chainSize > 1;
  form.v.chain_size = String(s.chainSize);
  form.firstYear = String(SCORE_YEAR); // newly authorized on the score date: 0 years on SNAP
  return asRecord(buildRecord(form));
}
