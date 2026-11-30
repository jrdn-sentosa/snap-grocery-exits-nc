// Browser checks for the SNAPshot site (2026 forecast): page content, API calls, key flows and axe, on desktop (1440x900) and phone (390x844).
// How to run: frontend/tests/README.md. Exits non-zero if any check fails.
//
//   node tests/site-check.mjs [--origin URL] [--share "?_vercel_share=..."] [--api-host HOST] [--axe PATH]
//
// Defaults: the production site and production API. For a protected Vercel preview, pass --share with a share-link query string.
// Optional: CHROME_PATH to use an already-installed Chromium instead of Playwright's download.
//
// Checks per page (/, /highest-risk, /check, /how-it-works, /help): the forecast line and the late-2025 data caveat are shown; no leftover
// 2024-cohort text; axe (default rules: WCAG 2.x A/AA and best practices) finds no violation, run after a 4 s settle so fades do not produce
// false contrast failures; no console error and no HTTP error. Flows: a store's receipt and its "what if it closed" scenario (home); the
// shelves, the full table and the CSV download (Highest risk); a scored estimate from a store on the map (Check); the 2022-2024 test results,
// the 2026 limits card and the stocking note (How it works). Also: the first Tab reaches the skip link, every API call goes to --api-host,
// and meta.json holds score year 2026 with ACS 2019-2023.
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (name, dflt) => { const i = process.argv.indexOf(`--${name}`); return i > 0 ? process.argv[i + 1] : dflt; };
const ORIGIN = arg("origin", "https://snap-grocery-exits-nc.vercel.app").replace(/\/+$/, "");
const SHARE = arg("share", "");
const API_HOST = arg("api-host", "jrdn-sentosa--snap-grocery-exits-api.us-east.modal.run");
const AXE = arg("axe", path.join(here, "..", "node_modules", "axe-core", "axe.min.js"));

const FORECAST = "Predictions for 2026 (stores open on Jan 1, 2026). Outcomes not yet known.";
const BANNED = ["Jan 1, 2024", "2018–2022", "ACS 2018", "exits within 1 mile in 2023", "already passed", "not a forecast"];   // compared case-insensitively
const PAGES = ["/", "/highest-risk", "/check", "/how-it-works", "/help"];
const VIEWPORTS = { desktop: { width: 1440, height: 900 }, phone: { width: 390, height: 844 } };
const axeSrc = fs.readFileSync(AXE, "utf8");
const failures = [];
const ok = (cond, msg) => { if (!cond) failures.push(msg); console.log(`${cond ? "PASS" : "FAIL"}  ${msg}`); };

async function axe(page, label) {
  await page.waitForTimeout(4000);   // let fades/transitions finish: mid-animation colours give false contrast failures
  await page.addScriptTag({ content: axeSrc });
  const v = (await page.evaluate(async () => await window.axe.run(document))).violations;
  ok(v.length === 0, `${label}: axe violations ${v.length}${v.length ? " " + JSON.stringify(v.map((x) => [x.id, x.nodes.length, x.nodes[0]?.target])) : ""}`);
}

