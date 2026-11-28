# D6 test evaluation plan (2022-2024), written before any test outcome is read

Written 2026-11-28 and committed before `src/model/12_test_evaluation.py` opens an outcome column of
`data/processed/store_year_test.parquet`. The test years are evaluated **once**.

**Nothing will change after the results are seen.** No model, setting, feature, label rule, tier cutoff, flag size, group definition,
metric or website text will be changed, re-fit, re-tuned, re-selected or recalibrated because of what the test shows. Whatever the
result is, it is the reported result.

## 1. What is frozen

| Item | Value |
|---|---|
| Final model | `models/pipeline.joblib` (`StoreFeaturePrep` -> `HistGradientBoostingClassifier`), SHA-256 `c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983` |
| Trained on | cohorts 2012-2021, `exit_12m`: 21,330 store-years, 857 exits |
| Settings | learning rate 0.1, `max_leaf_nodes` 2, `min_samples_leaf` 100, l2 0, 300 iterations, seed 2026; `unemployment_rate` median-imputed; no calibration |
| Tier cutoffs | low < 0.021 <= medium < 0.084 <= high |
| Labels | ownership-change rule revision 3 (tag `labels-v3`; later commits to the label scripts change log and docstring text only) |
| Test file | `data/processed/store_year_test.parquet`, SHA-256 `6d816dce4b33e38593864499f28f2b8b658f8a231265956c7cba844855c7dba8` |
| Train/validation file | `data/processed/store_year_trainval.parquet`, SHA-256 `1b4ce96e100faaeb1f3fc6b299d96e87aab7a8006fa3ca1a106054a61ac846dd` |

The script stops before reading the test file if any hash differs or the bundle's startup self-check fails.

## 2. Rows, scores and labels

- **Rows:** every grocery store-year of cohorts 2022, 2023 and 2024. The model and the baseline are scored on identical rows.
- **Model score:** `pipeline.predict_proba` on the raw inputs (`year` and the 20 features). The same score is used for both labels.
  The model was trained on `exit_12m` only.
- **Baseline:** each store type's exit rate in the **2012-2021** rows of the train/validation file, for the label being scored (as in
  validation, where each label had its own baseline). A store type not seen there gets the overall rate.
- **Labels:** `exit_12m` (primary) and `exit_12m_strict` (batch-end exits are missing, so those rows are left out of every strict
  figure, including the ranking).

## 3. Main question and decision rule

Is the frozen model more accurate than the store-type historical rate? **Yes** only if the 95% bootstrap interval of
(model PR-AUC minus baseline PR-AUC) on `exit_12m`, pooled over 2022-2024, lies entirely above 0. If the interval includes 0, the
answer is "not shown"; if it lies entirely below 0, the answer is "no, the baseline was better". `exit_12m_strict` and every other
figure below are secondary.

## 4. Metrics (both labels, model and baseline, pooled 2022-2024)

- PR-AUC (average precision) with a 95% percentile interval from 1,000 bootstrap resamples of stores (`record_id`), seed 2026,
  so all years of one store stay together. The difference vs the baseline uses the same resamples; also the share of resamples in which
  the model is ahead. Resamples with no exit are skipped.
- ROC-AUC and Brier score.
- **Top 50 statewide per year:** precision, recall and exits caught (150 flags). **Mecklenburg top 10 per year:** precision, recall
  and exits caught (30 flags). Ties are broken at random with seed 2026 (`common_model.top_k_flags`). The baseline has only five
  distinct scores, so which stores of a tied type it flags is essentially random.
- **Calibration:** mean predicted vs observed exit rate (pooled and by year), calibration slope and intercept (logistic regression of
  the outcome on the logit of the prediction), and observed rate by predicted decile. The rule used on validation is reported
  (miscalibrated if predicted / observed is outside 0.8-1.25 or slope outside 0.7-1.3). Nothing is recalibrated. On
  `exit_12m_strict` the model's probabilities refer to a broader outcome than the one scored, so its Brier score and calibration are
  descriptive only. Slope and intercept are not reported for the baseline (five distinct values).
- **Tiers (model):** store-years, share, exits, observed exit rate, rate relative to the overall test rate and to the 2012-2018 base
  rate (4.22%), and share of all exits, pooled and by year.
- **By year (descriptive):** store-years, exits (and how many were batch exits), PR-AUC, top-50 and Mecklenburg top-10 catches,
  mean predicted and observed rate.
- **Batch vs non-batch exits:** exits caught in the top 50 (`exit_12m`).

## 5. Gap exits

A gap means the next SNAP grocery is more than 1.00 mile away, rounded to two decimals (`docs/gap_rule.md`), measured at the exit
(`impact_dist_nearest_other_grocery_mi`, used only for scoring). Reported: all gap exits in the test rows; how many the top 50 per
year and the Mecklenburg top 10 per year caught (model and baseline); and how many fall in each tier. Exits with no distance are
counted separately and are not counted as gaps.

## 6. Bias checks (with counts; both labels; flag = top 50 statewide per year; model and baseline)

- **(a) Majority-Black vs majority-White tracts.** A tract is majority Black (White) if `bias_pct_black_nh` (`bias_pct_white_nh`)
  is above 0.5. For each group: store-years, exits, non-exits, flags, exits caught, **false-positive rate** (flagged non-exits /
  non-exits) and **precision** (exits caught / flags). Other and missing groups are listed for completeness. `bias_*` columns define
  groups only and are never model inputs.
- **(b) Concentration of flags among small independent stores.** *Small independent* = store type `Small Grocery Store` **and**
  `chain_size` = 1 (no other SNAP retailer authorized in NC on Jan 1 shares its standardized name; a spelling variant of a chain name
  would count as independent). For the 2x2 of Small Grocery Store / other type by chain size 1 / 2 or more (missing listed
  separately): share of store-years, share of exits, share of flags, flags, exits caught, precision and false-positive rate. The same
  shares are reported for the model's high tier.

Groups are small. Counts are shown beside every rate, and no significance claim is made about group differences.

## 7. Running once

- The script is written and checked with `--dry-run`, which runs the same code on validation rows 2019-2021 and writes only to a
  temporary folder. Those numbers are in-sample for the refit model and are not results.
- The script is committed before the real run. The real run refuses to start if `docs/test_results.md` already exists, and it appends
  a dated entry to `docs/test_reservation_log.md` at the moment it reads the test file.
- If the real run stops on a programming error, only the fix needed to finish it is made, without changing any definition above, and
  the error and fix are recorded in the log.
- Outputs: `docs/test_results.md`, `docs/test_results.csv` (headline metrics) and `data/processed/test_predictions.parquet`
  (gitignored, for audit).

## 8. What was already known about the test period

Recorded in `docs/test_reservation_log.md`: one record's later history was seen on 2026-10-27 (Record ID 1429066, which implies
`exit_12m` = 0 for that store in 2022-2024); Jan-1 feature columns of the test rows were read to build income references and the
website's 2024 export. No label, rate or other outcome statistic for 2022-2024 has been computed, and none of those readings informed
the model, its settings or its cutoffs.
