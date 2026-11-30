"use client";

import { useShownYear } from "@/components/site/forecast-band";
import { outcomeStatus, yearDate } from "@/lib/years";

export function Footer() {
  const year = useShownYear();
  return (
    <footer className="no-print mt-16 border-t-2 border-ink bg-paper">
      <div className="mx-auto flex max-w-[1440px] flex-col gap-2 px-4 py-6 text-sm text-ink-2 md:flex-row md:items-center md:justify-between md:px-5">
        <div className="space-y-1">
          <p>Scores are statistical {outcomeStatus(year) === "not_yet" ? "predictions" : "estimates"} for {year} (stores open on {yearDate(year)}), not a verdict on any owner. Model served with FastAPI on Modal; site on Vercel.</p>
          <p>A student project for DTSC 3602 at UNC Charlotte. Not an official university website, and not affiliated with USDA or the SNAP program.</p>
          <p>Built by Nick Daniels, Feyruz Habteab, Eric Ho, Vishnu Inuganti, Hailey McCall, Jordan Sentosa.</p>
        </div>
        <a className="shrink-0 underline underline-offset-2" href="https://github.com/jrdn-sentosa/snap-grocery-exits-nc">
          Code on GitHub
        </a>
      </div>
    </footer>
  );
}
