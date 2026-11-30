"use client";

import { useEffect, useRef, useState } from "react";
import { TYPE_ORDER, TYPE_SHORT } from "@/lib/format";
import { tractAt } from "@/lib/geo";
import type { NewStore } from "@/lib/new-store";
import { SCORE_DATE } from "@/lib/site";
import type { StoreType, TractsFile } from "@/lib/types";

/** What the form holds while it is closed for "pick the spot on the map" and reopened afterwards. */
export interface Draft {
  storeType: StoreType;
  chain: boolean;
  lat: string;
  lon: string;
}
export const EMPTY_DRAFT: Draft = { storeType: "Small Grocery Store", chain: false, lat: "", lon: "" };

const input = "mt-1 min-h-11 w-full rounded-md border border-rule bg-paper-light px-2 text-sm";

/** A native modal dialog (focus is trapped and Escape closes it), so a store can be added entirely from the keyboard. */
export function AddStoreDialog({
  open,
  draft,
  onDraft,
  tracts,
  typicalChain,
  onClose,
  onPickOnMap,
  onAdd,
}: {
  open: boolean;
  draft: Draft;
  onDraft: (d: Draft) => void;
  tracts: TractsFile;
  typicalChain: number;
  onClose: () => void;
  onPickOnMap: () => void;
  onAdd: (s: NewStore) => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  const lat = Number(draft.lat);
  const lon = Number(draft.lon);
  const hasSpot = draft.lat.trim() !== "" && draft.lon.trim() !== "" && Number.isFinite(lat) && Number.isFinite(lon);
  const tract = hasSpot ? tractAt([lon, lat], tracts) : undefined;
  const sorted = [...tracts.features].sort((a, b) => a.properties.name.localeCompare(b.properties.name, "en", { numeric: true }));

  function set(patch: Partial<Draft>) {
    setError(null);
    onDraft({ ...draft, ...patch });
  }

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!hasSpot) return setError("Choose a census tract, enter a latitude and longitude, or pick the spot on the map.");
    if (!tract) return setError("That spot is outside Mecklenburg County. Choose a spot inside the county.");
    onAdd({ lat, lon, storeType: draft.storeType, chainSize: draft.chain ? typicalChain : 1 });
  }

  return (
    <dialog
      ref={ref}
      onClose={() => {
        setError(null);
        if (open) onClose();
      }}
      aria-labelledby="add-title"
      className="m-auto max-h-[92dvh] w-[min(32rem,calc(100vw-2rem))] overflow-y-auto border-2 border-ink bg-paper p-0 text-ink backdrop:bg-ink/60"
    >
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <h2 id="add-title" className="font-serif text-3xl">
          Add a store here
        </h2>
        <p className="text-sm text-ink-2">A pretend store newly authorized on {SCORE_DATE}. It is not saved.</p>

        <div>
          <label htmlFor="add-type" className="label-mono text-ink-2">
            Store type
          </label>
          <select id="add-type" value={draft.storeType} onChange={(e) => set({ storeType: e.target.value as StoreType })} className={input}>
            {TYPE_ORDER.map((t) => (
              <option key={t} value={t}>
                {TYPE_SHORT[t]}
              </option>
            ))}
          </select>
        </div>

        <fieldset>
          <legend className="label-mono text-ink-2">Ownership</legend>
          <div className="mt-1 flex flex-wrap gap-x-5">
            {[
              [false, "Independent"],
              [true, `Part of a typical chain (${typicalChain} stores)`],
            ].map(([v, label]) => (
              <label key={String(v)} className="flex min-h-11 items-center gap-2 text-sm">
                <input type="radio" name="add-chain" checked={draft.chain === v} onChange={() => set({ chain: v as boolean })} />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label htmlFor="add-tract" className="label-mono text-ink-2">
            Census tract
          </label>
          <select
            id="add-tract"
            value={tract?.geoid ?? ""}
            onChange={(e) => {
              const p = tracts.features.find((f) => f.properties.geoid === e.target.value)?.properties;
              if (p) set({ lon: String(p.center[0]), lat: String(p.center[1]) });
              else set({ lon: "", lat: "" });
            }}
            className={input}
          >
            <option value="">— choose a tract —</option>
            {sorted.map((f) => (
              <option key={f.properties.geoid} value={f.properties.geoid}>
                {f.properties.name}
                {f.properties.low_income_uncovered ? " · low income, mostly beyond 1 mile" : ""}
              </option>
            ))}
          </select>
          <p className="mt-1 text-xs text-ink-2">Choosing a tract places the store at a point inside it. Adjust the coordinates below if you need to.</p>
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="add-lat" className="label-mono text-ink-2">
              Latitude
            </label>
            <input id="add-lat" inputMode="decimal" value={draft.lat} onChange={(e) => set({ lat: e.target.value })} placeholder="35.2271" className={input} aria-describedby={error ? "add-error" : undefined} />
          </div>
          <div>
            <label htmlFor="add-lon" className="label-mono text-ink-2">
              Longitude
            </label>
            <input id="add-lon" inputMode="decimal" value={draft.lon} onChange={(e) => set({ lon: e.target.value })} placeholder="-80.8431" className={input} aria-describedby={error ? "add-error" : undefined} />
          </div>
        </div>

        {error && (
          <p id="add-error" role="alert" className="text-sm text-tomato">
            {error}
          </p>
        )}

        <div className="flex flex-wrap gap-2">
          <button type="submit" className="btn-primary min-h-11 rounded-md bg-forest px-4 font-medium text-paper-light hover:bg-forest-dark">
            Add and score
          </button>
          <button type="button" onClick={onPickOnMap} className="min-h-11 rounded-md border border-ink bg-paper-light px-4 hover:bg-paper">
            Pick the spot on the map
          </button>
          <button type="button" onClick={onClose} className="min-h-11 rounded-md border border-rule bg-paper-light px-4 hover:bg-paper">
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  );
}
