# Predicting SNAP Grocery Store Exits in North Carolina

Using only information available on January 1 of each year, can we predict which SNAP-authorized grocery
stores in North Carolina will lose SNAP authorization within the next 12 months more accurately than the
historical exit rate for their store type? Charlotte-Mecklenburg is the focus area. Cohorts are 2008-2024
with a fixed chronological split (train 2008-2018, validation 2019-2021, test 2022-2024, evaluated once).

Project rules, labels and feature-timing rules are in [`CLAUDE.md`](CLAUDE.md); the cleaning log is in
[`docs/cleaning_log.md`](docs/cleaning_log.md). The data note is [`docs/data_note_d2.md`](docs/data_note_d2.md).
Model evaluation results are in [`docs/model_results.md`](docs/model_results.md) and
[`docs/model_error_analysis.md`](docs/model_error_analysis.md); the model evaluation note is
[`docs/model_note_d3.md`](docs/model_note_d3.md). Later fixes and their effect on the results are in
[`docs/changes_since_d3.md`](docs/changes_since_d3.md).

Built by Nick Daniels, Feyruz Habteab, Eric Ho, Vishnu Inuganti, Hailey McCall, Jordan Sentosa.

**Status: Complete: D1–D6 submitted (Dec 2026). No further development is planned.**

## Final report and demo

- Final report: [`docs/report_d6.md`](docs/report_d6.md)
- Slides: [`docs/snapshot_slides.pdf`](docs/snapshot_slides.pdf)
- Demo video: <https://lnkd.in/p/en_Di9gc>

## Test results (2022-2024)

The frozen model was evaluated once, on 2026-11-28, against the store-type historical rate on the same store-years. The measures were
fixed beforehand ([`docs/test_evaluation_plan.md`](docs/test_evaluation_plan.md)); every figure here is from
[`docs/test_results.md`](docs/test_results.md).

**Answer: yes, the model is more accurate than the store type's historical rate, by a modest margin.**

| Label | Store-years / exits | Model PR-AUC | Baseline PR-AUC | Difference (95% CI) |
|---|---|---|---|---|
| `exit_12m` (primary) | 6,445 / 171 | 0.102 | 0.075 | +0.027 (+0.015 to +0.051) |
| `exit_12m_strict` | 6,412 / 138 | 0.081 | 0.055 | +0.025 (+0.016 to +0.048) |

The rest refers to `exit_12m`:

- **Tiers stay in order:** observed exit rate low 0.3% (10 / 3,119), medium 3.1% (81 / 2,606), high 11.1% (80 / 720).
- **Top 50 statewide per year:** the model caught 25 exits in 150 flags. The baseline caught 7, which understates it: it ties all stores
  of a type, so its flags are a random tie-break among small grocery stores. Those had 77 exits in 674 store-years, so a random pick of
  150 would catch about 17.
