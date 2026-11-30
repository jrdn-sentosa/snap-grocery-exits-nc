"""Prediction API for the frozen D4 model (FastAPI), built on src/model/serving.py.

The contract is docs/model_spec_d4.md (sections 2, 8, 9, 10, 11). Nothing about scoring is implemented here: every number comes from
`serving.Bundle.score`, which runs the saved Pipeline (store_prep.StoreFeaturePrep -> frozen HistGradientBoostingClassifier),
explain.py and impact.py.

Startup: load models/pipeline.joblib and run `Bundle.self_check()`. Until it passes, POST /predict answers 503; GET /health reports the result
and the failure messages.

Run locally, from the repository root (FastAPI is in the `api` dependency group of pyproject.toml):
    uv run --group api fastapi dev app/api.py      # http://127.0.0.1:8000/docs
Deployed on Modal by app/modal_api.py.

Request: POST /predict takes a JSON array of 1-1000 store-year records. Each record has every key in store_prep.FIELD_RULES
(`year` = cohort year, the 20 model inputs with median_hh_income in dollars, and dist_other_grocery_jan1_mi for the impact score);
`null` only where the rule allows it. The Pydantic model is generated from FIELD_RULES, so invalid input gets a 422 naming the field.
"""

import os
import sys
from pathlib import Path
from typing import Annotated, Any, Literal

import pandas as pd
from annotated_types import Len
from fastapi import Body, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, ConfigDict, Field, create_model

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src" / "model"))  # store_prep (the pickle imports it by that name), serving, explain, impact
import serving  # noqa: E402
from store_prep import FIELD_RULES  # noqa: E402

# models/v1.1 (model-v1.1, cohorts 2012-2026) when it exists locally; in the Modal image the bundle sits at /root/models (app/modal_api.py).
_V11 = ROOT / "models" / "v1.1"
MODEL_DIR = Path(os.environ.get("MODEL_DIR", _V11 if (_V11 / serving.BUNDLE_FILE).exists() else ROOT / "models"))
MAX_RECORDS = 1000

# Limits the app must state (docs/model_spec_d4.md, section 10), verbatim.
LIMITS = [
    "Estimates a store's chance of losing SNAP authorization within 12 months of Jan 1, with ownership changes not counted as exits and "
    "administrative batch ends counted as exits (exit_12m). It does not say a store will close.",
    "Tested once on cohorts 2022-2024 (6,445 store-years, 171 exits): PR-AUC 0.102 vs 0.075 for the store type's historical rate "
    "(difference +0.027, 95% CI +0.015 to +0.051); without batch-end exits (exit_12m_strict) 0.081 vs 0.055 (+0.025, 95% CI +0.016 "
    "to +0.048). The advantage is modest. Say 'higher risk', not 'will exit'.",
    "Tiers stayed in order on 2022-2024: observed exit rate low 0.3% (10/3,119), medium 3.1% (81/2,606), high 11.1% (80/720). The "
    "top 50 per year caught 25 exits in 150 flags, against about 17 for a random pick of small grocery stores (the baseline's 7 is "
    "one random tie-break among stores of the same type, so it understates the baseline).",
    "In 2022-2024 the probabilities ran about 40% higher than observed exit rates (mean predicted 3.70% vs 2.65% observed): use "
    "them to compare stores, not as exact odds. No recalibration is applied; it is future work.",
    "Access: the top 50 per year caught only 1 of the 27 exits that left no other SNAP grocery within 1.00 mile.",
    "Fairness (2022-2024, top 50 per year): among stores that did not exit, 4.7% (34/726) in majority-Black tracts were flagged vs "
    "1.4% (55/3,974) in majority-White tracts; precision 19.0% (8/42) vs 15.4% (10/65).",
    "Small independent grocery stores (no other NC SNAP retailer with the same name) were 9.9% of store-years and 42.7% of exits "
    "but 94% of flags (141/150); 20.9% (118/565) of those that did not exit were flagged. All 150 flags were small grocery stores. "
    "Full results: docs/test_results.md.",
    "Cohorts 2025 and 2026 (model-v1.1: the same trees model with income references for those years) are forecasts: their outcomes are "
    "not yet known, they are not part of the 2022-2024 test, and the USDA store list behind them is current to Dec 31, 2025 (October 2025 "
    "records are unusually thin, so some late-2025 closures may be missing).",
]

# ---------------------------------------------------------------- startup: load the bundle and run the self-check
BUNDLE: serving.Bundle | None = None
SELF_CHECK_OK = False
PROBLEMS: list[str] = []
try:
    BUNDLE = serving.Bundle(MODEL_DIR)
    SELF_CHECK_OK, PROBLEMS = BUNDLE.self_check()
except Exception as exc:  # a bundle that cannot load is a failed check: the app still starts and answers 503
    PROBLEMS = [f"could not load {MODEL_DIR / serving.BUNDLE_FILE}: {type(exc).__name__}: {exc}"]


# ---------------------------------------------------------------- request model, generated from store_prep.FIELD_RULES
def _store_types() -> tuple[str, ...]:
    """The categories the fitted transformer accepts (it rejects anything else)."""
    if BUNDLE is not None:
        return tuple(BUNDLE.pipeline.named_steps["prep"].store_type_categories_)
    return ("Large Grocery Store", "Medium Grocery Store", "Small Grocery Store", "Super Store", "Supermarket")


