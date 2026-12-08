# SNAPshot: Predicting Which SNAP Grocery Stores Will Lose Authorization in Charlotte–Mecklenburg

DTSC 3602 · Nick Daniels, Feyruz Habteab, Eric Ho, Vishnu Inuganti, Hailey McCall, Jordan Sentosa

## 1. Problem and domain rationale

SNAP (Supplemental Nutrition Assistance Program) works with grocery stores to help assist low income families and others when it comes to food insecurity. When a store loses authorization, meaning it can no longer accept SNAP benefits, those who rely on that store in that location will struggle with getting fresh food, particularly if the next closest authorized store is more than a mile away, paving the way for a food desert in an urban area.

Those who are low income and without a car are most affected by this. We train on statewide information across North Carolina, and then we focus on Mecklenburg County in particular in order to use what was learned statewide and apply it on a local level.

We proposed the following research question: Using only what is known on January 1, can we predict which SNAP-authorized grocery stores in North Carolina will lose authorization within 12 months better than the historical exit rate for their store type? Our intention was to build something that non profits, local government officials, and other relevant stakeholders could use in order to determine which stores are most likely to lose SNAP authorization and be able to get ahead of the curve before it’s too late. It’s also important because, by February 11, 2027, SNAP-authorized stores must meet new stocking standards, which may lead to more loss of authorization if there is not sufficient preparation beforehand.

The tool we created differs from other resources such as USDA’s Food Access Research Atlas in that instead of simply describing current food access, we are attempting to predict future authorization status. That’s where our project, SNAPshot, comes in. In essence, the website allows users to click on grocery stores located throughout Mecklenburg County as well as see census tracts in order to determine what happens when a store loses authorization, and more importantly the chances we give said store in losing authorization, along with the factors behind each score.

## 2. Data

We used the USDA Historical SNAP Retailer Locator (2005–2025), which provides store types, locations, and authorization dates, with 22,845 records in North Carolina (USDA FNS, 2026). We also used Census ACS 5-year estimates for neighborhood information, including income, poverty, SNAP participation, rent, vehicle access, age, and unemployment (U.S. Census Bureau, 2026a). Geographic boundaries and urban-rural classifications came from TIGER/Line files and USDA rural-urban commuting area codes (U.S. Census Bureau, 2026b; USDA ERS, 2025). Race and ethnicity were only used to check for bias.

Each USDA row represents an authorization period, not a store. We merged periods separated by 90 days or less, reducing 22,845 records to 22,214 spells. We then created store-years, representing each store authorized on January 1 of each year. This gave us 28,902 store-years for training and validation and 6,445 for testing. We also addressed 164 placeholder dates, 126 invalid coordinates, and inconsistent city names and addresses.

To prevent data leakage, we only used information available before January 1 of the year being predicted. ACS data was matched by its actual release dates, making 2012 the first usable cohort with ACS data. Calendar year was excluded as a model input.

An exit (exit_12m) occurs when a store loses SNAP authorization within 12 months without a successor. We matched store names, addresses, nearby locations, and overlapping registrations to avoid counting ownership changes as exits. Three rule revisions and five documented manual corrections reduced exits from 1,161 to 1,071.

The main label includes batch deauthorizations (40 or more stores losing authorization on the same day). We kept them because 68% of those locations never regained SNAP by 2021, compared with 35% of other exits. The strict label excludes batch deauthorizations.

A gap occurs when the next SNAP grocery is more than one mile away in a straight line (USDA ERS, 2026). Historically, 23.2% of statewide exits (248 of 1,071) left a gap, compared with 5.3% (7 of 131) in Mecklenburg County in 2008–2021.

We split the data by year: training (2008–2018), validation (2019–2021), and testing (2022–2024). Model comparison began in 2012 because of ACS availability. Exits were rare, accounting for 3.75% of training and 3.54% of validation store-years.

Late 2025 records may be incomplete, and stores that lost SNAP before 2005 are missing. Chain size was estimated from store names, and straight-line distance ignores roads and public transportation. We also excluded 139 grocery-to-non-grocery transitions from exit counts. Batch deauthorizations were more common in training than in validation.

## 3. Methods

The model uses 20 inputs. The store inputs are store type, store age, chain size, prior spells at the same ID, prior ownership changes, grocery counts within 0.5 and 1 mile, convenience stores within 1 mile, convenience-to-grocery ratio, and grocery authorizations that ended within 1 mile in the prior year. The tract inputs come from ACS 5-year tables: population, population density, poverty rate, median household income (converted to a within-year percentile), percent of households on SNAP, percent of households renting, percent of households without a car, percent of residents 65 and older, and unemployment rate. A 20th field, an authorization-date placeholder, has to be supplied. The final trees split on 16 of the 20 inputs; the placeholder, prior spells at the same ID, groceries within 1 mile and grocery authorizations that ended nearby in the prior year must be supplied but are never used. The model does not use calendar year, outcome columns, raw end dates, QA columns, impact columns, or race and ethnicity. Outcome columns, end dates, QA and impact columns describe the exit itself or data quality, not what is known on January 1. Race and ethnicity are kept only to check the model for bias. Calendar year is used only to pick the income reference, never as an input. The distance to the nearest other grocery is used only for the impact score. All inputs are limited to what is known on January 1.

