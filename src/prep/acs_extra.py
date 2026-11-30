"""ACS vintages added after model-v1 (sidecar manifests written by 00b_download_acs_2023.py), merged with data/raw/acs/manifest.json.

manifest.json is the file the model-v1 data were built from and is never rewritten. Code that must see the newer vintage (the 2025/2026
website cohorts) reads `all_vintages()` instead; code paths for cohorts <= 2024 keep reading manifest.json alone, and the newer vintage
cannot change them anyway: its release date (2024-12-12) is after Jan 1 2024.
"""

import json

from common import RAW

ACS_DIR = RAW / "acs"


def all_vintages() -> dict:
    """{label: entry} from manifest.json plus every manifest_YYYY.json sidecar; a label present in both is an error."""
    out = dict(json.loads((ACS_DIR / "manifest.json").read_text(encoding="utf-8"))["vintages"])
    for side in sorted(ACS_DIR.glob("manifest_*.json")):
        for k, v in json.loads(side.read_text(encoding="utf-8"))["vintages"].items():
            if k in out:
                raise ValueError(f"{side.name}: vintage {k} is already in manifest.json")
            out[k] = v
    return out
