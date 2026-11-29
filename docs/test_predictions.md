# Saved test predictions

[`test_predictions.parquet`](test_predictions.parquet) (314,465 bytes) is the predictions file written by the **single logged run** of
`src/model/12_test_evaluation.py` on 2026-11-28 ([`test_reservation_log.md`](test_reservation_log.md);
[`test_results.md`](test_results.md)). It is a byte-for-byte copy of `data/processed/test_predictions.parquet`, published afterwards so
that others can check the results. Nothing was scored again.

SHA-256: `5b8e46d3d516a9e8ea218b306a42961e5621be1e97e70e6644f0289637f8ed87`

The hash was taken when the file was published, not during the run. `13_test_figures.py` checks that the file reproduces the published
counts, PR-AUC and Brier scores.

**Test-period data.** These are 2022-2024 outcomes. The test set has been used; do not choose or tune a model with this file and then
report it on these years.

One row per store-year (6,445 rows, cohorts 2022-2024):

| Column | Meaning |
|---|---|
| `record_id`, `year` | USDA Record ID and cohort year (the store was authorized on Jan 1) |
| `county`, `store_type` | County and USDA store type |
| `chain_size` | NC SNAP retailers with the same name on Jan 1 (1 = independent) |
| `exit_12m` | 1 if the store exited during the year |
| `exit_12m_strict` | Same; missing for batch-end exits |
| `exit_is_batch` | For exits, whether the end was part of a batch; missing for non-exits |
| `impact_dist_nearest_other_grocery_mi` | For exits, straight-line miles to the nearest other SNAP grocery at exit |
| `bias_pct_*` | Census tract race and ethnicity shares (ACS), used only for group error checks; never a model input |
| `p_model`, `tier` | Frozen model's probability of `exit_12m` and its risk tier |
| `p_baseline_exit_12m`, `p_baseline_exit_12m_strict` | Store-type historical rate (2012-2021) for each label |

The top-50 flags are not stored; `13_test_figures.py` re-derives them with the evaluation's own functions and seed. How to run it:
[README, Test evaluation](../README.md#test-evaluation-one-time).