def _field_type(name: str, rule: dict) -> Any:
    kind = rule["kind"]
    if kind == "category":
        t = Literal[_store_types()]
    elif kind == "int":
        t = Annotated[int, Field(ge=rule.get("min"), le=rule.get("max"))]
    elif kind == "binary":
        t = Annotated[int, Field(ge=0, le=1, description="0 or 1")]
    elif kind == "share":
        t = Annotated[float, Field(ge=0, le=1, allow_inf_nan=False, description="share from 0 to 1")]
    elif kind == "float":
        t = Annotated[float, Field(ge=rule.get("min"), le=rule.get("max"), allow_inf_nan=False)]
    else:
        raise ValueError(f"FIELD_RULES[{name!r}]: unknown kind {kind!r}")
    return t | None if rule["nullable"] else t


# Every key is required (`...`); nullable fields accept null but must still be present. Unknown keys are rejected.
StoreYearRecord = create_model(
    "StoreYearRecord",
    __config__=ConfigDict(extra="forbid"),
    **{name: (_field_type(name, rule), ...) for name, rule in FIELD_RULES.items()},
)


class Reason(BaseModel):
    feature: str
    text: str
    effect: float


class ScoredRow(BaseModel):
    row: int
    raw_score: float
    probability: float
    tier: str
    impact: float
    priority: float
    reasons: list[Reason]


class PredictResponse(BaseModel):
    predictions: list[ScoredRow]


def _example_request() -> list[dict]:
    """ex1 from the bundle's fixed examples (the same content as docs/model_examples_d4.json), as a one-record request."""
    if BUNDLE is None:
        return []
    ex = next(e for e in BUNDLE.examples if e["id"] == "ex1")
    return [{"year": ex["cohort_year"], **ex["inputs"], **ex["context"]}]


# ---------------------------------------------------------------- app
app = FastAPI(
    title="SNAP grocery store exit risk (North Carolina), D4",
    version=(f"{BUNDLE.meta.get('bundle_version', 'model-v1')} ({BUNDLE.meta.get('created', 'unknown')})" if BUNDLE else "unavailable"),
    description=(
        "Risk that a SNAP-authorized NC grocery store loses authorization within 12 months of Jan 1 (`exit_12m`), with a risk tier, "
        "an access-impact score, priority = risk x impact, and the top reasons (medium and high tier only). Frozen D4 gradient-boosted "
        "trees refit on cohorts 2012-2021; contract in docs/model_spec_d4.md. Cohort years 2012-2026 (model-v1.1, docs/bundle_v1_1.md)."
        "\n\n**Limits:**\n\n" + "\n".join(f"- {s}" for s in LIMITS)
    ),
)


# CORS: a browser front end may call the API from the local dev server or from our Vercel site. The Vercel origin comes from the
# FRONTEND_ORIGIN environment variable; the default is an inert placeholder (a reserved .invalid host), so nothing real is allowed
# until it is set. Only GET and POST are allowed, and no credentials (the API has no cookies or auth).
FRONTEND_ORIGIN = os.environ.get("FRONTEND_ORIGIN", "https://placeholder.invalid").rstrip("/")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:3000", FRONTEND_ORIGIN], allow_methods=["GET", "POST"],
                   allow_headers=["Content-Type"], allow_credentials=False)


def _require_model() -> serving.Bundle:
    if BUNDLE is None or not SELF_CHECK_OK:
        raise HTTPException(status_code=503, detail={"error": "model unavailable: startup self-check has not passed", "problems": PROBLEMS})
    return BUNDLE


@app.get("/")
def root():
    return {"docs": "/docs", "health": "/health", "model_info": "/model-info", "predict": "POST /predict"}


@app.get("/health")
def health():
    """Startup self-check result (serving.Bundle.self_check). Scoring answers 503 while `self_check_passed` is false."""
    return {"status": "ok" if SELF_CHECK_OK else "unavailable", "self_check_passed": SELF_CHECK_OK, "problems": PROBLEMS}


@app.get("/model-info")
def model_info():
    """Bundle metadata (versions, tier cutoffs, training years, features, ...) and the limits of the model."""
    if BUNDLE is None:
        raise HTTPException(status_code=503, detail={"error": "model bundle not loaded", "problems": PROBLEMS})
    return {"metadata": BUNDLE.meta, "self_check_passed": SELF_CHECK_OK, "limits": LIMITS}


@app.post("/predict", response_model=PredictResponse)
def predict(records: Annotated[list[StoreYearRecord], Len(1, MAX_RECORDS),  # type: ignore[valid-type]
                               Body(examples=[_example_request()])]):
    bundle = _require_model()
    X = pd.DataFrame([r.model_dump() for r in records])
    for c in X.columns:  # JSON null -> NaN; the Pipeline and impact score treat missing values as in training
        if c != "store_type":
            X[c] = pd.to_numeric(X[c]).astype(int if c == "year" else float)
    try:
        out = bundle.score(X)
    except ValueError as e:  # defence in depth (spec section 11): the transformer's ValueError is a client error, not a 500
        raise HTTPException(status_code=422, detail=[{"loc": ["body"], "msg": str(e), "type": "value_error"}])
    rows = []
    for i, r in enumerate(out.itertuples(index=False)):
        rows.append({"row": i, "raw_score": float(r.raw_score), "probability": float(r.probability), "tier": str(r.tier),
                     "impact": float(r.impact), "priority": float(r.priority),
                     "reasons": [{"feature": str(x["feature"]), "text": str(x["text"]), "effect": float(x["effect"])} for x in r.reasons]})
    return {"predictions": rows}
