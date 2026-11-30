"use client";

import { useMemo, useRef, useState } from "react";
import { predict } from "./api";
import { countsAsCoverage, nextGroceryMi, scenarioChange, tractAt, type Change } from "./geo";
import { isGap } from "./format";
import { newStoreRecord, type NewStore } from "./new-store";
import type { Row } from "./derived";
import type { Coverage, LonLat, Prediction, TractProps, TractsFile } from "./types";

/** At most this many changes (stores added plus stores closed) in one scenario. */
export const MAX_CHANGES = 10;

export type ScenarioItem = { id: string; kind: "close"; recordId: string } | { id: string; kind: "add"; store: NewStore };

export interface ScoreState {
  status: "loading" | "done" | "error";
  pred?: Prediction;
  error?: Error;
  /** the request is still waiting on a cold API */
  slow?: boolean;
}

/** One change, with what the rest of the scenario means for it: the next SNAP grocery once every other change is applied. */
export type ItemResult =
  | { item: ScenarioItem & { kind: "close" }; row: Row; counted: boolean; nextMi: number | null; gap: boolean }
  | { item: ScenarioItem & { kind: "add" }; store: NewStore; tract: TractProps | undefined; nextMi: number | null; gap: boolean };

export type ScenarioResult =
  | { ok: true; lost: Change; gained: Change; items: ItemResult[]; added: number; closed: number }
  | { ok: false; message: string; items: ItemResult[]; added: number; closed: number };

let seq = 0;
const newId = () => `c${++seq}`;

/**
 * Several changes in one scenario (up to MAX_CHANGES): stores closed and stores added. The map geometry is worked out in the browser from
 * the combined sets (geo.scenarioChange). Only the added stores are sent to the scoring API, each once, with the score-date stores around
 * it. No other store is ever rescored: that would read as one store's opening or closing causing a change in another's risk.
 */
export function useSimulator(rows: Row[], tracts: TractsFile | undefined, cov: Coverage | undefined) {
  const [items, setItems] = useState<ScenarioItem[]>([]);
  const [scores, setScores] = useState<Record<string, ScoreState>>({});
  const live = useRef(new Set<string>());

  const result = useMemo<ScenarioResult | null>(() => {
    if (!items.length || !tracts || !cov) return null;
    const closedIds = items.flatMap((i) => (i.kind === "close" ? [i.recordId] : []));
    const addedAt = items.flatMap((i): LonLat[] => (i.kind === "add" ? [[i.store.lon, i.store.lat]] : []));
    const per: ItemResult[] = items.flatMap((item): ItemResult[] => {
      if (item.kind === "close") {
        const row = rows.find((r) => r.store.record_id === item.recordId);
        if (!row || row.store.lat == null || row.store.lon == null) return [];
        const nextMi = nextGroceryMi([row.store.lon, row.store.lat], cov, closedIds, addedAt, { id: item.recordId });
        return [{ item, row, counted: countsAsCoverage(cov, item.recordId), nextMi, gap: isGap(nextMi) }];
      }
      const at: LonLat = [item.store.lon, item.store.lat];
      const nextMi = nextGroceryMi(at, cov, closedIds, addedAt, { at });
      return [{ item, store: item.store, tract: tractAt(at, tracts), nextMi, gap: isGap(nextMi) }];
    });
    const counts = { added: addedAt.length, closed: closedIds.length };
    try {
      const { lost, gained } = scenarioChange(cov, tracts, closedIds, addedAt);
      return { ok: true, lost, gained, items: per, ...counts };
    } catch {
      return { ok: false, message: "The map area could not be worked out for this scenario. Remove the last change or try a slightly different spot.", items: per, ...counts };
    }
  }, [items, rows, tracts, cov]);

  async function scoreStore(id: string, store: NewStore) {
    if (!tracts || !cov) return;
    const tract = tractAt([store.lon, store.lat], tracts);
    if (!tract) return;
    live.current.add(id);
    const set = (s: ScoreState) => live.current.has(id) && setScores((m) => ({ ...m, [id]: s }));
    set({ status: "loading" });
    try {
      const [pred] = await predict([newStoreRecord(store, cov, tract)], { onSlow: () => set({ status: "loading", slow: true }) });
      set({ status: "done", pred });
    } catch (error) {
      set({ status: "error", error: error instanceof Error ? error : new Error(String(error)) });
    }
  }

  const full = items.length >= MAX_CHANGES;
  return {
    items,
    result,
    scores,
    full,
    isClosed: (recordId: string) => items.some((i) => i.kind === "close" && i.recordId === recordId),
    close(recordId: string) {
      if (full || items.some((i) => i.kind === "close" && i.recordId === recordId)) return;
      setItems((s) => [...s, { id: newId(), kind: "close", recordId }]);
    },
    add(store: NewStore) {
      if (full) return;
      const id = newId();
      setItems((s) => [...s, { id, kind: "add", store }]);
      void scoreStore(id, store);
    },
    remove(id: string) {
      live.current.delete(id);
      setItems((s) => s.filter((i) => i.id !== id));
      setScores(({ [id]: _drop, ...rest }) => rest); // eslint-disable-line @typescript-eslint/no-unused-vars
    },
    retryScore(id: string) {
      const it = items.find((i) => i.id === id);
      if (it?.kind === "add") void scoreStore(id, it.store);
    },
    reset() {
      live.current.clear();
      setItems([]);
      setScores({});
    },
  };
}
