import Link from "next/link";
import { FORECAST_NOTE } from "@/lib/site";

/** Site-wide line under the header: the scored year's outcomes have not happened yet, and the store list ends Dec 31, 2025 (DATA_CAVEAT on How it works). */
export function ForecastBand() {
  return (
    // a landmark (complementary), so every bit of page content sits inside one (axe `region`)
    <aside aria-label="Forecast" className="border-b border-rule bg-paper-light">
      <p className="mx-auto max-w-[1440px] px-4 py-2 text-sm md:px-5">
        <span className="label-mono mr-2 border border-forest px-2 py-0.5 font-medium text-forest">Forecast</span>
        {FORECAST_NOTE} <span className="text-ink-2">USDA’s store list is current to Dec 31, 2025.</span>{" "}
        <Link href="/how-it-works#limits" className="font-medium underline underline-offset-2">
          Details
        </Link>
      </p>
    </aside>
  );
}
