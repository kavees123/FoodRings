# Diary retention

FoodRings uses the phone's local calendar. Today counts as day one. For
example, on December 21 the diary retains December 15–21 and reusable
suggestions can still come from December 12–14. A meal logged on December
12 expires from the repeat list on December 22. The same policy applies
to an older diary on upgrade and to a restored backup.

The app creates the first seven days of suggestions from diary entries.
Only the additional three days need independent reusable records. Those
records contain the meal name, restaurant, foods, servings, nutritional
values and expiry. A later serving of the same meal takes precedence.
Favourites retain the reusable food details and a stable identifier until
the user removes them. Favourites and the extra three days of suggestions
contain no meal photos, notes, logged dates or times. Clock rollback or a
time-zone change will not erase entries dated in the future.

Cleanup is independent of installed widgets. It runs when the diary is
loaded, saved or exported. An inexact, non-wakeup alarm requests daily
cleanup at local midnight, rescheduled after each run, boot, app update
or time change. Android may delay background execution when sleeping or
restricting the app. On the next launch the diary is cleaned before display.
The app also expires old pending scan files and old widget summary data.
The app never removes a gallery original or an exported backup.

## Host regression tests

Use a JDK and point ANDROID_JSON to the com.vaadin.external.google
android-json 0.0.20131108.vaadin1 JAR used by the other host tests.
Run these commands from the project root.

```sh
work=$(mktemp -d)
javac -encoding UTF-8 -proc:none -cp "$ANDROID_JSON" -d "$work" \
  app/src/main/java/app/foodrings/local/JournalRetention.java \
  tools/retention/JournalRetentionTest.java
java -cp "$work:$ANDROID_JSON" app.foodrings.local.JournalRetentionTest
```

Tests use synthetic data. They cover calendar boundaries, reprocessing the
same journal, sorting, duplicates, old favourites, malformed diaries and
preserving other settings. Verify alarm timing separately on a device.
