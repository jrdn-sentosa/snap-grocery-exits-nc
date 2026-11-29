import type { PieCounts } from "@/lib/types";

/** The three ways a grocery authorization ended, in the order of the list beside the pie. Text colors keep 4.5:1 on each fill. */
export const PIE_SLICES = [
  { key: "other_exit", number: "1", title: "Other exits", body: "Authorization ended and no successor took over.", color: "#b23a12", text: "#fffdf7" },
  {
    key: "batch",
    number: "2",
    title: "Batch deauthorizations",
    body: "Ended on a date when many stores lost authorization at once. Counted as exits; results without them are reported too.",
    color: "#d97a57",
    text: "#1c2b22",
  },
  { key: "ownership_change", number: "3", title: "Ownership changes", body: "A successor record took over the same store. Not counted as an exit.", color: "#ecd9b3", text: "#1c2b22" },
] as const;

export const piePercent = (n: number, total: number) => `${((n / total) * 100).toFixed(1)}%`;

const C = 120; // center of every slice and of the crust
const R = 92; // slice radius
const CRUST_IN = R + 1.5;
const CRUST_OUT = 106; // where the scallops meet
const BUMPS = 30;

const point = (angle: number, radius: number) => `${(C + radius * Math.cos(angle)).toFixed(3)} ${(C + radius * Math.sin(angle)).toFixed(3)}`;
const circle = (radius: number) => `M ${C - radius} ${C} a ${radius} ${radius} 0 1 0 ${2 * radius} 0 a ${radius} ${radius} 0 1 0 ${-2 * radius} 0 Z`;

/** A ring with a scalloped outer edge, drawn wholly outside the slices so it changes no angle or radius. */
function crustPath(): string {
  const step = (2 * Math.PI) / BUMPS;
  const bump = (CRUST_OUT * step) / 1.7;
  let d = `M ${point(0, CRUST_OUT)}`;
  for (let i = 1; i <= BUMPS; i++) d += ` A ${bump.toFixed(2)} ${bump.toFixed(2)} 0 0 1 ${point(i * step, CRUST_OUT)}`;
  return `${d} Z ${circle(CRUST_IN)}`;
}

/** Pie of how grocery authorizations ended. Angles come from the counts; every slice shares one center. */
export function ExitPie({ pie }: { pie: PieCounts }) {
  const total = pie.ended;
  const slices = PIE_SLICES.map((s, i) => {
    const before = PIE_SLICES.slice(0, i).reduce((sum, p) => sum + pie[p.key].n, 0);
    const n = pie[s.key].n;
    const a0 = -Math.PI / 2 + (before / total) * 2 * Math.PI; // from twelve o'clock, clockwise
    const a1 = a0 + (n / total) * 2 * Math.PI;
    const mid = (a0 + a1) / 2;
    return {
      ...s,
      n,
      d: `M ${C} ${C} L ${point(a0, R)} A ${R} ${R} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${point(a1, R)} Z`,
      x: C + R * 0.6 * Math.cos(mid),
      y: C + R * 0.6 * Math.sin(mid),
    };
  });
  const description = `Pie chart of how ${total.toLocaleString("en-US")} SNAP grocery authorizations ended: ${slices
    .map((s) => `${s.title.toLowerCase()} ${piePercent(s.n, total)} (${s.n.toLocaleString("en-US")})`)
    .join(", ")}.`;

  return (
    <svg viewBox="0 0 240 240" className="mx-auto w-full max-w-[300px]" role="img" aria-label={description}>
      <g aria-hidden="true" data-crust>
        <path d={crustPath()} fill="var(--mustard)" fillRule="evenodd" stroke="var(--mustard-text)" strokeWidth={1.5} strokeLinejoin="round" />
        {/* a browned line along the inner part of the rim */}
        <circle cx={C} cy={C} r={(CRUST_IN + CRUST_OUT) / 2} fill="none" stroke="var(--mustard-text)" strokeOpacity={0.45} strokeWidth={2} strokeDasharray="2 6" />
      </g>
      {slices.map((s) => (
        <path key={s.key} d={s.d} fill={s.color} stroke="var(--paper)" strokeWidth={2} strokeLinejoin="round" data-slice={s.key} />
      ))}
      {slices.map((s) => (
        <text key={s.key} x={s.x} y={s.y} textAnchor="middle" fontFamily="var(--font-fraunces), serif" fontWeight="600" fill={s.text}>
          <tspan x={s.x} dy="-0.35em" fontSize="12">
            {s.number}
          </tspan>
          <tspan x={s.x} dy="1.25em" fontSize="18">
            {piePercent(s.n, total)}
          </tspan>
        </text>
      ))}
    </svg>
  );
}
