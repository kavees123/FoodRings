# Offline food database

The Android app loads a prebuilt foods.js asset without requesting network access. Running the builder is optional. To rebuild from this directory, run the following commands with Python 3, curl and Node.js installed.

    python3 build.py /tmp/foodrings-datasets
    node test.js

The Python script downloads two reference ZIPs on the first run and reuses them on subsequent runs. It combines the public datasets, recipes and search code. The public menus.json is intentionally empty. No credentials are needed. The tests check every row for usable calorie and weight data, then check common queries, unit conversions and menu selection.

## Attribution and scope

- U.S. Department of Agriculture, Agricultural Research Service. [FoodData Central](https://fdc.nal.usda.gov/download-datasets/), Survey Foods, Food and Nutrient Database for Dietary Studies 2021–2023. The CSV release is dated October 31, 2024. Source entries retain their FDC IDs in product links.
- Adapted from Health Canada, [Canadian Nutrient File, 2015](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-2015-download-files.html), December 2026. The adaptation is unofficial and does not imply government endorsement. A Canadian record carries its original FoodCode.
- Original private release provenance (snapshot excluded from the public source): 22 selected [McDonald’s Canada](https://www.mcdonalds.com/ca/en-ca/full-menu.html) items, from product nutrition details for Canada retrieved December 21, 2026. Individual product page URLs are included in menus.json.
- The original private release also recorded 23 standard six-inch sandwiches from the [October 2026 Subway Canada nutrition table](https://media.subway.com/dam/urn:aaid:aem:261b4b3a-2da3-43c5-a5f6-77b529ebf134/original/as/CAN_Nutrition_ENG_9-16-26.pdf). Menu items are examples of standard orders. Actual orders vary with size, condiments, location, date and customization.

## Estimation and units

Source values for generic foods use 100 g of edible food. The generated functions return values for the displayed amount. Default weights use database portions and practical approximations for common foods listed in portions.txt. A US cup is taken as 240 mL, a tablespoon as 15 mL, and a teaspoon as 5 mL. Food-specific conversions are used when available. Only a few ingredients have individual piece counts. A simple count usually multiplies the shown default serving. Quantities should be reviewed before saving.

Search aliases include broad categories. For example, unqualified rice defaults to cooked white rice and a flavour-specific Nutter Butter protein powder query suggests generic whey. The app displays the matched food. The estimate is not a verified nutrition label for a particular flavour. Recipes are rough sums for the specific ingredient weights listed in build.py, including approximations for seasonings, sauces and cooking oil. No photo can establish exact ingredient weights.

The code omits missing nutrients and only calculates a recipe nutrient if all ingredients report it. Calories are kcal. Protein, carbohydrate, fats, sugars, fibre and water are grams. Vitamin A (RAE), B12, D, K and total folate use micrograms. Other vitamins, minerals, cholesterol and caffeine use milligrams.

The synchronous browser API exposes Foods.search(query, limit, restaurant), Foods.resolve(query), Foods.parse(query), Foods.split(query), Foods.restaurants(), Foods.count and Foods.scale(food, grams). The split method also reports unrecognized fragments under missing. This module processes queries locally.
