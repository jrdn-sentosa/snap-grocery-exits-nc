"use client";

import { useState } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import type { YearSummary } from "@/lib/data";
import type { Year } from "@/lib/years";

/**
 * High-risk stores and high-risk stores that would leave a gap, Jan 1 of 2022-2026: two series on one count axis (lines with markers).
 * Colours: the site's tomato for high risk and a blue for "and would leave a gap", checked with the dataviz palette validator (light
 * surface #fffdf7: lightness, chroma, CVD and contrast all pass). Identity is never colour alone: legend, direct end labels, and a table.
 * Hover a year for both values (mouse); keyboard and screen-reader users get the same numbers from the chart's label and the table view.
 * The counts are the model's predictions for each year's list, not observed exits.
 */
const HIGH = "#b23a12";
const GAP = "#3b6fb0";
const W = 560, H = 230, M = { top: 16, right: 132, bottom: 30, left: 36 };

export function TrendChart({ data, year, loading }: { data?: YearSummary[]; year: Year; loading?: boolean }) {
  const [hover, setHover] = useState<Year | null>(null);
  if (!data) return loading ? <Skeleton className="h-56 w-full" /> : <p className="text-sm text-ink-2">The five-year chart needs scores for every year; they are not available right now.</p>;

  const max = Math.max(4, ...data.map((d) => d.high));
  const step = max > 20 ? 10 : 5;
  const top = Math.ceil(max / step) * step;
  const ticks = Array.from({ length: top / step + 1 }, (_, i) => i * step);
  const x = (i: number) => M.left + (i * (W - M.left - M.right)) / (data.length - 1);
  const y = (v: number) => M.top + (1 - v / top) * (H - M.top - M.bottom);
  const path = (k: "high" | "highGap") => data.map((d, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(d[k]).toFixed(1)}`).join("");
  const last = data[data.length - 1];
  const shown = hover ?? null;
  const hi = shown != null ? data.findIndex((d) => d.year === shown) : -1;

  return (
    <figure className="border border-ink bg-paper-light p-4">
      <figcaption className="text-sm">
        <span className="font-medium">High-risk stores by year, Mecklenburg County</span>
        <span className="block text-ink-2">Predicted by the same model for the stores open on Jan 1 of each year. Year-to-year differences are differences in predicted risk, not explanations.</span>
      </figcaption>
      <ul className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm" aria-label="Legend">
        <li className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-0.5 w-5" style={{ background: HIGH }} /> High risk
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden className="inline-block h-0.5 w-5" style={{ background: GAP }} /> High risk and would leave a gap (next SNAP grocery over 1 mile)
        </li>
      </ul>
      <div className="relative mt-2">
        <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label={`Line chart. ${data.map((d) => `${d.year}: ${d.high} high risk, ${d.highGap} of them would leave a gap`).join("; ")}.`}>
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
          {(["high", "highGap"] as const).map((k) => (
            <g key={k}>
              <path d={path(k)} fill="none" stroke={k === "high" ? HIGH : GAP} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
              {data.map((d, i) => (
                <circle key={d.year} cx={x(i)} cy={y(d[k])} r={d.year === year ? 5.5 : 4.5} fill={k === "high" ? HIGH : GAP} stroke="var(--paper-light)" strokeWidth={2} />
              ))}
            </g>
          ))}
          {/* direct labels at the latest year; nudged apart when the two values are close */}
          {(() => {
            const a = y(last.high), b = y(last.highGap);
            const gapPx = 14;
            const [la, lb] = b - a < gapPx ? [a - (gapPx - (b - a)) / 2, b + (gapPx - (b - a)) / 2] : [a, b];
            return (
              <>
                <text x={x(data.length - 1) + 10} y={la} dy="0.32em" className="fill-ink text-[12px]">
                  High risk · {last.high}
                </text>
                <text x={x(data.length - 1) + 10} y={lb} dy="0.32em" className="fill-ink text-[12px]">
                  And leaves a gap · {last.highGap}
                </text>
              </>
            );
          })()}
          {/* hover targets: one column per year, wider than the marks (mouse only; the values are in the svg label and the table) */}
          {data.map((d, i) => (
            <rect
              key={d.year}
              x={x(i) - (W - M.left - M.right) / (data.length - 1) / 2}
              y={M.top}
              width={(W - M.left - M.right) / (data.length - 1)}
              height={H - M.top - M.bottom}
              fill="transparent"
              aria-hidden="true"
              onMouseEnter={() => setHover(d.year)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        {hi >= 0 && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute top-0 border border-ink bg-paper-light px-2 py-1 text-xs shadow-sm"
            style={{ left: `${(x(hi) / W) * 100}%`, transform: `translateX(${hi >= data.length - 2 ? "-105%" : "8px"})` }}
          >
            <p className="font-mono font-medium">{data[hi].year}</p>
            <p>High risk: {data[hi].high}</p>
            <p>And would leave a gap: {data[hi].highGap}</p>
            <p className="text-ink-2">{data[hi].scored} stores scored</p>
          </div>
        )}
      </div>
      <details className="mt-3 text-sm">
        <summary className="min-h-8 cursor-pointer">Show as a table</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="label-mono text-ink-2">
              <th className="py-1 font-normal">Year</th>
              <th className="py-1 text-right font-normal">Stores scored</th>
              <th className="py-1 text-right font-normal">High risk</th>
              <th className="py-1 text-right font-normal">High risk, would leave a gap</th>
            </tr>
          </thead>
          <tbody className="font-mono tabular-nums">
            {data.map((d) => (
              <tr key={d.year} className="border-t border-rule">
                <td className="py-1">{d.year}</td>
                <td className="py-1 text-right">{d.scored}</td>
                <td className="py-1 text-right">{d.high}</td>
                <td className="py-1 text-right">{d.highGap}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
