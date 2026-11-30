"use client";

import { geoCircle, geoMercator, geoPath } from "d3-geo";
import { pointer, select } from "d3-selection";
import { zoom as d3zoom, zoomIdentity, type ZoomBehavior } from "d3-zoom";
import { Minus, Plus } from "lucide-react";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { displayName } from "@/lib/format";
import { classify, type ShadeMode } from "@/lib/shading";
import type { Row } from "@/lib/derived";
import type { TractShift } from "@/lib/scenario-shares";
import type { LonLat, Tier, TractsFile } from "@/lib/types";

/** What a simulator scenario (one or more changes) draws on the map. */
export interface Overlay {
  /** ground that would newly be beyond 1 mile of any SNAP grocery, for the whole scenario */
  lost: GeoJSON.MultiPolygon | null;
  /** ground that would newly be within 1 mile, for the whole scenario */
  gained: GeoJSON.MultiPolygon | null;
  /** closed stores: their dots are crossed out and they get no 1-mile circle */
  closedIds: string[];
  /** added stores: a diamond and a dashed 1-mile circle each */
  added: LonLat[];
  /** the latest change, brought into view */
  focus: LonLat | null;
}
const TONE = { lost: { fill: "#4b2e83", stroke: "#2d1a57" }, gained: { fill: "#0f766e", stroke: "#064e48" } };

const W = 800;
const H = 1000;
const MILE_DEG = (1609.344 / 6371008.8) * (180 / Math.PI); // 1 mile as degrees of arc on the sphere

const DOT: Record<Tier | "none", { fill: string; stroke: string; r: number }> = {
  high: { fill: "#b23a12", stroke: "#7a2509", r: 7 },
  medium: { fill: "#d9a441", stroke: "#8a5a06", r: 6 },
  low: { fill: "#fffdf7", stroke: "#4a5a50", r: 5 },
  none: { fill: "#e1dbcf", stroke: "#6f7d73", r: 5 },
};

interface Props {
  tracts: TractsFile;
  mode: ShadeMode;
  rows?: Row[];
  selectedId?: string | null;
  /** record ids that match the current search; others are dimmed. undefined = no filter */
  matchIds?: Set<string>;
  onSelect?: (id: string) => void;
  className?: string;
  overlay?: Overlay | null;
  /** tracts a scenario changes; applied to the food-desert layer only */
  shifts?: TractShift[];
  /** when set, the next click on the map picks a spot instead of selecting a store */
  onPlace?: (at: LonLat) => void;
  /** past years (2022-2024): ring the stores that lost SNAP within 12 months */
  showOutcome?: boolean;
  /** the spot picked for "Add a store here", not yet added */
  spot?: LonLat | null;
}

/** ring around a store that lost SNAP within 12 months (past years only; the what-if overlay that uses this purple is 2026-only) */
export const LOST_RING = "#4b2e83";

