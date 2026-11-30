/**
 * How a scenario changes the coverage layer. Each tract's share of area beyond 1 mile starts from the exported value (worked out in
 * Python on full-resolution polygons) and moves by the share of the tract the WHOLE scenario newly uncovers (`lost`) minus the share it
 * newly covers (`gained`), both measured from the combined sets of stores in geo.scenarioChange, never by adding up single changes.
 * src/site/03_check_scenario_shares.py recomputes examples, including multi-change ones, from scratch in Python.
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

export function tractShifts(tracts: TractsFile, lost: Change, gained: Change, mostlyOver: number): TractShift[] {
  const up = new Map(lost.tracts.map((t) => [t.geoid, t.share]));
  const down = new Map(gained.tracts.map((t) => [t.geoid, t.share]));
  return tracts.features.flatMap(({ properties: p }) => {
    if (!up.has(p.geoid) && !down.has(p.geoid)) return [];
    // four decimals, as in the export, so the highlight rule is applied to the same precision
    const after = Math.round(Math.min(1, Math.max(0, p.uncovered_share + (up.get(p.geoid) ?? 0) - (down.get(p.geoid) ?? 0))) * 1e4) / 1e4;
    if (after === p.uncovered_share) return [];
    return [{ geoid: p.geoid, name: p.name, before: p.uncovered_share, after, flaggedBefore: p.low_income_uncovered, flaggedAfter: p.low_income === true && after > mostlyOver }];
  });
}
