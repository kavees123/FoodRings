# International food lookup

FoodRings bundles 2,620 foods and 175 additional names from a curated selection of the United Kingdom food composition tables. Some recipes are specific to UK manufacturers or restaurants. Names retain preparation details and distinguish homemade, takeaway, reheated and raw options. Results are estimates. The default 100 g is a reference weight. Adjust it to match the food on the plate.

## Source and reuse

Public Health England, [McCance and Widdowson’s Composition of Foods Integrated Dataset, 2021](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid), © Crown copyright 2021. Retrieved 2026-12-21.

Contains public sector information licensed under the Open Government Licence v3.0.

[Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) · [Official workbook](https://assets.publishing.service.gov.uk/media/60538b91e90e07527df82ae4/McCance_Widdowsons_Composition_of_Foods_Integrated_Dataset_2021..xlsx) · [2021 user guide](https://assets.publishing.service.gov.uk/media/60538e66d3bf7f03249bac58/McCance_and_Widdowsons_Composition_of_Foods_integrated_dataset_2021.pdf)

The GOV.UK release links to the Open Government Licence. The source data has been selected, reformatted and indexed for local use. Alternate search terms were added by FoodRings. There is no government endorsement.

## How the records are selected

- The converter reads workbook tabs 1.3 to 1.5. It joins by both food code and name because code 13-669 occurs twice. It drops both records of each indistinguishable pair of names, leaving no ambiguous exact matches.
- All entries include energy, protein, fat and carbohydrate. A missing, unknown or trace amount stays absent. The converter omits alcoholic beverages in group Q because their serving basis is 100 ml.
- All values are per 100 g. Energy is in kcal. Macronutrients, fibre, sugars, fatty acids and water are in grams. Vitamins B12 and D and folate are in micrograms. Other retained vitamins, mineral amounts and cholesterol are in milligrams.
- UK CoFID expresses available carbohydrate in monosaccharide equivalents and excludes fibre. The app marks this on results. The fibre field comes from AOAC fibre when available. These carbohydrate values can differ from the total carbohydrate figure on a Canadian label.
- Published energy comes straight from the workbook. Scaling a serving multiplies each known nutrient by the ratio of the entered mass to 100 g. No guessed cup or piece weights are used.

## Build and test

The generated module in `app/src/main/assets/world.js` is standalone and runs offline. The following optional developer commands run from the project root. Python 3 with openpyxl is needed only for regeneration. The build script checks the pinned SHA-256 digest before reading the workbook. Supply an official workbook path to keep the build offline, or omit that argument to download the verified release.

```sh
python tools/world/build.py /path/to/cofid.xlsx
node tools/world/test.js
```

Tests cover all food names, nutrient mapping, all additional names, missing data, quantity scaling, ambiguous terms, ordered results, result limits, and the size budget. The public API exposes `window.WorldFoods.count`, `search(text, limit = 10)` and `resolve(text)`. Exact resolution accepts a complete name or listed alternate with an optional mass. Partial terms return suggestions only.
