"use client";

import { useMemo } from "react";
import { useMeta, useModelInfo, useOutcomes, useScores, useStores, useYearMeta } from "./data";
import { percentile, TIER_ORDER } from "./format";
import type { Meta, Prediction, Store, Tier } from "./types";
import { DEFAULT_YEAR, YEARS, type Year } from "./years";

/** How a store's predicted risk level differs from the previous year's list. A difference in the model's prediction, not an explanation. */
/** A score can be missing when the USDA data are incomplete (e.g. no chain size): "not_scored" = missing this year,
 *  "not_scored_before" = missing in the previous year. Either way there is no level to compare. */
export type Change = "new_store" | "new_high" | "up" | "down" | "same" | "not_scored" | "not_scored_before";
export const CHANGE_LABEL: Record<Change, string> = {
  new_store: "New store",
  new_high: "New to high risk",
  up: "Moved up",
  down: "Moved down",
  same: "No change",
  not_scored: "Not scored",
  not_scored_before: "Not scored in the previous year", // shown as "Not scored in <year>" by changeLabel()
};

export interface Row {
  store: Store;
  pred?: Prediction;
  /** share of scored Mecklenburg stores with a lower probability, whole percent */
  pct?: number;
  /** "typical" exit rate for this store type, 2012-2021 (meta.json) */
  typical?: number;
  /** 2022-2024 only: lost SNAP within 12 months (1) or not (0) */
  outcome?: 0 | 1;
  /** change of predicted risk level from the previous year's list (undefined for the first year shown) */
  change?: Change;
}

/** The words shown for a change; "Not scored in 2024" names the previous year. */
export const changeLabel = (c: Change, prevYear: number) => (c === "not_scored_before" ? `Not scored in ${prevYear}` : CHANGE_LABEL[c]);

export function changeOf(now: Tier | undefined, before: Tier | undefined, wasListed: boolean): Change {
  if (!wasListed) return "new_store";
  if (!now) return "not_scored";
  if (!before) return "not_scored_before";
  if (now === "high" && before !== "high") return "new_high";
  if (TIER_ORDER[now] < TIER_ORDER[before]) return "up";
  if (TIER_ORDER[now] > TIER_ORDER[before]) return "down";
  return "same";
}

/** Static store data of the year joined with the live scores, the type rates, the outcome (2022-2024) and the change from the previous year.
 *  Rows are sorted by probability, highest first; unscored stores last. `gone` lists the previous year's stores that are not on this year's list. */
export function useRows(year: Year = DEFAULT_YEAR) {
  const prevYear = (YEARS as readonly number[]).includes(year - 1) ? ((year - 1) as Year) : null;
  const stores = useStores(year);
  const scores = useScores(year);
  const meta = useMeta();
  const info = useModelInfo();
  const yearMeta = useYearMeta(year);
  const outcomes = useOutcomes(year);
  // the previous year's list and scores (the first year shown has none); the hooks run for a fixed year so their order never changes
  const prevStores = useStores(prevYear ?? year);
  const prevScores = useScores(prevYear ?? year);

  const rows = useMemo<Row[]>(() => {
    if (!stores.data) return [];
    const all = scores.data ? [...scores.data.values()].map((p) => p.probability) : [];
    const m: Meta | undefined = meta.data;
    const prevIds = prevYear && prevStores.data ? new Set(prevStores.data.map((s) => s.record_id)) : null;
    return stores.data
      .map((store) => {
        const pred = scores.data?.get(store.record_id);
        const o = outcomes.data?.outcomes[store.record_id];
        return {
          store,
          pred,
          pct: pred ? percentile(pred.probability, all) : undefined,
          typical: m?.type_rates.by_type[store.store_type]?.rate,
          outcome: o === 0 || o === 1 ? o : undefined,
          change: prevIds ? changeOf(pred?.tier, prevScores.data?.get(store.record_id)?.tier, prevIds.has(store.record_id)) : undefined,
        };
      })
      .sort((a, b) => (b.pred?.probability ?? -1) - (a.pred?.probability ?? -1));
  }, [stores.data, scores.data, meta.data, outcomes.data, prevYear, prevStores.data, prevScores.data]);

  const gone = useMemo<Store[]>(() => {
    if (!prevYear || !prevStores.data || !stores.data) return [];
    const ids = new Set(stores.data.map((s) => s.record_id));
    return prevStores.data.filter((s) => !ids.has(s.record_id));
  }, [prevYear, prevStores.data, stores.data]);

  return { rows, gone, prevYear, stores, scores, meta, info, yearMeta, outcomes };
}
