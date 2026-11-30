"use client";

import { reveal } from "@/lib/reveal";
import { ArrowDown, ArrowRight, Plus, RotateCcw, Search, Store as StoreIcon } from "lucide-react";
import Link from "next/link";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { HeroMap } from "@/components/site/hero-map";
import { AddStoreDialog, EMPTY_DRAFT, type Draft } from "@/components/site/add-store-dialog";
import { ApiErrorBanner, WakingNotice } from "@/components/site/api-banner";
import { NoticeBand } from "@/components/site/notice-band";
import { CloseStoreButton, Receipt, ReceiptSkeleton } from "@/components/site/receipt";
import { ScenarioPanel } from "@/components/site/scenario-panel";
import { ShadeLegend } from "@/components/site/shade-legend";
import { StoreList, TierDot } from "@/components/site/store-list";
import { LOST_RING, TractMap, type Overlay } from "@/components/site/tract-map";
import { LOST_LABEL, LostFilterSelect, lostMatch, type LostFilter } from "@/components/site/lost-filter";
import { TIER_OUTCOME_LINE } from "@/lib/test-results";
import { Skeleton } from "@/components/ui/skeleton";
import { typicalChainSize } from "@/lib/check";
import { useCoverage, useTracts } from "@/lib/data";
import { useRows, type Row } from "@/lib/derived";
import { MAX_CHANGES, useSimulator } from "@/lib/simulator";
import { ReasonButton } from "@/components/site/reason-button";
import { tractAt } from "@/lib/geo";
import { YearControl } from "@/components/site/year-control";
import { MAP_TOOLS_YEAR, outcomeStatus, setYear, useYear, withYear, yearDate } from "@/lib/years";
import { tractShifts } from "@/lib/scenario-shares";
import { CalibrationNote } from "@/components/site/calibration-note";
import { TIER_LABEL, TYPE_ORDER, TYPE_SHORT, fmtInt, fmtPct, titleCase } from "@/lib/format";
import { type ShadeMode } from "@/lib/shading";
import type { LonLat, Tier } from "@/lib/types";

