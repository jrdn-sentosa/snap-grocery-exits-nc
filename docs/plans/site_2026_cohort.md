STATUS: DONE on 2026-11-30 in a reduced form (branch `feature/2026-cohort`): see docs/changes_since_d3.md, "2026 forecast cohort (model-v1.1)". The plan below is the historical record; where it differs (bundle in models/v1.1/, no stocking banner, the stocking date is Feb 11, 2027), the change log is right.

**Note (2026-11-28):** USDA has since moved the stocking-standards compliance date to February 11, 2027, so the Nov 4, 2026 wording in this
plan is out of date and must be revised if the plan is ever revived.

# Plan: score the Jan 1, 2026 cohort on the website (branch `feature/site-2026-cohort`, not main)

## Context
The live site and API score the Jan 1, 2024 cohort (site at `b51913d`). The goal is a site that scores stores authorized on **Jan 1, 2026** (Jan-1 inputs only, no outcomes), with **no retraining**, **no change to any 2008-2024 row**, and **no change to any prediction for a 2012-2024 row**. Production (site and Modal API) stays on 2024 until every gate passes. Plan only; nothing has been changed.

## Gate 0: start conditions and the Nov 28 deadline
Work starts only when all three hold: (1) **D5 is submitted and tagged**; (2) **the D6 test evaluation has run and its results are committed** (the last D4 checklist item ticked); (3) **the D6 numbers are on the How it works page on `main`**. **Hard deadline: if the 2026 site is not live and passing every gate by Nov 28, stop and keep production on 2024** (leave the branch unmerged; rollback anchors below stay valid). Because the work needs about 2 working days, a go/no-go check on the first working day after the three conditions are met: if Nov 28 cannot be met, do not start. Reasons for the D6 condition: the 2026 build reads end dates through Dec 31, 2025 (which include the reserved 2022-2024 years), and the bundle-identity check reads 2022-2024 feature rows. Once D6 is done that is a logged fact, not a reservation breach. Dependency to schedule first, separately: the "Test, 2022-2024" tiles on How it works must be replaced with the D6 numbers on `main`; the 2026 branch then starts from that `main`.
The two read-only checks below were done on 2026-11-19. They tabulate only 2019-2021 (validation) and 2025, **never 2022-2024**.

## Findings from the two pre-checks

