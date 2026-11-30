/** Fixed facts about what the site shows: the Jan 1, 2026 cohort (public/data/meta.json agrees; checked by src/site/02_check_export.py). */
export const SCORE_YEAR = 2026;
export const PRIOR_YEAR = SCORE_YEAR - 1;
export const SCORE_DATE = `Jan 1, ${SCORE_YEAR}`;
export const SCORE_DATE_LABEL = `Forecast · ${SCORE_DATE}`;
/** ACS 5-year vintage behind the tract figures (meta.acs.vintage; the latest released before the score date). */
export const ACS_YEARS = "2019–2023";

/** The score year's outcomes have not happened yet: shown site-wide, on every receipt and in the CSV. */
export const FORECAST_NOTE = `Predictions for ${SCORE_YEAR} (stores open on ${SCORE_DATE}). Outcomes not yet known.`;
/** The USDA store list ends Dec 31, 2025 and October 2025 is thin (see docs/plans/site_2026_cohort.md, pre-check B). */
export const DATA_CAVEAT =
  "USDA’s store list is current to Dec 31, 2025: stores that closed or left SNAP since then may still appear, and records for October 2025 are unusually thin, so some late-2025 closures may be missing.";

/** Shown wherever a model probability appears (2022-2024 test: mean predicted 3.70% vs 2.65% observed). Nothing is recalibrated. */
export const CALIBRATION_NOTE =
  "In 2022–2024 the model’s probabilities ran about 40% higher than observed exit rates; use them to compare stores, not as exact odds.";

/** Shown wherever the 1-mile coverage measure appears: the layer legend, the close/add results and How it works. */
export const COVERAGE_NOTE = "Coverage includes South Carolina stores near the state line; model inputs and receipt distances use North Carolina stores only.";

/**
 * USDA stocking standards (May 2026 final rule): compliance was due Nov 4, 2026 until USDA's 90-day extension of Nov 13, 2026, to Feb 11, 2027,
 * which is after the 12 months the 2026 predictions cover. Shown in the notice band and on How it works.
 */
export const STOCKING_NOTE =
  `USDA’s new SNAP stocking standards (7 varieties in each of 4 staple food groups) must be met by Feb 11, 2027, after a 90-day extension announced Nov 13, 2026. That is after the ${SCORE_YEAR} window, the latest year scored.`;
export const STOCKING_NOTICE_URL = "https://content.govdelivery.com/attachments/USFNS/2026/11/13/file_attachments/3857083/Retailer%20Notice_90%20Day%20Compliance%20Extension_508.pdf";

/** Shown next to the outreach list, next to the CSV button, on the printed list, and in every CSV row. */
export const SUPPORT_NOTE =
  "These scores reflect patterns by store type, size and chain status across North Carolina. They say nothing about how any store is run. Use them to offer support, not to judge a business.";
