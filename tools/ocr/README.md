# On-device screenshot, label, receipt and barcode recognition

The dedicated screenshot picker decodes one local image in memory,
bounded to 6 megapixels and a 6,000-pixel long edge. The selection
preview has a 1,300-pixel long edge at most. ScreenshotOcr receives a crop
of the decoded image, applies a grayscale contrast adjustment and inverts
dark backgrounds. The English model reads the image as a text block.
Word positions help preserve table columns. All values need review.

## Screenshot tests

From the project root with Python Playwright, Chromium and desktop
Tesseract installed, run `python3 tools/ocr/screenshot_examples.py`.
Pass `--chromium /path/to/chromium` if needed. This runs offline, using
synthetic website and chat images, a browser simulation of the Android
bitmap preparation and the app's English model. Use `--raw` to test the
original images directly. Use `--strict-ocr` to require exact matches for
every value. A known reading of 1.5 g as 1.59 in a two-column table is
reported separately only if the app also flagged the mismatch. Strict
mode counts this as an error. OCR results may vary by platform.

To check the Java layout, bounds and truncation logic, reuse the host
classpath and output directory from below and compile ScreenshotOcr.java
with LabelReader.java and tools/ocr/ScreenshotOcrTest.java. Run
`java -cp "$work:$cp" app.foodrings.local.ScreenshotOcrTest`.

On a phone, test a local screenshot with online photo estimates enabled,
exercise the crop handles and Reset, read once more with a tighter crop
and compare the serving, units and numbers before saving. Verify a
correction to an existing photo meal retains the original meal photo.

## Other image types

Nothing in LabelReader uses the network. The Android camera or gallery delivers an
upright image to the scan worker. For best results, fill the frame with the flat,
well-lit nutrition panel, barcode with side margins or just the itemized portion of a receipt.
Reading uses English character recognition and handles common bilingual Canadian
and US nutrition rows. It does not guarantee recognition of nutrition data on curved
containers or multiple columns. Confirm all numbers before saving.
Unknown amounts are omitted. If there is no printed gram weight the item remains
one serving. The barcode decoder handles EAN-8/13 and UPC-A/E and expands
UPC-E to UPC-A. Looking up a code is a separate action.

## Bundled dependencies

The locally prepared build uses the unmodified classes.jar and arm64-v8a shared objects from
[Tesseract4Android 4.9.0](https://jitpack.io/com/github/adaptech-cz/Tesseract4Android/tesseract4android/4.9.0/tesseract4android-4.9.0.aar),
[English tessdata_fast](https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/eng.traineddata) and
[ZXing 3.5.3](https://repo.maven.apache.org/maven2/com/google/zxing/core/3.5.3/core-3.5.3.jar).
See the notices and licenses in app/src/main/assets/ocr and app/src/main/assets/apache-2.txt.

| Artifact | SHA-256 |
|---|---|
| Tesseract4Android AAR | bce5d6413a1a5ae3d7240033fbbc851ba3217d0a08d9769400e17a077f42cb2a |
| English model | 7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2 |
| ZXing core | 8d8064c1636fdaef7189dd9055c7d59950a8940a12f2293956446ec3c109fd82 |

## Host checks

Run from the project root with a JDK, ANDROID_HOME set, and ANDROID_JSON
pointing to the host JAR of com.vaadin.external.google:android-json:0.0.20131108.vaadin1.
This test dependency does not ship in the app. For optional OCR integration checks
install ImageMagick, the DejaVu Sans font and Tesseract. The sample panel is synthetic.

```sh
work=$(mktemp -d)
cp="$ANDROID_JSON:$ANDROID_HOME/platforms/android-35/android.jar:app/libs/zxing-core-3.5.3.jar:app/libs/ocr/tesseract4android-4.9.0.jar"
javac -encoding UTF-8 -proc:none -cp "$cp" -d "$work" app/src/main/java/app/foodrings/local/LabelReader.java tools/ocr/LabelReaderTest.java
java -cp "$work:$cp" app.foodrings.local.LabelReaderTest
magick -background white -fill black -font DejaVu-Sans -pointsize 36 -bordercolor white label:"$(cat tools/ocr/panel.txt)" -border 25 "$work/panel.jpg"
tesseract "$work/panel.jpg" "$work/read" --tessdata-dir app/src/main/assets/ocr -l eng --psm 6
java -cp "$work:$cp" app.foodrings.local.LabelReaderTest "$work/read.txt"
```

The host checks do not exercise Android camera handoff or native Android code.
