"use client";

import { setYear, YEARS, type Year } from "@/lib/years";

/** Year control (Store map, Highest risk): the Jan-1 cohort to show. The choice is kept in the URL (?year=2023). */
export function YearControl({ year, onChange, className }: { year: Year; onChange?: (y: Year) => void; className?: string }) {
  return (
    <div role="group" aria-label="Year (stores open on Jan 1)" className={`flex flex-wrap items-center ${className ?? ""}`}>
      <span className="label-mono mr-2 text-ink-2">Year</span>
      {YEARS.map((y) => (
        <button
          key={y}
          type="button"
          aria-pressed={year === y}
          onClick={() => {
            setYear(y);
            onChange?.(y);
          }}
          className={`min-h-11 border border-rule px-3 font-mono text-sm tabular-nums first:rounded-l-md last:rounded-r-md ${year === y ? "bg-forest text-paper-light" : "bg-paper-light hover:bg-paper"}`}
        >
          {y}
        </button>
      ))}
    </div>
  );
}
