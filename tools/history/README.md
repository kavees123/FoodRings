# History integration test

Run this test from the project root. Use a JDK, Python 3.10 or newer, the
Python Playwright package with Chromium, and the Android-compatible JSON
JAR from com.vaadin.external.google, android-json 0.0.20131108.vaadin1.
Set ANDROID_JSON to that JAR. If javac is unavailable, set ECJ to the path
of an Eclipse Java compiler JAR. CHROME can select a Chromium executable.

```sh
python3 tools/history/test_history.py
```

The test exercises the real app assets and JournalRetention.java with
synthetic meals. A temporary Java adapter handles synchronous calls from a
simulated Android bridge. The browser clock uses Toronto local time. All
asset requests are intercepted locally. The test covers migration, removal
of old thumbnails, favourites, duplicates, quick logging, Undo, adjusting
portions, backup restoration and midnight rollover. Android alarms, the
physical launcher and the phone filesystem require separate device checks.
