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
// meta.json holds score year 2026 with ACS 2019-2023, and the unscored stores across 2022-2026 are the two How it works names (2024).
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
// How it works hard-codes the stores that can't be scored (no chain size) across the year control: only these two, both in 2024.
// The check below reads every year's export and fails if that set changes, so the sentence can't silently go stale.
const UNSCORED_2024 = ["El Tigre Mini Super #2", "La Corona Meat Market"];
const UNSCORED_EXPECTED = { 2022: [], 2023: [], 2024: UNSCORED_2024, 2025: [], 2026: [] };
// the outreach table (the trend chart's own table view sits in a closed <details> earlier on the page)
const OUTREACH_TABLE = "div.overflow-x-auto.border-t-2 table";
const OUTREACH_ROWS = `${OUTREACH_TABLE} tbody tr`;
const LOST_LABEL = "Lost SNAP within 12 months";
// the only words the "Change from <year>" column may show
const CHANGE_WORDS = ["New to high risk", "Moved up", "Moved down", "No change", "New store", "Not scored"];
// the official pooled tier rates of the 2022-2024 test (docs/test_results.md), shown with the past-year outcomes
const TIER_LINE = "In the 2022–2024 test, 11.1% of high-risk stores lost SNAP within a year, versus 3.1% of medium and 0.3% of low. Risk levels are likelihoods, not yes/no predictions.";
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
      const rows = page.locator(OUTREACH_ROWS);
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
      ok(text.includes("2026 is a forecast"), `${L}: limits card for the 2026 forecast`);
      ok(text.includes("Feb 11, 2027") && text.includes("after the 2026 forecast window ends"), `${L}: stocking note says Feb 11, 2027, after the 2026 forecast window`);
      ok(text.includes(`both in 2024: ${UNSCORED_2024.join(" and ")}`), `${L}: unscored-stores sentence names ${UNSCORED_2024.join(" and ")}`);
      ok(text.includes("Based on page text by Nick Daniels."), `${L}: page text credit`);
      ok(text.includes("as long as it is still authorized after the old one ends (up to 90 days after the end)"), `${L}: successor rule (c) says the record is still authorized after the old one ends`);
      ok(text.includes("Medium (between half and double the average)"), `${L}: Medium tier described as between half and double the average`);
    }
    if (p === "/check" || p === "/highest-risk") ok(text.includes("ACS 2019–2023"), `${L}: ACS 2019–2023 label`);
    await axe(page, L);
    ok(consoleErrors.length === 0, `${L}: console errors ${consoleErrors.length}${consoleErrors.length ? " " + JSON.stringify(consoleErrors.slice(0, 3)) : ""}`);
    ok(badResponses.length === 0, `${L}: HTTP errors ${badResponses.length}${badResponses.length ? " " + JSON.stringify(badResponses.slice(0, 3)) : ""}`);
  }
  // ---------------------------------------------------------------- what-if simulator: several changes, unavailable buttons, print (2026)
  {
    const L = `[${vp}] / what-if`;
    await page.goto(ORIGIN + "/", { waitUntil: "networkidle", timeout: 90000 });
    await page.locator("button[aria-pressed]").filter({ hasText: /%/ }).first().waitFor({ timeout: 90000 });
    const tools = page.locator("[data-sim-tools]");
    const addBtn = tools.getByRole("button", { name: /Add a store here/ });
    const closeBtn = tools.getByRole("button", { name: /What if the selected store closed/ });
    const reasonOf = async (btn) => {
      const id = await btn.getAttribute("aria-describedby");
      return (await btn.getAttribute("aria-disabled")) === "true" && id ? (await page.locator(`[id="${id}"]`).innerText()).trim() : null;
    };
    await page.waitForFunction(() => !document.querySelector("[data-sim-tools]")?.textContent?.includes("Loading what-if map data"), null, { timeout: 60000 });
    // 1. "Add a store here" is unavailable until a spot is picked: focusable, with a visible reason, grayed, and a click does nothing
    ok((await reasonOf(addBtn)) === "Click the map to pick a spot, or choose a tract", `${L}: Add unavailable until a spot is picked ("${await reasonOf(addBtn)}")`);
    await addBtn.focus();
    ok(await addBtn.evaluate((b) => document.activeElement === b && !b.disabled), `${L}: unavailable Add stays focusable (aria-disabled, not disabled)`);
    ok((await addBtn.evaluate((b) => getComputedStyle(b).backgroundColor)) === "rgb(225, 219, 207)", `${L}: unavailable Add is grayed out`);
    await addBtn.click({ force: true });   // Playwright would wait for an aria-disabled button; a visitor can still click it
    ok((await page.locator("dialog[open]").count()) === 0, `${L}: clicking the unavailable Add does nothing`);
    // 2. a spot outside the county: the map corner
    const box = await page.locator("figure svg[role=img]").first().boundingBox();
    await page.mouse.click(box.x + 6, box.y + 6);
    ok((await reasonOf(addBtn)) === "Outside Mecklenburg County", `${L}: a spot outside the county gives "Outside Mecklenburg County"`);
    // 3. a valid spot (a tract) makes Add available
    await page.locator("#spot-tract").selectOption({ index: 1 });
    ok((await addBtn.getAttribute("aria-disabled")) === null, `${L}: a spot inside the county makes Add available`);
    // 4. two added, three closed; the two neighboring closures leave a gap only together
    async function closeByName(name) {
      await page.locator("#q").fill(name);
      await page.waitForTimeout(250);
      await page.locator("section[aria-labelledby=stores] ul button[aria-pressed]").filter({ hasText: new RegExp(name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i") }).first().click();
      await page.locator("#q").fill("");
      await closeBtn.click();
    }
    async function addAt(lon, lat) {
      await page.locator("#spot-tract").selectOption({ index: 1 });
      await addBtn.click();
      await page.locator("#add-lat").fill(String(lat));
      await page.locator("#add-lon").fill(String(lon));
      await page.getByRole("button", { name: "Add and score" }).click();
    }
    await closeByName("Harris Teeter 366");
    const alone = await page.locator("[data-change-item] [data-gap]").first().getAttribute("data-gap");
    await closeByName("Walmart SUPERCENTER 5481");
    const together = await page.locator("[data-change-item] [data-gap]").evaluateAll((els) => els.map((e) => e.getAttribute("data-gap")));
    ok(alone === "no" && together.length === 2 && together.every((g) => g === "yes"), `${L}: Harris Teeter 366 alone leaves no gap; with Walmart 5481 both leave a gap (${alone} -> ${together})`);
    await closeByName("Publix North Carolina LP 1765");
    ok((await reasonOf(closeBtn)) === "Already closed in this scenario", `${L}: a closed store cannot be closed again ("${await reasonOf(closeBtn)}")`);
    await addAt(-80.79836, 35.44881);
    await addAt(-80.90096, 35.20792);
    const legend = (await page.locator("[data-scenario-label]").first().innerText()).trim();
    const items = page.locator("[data-change-item]");
    ok(/^scenario: 2 stores added, 3 closed$/i.test(legend) && (await items.count()) === 5, `${L}: legend "${legend}", ${await items.count()} changes listed`);
    ok((await page.locator("[data-scenario-changes] button", { hasText: "Remove" }).count()) === 5, `${L}: every change has its own Remove button`);
    const publixNext = await items.filter({ hasText: "Publix North Carolina LP 1765" }).locator("dd").first().innerText();
    ok(publixNext.trim() === "0.44 mi", `${L}: Publix 1765's next SNAP grocery counts the store added beside it (${publixNext.trim()}; 2.48 mi on Jan 1)`);
    await axe(page, `${L} (2 added, 3 closed)`);
    // 5. the receipt still prints alone, on one page, with the scenario open
    await page.emulateMedia({ media: "print" });
    const receiptShown = await page.locator("article.print-receipt").first().isVisible();
    const panelShown = await page.locator("[data-scenario-panel]").isVisible();
    await page.emulateMedia({ media: null });   // reset, not "screen": an explicit screen media makes page.pdf render the screen styles
    const pdf = (await page.pdf({ printBackground: true })).toString("latin1");
    const pages = Number((pdf.match(/\/Count\s+(\d+)/) || [])[1]);
    ok(receiptShown && !panelShown && pages === 1, `${L}: print shows only the receipt, on ${pages} page(s), with the scenario open`);
    // 6. remove one change
    await page.locator("[data-scenario-changes] button", { hasText: "Remove" }).first().click();
    ok((await items.count()) === 4 && /2 stores added, 2 closed/i.test(await page.locator("[data-scenario-label]").first().innerText()), `${L}: Remove takes out one change and the legend follows`);
    // 7. the cap: close stores from the list until 10 changes
    const listBtns = page.locator("section[aria-labelledby=stores] ul button[aria-pressed]");
    for (let i = 0; i < 40 && (await items.count()) < 10; i++) {
      await listBtns.nth(i).click();
      if ((await closeBtn.getAttribute("aria-disabled")) === null) await closeBtn.click();
    }
    // the store selected last is now closed (its button says so, the more specific reason); select one not in the scenario to see the limit
    for (let i = 0; i < 40; i++) {
      await listBtns.nth(i).click();
      if ((await reasonOf(closeBtn)) !== "Already closed in this scenario") break;
    }
    const capAdd = await reasonOf(addBtn), capClose = await reasonOf(closeBtn);
    ok((await items.count()) === 10 && capAdd === "Limit of 10 changes reached" && capClose === "Limit of 10 changes reached",
      `${L}: at 10 changes both buttons say "Limit of 10 changes reached" (${await items.count()} changes; add: ${capAdd}; close: ${capClose})`);
    await axe(page, `${L} (10 changes)`);
    // 8. Reset all
    await tools.getByRole("button", { name: /Reset all/ }).click();
    ok((await items.count()) === 0 && (await page.locator("[data-scenario-panel]").count()) === 0, `${L}: Reset all clears the scenario`);
  }

  // ---------------------------------------------------------------- year control (?year=2022-2026; default 2026)
  for (const y of [2022, 2023, 2025, 2026]) {
    const L = `[${vp}] /highest-risk?year=${y}`;
    consoleErrors.length = 0; badResponses.length = 0;
    await page.goto(ORIGIN + (y === 2026 ? "/highest-risk" : `/highest-risk?year=${y}`), { waitUntil: "networkidle", timeout: 90000 });
    await page.getByText("Shelf 1 · Ranks 1–5").first().waitFor({ timeout: 90000 });
    await page.locator("figure svg[role=img]").first().waitFor({ timeout: 90000 });
    const text = await page.locator("body").innerText();
    ok(text.includes(`Predictions for ${y} (stores open on Jan 1, ${y})`), `${L}: band and text name the year`);
    ok((await page.getByRole("group", { name: /^Year/ }).getByRole("button", { name: String(y) }).getAttribute("aria-pressed")) === "true", `${L}: year button pressed`);
    ok(/Risk levels, \d{4}\s*High \d+ · Medium \d+ · Low \d+/i.test(text), `${L}: tier counts shown`);   // the label is uppercased by CSS
    const svgLabel = (await page.locator("figure svg[role=img]").first().getAttribute("aria-label")) ?? "";
    ok([2022, 2023, 2024, 2025, 2026].every((k) => svgLabel.includes(`${k}:`)), `${L}: trend chart covers 2022-2026`);
    if (y === 2026) {
      // the chart's table view, its svg label, the sentence under it and the hover tooltip must carry the same numbers
      const fig = page.locator("figure").filter({ has: page.locator("svg[role=img]") }).first();
      ok((await fig.innerText()).includes("Stores that would leave a gap if they closed"), `${L}: gap series labelled "Stores that would leave a gap if they closed"`);
      await fig.locator("summary", { hasText: "Show as a table" }).click();
      const trows = (await fig.locator("table tbody tr").allInnerTexts()).map((r) => r.trim().split(/\s+/).map(Number));
      // columns: year, scored, high risk, gap all, gap high, gap medium, gap low[, not scored]
      ok(trows.length === 5 && trows.every((r) => r[3] === r[4] + r[5] + r[6] + (r[7] ?? 0)), `${L}: table gap counts add up by risk level`);
      ok(trows.every(([yr, , hr, all, h, m, l]) => svgLabel.includes(`${yr}: ${hr} high-risk stores; ${all} stores would leave a gap if they closed (${h} high, ${m} medium, ${l} low`)), `${L}: svg label matches the table`);
      // the approved sentence, and the facts in the table that make it true: every year at least 90% medium or low, exactly one high in all
      const sentence = (await fig.locator("p.mt-3.text-sm").first().innerText()).trim();
      const highRows = trows.filter((r) => r[4] > 0);
      const holds = trows.every((r) => r[3] === 0 || (r[5] + r[6]) / r[3] >= 0.9) && highRows.length === 1 && highRows[0][4] === 1;
      const approved = `In every year, almost all stores that would leave a gap are rated medium or low risk. Only one, in ${highRows[0]?.[0]}, was rated high.`;
      ok(holds && sentence === approved, `${L}: sentence is the approved wording and the table supports it: "${sentence}"`);
      ok(svgLabel.endsWith(sentence), `${L}: svg summary label ends with the same sentence`);
      if (vp === "desktop") {
        await fig.locator("svg rect[aria-hidden]").nth(2).hover();
        const tip = (await fig.locator("div[aria-hidden=true]").filter({ hasText: "Would leave a gap" }).first().innerText()).replace(/\s+/g, " ");
        const r = trows[2];
        ok(tip.includes(`${r[0]}`) && tip.includes(`Would leave a gap: ${r[3]}`) && tip.includes(`High risk: ${r[4]}`) && tip.includes(`Medium risk: ${r[5]}`) && tip.includes(`Low risk: ${r[6]}`), `${L}: tooltip for ${r[0]} matches the table ("${tip}")`);
      }
    }
    for (const w of ["caused by", "due to", "because of"]) ok(!text.toLowerCase().includes(w), `${L}: no causal wording "${w}"`);
    for (const w of ["correctly predicted", "wrong", "missed", "false positive", "true positive"]) ok(!text.toLowerCase().includes(w), `${L}: no right/wrong labels ("${w}")`);
    // shelf tags carry no year-to-year change row (the change column is in the table only)
    const tagText = (await page.locator("article.shelf-tag").allInnerTexts()).join("\n");
    ok(tagText.length > 0 && !/vs\.\s*\d{4}/i.test(tagText) && !/no change|moved up|moved down|new to high risk/i.test(tagText), `${L}: shelf tags have no change row`);
    await page.getByRole("button", { name: /See all [0-9]+ stores in the table/ }).click();
    await page.locator(OUTREACH_ROWS).first().waitFor({ timeout: 30000 });
    const heads = await page.locator(`${OUTREACH_TABLE} thead th`).allInnerTexts();
    const col = (name) => heads.findIndex((h) => h.toLowerCase().includes(name.toLowerCase()));
    const cells = async (i) => (await page.locator(`${OUTREACH_ROWS} td:nth-child(${i + 1})`).allInnerTexts()).map((t) => t.trim());
    const outcomeCells = await cells(col("Lost SNAP within 12 months"));
    if (y <= 2024) ok(outcomeCells.length > 0 && outcomeCells.every((t) => t === "Yes" || t === "No"), `${L}: outcome column is Yes/No for every row (${outcomeCells.length} rows)`);
    // "Lost SNAP within 12 months" filter and the official tier line: past years only
    const lostSelect = page.getByLabel(LOST_LABEL);
    if (y <= 2024) {
      ok(text.includes(TIER_LINE), `${L}: official 2022-2024 tier line shown`);
      for (const [v, want] of [["yes", "Yes"], ["no", "No"]]) {
        await lostSelect.selectOption(v);
        await page.waitForTimeout(300);
        const cellsNow = await cells(col("Lost SNAP within 12 months"));
        ok(cellsNow.every((t) => t === want), `${L}: filter "${want}" leaves only "${want}" rows (${cellsNow.length} rows)`);
      }
      await lostSelect.selectOption("all");
    } else {
      ok((await lostSelect.count()) === 0 && !text.includes(TIER_LINE), `${L}: no Lost SNAP filter or tier line for ${y}`);
    }
    if (y === 2025) ok(outcomeCells.every((t) => t === "Not fully known") && text.includes("Outcome not fully known (late-2025 records incomplete)"), `${L}: 2025 outcome not fully known`);
    if (y === 2026) ok(outcomeCells.every((t) => t === "Not yet known") && text.includes("Outcomes not yet known"), `${L}: 2026 outcome not yet known`);
    if (y === 2022) ok(col("Change from") === -1, `${L}: no change column for the first year`);
    else {
      const ch = await cells(col(`Change from ${y - 1}`));
      ok(ch.length > 0 && ch.every((t) => [...CHANGE_WORDS, `Not scored in ${y - 1}`].includes(t)), `${L}: change column vs ${y - 1} uses only the seven labels, never "—" (${[...new Set(ch)].join(", ")})`);
      ok(text.includes("not explanations"), `${L}: change note says these are not explanations`);
      if (y === 2025) {
        // El Tigre Mini Super #2 (1337966): on the 2024 list but not scored that year (no chain size), so 2025 has no level to compare
        const more = page.getByRole("button", { name: /Show all [0-9]+ stores/ });
        if (await more.count()) await more.click();
        const row = page.locator(OUTREACH_ROWS).filter({ has: page.locator('a[href*="store=1337966"]') });
        const changeCell = (await row.locator(`td:nth-child(${col("Change from 2024") + 1})`).innerText()).trim();
        ok((await row.count()) === 1 && changeCell === "Not scored in 2024", `${L}: El Tigre Mini Super #2 (1337966) shows "Not scored in 2024" (got "${changeCell}")`);
      }
    }
    if (vp === "desktop" && y !== 2026) {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 30000 }), page.getByRole("button", { name: /csv/i }).first().click()]);
      const csv = fs.readFileSync(await dl.path(), "utf8");
      const header = csv.split("\r\n")[0].split(",");
      const firstRow = csv.split("\r\n")[1];
      ok(dl.suggestedFilename() === `snapshot-outreach-list-${y}.csv` && firstRow.includes(`${y}-01-01`), `${L}: CSV ${dl.suggestedFilename()} dated ${y}-01-01`);
      ok(header.includes("lost_snap_within_12m") && header.includes("change_from_previous_year"), `${L}: CSV has the outcome and change columns`);
    }
    await axe(page, `${L} (table)`);
    ok(consoleErrors.length === 0 && badResponses.length === 0, `${L}: no console or HTTP errors ${JSON.stringify([...consoleErrors, ...badResponses].slice(0, 3))}`);
  }
  {
    const L = `[${vp}] year control keeps ?year`;
    await page.goto(ORIGIN + "/highest-risk", { waitUntil: "networkidle" });
    await page.getByRole("group", { name: /^Year/ }).getByRole("button", { name: "2024" }).click();
    ok(new URL(page.url()).searchParams.get("year") === "2024", `${L}: clicking 2024 sets ?year=2024 (${page.url()})`);
    const L2 = `[${vp}] /?year=2023`;
    await page.goto(ORIGIN + "/?year=2023", { waitUntil: "networkidle", timeout: 90000 });
    await page.locator("button[aria-pressed]").filter({ hasText: /%/ }).first().waitFor({ timeout: 90000 });
    ok((await page.getByRole("button", { name: "Food desert", exact: true }).count()) === 0, `${L2}: no food-desert layer`);
    ok((await page.locator("body").innerText()).includes("use the stores open on Jan 1, 2026 only"), `${L2}: note that the map tools are 2026 only`);
    await page.locator("button[aria-pressed]").filter({ hasText: /%/ }).first().click();
    await page.getByText("SNAP risk check · Jan 1, 2023 · outcome known").first().waitFor({ timeout: 30000 });
    const receipt = await page.locator("article.print-receipt").first().innerText();
    ok(/Lost SNAP within 12 months\s*\.*\s*(Yes|No)/i.test(receipt.replace(/\n/g, " ")), `${L2}: receipt shows the year and the outcome`);
    ok((await page.getByRole("button", { name: "What if this store closed?" }).count()) === 0, `${L2}: no what-if button`);
    ok(new URL(page.url()).searchParams.get("year") === "2023", `${L2}: selecting a store keeps ?year=2023`);
    // the map rings exactly the stores that lost SNAP (with a location), names it in the legend, and the filter narrows the list
    const st23 = (await (await page.request.get(ORIGIN + "/data/years/2023/stores.json")).json()).stores;
    const out23 = (await (await page.request.get(ORIGIN + "/data/years/2023/outcomes.json")).json()).outcomes;
    const lostIds = st23.filter((s) => s.lat != null && out23[s.record_id] === 1).map((s) => s.record_id);
    ok((await page.locator("svg circle[data-lost]").count()) === lostIds.length, `${L2}: ${lostIds.length} lost-SNAP rings on the map`);
    ok((await page.locator("[data-legend-lost]").innerText()).includes(LOST_LABEL), `${L2}: legend names the ring "${LOST_LABEL}"`);
    ok((await page.locator("body").innerText()).includes(TIER_LINE), `${L2}: official tier line shown`);
    await page.getByLabel(LOST_LABEL).selectOption("yes");
    await page.waitForTimeout(400);
    const listed = await page.locator("section[aria-labelledby=stores] ul button[aria-pressed]").allInnerTexts();
    ok(listed.length === st23.filter((s) => out23[s.record_id] === 1).length && listed.every((t) => t.toLowerCase().includes("lost snap")), `${L2}: filter "Yes" lists only stores marked Lost SNAP (${listed.length})`);
    await axe(page, `${L2} (Lost SNAP filter)`);
    await page.getByLabel(LOST_LABEL).selectOption("all");
    await axe(page, L2);
    await page.goto(ORIGIN + "/", { waitUntil: "networkidle", timeout: 90000 });
    await page.locator("button[aria-pressed]").filter({ hasText: /%/ }).first().waitFor({ timeout: 90000 });
    ok((await page.locator("svg circle[data-lost]").count()) === 0 && (await page.locator("[data-legend-lost]").count()) === 0 && (await page.getByLabel(LOST_LABEL).count()) === 0,
      `[${vp}] / (2026): no lost-SNAP rings, legend entry or filter`);
  }

  await page.goto(ORIGIN + "/", { waitUntil: "networkidle" });
  await page.keyboard.press("Tab");
  ok((await page.evaluate(() => document.activeElement?.textContent?.trim())) === "Skip to main content", `[${vp}] first Tab focuses the skip link`);
  const hosts = [...new Set(apiCalls.map((c) => c[0]))];
  ok(hosts.length === 1 && hosts[0] === API_HOST, `[${vp}] every API call went to ${API_HOST} (${JSON.stringify(hosts)})`);
  ok(apiCalls.every((c) => c[2] < 400), `[${vp}] all ${apiCalls.length} API responses < 400`);
  const meta = await (await page.request.get(ORIGIN + "/data/meta.json")).json();
  ok(meta.score_year === 2026 && meta.acs.vintage === "2019-2023", `[${vp}] meta.json score_year ${meta.score_year}, ACS ${meta.acs.vintage}`);
  const unscored = {};
  for (const y of Object.keys(UNSCORED_EXPECTED)) {
    const url = ORIGIN + (Number(y) === meta.score_year ? "/data/stores.json" : `/data/years/${y}/stores.json`);
    const data = await (await page.request.get(url)).json();
    unscored[y] = (Array.isArray(data) ? data : data.stores).filter((s) => !s.scorable).map((s) => s.name).sort();
  }
  ok(JSON.stringify(unscored) === JSON.stringify(UNSCORED_EXPECTED), `[${vp}] unscored stores 2022-2026 match the How it works sentence (${JSON.stringify(unscored)})`);
  await ctx.close();
}
await browser.close();
console.log(failures.length ? `\n${failures.length} FAILED` : "\nALL PASSED");
process.exit(failures.length ? 1 : 0);
