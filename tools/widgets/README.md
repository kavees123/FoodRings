# Widget update checks

The launcher receives one full RemoteViews for each installed widget.
FoodWidget selects the host size closest to the current orientation, reads
each widget's saved appearance, and caps its bitmap at 150,000 pixels. If
the host rejects the update, a smaller bitmap is tried, then a simple
text readout. A malformed host size does not abort the other widgets.

The app republishes the daily summary even if the same values are on disk.
A single delayed pass 1.25 seconds later rechecks the current values and
installed widgets. A new publication cancels the preceding delayed pass.
The optional HH:mm timestamp shows when the app rendered the widget in
local time. Android cannot confirm whether the launcher actually drew it.
A partial amount uses ≥ and a conservative whole-number subtotal. Remaining
amounts with missing values use a dash.

## Host tests

From the FoodRings project directory, point ANDROID_JSON to the
com.vaadin.external.google android-json 0.0.20131108.vaadin1 JAR.
Use Python 3 and a full JDK 17 or 21.

    python3 tools/widgets/host_test.py

The test runs the real FoodWidget and WidgetArt sources against a fake
launcher. It captures drawing commands, simulates malformed options,
rejects large bitmaps, and checks summary and privacy behaviour across all
styles. Android SDK compilation is separate. The test does not exercise
Samsung One UI or actual Android Binder delivery.

## Device checks

1. Create two widgets with different styles. Set both to Eaten and turn
   off Privacy. Save a food for today and compare calories and protein.
2. Edit its amount and then delete the meal. Both widgets should update.
3. Change one widget to Left and the other to Privacy. Confirm that the
   first shows remaining values and the second hides nutrition.
4. Rotate, resize the widgets, and repeat after a restart. Test LockStar
   separately if it supports app widgets on the target phone.

## Orbit and shortcuts in 1.7

New widgets use Orbit in a 4 × 2 space unless the user has saved different
defaults. The existing config key for each installed instance still wins. At
shorter or narrower sizes Orbit switches to a four-value readout. The gallery
illustration has sample amounts. The live widget draws only the local daily
summary. The designer labels its synthetic preview when there is no intake.

The editable shortcut opens Camera, Barcode, Search, Favourites, Screenshot,
Paste nutrition, Voice log, Log water or Saved meal. To use Saved meal,
bookmark a meal in FoodRings and select it in the widget designer. Only
its ID is passed to the app. A missing selection requires a different
choice before saving. Privacy mode conceals the nutrition and timestamp.
Choosing None removes the shortcut hit area.

Run the additional offline preview tests with Python Playwright. Set CHROME
to a local Chromium executable if needed.

    python3 tools/widgets/designer_checks.py

Set PREVIEW_DIR to keep the browser fallback previews used in the UI mockups.
The launcher chooser artwork in res/drawable-xhdpi/food_widget_orbit.png is
the generated orbit-dark-photo.png. The Android designer uses a native
bitmap from WidgetArt for the installed widget preview, including Android
font metrics. Exact font rendering and placement can vary with the host.

On a device, test each shortcut, deleting a bookmarked meal, and changing the
chosen meal with two widgets installed. Check that quick actions open their
intended screen and that one widget's settings do not affect the other.