export function TractMap({ tracts, mode, rows = [], selectedId, matchIds, onSelect, className, overlay, shifts, onPlace, showOutcome, spot }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [t, setT] = useState({ k: 1, x: 0, y: 0 });
  const hatchId = useId().replace(/:/g, "");

  const projection = useMemo(() => geoMercator().fitExtent([[12, 12], [W - 12, H - 12]], tracts as never), [tracts]);
  const pathGen = useMemo(() => geoPath(projection), [projection]);
  const shapes = useMemo(() => tracts.features.map((f) => ({ props: f.properties, d: pathGen(f as never) ?? "" })), [tracts, pathGen]);
  const paths = useMemo(() => {
    const moved = new Map(mode === "desert" ? shifts?.map((s) => [s.geoid, s]) : []);
    return shapes.map(({ props, d }) => {
      const s = moved.get(props.geoid);
      const p = s ? { ...props, uncovered_share: s.after, low_income_uncovered: s.flaggedAfter } : props;
      return { id: p.geoid, d, cls: classify(p, mode), name: p.name, share: mode === "desert" ? p.uncovered_share : undefined, flagged: mode === "desert" && p.low_income_uncovered };
    });
  }, [shapes, mode, shifts]);
  const pts = useMemo(
    () =>
      rows
        .filter((r) => r.store.lat != null && r.store.lon != null)
        .map((r) => {
          const [x, y] = projection([r.store.lon!, r.store.lat!]) ?? [0, 0];
          return { r, x, y };
        }),
    [rows, projection],
  );
  const selected = pts.find((p) => p.r.store.record_id === selectedId);
  // dashed 1-mile circles: around the selected store (unless it is closed in the scenario) and around every added store
  const closedIds = overlay?.closedIds;
  const ringCentres = useMemo(() => {
    const out: LonLat[] = [];
    if (selected && !closedIds?.includes(selected.r.store.record_id)) out.push([selected.r.store.lon!, selected.r.store.lat!]);
    return [...out, ...(overlay?.added ?? [])];
  }, [selected, closedIds, overlay?.added]);
  const rings = useMemo(() => ringCentres.map((c) => pathGen(geoCircle().center(c).radius(MILE_DEG).precision(2)() as never)).filter((d): d is string => !!d), [ringCentres, pathGen]);
  const lostGeo = overlay?.lost;
  const gainedGeo = overlay?.gained;
  const lostPath = useMemo(() => (lostGeo ? pathGen(lostGeo as never) : null), [lostGeo, pathGen]);
  const gainedPath = useMemo(() => (gainedGeo ? pathGen(gainedGeo as never) : null), [gainedGeo, pathGen]);
  const markers = (overlay?.added ?? []).map((c) => projection(c)).filter((p): p is [number, number] => !!p);
  const spotAt = spot ? projection(spot) : null;

  useEffect(() => {
    if (!svgRef.current) return;
    const svg = select(svgRef.current);
    const z = d3zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, 14])
      .translateExtent([[0, 0], [W, H]])
      .on("zoom", (e) => setT({ k: e.transform.k, x: e.transform.x, y: e.transform.y }));
    svg.call(z);
    svg.on("dblclick.zoom", null);
    zoomRef.current = z;
    return () => {
      svg.on(".zoom", null);
    };
  }, []);

  const zoomBy = useCallback((f: number) => {
    if (svgRef.current && zoomRef.current) select(svgRef.current).call(zoomRef.current.scaleBy, f);
  }, []);

  // keep the selected store in view when it changes (e.g. picked from the list)
  useEffect(() => {
    if (!selected || !svgRef.current || !zoomRef.current) return;
    const sx = selected.x * t.k + t.x;
    const sy = selected.y * t.k + t.y;
    if (sx < 60 || sx > W - 60 || sy < 60 || sy > H - 60) {
      const k = Math.max(t.k, 3);
      select(svgRef.current).call(zoomRef.current.transform, zoomIdentity.translate(W / 2 - selected.x * k, H / 2 - selected.y * k).scale(k));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  // bring the latest change into view
  const cx = overlay?.focus?.[0];
  const cy = overlay?.focus?.[1];
  useEffect(() => {
    if (cx == null || cy == null || !svgRef.current || !zoomRef.current) return;
    const p = projection([cx, cy]);
    if (!p) return;
    select(svgRef.current).call(zoomRef.current.transform, zoomIdentity.translate(W / 2 - p[0] * 3, H / 2 - p[1] * 3).scale(3));
  }, [cx, cy, projection]);

  function place(e: React.MouseEvent) {
    if (!onPlace || !svgRef.current) return;
    const [mx, my] = pointer(e.nativeEvent, svgRef.current);
    const at = projection.invert?.([(mx - t.x) / t.k, (my - t.y) / t.k]);
    if (at) onPlace([Math.round(at[0] * 1e5) / 1e5, Math.round(at[1] * 1e5) / 1e5]);
  }
  // a store dot always selects that store; only a click on open map picks a spot
  const pick = (id: string, e?: React.MouseEvent) => {
    e?.stopPropagation();
    onSelect?.(id);
  };

  const tf = `translate(${t.x} ${t.y}) scale(${t.k})`;
  const pos = selected ? { left: ((selected.x * t.k + t.x) / W) * 100, top: ((selected.y * t.k + t.y) / H) * 100 } : null;

  return (
    <div className={`relative ${className ?? ""}`}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${H}`}
        preserveAspectRatio="xMidYMid meet"
        className={`h-full w-full touch-none ${onPlace ? "cursor-crosshair" : "cursor-grab active:cursor-grabbing"}`}
        onClick={onPlace ? place : undefined}
        role="img"
        aria-label="Map of Mecklenburg County census tracts with SNAP grocery stores. Use the store list for keyboard access."
      >
        <defs>
          {/* "not enough data" tracts: a light hatch, so they read as unknown rather than as a low value */}
          <pattern id={hatchId} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="7" height="7" fill="#f4efe3" />
            <line x1="0" y1="0" x2="0" y2="7" stroke="#cfc6b0" strokeWidth="2" />
          </pattern>
          {/* highlighted tracts carry dots as well as a heavy outline, so they do not rely on color */}
          <pattern id={`${hatchId}-flag`} width={8 / t.k} height={8 / t.k} patternUnits="userSpaceOnUse">
            <circle cx={4 / t.k} cy={4 / t.k} r={1.4 / t.k} fill="#1c2b22" />
          </pattern>
        </defs>
        <g transform={tf}>
          {paths.map((p) => (
            <path key={p.id} d={p.d} fill={p.cls.kind === "low_data" ? `url(#${hatchId})` : p.cls.color} stroke="#fffdf7" strokeWidth={0.8 / t.k} vectorEffect="non-scaling-stroke" data-geoid={p.id} data-share={p.share}>
              <title>{`${p.name}: ${p.cls.label}`}</title>
            </path>
          ))}
          {paths
            .filter((p) => p.flagged)
            .map((p) => (
              <path key={`flag-${p.id}`} d={p.d} fill={`url(#${hatchId}-flag)`} stroke="#1c2b22" strokeWidth={2.5} vectorEffect="non-scaling-stroke" data-flagged-tract={p.id}>
                <title>{`${p.name}: ${p.cls.label}`}</title>
              </path>
            ))}
          {/* the changed ground is outlined (a light halo under a colored line), so the new tract shading shows through it */}
          {(["lost", "gained"] as const).map((tone) => {
            const d = tone === "lost" ? lostPath : gainedPath;
            return d ? (
              <g key={tone}>
                <path d={d} fill="none" stroke="#fffdf7" strokeWidth={5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                <path d={d} fill={TONE[tone].fill} fillOpacity={0.08} stroke={TONE[tone].stroke} strokeWidth={2.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" data-change={tone} />
              </g>
            ) : null;
          })}
          {rings.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#1c2b22" strokeWidth={1.5} strokeDasharray="5 4" vectorEffect="non-scaling-stroke" data-ring />
          ))}
          {pts.map(({ r, x, y }) => {
            const d = DOT[r.pred?.tier ?? "none"];
            const dim = matchIds && !matchIds.has(r.store.record_id);
            const isSel = r.store.record_id === selectedId;
            return (
              <g key={r.store.record_id} opacity={dim ? 0.25 : 1}>
              {showOutcome && r.outcome === 1 && (
                <>
                  <circle cx={x} cy={y} r={((isSel ? d.r + 2 : d.r) + 6) / Math.sqrt(t.k)} fill="none" stroke="#fffdf7" strokeWidth={5 / Math.sqrt(t.k)} aria-hidden />
                  <circle cx={x} cy={y} r={((isSel ? d.r + 2 : d.r) + 6) / Math.sqrt(t.k)} fill="none" stroke={LOST_RING} strokeWidth={2.5 / Math.sqrt(t.k)} onClick={(e) => pick(r.store.record_id, e)} className="cursor-pointer" data-lost aria-hidden />
                </>
              )}
              <circle cx={x} cy={y} r={((isSel ? d.r + 2 : d.r) + 2.5) / Math.sqrt(t.k)} fill="#fffdf7" opacity={0.9} onClick={(e) => pick(r.store.record_id, e)} className="cursor-pointer" aria-hidden />
              <circle
                cx={x}
                cy={y}
                r={(isSel ? d.r + 2 : d.r) / Math.sqrt(t.k)}
                fill={d.fill}
                stroke={isSel ? "#1c2b22" : d.stroke}
                strokeWidth={(isSel ? 2.5 : 1.5) / Math.sqrt(t.k)}
                strokeDasharray={r.pred ? undefined : "2 2"}
                className="cursor-pointer"
                onClick={(e) => pick(r.store.record_id, e)}
                aria-hidden
              />
              {overlay?.closedIds.includes(r.store.record_id) && (
                <path d={`M ${x - 11 / Math.sqrt(t.k)} ${y - 11 / Math.sqrt(t.k)} l ${22 / Math.sqrt(t.k)} ${22 / Math.sqrt(t.k)} m 0 ${-22 / Math.sqrt(t.k)} l ${-22 / Math.sqrt(t.k)} ${22 / Math.sqrt(t.k)}`} stroke="#1c2b22" strokeWidth={4 / Math.sqrt(t.k)} data-closed />
              )}
              </g>
            );
          })}
          {markers.map((m, i) => (
            <rect key={i} x={m[0] - 8 / Math.sqrt(t.k)} y={m[1] - 8 / Math.sqrt(t.k)} width={16 / Math.sqrt(t.k)} height={16 / Math.sqrt(t.k)} transform={`rotate(45 ${m[0]} ${m[1]})`} fill={TONE.gained.fill} stroke="#fffdf7" strokeWidth={2.5 / Math.sqrt(t.k)} data-added />
          ))}
          {/* the picked spot, not yet added: a hollow diamond */}
          {spotAt && (
            <rect x={spotAt[0] - 9 / Math.sqrt(t.k)} y={spotAt[1] - 9 / Math.sqrt(t.k)} width={18 / Math.sqrt(t.k)} height={18 / Math.sqrt(t.k)} transform={`rotate(45 ${spotAt[0]} ${spotAt[1]})`} fill="#fffdf7" fillOpacity={0.6} stroke={TONE.gained.stroke} strokeWidth={2.5 / Math.sqrt(t.k)} strokeDasharray={`${4 / Math.sqrt(t.k)} ${3 / Math.sqrt(t.k)}`} data-spot />
          )}
        </g>
      </svg>
      {!overlay && selected && pos && (
        <div
          className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-[150%] whitespace-nowrap rounded-sm bg-ink px-2 py-1 text-xs text-paper-light"
          style={{ left: `${pos.left}%`, top: `${pos.top}%` }}
        >
          {displayName(selected.r.store.name)}
          {selected.r.pred ? ` · ${Math.round(selected.r.pred.probability * 100 * 10) / 10}%` : " · not scored"}
        </div>
      )}
      <div className="absolute right-3 top-3 flex flex-col border border-rule bg-paper-light">
        <button type="button" aria-label="Zoom in" className="grid size-11 place-items-center border-b border-rule hover:bg-paper" onClick={() => zoomBy(1.6)}>
          <Plus className="size-4" aria-hidden />
        </button>
        <button type="button" aria-label="Zoom out" className="grid size-11 place-items-center hover:bg-paper" onClick={() => zoomBy(1 / 1.6)}>
          <Minus className="size-4" aria-hidden />
        </button>
      </div>
    </div>
  );
}
