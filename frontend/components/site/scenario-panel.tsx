"use client";

import { RotateCcw, X } from "lucide-react";
import { useEffect, useRef } from "react";
import { ApiErrorBanner, WakingNotice } from "@/components/site/api-banner";
import { CalibrationNote } from "@/components/site/calibration-note";
import { scenarioLabel } from "@/components/site/shade-legend";
import { Skeleton } from "@/components/ui/skeleton";
import { GAP_MILES, TIER_LABEL, TIER_TEXT, TYPE_SHORT, displayName, fmtInt, fmtMi, fmtPct, fmtRate } from "@/lib/format";
import type { Change } from "@/lib/geo";
import { MAX_CHANGES, type ItemResult, type ScenarioResult, type ScoreState } from "@/lib/simulator";
import type { TractShift } from "@/lib/scenario-shares";
import { ACS_YEARS, COVERAGE_NOTE, SCORE_DATE } from "@/lib/site";
import type { Meta } from "@/lib/types";

const sqMi = (a: number) => (a > 0 && a < 0.01 ? "under 0.01 sq mi" : `${a.toFixed(2)} sq mi`);
/** Whole percents, said to be approximate: the browser measures change on simplified tract outlines. */
const share = (v: number) => (v > 0 && v < 0.005 ? "under 1%" : `about ${Math.round(v * 100)}%`);
const households = (n: number) => (n === 0 ? "0" : n < 1 ? "fewer than 1" : `about ${fmtInt(n)}`);

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-rule py-1.5">
      <dt className="label-mono text-ink-2">{label}</dt>
      <dd className="text-right font-mono text-sm tabular-nums">{value}</dd>
    </div>
  );
}

function Totals({ title, change }: { title: string; change: Change }) {
  return (
    <dl className="mt-2">
      <Figure label={title} value={sqMi(change.areaSqMi)} />
      <Figure label="SNAP households (estimate)" value={households(change.snapHouseholds)} />
      <Figure label="No-car households (estimate)" value={households(change.noCarHouseholds)} />
    </dl>
  );
}

const itemTitle = (r: ItemResult) =>
  "row" in r ? `Closed: ${displayName(r.row.store.name)}` : `Added: ${TYPE_SHORT[r.store.storeType].toLowerCase()}${r.tract ? ` in ${r.tract.name}` : ""}`;

