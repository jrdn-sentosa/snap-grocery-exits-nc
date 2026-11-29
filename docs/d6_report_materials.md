# D6 report materials

Working notes for the final report: for each section, the key numbers with the file each comes from, the figures to use, and talking
points in plain language. Numbers are copied from committed files; if a file is regenerated, check them again. Paths are relative to
the repository root. "Validation" means 2019-2021 (model fit on 2012-2018); "test" means the single 2022-2024 run of the final model
(fit on 2012-2021).

## 1. Problem and domain rationale

| Key point | Source |
|---|---|
| Question: using only information available on Jan 1, can we predict which SNAP-authorized NC grocery stores lose authorization within 12 months, more accurately than the historical exit rate for their store type? | [`proposal_d1.md`](proposal_d1.md) section 3 |
| Context figures (15% of Mecklenburg residents in food deserts; 5.5% of US tracts in 2023; new stocking standards then due Nov 4, 2026) with their citations. **For the D6 report, use the current compliance date, Feb 11, 2027** (90-day extension announced Nov 13, 2026) | [`proposal_d1.md`](proposal_d1.md) section 1 and References; [USDA retailer notice, November 13, 2026](https://content.govdelivery.com/attachments/USFNS/2026/11/13/file_attachments/3857083/Retailer%20Notice_90%20Day%20Compliance%20Extension_508.pdf) |
| Users: Charlotte-Mecklenburg Food Policy Council, economic-development staff, food nonprofits; use: a ranked outreach list | [`proposal_d1.md`](proposal_d1.md) section 1 |
| Outreach capacity behind the metrics: top 50 statewide and top 10 in Mecklenburg per year | [`proposal_d1.md`](proposal_d1.md) section 5 |

**Figures:** [`site_screenshots/02-home-map-and-receipt.png`](site_screenshots/02-home-map-and-receipt.png).

**Talking points**
- A store that stops accepting SNAP is a lost place to use benefits, whether or not it physically closes.
- The aim is early warning for support, not a judgment about any store or owner.
- Check the news citations in the proposal still resolve before reusing them ([`reproducibility_audit.md`](reproducibility_audit.md), links).
- The Wiese et al. (2026) DOI, `10.2105/AJPH.2026.308495`, did not resolve at doi.org on 2026-11-28, although the Rural Health
  Information Hub lists the same DOI. Check the journal's page before citing it.

## 2. Data

| Key number | Source |
|---|---|
| 703,441 authorization periods nationally; 22,845 in North Carolina | [`cleaning_log.md`](cleaning_log.md), step `keep_nc` |
| Store-years: train 2008-2018 22,554; validation 6,348; test 6,445; all 35,347 (3,775 distinct Record IDs) | [`panel_summary.md`](panel_summary.md) section 1 |
| Modelling rows start in 2012 (first cohort with ACS): 2012-2018 14,982 store-years, 632 exits | [`model_note_d3.md`](model_note_d3.md) |
| Final refit rows 2012-2021: 21,330 store-years, 857 exits | [`model_spec_d4.md`](model_spec_d4.md) section 1 |
| Exits 2008-2021: 1,071 (1,161 before the ownership-change rule revisions) | [`label_rule_change.md`](label_rule_change.md) |
| Batch ends: 3,509 of 11,012 ended periods (31.9%) on 32 dates through 2021 | [`batch_end_profile.md`](batch_end_profile.md) |
| Locations with no SNAP authorization again by end of 2021: 67.9% after batch ends vs 35.1% after other ends | [`location_gap_report.md`](location_gap_report.md) |
| 20 model inputs (store, nearby stores, tract ACS); race/ethnicity and calendar year excluded | [`model_spec_d4.md`](model_spec_d4.md), [`data_dictionary.md`](data_dictionary.md) |
| Sources with URLs, sizes and checksums | [`../data/sources.yaml`](../data/sources.yaml) |

**Figures:** [`../figures/a_yearly_exit_rate.png`](../figures/a_yearly_exit_rate.png), [`../figures/b_exit_rate_by_store_type.png`](../figures/b_exit_rate_by_store_type.png), [`../figures/c_end_dates_per_day.png`](../figures/c_end_dates_per_day.png).

**Talking points**
- A row in USDA's file is an authorization period, not a store; we rebuild store histories first.
- The hardest step was separating real exits from ownership changes; the rule was revised three times from real examples.
- Batch deauthorizations are counted as exits, and every result is also reported without them.
- Every input is dated before Jan 1 of the year predicted (Census releases included).

## 3. Methods

| Key point | Source |
|---|---|
| Time split: train 2008-2018 (models from 2012), validation 2019-2021, test 2022-2024 | [`../CLAUDE.md`](../CLAUDE.md), [`proposal_d1.md`](proposal_d1.md) |
| Baseline: each store type's historical exit rate on the same rows | [`model_results.md`](model_results.md) |
| Tuning on rolling folds inside 2012-2018; selection by mean fold PR-AUC: trees 0.155 vs logistic regression 0.147 | [`changes_since_d3.md`](changes_since_d3.md), [`model_results.md`](model_results.md) |
| Final model: gradient-boosted trees, learning rate 0.1, 2 leaves (stumps, so additive), min 100 per leaf, 300 iterations | [`model_spec_d4.md`](model_spec_d4.md) |
| Changed since D3: logistic regression was selected then (0.148 vs 0.141); after removing a year-proxy indicator and widening the grids, trees were selected | [`changes_since_d3.md`](changes_since_d3.md) |
| Candidate features and a no-demographics variant were pre-registered and not adopted | [`feature_ablation_folds.md`](feature_ablation_folds.md), [`fairness_variant.md`](fairness_variant.md) |
| Tiers: low under 0.021, high 0.084 or more, fixed on validation; no calibration applied | [`risk_tiers.md`](risk_tiers.md), [`calibration.md`](calibration.md) |
| Test plan committed before any test outcome was read; one run | [`test_evaluation_plan.md`](test_evaluation_plan.md), [`test_reservation_log.md`](test_reservation_log.md) |

**Talking points**
- We split by time, not at random, because the same store appears in many years.
- PR-AUC is the main measure: with about 3% exits, "nobody exits" is about 97% accurate and useless.
- Say plainly that the selected model changed between D3 and D4, and why.
- The refit model was never scored on validation (those years are in its training data); its only evaluation is the test.

## 4. Validation and final results

### Validation (2019-2021)

| `exit_12m` | Model (trees) | Baseline | Source |
|---|---|---|---|
| PR-AUC (95% CI) | 0.149 (0.118-0.194) | 0.108 (0.088-0.130) | [`model_results.md`](model_results.md) |
| Difference (95% CI) | 0.022 to 0.076 | | same |
| Top 50 per year, exits caught of 150 flags | 38 | 22 | same |
| Mecklenburg top 10, of 30 flags (23 exits) | 8 | 6 | same |
| Gap exits caught in top 50 (of 44) | 8 | 1 | same |
| Tier exit rates: low / medium / high | 0.3% / 4.3% / 15.5% | | [`risk_tiers.md`](risk_tiers.md) |

### Test (2022-2024), the answer to the research question

| | `exit_12m` model | `exit_12m` baseline | strict model | strict baseline |
|---|---|---|---|---|
| Store-years / exits | 6,445 / 171 | same | 6,412 / 138 | same |
| PR-AUC (95% CI) | 0.102 (0.079-0.135) | 0.075 (0.057-0.093) | 0.081 (0.062-0.111) | 0.055 (0.041-0.072) |
| Difference (95% CI) | +0.027 (+0.015 to +0.051) | | +0.025 (+0.016 to +0.048) | |
| ROC-AUC | 0.811 | 0.690 | 0.800 | 0.652 |
| Brier (lower is better) | 0.0249 | 0.0252 | 0.0209 | 0.0206 |
| Top 50 per year, caught of 150 | 25 | 7 | 19 | 10 |
| Mecklenburg top 10, caught of 30 | 4 (22 exits) | 3 | 4 (19 exits) | 4 |
| Gap exits caught in top 50 | 1 of 27 | 1 of 27 | 1 of 23 | 1 of 23 |

Source for the whole table: [`test_results.md`](test_results.md) and [`test_results.csv`](test_results.csv).

| Other test numbers | Source |
|---|---|
| Tiers (`exit_12m`): low 0.3% (10 / 3,119), medium 3.1% (81 / 2,606), high 11.1% (80 / 720); high tier = 11.2% of store-years and 47% of exits | [`test_results.md`](test_results.md), risk tiers |
| By year, model vs baseline PR-AUC: 2022 0.102 vs 0.069; 2023 0.123 vs 0.077; 2024 0.109 vs 0.086 | [`test_results.md`](test_results.md), by year |
| Calibration: mean predicted 3.70% vs observed 2.65% (ratio 1.40), slope 1.10 | [`test_results.md`](test_results.md), calibration |
| A random pick of 150 small groceries would catch about 17 (77 / 674 x 150); post-run note, not a planned measure | [`test_results.md`](test_results.md), final note |

**Figures** (all in [`../figures/test/`](../figures/test/), drawn by `src/model/13_test_figures.py`; numbers behind each in `figures/test/data/`)
- [`validation_vs_test_prauc.png`](../figures/test/validation_vs_test_prauc.png): the headline comparison.
- [`pr_curves.png`](../figures/test/pr_curves.png), [`tier_rates.png`](../figures/test/tier_rates.png), [`calibration_deciles.png`](../figures/test/calibration_deciles.png).
- Validation, for contrast: [`../figures/model_pr_curves.png`](../figures/model_pr_curves.png).

**Talking points**
- Yes, the model beats the store-type baseline on the test years, on both labels; the whole interval is above zero.
- The gain is modest, and both model and baseline scored lower than on validation.
- Do not read the validation-to-test drop as a like-for-like decline: the model was refit and the exit rate fell from 3.54% to 2.65%, which lowers PR-AUC by itself.
- Compare the model's 25 catches with about 17, not with the baseline's 7, which is one unlucky tie-break.
- The tiers hold their order in all three years, but the probabilities run high.

## 5. Conclusions

| Key point | Source |
|---|---|
| Research question: answered yes, modestly (see section 4) | [`test_results.md`](test_results.md) |
| Most exits do not leave a gap: 823 of 1,071 (76.8%) had another SNAP grocery within a mile statewide, 124 of 131 (94.7%) in Mecklenburg, 2008-2021 | [`gap_rule.md`](gap_rule.md) |
| Gaps concentrate outside cities: share of exits beyond 1 mile, urban 13.7% (89 / 649), small town 29.3% (79 / 270), rural 47.6% (20 / 42), metro fringe 55.0% (60 / 109) | computed from `data/interim/panel_trainval.parquet` with the rounded rule (see Corrections); unrounded values in [`panel_summary.md`](panel_summary.md) section 4 |
| Store type and chain size carry most of the signal (mean absolute contribution 0.50 and 0.65; next, store age 0.22) | [`explanations.md`](explanations.md) |

**Talking points**
- The model is a useful way to narrow a list, not a forecast about any store.
- It does not find the exits that cut off access: that needs different information or a different target.

## Usefulness

| Evidence | Source |
|---|---|
| For: checking the high tier (11.2% of store-years) reaches 47% of exits; the low tier (48.4%) holds 6% | [`test_results.md`](test_results.md) |
| For: top-50 lists caught 25 exits vs about 17 for random small groceries | [`test_results.md`](test_results.md) |
| Against: about 5 of every 6 top-50 flags did not exit (125 of 150) | [`test_results.md`](test_results.md) |
| Against: Mecklenburg, the focus area: 4 vs 3 of 30 flags, too few to tell apart | [`test_results.md`](test_results.md) |
| Against: 1 of 27 gap exits in the top 50 | [`test_results.md`](test_results.md) |
| Open: the site ranks by risk x impact. On validation that list caught more gap exits (14 vs 8 of 44) and fewer exits (31 vs 38); it was **not** evaluated on the test years | [`impact_score.md`](impact_score.md), [`test_evaluation_plan.md`](test_evaluation_plan.md) |

## Errors

| Error pattern | Source |
|---|---|
| All 150 top-50 flags are small grocery stores; other types had 94 of 171 test exits (43 + 51 in the table's two "other type" rows) and received no flag | [`test_results.md`](test_results.md), bias check (b) |
| The 27 gap exits sat in: high tier 13, medium 11, low 3; only 1 was in a top-50 list | [`test_results.md`](test_results.md), risk tiers and gap exits |
| Over-prediction in the upper deciles (decile 10: 14.9% predicted, 11.9% observed; decile 9: 6.9% vs 3.9%) | [`test_results.md`](test_results.md), calibration |
| Batch exits caught 6 of 33, others 19 of 138 | [`test_results.md`](test_results.md) |
| Validation: stores over 15 years old were almost never flagged | [`model_note_d3.md`](model_note_d3.md), [`changes_since_d3.md`](changes_since_d3.md) |

## Limitations

- An exit is a loss of SNAP authorization, not a proven closure ([`proposal_d1.md`](proposal_d1.md)).
- Stores that left before 2005 are missing (survivorship) ([`proposal_d1.md`](proposal_d1.md) section 6).
- Chain size is inferred from store names; spelling variants make chain stores look independent ([`data_note_d2.md`](data_note_d2.md)).
- Distances are straight lines from the store, not from residents; any nearby small grocery counts ([`gap_rule.md`](gap_rule.md)).
- Training and later years differ: batch ends were 55% of exits in training, 33% in validation ([`data_note_d2.md`](data_note_d2.md)); batch exits in the test years were 13, 20 and 0 by year ([`test_results.md`](test_results.md)).
- USDA's new SNAP stocking standards are not reflected: the data end in December 2025 and compliance is due February 11, 2027, after a 90-day extension announced November 13, 2026 ([USDA retailer notice, November 13, 2026](https://content.govdelivery.com/attachments/USFNS/2026/11/13/file_attachments/3857083/Retailer%20Notice_90%20Day%20Compliance%20Extension_508.pdf)). D1 gives the earlier date, November 4, 2026, which was correct when written.
- Subgroup counts are small, and no significance test was made on group differences.
- Test-period exposure before the run: one record's later history, and Jan-1 feature columns, none used for modelling ([`test_reservation_log.md`](test_reservation_log.md)).

## Bias and fallacy risks, with the check made for each

| Risk | Check and result | Source |
|---|---|---|
| **Unequal false alarms by neighbourhood race** | Test, top 50: false-positive rate 4.7% (34 / 726) in majority-Black tracts vs 1.4% (55 / 3,974) majority-White; baseline 3.0% vs 1.7%. Precision 19.0% (8 / 42) vs 15.4% (10 / 65). The model's gap is wider than the baseline's. | [`test_results.md`](test_results.md); figure [`bias_tract_majority.png`](../figures/test/bias_tract_majority.png) |
| ... and where it comes from | On validation, removing the seven demographic inputs did not narrow the gap (4.1% vs 1.5% with, 4.6% vs 1.2% without). That store type and chain size carry it is an **inference, not tested**. | [`changes_since_d3.md`](changes_since_d3.md) |
| **Flags concentrate on small independent stores** | 9.9% of store-years, 42.7% of exits, 94% of flags (141 / 150); false-positive rate 20.9% (118 / 565). | [`test_results.md`](test_results.md); figure [`bias_small_independent.png`](../figures/test/bias_small_independent.png) |
| **Ecological fallacy:** reading tract figures as facts about a store's customers or households | Tract values describe everyone in a census tract. Poorer tracts had 2.48x the exit rate (training), but within small and medium groceries the ratio is 0.94 (1.64 among supermarkets and larger), so the pooled link largely reflects which store types are where. Say "stores in higher-poverty tracts", never "poor shoppers' stores"; household counts on the site are tract totals and the simulator's are area-weighted estimates. | [`feature_associations.md`](feature_associations.md) |
| **Reading associations as causes** | Reasons shown are model contributions. Chain size: pooled, the largest chains exit far less (ratio 0.08), yet within small and medium groceries the ratio is 1.70, so "joining a chain would lower risk" does not follow. The Check page's "how the score shifts if" and the simulator describe the model; the simulator rescores no other store. | [`feature_associations.md`](feature_associations.md), [`explanations.md`](explanations.md) |
| **Base-rate fallacy:** "high risk" read as "likely to exit" | 89% of high-tier store-years did not exit (640 of 720). Always show the rate with the tier. | [`test_results.md`](test_results.md) |
| **A weak comparison:** overstating the gain over the baseline | The baseline's top 50 is a random tie-break (7 caught); the expected value is about 17. PR-AUC is the pre-set comparison. | [`test_results.md`](test_results.md) final note |
| **Choosing after seeing results** | Test metrics and rules committed before the run; label rule revisions and model selection used training and validation only. | [`test_evaluation_plan.md`](test_evaluation_plan.md) |

For the report's "at least two": lead with the race false-positive gap and the ecological fallacy, then causal reading.

## Corrections to state

1. **Gap rule.** A gap means the next SNAP grocery is more than 1.00 mile away, **rounded to two decimals**. Statewide 2008-2021 this is
   **248 of 1,071 exits (23.2%)**. The D2 data note says 250 of 1,071 (23.3%), from the unrounded rule. Both exits that change are urban
   (91 to 89 of 649, 14.0% to 13.7%); Mecklenburg (7 of 131) and validation (44 of 225) are unchanged. Sources: [`gap_rule.md`](gap_rule.md),
   [`data_note_d2.md`](data_note_d2.md); the urban split was computed for this document.
2. **Mecklenburg proximity file.** The D2 data note says "The dashboard additionally uses grocery-proximity data". **That is wrong.**
   `Proximity to a Grocery Store.csv` is downloaded and checksum-verified but read by no script, and the dashboard does not use it
   ([`../README.md`](../README.md), Data). The dashboard reads only the project's own tables in Supabase (`app/streamlit_app.py`).

## Future work

| Item | Why | Caveat |
|---|---|---|
| Recalibrate probabilities | They ran about 40% high in the test years | Needs data not used for evaluation; 2022-2024 can no longer serve as a clean test of the result |
| Add USDA's official low-income / low-access layer | The site's 1-mile layer is our own measure | Different definition (supermarkets, population grid, urban/rural distances) and release timing |
| Score the Jan 1, 2026 cohort | The site shows 2024, whose 12 months have passed | Plan written and dropped for this submission: [`plans/site_2026_cohort.md`](plans/site_2026_cohort.md) |
| Refit on 2012-2024 | Use the most recent exits | Leaves no untouched years to evaluate it; wait for 2025+ outcomes |
| Block-group household estimates | The simulator spreads tract households evenly by area | Block-group ACS values have larger margins of error |
| Store-level business data | Sales, rent, leases and ownership plans likely drive exits and none is in the data | Mostly private; would change who can reproduce the work |
