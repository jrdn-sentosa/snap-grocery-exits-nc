"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { GapByTier, YearSummary } from "@/lib/data";
import type { Year } from "@/lib/years";

/**
 * Two series across Jan 1 of 2022-2026: high-risk stores, and stores that would leave a gap if they closed (any risk level). Lines with markers.
 * Colours: the site's tomato for high risk and a blue for the gap series, checked with the dataviz palette validator (light surface #fffdf7:
 * lightness, chroma, CVD and contrast all pass). Identity is never colour alone: legend, direct end labels, and a table.
 * One axis when the two series are on a similar scale; otherwise two small charts side by side, each with its own axis (never a dual axis).
 * Hover a year (mouse) for the gap stores by risk level; the svg label and the table carry the same numbers, from the same `describe` text.
 * The counts are the model's predictions for each year's list, not observed exits.
 */
const HIGH = "#b23a12";
const GAP = "#3b6fb0";
export const GAP_LABEL = "Stores that would leave a gap if they closed";
/** the smaller series' peak must be at least this share of the larger one's to share an axis (else two charts) */
const SHARED_AXIS_MIN_RATIO = 0.25;

type Key = "high" | "gap";
const value = (d: YearSummary, k: Key) => (k === "high" ? d.high : d.gap.total);
const SERIES: Record<Key, { color: string; legend: string; end: string }> = {
  high: { color: HIGH, legend: "High-risk stores", end: "High risk" },
  gap: { color: GAP, legend: GAP_LABEL, end: "Would leave a gap" },
};

const tiers = (g: GapByTier) => `${g.high} high, ${g.medium} medium, ${g.low} low${g.unscored ? `, ${g.unscored} not scored` : ""}`;
/** one year in words: used by the svg label (screen readers) so it always matches the tooltip and the table */
export const describe = (d: YearSummary) => `${d.year}: ${d.high} high-risk stores; ${d.gap.total} stores would leave a gap if they closed (${tiers(d.gap)} risk)`;