The baseline assumes a store will leave SNAP at the same rate as other stores of its type. These rates come from the training years: 2012–2018 for validation and 2012–2021 for the test. A small grocery gets the exit rate of all small groceries. A supermarket gets the exit rate of all supermarkets, and so on. This is the bar the model must beat.

We compared two models against the baseline: logistic regression and gradient-boosted trees. We chose between them using only 2012–2018. Each model was always tested on years after the ones it was trained on. Gradient-boosted trees ranked the stores that left SNAP higher, with a mean rolling-fold PR-AUC of 0.155 against 0.147 for logistic regression. In D3 we chose logistic regression. After D3, we found that the indicator for missing unemployment values acted as a hidden marker for the year 2012, so we filled those values with the median instead, and we tried more model settings. Under the same selection rule, gradient-boosted trees then scored higher, so we switched.

The final model is HistGradientBoosting, retrained on 2012–2021 with the settings we picked earlier. We froze it as model-v1, along with its settings and tier cutoffs. The updated model, model-v1.1, uses the same trees. It only adds income data for 2025 and 2026 so stores in those years can be scored. Predictions for 2012–2024 are bit-identical. The model gives each store a chance of leaving SNAP in the next year. We sort stores into three tiers by that chance. Low is under 2.1%, medium is 2.1% up to 8.4%, and high is 8.4% or more. The cutoffs are half and double the 4.2% average exit rate from 2012–2018. We set them on the validation years, 2019–2021.

A FastAPI service on Modal serves the model’s predictions. Our website, SNAPshot, runs on Vercel and calls that service. It shows the scores for the 2026 stores and past years. The service rejects bad inputs and refuses to score if the model fails its startup check. The 2026 map has a what-if simulator. You can close or add up to 10 stores at once, and the map shows which areas end up more than a mile from a SNAP grocery. An added store is scored by the model. No other store is rescored, because the model can’t say how one store changes another’s risk.

## 4. Validation

Exits are rare, a few percent a year, so predicting “no exit” everywhere would look accurate and be useless. Our main measure is PR-AUC against the store-type baseline. We also report ROC-AUC, exits caught in the top 50 statewide per year, exit rates by risk tier, and calibration (Brier score). Model selection used rolling folds within 2012–2018.

On the validation years, 2019–2021, PR-AUC was 0.149 against 0.108 for the baseline. Exit rates were 0.3% in the low tier, 4.3% in the medium tier, and 15.5% in the high tier. The tier cutoffs were chosen in these same years, so the validation results are somewhat optimistic.

Before the test, we checked two changes on training folds (2015–2018). Four candidate features did not clear the pre-registered margin of 0.005, so the feature set was unchanged. We also ran the model without the seven tract demographic inputs. Its mean fold PR-AUC was 0.1486, below the 0.150 bar, so we kept the inputs. On validation, removing them widened the false-alarm gap between majority-Black and majority-White tracts (4.6% vs. 1.2%, compared with 4.1% vs. 1.5% with them).

We wrote the measures and decision rules down before the test, held out the test years, and ran the test once, on November 28, 2026. In October 2026, one test-period record’s later history was seen by accident; it was not used. The model was not changed in response to the results. On November 30 it was repackaged as model-v1.1, whose scores match the original.

The API was verified against local results with verify_api.py, which matched all 10 reference predictions to within 1e-9 both locally and on the deployed service. A Postman collection of 55 assertions, run with Newman on staging and the deployed service, passed in full, including eight invalid requests that must return HTTP 422.

## 5. Final results

The model did better than the store-type baseline, but only by a small margin. We tested the model once, in 2022–2024. Those years covered 6,445 store-years, and 171 of them ended in an exit. Our main score, PR-AUC, measures how well a model puts the stores that later lose SNAP near the top of its list. Higher is better. The model scored 0.102 and the baseline scored 0.075. The difference held up in our statistical check (95% CI +0.015 to +0.051). The model also did better on ROC-AUC (0.811 vs. 0.690) and when USDA’s batch removals were left out (0.081 vs. 0.055).

Checking the 50 highest-risk stores in the state each year (150 flags over three years) would have caught 25 of the 171 exits with the model, compared with 7 with the baseline. The baseline’s 7 is lower than it should be because it gives every small grocery the same score, so its top 50 is a random draw of small groceries, and this draw was unlucky. On average, a random draw would catch about 17 exits, so the model caught about 8 more than chance. This comparison was worked out after the test and was not one of the planned measures.

