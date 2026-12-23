# Historical release notes

The following notes describe the private FoodRings release series. They are
kept for development history. The public 1.8.2 source edition excludes
compiled assets and commercial menu snapshots by default. Signing and
installation information in the historical notes applies to those earlier
private APKs only.

## 1.8.2

- Fix external answer paste, preserve existing Ask text and support partial macros.
- Improve clipboard error recovery and layouts for smaller screens.
- Read clipboard text only on explicit paste actions.

## Changes in 1.8.1

- Selection controls no longer inherit the full width of text inputs.
  The paste reviewer shows protein, carbs, fat and energy for every
  portion before a user picks one. Summaries update when amounts change.
- Today opens Ask AI from its top bar. The nutrition widget, its preview
  and the low-memory version default to Ask AI. An explicit choice of
  Camera remains supported. The Quick Actions strip keeps both.
- Import previous diary previews today's food and totals. An empty diary
  receives the full filtered export. On a populated diary, merging appends
  only new meal and water IDs and retains the original local records.
  The import refuses stale revisions or a local-date change during review.
  Settings also retains a separate replace-diary workflow.
- With CHROME set and LEGACY_ASSETS pointing at an extracted 1.8.0 assets
  directory, run `python3 -B tools/paste/TransferChecks.py` to test the
  migration and paste layouts. tools/retention/JournalRetentionTest.java
  checks the native merge guard. No release signing credentials are in
  this project.

## Changes in 1.8.0

- In assets/app.js the Ask screen handles local diary and menu questions.
  Qwen.java manages an optional 1.12 GB Qwen2.5 1.5B Instruct GGUF. See
  tools/qwen/README.md for model checks, native build instructions and tests.
  No weights for this chat model are bundled.
- Online assistance uses an explicit browser handoff. The outgoing intent
  contains only the chosen provider URL. Native code copies an explicit prompt
  and marks the clip sensitive. Manual text, image and comparison imports
  require review. No browser sessions, provider APIs or login forms are embedded.
- PrivacyLog gates HTTPS requests and browser handoffs. PrivacyExpiry and
  ChatDiary use read-time expiry and an inexact cleanup alarm. These stores
  are separate from the diary and backups. The privacy log captures up to
  128 requests for 24 hours. Chat holds at most 80 messages for 24 hours.
  No remote history can be queried or deleted by this app.
- PhotoGuard previews the decoded image, suggests face masks and permits
  additional obscuring. Only reviewed JPEGs can reach the online scanner.
  There is no automatic photo upload. Android camera and gallery behaviour
  is controlled by their respective applications.
- Nutrition checks flag inconsistent servings at meal review and before
  committing to Today. Restaurant orders include optional notes and support
  quick logging with undo. QuickActionsWidget supplies five home shortcuts.
  WidgetArt adds Ask and external import to individual widget actions.
- The emergency action uses a native confirmation, cancels pending work,
  clears local food and chat records, and enables offline mode. Files outside
  the app and model weights are unaffected.

## Changes introduced in 1.7.0

- Daily and weekly nutrient reports sum known values per food and mark
  incomplete totals. Net carbohydrate accounts for UK CoFID entries and the
  saved fibre flag. Source and consistency badges support manual review.
- Corrections, recipes, pinned restaurants with saved orders, suggestions
  and duplicate review run locally. JournalRetention prunes water entries
  and completion markers alongside the seven-day diary. Explicitly saved
  foods and recipes survive cleanup. The recent-food window is ten days.
- IncomingShare accepts one text or image share. It never follows a link.
  Shared images enter the local screenshot reader. VoiceInput requires
  Android 12+ and an available on-device recognizer. Typed input also works.
- MealReminders schedules optional inexact reminders with recent-meal
  suppression. These settings stay outside diary backups.
- Orbit adds a dial with three bars. Screenshot, paste, voice, water and
  a selected favourite can be opened from the widget. Existing widget
  layouts and shortcuts stay available.

## Changes introduced in 1.5.0

The dedicated Screenshot button opens a local image picker. The app
retains its own bounded software bitmap only during recognition and
review. ScreenshotSession uses a separate request code, worker and
generation token. Leaving the flow discards late replies and releases
the image. It cannot replace the pending meal scan in Scans. No new
permission or network endpoint is needed.