console.log(`site ${ORIGIN}  api ${API_HOST}`);
const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
for (const [vp, size] of Object.entries(VIEWPORTS)) {
  const ctx = await browser.newContext({ viewport: size, acceptDownloads: true });
  const page = await ctx.newPage();
  const consoleErrors = [], badResponses = [], apiCalls = [];
  page.on("console", (m) => { if (m.type() === "error") consoleErrors.push(m.text()); });
  page.on("pageerror", (e) => consoleErrors.push(String(e)));
  page.on("response", (r) => {
    const u = r.url();
    if (u.includes("modal.run")) apiCalls.push([new URL(u).host, new URL(u).pathname, r.status()]);
    if (r.status() >= 400 && !u.includes("_vercel_share") && !u.includes("favicon")) badResponses.push([r.status(), u]);
  });
  await page.goto(ORIGIN + "/" + SHARE, { waitUntil: "networkidle", timeout: 90000 });   // first load (sets the share cookie if any; wakes the API)

  for (const p of PAGES) {
    const L = `[${vp}] ${p}`;
    consoleErrors.length = 0; badResponses.length = 0;
    await page.goto(ORIGIN + p, { waitUntil: "networkidle", timeout: 90000 });
    await page.waitForTimeout(1500);
    const text = await page.locator("body").innerText();
    ok(text.includes(FORECAST), `${L}: forecast line present`);
    ok(text.includes("current to Dec 31, 2025"), `${L}: late-2025 data caveat present`);
    for (const b of BANNED) ok(!text.toLowerCase().includes(b.toLowerCase()), `${L}: no "${b}"`);
    if (p === "/") {
      const stores = page.locator("button[aria-pressed]").filter({ hasText: /%|Low|Medium|High/ });
      await stores.first().waitFor({ timeout: 60000 });
      ok((await stores.count()) > 0, `${L}: store list rendered with scores (${await stores.count()} buttons)`);
      await stores.first().click();
      await page.getByText("SNAP risk forecast · Jan 1, 2026 · outcome not yet known").first().waitFor({ timeout: 30000 });
      ok(true, `${L}: receipt shows the 2026 forecast header`);
      const close = page.getByRole("button", { name: /closed/i }).first();
      if (await close.count()) {
        await close.click();
        await page.getByText("What-if scenario · Jan 1, 2026").first().waitFor({ timeout: 30000 });
        ok(true, `${L}: what-if scenario dated Jan 1, 2026`);
        await axe(page, `${L} (scenario open)`);
      } else ok(false, `${L}: "closed" what-if button not found`);
    }
    if (p === "/highest-risk") {
      await page.getByText("Shelf 1 · Ranks 1–5").first().waitFor({ timeout: 60000 });
      ok(true, `${L}: top-10 shelves rendered`);
      await page.getByRole("button", { name: /See all [0-9]+ stores in the table/ }).click();
      const rows = page.locator("table tbody tr");
      await rows.first().waitFor({ timeout: 30000 });
      ok((await rows.count()) > 0, `${L}: ranked table has ${await rows.count()} rows`);
      if (vp === "desktop") {
        const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: /csv/i }).first().click()]);
        const csv = fs.readFileSync(await dl.path(), "utf8");
        ok(dl.suggestedFilename() === "snapshot-outreach-list-2026.csv", `${L}: CSV file name ${dl.suggestedFilename()}`);
        ok(csv.includes("2026-01-01") && !csv.includes("2024-01-01") && csv.includes(FORECAST), `${L}: CSV rows dated 2026-01-01 with the forecast note`);
      }
    }
    if (p === "/check") {
      const start = page.locator("#start");
      await page.waitForFunction(() => document.querySelector("#start") && !document.querySelector("#start").disabled && document.querySelector("#start").options.length > 1, null, { timeout: 60000 });
      await start.selectOption(await start.locator("option").nth(1).getAttribute("value"));
      await page.locator('form[aria-label="Store details"] button[type="submit"]').click();
      const res = page.locator('article[aria-label="Risk estimate"]');
      await res.waitFor({ timeout: 60000 });
      ok(/\d+(\.\d+)?%/.test(await res.innerText()), `${L}: Check returns a scored estimate`);
    }
    if (p === "/how-it-works") {
      ok(text.includes("2022–2024") && text.includes("0.102"), `${L}: 2022–2024 test results still shown (PR-AUC 0.102)`);
      ok(text.includes("Predictions for 2026, outcomes not yet known"), `${L}: limits card for the 2026 forecast`);
      ok(text.includes("Feb 11, 2027") && text.includes("after the 2026 window"), `${L}: stocking note says Feb 11, 2027, after the 2026 window`);
    }
    if (p === "/check" || p === "/highest-risk") ok(text.includes("ACS 2019–2023"), `${L}: ACS 2019–2023 label`);
    await axe(page, L);
    ok(consoleErrors.length === 0, `${L}: console errors ${consoleErrors.length}${consoleErrors.length ? " " + JSON.stringify(consoleErrors.slice(0, 3)) : ""}`);
    ok(badResponses.length === 0, `${L}: HTTP errors ${badResponses.length}${badResponses.length ? " " + JSON.stringify(badResponses.slice(0, 3)) : ""}`);
  }
  await page.goto(ORIGIN + "/", { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  ok((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Skip to main content", `[${vp}] first Tab focuses the skip link`);
  const hosts = [...new Set(apiCalls.map((c) => c[0]))];
  ok(hosts.length === 1 && hosts[0] === API_HOST, `[${vp}] every API call went to ${API_HOST} (${JSON.stringify(hosts)})`);
  ok(apiCalls.every((c) => c[2] < 400), `[${vp}] all ${apiCalls.length} API responses < 400`);
  const meta = await (await page.request.get(ORIGIN + "/data/meta.json")).json();
  ok(meta.score_year === 2026 && meta.acs.vintage === "2019-2023", `[${vp}] meta.json score_year ${meta.score_year}, ACS ${meta.acs.vintage}`);
  await ctx.close();
}
await browser.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
