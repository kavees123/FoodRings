# Optional local Canadian menu data

The public repository has no commercial restaurant snapshots. Do not publish the private menu overlay. See the root README for restoring the earlier snapshot from your private archive. The public menu test uses fictional fixture records.

The original private edition included 215 selected entries from nutrition tables published by Canadian restaurants. This is a local snapshot retrieved on 2026-12-21. Each original snapshot entry records the source, URL and date checked. Menu availability, recipes and portion sizes can change. Review the portion and any customizations before saving a meal.

| Publisher | Entries | Portion and coverage |
| --- | ---: | --- |
| [Harvey's](https://www.harveys.ca/en/nutrition.html) | 48 | Burgers, chicken, salads, hot dogs and sides per listed serving |
| [Swiss Chalet](https://www.swisschalet.com/en/nutritional.html) | 47 | Dinners, ribs, sandwiches, soups and other items per listed serving |
| [Mary Brown's](https://marybrowns.com/wp-content/uploads/Mary-Browns-Allergen-and-Nutritionals-July-2026.pdf) | 28 | July 2026 guide, including chicken pieces, sandwiches and sides |
| [Pizza Pizza](https://www.pizzapizza.ca/about-us/nutrition/medium-pizza/) | 48 | One slice, with pizza size in the item name |
| [Chipotle](https://www.chipotle.ca/content/dam/chipotle/menu/nutrition/CA-Nutrition-Facts-Paper-Menu-3-2025.pdf#page=2) | 28 | March 2025 guide, individual components. Add each portion separately for a custom bowl or burrito. |
| [Freshii](https://freshii.com/wp-content/uploads/2025/08/POKE-N_A-Guide-ENG.pdf#page=1) | 4 | April 2025 guide, one poke bowl |
| [Starbucks](https://www.starbucks.ca/menu/product/407/hot/nutrition) | 12 | Standard Grande drinks. Each entry links to its own product page. |

## Units and verification

Values apply to one listed unit. Energy is in kcal. Protein, carbohydrate, fibre, sugar and fats use g. Cholesterol, sodium, potassium, calcium, iron and caffeine use mg. Serving mass in g is included only where published. A volume in ml stays a volume. Absent fields indicate unavailable or omitted data. Published nutrient amounts can round independently. For example, Chipotle's chicken row reports 0 g carbohydrate and 0.5 g fibre.

Run `node tools/menus/test.js` to verify the empty public menu asset and the synthetic test fixtures. These figures are not provided as real restaurant nutrition.