- **Mecklenburg top 10 per year:** 4 of 30 flags for the model, 3 for the baseline (22 exits).
- **Access:** only 1 of the 27 exits that left no other SNAP grocery within 1.00 mile was in the model's top 50 (baseline: also 1).
- **Calibration:** probabilities ran about 40% higher than observed exit rates (mean predicted 3.70% vs 2.65%; slope 1.10). Use them to
  compare stores, not as exact odds. Nothing was recalibrated. Brier 0.0249 vs 0.0252 (on
  `exit_12m_strict` the baseline's was slightly better, 0.0206 vs 0.0209).
- **Bias (a), tract majority, top 50:** false-positive rate 4.7% (34 / 726) in majority-Black vs 1.4% (55 / 3,974) in majority-White
  tracts (baseline 3.0%, 22 / 726, vs 1.7%, 69 / 3,974); precision 19.0% (8 / 42) vs 15.4% (10 / 65).
- **Bias (b), small independent stores** (Small Grocery Store, no other NC SNAP retailer with the same name): 9.9% of store-years and
  42.7% of exits, but 94% of flags (141 / 150); false-positive rate 20.9% (118 / 565). All 150 flags were small grocery stores.

**2026 forecast (model-v1.1).** The website and API now score the stores open on **Jan 1, 2026**. Their outcomes are not yet known, and the
2022-2024 results above remain the model's only evaluation. model-v1.1 is model-v1 with **income reference distributions added for the
2025 and 2026 cohorts** (ACS 2019-2023, released 2024-12-12). Nothing else changed:
- the trees model is byte-identical (memo-free pickle);
- every 2012-2024 prediction is bit-identical (21,330 + 6,445 store-years);
- the settings, the tier cutoffs and the unemployment median are unchanged.

The proof is in [`docs/bundle_v1_1.md`](docs/bundle_v1_1.md), and the change record in [`docs/changes_since_d3.md`](docs/changes_since_d3.md).
The 2026 store list carries a caveat: USDA's store list is current to Dec 31, 2025: stores that closed or left SNAP since then may still appear, and records for October 2025 are unusually thin (4 ends of any store type vs about 52 in an average October 2019-2021), so some late-2025 closures may be missing.

**Final model.** The model is frozen. Under the pre-set rule (mean rolling-fold PR-AUC inside 2012-2018, label `exit_12m`)
**gradient-boosted trees** are selected (fold PR-AUC 0.155 vs 0.147 for logistic regression), with the settings found in that rerun:
learning rate 0.1, `max_leaf_nodes` 2, `min_samples_leaf` 100, l2 0, 300 iterations, `unemployment_rate` median-imputed. Nothing was
re-tuned or re-selected on validation. The final model is **refit on cohorts 2012-2021** and saved as **one fitted sklearn Pipeline,
`StoreFeaturePrep` -> `HistGradientBoostingClassifier`** (`models/pipeline.joblib`, gitignored, rebuilt deterministically). The refit
model cannot be evaluated on validation; it was evaluated once, on the 2022-2024 test years, after all modeling choices were fixed (results above).
- Model spec (inputs, units, outputs, tiers, versions): [`docs/model_spec_d4.md`](docs/model_spec_d4.md)
- Fixed example inputs and expected outputs: [`docs/model_examples_d4.json`](docs/model_examples_d4.json)
- Changes after the model evaluation, and pre-registered follow-up analyses: [`docs/changes_since_d3.md`](docs/changes_since_d3.md)

## Possible extensions

Ideas for anyone continuing the work; none is planned by us. Any change to the model would need new years to test it on: 2022-2024
have been seen and can no longer serve as an unseen test.

- **Recalibration.** Probabilities ran about 40% high in 2022-2024; recalibrating them needs data not used for evaluation.
- **Newer USDA data.** Once 2025 and later outcomes are published, refit and test on them, including the effect of USDA's new
  stocking standards (compliance due February 11, 2027), which the model does not reflect.
- **Walking or transit distance.** All distances here are straight lines; route-based distances would better match what a
  household without a car faces.
- **Testing the risk × impact ranking.** The site's priority ranking was compared on validation only
  ([`docs/impact_score.md`](docs/impact_score.md)); it was not part of the test evaluation.

## Repository structure

```
app/        prediction API (api.py, modal_api.py, verify_api.py) and Streamlit dashboard (streamlit_app.py, modal_app.py)
models/     pipeline.joblib + metadata.json: model-v1, the final fitted Pipeline (gitignored; built by src/model/09_final_refit.py)
  v1.1/       model-v1.1 = model-v1 + 2025/2026 income references, served by the API (gitignored; built by src/model/10_bundle_v1_1.py)
data/       sources.yaml: every raw file with its download URL and SHA-256 checksum
  raw/        downloaded source files (gitignored; fetched by src/prep/download_raw.py)
  interim/    cleaned retailer, spell and panel tables (gitignored; rebuilt by scripts)
  processed/  store-year train/validation and test files (gitignored; rebuilt)
  reference/  successor_overrides.csv, the committed decision list of non-successor pairs
docs/       cleaning log, data dictionary, label-rule revisions, batch/gap/feature-association
            reports, plot interpretations, project proposal, model spec and bundle description,
            test plan and results, saved validation and test predictions, test-reservation log
figures/    EDA and model plots (PNG); figures/data/ holds the CSV behind the EDA plots; figures/test/ the test figures
design/     static mock-up of the website (mockup/)
src/prep/   download_raw.py and pipeline scripts 00-06 in run order (00_download_acs ... 06_load_supabase),
            plus shared modules; reference/release_dates.csv has the ACS release dates
src/eda/    plots and report scripts, and lookup.py (censors the test period)
src/model/  01-02 model evaluation (baseline vs logistic regression vs trees); 03-09 follow-up analyses and the final refit;
            10 the model-v1.1 bundle; 12 the one-time test evaluation; 13 its figures (there is no 11); plus shared modules:
              store_prep.py  StoreFeaturePrep, the input-preparation transformer (first step of the saved Pipeline; must be importable to unpickle it)
              explain.py     exact per-feature contributions and top reasons for the trees model
              impact.py      Jan-1 access-impact score (percentile ranks against a fixed reference)
              serving.py     loads models/pipeline.joblib, scores store-years, runs the startup self-check (used by 09 and the API)
              common_model.py, spec_writer.py   shared evaluation helpers; writer of docs/model_spec_d4.md
src/site/   website data: 00_download_county_income.py, 01_export_site_data.py (with coverage.py) and its check 02_check_export.py;
            03_check_scenario_shares.py (what-if scenarios recomputed in Python); 04_export_outcomes.py (2022-2024 yes/no outcomes)
src/tests/  build_postman.py: builds the Postman collection from docs/model_examples_d4.json
tests/postman/  Postman collection and environment for the API, with run instructions (README.md)
frontend/   the website: Next.js (App Router, TypeScript, Tailwind, shadcn/ui); public/data/ holds the committed export
supabase/   schema.sql, the database schema
.streamlit/ Streamlit config (config.toml); secrets.toml is gitignored
```

Root files: `CLAUDE.md` (project rules), `pyproject.toml` and `uv.lock` (uv environment),
`.env.example` (template for the gitignored `.env`), `.python-version`. Also gitignored: `.venv/`.

## Data

Raw data is not stored in git (`data/raw/` is gitignored). [`data/sources.yaml`](data/sources.yaml) is the manifest:
for every file it records the official download URL, the local filename, size, SHA-256, retrieval date and a
citation. [`src/prep/download_raw.py`](src/prep/download_raw.py) downloads missing files from the official URL,
falls back to the GitHub Release asset `raw-data-v2.zip` (tag `data-v2`) if that fails or serves different bytes,
and verifies the SHA-256 of every file. It exits non-zero on any mismatch and never overwrites a file silently.

| Dataset | File(s) in `data/raw/` | Source | Access |
|---|---|---|---|
| Historical SNAP Retailer Locator data, 2005-2025 | `Historical SNAP Retailer Locator Data 2005-2025.csv` | USDA FNS, [SNAP Retailer Locator data](https://www.fns.usda.gov/snap/retailer-locator/data) | Script (zip from FNS's content-delivery host). Official hosts are unreliable for scripts (the landing page has refused them; the zip host answered HTTP 503 on 2026-11-28); the Release fallback covers this |
| Food Access Research Atlas 2010 (data + documentation) | `FoodAccessResearchAtlasData2010.xlsx`, `FoodAccessResearchAtlasDocumentation2010.pdf` | USDA ERS, [Food Access Research Atlas downloads](https://www.ers.usda.gov/data-products/food-access-research-atlas/download-the-data) | Script (zip) |
| Food Access Research Atlas 2015 (data + documentation) | `FoodAccessResearchAtlasData2015.xlsx`, `FoodAccessResearchAtlasDocumentation2015.pdf` | same page | Script (zip) |
| Large Retailer Access Map (LRAM) 2019, formerly the Food Access Research Atlas | `FoodAccessResearchAtlasData2019.xlsx` | same page | Script |
| Rural-Urban Commuting Area codes 2010, census tracts (revised 7/3/2019) | `ruca2010revised.xlsx` | USDA ERS, [RUCA codes](https://www.ers.usda.gov/data-products/rural-urban-commuting-area-codes) | Script |
| Rural-Urban Commuting Area codes 2020, census tracts | `RUCA-codes-2020-tract.xlsx` | same page | Script |
| TIGER/Line tract shapefile, 2010, NC | `tl_2010_37_tract10.*` (5 files) | U.S. Census Bureau, [TIGER/Line](https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html) | Script (zip) |
| TIGER/Line tract shapefile, 2020, NC | `tl_2020_37_tract.*` (7 files) | same page | Script (zip) |
| Proximity to a Grocery Store, Mecklenburg neighborhoods (Quality of Life Explorer) | `Proximity to a Grocery Store.csv` | [Quality of Life Explorer](https://explore.charlottenc.gov/), variable [m45](https://maps.mecklenburgcountync.gov/qol/data/meta/m45.html) | **Manual export, no stable URL**; Release fallback only |
| BLS Local Area Unemployment Statistics (LAUS), county annual averages 2006-2022 | `bls_laus/laucnty06.xlsx` ... `laucnty22.xlsx` (17 files) | U.S. Bureau of Labor Statistics, [LAUS county data](https://www.bls.gov/lau/tables.htm) | **Manual download, no stable URL**; Release fallback only |

Which files are read:
- **The pipeline (00-05)** reads the SNAP retailer CSV, both RUCA tract files, both tract shapefiles and the ACS tables below.
- **`05c_new_features.py`** also reads the three Food Access Research Atlas workbooks and the 17 BLS LAUS county files
  (`data/raw/bls_laus/`). These are candidate features tested in the pre-registered ablation and **not adopted into the frozen model**.
- **The two Atlas documentation PDFs** are documentation only; no script reads them.
- **`Proximity to a Grocery Store.csv`** (Mecklenburg only) is downloaded and verified but **not read by any script**. The dashboard does not use it.

The ZIP-level RUCA files, the 2025 SNAP-authorized Retailer Access Map and the tract relationship-file explanation were removed from
`data/raw/` and the manifest.

Hand-made reference files that are committed (they are decisions, not raw data): `data/reference/successor_overrides.csv`
(record pairs that are never ownership-change successors, each with a reason; read by `03_spells.py` and logged) and
`src/prep/reference/release_dates.csv` (release dates of the datasets, used by the feature-timing assertion in `05_features.py`).

County median household income (table B19013) is used by the website only, for the low-income tract flag, in the same ACS vintage as
the tract values. The 2026 site uses ACS 2019-2023 (`data/raw/acs/acs5_2023_nc_county.csv`, written by
[`src/prep/00b_download_acs_2023.py`](src/prep/00b_download_acs_2023.py) and recorded in its sidecar manifest
`data/raw/acs/manifest_2023.json`). The ACS 2018-2022 file (`data/raw/acs/acs5_2022_nc_county.csv`) is fetched by
[`src/site/00_download_county_income.py`](src/site/00_download_county_income.py) and registered with its checksum under
`api_downloads` in [`data/sources.yaml`](data/sources.yaml).

ACS 5-year tract tables (2006-2010 through 2018-2022) are not in the manifest: `00_download_acs.py` pulls them from the
Census API into `data/raw/acs/` and records each vintage's release date and source in `data/raw/acs/manifest.json`
(it needs a free [Census API key](https://api.census.gov/data/key_signup.html) in `.env` as `CENSUS_API_KEY`). The 2019-2023
vintage, used only for the 2025 and 2026 cohorts, comes from `00b_download_acs_2023.py`, which leaves `manifest.json` untouched and
writes `data/raw/acs/manifest_2023.json` instead.

### Fallback release (maintainers)

The QOL export and the BLS files have no stable URL and any official file can be re-issued upstream, so a `data-v2` release (v1 lacked the BLS files) holds a flat
zip of every file in the manifest. The repository must be pushed first (`git push -u origin main`); then, from PowerShell
at the repository root:

```powershell
# the zip goes to the temp folder, not the repo, so it cannot be committed by accident
# flat zip: the 17 BLS files from data\raw\bls_laus go at the zip root too (download_raw.py matches members by file name)
$files = @(Get-ChildItem data\raw -File | Where-Object { $_.Name -ne '.gitkeep' }) + @(Get-ChildItem data\raw\bls_laus -File)
$files | Compress-Archive -DestinationPath "$env:TEMP\raw-data-v2.zip" -Force
gh release create data-v2 "$env:TEMP\raw-data-v2.zip" --repo jrdn-sentosa/snap-grocery-exits-nc --title "Raw data v2" --notes "Raw inputs for the SNAP grocery exits project: a flat zip of the 38 files listed in data/sources.yaml. Verify with: uv run python src/prep/download_raw.py --check"
```

The release must be public for anyone to download it without credentials. Offline, download the asset by hand and
run `uv run python src/prep/download_raw.py --fallback-zip path\to\raw-data-v2.zip`.

## Reproduce

Requires [uv](https://docs.astral.sh/uv/); the website and Newman also need [Node.js](https://nodejs.org/) 20 or later. Every step is a
script that reads raw files and writes to `data/interim/`, `data/processed/`, `docs/` or `figures/`.

> **A free [Census API key](https://api.census.gov/data/key_signup.html) is needed for most of the pipeline.** Copy `.env.example` to
> `.env` and set `CENSUS_API_KEY`.
>
> - **Runs without a key:** step 1; in step 3, `01`-`04` and `05b`; the step 4 reports except `feature_associations.py` and `plots.py`;
>   `lookup.py`; `build_postman.py --check`; the [Postman / Newman tests](tests/postman/README.md) against the deployed API; the website's
>   install, lint and build; the [test figures](#test-evaluation-one-time); and, with a copy of the original model bundle
>   ([`docs/model_bundle.md`](docs/model_bundle.md): verify its SHA-256 before loading), the local API and its verifier.
> - **Needs the key:** step 2 and everything built on it: `05`, `05c`, `05d`, the two reports above, all model steps (5 and 6), building the model
>   bundle, the website data export and its check, and the Supabase load. Without the key, step 2
>   says `CENSUS_API_KEY is not set`; later steps stop with a Python error about a missing file such as `data/raw/acs/manifest.json`.
>
> Checked on a fresh clone: [`docs/reproducibility_audit.md`](docs/reproducibility_audit.md).

> **Warning: these steps overwrite committed files.** Reports, figures and specs are rewritten in place. In particular `01_load.py` starts
> [`docs/cleaning_log.md`](docs/cleaning_log.md) afresh, so stopping before the last prep step leaves it shorter than the committed
> copy; `09_final_refit.py` rewrites the model spec and examples; `app/verify_api.py` rewrites the API verification report;
> `01_export_site_data.py` rewrites the website's data; `13_test_figures.py` rewrites `figures/test/`; the Newman command rewrites the
> saved report in `docs/postman/`. Check `git status` afterwards. To restore the committed copies (this discards
> your own edits in those folders too): `git checkout -- docs figures frontend/public/data`.

```bash
uv sync

# 1. raw inputs, verified against data/sources.yaml (add --check to verify without downloading)
uv run python src/prep/download_raw.py

# 2. ACS tract tables: copy .env.example to .env and set CENSUS_API_KEY first
uv run python src/prep/00_download_acs.py

# 3. prepare the data
uv run python src/prep/01_load.py       # SNAP CSV -> NC; RUCA tract tables (overwrites docs/cleaning_log.md)
uv run python src/prep/02_clean.py      # cleaning rules, all NC retailers
uv run python src/prep/03_spells.py     # authorization periods -> spells, ownership changes (reads data/reference/successor_overrides.csv)
uv run python src/prep/04_panel.py      # store-years, tracts, labels, train/validation vs test split
uv run python src/prep/05_features.py   # Jan-1 features -> data/processed/store_year_*.parquet
uv run python src/prep/05b_location_gaps.py   # days each store location went without SNAP after a grocery record ended (through 2021 only)
uv run python src/prep/05c_new_features.py   # candidate features (not in the frozen model)
uv run python src/prep/05d_context_columns.py   # Jan-1 distance to the nearest other grocery (role `context`, impact score only)

# 4. reports (outcome statistics use train and validation years only)
uv run python src/eda/batch_end_profile.py
uv run python src/eda/label_rates.py
uv run python src/eda/panel_summary.py
uv run python src/eda/exit_proximity.py
uv run python src/eda/reentry_gap.py
uv run python src/eda/location_gap_report.py
uv run python src/eda/successor_revision3.py   # what the ownership-change rule revision 3 changed (needs data/reference/successor_overrides.csv)
uv run python src/eda/feature_associations.py  # docs/feature_associations.md: univariate feature vs exit_12m, training rows 2012-2018 only
uv run python src/eda/plots.py                 # figures/*.png and figures/data/*.csv (train and validation rows only)
uv run python src/eda/data_dictionary.py       # docs/data_dictionary.md (from docs/column_inventory.csv, written by 05_features.py)

# look up one store or chain; everything after 2021-12-31 is censored (lifting that needs a reason and is logged in docs/test_reservation_log.md)
uv run python src/eda/lookup.py --name "earth fare"
uv run python src/eda/lookup.py --record 740603

# 5. Model evaluation: fit on train 2012-2018, score validation 2019-2021 (the test file is never read)
uv run python src/model/01_evaluate.py         # docs/model_results.md/.csv, figures/model_pr_curves.png
uv run python src/model/02_error_analysis.py   # docs/model_error_analysis.md/.csv (needs 01 first)

# 6. Follow-up analyses and final model (frozen trees; run in this order; needs 05d to have run)
uv run python src/model/03_feature_ablation.py   # candidate-feature ablation on the rolling folds inside 2012-2018 (validation not scored)
uv run python src/model/04_fairness_variant.py   # trees with vs without tract demographic features; group false-positive rates (report only)
uv run python src/model/05_calibration.py        # calibration diagnosis of the validation predictions (docs/calibration.md)
uv run python src/model/06_risk_tiers.py         # low/medium/high tier cutoffs from training base-rate multiples (docs/risk_tiers.json)
uv run python src/model/07_explanations.py       # exact per-feature contributions and top-3 reasons, with consistency checks
uv run python src/model/08_impact_score.py       # Jan-1 access-impact score and risk x impact ranking (docs/impact_reference.json)
uv run python src/model/09_final_refit.py        # refit on 2012-2021 -> models/pipeline.joblib + models/metadata.json; overwrites spec and examples
# 2026 forecast (model-v1.1): needs CENSUS_API_KEY for the one extra ACS vintage
uv run python src/prep/00b_download_acs_2023.py  # ACS 2019-2023 tract + county files and a sidecar manifest; existing ACS files untouched
uv run python src/prep/05e_cohort_features.py    # Jan-1 features for 2025 and 2026 (no outcomes); first proves the code path by rebuilding 2024 exactly
uv run python src/model/10_bundle_v1_1.py        # models/v1.1: adds the 2025/2026 income references; asserts identical trees and predictions
```

Rerunning `09_final_refit.py` rewrites `docs/model_examples_d4.json` without `ex10`, so run `10_bundle_v1_1.py` after it (delete
`models/v1.1/` first; the script refuses to overwrite).

`models/` is gitignored and rebuilt deterministically by `09_final_refit.py` (fixed settings, `random_state` 2026), which also rewrites
`docs/model_spec_d4.md`, `docs/model_examples_d4.json` and `docs/refit_tier_shares.md`, and asserts that the Pipeline reproduces a bare
model's predictions and that a fresh process loads the bundle and passes the self-check. To use the original frozen bundle instead of
building one, see [`docs/model_bundle.md`](docs/model_bundle.md) (checksums, version pin, loading; verify the SHA-256 before loading).

The test cohorts (2022-2024) are written to `data/processed/store_year_test.parquet`. That file stays local: it is
never loaded to Supabase. The only outcome statistics computed from it are the single D6 evaluation (`src/model/12_test_evaluation.py`)
and figures drawn from that run's saved predictions (`13_test_figures.py`), with no re-scoring. The prep scripts 05, 05c and 05d also compute
feature and context columns for the test rows, using only information available on January 1 of each year; no feature code reads a
label, end date or outcome column (05 carries the panel's label columns through to the file without examining them). The one direct read
of the test file for modeling is `year` and `median_hh_income`, used by `09_final_refit.py` to build the income references for the
2012-2024 cohorts, logged in [`docs/test_reservation_log.md`](docs/test_reservation_log.md). The test years were evaluated once (2026-11-28), after all modeling choices were fixed; the script refuses to run again.

`batch_end_profile.py` (step 4) also writes `docs/batch_end_handcheck.csv`, a sample of 20 batch-end stores for checking by hand, if the
file is missing. It is generated locally and not kept in git.

### Test evaluation (one time)

`src/model/12_test_evaluation.py` was run **once**, on 2026-11-28, and is not part of the steps above. **It cannot be repeated from a
clone**, and should not be:

- it refuses to start while [`docs/test_results.md`](docs/test_results.md) exists;
- it checks the SHA-256 of the original model and data files, and a rebuilt `models/pipeline.joblib` records a new creation time, so its
  hash differs even though the settings and seed are the same;
- the test years are no longer unseen, so a second run would not be a clean test.

The record of that run is [`docs/test_results.md`](docs/test_results.md), [`docs/test_results.csv`](docs/test_results.csv) and the
**saved predictions of that single logged run**, [`docs/test_predictions.parquet`](docs/test_predictions.parquet)
([description](docs/test_predictions.md); SHA-256
`5b8e46d3d516a9e8ea218b306a42961e5621be1e97e70e6644f0289637f8ed87`).
The validation predictions are published too: [`docs/val_predictions.parquet`](docs/val_predictions.parquet)
([description](docs/val_predictions.md); SHA-256
`fba6b922e2e89437f836802317e1480aaf8ce8fe5d009d5d82bc2f6d5c9e33d7`).
With these files, and without a key or a model, you can check the published counts, PR-AUC and Brier scores and redraw all six figures.
Nothing is scored again:

```bash
cp docs/test_predictions.parquet docs/val_predictions.parquet data/processed/
# PowerShell: copy docs\*_predictions.parquet data\processed\
uv run python src/model/13_test_figures.py          # overwrites figures/test/
```

The script checks the test predictions against the published results, then writes six figures and their CSVs (from the validation file it
only counts rows and exits). If you have run `01_evaluate.py`, your own `data/processed/val_predictions.parquet` is already there; the
copy above replaces it.

## Prediction API

- **API (canonical):** https://jrdn-sentosa--snap-grocery-exits-api.us-east.modal.run
- **Interactive docs:** https://jrdn-sentosa--snap-grocery-exits-api.us-east.modal.run/docs

Deploying from another Modal workspace gives a different URL (`https://<modal-workspace>--snap-grocery-exits-api.us-east.modal.run`).
- **Endpoints:** `GET /health` (startup self-check result), `GET /model-info` (bundle metadata and the model's limits),
  `POST /predict`

The request and response contract, input validation rules and examples are in
[`docs/model_spec_d4.md`](docs/model_spec_d4.md) and [`docs/model_examples_d4.json`](docs/model_examples_d4.json).

**Model bundle.** The API serves **model-v1.1**, `models/v1.1/pipeline.joblib` (SHA-256 `496ba8e301c7649873576eff31fac4c41cfff5521615ea3ffa6f47f62cab1d15`). That is model-v1
(`models/pipeline.joblib`, SHA-256 `c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983`) plus the 2025 and 2026 income references ([`docs/bundle_v1_1.md`](docs/bundle_v1_1.md)).
Neither file is committed. Build them (Reproduce, needs the Census key) or use the originals: [`docs/model_bundle.md`](docs/model_bundle.md). A joblib file can run code when loaded, so **check its
SHA-256 against that page before starting or deploying the API**.

**Scoring.** [`app/api.py`](app/api.py) is a FastAPI app built on `serving.Bundle` (`src/model/serving.py`) and reimplements no
scoring. At startup it loads the bundle in `MODEL_DIR` (default `models/v1.1` when it exists, else `models/`) and runs `Bundle.self_check()`. `POST /predict` answers 503 until the check
passes, and `/health` reports the result and any failure messages.

**Requests.** `POST /predict` takes a JSON array of 1-1000 store-year records. Each record has every key in
`store_prep.FIELD_RULES`: `year` (the cohort year, 2012-2026), the 20 inputs (`median_hh_income` in dollars) and
`dist_other_grocery_jan1_mi`. `null` is allowed only where the rule permits it.

**Responses.** For each record the API returns `raw_score`, `probability`, `tier`, `impact`, `priority` and `reasons`, exactly as
`Bundle.score` gives them. Invalid input gets a 422 that names the field.

[`app/modal_api.py`](app/modal_api.py) serves it on Modal (HW4 pattern, `@modal.asgi_app()`):
- The image contains `store_prep.py`, `serving.py`, `explain.py` and `impact.py` and the locally built bundle: `models/v1.1/pipeline.joblib` by default (`BUNDLE_DIR` overrides it). A staging app deploys beside production with `API_SUFFIX=-staging`.
- It pins `scikit-learn==1.9.1` and the other versions in spec section 8.
- No secret is attached.

FastAPI is in the `api` dependency group of `pyproject.toml` (locked in `uv.lock`), so the API commands use `uv run --group api`:

```bash
# 1. put the bundles in models/ and models/v1.1/ (gitignored): build them with the Reproduce steps through 10_bundle_v1_1.py,
#    or use the originals after verifying their SHA-256 (docs/model_bundle.md)

# 2. run locally, then open http://127.0.0.1:8000/docs
uv run --group api fastapi dev app/api.py

# 3. deploy on Modal (one-time setup: uv run python -m modal setup)
#    on Windows, set PYTHONUTF8=1 if modal deploy shows a cp932 encoding error
uv run python -m modal deploy app/modal_api.py

# 4. verify local and deployed against the fixed examples (needs the bundle of step 1; OVERWRITES docs/api_verification.md)
uv run --group api python app/verify_api.py --deployed-url <url>   # or set API_URL in .env
```

**Warning:** the verifier always tests a local server too (on `--model-dir`, default `models/v1.1`). Without that bundle it reports FAIL, exits 1 and still
overwrites the committed PASS report (`git checkout -- docs/api_verification.md` restores it). To check only the deployed API, use
[Newman](tests/postman/README.md).

The verifier starts a local server itself; pass `--local-url http://127.0.0.1:8000` to use one that is already running. It checks
both servers:
- `/health` must show the self-check passed.
- All 10 fixed examples (ex10 is a 2026 store-year) must match `expected` within 1e-9, with tier and reasons matching exactly.
- All 8 `invalid_examples` must return 422 (never 500).

**CORS.** The API allows browser calls (GET and POST only, no credentials) from `http://localhost:3000` and from one more origin
read from the `FRONTEND_ORIGIN` environment variable (default in `app/api.py`: the inert placeholder `https://placeholder.invalid`). The
Modal deploy sets it: `app/modal_api.py` reads `FRONTEND_ORIGIN` from the **local** environment at deploy time and, if it is unset, uses
our production site `https://snap-grocery-exits-nc.vercel.app`. It is an origin only (no path, no trailing slash) and is passed with
`modal.Secret.from_dict`, although it is not a secret. To allow a different site, e.g. a custom domain, set `FRONTEND_ORIGIN` in the shell and redeploy
(`PYTHONUTF8=1 uv run python -m modal deploy app/modal_api.py` on Windows); only one origin is allowed at a time, so Vercel preview URLs are
blocked. Check it with a preflight:
`curl -i -X OPTIONS <api-url>/predict -H "Origin: https://snap-grocery-exits-nc.vercel.app" -H "Access-Control-Request-Method: POST" -H "Access-Control-Request-Headers: content-type"`
must answer 200 with `access-control-allow-origin` equal to that origin.

The verifier also starts a throwaway local server with `MODEL_DIR` pointing at an empty temporary folder and checks that
`/health` reports `self_check_passed = false` and that `POST /predict` returns 503, never 500. The deployed app is not touched for this.

The latest run is in [`docs/api_verification.md`](docs/api_verification.md): **PASS** locally and deployed, with 10/10 examples
identical to `expected` and 8/8 invalid requests rejected with 422.

**Postman.** [`tests/postman/`](tests/postman/README.md) holds a collection and environment that test the deployed API (health,
model info, the 10 valid examples and the 8 invalid requests), runnable in the Postman app or with Newman. The saved Newman run is in
[`docs/postman/snapshot-api-newman-report.txt`](docs/postman/snapshot-api-newman-report.txt) (JUnit XML beside it).
Screenshots of a run in the Postman app against production (55/55 passed): [health, model info and the start of predict-good](docs/screenshots/postman/01-health-and-model-info.png),
[predict-good, ex1 to ex10](docs/screenshots/postman/02-predict-good.png), [bad1 to bad4](docs/screenshots/postman/03-predict-bad-1-4.png),
[bad5 to bad8](docs/screenshots/postman/04-predict-bad-5-8.png).

## Website (Next.js on Vercel)

SNAPshot, in `frontend/`, scores the Mecklenburg County grocery stores open on **Jan 1, 2026** through the live prediction API, labelled on every page: "Predictions for 2026 (stores open on Jan 1, 2026). Outcomes not yet known." The site also states the data caveat (USDA's store list is current to Dec 31, 2025; October 2025 is unusually thin). Production: https://snap-grocery-exits-nc.vercel.app.
Five pages: **Store map** (tract shading, 1-mile ring, store receipt), **Highest risk** (outreach list ranked by priority or risk, CSV, print), **Check a store** (every model input, field-level error messages, "how the score shifts if..." variants), **How it works** (methods, test and validation results, limits and fairness), **How to help** (`/help`).

**Year control** (Store map and Highest risk). Buttons for 2022-2026 switch between the stores open on Jan 1 of each year. The default is 2026, and the choice is kept in the URL (`?year=2023`), so links to a year or a store in that year work (`/?year=2023&store=<Record ID>`).
- **Scoring:** every year is scored live by the same frozen model (model-v1.1). The forecast band, header date, footer, receipt, CSV file name (`snapshot-outreach-list-2023.csv`) and CSV dates follow the year.
- **Outcomes:**
  - 2022-2024 show what happened beside each store, in the table, on the shelf tag and on the receipt: whether it **lost SNAP within 12 months** (`exit_12m`, yes/no; an ownership change is not counted). No aggregated outcome figure is shown.
  - 2025 says "Outcome not fully known (late-2025 records incomplete)".
  - 2026 says "Outcome not yet known".
- **Highest risk:**
  - the year's tier counts (high, medium, low);
  - a **Change from <previous year>** column in the table (New to high risk, Moved up, Moved down, No change, New store, Not scored in <previous year> when that year's score is missing, or Not scored when this year's is) and a "Gone" list of the previous year's stores that are not on this year's list. These are differences in the model's predictions, not explanations.
  - a five-year chart of high-risk stores and **stores that would leave a gap if they closed** (any risk level). Its tooltip and table view split the gap stores by risk level, and a sentence under it is built from the same counts.
- **Lost SNAP (2022-2024 only):** a **Lost SNAP within 12 months** filter (All / Yes / No) on Highest risk and under the map's store list. Stores that lost SNAP get a purple ring on the map, listed in the legend, and the list says "Lost SNAP" in text. A line repeats the official pooled test figures from `docs/test_results.md`: "In the 2022–2024 test, 11.1% of high-risk stores lost SNAP within a year, versus 3.1% of medium and 0.3% of low. Risk levels are likelihoods, not yes/no predictions." No prediction is labelled right or wrong, and no new outcome figure is computed. Screenshot: [map, 2023](docs/site_screenshots/29-map-2023-lost-snap.png).
- **2026-only tools:** the food-desert layer and the what-if simulator use the Jan 1, 2026 data only. On other years they are hidden and a note offers to switch to 2026. The Check page stays on 2026.
- **Screenshots:** [Highest risk 2022](docs/site_screenshots/26-highest-risk-2022.png), [Highest risk 2026](docs/site_screenshots/27-highest-risk-2026.png), [trend chart](docs/site_screenshots/28-trend-chart.png).

**How to help** (`/help`, linked from every store receipt and the Highest risk page as "What can be done?"). Where residents can find fresh food (including a subsection for UNC Charlotte students), what store owners need to know about USDA's stocking standards, where to volunteer or donate, and where to speak up. Every listing links to an official page and shows a "Last checked" date; listing is not endorsement. Content is in [`frontend/lib/help.ts`](frontend/lib/help.ts); sources, exclusions and the date checked are in [`docs/help_page_sources.md`](docs/help_page_sources.md). Screenshots: [desktop](docs/site_screenshots/24-how-to-help.png), [phone](docs/site_screenshots/25-how-to-help-phone.png). Header photo: Photo by [Joel Muniz](https://unsplash.com/photos/volunteers-sorting-canned-food-donations-3k3l2brxmwQ) on [Unsplash](https://unsplash.com/photos/volunteers-sorting-canned-food-donations-3k3l2brxmwQ) (edited), `frontend/public/images/how-to-help.webp`, loaded only on `/help`.

The site was earlier called Grocery Watch; the design mockup still shows that name.

**Home hero.** Behind the headline, the census tracts shaded by past exits, as decoration only (no legend, tooltips or clicking; hidden from assistive technology), with a caption saying what the shading is. The interactive map follows it.

**Motion.** Short CSS effects (navigation underline, button and card hover and focus, a one-time fade as sections scroll in, a fade on the selected receipt). Reduced motion makes them instant, nothing animates in print, and the interactive map is not animated.

**Printing.** "Print receipt" prints only the store receipt, on one page; "Print outreach list" on Highest risk prints the list.

**Food-desert layer** ("Shade by: Food desert" on the Store map). For each Mecklenburg census tract, the share of its area more than 1.00 mile (straight line) from any SNAP grocery authorized on Jan 1, 2026. Tracts that are low income and more than half beyond 1 mile are outlined, dotted and listed as text. Low income is our adaptation of the test in USDA ERS's [Food Access Research Atlas](https://www.ers.usda.gov/data-products/food-access-research-atlas/documentation/): poverty rate of at least 20%, or median household income at most 80% of the Mecklenburg County median (ACS 2019-2023; USDA uses family income against the state or metro median). **Our 1-mile measure, not USDA's official designation.**

**What-if simulator** (Jan 1, 2026 only). A scenario can hold up to **10 changes**: stores closed ("What if the selected store closed?", on the receipt or under the selected store in the list) and stores added (pick a spot by clicking open map or choosing a census tract, then "Add a store here"). The scenario panel lists every change with its own Remove button, plus "Reset all", and the legend says e.g. "Scenario: 2 stores added, 3 closed". Coverage is worked out from the **combined** set of stores, never by adding up single changes: all closed stores removed and all added stores included. Two neighboring closures can therefore leave a gap that neither leaves alone, and each change's "next SNAP grocery" and "leaves a gap" account for every other change. Buttons that cannot be used say why next to them ("Click the map to pick a spot, or choose a tract", "Outside Mecklenburg County", "Already closed in this scenario", "Limit of 10 changes reached"); they stay focusable with `aria-disabled`. Each added store is scored once through the live API with the Check page's input logic; no other store is rescored, since that would suggest cause and effect. Geometry runs in the browser ([Turf](https://turfjs.org/)); [`src/site/03_check_scenario_shares.py`](src/site/03_check_scenario_shares.py) recomputes scenarios, including multi-change ones, from scratch in Python, from results written by [`frontend/tests/scenario-shares.mjs`](frontend/tests/scenario-shares.mjs). Screenshots from production, desktop and phone: layer `14`-`15`, closing a store `16`-`18`, adding a store `19`-`23`, and two neighboring closures that only leave a gap together (Harris Teeter 366 + Walmart Supercenter 5481) [`30`](docs/site_screenshots/30-two-closures-gap.png) in [`docs/site_screenshots/`](docs/site_screenshots/).

Caveats: distances are straight lines; households are assumed evenly spread within each tract (so figures are estimates) and are counted inside Mecklenburg only; tract area includes water. Coverage includes South Carolina stores near the state line; model inputs and receipt distances use North Carolina stores only.

**Data.** The site reads four static files in `frontend/public/data/` (stores; census tracts with ACS values, past-exit shading and coverage; rates and counts; coverage points), plus, for the year control, `years/<year>/` with each other year's stores and meta (and `outcomes.json` for 2022-2024). They come from the repository's processed and raw data:

```powershell
uv run python src/site/00_download_county_income.py   # 2024 only; the 2019-2023 county file comes from src/prep/00b_download_acs_2023.py
uv run python src/site/01_export_site_data.py --score-year 2026   # overwrites frontend/public/data/; Jan-1 features only (store_year_2026.parquet from 05e)
uv run python src/site/02_check_export.py        # fails on any outcome/label/end-date key, unexpected date, record the API would reject, or coverage figure it cannot reproduce
# year control: stores-only exports for the other years (2022-2024 read the test file with the same column whitelist), each checked
uv run python src/site/01_export_site_data.py --score-year 2023 --out frontend/public/data/years/2023 --stores-only   # likewise 2022, 2024, 2025
uv run python src/site/02_check_export.py --dir frontend/public/data/years/2023
uv run python src/site/04_export_outcomes.py     # years/2022-2024/outcomes.json: exit_12m yes/no per store shown, nothing aggregated; never for 2025/2026
```

Outcome-based figures on the site (tract shading, store-type rates, the ownership-change pie, the share of past exits that left a gap) use cohorts 2008-2021 only. The score year is also a constant in `frontend/lib/site.ts` (`SCORE_YEAR`, `ACS_YEARS`, `FORECAST_NOTE`, `DATA_CAVEAT`); `02_check_export.py` fails if `SCORE_YEAR` or `ACS_YEARS` disagrees with `meta.json`, or if `FORECAST_NOTE` does not say "Outcomes not yet known" for a forecast year (`DATA_CAVEAT` is not checked). Reads of test-period files are logged in `docs/test_reservation_log.md`. Showing per-store 2022-2024 outcomes was approved after the D6 evaluation (2026-11-30), as an exception to hard rule 1 that allows yes/no per store and no aggregated outcome statistics. The 2022 cohort's tract figures use its own ACS vintage (2015-2019) on 2010 tract boundaries. The gap rule (more than 1.00 mile, rounded to two decimals) is in `docs/gap_rule.md`.

**Run locally** (Node 20+; needs the API's CORS to allow `http://localhost:3000`, which it does). The site builds from the committed
data export, so no data download, Census key or model is needed.

```bash
cd frontend
npm install
cp .env.example .env.local          # PowerShell: copy .env.example .env.local
                                    # NEXT_PUBLIC_API_URL: the Modal API base URL (no trailing slash); the default is the production API
npm run dev                         # http://localhost:3000
npm run lint
npm run build
npx tsc --noEmit                    # after a build: on a fresh clone, Next's generated types do not exist yet
```

**Browser tests.** [`frontend/tests/site-check.mjs`](frontend/tests/README.md) checks every page on desktop and phone: content, flows, axe, console and HTTP errors, and the API host. For the year control it checks `?year=` for 2022, 2023, 2025 and 2026: outcome columns, change labels, tier counts, the CSV, the map's 2026-only tools, and that the chart's label, sentence, tooltip and table agree. It also fails if the stores that cannot be scored in 2022-2026 change, since How it works names them (two stores, both in 2024). The latest live run is in [`docs/site_check_live.txt`](docs/site_check_live.txt). How to run it is in [`frontend/tests/README.md`](frontend/tests/README.md).

**Deploy.** Vercel project with Root Directory `frontend` and `NEXT_PUBLIC_API_URL` set; every push to `main` deploys. Browser calls to the API need the site's origin in the Modal app's CORS list: see the CORS paragraph under Prediction API (`FRONTEND_ORIGIN`, set when `app/modal_api.py` is deployed). Only one origin is allowed, so Vercel preview URLs cannot call the production API. Use a staging API app (`API_SUFFIX=-staging`, `FRONTEND_ORIGIN` = the preview's branch URL) and a branch-scoped Preview `NEXT_PUBLIC_API_URL`.

**Stocking-standards notice** (a band on Store map and Highest risk; How it works has its own card with the same date). USDA's new SNAP stocking standards (7 varieties in each of 4 staple food groups) must be met by **February 11, 2027**, after a 90-day extension announced November 13, 2026 ([USDA retailer notice, November 13, 2026](https://content.govdelivery.com/attachments/USFNS/2026/11/13/file_attachments/3857083/Retailer%20Notice_90%20Day%20Compliance%20Extension_508.pdf)). That is after the 2026 window the predictions cover. The model was trained on earlier years and does not reflect the rule. The band's text is `STOCKING_NOTE` in `frontend/lib/site.ts`. The D1-D3 documents give the earlier date of November 4, 2026.

**Loading and errors.** The API client (`frontend/lib/api.ts`) waits up to 45 s (a cold Modal container is slow), shows "Waking up the scoring service..." after about 5 s, sends at most 1,000 records per `/predict` request, and maps errors to messages: unreachable or timed out, 503 (model not ready), and 422 field by field on the Check form. Every failed load has a Try again button. Screenshots of every page, on desktop and phone, and of each error state are in `docs/site_screenshots/`.

## Dashboard (Supabase, Streamlit, Modal)

The dashboard shows data through 2021-12-31 only (train and validation cohorts; the 2022-2024 test cohorts are
not loaded). It reads from Supabase with the publishable key and refuses to run with a secret / service-role key.

```bash
# 1. once: run supabase/schema.sql in the Supabase SQL editor (creates store_year, snap_retailers_nc, cleaning_log, data_meta, location_gap; safe to re-run)
# 2. .env needs SUPABASE_URL, SUPABASE_KEY (publishable) and SUPABASE_SERVICE_ROLE_KEY (loader only); see .env.example
uv run python src/prep/06_load_supabase.py --dry-run   # check the tables without touching Supabase
uv run python src/prep/06_load_supabase.py             # load; run it again and it inserts 0 rows
uv run python src/prep/06_load_supabase.py --replace   # after the labels or the rule change: delete the rows first, then load
uv run python src/prep/06_load_supabase.py --tables location_gap   # load only some tables (comma-separated)
uv run python -m streamlit run app/streamlit_app.py    # http://localhost:8501
```

Deploy on Modal (the secret holds only the URL and the publishable key, never the service-role key):

```bash
uv run python -m modal setup
uv run python -m modal secret create snap-supabase SUPABASE_URL=https://<project>.supabase.co SUPABASE_KEY=<publishable key>
uv run python -m modal deploy app/modal_app.py
```

Windows: if Smart App Control blocks an .exe launcher, use `python -m <tool>` instead.
