/** The home banner's tract outlines, worked out when the page is built, so the map is in the HTML from the first paint. */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { geoMercator, geoPath } from "d3-geo";
import type { TractsFile } from "./types";

export const HERO_SIZE = 1000;

export function heroCells(): string[] {
  const tracts = JSON.parse(readFileSync(join(process.cwd(), "public", "data", "tracts.geojson"), "utf8")) as TractsFile;
  const path = geoPath(geoMercator().fitExtent([[0, 0], [HERO_SIZE, HERO_SIZE]], tracts as never)).digits(1);
  return tracts.features.map((f) => path(f as never) ?? "");
}
