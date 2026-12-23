# Public product lookup

FoodLookup accepts a food name on a worker thread. The caller controls
whether a photo-derived name is sent, with the user’s permission. It searches the public [Open Food Facts Search-a-licious endpoint](https://search.openfoodfacts.org/)
using a bounded HTTPS GET. No API key, user account, photo, coordinates or diary
is included. The server and its network providers can see the request, including
the submitted term and the connection IP address. Keep personal information out
of the search box.

Results come from Open Food Facts contributors under the
[Open Database License](https://opendatacommons.org/licenses/odbl/1-0/).
See the [API documentation](https://openfoodfacts.github.io/documentation/docs/Product-Opener/api/)
and [full-text search documentation](https://openfoodfacts.github.io/search-a-licious/).
The client identifies itself, avoids live search as you type, caps requests at
10 per rolling minute in-process and respects server retry delays. It caches
up to 16 responses in memory for 15 minutes. It follows no redirects.
Responses are limited to 256 KiB. A caller waits up to 12 seconds. The
worker pool allows two concurrent fetches, with no queue. A cancelled
request may still finish at the network layer.

Product records are suggestions. Check the brand and serving on the package.
Recipes and restaurant servings can differ. A market label is one of the
markets listed in the product data. It does not imply local availability,
origin or any connection to a particular restaurant.

The search uses the provider’s [OpenAPI schema](https://search.openfoodfacts.org/openapi.json)
with one request and the same 16 language parameters for all users. They
cover English, French, Spanish, German, Italian, Portuguese, Dutch, Polish,
Turkish, Arabic, Hindi, Tamil, Japanese, Korean, Chinese and Russian. A
product’s original name can also match. Language data may be sparse and
the app does not translate names or assume a user’s location.

The client examines up to 60 global candidates. It favours exact name
and phrase matches, then word coverage and available nutrient values.
No market receives a ranking bonus. It returns at most 20 matches with
usable calories and a valid product code. It reuses the
barcode parser and passes through the nutrient amounts for 100 g or 100 mL.
Unavailable nutrients stay unknown.

The local network history records the food name used for a search.
Entries expire after 24 hours. You can clear the list earlier or switch
on offline mode to block new requests.

## Checks

Set `ANDROID_JSON` to the com.vaadin.external.google android-json
0.0.20131108.vaadin1 JAR. From the project root, run
`python3 -B tools/privacy/host_test.py` with JDK 17 or later.
The [test suite](../privacy/README.md) uses synthetic data and mock connections.
