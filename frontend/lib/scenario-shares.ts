/**
 * How a scenario changes the coverage layer. Each tract's share of area beyond 1 mile starts from the exported value (worked out in
 * Python on full-resolution polygons) and moves by the share of the tract that the scenario newly covers or uncovers (measured in
 * geo.ts, only on the tracts the 1-mile circle touches). src/site/03_check_scenario_shares.py recomputes the examples in Python.
 */
import type { Change } from "./geo";
import type { TractsFile } from "./types";

export interface TractShift {
  geoid: string;
  name: string;
  before: number;
  after: number;
  flaggedBefore: boolean;
  /** low income and more than `mostlyOver` of the area beyond 1 mile, in the scenario */
  flaggedAfter: boolean;
}

export function tractShifts(tracts: TractsFile, change: Change, kind: "add" | "close", mostlyOver: number): TractShift[] {
  const moved = new Map(change.tracts.map((t) => [t.geoid, t.share]));
  const sign = kind === "add" ? -1 : 1; // a new store shrinks the uncovered share; a closure grows it
  return tracts.features.flatMap(({ properties: p }) => {
    const share = moved.get(p.geoid);
    if (share == null) return [];
    // four decimals, as in the export, so the highlight rule is applied to the same precision
    const after = Math.round(Math.min(1, Math.max(0, p.uncovered_share + sign * share)) * 1e4) / 1e4;
    if (after === p.uncovered_share) return [];
    return [{ geoid: p.geoid, name: p.name, before: p.uncovered_share, after, flaggedBefore: p.low_income_uncovered, flaggedAfter: p.low_income === true && after > mostlyOver }];
  });
}
