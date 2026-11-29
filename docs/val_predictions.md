# Saved validation predictions

[`val_predictions.parquet`](val_predictions.parquet) (604,577 bytes) is a byte-for-byte copy of
`data/processed/val_predictions.parquet`, written by `src/model/01_evaluate.py`: the validation results in
[`model_results.md`](model_results.md). It is published so that others can check those results and redraw the figures.

SHA-256: `fba6b922e2e89437f836802317e1480aaf8ce8fe5d009d5d82bc2f6d5c9e33d7`

The hash was taken when the file was published. The file reproduces the validation PR-AUC of all three models in
[`model_results.csv`](model_results.csv), for both labels.

**These are not predictions of the final model.** Here the models are fit on 2012-2018 and scored on 2019-2021. The frozen model in
the [model bundle](model_bundle.md) was refit on 2012-2021 afterwards.

One row per store-year and label (12,622 rows: 6,348 for `exit_12m`, 6,274 for `exit_12m_strict`; cohorts 2019-2021):

| Column | Meaning |
|---|---|
| `label_name`, `y` | Which label the row is for, and its value (1 = exit) |
| `record_id`, `year` | USDA Record ID and cohort year (the store was authorized on Jan 1) |
| `county`, `store_type`, `ruca_group` | County, USDA store type and rural-urban group |
| `median_hh_income` | Percentile rank (0-1) of the census tract's median household income within the year, not dollars |
| `store_age_years` | Years since authorization, as of Jan 1 |
| `exit_is_batch` | For exits, whether the end was part of a batch; missing for non-exits |
| `impact_dist_nearest_other_grocery_mi` | For exits, straight-line miles to the nearest other SNAP grocery at exit |
| `bias_pct_*` | Census tract race and ethnicity shares (ACS), used only for group error checks; never a model input |
| `p_baseline`, `p_logreg`, `p_hgb` | Probabilities from the store-type historical rate, logistic regression and gradient-boosted trees |
