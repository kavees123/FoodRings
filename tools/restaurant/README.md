# Optional restaurant lookup

A user-initiated search sends the typed restaurant or store name and optional
city or country to Photon by Komoot over HTTPS. The service sees the connection IP.
FoodRings sends no device coordinates, pictures, food log or nutrition goals.
The client keeps a small in-process result cache and limits requests.
The community-maintained records may be incomplete or out of date. Place
matches help identify the restaurant. They do not supply verified menus.

Canada is the default. Selecting worldwide search removes the country
restriction from the same one-time query. Include a city and country to
narrow the results. Worldwide addresses include the country name. Both
scopes share a request throttle and keep their cached results separate.

This feature is for very occasional searches in a personal app. The
[Photon demo server](https://github.com/komoot/photon#demo-server) has no
uptime guarantee. Do not use it for automatic, per-keystroke, mass or
periodic requests. For a larger deployment, use a dedicated instance.
The restaurant listing data come from © OpenStreetMap contributors,
[Open Database License](https://www.openstreetmap.org/copyright).

The local network history records the restaurant or store name and any city or country that you included.
Entries expire after 24 hours. You can clear the list earlier or switch
on offline mode to block new requests.

## Local tests

Set `ANDROID_JSON` to the com.vaadin.external.google android-json
0.0.20131108.vaadin1 JAR. From the project root, run
`python3 -B tools/privacy/host_test.py` with JDK 17 or later.
The [test suite](../privacy/README.md) uses synthetic data and mock connections.
