"use client";

import { RotateCcw } from "lucide-react";
import { useEffect, useRef } from "react";
import { ApiErrorBanner, WakingNotice } from "@/components/site/api-banner";
import { CalibrationNote } from "@/components/site/calibration-note";
import { Skeleton } from "@/components/ui/skeleton";
import { TIER_LABEL, TIER_TEXT, TYPE_SHORT, displayName, fmtInt, fmtPct, fmtRate } from "@/lib/format";
import type { ScenarioResult, ScoreState } from "@/lib/simulator";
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

export function ScenarioPanel({
  result,
  shifts,
  score,
  typical,
  onReset,
  onRetry,
}: {
  result: ScenarioResult;
  shifts: TractShift[];
  score: ScoreState | null;
  typical?: Meta["type_rates"]["by_type"];
  onReset: () => void;
  onRetry: () => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const key = result.kind === "close" ? result.row.store.record_id : result.kind === "add" ? `${result.store.lon},${result.store.lat},${result.store.storeType}` : result.message;
  // move focus (and on a phone, the page) to the new result
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.scrollIntoView({ block: "nearest", behavior: "auto" });
  }, [key]);

  const title =
    result.kind === "close"
      ? `If ${displayName(result.row.store.name)} closed`
      : result.kind === "add"
        ? `If a ${TYPE_SHORT[result.store.storeType].toLowerCase()} opened here`
        : "This scenario could not be shown";
  const change = result.kind === "failed" ? null : result.change;

  return (
    <section aria-labelledby="scenario-title" className="mb-6 border-2 border-ink bg-paper-light p-4">
      <p className="label-mono text-forest">What-if scenario · {SCORE_DATE}</p>
      <h3 id="scenario-title" ref={heading} tabIndex={-1} className="mt-1 scroll-mt-4 font-serif text-2xl leading-tight">
        {title}
      </h3>

      <div aria-live="polite">
        {result.kind === "failed" && (
          <p role="alert" className="mt-2 text-tomato">
            {result.message}
          </p>
        )}
        {result.kind === "add" && <p className="label-mono mt-1 text-ink-2">{result.tract.name}, Mecklenburg Co. · {result.store.chainSize > 1 ? `chain of ${result.store.chainSize}` : "independent"}</p>}

        {result.kind === "close" && !result.counted && (
          <p className="mt-2 text-sm">This store was between two SNAP authorizations on {SCORE_DATE} itself, so the coverage layer does not count it and closing it changes no area.</p>
        )}
        {change && (result.kind !== "close" || result.counted) && (
          <>
            <p className="mt-2 text-sm">
              {change.areaSqMi === 0
                ? result.kind === "close"
                  ? "Other SNAP groceries already cover this store’s whole 1-mile circle, so no area would newly be more than 1 mile from one."
                  : "Other SNAP groceries already cover this whole 1-mile circle, so no area would be newly covered."
                : result.kind === "close"
                  ? "The shaded area would newly be more than 1 mile from any SNAP grocery."
                  : "The shaded area would newly be within 1 mile of a SNAP grocery."}
            </p>
            <dl className="mt-2">
              <Figure label={result.kind === "close" ? "Newly beyond 1 mile" : "Newly within 1 mile"} value={sqMi(change.areaSqMi)} />
              <Figure label="SNAP households (estimate)" value={households(change.snapHouseholds)} />
              <Figure label="No-car households (estimate)" value={households(change.noCarHouseholds)} />
            </dl>
            <p className="mt-2 text-xs leading-snug text-ink-2">
              Estimates: straight-line distance; each census tract’s households (ACS {ACS_YEARS}) are assumed to be spread evenly over its area. Mecklenburg County only.
              {change.tractsMissingCounts > 0 && ` ${change.tractsMissingCounts} tract(s) here have no household counts.`} Our 1-mile measure, not USDA’s official designation.
            </p>
          </>
        )}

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

        {change && <p className="mt-2 text-xs leading-snug text-ink-2">{COVERAGE_NOTE}</p>}

        {result.kind === "add" && (
          <div className="mt-4 border-t-2 border-ink pt-3">
            <p className="label-mono">12-month exit risk of the new store</p>
            {score?.status === "loading" && (
              <div className="mt-2 space-y-2" aria-busy="true">
                {score.slow && <WakingNotice />}
                <Skeleton className="h-12 w-28" />
                <span className="sr-only">Scoring the new store…</span>
              </div>
            )}
            {score?.status === "error" && score.error && (
              <div className="mt-2">
                <ApiErrorBanner error={score.error} onRetry={onRetry} />
              </div>
            )}
            {score?.status === "done" && score.pred && (
              <>
                <div className="mt-1 flex items-end justify-between gap-3">
                  <p className={`label-mono ${TIER_TEXT[score.pred.tier]}`}>{TIER_LABEL[score.pred.tier]} risk</p>
                  <p className={`font-number text-5xl font-semibold leading-none ${TIER_TEXT[score.pred.tier]}`}>{fmtPct(score.pred.probability)}</p>
                </div>
                {typical && (
                  <dl className="mt-2">
                    <Figure label={`Typical ${TYPE_SHORT[result.store.storeType].toLowerCase()}`} value={fmtRate(typical[result.store.storeType].rate)} />
                  </dl>
                )}
                <CalibrationNote className="mt-2" />
                {score.pred.reasons.length > 0 && (
                  <ul className="mt-2 list-disc pl-5 text-sm">
                    {score.pred.reasons.map((r) => (
                      <li key={r.feature}>{r.text}</li>
                    ))}
                  </ul>
                )}
                <p className="mt-2 text-xs leading-snug text-ink-2">Scored as a store newly authorized on {SCORE_DATE}, from the tract’s figures and the SNAP stores around the spot. A statistical pattern, not a certainty.</p>
              </>
            )}
          </div>
        )}
      </div>

      <p className="mt-3 text-xs leading-snug text-ink-2">Other stores’ scores stay as they are. The model cannot say how one store opening or closing would change another’s risk.</p>
      <button type="button" onClick={onReset} className="no-print mt-3 inline-flex min-h-11 items-center gap-2 rounded-md border border-ink bg-paper-light px-4 text-sm hover:bg-paper">
        <RotateCcw className="size-4" aria-hidden /> Reset scenario
      </button>
    </section>
  );
}
