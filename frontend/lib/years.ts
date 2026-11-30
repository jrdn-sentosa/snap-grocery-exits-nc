"use client";

/**
 * The year control (Store map and Highest risk): which Jan-1 cohort is shown. It lives in the URL (?year=2023) so links work; 2026 is the
 * default and is left out of the URL. Every year is scored by the same frozen model through the live API.
 * Outcome status: 2022-2024 happened and are shown (lost SNAP within 12 months: yes/no); 2025's records are incomplete; 2026 has not happened.
 */
import { useSyncExternalStore } from "react";
import { SCORE_YEAR } from "./site";

export const YEARS = [2022, 2023, 2024, 2025, 2026] as const;
export type Year = (typeof YEARS)[number];
export const DEFAULT_YEAR: Year = SCORE_YEAR as Year;
/** the only year with the food-desert layer and the what-if simulator (their data are exported for Jan 1, 2026 only) */
export const MAP_TOOLS_YEAR: Year = DEFAULT_YEAR;
export const OUTCOME_YEARS: readonly Year[] = [2022, 2023, 2024];

export const isYear = (v: unknown): v is Year => YEARS.includes(Number(v) as Year);
export const yearDate = (y: Year) => `Jan 1, ${y}`;

export type OutcomeStatus = "known" | "incomplete" | "not_yet";
export const outcomeStatus = (y: Year): OutcomeStatus => (OUTCOME_YEARS.includes(y) ? "known" : y === 2025 ? "incomplete" : "not_yet");
/** what a row's outcome cell says when no per-store yes/no is shown */
export const OUTCOME_UNKNOWN_TEXT: Record<Exclude<OutcomeStatus, "known">, string> = {
  incomplete: "Outcome not fully known (late-2025 records incomplete)",
  not_yet: "Outcome not yet known",
};

/** one line per year: what the scores are and whether the outcome is known */
export function yearNote(y: Year): string {
  const s = outcomeStatus(y);
  if (s === "not_yet") return `Predictions for ${y} (stores open on Jan 1, ${y}). Outcomes not yet known.`;
  if (s === "incomplete") return `Predictions for ${y} (stores open on Jan 1, ${y}). Outcome not fully known (late-2025 records incomplete).`;
  return `Predictions for ${y} (stores open on Jan 1, ${y}), shown with what happened: whether each store lost SNAP within 12 months.`;
}

// ---- URL state -----------------------------------------------------------------------------------------------------------------------
const EVENT = "snapshot:year";
function readYear(): Year {
  const v = new URLSearchParams(location.search).get("year");
  return isYear(v) ? (Number(v) as Year) : DEFAULT_YEAR;
}
function subscribe(cb: () => void) {
  window.addEventListener(EVENT, cb);
  window.addEventListener("popstate", cb);
  return () => {
    window.removeEventListener(EVENT, cb);
    window.removeEventListener("popstate", cb);
  };
}
/** the selected year (from ?year=, default 2026); SSR and the first paint use the default */
export const useYear = () => useSyncExternalStore(subscribe, readYear, () => DEFAULT_YEAR);

/** set ?year= (removed for the default), keeping the other query parameters, without a navigation */
export function setYear(y: Year, extra?: Record<string, string | null>) {
  const p = new URLSearchParams(location.search);
  if (y === DEFAULT_YEAR) p.delete("year");
  else p.set("year", String(y));
  for (const [k, v] of Object.entries(extra ?? {})) {
    if (v == null) p.delete(k);
    else p.set(k, v);
  }
  const qs = p.toString();
  history.replaceState(null, "", `${location.pathname}${qs ? `?${qs}` : ""}${location.hash}`);
  window.dispatchEvent(new Event(EVENT));
}

/** a link to a page with the year kept (default year left out) */
export const withYear = (path: string, y: Year) => (y === DEFAULT_YEAR ? path : `${path}${path.includes("?") ? "&" : "?"}year=${y}`);
