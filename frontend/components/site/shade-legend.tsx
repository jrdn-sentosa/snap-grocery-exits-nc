import { COVERAGE_NOTE, SCORE_DATE } from "@/lib/site";
import { LOW_DATA_COLOR, MODE_TITLE, NO_SNAP_COLOR, SCALE_LABELS, SHADE_COLORS, type ShadeMode } from "@/lib/shading";

/** "Scenario: 2 stores added, 3 closed" (counts of the whole scenario) */
export function scenarioLabel({ added, closed }: { added: number; closed: number }): string {
  const stores = (n: number) => `${n} store${n === 1 ? "" : "s"}`;
  if (added && closed) return `Scenario: ${stores(added)} added, ${closed} closed`;
  return added ? `Scenario: ${stores(added)} added` : `Scenario: ${stores(closed)} closed`;
}

export function ShadeLegend({ mode, scenario, changed = 0, className }: { mode: ShadeMode; scenario?: { added: number; closed: number } | null; changed?: number; className?: string }) {
  return (
    <div className={`border border-ink bg-paper-light px-3 py-2 ${className ?? ""}`}>
      {scenario && (
        <div role="status" className="mb-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <p className="label-mono border-2 border-ink bg-lowers px-2 py-0.5 font-medium" data-scenario-label>{scenarioLabel(scenario)}</p>
          <p className="text-xs">
            {mode !== "desert" ? "Switch to “Food desert” to see coverage change." : changed ? `${changed} tract${changed === 1 ? "" : "s"} re-shaded. Reset restores ${SCORE_DATE}.` : "No tract’s share changes."}
          </p>
        </div>
      )}
      <p className="label-mono text-[0.625rem] text-ink-2">{MODE_TITLE[mode]}</p>
      <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
        <span className="flex items-center gap-1.5">
          Fewer
          <span className="flex" role="img" aria-label={`Scale from fewer to more: ${SCALE_LABELS[mode].join(", ")}`}>
            {SHADE_COLORS.map((c, i) => (
              <span key={c} title={SCALE_LABELS[mode][i]} className="h-3.5 w-6 border border-paper-light" style={{ background: c }} />
            ))}
          </span>
          More
        </span>
        {mode === "exits" && (
          <>
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 border border-rule" style={{ background: NO_SNAP_COLOR }} /> No SNAP grocery
            </span>
            <span className="flex items-center gap-1.5">
              <span className="size-3.5 border border-rule" style={{ background: `repeating-linear-gradient(45deg, ${LOW_DATA_COLOR} 0 3px, #cfc6b0 3px 5px)` }} /> Not enough data
            </span>
          </>
        )}
        {mode === "desert" && (
          <span className="flex items-center gap-1.5">
            <span aria-hidden className="size-3.5 border-[3px] border-ink bg-[radial-gradient(var(--ink)_1px,transparent_1.5px)] bg-[length:4px_4px]" /> Low income and over half of the area beyond 1 mile
          </span>
        )}
      </div>
      {mode === "desert" && (
        <>
          <p className="mt-1 text-xs font-medium">Our 1-mile measure, not USDA’s official designation.</p>
          <p className="mt-1 text-xs text-ink-2">{COVERAGE_NOTE}</p>
        </>
      )}
    </div>
  );
}
