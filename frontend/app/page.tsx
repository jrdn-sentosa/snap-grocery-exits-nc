import { Home } from "@/components/site/home";
import { heroCells } from "@/lib/hero-cells";

export default function Page() {
  return <Home heroCells={heroCells()} />;
}
