# Reproducibility audit (2026-11-28)

A fresh clone of the public repository (commit `f1e5afa`) into an empty temporary folder, following [`README.md`](../README.md) from the
top without credentials: no `.env`, no Census key, no Supabase or Modal access, Git's credential helper switched off. Windows 11, Git
Bash, uv 0.6.14, Node 20.19.3. The audit changed no code.

**Status (2026-11-28, after approval): the fixes below were applied** to documentation, one manifest note and one docstring; no code
logic changed. The findings and the table of runs describe commit `f1e5afa`, before the fixes. Outcomes that differ from the proposal:

- **Fix 2:** the saved test predictions were published as [`test_predictions.parquet`](test_predictions.parquet)
  ([description and SHA-256](test_predictions.md)), and then the [validation predictions](val_predictions.md). Checked in a fresh clone
  with those two files, no key and no model: `13_test_figures.py` regenerated all six figures and their CSVs with no difference in
  `git status`.
- **Model bundle (added afterwards):** [`model_bundle.md`](model_bundle.md) records the checksums, version pin and loading steps for the
  frozen model, which is not committed but published as the GitHub Release [`model-v1`](https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/tag/model-v1).
- **Fix 12:** documented as generated locally; not committed (it was removed from git on 2026-11-02, commit `6b84062`).
- **Fix 17:** `proposal_d1.md` is unchanged. The [Rural Health Information Hub](https://www.ruralhealthinfo.org/resources/28150) lists the
  article (American Journal of Public Health 116) with the **same DOI**, but doi.org still does not resolve it. It looks unregistered
  rather than mistyped. Check the journal's page before reusing it.

**Limit of this audit:** it is not a clean machine. Python, Node, uv and their package caches were already installed.

## Bottom line

- The raw data, the first five prep steps, most reports, the Postman tests and the website build **reproduce without credentials**.
- **Everything from `05_features.py` onward stops without a Census API key**: features, models, the model bundle, the website export and
  its check, the local API and the dashboard loader. A free key is required, and the README does not say how much depends on it.
- **The test results cannot be regenerated from a clone**, by design and also because of pinned file hashes (finding 2).

## What was run

| Step | Result |
|---|---|
| `git clone` (no credentials) | OK |
| `uv sync` | OK |
| `download_raw.py --check` on the fresh clone | Fails as expected (all files missing) |
| `download_raw.py` | OK, 38 / 38 verified. The official SNAP zip answered **HTTP 503**; it and the manual files came from the release fallback |
| `download_raw.py --no-official` (release fallback only) | OK, 38 / 38 verified |
| `00_download_acs.py`, also with `.env` copied from `.env.example` | Stops: `CENSUS_API_KEY is not set` (clear message) |
| `01_load`, `02_clean`, `03_spells`, `04_panel`, `05b_location_gaps` | OK |
| `05_features`, `05c`, `05d` | Fail with a Python traceback: `data/raw/acs/manifest.json` or the store-year file is missing |
| Reports: batch-end, label rates, panel summary, exit proximity, re-entry gap, location gap, successor revision 3, data dictionary | OK; the regenerated committed files showed **no difference** in `git status` |
| Reports: feature associations, plots | Fail (need the store-year files) |
| `lookup.py --name "earth fare"` | OK; post-2021 data censored |
| `01_evaluate`, `09_final_refit` (and so the other model steps) | Fail (need the store-year files) |
| `build_postman.py --check` | OK |
| Newman against the deployed API | OK, **53 / 53 assertions** |
| `00_download_county_income`, `01_export_site_data`, `02_check_export` | Fail (key, then missing files) |
| `06_load_supabase.py --dry-run` | Fails (missing store-year file) |
| `app/verify_api.py --deployed-url ...` | Deployed API 9 / 9 and 8 / 8, unavailable-model check passes; **overall FAIL** because the local server has no model |
| `frontend`: `npm ci`, `npm run lint`, `npm run build` | OK, from the committed data export |
| `frontend`: `npx tsc --noEmit` before any build | **Fails**: `Cannot find name 'LayoutProps'`; passes after `npm run build` |
| Not attempted | Modal deploys, Supabase load, Streamlit run, Postman desktop app, PowerShell variants of the commands |

## Links

39 Markdown files (README, `docs/`, `CLAUDE.md`, folder READMEs): **132 relative links, all resolve** (including anchors) once this file
is committed. 50 distinct external URLs, four did not answer:

| URL | Where | Result and reading |
|---|---|---|
| `https://doi.org/10.2105/AJPH.2026.308495` | `docs/proposal_d1.md` (Wiese et al.) | **404, and the DOI service reports the handle does not exist.** Check the citation against the journal |
| `https://www.bls.gov/lau/tables.htm` | README, `docs/changes_since_d3.md` | 403 to a script; BLS blocks automated requests (as the README says of the files). Check in a browser |
| `https://www.usda.gov/.../2026/05/07/usda-requires-snap-authorized-retailers-carry-more-real-food` | `docs/proposal_d1.md` | 403 to a script; check in a browser |
| `https://placeholder.invalid` | README | Intentional placeholder, not a link |

## Findings and fixes

Ordered by how much they would trip up a reader. "Doc" fixes touch only Markdown or comments; where the underlying cause is in code, only
the documentation change is proposed.

| # | Finding | Proposed fix |
|---|---|---|
| 1 | The Census key is mentioned once, but without it nothing from step 05 on works, including the model, API, website export and checks. The failures after step 2 are raw tracebacks. | At the top of "Reproduce": list what runs without a key (steps 1 and 01-04, 05b, most reports, Postman, frontend build) and what needs it. |
| 2 | `12_test_evaluation.py` and `13_test_figures.py` are not in "Reproduce". 12 refuses to run while `docs/test_results.md` exists, and it also pins the SHA-256 of the original model and data files; a rebuilt `pipeline.joblib` stores a new creation time, so its hash differs. 13 needs `data/processed/test_predictions.parquet`, which exists only on the machine that ran the test. | Add a "Test evaluation" paragraph saying it was run once, cannot be repeated from a clone (and why), and that `docs/test_results.md`, `.csv` and `figures/test/data/*.csv` are the record. Optionally attach the predictions file to a release (decision needed: it is test-period data). |
| 3 | Running the Reproduce steps partway **rewrites committed files**: `01_load.py` resets `docs/cleaning_log.md`, so a stop at step 05 leaves it 21 rows short. | Note: "if you stop early, `git checkout docs/` restores the committed reports". |
| 4 | `verify_api.py` always tests a local server too, so without a model it exits 1 and **overwrites the committed PASS report** with a FAIL. | In "Prediction API": say step 4 needs the bundle from step 1; to check only the deployed API use Newman; restore with `git checkout docs/api_verification.md`. |
| 5 | Website "Run locally" ends with `npm run lint ; npx tsc --noEmit ; npm run build`; on a fresh clone `tsc` fails. | Reorder to `lint ; build ; tsc`, or add `npx next typegen` before `tsc`. |
| 6 | The README does not say the website builds from the committed export without any data or key. | Add that sentence under "Run locally". |
| 7 | "Repository structure" is out of date: `src/prep` "00-06"; `src/model` stops at 09 (12 and 13 are missing; 10 and 11 do not exist); `design/` is not listed; `figures/test/` is not mentioned; `docs/` omits the test plan and results. | Update the block. |
| 8 | After "the only outcome statistics computed from [the test file] are the single D6 evaluation", `13_test_figures.py` now also draws figures from the saved predictions. | Add "and figures drawn from its saved predictions (`13_test_figures.py`), with no re-scoring". |
| 9 | `data/sources.yaml` (SNAP note) says the fallback is the **data-v1** release asset; the manifest uses **data-v2**. | Change to data-v2. |
| 10 | The docstring of `src/prep/download_raw.py` says the SNAP file has `url: null` because FNS blocks scripts; it has a URL. | Correct the comment (comment only). |
| 11 | The README says the FNS landing page returns HTTP 403 to scripts; today it answered with a redirect, and the content-delivery zip answered 503. | Say official hosts are unreliable for scripts and the release fallback covers it. |
| 12 | `batch_end_profile.py` writes `docs/batch_end_handcheck.csv`, which `docs/batch_end_profile.md` refers to but git does not hold. | Say it is generated locally (or commit it: decision needed). |
| 13 | `frontend/README.md` is still the `create-next-app` template (mentions the Geist font and other package managers). | Replace with three lines pointing to the Website section of the main README. |
| 14 | `copy .env.example .env.local` and the PowerShell blocks assume Windows; other blocks are `bash`. | Add `cp` for macOS / Linux. |
| 15 | Newman needs Node, stated only in `tests/postman/README.md`; "Reproduce" says it requires uv. | State "Node 20+ for the website and Newman" under requirements. |
| 16 | `CLAUDE.md` still calls the test cohorts "(reserved)" in the research-question section, although they have been evaluated. | Change to "evaluated once (D6)". |
| 17 | The Wiese et al. DOI does not resolve (see Links). | Verify and correct the citation before it is reused in the D6 report (`proposal_d1.md` is the approved D1, so note the correction rather than edit it). |
