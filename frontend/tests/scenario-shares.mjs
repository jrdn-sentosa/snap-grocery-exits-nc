// Runs what-if scenarios on the site (Jan 1, 2026, food-desert layer) and writes what the map shows, for src/site/03_check_scenario_shares.py.
//
//   node tests/scenario-shares.mjs [--origin URL] [--out results.json]
//   uv run python src/site/03_check_scenario_shares.py results.json
//
// Every change is made through the page's own controls (select a store, "What if the selected store closed?", pick a spot, "Add a store
// here"). For each scenario it records every tract's share beyond 1 mile (path[data-share]), the highlighted tracts, the legend label and,
// per change, the next SNAP grocery and the gap verdict shown in the scenario panel.
import { chromium } from "playwright";
import fs from "node:fs";

const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const ORIGIN = arg("origin", "http://localhost:3000").replace(/\/+$/, "");
const OUT = arg("out", "scenario-results.json");

// Harris Teeter 340 and Target 966 stand 0.01 mile apart: closing either alone uncovers almost nothing, closing both leaves a gap.
// The 5-change scenario closes those two and Publix 1765 and adds two stores, one beside the closed Publix (so the two changes overlap).
const PUBLIX_1765 = { id: "1529548", name: "Publix North Carolina LP 1765", lon: -80.80436, lat: 35.45281 };
const SCENARIOS = [
  { label: "no scenario", closed: [], added: [] },
  { label: "close Harris Teeter 340 alone", closed: [["775856", "Harris Teeter 340"]], added: [] },
  { label: "close Target 966 alone", closed: [["902413", "Target Store 966"]], added: [] },
  { label: "close Harris Teeter 340 + Target 966 (adjacent; a gap only together)", closed: [["775856", "Harris Teeter 340"], ["902413", "Target Store 966"]], added: [] },
  // Harris Teeter 366 and Walmart Supercenter 5481 stand 0.35 mile apart with every other NC SNAP grocery about 3 miles away: alone, each
  // closure leaves the other within 1 mile (no gap); together, each store's next SNAP grocery is about 3 miles away (a gap).
  { label: "close Harris Teeter 366 alone", closed: [["1384014", "Harris Teeter 366"]], added: [] },
  { label: "close Harris Teeter 366 + Walmart Supercenter 5481 (adjacent; a gap only together)", closed: [["1384014", "Harris Teeter 366"], ["740273", "Walmart SUPERCENTER 5481"]], added: [] },
  {
    label: "2 added, 3 closed (one added beside the closed Publix 1765)",
    closed: [["775856", "Harris Teeter 340"], ["902413", "Target Store 966"], [PUBLIX_1765.id, PUBLIX_1765.name]],
    added: [[PUBLIX_1765.lon + 0.006, PUBLIX_1765.lat - 0.004], [-80.90096, 35.20792]],
  },
];

const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
await page.goto(ORIGIN + "/", { waitUntil: "networkidle", timeout: 120000 });
await page.locator("button[aria-pressed]").filter({ hasText: /%/ }).first().waitFor({ timeout: 120000 });
await page.getByRole("button", { name: "Food desert", exact: true }).click();
const tools = page.locator("[data-sim-tools]");

async function closeStore(id, name) {
  await page.locator("#q").fill(name);
  await page.waitForTimeout(300);
  const btn = page.locator("section[aria-labelledby=stores] ul button[aria-pressed]").filter({ hasText: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") });
  if ((await btn.count()) !== 1) throw new Error(`expected one list button for ${name} (${id}), found ${await btn.count()}`);
  await btn.click();
  await page.locator("#q").fill("");
  await tools.getByRole("button", { name: /What if the selected store closed/ }).click();
}
async function addStore(lon, lat) {
  await page.locator("#spot-tract").selectOption({ index: 1 });   // any tract gives a spot; the exact coordinates are typed below
  await tools.getByRole("button", { name: /Add a store here/ }).click();
  await page.locator("#add-lat").fill(String(lat));
  await page.locator("#add-lon").fill(String(lon));
  await page.getByRole("button", { name: "Add and score" }).click();
}
async function read() {
  await page.waitForTimeout(800);
  const shares = Object.fromEntries(await page.$$eval("path[data-geoid]", (ps) => ps.map((p) => [p.getAttribute("data-geoid"), Number(p.getAttribute("data-share"))])));
  const flagged = await page.$$eval("path[data-flagged-tract]", (ps) => ps.map((p) => p.getAttribute("data-flagged-tract")));
  const legend = (await page.locator("[data-scenario-label]").count()) ? (await page.locator("[data-scenario-label]").first().innerText()).trim() : null;
  const items = await page.$$eval("[data-change-item]", (lis) => lis.map((li) => ({ kind: li.getAttribute("data-change-item"), text: li.innerText.replace(/\s+/g, " ").trim(), gap: li.querySelector("[data-gap]")?.getAttribute("data-gap") })));
  const lostArea = await page.locator("[data-scenario-panel] dt", { hasText: "Newly beyond 1 mile" }).locator("xpath=following-sibling::dd").first().innerText().catch(() => null);
  return { shares, flagged, legend, items, lostArea };
}

const results = [];
for (const sc of SCENARIOS) {
  if ((await tools.getByRole("button", { name: /Reset all/ }).count()) > 0) await tools.getByRole("button", { name: /Reset all/ }).click();
  for (const [id, name] of sc.closed) await closeStore(id, name);
  for (const [lon, lat] of sc.added) await addStore(lon, lat);
  const got = await read();
  const kind = !sc.closed.length && !sc.added.length ? "none" : "scenario";
  results.push({ kind, label: sc.label, closed: sc.closed.map((c) => c[0]), added: sc.added, ...got });
  console.log(`${sc.label}: legend ${JSON.stringify(got.legend)}, newly beyond 1 mile ${got.lostArea ?? "-"}, ${got.flagged.length} highlighted`);
  for (const it of got.items) console.log(`    ${it.kind}: gap ${it.gap} · ${it.text.slice(0, 150)}`);
}
fs.writeFileSync(OUT, JSON.stringify(results, null, 1));
console.log(`wrote ${OUT}`);
await browser.close();
