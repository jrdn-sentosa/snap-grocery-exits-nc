"""Build the Postman collection and environment from the fixed examples, so request bodies and expected values cannot drift.

    uv run python src/tests/build_postman.py           # rewrite tests/postman/grocery-watch-api.*.json
    uv run python src/tests/build_postman.py --check   # exit 1 if the committed files differ from what would be built

Source of every request body and expected value: docs/model_examples_d4.json (written by src/model/09_final_refit.py).
The collection started as Nick Daniels's export: its id, request names and saved example responses are kept where the saved
request still matches (GET /health, GET /model-info, and the "year too late" 422). They are read back from the existing
collection file, so a rebuild preserves them. Do not edit the two JSON files by hand; change this script and rebuild.
"""

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EXAMPLES = ROOT / "docs" / "model_examples_d4.json"
OUT = ROOT / "tests" / "postman"
COLLECTION = OUT / "grocery-watch-api.postman_collection.json"
ENVIRONMENT = OUT / "grocery-watch-api.postman_environment.json"

BASE_URL = "https://jrdn-sentosa--snap-grocery-exits-api.us-east.modal.run"
SKLEARN_VERSION = "1.9.1"
TIER_CUTOFFS = {"low": 0.021, "high": 0.084}
# The "year too late" request sends 2027, not the examples file's 2025: 2025 and 2026 become valid years if the API is extended to
# the 2026 cohort (docs/plans/site_2026_cohort.md), while 2027 stays invalid.
YEAR_TOO_LATE_ID, YEAR_TOO_LATE = "bad2", 2027


def js(value) -> str:
    return json.dumps(value, ensure_ascii=False)


def test_event(lines: list[str]) -> list[dict]:
    return [{"listen": "test", "script": {"type": "text/javascript", "exec": lines}}]


def status_test(code: int) -> list[str]:
    return [f'pm.test("status is {code}", function () {{', f"    pm.response.to.have.status({code});", "});"]


def get_item(name: str, path: str, tests: list[str], saved: list) -> dict:
    url = {"raw": "{{base_url}}/" + path, "host": ["{{base_url}}"], "path": [path]}
    return {"name": name, "event": test_event(tests), "request": {"method": "GET", "header": [], "url": url}, "response": saved}


def post_request(body: list[dict]) -> dict:
    return {
        "method": "POST",
        "header": [{"key": "Content-Type", "value": "application/json"}],
        "body": {"mode": "raw", "raw": json.dumps(body, indent=2), "options": {"raw": {"language": "json"}}},
        "url": {"raw": "{{base_url}}/predict", "host": ["{{base_url}}"], "path": ["predict"]},
    }


def health_item(saved: list) -> dict:
    tests = status_test(200) + [
        'pm.test("self_check_passed is true", function () {',
        "    pm.expect(pm.response.json().self_check_passed).to.equal(true);",
        "});",
    ]
    return get_item("health", "health", tests, saved)


def model_info_item(saved: list) -> dict:
    tests = status_test(200) + [
        f'pm.test("metadata.sklearn_version is {SKLEARN_VERSION}", function () {{',
        f"    pm.expect(pm.response.json().metadata.sklearn_version).to.equal({js(SKLEARN_VERSION)});",
        "});",
        f'pm.test("tier cutoffs are {TIER_CUTOFFS["low"]} and {TIER_CUTOFFS["high"]}", function () {{',
        "    const cutoffs = pm.response.json().metadata.tier_cutoffs;",
        f"    pm.expect(cutoffs.low).to.equal({TIER_CUTOFFS['low']});",
        f"    pm.expect(cutoffs.high).to.equal({TIER_CUTOFFS['high']});",
        "});",
    ]
    return get_item("model-info", "model-info", tests, saved)


