/**
 * Geometry for the what-if simulator, all in the browser. Straight-line (great-circle) distance. Households are census-tract counts
 * spread evenly over each tract's area, so every household figure here is an estimate. Only Mecklenburg tracts are measured.
 */
import { area } from "@turf/area";
import { booleanPointInPolygon } from "@turf/boolean-point-in-polygon";
import { circle } from "@turf/circle";
import { difference } from "@turf/difference";
import { featureCollection } from "@turf/helpers";
import { intersect } from "@turf/intersect";
import type { Coverage, LonLat, TractsFile } from "./types";

type Poly = GeoJSON.Feature<GeoJSON.Polygon | GeoJSON.MultiPolygon>;

export const EARTH_MI = 6371008.8 / 1609.344;
const SQM_PER_SQMI = 2_589_988.110336;
const rad = (d: number) => (d * Math.PI) / 180;

export function miles(a: LonLat, b: LonLat): number {
  const s = Math.sin(rad(b[1] - a[1]) / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(rad(b[0] - a[0]) / 2) ** 2;
  return 2 * EARTH_MI * Math.asin(Math.sqrt(s));
}

const mileCircle = (c: LonLat, radius: number) => circle(c, radius, { units: "miles", steps: 128 }) as Poly;

/** Every grocery that covers ground on the score date: North Carolina (without the excluded record) and South Carolina. */
export function groceryPoints(cov: Coverage, excludeId?: string): LonLat[] {
  return [...cov.groceries.filter((g) => g[0] !== excludeId).map((g): LonLat => [g[1], g[2]]), ...cov.sc_groceries];
}

export const countsAsCoverage = (cov: Coverage, recordId: string) => cov.groceries.some((g) => g[0] === recordId);

export interface Change {
  /** ground within Mecklenburg that would newly be beyond (close) or within (add) 1 mile of a SNAP grocery */
  areaSqMi: number;
  snapHouseholds: number;
  noCarHouseholds: number;
  /** tracts touched whose household counts are missing, so they add nothing to the estimates */
  tractsMissingCounts: number;
  /** the share of each touched tract's area that changes (0-1); only tracts the changed ground overlaps */
  tracts: { geoid: string; share: number }[];
  /** wound for d3-geo (clockwise outer rings); null when nothing changes */
  geometry: GeoJSON.MultiPolygon | null;
}

function bounds(g: GeoJSON.Polygon | GeoJSON.MultiPolygon): [number, number, number, number] {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const rings = g.type === "Polygon" ? g.coordinates : g.coordinates.flat();
  for (const ring of rings)
    for (const [x, y] of ring) {
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  return [x0, y0, x1, y1];
}

/** d3-geo reads rings on the sphere: outer rings must run clockwise and holes counter-clockwise (the reverse of RFC 7946). */
function windForD3(rings: GeoJSON.Position[][]): GeoJSON.Position[][] {
  return rings.map((ring, i) => {
    let twice = 0;
    for (let j = 0; j < ring.length - 1; j++) twice += ring[j][0] * ring[j + 1][1] - ring[j + 1][0] * ring[j][1];
    const clockwise = twice < 0;
    return clockwise === (i === 0) ? ring : [...ring].reverse();
  });
}

/**
 * The part of a 1-mile circle around `center` that no other grocery circle covers: what closing the store there would uncover, or
 * what opening one there would newly cover (the same area). `excludeId` removes the closing store from the others.
 */
export function coverageChange(center: LonLat, cov: Coverage, tracts: TractsFile, excludeId?: string): Change {
  const r = cov.radius_mi;
  let rest: Poly | null = mileCircle(center, r);
  const others = groceryPoints(cov, excludeId).filter((p) => miles(center, p) < 2 * r + 0.01);
  if (others.length) rest = difference(featureCollection([rest, ...others.map((p) => mileCircle(p, r))])) as Poly | null;

  const out: Change = { areaSqMi: 0, snapHouseholds: 0, noCarHouseholds: 0, tractsMissingCounts: 0, tracts: [], geometry: null };
  if (!rest) return out;
  const [ax0, ay0, ax1, ay1] = bounds(rest.geometry);
  const pieces: GeoJSON.Position[][][] = [];
  let sqm = 0;
  for (const f of tracts.features) {
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const [x0, y0, x1, y1] = bounds(g);
    if (x1 < ax0 || x0 > ax1 || y1 < ay0 || y0 > ay1) continue;
    const tract: Poly = { type: "Feature", properties: {}, geometry: g };
    const piece = intersect(featureCollection([rest, tract])) as Poly | null;
    if (!piece) continue;
    const a = area(piece);
    if (a < 50) continue; // slivers along shared edges (under 50 square metres)
    const share = Math.min(1, a / area(tract));
    const { snap_households: snap, no_car_households: car } = f.properties;
    if (snap == null || car == null) out.tractsMissingCounts++;
    out.snapHouseholds += share * (snap ?? 0);
    out.noCarHouseholds += share * (car ?? 0);
    out.tracts.push({ geoid: f.properties.geoid, share });
    sqm += a;
    const polys = piece.geometry.type === "Polygon" ? [piece.geometry.coordinates] : piece.geometry.coordinates;
    pieces.push(...polys.map(windForD3));
  }
  out.areaSqMi = sqm / SQM_PER_SQMI;
  out.geometry = pieces.length ? { type: "MultiPolygon", coordinates: pieces } : null;
  return out;
}

/** The Mecklenburg tract containing a point, if any. */
export function tractAt(point: LonLat, tracts: TractsFile) {
  return tracts.features.find((f) => booleanPointInPolygon(point, f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon))?.properties;
}
