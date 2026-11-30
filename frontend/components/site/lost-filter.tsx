"use client";

import type { Row } from "@/lib/derived";

/** "Lost SNAP within 12 months" filter for the past years (2022-2024) of the year control. Filters by the observed outcome only; it does
 *  not mark any prediction as right or wrong. */
export type LostFilter = "all" | "yes" | "no";
export const LOST_LABEL = "Lost SNAP within 12 months";

export function lostMatch(row: Row, f: LostFilter): boolean {
  return f === "all" || (f === "yes" ? row.outcome === 1 : row.outcome === 0);
}

export function LostFilterSelect({ value, onChange, className }: { value: LostFilter; onChange: (f: LostFilter) => void; className?: string }) {
  return (
    <label className={`flex items-center gap-2 text-sm ${className ?? ""}`}>
      <span className="label-mono text-ink-2">{LOST_LABEL}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as LostFilter)} className="min-h-11 rounded-md border border-rule bg-paper-light px-2 text-sm">
        <option value="all">All</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </select>
    </label>
  );
}