export function ScenarioPanel({
  result,
  shifts,
  scores,
  typical,
  onRemove,
  onReset,
  onRetry,
}: {
  result: ScenarioResult;
  shifts: TractShift[];
  scores: Record<string, ScoreState>;
  typical?: Meta["type_rates"]["by_type"];
  onRemove: (id: string) => void;
  onReset: () => void;
  onRetry: (id: string) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const n = result.items.length;
  const lastId = result.items[n - 1]?.item.id;
  // move focus (and on a phone, the page) to the scenario when a change is added
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [lastId]);
  const anyScored = Object.values(scores).some((s) => s.status === "done");

  return (
    <section aria-labelledby="scenario-title" className="mb-6 border-2 border-ink bg-paper-light p-4" data-scenario-panel>
      <p className="label-mono text-forest">What-if scenario · {SCORE_DATE}</p>
      <h3 id="scenario-title" ref={heading} tabIndex={-1} className="mt-1 scroll-mt-4 font-serif text-2xl leading-tight">
        {n} change{n === 1 ? "" : "s"} in this scenario
      </h3>
      <p className="label-mono mt-1 text-ink-2">
        {scenarioLabel(result)} · up to {MAX_CHANGES} changes
      </p>

      <div aria-live="polite">
        {!result.ok && (
          <p role="alert" className="mt-2 text-tomato">
            {result.message}
          </p>
        )}
        {result.ok && (
          <>
            <p className="mt-2 text-sm">Worked out for all the changes together, so two neighboring closures can leave a gap that neither leaves alone.</p>
            {result.closed > 0 && <Totals title="Newly beyond 1 mile" change={result.lost} />}
            {result.added > 0 && <Totals title="Newly within 1 mile" change={result.gained} />}
            <p className="mt-2 text-xs leading-snug text-ink-2">
              Estimates: straight-line distance; each census tract’s households (ACS {ACS_YEARS}) are assumed to be spread evenly over its area. Mecklenburg County only.
              {result.lost.tractsMissingCounts + result.gained.tractsMissingCounts > 0 && " Some tracts here have no household counts."} Our 1-mile measure, not USDA’s official designation.
            </p>
          </>
        )}

        <h4 className="label-mono mt-4">Changes</h4>
        <ol className="mt-1 divide-y divide-rule border-y border-rule" data-scenario-changes>
          {result.items.map((r, i) => {
            const title = itemTitle(r);
            const s = r.item.kind === "add" ? scores[r.item.id] : undefined;
            return (
              <li key={r.item.id} className="py-2" data-change-item={r.item.kind}>
                <div className="flex items-start justify-between gap-2">
                  <p className="font-medium">
                    <span className="label-mono mr-1 text-ink-2">{i + 1}.</span>
                    {title}
                  </p>
                  <button
                    type="button"
                    onClick={() => onRemove(r.item.id)}
                    aria-label={`Remove: ${title}`}
                    className="no-print inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md border border-rule bg-paper-light px-2 text-sm hover:bg-paper"
                  >
                    <X className="size-4" aria-hidden /> Remove
                  </button>
                </div>
                {"row" in r && !r.counted && (
                  <p className="text-sm text-ink-2">Between two SNAP authorizations on {SCORE_DATE} itself, so the coverage layer does not count it: closing it changes no area.</p>
                )}
                {"store" in r && !r.tract && <p className="text-sm text-tomato">This spot is outside Mecklenburg County.</p>}
                <dl className="mt-1">
                  <Figure label="Next SNAP grocery, this scenario" value={fmtMi(r.nextMi)} />
                </dl>
                <p className="mt-1 text-sm" data-gap={r.gap ? "yes" : "no"}>
                  {r.nextMi == null
                    ? "No other SNAP grocery is left in this scenario."
                    : r.gap
                      ? `Leaves a gap: the next SNAP grocery is more than ${GAP_MILES} mile away once every change here is applied.`
                      : `No gap: another SNAP grocery is within ${GAP_MILES} mile once every change here is applied.`}
                </p>
                {s && (
                  <div className="mt-1">
                    {s.status === "loading" && (
                      <div className="space-y-1" aria-busy="true">
                        {s.slow && <WakingNotice />}
                        <Skeleton className="h-6 w-40" />
                        <span className="sr-only">Scoring the new store…</span>
                      </div>
                    )}
                    {s.status === "error" && s.error && <ApiErrorBanner error={s.error} onRetry={() => onRetry(r.item.id)} />}
                    {s.status === "done" && s.pred && r.item.kind === "add" && (
                      <p className="text-sm">
                        12-month exit risk of the new store:{" "}
                        <strong className={`font-mono ${TIER_TEXT[s.pred.tier]}`}>
                          {fmtPct(s.pred.probability)} · {TIER_LABEL[s.pred.tier]}
                        </strong>
                        {typical && <span className="text-ink-2"> (typical {TYPE_SHORT[r.item.store.storeType].toLowerCase()} {fmtRate(typical[r.item.store.storeType].rate)})</span>}
                      </p>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ol>

        {shifts.length > 0 && <p className="mt-2 text-xs leading-snug text-ink-2">Shares are approximate; the map uses simplified tract outlines.</p>}
        {shifts.length > 0 && (
          <details className="mt-2 border border-rule px-3 text-sm">
            <summary className="min-h-11 cursor-pointer py-2.5 font-medium">Share beyond 1 mile, {shifts.length} tract{shifts.length === 1 ? "" : "s"} changed</summary>
            <ul className="divide-y divide-rule">
              {shifts.map((s) => (
                <li key={s.geoid} className="py-1.5">
                  <span className="block">{s.name}</span>
                  <span className="font-mono tabular-nums">
                    {share(s.before)} → {share(s.after)}
                  </span>
                  {s.flaggedBefore !== s.flaggedAfter && <strong className="block">{s.flaggedAfter ? "Now highlighted: low income and mostly beyond 1 mile" : "No longer highlighted"}</strong>}
                </li>
              ))}
            </ul>
          </details>
        )}

        <p className="mt-2 text-xs leading-snug text-ink-2">{COVERAGE_NOTE}</p>
        {anyScored && (
          <>
            <CalibrationNote className="mt-2" />
            <p className="mt-2 text-xs leading-snug text-ink-2">
              Each added store is scored once, as a store newly authorized on {SCORE_DATE}, from its tract’s figures and the SNAP stores around it that day; the other changes here are not part of its
              score. A statistical pattern, not a certainty.
            </p>
          </>
        )}
      </div>

      <p className="mt-3 text-xs leading-snug text-ink-2">Other stores’ scores stay as they are. The model cannot say how one store opening or closing would change another’s risk.</p>
      <button type="button" onClick={onReset} className="no-print mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-ink bg-paper-light px-4 text-sm hover:bg-paper">
        <RotateCcw className="size-4" aria-hidden /> Reset all
      </button>
    </section>
  );
}
