"use client";

import { useMemo, useRef, useState } from "react";
import { predict } from "./api";
import { countsAsCoverage, coverageChange, tractAt, type Change } from "./geo";
import { newStoreRecord, type NewStore } from "./new-store";
import type { Row } from "./derived";
import type { Coverage, Prediction, TractProps, TractsFile } from "./types";

export type Scenario = { kind: "close"; id: string } | { kind: "add"; store: NewStore };

export interface ScoreState {
  status: "loading" | "done" | "error";
  pred?: Prediction;
  error?: Error;
  /** the request is still waiting on a cold API */
  slow?: boolean;
}

export type ScenarioResult =
  | { kind: "close"; row: Row; change: Change; counted: boolean }
  | { kind: "add"; store: NewStore; tract: TractProps; change: Change }
  | { kind: "failed"; message: string };

/**
 * One scenario at a time. The map geometry is worked out here in the browser; only a newly added store is sent to the scoring API.
 * No other store is ever rescored: that would read as one store's opening or closing causing a change in another's risk.
 */
export function useSimulator(rows: Row[], tracts: TractsFile | undefined, cov: Coverage | undefined) {
  const [scenario, setScenario] = useState<Scenario | null>(null);
  const [score, setScore] = useState<ScoreState | null>(null);
  const run = useRef(0);

  const result = useMemo<ScenarioResult | null>(() => {
    if (!scenario || !tracts || !cov) return null;
    try {
      if (scenario.kind === "close") {
        const row = rows.find((r) => r.store.record_id === scenario.id);
        if (!row || row.store.lat == null || row.store.lon == null) return { kind: "failed", message: "This store has no map location." };
        const counted = countsAsCoverage(cov, scenario.id);
        const change = counted
          ? coverageChange([row.store.lon, row.store.lat], cov, tracts, scenario.id)
          : { areaSqMi: 0, snapHouseholds: 0, noCarHouseholds: 0, tractsMissingCounts: 0, tracts: [], geometry: null };
        return { kind: "close", row, change, counted };
      }
      const { store } = scenario;
      const tract = tractAt([store.lon, store.lat], tracts);
      if (!tract) return { kind: "failed", message: "That spot is outside Mecklenburg County." };
      return { kind: "add", store, tract, change: coverageChange([store.lon, store.lat], cov, tracts) };
    } catch {
      return { kind: "failed", message: "The map area could not be worked out for this spot. Reset and try a slightly different one." };
    }
  }, [scenario, rows, tracts, cov]);

  async function scoreStore(store: NewStore) {
    if (!tracts || !cov) return;
    const tract = tractAt([store.lon, store.lat], tracts);
    if (!tract) return;
    const mine = ++run.current;
    setScore({ status: "loading" });
    try {
      const [pred] = await predict([newStoreRecord(store, cov, tract)], { onSlow: () => mine === run.current && setScore({ status: "loading", slow: true }) });
      if (mine === run.current) setScore({ status: "done", pred });
    } catch (error) {
      if (mine === run.current) setScore({ status: "error", error: error instanceof Error ? error : new Error(String(error)) });
    }
  }

  return {
    scenario,
    result,
    score,
    close(id: string) {
      run.current++;
      setScore(null);
      setScenario({ kind: "close", id });
    },
    add(store: NewStore) {
      setScenario({ kind: "add", store });
      void scoreStore(store);
    },
    retryScore() {
      if (scenario?.kind === "add") void scoreStore(scenario.store);
    },
    reset() {
      run.current++;
      setScore(null);
      setScenario(null);
    },
  };
}