screenshot-crop.js maps a draggable selection in the preview to normalized
coordinates. ScreenshotOcr reads just that area using the English model
also used for labels, adjusts for light and dark backgrounds and reconstructs
column gaps. screenshot-text.js handles wrapped lines, recognizes simple
tables and checks pairs of serving columns. The paste editor provides a
source check through View selected area, correction and
portion scaling. The diary stores the resulting foods only after a save.

## Changes introduced in 1.4.0

Today, Add food, Search and existing meal edits now support pasting
nutrition information. The Paste & read button calls a foreground-only
Android bridge for clipboard text. The textarea also accepts manual
pasting. Parsing runs locally without adding permissions or opening URLs.
The original text is held only for editing. The existing meal format,
retention policy and widget update path are unchanged.

The parser in app/src/main/assets combines four scripts.

- nutrient-text.js maps English and French nutrient names to the 33 diary
  fields. It converts units and reports conflicting or ambiguous values.
- paste-serving.js extracts food and serving names, weights or volume.
- paste-tables.js handles common table layouts and serving choices.
- paste-meal.js combines these results, handles separate food blocks and
  simple JSON records, and warns about inconsistent calories and macros.

The app.js preview lets users correct fields, scale portions and choose
foods or totals. The editor accepts up to 12,000 characters and 16 foods.
Only Save meal or Save changes commits a reviewed meal to the diary.
Photo corrections keep the saved ID, time and image. The comparison of
calories and macros is a heuristic and never rewrites the supplied values.

## Changes introduced in 1.3.0

This in-place update keeps the diary format and widget registration.
A short Android foreground service runs only for a user-initiated meal
scan. A partial wake lock lets work continue with the screen off. It
is released on completion or cancellation with an independent upper
bound. A 150-second deadline and generation checks discard late replies.
The service is non-sticky. It stores one pending result in private app
storage before posting the result notification. Tapping it opens the
review flow. No meal is automatically logged. Notification permission
can be declined. The app then retains the normal in-app result flow.

Open Food Facts search covers 16 language tags and ranks up to 60 records
without country preference. At most 20 are shown. The optional first
unmatched name search is resolved during the scan and the WebView reuses
the response. Explicit restaurant searches support Canada and worldwide
scopes. An optional, confirmed Google search opens in the user's browser.
No browser results are scraped or auto-entered. The expanded catalogue
has 13,780 records including 2,620 UK CoFID entries. See tools/world for
the source and licence. See tools/scan for rebuilding the label index.

## Changes introduced in 1.2.0

The APK updates the supplied 1.1.0 in place and keeps its journal rules.
The widget now publishes current totals even if the last summary is unchanged,
coalesces delayed retries and reduces the bitmap size with a text fallback.
Settings includes a manual refresh and widget count. The count describes
Android delivery calls. A physical launcher may display them later.

Photo parsing keeps named foods and partial responses. Broad.search uses
nearby dishes or ingredient suggestions for review. Weak local model labels
are local search shortcuts only. Photo matching, online product search and
place lookup are separate controls. The optional first unmatched name lookup
starts disabled. HTTP redirects are disabled for the public text queries.
Foods and MoreMenus provide 11,160 total entries including 260 menu items.

## Diary format introduced in 1.1.0

The 1.1.0 APK updated the original 1.0.0 release. Export a backup
before updating to retain a separate historical copy. See INSTALL.txt
for the upgrade instructions and precise retention windows.

The existing FoodRings1 journal format has an optional recent array on input.
JournalRetention migrates older files, trims dated meals to today and six
prior local calendar days, and converts days 8 through 10 to a small set of
undated repeat templates with an exclusive expiry day. Favourites become
permanent templates without dates or pictures. The Saved screen merges the
retained diary with these extra three days and offers either full meals or
individual food items. A quick repeat creates a fresh diary entry with a new
identifier. Undo deletes only that entry. The widget receives the recalculated
summary on each change.

JournalCleanup applies the same policy to on-device loads, saves, exports and
backup previews. Its independent, inexact local-midnight alarm does not need
an active widget. Boot, app updates and changes to the device calendar also
trigger cleanup. Android can defer the alarm. The foreground view rechecks
the journal on resume and at a day change. Gallery originals and files
exported to other storage remain outside the cleanup scope.

