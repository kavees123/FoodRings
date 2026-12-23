# Network privacy checks

FoodRings checks its offline setting before it opens a browser or connects
to a provider. Switching to offline mode blocks new requests and invalidates
queued attempts, including fallback requests. The app also asks Android to
disconnect active requests. Some bytes may already have been sent. FoodRings
cannot recall them or close sites that are already open in another app.

Network history shows up to 128 recent attempts from the last 24 hours.
Each entry records the start time, destination host, purpose, details and
status. Details may include food names, restaurant searches, barcodes or a
photo hint and image size. The history excludes the image itself, credentials,
request headers, signed URLs, clipboard contents and provider responses.
FoodRings checks expiry on access and schedules an Android alarm for cleanup.
Android may delay disk cleanup while the phone is asleep or the app is stopped.

* **Started** means an attempt began. **Completed** means the app received a
  successful response. The response can still contain no matches.
* **Failed**, **Stopped** and **Interrupted** indicate a request error, a
  cancellation or an incomplete attempt found after a process restart.
  These statuses cannot prove whether the provider received the request.
* **Browser opened** and **Open failed** describe the handoff to a browser.
  For an AI website, FoodRings copies the question locally and opens the
  website. For Google Search, it supplies the search query in the address.
  The browser controls what happens next.

## Run locally

Use Python 3 and JDK 17 or later. Set `ANDROID_JSON` to the absolute path
of the com.vaadin.external.google android-json 0.0.20131108.vaadin1 JAR.
Run these commands from the project root.

```sh
python3 -B tools/privacy/host_test.py
python3 -B tools/service/host_test.py
```

The tests use synthetic inputs, fake Android storage and mock connections.
The first suite checks offline behaviour, cancellation, history, expiry,
food and restaurant searches, network parsing and photo enrichment. The
second checks the scan service, photo review requirements, emergency
deletion and notifications. Verify actual browser handoff and background
alarm timing separately on an Android device.
