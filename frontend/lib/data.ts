"use client";

import { getModelInfo, predict } from "./api";
import { createResource, useResource, type Resource } from "./resource";
import type { Coverage, Meta, ModelInfo, OutcomesFile, Prediction, StoresFile, TractsFile, YearMeta } from "./types";
import { DEFAULT_YEAR, OUTCOME_YEARS, YEARS, type Year } from "./years";

async function json<T>(path: string): Promise<T> {
  const res = await fetch(path);
  if (!res.ok) throw new Error(`Could not load ${path} (${res.status})`);
  return (await res.json()) as T;
}

/** Static site data (public/data, written by src/site/01_export_site_data.py). Jan 1, 2026 is the root export (the full one: tracts,
 *  coverage, simulator); the other years of the year control are stores-only exports in public/data/years/<year>/. Same origin. */
const yearDir = (y: Year) => (y === DEFAULT_YEAR ? "/data" : `/data/years/${y}`);

// one fetch per file, shared by every resource that needs it (reset after a failure so Try again refetches)
const cache = new Map<string, Promise<unknown>>();
function once<T>(path: string): Promise<T> {
  let p = cache.get(path) as Promise<T> | undefined;
  if (!p) {
    p = json<T>(path);
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p;
}
const storesOf = async (y: Year) => (await once<StoresFile>(`${yearDir(y)}/stores.json`)).stores;

/** Scores for every scorable Mecklenburg store of a year, one batched POST /predict, keyed by Record ID. Shared promise per year so the
 *  page's list and the five-year trend chart send the same request once. */
export type Scores = Map<string, Prediction>;
const scorePromises = new Map<Year, Promise<Scores>>();
function scoresOf(y: Year, onSlow: () => void): Promise<Scores> {
  let p = scorePromises.get(y);
  if (!p) {
    p = (async () => {
      const stores = (await storesOf(y)).filter((s) => s.scorable);
      const preds = await predict(
        stores.map((s) => s.inputs),
        { onSlow },
      );
      return new Map(stores.map((s, i) => [s.record_id, preds[i]]));
    })();
    p.catch(() => scorePromises.delete(y));
    scorePromises.set(y, p);
  }
  return p;
}

const perYear = <T,>(load: (y: Year, onSlow: () => void) => Promise<T>) =>
  new Map<Year, Resource<T>>(YEARS.map((y) => [y, createResource<T>(({ onSlow }) => load(y, onSlow))]));

const storesR = perYear((y) => storesOf(y));
const scoresR = perYear((y, onSlow) => scoresOf(y, onSlow));
const yearMetaR = perYear((y) => once<YearMeta>(`${yearDir(y)}/meta.json`));
/** 2022-2024 only: whether each store lost SNAP within 12 months (src/site/04_export_outcomes.py). Other years resolve to null. */
const outcomesR = perYear((y) => (OUTCOME_YEARS.includes(y) ? once<OutcomesFile>(`${yearDir(y)}/outcomes.json`) : Promise.resolve(null)));

/** Per year, from the live scores of all five years: high-risk stores, and stores that would leave a gap if they closed (next SNAP grocery more
 *  than 1.00 mile away, rounded to two decimals: lib/format.isGap) broken down by predicted risk level. Unscored gap stores are counted apart. */
export interface GapByTier {
  total: number;
  high: number;
  medium: number;
  low: number;
  unscored: number;
}
export interface YearSummary {
  year: Year;
  high: number;
  gap: GapByTier;
  scored: number;
}
const trendR = createResource<YearSummary[]>(({ onSlow }) =>
  Promise.all(
    YEARS.map(async (year) => {
      const [stores, scores] = await Promise.all([storesOf(year), scoresOf(year, onSlow)]);
      const isGap = (m: number | null) => m != null && Math.round(m * 100) / 100 > 1;   // the site's gap rule (lib/format.isGap)
      const gapStores = stores.filter((s) => isGap(s.context.dist_next_grocery_mi));
      const tierOf = (id: string) => scores.get(id)?.tier;
      const gap: GapByTier = {
        total: gapStores.length,
        high: gapStores.filter((s) => tierOf(s.record_id) === "high").length,
        medium: gapStores.filter((s) => tierOf(s.record_id) === "medium").length,
        low: gapStores.filter((s) => tierOf(s.record_id) === "low").length,
        unscored: gapStores.filter((s) => !tierOf(s.record_id)).length,
      };
      return { year, high: stores.filter((s) => tierOf(s.record_id) === "high").length, gap, scored: scores.size };
    }),
  ),
);

const tractsResource = createResource<TractsFile>(() => json<TractsFile>("/data/tracts.geojson"));
const metaResource = createResource<Meta>(() => once<Meta>("/data/meta.json"));
const coverageResource = createResource<Coverage>(() => json<Coverage>("/data/coverage.json"));
const modelInfoResource = createResource<ModelInfo>(({ onSlow }) => getModelInfo({ onSlow }));

export const useStores = (y: Year = DEFAULT_YEAR) => useResource(storesR.get(y)!);
export const useScores = (y: Year = DEFAULT_YEAR) => useResource(scoresR.get(y)!);
export const useYearMeta = (y: Year = DEFAULT_YEAR) => useResource(yearMetaR.get(y)!);
export const useOutcomes = (y: Year = DEFAULT_YEAR) => useResource(outcomesR.get(y)!);
export const useTrend = () => useResource(trendR);
export const useTracts = () => useResource(tractsResource);
export const useMeta = () => useResource(metaResource);
export const useCoverage = () => useResource(coverageResource);
export const useModelInfo = () => useResource(modelInfoResource);