### A. ACS vintage for the 2026 cohort: 2019-2023, not 2020-2024
- The **2020-2024 ACS 5-year estimates were released Thursday, Jan 29, 2026** (scheduled Dec 11, 2025; moved on Nov 20, 2025; embargo access Jan 27). Sources: Census ACS updates page https://www.census.gov/programs-surveys/acs/news/updates.2026.html and embargo release https://www.census.gov/newsroom/press-releases/2026/embargo-acs-5-year-estimates.html.
- Our rule (latest vintage released before Jan 1 of the cohort year) therefore **excludes 2020-2024** for 2026. The cohort uses the **2019-2023 vintage (end_year 2023), released Dec 12, 2024**, on 2020 tract boundaries (https://www.census.gov/programs-surveys/acs/news/updates.2024.html, https://www.census.gov/programs-surveys/acs/news/data-releases/2023/release.html). `Acs.vintage_for_year` (`src/prep/05_features.py:135`) picks it with no code change once the manifest has the entry. Tract ACS values on the site are two years old; the rule is the rule.
- `release_dates.csv`: add `acs5,2019-2023,2023,2024-12-12,...` (needed to download it) and also `acs5,2020-2024,2024,2026-01-29,...` with the source URLs, not fetched, so the exclusion is explicit. A check asserts `vintage_for_year(2026) == 2023`. (Verify no loop requires a CSV per row of that file.)

### B. Late-2025 end dates in the SNAP file (NC, `periods_spells.parquet`; counts by month)
The file is current to Dec 31, 2025 (FNS page https://www.fns.usda.gov/snap/retailer/historical-data; no 2026 refresh found). Latest end date in the file: 2025-12-31; none after.

| | Oct | Nov | Dec | Q4 total |
|---|---|---|---|---|
| All NC retailers, ends 2025 | **4** | 44 | 67 | 115 |
| same months, mean 2019-2021 | 52 | 59 | 64 | 175 |
| ratio | **0.08** | 0.75 | 1.05 | 0.66 |
| All NC retailers, new authorizations 2025 | **2** | 30 | 64 | |
| same months, mean 2019-2021 | 74 | 59 | 55 | |
| Grocery-type ends 2025 | 1 | 19 | 10 | **30** |
| grocery-type Q4, mean 2019-2021 | | | | 18 |

- **October 2025 is a processing gap**: almost no ends and almost no new authorizations in one month, then catch-up (24 ends on Nov 26, 10 on Dec 5) and a normal December. It coincides with the Oct 1-Nov 12, 2025 federal shutdown (not verified against FNS records).
- **Grocery-type** ends are not low: 130 ends in 2025 against 102, 111 and 123 in 2019, 2020 and 2021, and Q4 is 1.7x the baseline. The all-type Q4 deficit (about 60 retailers, mostly October) is mainly convenience and other stores.
- **What the file cannot show:** ends dated in Nov-Dec 2025 but entered after the snapshot, and stores that closed but were not yet deauthorized. For every earlier cohort the file had 2+ years to settle the previous Q4; for Jan 1, 2026 it has none. There is no later FNS file to measure backfill. Expected size of the problem for groceries: small (the grocery monthly counts are noisy and not below baseline), but it is not measurable here.
- **Handling:** a visible data caveat (below), a short `docs/late_2025_completeness.md` with this table and a reproducible `src/eda/late_2025_completeness.py` (after D6 it may also show 2022-2024), and one line in CLAUDE.md "Known data issues".

## Caveats the site must carry (prominent)
1. **Stocking rule (required):** a **one-line banner on every page**, under the header and above the content, linking to the full caveat. Copy: "2026, the year scored, includes the Nov 4, 2026 USDA stocking rule, which the model does not reflect. Details" (the link goes to `/how-it-works#stocking-rule`). The **full caveat** lives in How it works (Limits, with that anchor): "USDA's new SNAP stocking standards took effect on Nov 4, 2026 (7 varieties in each of 4 staple food groups), inside the year scored. The model was trained on earlier years and does not reflect the rule, so stores that struggle to meet it may be at greater risk than shown." The short sentence is also in the CSV `note` column and as a one-line note on each receipt and on the Check result. The existing "in effect since" notice band is rewritten to match (or replaced by the one-line banner plus the full text on How it works).
2. **Year in progress and data cut-off:** "Scores are as of Jan 1, 2026. The scored year is not over, and USDA's store list is current to Dec 31, 2025: stores that closed or left SNAP since then may still appear; records for October 2025 are unusually thin, so some late-2025 closures may be missing." This replaces the current "the 12 months after that date have already passed" (no longer true). The line about accuracy: 2026 scores are not evaluated and are not part of the held-out test years.

## 1. ACS download (`src/prep/00_download_acs.py`)
It loops all of `END_YEARS = range(2010, 2023)`, overwrites every CSV and rebuilds `manifest.json`. Add `--years 2023` that fetches only the named vintage, skips CSVs that exist unless `--refresh`, and **merges** its entry into the existing manifest; extend `END_YEARS` to 2023. Output `data/raw/acs/acs5_2023_nc_tract.csv` (endpoint `https://api.census.gov/data/2023/acs/acs5`, same variables, needs `CENSUS_API_KEY`). Gate: SHA-256 of `acs5_2010..2022_nc_tract.csv` and their manifest entries unchanged; one new entry with `tract_geography` "2020".

## 2. Build the 2026 store-year features (additive, features only)
New `src/prep/05e_cohort_2026_features.py` writes a third file `data/processed/store_year_2026.parquet` (gitignored). `store_year_trainval.parquet`, `store_year_test.parquet`, `spells.parquet`, `periods_spells.parquet` are never written; `COHORT_YEARS`, `TEST_YEARS` and the 04/05 asserts stay as they are. Numbered modules are imported with `importlib` as in `05d_context_columns.py:27-31`.
- **Membership:** new `build_store_years_features_only()` in `src/prep/store_years.py` (existing `build_store_years` unchanged): spell open on Jan 1, 2026 (no end date, since the file ends Dec 31, 2025), `store_type` from the period in force; never reads `true_exit`, `ownership_change` or `qa_*`; keeps the duplicate-record check.
- **Features:** tract ids via `04_panel.tract_ids`; `05_features.Acs()` + `add_acs` (2019-2023, 2020 tracts); `add_store_features`; `05d.jan1_distance`. `n_grocery_ends_1mi_prior12m` counts 2025 ends (all ends, as in training). Nothing dated after Dec 31, 2025 exists in the file, so Rule 2 holds by construction; the 90-day successor window is simply truncated for ends in Oct-Dec 2025 (it only matters for stores authorized after Jan 1, 2026, who are not in the cohort).
- **Output columns (no outcomes):** `record_id`, `spell_id`, `year`=2026, `split`="score_2026", `store_name`, `county`, `latitude`, `longitude`, `tract_geoid_2020`, the 20 inputs, `dist_other_grocery_jan1_mi`, `acs_vintage`. No `exit_*`, `qa_*`, `impact_*`, `bias_*`, RUCA, LAUS or FARA columns.
- **Regression proof of the code path:** `--reproduce 2021 2024` rebuilds those cohorts through the same functions and requires the 20 inputs and `dist_other_grocery_jan1_mi` to equal the existing rows exactly.
- **Truncation sensitivity (validation period only):** rebuild the 2021 cohort from periods truncated at Dec 31, 2020 (the same situation as 2026: no data after the cohort date) into a scratch folder and report how many rows of the 20 inputs differ from the full-data 2021 rows. Expected about 0; if more than 0.5% of rows differ, report it before continuing. Run only if 03's functions can be called on a truncated frame without writing the interim files.
- **Gates:** SHA-256 of the four existing data files identical before and after; `git status` clean for tracked files; the new file has only the allowed columns and about 2,1xx rows.

## 3. Add a 2026 income reference without retraining
`StoreFeaturePrep` converts tract income to a within-cohort-year percentile using `income_reference_` (dict year -> sorted incomes, `src/model/store_prep.py:77`); an unknown year raises `ValueError` (lines 91-93) and each year's percentile uses only that year's array, so adding a key cannot change another year.
- **Reference:** sorted non-null `median_hh_income` of the 2026 cohort store-years (same definition as every other year), from `store_year_2026.parquet`.
- **New `src/model/10_add_cohort_2026.py`** (never re-run `09_final_refit.py`: it refits HistGradientBoosting and regenerates the examples):
  1. Copy `models/pipeline.joblib` to `models/pipeline_2024.joblib` (rollback copy, gitignored) and record its SHA-256.
  2. Load the bundle, deep-copy, set `income_reference_[2026]`; update `metadata` (`income_reference_years` -> 2012-2024 plus 2026, `income_reference_n["2026"]`, a `cohort_2026_added` note). Keep `sklearn_version` 1.9.1 and the numpy/pandas pins (`app/modal_api.py` aborts otherwise).
  3. Append the **2026 example** to `bundle["examples"]` so the startup self-check covers it.
  4. Write the new `models/pipeline.joblib` and `models/metadata.json`.
- **Code:** `FIELD_RULES["year"]` max 2024 -> 2026 (`store_prep.py:41`; drives the API's bounds at `app/api.py:73-74`). The pickle does not embed it.
- **`ex10`:** a real 2026 store-year (inputs only, no label) with `expected` from `Bundle.score`, appended to `docs/model_examples_d4.json`; ex1-ex9 untouched.
- **Invalid example `bad2`** (year 2025, now in range) becomes year 2027, with the matching `case(...)` lines in `09_final_refit.py` (~216-217) and `spec_writer.py`. `bad3` (2011) stays.

### Proof that every 2012-2024 prediction is bit-identical (old bundle vs new)
`src/model/11_check_bundle_identity.py` loads `models/pipeline_2024.joblib` and the new `models/pipeline.joblib` and requires, with `np.array_equal` on float64 bit patterns (no tolerance):
1. **HGB step identical:** `pickle.dumps(hgb)` bytes equal; `prep.__dict__` equal except the new `income_reference_[2026]`; every 2012-2024 reference array equal; metadata differs only in the listed keys; tier cutoffs, `baseline_log_odds`, `unemployment_median` equal.
2. **All 2012-2021 rows** (`store_year_trainval.parquet`; feature columns, `year`, `dist_other_grocery_jan1_mi` only): `raw_score`, `probability`, `tier`, `impact`, `priority`, `reasons`, contributions identical.
3. **All 2022-2024 rows** from `store_year_test.parquet`, explicit feature whitelist (no `exit_*`, `qa_*`, `impact_*`, `bias_*`, no dates), logged. After D6 this is a plain feature read.
4. **The 9 examples:** every `expected` field equal with `==`; API JSON for the 9 payloads byte-identical between a server on the old bundle and one on the new.
5. **Must change:** year 2026 scores with the new bundle and returns 422 with the old; year 2027 returns 422 with both.
Output: `docs/bundle_identity_2026.md` (counts, hashes).

## 4. API redeploy and `verify_api.py`
- `app/api.py`: `LIMITS[3]` ("The 2022-2024 cohorts have never been scored", line 47) and the `/docs` text (127-129) reworded for the post-D6 situation and for the 2026 cohort (scored for display only, no labels).
- `app/modal_api.py`: optional env `API_SUFFIX` (default empty) appended to the app name and label, so a **staging** app `snap-grocery-exits-api-staging` deploys beside production; production name and URL unchanged. Staging CORS: `localhost:3000` is already allowed; a branch preview alias can be set via `FRONTEND_ORIGIN`.
- `app/verify_api.py`: read the example counts from the JSON instead of the hard-coded "9" and "8" (lines ~58, 133-134, 193); expect 10 valid, 8 invalid.
- Order: local `verify_api.py` (10/10, 8/8, 503 check) -> staging deploy -> `--deployed-url <staging>` -> **parity check** (the 222 stores of the live 2024 `stores.json` and the 9 examples, staging vs production, identical JSON).
- `docs/model_spec_d4.md` year-range lines (9, 75, 256, 267, 295-296) updated by hand with a note; `docs/api_verification.md` regenerated after the production cutover.

## 5. Site data re-export
`src/site/01_export_site_data.py`: turn `SCORE_YEAR` into `--score-year` (default 2026 on the branch). Read the cohort from `store_year_2026.parquet` for 2026 (whitelisted columns; the existing read for 2024 stays); ACS via `acs_vintage_for(2026)` -> 2019-2023, release 2024-12-12, 2020 tracts; tract inputs from `acs5_2023_nc_tract.csv`, cross-checked equal to the 2026 stores' inputs; alternatives and the distance cross-check use stores authorized on Jan 1, 2026; rename `counts.stores_2024_*` -> `stores_statewide`/`stores_mecklenburg` (also `frontend/lib/types.ts`). Unchanged outputs: past-exit shading (2008-2021), type rates (2012-2021), the pie, past-exit gap share. `02_check_export.py`: allowed date `f"{SCORE_YEAR}-01-01"`, all stores in the score year, and `frontend/lib/site.ts` `SCORE_YEAR` must equal `meta.score_year`.

## 6. Page text (replace literals with constants: `SCORE_YEAR`, `SCORE_DATE_LABEL`, new `SCORE_DATE_LONG` = "Jan 1, 2026", `PRIOR_YEAR` = `SCORE_YEAR - 1`, ACS label from `meta.acs.vintage`)

| File:line | Now | New |
|---|---|---|
| `lib/site.ts:1-3` | 2024 / "Scored Jan 1, 2024" | 2026 / "Scored Jan 1, 2026" |
| `app/layout.tsx:17`, `components/site/footer.tsx:5` | "as of Jan 1, 2024" | Jan 1, 2026 (+ site-wide stocking-rule banner and data caveat, section "Caveats") |
| `app/page.tsx:100`, `highest-risk.tsx:67, 314`, `receipt.tsx:67`, `check-form.tsx:169, 194, 295, 306`, `how-it-works.tsx:84, 277`, `lib/check.ts:18`, `lib/csv.ts:15` | "Jan 1, 2024" | Jan 1, 2026 |
| `highest-risk.tsx:75` | `...-2024.csv` | `...-2026.csv` |
| `lib/csv.ts:28` | `"2024-01-01"` | from `SCORE_YEAR`; `note` column gains the stocking-rule sentence |
| `check-form.tsx:462` | `Barcode value="2024"` | `"2026"` |
| `lib/check.ts:27`, `check-form.tsx:313` | "grocery exits within 1 mile in 2023" | "in 2025" (`PRIOR_YEAR`) |
| `check-form.tsx:208`, `highest-risk.tsx:314`, `receipt.tsx:115`, `lib/shading.ts:23`, `lib/types.ts:120` | "ACS 2018–2022" | "ACS 2019–2023" |
| `components/site/notice-band.tsx` | "In effect since Nov 4, 2026 ..." | rewritten: the rule takes effect inside the scored year |
| `how-it-works.tsx` ~277-279 | "12 months after that date have already passed ... accuracy on 2022-2024 reported after the test evaluation" | year in progress, store list current to Dec 31, 2025, October 2025 gap, 2026 not evaluated and not part of the test years |

**Unchanged:** held-out test 2022-2024 (now with D6 results), validation 2019-2021, training 2012-2021 and 2012-2018, shading 2008-2021, pie through 2021, rates 2012-2021. Also updated: README website section, `CLAUDE.md:58`, `docs/gap_rule.md` (live counts refreshed), all 15 images in `docs/site_screenshots/` retaken with the same Playwright flow as the final pass.

## 7. Records
- **`docs/changes_since_d3.md`**, new section "Website scoring cohort 2026 (extension to D5)": what and why; ACS 2019-2023 (release 2024-12-12) and the exclusion of 2020-2024 (release 2026-01-29) with sources; the late-2025 completeness findings; the exact change list (FIELD_RULES max, `income_reference_[2026]`, `ex10`, `bad2` -> 2027, API text, `verify_api` counts, `00_download_acs.py --years`); what did **not** change with the evidence (HGB bytes, 2012-2024 predictions bit-identical, the 9 examples, cutoffs, impact reference, data-file hashes); the old bundle's SHA-256; the truncation-sensitivity result.
- **`docs/test_reservation_log.md`**, new dated entry in the same shape: built after D6 (date and results location); what was read (2025 end dates and spell/period dates for the Jan-1 membership and `n_grocery_ends_1mi_prior12m`, dropped before writing; `--reproduce` feature columns for 2021 and 2024; 2022-2024 feature columns for the identity check); what was not (no `exit_*`, `qa_*`, `impact_*`, `bias_*`, no outcome counts or rates, no join of the 2026 list to earlier cohorts); the two pre-checks above tabulated only 2019-2021 and 2025; use: display and scoring only; model, settings, cutoffs unchanged.

## 8. Rollback (production stays on 2024 until every gate passes)
- **Anchors before any change:** git tag on the then-current `main` (`site-pre-2026`); `models/pipeline_2024.joblib` plus a copy outside the repo, SHA-256 recorded in the docs; the Modal app version noted from `modal app history snap-grocery-exits-api`. Branch work only; no commit or push to `main` until cutover.
- **Everything new is additive:** `acs5_2023_nc_tract.csv`, one manifest entry, two `release_dates.csv` rows, `store_year_2026.parquet`, a new bundle file. Deleting them restores the 2024 state.
- **Gates:** (1) data and ACS file hashes unchanged; (2) `--reproduce 2021 2024` equal; (3) truncation sensitivity reported; (4) bundle identity PASS; (5) local and staging `verify_api.py` 10/10, 8/8, 503; (6) staging vs production parity; (7) export check, `tsc`, lint, build, axe 0 violations, keyboard pass, forced-error screenshots, run with the branch frontend (local production build) against staging; an optional Vercel preview needs a Preview-scoped `NEXT_PUBLIC_API_URL` at staging; (8) caveat banner and all copy reviewed; (9) docs and logs written.
- **Postman reminder (teammate owns the collection):** the API change makes **2025 a valid year** (and 2026). Any invalid-input request in the collection that uses year 2025 (the current `bad2` case) would return 200 instead of 422; it must move to **2027** (or any year above 2026; the 2011 case is unaffected). Send this before the production API deploy, and ask for the collection to be re-run against production right after. `/model-info` also changes (income reference years, limits text), so assertions on those fields need a look.
- **Cutover order:** the new API is a strict superset (identical outputs for years up to 2024), so deploy it to production first and run `verify_api.py`; confirm the still-2024 live site works against it; merge to `main` and push (deploys the 2026 site); rerun live checks (CORS, axe, flows).
- **If something fails:** site -> Vercel instant rollback (promote the previous deployment) or `git revert -m 1 <merge>`; API -> `modal app rollback snap-grocery-exits-api` (confirm flags with `--help` then) or redeploy from the tag with `pipeline_2024.joblib`. Rolling back only the site leaves a working API.

## 9. Order of work and effort
0. D6 evaluation done and D6 numbers on the site's `main`. 1. Branch, tag, rollback copies, hash baselines. 2. ACS rows, `--years` mode, fetch 2023. 3. Late-2025 completeness script and doc. 4. `05e` with `--reproduce`, then build 2026, then the truncation check. 5. Bundle script 10, identity script 11, `ex10`, `bad2`. 6. API, staging, parity. 7. Export, site text and the banner. 8. Full verification against staging, screenshots. 9. Records, cutover, live checks. About 2 working days after the start conditions are met. **Nov 28 is a hard deadline for "live and passing every gate"; otherwise stop and keep production on 2024.**
