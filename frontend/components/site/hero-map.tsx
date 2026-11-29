"use client";

import { geoMercator, geoPath } from "d3-geo";
import { useEffect, useMemo, useRef } from "react";
import type { TractsFile } from "@/lib/types";

const SIZE = 1000;
const EVERY_MS = 2500; // the CSS transition (.hero-cell in globals.css) takes the same time
// the site palette, softened toward the paper color
const HUES = ["--forest 24%", "--tomato 22%", "--mustard 42%", "--shade-2 62%"].map((h) => {
  const [name, amount] = h.split(" ");
  return `color-mix(in srgb, var(${name}) ${amount}, var(--paper))`;
});
const randomBelow = (n: number) => Math.floor(Math.random() * n);

/**
 * The backdrop behind the headline: the census tract cells, still. Every few seconds two to four of them ease into a soft hue and
 * later ease back; the browser does the fading from a class change, so there is no animation loop. Decoration only: it carries no
 * values, takes no pointer or keyboard input and is hidden from assistive technology. The timer stops while the map is off screen
 * or the tab is hidden, and never starts for people who prefer reduced motion. The interactive map is further down the page.
 */
export function HeroMap({ tracts }: { tracts: TractsFile }) {
  const ref = useRef<SVGSVGElement>(null);
  const cells = useMemo(() => {
    const path = geoPath(geoMercator().fitExtent([[0, 0], [SIZE, SIZE]], tracts as never)).digits(1);
    return tracts.features.map((f) => ({ id: f.properties.geoid, d: path(f as never) ?? "" }));
  }, [tracts]);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const all = svg.querySelectorAll<SVGPathElement>(".hero-cell");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lit: SVGPathElement[][] = []; // newest last
    let onScreen = false;
    let timer: number | undefined;

    // a cell is worth coloring only if some of it shows: inside the banner and not entirely behind the wash under the words
    function visible(cell: SVGPathElement) {
      const c = cell.getBoundingClientRect();
      const s = svg!.getBoundingClientRect();
      const w = svg!.closest("section")?.querySelector("[data-hero-wash]")?.getBoundingClientRect();
      const inBanner = c.right > s.left && c.left < s.right && c.bottom > s.top && c.top < s.bottom;
      return inBanner && !(w && c.left >= w.left && c.right <= w.right && c.top >= w.top && c.bottom <= w.bottom);
    }
    function tick() {
      // each set stays colored for two ticks: fading in, then holding, before it fades back
      if (lit.length > 1) lit.shift()?.forEach((c) => c.classList.remove("hero-lit"));
      const next: SVGPathElement[] = [];
      for (let n = 2 + randomBelow(3), tries = 0; next.length < n && tries < 80; tries++) {
        const cell = all[randomBelow(all.length)];
        if (!cell || cell.classList.contains("hero-lit") || !visible(cell)) continue;
        cell.style.setProperty("--hero-hue", HUES[randomBelow(HUES.length)]);
        cell.classList.add("hero-lit");
        next.push(cell);
      }
      lit.push(next);
    }
    function sync() {
      const run = onScreen && !document.hidden && !reduced.matches;
      if (run && timer === undefined) timer = window.setInterval(tick, EVERY_MS);
      if (!run && timer !== undefined) {
        window.clearInterval(timer);
        timer = undefined;
      }
      if (reduced.matches) lit.splice(0).forEach((set) => set.forEach((c) => c.classList.remove("hero-lit"))); // the still frame
    }

    const watcher = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      sync();
    });
    watcher.observe(svg);
    document.addEventListener("visibilitychange", sync);
    reduced.addEventListener("change", sync);
    return () => {
      watcher.disconnect();
      document.removeEventListener("visibilitychange", sync);
      reduced.removeEventListener("change", sync);
      window.clearInterval(timer);
    };
  }, [cells]);

  // the view is the middle of the county, so cells reach the edges of the banner around the headline
  return (
    <svg ref={ref} viewBox={`${SIZE * 0.2} ${SIZE * 0.2} ${SIZE * 0.6} ${SIZE * 0.6}`} preserveAspectRatio="xMidYMid slice" focusable={false} className="h-full w-full">
      {cells.map((c) => (
        <path key={c.id} d={c.d} className="hero-cell" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