export default function Home() {
  const year = useYear();
  const date = yearDate(year);
  // the food-desert layer and the what-if simulator use the Jan 1, 2026 export only; other years show a note instead
  const tools = year === MAP_TOOLS_YEAR;
  // past years (2022-2024): what happened is known, so the list can be filtered by it and the map rings the stores that lost SNAP
  const pastYear = outcomeStatus(year) === "known";
  const [chosenLost, setLost] = useState<LostFilter>("all");
  const lost: LostFilter = pastYear ? chosenLost : "all";
  const { rows, stores, scores, meta, info, yearMeta } = useRows(year);
  const acsYears = yearMeta.data?.acs.vintage.replace("-", "–");
  const tracts = useTracts();
  const [chosenMode, setMode] = useState<ShadeMode>("exits");
  const mode: ShadeMode = !tools && chosenMode === "desert" ? "exits" : chosenMode;
  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [tierFilter, setTierFilter] = useState("all");
  // Selection lives in the URL (?store=<record id>) so "Copy link" works. Derived, not synced by effects: a click wins, then the
  // link's store, then the highest-risk store once scores are in.
  const [picked, setPicked] = useState<string | null>(null);
  const [expanded, setExpanded] = useState(false);
  const urlId = useSyncExternalStore(
    () => () => {},
    () => new URLSearchParams(location.search).get("store"),
    () => null,
  );
  const known = (id: string | null) => (id && rows.some((r) => r.store.record_id === id) ? id : null);
  const selectedId = known(picked) ?? known(urlId) ?? (rows.find((r) => r.pred) ?? rows[0])?.store.record_id ?? null;
  const coverage = useCoverage();
  const sim = useSimulator(tools ? rows : [], tracts.data, coverage.data);
  // The draft's latitude/longitude is the spot picked for "Add a store here": a click on open map, a census tract, or typed in the form.
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  const [adding, setAdding] = useState<"closed" | "form" | "map">("closed");
  const toolsRef = useRef<HTMLDivElement>(null);
  const simStatus = coverage.error || tracts.error ? "error" : coverage.data && tracts.data ? "ready" : "loading";
  function retryMapData() {
    if (coverage.error) coverage.retry();
    if (tracts.error) tracts.retry();
  }
  function resetScenario() {
    sim.reset();
    setAdding("closed");
    setDraft(EMPTY_DRAFT);
    toolsRef.current?.focus();
  }
  const spotLat = Number(draft.lat);
  const spotLon = Number(draft.lon);
  const spot: LonLat | null = draft.lat.trim() && draft.lon.trim() && Number.isFinite(spotLat) && Number.isFinite(spotLon) ? [spotLon, spotLat] : null;
  const spotTract = spot && tracts.data ? tractAt(spot, tracts.data) : undefined;
  const LIMIT = `Limit of ${MAX_CHANGES} changes reached`;
  const LOADING = "Loading what-if map data…";
  // why "Add a store here" is unavailable, or null when it can be used
  const addReason = simStatus === "loading" ? LOADING : simStatus === "error" ? "The what-if map data did not load" : sim.full ? LIMIT : !spot ? "Click the map to pick a spot, or choose a tract" : !spotTract ? "Outside Mecklenburg County" : null;
  // why "What if this store closed?" is unavailable for a store, or null
  const closeReason = (row: Row | undefined) =>
    !row
      ? "Select a store on the map or in the list"
      : simStatus === "loading"
        ? LOADING
        : row.store.lat == null || row.store.lon == null
          ? "No map location for this store"
          : sim.isClosed(row.store.record_id)
            ? "Already closed in this scenario"
            : sim.full
              ? LIMIT
              : null;
  const closeStore = (row: Row) => {
    setAdding("closed");
    sim.close(row.store.record_id);
  };
  const closeButton = (row: Row) => <CloseStoreButton row={row} reason={closeReason(row)} error={simStatus === "error"} onRetry={retryMapData} onClose={() => closeStore(row)} />;
  // the coverage layer under the scenario; empty again after Reset all, which restores the exported shading
  const result = sim.result;
  const lastItem = sim.items[sim.items.length - 1];
  const lastRow = lastItem?.kind === "close" ? rows.find((r) => r.store.record_id === lastItem.recordId) : undefined;
  const overlay: Overlay | null = sim.items.length
    ? {
        lost: result?.ok ? result.lost.geometry : null,
        gained: result?.ok ? result.gained.geometry : null,
        closedIds: sim.items.flatMap((i) => (i.kind === "close" ? [i.recordId] : [])),
        added: sim.items.flatMap((i): LonLat[] => (i.kind === "add" ? [[i.store.lon, i.store.lat]] : [])),
        focus: lastItem?.kind === "add" ? [lastItem.store.lon, lastItem.store.lat] : lastRow?.store.lon != null ? [lastRow.store.lon, lastRow.store.lat!] : null,
      }
    : null;
  const tractData = tracts.data;
  const tractOptions = useMemo(() => (tractData ? tractData.features.map((x) => x.properties).sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true })) : []), [tractData]);
  const mostlyOver = meta.data?.coverage.mostly_uncovered_over ?? 0.5;
  const shifts = useMemo(() => (tractData && result?.ok ? tractShifts(tractData, result.lost, result.gained, mostlyOver) : []), [tractData, result, mostlyOver]);
  const scenarioCounts = result ? { added: result.added, closed: result.closed } : null;
  const moved = new Map(shifts.map((s) => [s.geoid, s]));
  const highlighted = (tractData?.features ?? [])
    .map((f) => {
      const s = moved.get(f.properties.geoid);
      return s ? { ...f.properties, uncovered_share: s.after, low_income_uncovered: s.flaggedAfter, changed: true } : { ...f.properties, changed: false };
    })
    .filter((p) => p.low_income_uncovered)
    .sort((a, b) => b.uncovered_share - a.uncovered_share);
  function select(id: string) {
    setPicked(id);
    history.replaceState(null, "", withYear(`/?store=${id}`, year));
  }

  const q = query.trim().toLowerCase();
  const filtered = useMemo(
    () =>
      rows.filter(({ store, pred, outcome }) => {
        if (typeFilter !== "all" && store.store_type !== typeFilter) return false;
        if (tierFilter === "unscored" ? !!pred : tierFilter !== "all" && pred?.tier !== tierFilter) return false;
        if (!lostMatch({ store, pred, outcome }, lost)) return false;
        if (!q) return true;
        return [store.name, store.address, store.zip, store.city].some((v) => v?.toLowerCase().includes(q));
      }),
    [rows, q, typeFilter, tierFilter, lost],
  );
  const matchIds = useMemo(
    () => (q || typeFilter !== "all" || tierFilter !== "all" || lost !== "all" ? new Set(filtered.map((r) => r.store.record_id)) : undefined),
    [filtered, q, typeFilter, tierFilter, lost],
  );
  const PREVIEW = 24; // the list starts short; searching or filtering shows every match
  const shown = expanded || matchIds ? filtered : filtered.slice(0, PREVIEW);
  const selected = rows.find((r) => r.store.record_id === selectedId);
  const cut = info.data?.metadata.tier_cutoffs;
  const scoring = scores.status === "loading" || scores.status === "idle";

  return (
    <>
      {/* hero: tract choropleth behind the headline */}
      <section className="relative isolate overflow-hidden border-b-2 border-ink">
        <div className="pointer-events-none absolute inset-0 -z-10" aria-hidden="true" data-hero-map>
          {tracts.data && <HeroMap tracts={tracts.data} />}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--paper)_10%,transparent_60%)] opacity-80" />
        </div>
        <div className="mx-auto flex min-h-[420px] max-w-[1440px] flex-col items-center justify-center px-4 py-14 text-center md:min-h-[520px]">
          {/* one line even before the web font arrives, so the headline does not jump when it does */}
          <p className="label-mono whitespace-nowrap">Charlotte–Mecklenburg · North Carolina</p>
          <h1 className="mt-4 max-w-4xl font-serif text-5xl leading-[0.95] md:text-8xl">
            Which grocery stores <em className="text-tomato">will lose SNAP?</em>
          </h1>
          <p className="mt-5 max-w-xl text-lg">Predicting SNAP grocery store exits, store by store, and who would be left without one nearby.</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <a href="#find" className="btn-primary inline-flex min-h-11 items-center gap-2 rounded-md bg-forest px-4 text-paper-light hover:bg-forest-dark">
              Find a store <ArrowDown className="size-4" aria-hidden />
            </a>
            <Link href="/highest-risk" className="inline-flex min-h-11 items-center rounded-md border border-rule bg-paper-light px-4 hover:bg-paper">
              See highest-risk stores
            </Link>
          </div>
        </div>
        <div className="mx-auto flex max-w-[1440px] flex-col px-4 pb-4 md:flex-row md:justify-end md:px-5">
          <p className="max-w-md border border-ink bg-paper-light px-3 py-2 text-sm">
            Census tracts shaded by the share of SNAP grocery store-years ending in an exit, 2008–2021, including administrative batch deauthorizations. Tracts with fewer than {meta.data?.shading.min_store_years ?? 15} store-years are left
            unshaded because there is too little data; a blank tract does not mean no exits.
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1440px] space-y-10 px-4 pt-6 md:px-5">
        <NoticeBand />

        <section id="find" className="scroll-mt-4">
          <p className="label-mono text-forest">01 · Find a store</p>
          <h2 className="mt-1 font-serif text-4xl md:text-5xl">
            Pick a store, <em>see what’s at stake</em>
          </h2>
          <p className="mt-2 max-w-xl text-ink-2">Each store’s chance of losing SNAP authorization in the 12 months after {date}, and how far the next SNAP grocery is.</p>
          <YearControl
            year={year}
            className="mt-4"
            onChange={(y) => {
              if (y !== MAP_TOOLS_YEAR) resetScenario();
              setYear(y, { store: null });
              setPicked(null);
            }}
          />
          {pastYear && <p className="mt-2 max-w-3xl text-sm text-ink-2">{TIER_OUTCOME_LINE}</p>}

          {(scores.slow || info.slow) && <div className="mt-4"><WakingNotice /></div>}
          {scores.error && (
            <div className="mt-4">
              <ApiErrorBanner error={scores.error} onRetry={scores.retry} retrying={scores.status === "loading"} />
            </div>
          )}
          {stores.error && <p className="mt-4 text-tomato">Could not load the store list. Reload the page.</p>}

          <div className="mt-6 grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px]">
            <div className="min-w-0">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label htmlFor="q" className="label-mono text-ink-2">
                    Find a store or address
                  </label>
                  <div className="relative mt-1">
                    <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-2" aria-hidden />
                    <input
                      id="q"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Enter" && filtered[0] && select(filtered[0].store.record_id)}
                      placeholder="Beatties Ford Rd"
                      className="h-11 w-full rounded-md border border-rule bg-paper-light pl-9 pr-3"
                      autoComplete="off"
                    />
                  </div>
                </div>
                <div role="group" aria-label="Shade the map by" className="flex">
                  <span className="label-mono mr-2 hidden self-center text-ink-2 xl:block">Shade by</span>
                  {(
                    [
                      ["exits", "Past exits"],
                      ["nocar", "No-car households"],
                      ...(tools ? ([["desert", "Food desert"]] as const) : []),
                    ] as const
                  ).map(([m, label]) => (
                    <button
                      key={m}
                      type="button"
                      aria-pressed={mode === m}
                      onClick={() => setMode(m)}
                      className={`min-h-11 border border-rule px-3 text-sm first:rounded-l-md last:rounded-r-md ${mode === m ? "bg-forest text-paper-light" : "bg-paper-light hover:bg-paper"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {!tools && (
                <p role="note" className="mt-3 border-l-4 border-forest pl-3 text-sm text-ink-2">
                  The food-desert layer and the what-if tools (close a store, add a store) use the stores open on {yearDate(MAP_TOOLS_YEAR)} only.{" "}
                  <button type="button" onClick={() => setYear(MAP_TOOLS_YEAR, { store: null })} className="min-h-8 font-medium text-forest underline underline-offset-2">
                    Switch to {MAP_TOOLS_YEAR}
                  </button>{" "}
                  to use them.
                </p>
              )}
              <div ref={toolsRef} tabIndex={-1} role="group" aria-label="What-if tools" className={`mt-3 space-y-2 outline-none ${tools ? "" : "hidden"}`} data-sim-tools>
                <div className="flex flex-wrap items-start gap-x-4 gap-y-2">
                  <ReasonButton reason={addReason} onClick={() => setAdding("form")} enabledClass="btn-primary bg-forest text-paper-light hover:bg-forest-dark">
                    <Plus className="size-4" aria-hidden /> Add a store here
                  </ReasonButton>
                  <ReasonButton reason={closeReason(selected)} onClick={() => selected && closeStore(selected)} enabledClass="border-2 border-ink bg-paper-light hover:bg-paper">
                    <StoreIcon className="size-4" aria-hidden /> What if the selected store closed?
                  </ReasonButton>
                  {(sim.items.length > 0 || adding === "map") && (
                    <button type="button" onClick={resetScenario} className="inline-flex min-h-11 items-center gap-2 rounded-md border border-ink bg-paper-light px-4 text-sm hover:bg-paper">
                      <RotateCcw className="size-4" aria-hidden /> Reset all
                    </button>
                  )}
                </div>
                {/* the spot for a new store: a click on open map, or (keyboard) a census tract */}
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <label htmlFor="spot-tract" className="label-mono text-ink-2">
                    Spot for a new store
                  </label>
                  <select
                    id="spot-tract"
                    value={spotTract?.geoid ?? ""}
                    disabled={!tracts.data}
                    onChange={(e) => {
                      const p = tracts.data?.features.find((x) => x.properties.geoid === e.target.value)?.properties;
                      setDraft((d) => (p ? { ...d, lon: String(p.center[0]), lat: String(p.center[1]) } : { ...d, lon: "", lat: "" }));
                    }}
                    className="min-h-11 max-w-full rounded-md border border-rule bg-paper-light px-2 text-sm"
                  >
                    <option value="">— click the map, or choose a tract —</option>
                    {tractOptions.map((p) => (
                      <option key={p.geoid} value={p.geoid}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {spot && (
                    <span data-spot-text>
                      Picked {spot[1].toFixed(4)}, {spot[0].toFixed(4)}
                      {spotTract ? ` · ${spotTract.name}` : " · outside Mecklenburg County"}
                    </span>
                  )}
                </div>
                {simStatus === "error" && (
                  <p role="alert" className="text-sm text-tomato">
                    The what-if map data did not load.{" "}
                    <button type="button" onClick={retryMapData} className="min-h-11 underline underline-offset-2">
                      Try again
                    </button>
                  </p>
                )}
              </div>
              {adding === "map" && (
                <div role="status" className="mt-2 flex flex-wrap items-center gap-3 border-2 border-ink bg-lowers px-3 py-2 text-sm">
                  <span>Tap or click the map where the new store would be.</span>
                  <button type="button" onClick={() => setAdding("form")} className="min-h-11 underline underline-offset-2">
                    Back to the form
                  </button>
                </div>
              )}

              <figure className="mt-3 border border-ink bg-paper-light">
                <figcaption className="label-mono flex justify-between gap-2 border-b border-rule px-4 py-2 text-ink-2">
                  <span className="font-medium text-ink">Plate 1 — Mecklenburg County</span>
                  <span className="hidden sm:inline">Select a store to see its 1-mile area</span>
                </figcaption>
                <div className="mx-auto aspect-[4/5] max-h-[760px] w-full bg-paper">
                  {tracts.data ? (
                    <TractMap
                      tracts={tracts.data}
                      mode={mode}
                      rows={rows}
                      selectedId={selectedId}
                      matchIds={matchIds}
                      onSelect={select}
                      overlay={overlay}
                      shifts={shifts}
                      onPlace={
                        tools && simStatus === "ready"
                          ? ([lon, lat]) => {
                              setDraft((d) => ({ ...d, lon: String(lon), lat: String(lat) }));
                              if (adding === "map") setAdding("form");
                            }
                          : undefined
                      }
                      spot={tools ? spot : null}
                      className="h-full w-full"
                      showOutcome={pastYear}
                    />
                  ) : tracts.error ? (
                    <p role="alert" className="p-6 text-tomato">
                      The map did not load.{" "}
                      <button type="button" onClick={tracts.retry} className="min-h-11 underline underline-offset-2">
                        Try again
                      </button>
                    </p>
                  ) : (
                    <Skeleton className="h-full w-full rounded-none" />
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-rule px-4 py-3 text-xs">
                  <span className="label-mono text-ink-2">12-month risk</span>
                  {(["high", "medium", "low"] as Tier[]).map((t) => (
                    <span key={t} className="flex items-center gap-1.5">
                      <TierDot tier={t} /> {TIER_LABEL[t]}
                      {cut && ` · ${t === "high" ? `${fmtPct(cut.high)} or more` : t === "medium" ? `${fmtPct(cut.low)} to under ${fmtPct(cut.high)}` : `under ${fmtPct(cut.low)}`}`}
                    </span>
                  ))}
                  <span className="flex items-center gap-1.5">
                    <TierDot /> Not scored
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span aria-hidden className="inline-block size-3.5 rounded-full border-2 border-dashed border-ink" /> 1 mile from the selected or added store
                  </span>
                  {pastYear && (
                    <span className="flex items-center gap-1.5" data-legend-lost>
                      <span aria-hidden className="inline-block size-4 rounded-full border-[2.5px] bg-paper-light" style={{ borderColor: LOST_RING }} /> {LOST_LABEL}
                    </span>
                  )}
                  {overlay?.lost && (
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="inline-block size-3.5 border-[3px] border-[#2d1a57]" /> Would newly be beyond 1 mile
                    </span>
                  )}
                  {overlay?.gained && (
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="inline-block size-3.5 border-[3px] border-[#064e48]" /> Would newly be within 1 mile
                    </span>
                  )}
                  {tools && spot && (
                    <span className="flex items-center gap-1.5">
                      <span aria-hidden className="inline-block size-3 rotate-45 border-2 border-dashed border-[#064e48] bg-paper-light" /> Picked spot for a new store
                    </span>
                  )}
                </div>
              </figure>
              <div className="mt-3">
                <ShadeLegend mode={mode} scenario={scenarioCounts} changed={shifts.length} />
              </div>
              {mode === "desert" && meta.data && tracts.data && (
                <details className="mt-3 border border-rule bg-paper-light px-3 py-2 text-sm">
                  <summary className="min-h-8 cursor-pointer font-medium">
                    {highlighted.length} highlighted tracts, as a list{scenarioCounts && ` (scenario; ${meta.data.coverage.tracts_highlighted} on ${yearDate(MAP_TOOLS_YEAR)})`}
                  </summary>
                  <ul className="mt-2 divide-y divide-rule">
                    {highlighted.map((p) => (
                      <li key={p.geoid} className="flex flex-wrap justify-between gap-x-3 py-1.5">
                        <span>
                          {p.name}
                          {p.changed && " · changed in this scenario"}
                        </span>
                        <span className="font-mono tabular-nums">
                          {p.changed && "about "}
                          {Math.round(p.uncovered_share * 100)}% of area beyond 1 mile · {fmtInt(p.snap_households)} SNAP households in tract
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 text-xs text-ink-2">
                    {meta.data.coverage.definition}{" "}
                    <a className="text-forest underline underline-offset-2" href={meta.data.coverage.definition_source}>
                      USDA ERS documentation
                    </a>
                    . Our 1-mile measure, not USDA’s official designation.
                  </p>
                </details>
              )}
            </div>

            <aside aria-label="Selected store" className="min-w-0">
              {sim.items.length > 0 && !sim.result && <Skeleton className="mb-6 h-40 w-full" />}
              {sim.result && (
                <ScenarioPanel result={sim.result} shifts={shifts} scores={sim.scores} typical={meta.data?.type_rates.by_type} onRemove={sim.remove} onReset={resetScenario} onRetry={sim.retryScore} />
              )}
              {selected ? <Receipt row={selected} scoresLoading={scoring} closeAction={tools ? closeButton(selected) : undefined} year={year} acsYears={acsYears} /> : <ReceiptSkeleton />}
            </aside>
          </div>
        </section>

        <section ref={reveal} aria-labelledby="stores" className="pb-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="stores" className="font-serif text-3xl">
                Stores on this map
              </h2>
              <p className="label-mono text-ink-2">
                {filtered.length} of {rows.length} Mecklenburg grocery stores open on {date} · sorted by risk{shown.length < filtered.length ? ` · showing ${shown.length}` : ""}
              </p>
              <CalibrationNote className="mt-1 max-w-xl" />
            </div>
            <div className="flex flex-wrap gap-2">
              <select aria-label="Store type" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="min-h-11 rounded-md border border-rule bg-paper-light px-2 text-sm">
                <option value="all">All store types</option>
                {TYPE_ORDER.map((t) => (
                  <option key={t} value={t}>
                    {TYPE_SHORT[t]}
                  </option>
                ))}
              </select>
              <select aria-label="Risk level" value={tierFilter} onChange={(e) => setTierFilter(e.target.value)} className="min-h-11 rounded-md border border-rule bg-paper-light px-2 text-sm">
                <option value="all">All risk levels</option>
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
                <option value="unscored">Not scored</option>
              </select>
              {pastYear && <LostFilterSelect value={chosenLost} onChange={setLost} />}
            </div>
          </div>
          <div className="mt-3 border-t-2 border-ink">
            <StoreList rows={shown} selectedId={selectedId} onSelect={select} loading={stores.loading} action={tools ? closeButton : undefined} showOutcome={pastYear} />
          </div>
          {shown.length < filtered.length && (
            <button type="button" onClick={() => setExpanded(true)} className="mt-4 min-h-11 rounded-md border border-rule bg-paper-light px-4 text-sm hover:bg-paper">
              Show all {filtered.length} stores
            </button>
          )}
          <p className="mt-6 text-sm text-ink-2">
            Search “{titleCase(query) || "…"}” matches store names, street addresses and ZIP codes. Scores come from the live model; the map shows the same stores.
          </p>
          <Link href={withYear("/highest-risk", year)} className="mt-3 inline-flex items-center gap-2 text-forest underline underline-offset-2">
            See highest-risk stores <ArrowRight className="size-4" aria-hidden />
          </Link>
        </section>
      </div>
      {tracts.data && tools && (
        <AddStoreDialog
          open={adding === "form"}
          draft={draft}
          onDraft={setDraft}
          tracts={tracts.data}
          typicalChain={typicalChainSize(stores.data)}
          onClose={() => setAdding("closed")}
          onPickOnMap={() => {
            setAdding("map");
            document.querySelector("#find figure")?.scrollIntoView({ block: "start" });
          }}
          onAdd={(store) => {
            setAdding("closed");
            sim.add(store);
            setDraft((d) => ({ ...d, lat: "", lon: "" })); // the next store needs its own spot
          }}
        />
      )}
    </>
  );
}
