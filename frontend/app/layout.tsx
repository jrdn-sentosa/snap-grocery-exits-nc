import type { Metadata, Viewport } from "next";
import { Bagel_Fat_One, Fraunces, IBM_Plex_Mono, Inter_Tight, Instrument_Serif } from "next/font/google";
import "./globals.css";
import { Header } from "@/components/site/header";
import { Footer } from "@/components/site/footer";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ForecastBand } from "@/components/site/forecast-band";
import { FORECAST_NOTE } from "@/lib/site";

const bagel = Bagel_Fat_One({ weight: "400", subsets: ["latin"], variable: "--font-bagel" });
// the headline face: preloaded, and text shows in the fallback until it arrives
const instrument = Instrument_Serif({ weight: "400", style: ["normal", "italic"], subsets: ["latin"], variable: "--font-instrument", display: "swap", preload: true });
const interTight = Inter_Tight({ subsets: ["latin"], variable: "--font-inter-tight" });
const plexMono = IBM_Plex_Mono({ weight: ["400", "500"], subsets: ["latin"], variable: "--font-plex-mono" });
const fraunces = Fraunces({ weight: ["500", "600"], subsets: ["latin"], variable: "--font-fraunces" });

export const metadata: Metadata = {
  title: { default: "SNAPshot: SNAP grocery exit risk, Charlotte–Mecklenburg", template: "%s · SNAPshot" },
  applicationName: "SNAPshot",
  description:
    `Which SNAP-authorized grocery stores in Mecklenburg County are most likely to lose SNAP authorization, and who would be left without one nearby. ${FORECAST_NOTE}`,
};
export const viewport: Viewport = { width: "device-width", initialScale: 1 };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${bagel.variable} ${instrument.variable} ${interTight.variable} ${plexMono.variable} ${fraunces.variable}`}>
      <body className="min-h-screen flex flex-col">
        <TooltipProvider>
          <a href="#main" className="no-print sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-md focus:bg-forest focus:px-4 focus:py-2 focus:text-paper-light">
            Skip to main content
          </a>
          <Header />
          <ForecastBand />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            {children}
          </main>
          <Footer />
        </TooltipProvider>
      </body>
    </html>
  );
}
