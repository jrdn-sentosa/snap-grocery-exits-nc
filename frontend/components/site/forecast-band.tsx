"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { DEFAULT_YEAR, outcomeStatus, useYear, yearNote, type Year } from "@/lib/years";

/** Pages with the year control; everywhere else the site speaks about the default year (Jan 1, 2026). */
export const YEAR_PAGES = ["/", "/highest-risk"];
export function useShownYear(): Year {
  const path = usePathname();
  const year = useYear();
  return YEAR_PAGES.includes(path) ? year : DEFAULT_YEAR;
}

/** Site-wide line under the header: which year is shown and whether its outcome is known; the store list ends Dec 31, 2025 (DATA_CAVEAT on How it works). */
export function ForecastBand() {
  const year = useShownYear();
  const status = outcomeStatus(year);
  return (
    // a landmark (complementary), so every bit of page content sits inside one (axe `region`)
    <aside aria-label="Forecast" className="border-b border-rule bg-paper-light">
      <p className="mx-auto max-w-[1440px] px-4 py-2 text-sm md:px-5">
        <span className="label-mono mr-2 border border-forest px-2 py-0.5 font-medium text-forest">{status === "not_yet" ? "Forecast" : status === "incomplete" ? "Partly known" : "Past year"}</span>
        {yearNote(year)} <span className="text-ink-2">USDA’s store list is current to Dec 31, 2025.</span>{" "}
        <Link href="/how-it-works#limits" className="font-medium underline underline-offset-2">
          Details
        </Link>
      </p>
    </aside>
  );
}
