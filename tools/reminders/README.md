# Local reminder checks

Run from the FoodRings project root with a JDK and an Android JSON host library.
Set `ANDROID_JSON` to the local com.vaadin.external.google:android-json
JAR. These tests run without a network connection.

```sh
work=$(mktemp -d)
javac -encoding UTF-8 -cp "$ANDROID_JSON" -d "$work" \
    app/src/main/java/app/foodrings/local/MealTimes.java tools/reminders/MealTimesTest.java
java -cp "$work:$ANDROID_JSON" app.foodrings.local.MealTimesTest
python3 -B tools/reminders/ReminderChecks.py
```

The UI test expects Python Playwright and Chromium. Set `CHROME` if
your browser binary is in a custom location.

## On a phone

1. In Settings > Meal reminders, verify all three switches are off after a
   fresh installation. Enable only one slot. Choose a time a few minutes
   ahead on an empty day. Allow notifications, then tap Save reminders.
2. Android can delay an inexact alarm. Verify one alert, open it and
   check the diary. No foods, calories or pictures should appear on the
   lock screen. Swipe away a subsequent reminder to test dismissal.
3. Try another slot after entering a meal in its check window. There
   should be no alert. Logging a matching meal after a reminder also
   clears the notification. Water entries do not count as meals.
4. Test notification denial, toggling the channel in Android settings,
   reboot and time-zone changes. Verify all switches off stops alerts.

The check window starts two, three or four hours before the chosen time,
bounded by local midnight. Any meal during that interval or while Android
delays delivery counts. A reminder delayed by two hours or into the next
day is skipped. The schedule is local to this installation and stays out
of backups. These checks exercise device behavior that host tests cannot
verify.
