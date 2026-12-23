# Screen-off meal photos

Regenerate the label coverage index from the source root whenever changing
foods.js, broad.js, world.js or the two label files. It records which
names have a direct match or suggestions. It contains no user data or
network results. The original food and model credits apply. This index
only guides the notification and optional name search. The review screen
uses the actual catalogue and serving data.

```sh
node tools/scan/build-index.js
node tools/scan/build-index.js --verify
```

## Host checks

Use a JDK, Python 3, Playwright with Chromium and Node.js. Set ANDROID_JSON
to a local copy of the com.vaadin.external.google android-json
0.0.20131108.vaadin1 JAR. Optionally set CHROME to a Chromium executable.

```sh
work=$(mktemp -d)
src=app/src/main/java/app/foodrings/local
javac -encoding UTF-8 -cp "$ANDROID_JSON" -d "$work" \
  "$src/PhotoSearch.java" tools/scan/PhotoSearchTest.java
java -cp "$work:$ANDROID_JSON" app.foodrings.local.PhotoSearchTest \
  app/src/main/assets/scan-labels.tsv
python3 tools/service/host_test.py
python3 tools/ui/locked.py
python3 tools/ui/discovery.py
```

The service test runs the alert checks too. These checks exercise production
code against Android doubles, synthetic responses and artificial screen
states. They are separate from the food service parsing tests in tools/lookup.
The UI tests use a simulated JavaScript bridge and make no remote requests.

## Device checks

- Install over 1.2.0. Confirm that the goals and existing diary are retained.
- Use a local photo with the online photo scanner off. Allow notifications,
  select a meal and lock the device after scan progress appears. Confirm
  the ongoing notification disappears at completion. Unlock and tap the
  result. Check a matching and an uncertain photo, including the case where
  only an ingredient is suggested. No food is saved without confirmation.
- Repeat while switching to another app. Confirm the same pending scan can
  be opened through Today if the notification was dismissed.
- Deny notifications. Confirm the user can still scan and review in the app.
  Turn them back on using Settings > Scan notifications.
- Verify airplane mode, an unavailable network, a failed photo, and a retry
  after an interrupted scan. Confirm the result is never replaced by a late
  reply to an old request. Check the widget after saving the reviewed meal.
- Inspect the UK source and portion information, Canada/Worldwide selection,
  and Google confirmation. Browser history and account settings are separate.

