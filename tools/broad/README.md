# Related food suggestions

Run `node tools/broad/test.js` from the source root. The test exercises alternate
spellings, approximate recipes, selected ingredients, duplicates, invalid input
and the classifier vocabulary. It requires no downloads or photos.

`Broad.search(label, limit)` performs a local fallback against Foods. It uses
a hand-written phrase list and limited spelling correction. It always returns
the actual catalogue name, serving, source and nutritional data for each
choice, labelled as an estimate. Nothing is looked up remotely or saved by
this module. Use the match note when presenting each result. An ingredient
suggestion represents only part of the dish. A related recipe may differ
substantially in its preparation, ingredients and portions.

Vocabulary coverage counts labels with at least one candidate, including
approximate alternatives. It does not measure image recognition or accuracy.
Opaque model identifiers are excluded, since they do not name a food.

## Global food names

The regional lists cover dishes from Africa, the Americas, Asia, Europe and
the Middle East. They accept many accented and transliterated Latin spellings,
including Köttbullar / Kottbullar and Bún bò Huế / Bun bo Hue. Regional names
are excluded from the spell-correction dictionary to limit accidental matches.
The app suggests a comparable recipe for some names (such as beef stew for
goulash) and lists possible ingredients for others (such as cooked cassava
for attiéké). Each choice keeps its own name and serving size. Recipes and
regional variants can differ, so users should check every suggestion.

With the bundled vocabulary, 45 of 2,023 entries are opaque IDs. Of the
1,978 named labels, the original resolver returns 306 candidates, and the
fallback adds 1,009 labels with related choices and 328 with ingredients
only. Together they cover 1,643 labels, up from 1,057 before the regional
expansion. Another 335 named labels still have no local suggestion.
