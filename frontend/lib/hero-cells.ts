/**
 * The home banner's tract cells, worked out when the page is built, so the map is in the HTML from the first paint. They are a
 * drawing, not data: outlines are heavily simplified (neighbors keep sharing their edges), coordinates are whole units, cells that
 * can never be seen are left out, and a fixed pseudo-random quarter start tinted.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { geoMercator } from "d3-geo";
import type { TractsFile } from "./types";

/** the county is fitted into a square of this size; the banner shows its middle (HERO_VIEW) */
const SIZE = 1000;
export const HERO_VIEW = { min: 200, span: 600 };
/** an oval at the middle that the fade (.hero-fade in globals.css) leaves almost blank on every screen shape */
const BLANK = { rx: 175, ry: 55 };
const TOLERANCE = 3; // units: about 7 px on a wide screen
const SHADES = 3; // deep red, coral and sand (.hero-cell.c0 to .c2)
const TINTED = 0.25;

export interface HeroCell {
  d: string;
  /** classes: the shade, and for a cell that starts tinted, its strength */
  tone: string;
}

type Point = [number, number];
const key = (p: Point) => `${p[0]},${p[1]}`;

/** Douglas-Peucker: drop points closer than TOLERANCE to the line between the points kept around them. */
function simplify(line: Point[]): Point[] {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]];
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]];
  const length = Math.hypot(dx, dy);
  let far = 0;
  let at = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const p = line[i];
    const d = length ? Math.abs(dy * (p[0] - a[0]) - dx * (p[1] - a[1])) / length : Math.hypot(p[0] - a[0], p[1] - a[1]);
    if (d > far) [far, at] = [d, i];
  }
  if (far <= TOLERANCE) return [a, b];
  return [...simplify(line.slice(0, at + 1)).slice(0, -1), ...simplify(line.slice(at))];
}

/** A small seeded generator, so every build draws the same banner. */
function seeded(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function heroCells(): HeroCell[] {
  const tracts = JSON.parse(readFileSync(join(process.cwd(), "public", "data", "tracts.geojson"), "utf8")) as TractsFile;
  const projection = geoMercator().fitExtent([[0, 0], [SIZE, SIZE]], tracts as never);
  const cells = tracts.features.map((f) => {
    const g = f.geometry as GeoJSON.Polygon | GeoJSON.MultiPolygon;
    const polygons = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
    // outer rings only, projected and open (the closing point is implied)
    return polygons.map((rings) => rings[0].slice(0, -1).map((p) => projection(p as Point)!.map((v) => Math.round(v * 10) / 10) as Point));
  });

  // a vertex where more than two boundary lines meet must survive, so that neighbors are simplified between the same points
  const neighbors = new Map<string, Set<string>>();
  for (const rings of cells)
    for (const ring of rings)
      ring.forEach((p, i) => {
        const set = neighbors.get(key(p)) ?? new Set<string>();
        set.add(key(ring[(i + 1) % ring.length])).add(key(ring[(i + ring.length - 1) % ring.length]));
        neighbors.set(key(p), set);
      });

  function outline(ring: Point[]): string {
    const joints = ring.flatMap((p, i) => (neighbors.get(key(p))!.size > 2 ? [i] : []));
    if (joints.length < 2) joints.splice(0, joints.length, 0, Math.floor(ring.length / 2));
    const points = joints.flatMap((from, j) => {
      const to = joints[(j + 1) % joints.length];
      const arc = from < to ? ring.slice(from, to + 1) : [...ring.slice(from), ...ring.slice(0, to + 1)];
      // simplify a shared edge in the same direction for both of its cells
      const forward = key(arc[0]) < key(arc[arc.length - 1]);
      const kept = forward ? simplify(arc) : simplify([...arc].reverse()).reverse();
      return kept.slice(0, -1);
    });
    const whole = points.map((p) => [Math.round(p[0]), Math.round(p[1])] as Point).filter((p, i, all) => i === 0 || key(p) !== key(all[i - 1]));
    if (whole.length < 3) return "";
    // relative steps are shorter than absolute positions
    return `M${whole[0][0]} ${whole[0][1]}l${whole.slice(1).map((p, i) => `${p[0] - whole[i][0]} ${p[1] - whole[i][1]}`).join(" ")}z`.replace(/ -/g, "-");
  }

  const { min, span } = HERO_VIEW;
  const random = seeded(2024);
  return cells.flatMap((rings) => {
    const all = rings.flat();
    const xs = all.map((p) => p[0]);
    const ys = all.map((p) => p[1]);
    const outside = Math.max(...xs) <= min || Math.min(...xs) >= min + span || Math.max(...ys) <= min || Math.min(...ys) >= min + span;
    const blank = all.every((p) => Math.hypot((p[0] - SIZE / 2) / BLANK.rx, (p[1] - SIZE / 2) / BLANK.ry) <= 1);
    if (outside || blank) return [];
    const d = rings.map(outline).join("");
    if (!d) return [];
    const shade = `c${Math.floor(random() * SHADES)}`;
    const tone = random() < TINTED ? `${shade} t${1 + Math.floor(random() * 3)}` : shade;
    return [{ d, tone }];
  });
}
