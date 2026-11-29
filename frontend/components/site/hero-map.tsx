"use client";

import { useEffect, useRef } from "react";

const EVERY_MS = 2500; // the CSS transition (.hero-cell in globals.css) takes the same time
const randomBelow = (n: number) => Math.floor(Math.random() * n);

/**
 * The backdrop behind the headline: the census tract cells, still. Every few seconds two to four of them ease into a faint red and
 * later ease back; only their opacity changes, and the browser does the fading from a class change. Decoration only: it carries no
 * values, takes no pointer or keyboard input and is hidden from assistive technology. The timer stops while the map is off screen
 * or the tab is hidden, and never starts for people who prefer reduced motion. The interactive map is further down the page.
 * `cells` are SVG paths in a 1000 x 1000 space (lib/hero-cells.ts).
 */
export function HeroMap({ cells }: { cells: string[] }) {
  const ref = useRef<SVGSVGElement>(null);

  useEffect(() => {
    const svg = ref.current;
    if (!svg) return;
    const all = svg.querySelectorAll<SVGPathElement>(".hero-cell");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const lit: SVGPathElement[][] = []; // newest last
    let onScreen = false;
    let timer: number | undefined;

    // a cell is worth coloring only if it shows: its middle inside the banner and outside the faded oval around the headline
    // (the same oval as .hero-fade in globals.css)
    function visible(cell: SVGPathElement) {
      const c = cell.getBoundingClientRect();
      const s = svg!.getBoundingClientRect();
      const dx = (c.left + c.width / 2 - (s.left + s.width / 2)) / (0.65 * s.width);
      const dy = (c.top + c.height / 2 - (s.top + s.height / 2)) / (0.75 * s.height);
      const inBanner = Math.abs(dx) < 0.5 / 0.65 && Math.abs(dy) < 0.5 / 0.75;
      return inBanner && Math.hypot(dx, dy) > 0.55;
    }
    function tick() {
      // each set stays colored for two ticks: fading in, then holding, before it fades back
      if (lit.length > 1) lit.shift()?.forEach((c) => c.classList.remove("hero-lit"));
      const next: SVGPathElement[] = [];
      const free = Array.from(all).filter((c) => !c.classList.contains("hero-lit") && visible(c));
      for (let n = Math.min(2 + randomBelow(3), free.length); n > 0; n--) {
        const [cell] = free.splice(randomBelow(free.length), 1);
        cell.style.setProperty("--hero-strength", String((8 + randomBelow(13)) / 100)); // 8% to 20%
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
    <svg ref={ref} viewBox="200 200 600 600" preserveAspectRatio="xMidYMid slice" focusable={false} className="h-full w-full">
      {cells.map((d, i) => (
        <path key={i} d={d} className="hero-cell" vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