const WORDS = ["no", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const word = (n: number) => WORDS[n] ?? String(n);

/** "Almost all" in one year: at least this share of that year's gap stores rated medium or low (and at most ALMOST_MAX_HIGH rated high). */
const ALMOST_SHARE = 0.9;
const ALMOST_MAX_HIGH = 2;

/**
 * The sentence under the chart, from the data. With the 2022-2026 lists it reads exactly as the project owner worded it (2026-11-30):
 * "In every year, almost all stores that would leave a gap are rated medium or low risk. Only one, in 2024, was rated high."
 * If a later export no longer fits that statement, the wording follows the counts instead of keeping a sentence that would be false.
 */
export function gapSentence(data: YearSummary[]): string {
  const span = `${data[0].year}–${data[data.length - 1].year}`;
  const n = data.reduce((a, d) => a + d.gap.total, 0);
  const h = data.reduce((a, d) => a + d.gap.high, 0);
  const ml = data.reduce((a, d) => a + d.gap.medium + d.gap.low, 0);
  const u = data.reduce((a, d) => a + d.gap.unscored, 0);
  const unscored = u ? ` ${u} could not be scored.` : "";
  if (n === 0) return `No store on the ${span} lists would leave a gap if it closed.`;
  const hiYears = data.filter((d) => d.gap.high > 0);
  const where = hiYears.map((d) => (d.gap.high === 1 ? `${d.year}` : `${d.gap.high} in ${d.year}`)).join(", ");
  const almostAllEveryYear = data.every((d) => d.gap.total === 0 || ((d.gap.medium + d.gap.low) / d.gap.total >= ALMOST_SHARE && d.gap.high <= ALMOST_MAX_HIGH));
  if (almostAllEveryYear) {
    if (h === 0) return `In every year, all stores that would leave a gap are rated medium or low risk. None was rated high.${unscored}`;
    if (h === 1) return `In every year, almost all stores that would leave a gap are rated medium or low risk. Only one, in ${hiYears[0].year}, was rated high.${unscored}`;
    return `In every year, almost all stores that would leave a gap are rated medium or low risk. Only ${word(h)} were rated high (${where}).${unscored}`;
  }
  return `Across ${span}, ${ml} of ${n} stores that would leave a gap were rated medium or low risk and ${h} were rated high (${where}); a store counts once for each year it is listed.${unscored}`;
}

const W = 560, H = 230;

function Plot({ data, keys, year, compact }: { data: YearSummary[]; keys: Key[]; year: Year; compact?: boolean }) {
  const [hover, setHover] = useState<Year | null>(null);
  // horizontal viewBox [x, width]: after layout, the drawn marks and labels are measured and centred, so the empty space is even on both sides;
  // if the end labels need more room than W, the viewBox widens instead of clipping them
  const marks = useRef<SVGGElement>(null);
  const [vb, setVb] = useState<[number, number]>([0, W]);
  const M = { top: 16, right: compact ? 24 : 140, bottom: 30, left: 36 };
  const max = Math.max(4, ...data.flatMap((d) => keys.map((k) => value(d, k))));
  const step = max > 20 ? 10 : 5;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const x = (i: number) => M.left + (i * (W - M.left - M.right)) / (data.length - 1);
  const y = (v: number) => M.top + (1 - v / top) * (H - M.top - M.bottom);
  const path = (k: Key) => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(value(d, k)).toFixed(1)}`).join("");
  const last = data[data.length - 1];
  const hi = hover != null ? data.findIndex((d) => d.year === hover) : -1;
  const colW = (W - M.left - M.right) / (data.length - 1);

  // direct labels at the latest year, nudged apart when the values are close (full-width chart only; the small charts have a title)
  const ends = keys.map((k) => ({ k, y: y(value(last, k)) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 14) ends[i].y = ends[i - 1].y + 14;

  const endText = keys.map((k) => `${k}${value(last, k)}`).join();
  useLayoutEffect(() => {
    let live = true;
    const measure = () => {
      const b = live ? marks.current?.getBBox() : undefined;
      if (!b || !b.width) return;
      const pad = 4;
      const w = Math.max(W, b.width + 2 * pad);
      const next: [number, number] = [b.x + b.width / 2 - w / 2, w];
      setVb((cur) => (Math.abs(cur[0] - next[0]) < 0.5 && Math.abs(cur[1] - next[1]) < 0.5 ? cur : next));
    };
    measure();
    document.fonts?.ready.then(measure); // label widths change when the web font arrives
    return () => {
      live = false;
    };
  }, [endText, compact, top]);

  return (
    <div className="relative mt-2">
      <svg viewBox={`${vb[0].toFixed(1)} 0 ${vb[1].toFixed(1)} ${H}`} className="h-auto w-full" role="img" aria-label={`Line chart. ${data.map(describe).join(". ")}. ${gapSentence(data)}`}>
        <g ref={marks}>
        {ticks.map((t) => (
          <g key={t}>
            <line x1={M.left} x2={W - M.right} y1={y(t)} y2={y(t)} stroke="var(--paper-rule)" strokeWidth={1} />
            <text x={M.left - 8} y={y(t)} dy="0.32em" textAnchor="end" className="fill-ink-2 font-mono text-[11px]">
              {t}
            </text>
          </g>
        ))}
        {data.map((d, i) => (
          <text key={d.year} x={x(i)} y={H - 8} textAnchor="middle" className={`font-mono text-[11px] ${d.year === year ? "fill-ink font-semibold" : "fill-ink-2"}`}>
            {d.year}
          </text>
        ))}
        {hi >= 0 && <line x1={x(hi)} x2={x(hi)} y1={M.top} y2={H - M.bottom} stroke="var(--ink-2)" strokeWidth={1} strokeDasharray="3 3" />}
        {keys.map((k) => (
          <g key={k}>
            <path d={path(k)} fill="none" stroke={SERIES[k].color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
            {data.map((d, i) => (
              <circle key={d.year} cx={x(i)} cy={y(value(d, k))} r={d.year === year ? 5.5 : 4.5} fill={SERIES[k].color} stroke="var(--paper-light)" strokeWidth={2} />
            ))}
          </g>
        ))}
        {!compact &&
          ends.map(({ k, y: ly }) => (
            <text key={k} x={x(data.length - 1) + 10} y={ly} dy="0.32em" className="fill-ink text-[12px]">
              {SERIES[k].end} · {value(last, k)}
            </text>
          ))}
        </g>
        {/* hover targets: one column per year, wider than the marks (mouse only; the values are in the svg label and the table) */}
        {data.map((d, i) => (
          <rect key={d.year} x={x(i) - colW / 2} y={M.top} width={colW} height={H - M.top - M.bottom} fill="transparent" aria-hidden="true" onMouseEnter={() => setHover(d.year)} onMouseLeave={() => setHover(null)} />
        ))}
      </svg>
      {hi >= 0 && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-0 min-w-44 border border-ink bg-paper-light px-2 py-1 text-xs shadow-sm"
          style={{ left: `${((x(hi) - vb[0]) / vb[1]) * 100}%`, transform: `translateX(${hi >= data.length - 2 ? "-105%" : "8px"})` }}
        >
          <p className="font-mono font-medium">{data[hi].year}</p>
          <p>High-risk stores: {data[hi].high}</p>
          <p>Would leave a gap: {data[hi].gap.total}</p>
          <ul className="ml-3 list-disc">
            <li>High risk: {data[hi].gap.high}</li>
            <li>Medium risk: {data[hi].gap.medium}</li>
            <li>Low risk: {data[hi].gap.low}</li>
            {data[hi].gap.unscored > 0 && <li>Not scored: {data[hi].gap.unscored}</li>}
          </ul>
          <p className="text-ink-2">{data[hi].scored} stores scored</p>
        </div>
      )}
    </div>
  );
}

function Legend({ keys }: { keys: Key[] }) {
  return (
    <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Legend">
      {keys.map((k) => (
        <li key={k} className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-0.5 w-5" style={{ background: SERIES[k].color }} /> {SERIES[k].legend}
        </li>
      ))}
    </ul>
  );
}

export function TrendChart({ data, year, loading }: { data?: YearSummary[]; year: Year; loading?: boolean }) {
  if (!data) return loading ? <Skeleton className="h-56 w-full" /> : <p className="text-sm text-ink-2">The five-year chart needs scores for every year; they are not available right now.</p>;

  const peaks = (["high", "gap"] as Key[]).map((k) => Math.max(...data.map((d) => value(d, k))));
  const shared = Math.min(...peaks) >= SHARED_AXIS_MIN_RATIO * Math.max(...peaks);
  const anyUnscored = data.some((d) => d.gap.unscored > 0);

  return (
    <figure className="border border-ink bg-paper-light p-4">
      <figcaption className="text-sm">
        <span className="font-medium">High-risk stores and stores that would leave a gap, by year, Mecklenburg County</span>
        <span className="block text-ink-2">
          Predicted by the same model for the stores open on Jan 1 of each year. A store leaves a gap when the next SNAP grocery is more than 1 mile away. Year-to-year differences are
          differences in predicted risk, not explanations.
        </span>
      </figcaption>
      {shared ? (
        <>
          <Legend keys={["high", "gap"]} />
          <Plot data={data} keys={["high", "gap"]} year={year} />
        </>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {(["high", "gap"] as Key[]).map((k) => (
            <div key={k}>
              <p className="mt-3 text-sm font-medium">{SERIES[k].legend}</p>
              <Plot data={data} keys={[k]} year={year} compact />
            </div>
          ))}
        </div>
      )}
      <p className="mt-3 text-sm">{gapSentence(data)}</p>
      <details className="mt-3 text-sm">
        <summary className="min-h-8 cursor-pointer">Show as a table</summary>
        {/* focusable so keyboard users can scroll it sideways on a phone (axe scrollable-region-focusable) */}
        <div className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-forest" tabIndex={0} role="region" aria-label="Chart data as a table">
          <table className="mt-2 w-full min-w-[520px] text-left">
            <caption className="sr-only">High-risk stores and stores that would leave a gap if they closed, by year and predicted risk level</caption>
            <thead>
              <tr className="label-mono text-ink-2">
                <th rowSpan={2} className="py-1 align-bottom font-normal">Year</th>
                <th rowSpan={2} className="py-1 text-right align-bottom font-normal">Stores scored</th>
                <th rowSpan={2} className="py-1 text-right align-bottom font-normal">High risk</th>
                <th colSpan={anyUnscored ? 5 : 4} className="border-b border-rule py-1 text-right font-normal">Would leave a gap</th>
              </tr>
              <tr className="label-mono text-ink-2">
                <th className="py-1 text-right font-normal">All</th>
                <th className="py-1 text-right font-normal">High</th>
                <th className="py-1 text-right font-normal">Medium</th>
                <th className="py-1 text-right font-normal">Low</th>
                {anyUnscored && <th className="py-1 text-right font-normal">Not scored</th>}
              </tr>
            </thead>
            <tbody className="font-mono tabular-nums">
              {data.map((d) => (
                <tr key={d.year} className="border-t border-rule">
                  <td className="py-1">{d.year}</td>
                  <td className="py-1 text-right">{d.scored}</td>
                  <td className="py-1 text-right">{d.high}</td>
                  <td className="py-1 text-right">{d.gap.total}</td>
                  <td className="py-1 text-right">{d.gap.high}</td>
                  <td className="py-1 text-right">{d.gap.medium}</td>
                  <td className="py-1 text-right">{d.gap.low}</td>
                  {anyUnscored && <td className="py-1 text-right">{d.gap.unscored}</td>}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
