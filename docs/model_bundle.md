# Model bundle: the frozen model

The final model of this project: **gradient-boosted trees, refit on cohorts 2012-2021** (21,330 store-years, 857 exits; label
`exit_12m`), frozen, and evaluated once on 2022-2024 ([`test_results.md`](test_results.md)). It is the model behind the
[prediction API](../README.md#prediction-api). **It is not committed to this repository** (`models/` is gitignored); download the two
files from the GitHub Release [`model-v1`](https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/tag/model-v1).

## Download

From the repository root. This **replaces** any `models/pipeline.joblib` and `models/metadata.json` already there, such as a bundle you
built yourself.

```bash
curl -fL --create-dirs -o models/pipeline.joblib https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/download/model-v1/pipeline.joblib
curl -fL --create-dirs -o models/metadata.json https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/download/model-v1/metadata.json
```

In Windows PowerShell, type `curl.exe` instead of `curl`. Downloading in a browser from the release page also works: put both files in
`models/`. Then verify them before doing anything else.

## Files and checksums

| File | Bytes | SHA-256 |
|---|---|---|
| `pipeline.joblib` | 956,585 | `c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983` |
| `metadata.json` | 2,457 | `e8778858fd2d1aeb15b0a260b252db3577c19bf062d5e98e6a509a46d4fc9bb9` |

The `pipeline.joblib` hash was fixed in [`test_evaluation_plan.md`](test_evaluation_plan.md) before the test run.

### model-v1.1 (served by the API since 2026-11-30)

model-v1.1 is model-v1 with income reference distributions added for the 2025 and 2026 cohorts, so the API can score the Jan 1, 2026 forecast.
- The trees model and every 2012-2024 output are identical to model-v1 ([`bundle_v1_1.md`](bundle_v1_1.md)).
- It goes in `models/v1.1/`.
- Download the two files from the GitHub Release [`model-v1.1`](https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/tag/model-v1.1),
  or build it with `src/prep/00b_download_acs_2023.py`, `src/prep/05e_cohort_features.py` and `src/model/10_bundle_v1_1.py` (Reproduce,
  in the README). Either way, compare the hashes below before loading.
- model-v1 above is unchanged.

```bash
curl -fL --create-dirs -o models/v1.1/pipeline.joblib https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/download/model-v1.1/pipeline.joblib
curl -fL --create-dirs -o models/v1.1/metadata.json https://github.com/jrdn-sentosa/snap-grocery-exits-nc/releases/download/model-v1.1/metadata.json
sha256sum models/v1.1/pipeline.joblib models/v1.1/metadata.json         # PowerShell: Get-FileHash models\v1.1\pipeline.joblib, models\v1.1\metadata.json -Algorithm SHA256
```

In Windows PowerShell, type `curl.exe` instead of `curl`. This replaces any `models/v1.1/` files already there, such as a bundle you built.

| File | Bytes | SHA-256 |
|---|---|---|
| `v1.1/pipeline.joblib` | 993,738 | `496ba8e301c7649873576eff31fac4c41cfff5521615ea3ffa6f47f62cab1d15` |
| `v1.1/metadata.json` | 3,018 | `69407daef79db38c547f115c10f26cd1001a70e395cdf8f5d4fcc12b7d5d302d` |

A rebuilt `v1.1/pipeline.joblib` records a new `v1_1_created` time, so its hash will differ; its identity proof (`10_bundle_v1_1.py`) still
has to pass.

## Verify before loading

> **A joblib file is a Python pickle: loading it can run any code inside it. Compare the SHA-256 with the table above before you load
> it, start the API with it or deploy it. If it differs, do not load it.** Take the expected hash from this repository, not from
> wherever you got the file. The API and `serving.Bundle` do not check the hash for you.

```bash
sha256sum models/pipeline.joblib models/metadata.json                    # Git Bash / Linux; macOS: shasum -a 256
```

```powershell
Get-FileHash models\pipeline.joblib, models\metadata.json -Algorithm SHA256
```

## Environment

**Pin `scikit-learn==1.9.1`.** The pickle and the explanation code depend on scikit-learn internals, so do not serve it with another
version, even if it loads. It was built with Python 3.13.5, numpy 2.5.4, pandas 3.1.0, scipy 1.18.1 and joblib 1.6.0; `uv sync` installs
these from `uv.lock`. Unpickling also needs [`src/model/store_prep.py`](../src/model/store_prep.py) importable.

## Load it

With both files in `models/`, save this as a script and run it from the repository root with `uv run python <script>`. It checks the hash first, loads the
bundle and runs the self-check on the nine fixed examples:

```python
import hashlib, sys
from pathlib import Path

EXPECTED = "c2a7ba53cdc8caa8cdf78007ed973c7b88db7f3e66689dd0e073ff1467185983"
if hashlib.sha256(Path("models/pipeline.joblib").read_bytes()).hexdigest() != EXPECTED:
    sys.exit("SHA-256 mismatch: do not load this file")

sys.path.insert(0, "src/model")     # store_prep, serving, explain, impact
from serving import Bundle

bundle = Bundle()                   # loads models/pipeline.joblib
ok, problems = bundle.self_check()
print(ok, problems)                 # expected: True []
```

`bundle.score(rows)` takes raw store-year rows (`year`, the 20 inputs and `dist_other_grocery_jan1_mi`) and returns probability, tier,
impact, priority and reasons. Inputs, units and outputs: [`model_spec_d4.md`](model_spec_d4.md). To serve it, see
[Prediction API](../README.md#prediction-api).

## What is inside

`pipeline.joblib` is one dictionary: `pipeline` (a fitted sklearn Pipeline, `StoreFeaturePrep` then `HistGradientBoostingClassifier`),
`metadata` (the content of `metadata.json`: versions, features, settings, training years, tier cutoffs 0.021 and 0.084),
`reference_contributions` (centers the explanations), `impact_reference` (for the access-impact score) and `examples` (nine fixed
validation-era store-years with expected outputs, as in [`model_examples_d4.json`](model_examples_d4.json)).
`metadata.json` is a readable copy; loading uses only `pipeline.joblib`.

## Limits

- Probabilities ran about 40% above the exit rates observed in 2022-2024. Use them to compare stores, not as exact odds.
- See [`test_results.md`](test_results.md) for the error and group checks before using the scores.
- A bundle you rebuild with `09_final_refit.py` records a new creation time, so its hash will differ from the one above.