def valid_item(examples: list[dict]) -> dict:
    body = [{"year": e["cohort_year"], **e["inputs"], **e["context"]} for e in examples]
    expected = [{"id": e["id"], "probability": e["expected"]["probability"], "tier": e["expected"]["tier"]} for e in examples]
    n = len(expected)
    tests = [f"const expected = {json.dumps(expected, indent=4)};", ""] + status_test(200) + [
        f'pm.test("returns {n} predictions", function () {{',
        f"    pm.expect(pm.response.json().predictions).to.be.an(\"array\").with.lengthOf({n});",
        "});",
        "",
        "expected.forEach(function (want, i) {",
        '    pm.test(want.id + ": probability equals expected to 6 decimals", function () {',
        "        const got = pm.response.json().predictions[i];",
        "        pm.expect(got.probability.toFixed(6)).to.equal(want.probability.toFixed(6));",
        "    });",
        '    pm.test(want.id + ": tier is " + want.tier, function () {',
        "        pm.expect(pm.response.json().predictions[i].tier).to.equal(want.tier);",
        "    });",
        '    if (want.tier === "low") {',
        '        pm.test(want.id + ": low tier has an empty reasons list", function () {',
        '            pm.expect(pm.response.json().predictions[i].reasons).to.be.an("array").that.is.empty;',
        "        });",
        "    }",
        "});",
    ]
    # the same rule for whatever the API itself calls low, in case a tier differs from the expected one
    tests += [
        "",
        'pm.test("every low-tier result has an empty reasons list", function () {',
        "    pm.response.json().predictions.filter(p => p.tier === \"low\").forEach(function (p) {",
        '        pm.expect(p.reasons, "row " + p.row).to.be.an("array").that.is.empty;',
        "    });",
        "});",
    ]
    return {"name": "predict-good", "event": test_event(tests), "request": post_request(body), "response": []}


def invalid_item(example: dict, saved: list) -> dict:
    payload = dict(example["payload"])
    if example["id"] == YEAR_TOO_LATE_ID:
        payload["year"] = YEAR_TOO_LATE
    field = example["expected_error"]["loc"][-1]
    tests = status_test(422) + [
        'pm.test("status is not 500", function () {',
        "    pm.expect(pm.response.code).to.not.equal(500);",
        "});",
        f'pm.test("detail[].loc names {field}", function () {{',
        "    const detail = pm.response.json().detail;",
        '    pm.expect(detail).to.be.an("array").that.is.not.empty;',
        "    const named = detail.flatMap(d => d.loc);",
        f"    pm.expect(named).to.include({js(field)});",
        "});",
    ]
    name = f"predict-bad {example['id']}: {example['description']}"
    request = post_request([payload])
    # keep a saved response only if it was recorded for this exact body
    kept = []
    for r in saved:
        original = r.get("originalRequest", {}).get("body", {}).get("raw")
        if original and json.loads(original) == [payload]:
            kept.append({**r, "name": name, "originalRequest": request})
    return {"name": name, "event": test_event(tests), "request": request, "response": kept}


def build() -> tuple[str, str]:
    examples = json.loads(EXAMPLES.read_text(encoding="utf-8"))
    old = json.loads(COLLECTION.read_text(encoding="utf-8"))
    saved = {item["name"]: item.get("response", []) for item in old["item"]}
    all_saved = [r for responses in saved.values() for r in responses]

    items = [health_item(saved.get("health", [])), model_info_item(saved.get("model-info", [])), valid_item(examples["examples"])]
    items += [invalid_item(e, all_saved) for e in examples["invalid_examples"]]
    info = {
        **old["info"],
        "name": "Grocery Watch API",
        "description": "Tests for the SNAP grocery exit risk API. Built by src/tests/build_postman.py from docs/model_examples_d4.json; "
                       "do not edit by hand. Collection started by Nick Daniels.",
    }
    collection = {"info": info, "item": items}

    env = json.loads(ENVIRONMENT.read_text(encoding="utf-8"))
    environment = {
        "id": env["id"],
        "name": "grocery-watch-api",
        "values": [{"key": "base_url", "value": BASE_URL, "type": "default", "enabled": True}],
        "_postman_variable_scope": "environment",
    }
    return tuple(json.dumps(x, indent=2, ensure_ascii=False) + "\n" for x in (collection, environment))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="compare with the committed files instead of writing them")
    args = ap.parse_args()
    outputs = dict(zip((COLLECTION, ENVIRONMENT), build()))
    if args.check:
        stale = [p.name for p, text in outputs.items() if p.read_text(encoding="utf-8") != text]
        if stale:
            sys.exit(f"out of date: {', '.join(stale)}; run src/tests/build_postman.py")
        print("Postman files match docs/model_examples_d4.json")
        return
    for path, text in outputs.items():
        path.write_text(text, encoding="utf-8", newline="\n")
        print(f"wrote {path.relative_to(ROOT)}")
    print(f"{len(json.loads(outputs[COLLECTION])['item'])} requests")


if __name__ == "__main__":
    main()