The risk levels work as intended: within a year, 0.3% of low-risk stores lost SNAP, compared with 3.1% of medium-risk and 11.1% of high-risk stores. Even so, 8 in 9 high-risk stores kept SNAP. The model’s percentages also run high. It predicted an average exit chance of 3.70%, but the actual rate was 2.65%, so the scores are best used to compare stores, not as exact odds.

The model misses the losses that hurt most. Only 27 exits left people more than a mile from another SNAP grocery, and the model’s top-50 lists caught just 1 of them. Some groups also got more false alarms, meaning stores the model flagged that kept SNAP. Among stores that kept SNAP, 4.7% in majority-Black neighborhoods were flagged, compared with 1.4% in majority-White neighborhoods. For the baseline, the figures were 3.0% and 1.7%. Flags in majority-Black neighborhoods were right a little more often (19.0% vs. 15.4%). Small independent stores made up 9.9% of store-years and 42.7% of exits, but they got 94% of the flags, and one in five of those that kept SNAP was flagged anyway.

For 2026, the model rates 23 of the 225 Mecklenburg stores open on January 1 as high risk. That number has stayed close to the same since 2022: 27, 34, 28, 28, then 23. Each year, about 30 stores would leave a gap if they closed, but almost none are rated high risk. In 2026, none are high, 8 are medium and 24 are low. We won’t know how 2026 turns out until USDA’s records for 2026 are available in 2027.

## 6. Conclusions

In the end, the answer to our question is yes, but only modestly: on the held-out 2022–2024 test, the model beat the store-type baseline (PR-AUC 0.102 vs. 0.075), and its risk levels stayed in order, though most high-risk stores did not exit. However, when combined with other features that we developed within the webapp, we believe that there is a real use for this. Because we used tiers that stay in order, a timing rule that prevents leakage, and a single pre-registered test, we find that it is modestly reliable. Anecdotally, when trying to find a place to film a scene for our demo video, we found that a store classified as a small grocery and marked as high risk had actually closed, which we found quite interesting but sad; one store proves nothing, but it is the kind of case the tool is meant to catch. Hopefully with this webapp the model will be able to help provide targeted support that could provide a list of stores at risk that could be prevented from exiting in the first place.

We checked four bias and fallacy risks. (1) Neighborhood bias: we compared false-alarm rates across tracts. The model flagged 4.7% of non-exiting stores in majority-Black tracts vs. 1.4% in majority-White tracts, a wider gap than the baseline’s (3.0% vs. 1.7%). Removing the seven tract demographic inputs on validation did not shrink the gap, which suggests it comes from store type and chain size rather than demographics, though we did not test that directly. (2) Store-size bias: small independent stores were 9.9% of store-years and 42.7% of exits but got 94% of flags, and 20.9% of those that kept SNAP were flagged anyway. (3) Ecological fallacy: tract figures describe neighborhoods, not individual owners or shoppers, so we make no claims about individuals and present scores as a prompt to check in, not a judgment of any store or neighborhood. (4) Association vs. cause: chain size predicts exits overall, but when we held store type fixed, the relationship reversed among small stores, so the inputs describe patterns, not causes. Other limits: probabilities run about 40% high, the model almost never flags stores whose loss would leave a gap, distance is a straight line, late-2025 records are incomplete, and what drives most exits (sales, rent, owners’ plans) isn’t public.

For the future of the app there are many more features that could still be built. First of which would be recalibration of the model which will help provide a more accurate number to those reading the risk percentages. Another important feature that we feel would help drive change is overlaying the actual walking distances or seeing where public transport may help alleviate some of these issues. And of course once the new USDA policy is enforced, a lot of things could change with the situation that could mean creating a new model.

The goal of SNAPshot is always to help drive outreach and really visualize the impact that SNAP grocery stores have since a mile on the map isn’t the same as a mile with bags and no car.

## References

U.S. Census Bureau. (2026a, October 22). American Community Survey (ACS) 5-year estimates. https://www.census.gov/programs-surveys/acs

U.S. Census Bureau. (2026b, October 14). TIGER/Line shapefiles. https://www.census.gov/geographies/mapping-files/time-series/geo/tiger-line-file.html

U.S. Department of Agriculture, Economic Research Service. (2025, December 9). Rural-urban commuting area codes. https://www.ers.usda.gov/data-products/rural-urban-commuting-area-codes

U.S. Department of Agriculture, Economic Research Service. (2026, July 27). Food Access Research Atlas: Documentation. https://www.ers.usda.gov/data-products/food-access-research-atlas/documentation

U.S. Department of Agriculture, Food and Nutrition Service. (2026, February 19). Historical SNAP retailer locator data. https://www.fns.usda.gov/snap/retailer/historical-data
