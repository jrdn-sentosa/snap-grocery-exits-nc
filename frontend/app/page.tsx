import { Home } from "@/components/site/home";
import { HERO_VIEW, heroCells } from "@/lib/hero-cells";

export default function Page() {
  const view = `${HERO_VIEW.min} ${HERO_VIEW.min} ${HERO_VIEW.span} ${HERO_VIEW.span}`;
  return <Home heroCells={heroCells()} heroView={view} />;
}
