# Postman tests for the Grocery Watch API

| File | What it is |
|---|---|
| `grocery-watch-api.postman_collection.json` | Collection (v2.1), 11 requests, each with `pm.test` assertions |
| `grocery-watch-api.postman_environment.json` | Environment: `base_url` = `https://jrdn-sentosa--snap-grocery-exits-api.us-east.modal.run` |

The collection was started by Nick Daniels. Both files are built by [`src/tests/build_postman.py`](../../src/tests/build_postman.py)
from [`docs/model_examples_d4.json`](../../docs/model_examples_d4.json), so request bodies and expected values cannot drift from the
model's fixed examples. Do not edit the JSON files or save changes back from the Postman app; edit the script and rebuild.

| Request | Asserts |
|---|---|
| `health` (GET /health) | 200; `self_check_passed` is true |
| `model-info` (GET /model-info) | 200; `metadata.sklearn_version` is `1.9.1`; tier cutoffs 0.021 and 0.084 |
| `predict-good` (POST /predict, all 9 valid examples in one array) | 200; 9 predictions; each probability equals the expected value to 6 decimals; each tier matches; low-tier results have empty `reasons` |
| `predict-bad bad1` to `bad8` (one invalid record each) | 422, never 500; `detail[].loc` names the expected field |

`bad2` ("cohort year after the reference range") sends year 2027, not the examples file's 2025.

## Run in the Postman app

1. **Import** (top left), then drag in both JSON files.
2. Pick **grocery-watch-api** in the environment selector (top right).
3. Open the **Grocery Watch API** collection, choose **Run**, then **Run Grocery Watch API**. All tests should pass.

To run one request, open it, press **Send** and look at the **Test Results** tab. The first request can take a while (about 7 s
or more) while the Modal container starts.

## Run with Newman

**Warning:** the command with the report options overwrites the committed report in `docs/postman/`
(`git checkout -- docs/postman` restores it).

Needs Node.js. From the repository root:

```bash
npx newman run tests/postman/grocery-watch-api.postman_collection.json \
  -e tests/postman/grocery-watch-api.postman_environment.json \
  --timeout-request 180000
```

In PowerShell, put the command on one line. Newman exits non-zero if any assertion fails.

To save the reports under `docs/postman/` (Git Bash):

```bash
npx newman run tests/postman/grocery-watch-api.postman_collection.json \
  -e tests/postman/grocery-watch-api.postman_environment.json \
  --timeout-request 180000 --color off -r cli,junit \
  --reporter-junit-export docs/postman/newman-report.xml | tee docs/postman/newman-report.txt
```

To test another server, add `--env-var base_url=http://127.0.0.1:8000`.

## Rebuild after the examples change

```bash
uv run python src/tests/build_postman.py           # rewrite both files
uv run python src/tests/build_postman.py --check   # fail if they are out of date
```
