# Browser tests

`site-check.mjs` loads every page of the site in headless Chromium on desktop (1440x900) and phone (390x844). For each page it checks:

- the content: the 2026 forecast line, the late-2025 data caveat, no leftover 2024-cohort text, and the 2022-2024 test results on How it works;
- the main flows: receipt, "what if this store closed", the outreach table and CSV, and the Check form;
- accessibility with axe-core (default rules: WCAG 2.x A/AA plus best practices);
- console and HTTP errors, and that every API call goes to the expected API.

Playwright is not a dependency of the site, so install it without saving it (axe-core is already in `node_modules`), from `frontend/`:

```bash
npm install --no-save playwright@1.58
npx playwright install chromium        # skip if you set CHROME_PATH to an installed Chromium
node tests/site-check.mjs              # live site + production API
```

Options:
- `--origin <url>`: test another deployment.
- `--api-host <host>`: the API host that deployment calls.
- `--share "?_vercel_share=..."`: needed for a protected Vercel preview. Create the share link in the Vercel dashboard (or with the Vercel MCP `get_access_to_vercel_url`).
- `--axe <path>`: use another copy of axe-core.

The script exits non-zero if any check fails. It prints one PASS/FAIL line per check.

The latest run against the live site (2026-11-30, with the year control) is in `docs/site_check_live.txt`.

## What-if shares (Python cross-check)

`scenario-shares.mjs` runs what-if scenarios on the site through its own controls: single closures, two neighboring closures that only leave a gap together, and a 2-added, 3-closed scenario. It writes every tract's share beyond 1 mile and the highlighted tracts. `src/site/03_check_scenario_shares.py` then recomputes each scenario from scratch on full-resolution tracts:

```bash
node tests/scenario-shares.mjs --origin http://localhost:3000 --out scenario-results.json
cd .. && uv run python src/site/03_check_scenario_shares.py frontend/scenario-results.json   # every share within 0.01, highlights identical
```
