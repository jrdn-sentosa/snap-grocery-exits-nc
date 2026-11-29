/** Fixed facts about what the site shows. The score date is the Jan 1, 2024 cohort (public/data/meta.json agrees; checked by src/site/02_check_export.py). */
export const SCORE_YEAR = 2024;
export const SCORE_DATE_LABEL = "Scored Jan 1, 2024";

/** Shown wherever a model probability appears (2022-2024 test: mean predicted 3.70% vs 2.65% observed). Nothing is recalibrated. */
export const CALIBRATION_NOTE =
  "In 2022–2024 the model’s probabilities ran about 40% higher than observed exit rates; use them to compare stores, not as exact odds.";

/** Shown wherever the 1-mile coverage measure appears: the layer legend, the close/add results and How it works. */
export const COVERAGE_NOTE = "Coverage includes South Carolina stores near the state line; model inputs and receipt distances use North Carolina stores only.";

/**
 * USDA stocking standards (May 2026 final rule): compliance was due Nov 4, 2026 until USDA's 90-day extension of Nov 13, 2026.
 * Shown in the notice band and on How it works.
 */
export const STOCKING_NOTE =
  "USDA’s new SNAP stocking standards (7 varieties in each of 4 staple food groups) must be met by Feb 11, 2027, after a 90-day extension announced Nov 13, 2026.";
export const STOCKING_NOTICE_URL = "https://content.govdelivery.com/attachments/USFNS/2026/11/13/file_attachments/3857083/Retailer%20Notice_90%20Day%20Compliance%20Extension_508.pdf";

/** Shown next to the outreach list, next to the CSV button, on the printed list, and in every CSV row. */
export const SUPPORT_NOTE =
  "These scores reflect patterns by store type, size and chain status across North Carolina. They say nothing about how any store is run. Use them to offer support, not to judge a business.";
