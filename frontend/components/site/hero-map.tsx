import type { HeroCell } from "@/lib/hero-cells";

/**
 * The backdrop behind the headline: the census tract cells, some of them tinted, with no motion. Decoration only: it carries no
 * values, takes no pointer or keyboard input and is hidden from assistive technology. The interactive map is further down the page.
 * `cells` come from lib/hero-cells.ts; `view` is the part of that drawing the banner shows.
 */
export function HeroMap({ cells, view }: { cells: HeroCell[]; view: string }) {
  return (
    <svg viewBox={view} preserveAspectRatio="xMidYMid slice" focusable={false} className="h-full w-full">
      {cells.map((c, i) => (
        <path key={i} d={c.d} className={`hero-cell ${c.tone}`} />
      ))}
    </svg>
  );
}
