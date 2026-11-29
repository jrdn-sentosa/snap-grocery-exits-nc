"use client";

import { geoMercator, geoPath } from "d3-geo";
import { useMemo } from "react";
import { classify } from "@/lib/shading";
import type { TractsFile } from "@/lib/types";

const W = 800;
const H = 1000;

/**
 * The choropleth behind the home headline: tracts shaded by past exits, cropped to fill the banner. Decoration only: no legend,
 * tooltips, clicking or dragging, and hidden from assistive technology. The interactive map is further down the page.
 */
export function HeroMap({ tracts }: { tracts: TractsFile }) {
  const paths = useMemo(() => {
    const path = geoPath(geoMercator().fitExtent([[12, 12], [W - 12, H - 12]], tracts as never));
    return tracts.features.map((f) => {
      const cls = classify(f.properties, "exits");
      return { id: f.properties.geoid, d: path(f as never) ?? "", fill: cls.kind === "low_data" ? "#ebe4d2" : cls.color };
    });
  }, [tracts]);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" focusable={false} className="h-full w-full">
      {paths.map((p) => (
        <path key={p.id} d={p.d} fill={p.fill} stroke="#fffdf7" strokeWidth={0.8} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
