# FoodRings

A local-first Android meal and nutrition diary with configurable home-screen widgets, food recognition, text and screenshot import, and optional AI-assisted research.

**Source release:** 1.8.2 · **Android:** 9+ (API 28), arm64-v8a · **Target SDK:** 35

![Example home-screen widget with synthetic demonstration values](app/src/main/res/drawable-xhdpi/food_widget_orbit.png)

## Features

- Log meals by manual entry, text search, camera/gallery, barcode or pasted nutrition text.
- Review calories, macros, micronutrients, portions and implausible combinations before saving.
- On-device image classification and screenshot/label OCR using separately prepared runtime assets.
- Built-in generic food catalogue using USDA, Health Canada and UK CoFID datasets. Restaurant names, saved orders, user-entered nutrition and online lookup remain supported.
- Ask AI with built-in local answers, optional on-device Qwen, or explicit browser handoffs to ChatGPT, Gemini, Claude and Qwen. Import or compare answers locally.
- Transparent or opaque widgets with rings, bars, colour themes, nutrient totals and shortcuts.
- Local favourites, meal history, repeat suggestions, reminders and an offline-only switch.
- No account, paid API key or subscription required by FoodRings itself. External providers may set their own access conditions or ask for sign-in.

This project estimates nutrition. Food recognition does not determine precise ingredients, allergens or portion weights. Review all values before using them.

## Architecture

| Layer | Implementation |
| --- | --- |
| Android UI | Java activity, local WebView and Android AppWidgets |
| Presentation | Bundled HTML, JavaScript, CSS and Lucide icons |
| Storage | App-private JSON diary, retention and privacy controls |
| Offline recognition | LiteRT classifiers; Tesseract OCR and ZXing barcode decoding |
| Optional local chat | Qwen GGUF with llama.cpp JNI |
| Online requests | Native HTTPS, explicit user actions and privacy log |
| Verification | Node assertions, Java host tests, Python and Playwright simulations |

The WebView serves bundled assets and does not embed external AI websites. The JavaScript bridge connects the local interface to native Android features.

## Public source distribution

This repository is a source-only edition of the FoodRings 1.8.2 personal release.

- No APKs, signing keys, signing passwords, personal diary, AI conversations or meal photographs are distributed.
- Compiled libraries, classifier weights and OCR model files are prepared locally. They are covered by the asset manifest and Git ignore rules.
- Commercial restaurant menu snapshots are excluded pending a redistribution-rights review. Public builds have no preloaded chain-specific menu tables. Generic search, restaurant logging and online/manual research still work.
- The optional native Qwen build and private menu overlay can be installed locally using the instructions below.
- The original release and any existing phone installation are unchanged.

## Build locally

See [INSTALL.txt](INSTALL.txt) for complete instructions. Linux, Python 3.10+, JDK 17 or 21, Android SDK Platform 35, Build Tools 35.0.0, Bash and zip are required.

### 1. Prepare runtime assets

Choose one of these approaches.

**From the original private FoodRings-1.8.2-source.zip** (if already available):

```bash
python3 tools/public/prepare_assets.py --from-archive /path/to/FoodRings-1.8.2-source.zip
```

This copies only the exact hash-verified runtime assets. It never imports keys, journals or backup files.

**From upstream public artifacts**:

```bash
python3 tools/public/prepare_assets.py --fetch
```

The helper downloads versioned runtime artifacts and verifies the extracted bytes against the manifest. If a host changes its download behavior, retrieve the artifacts in [the manifest](tools/public/assets.json) yourself, save them under the specified filenames in a local folder and run:

```bash
python3 tools/public/prepare_assets.py --downloads /path/to/downloads
```

The upstream download path is documented but was not live-tested when preparing this source edition. The exact original-release restore path was tested.

For on-device Qwen, rebuild the optional native library using [tools/qwen/README.md](tools/qwen/README.md) or restore it from the original source archive. Without it, built-in local answers and browser imports remain available. The separate Qwen model is downloaded only when the app user requests it.

### 2. Use a private signing key

For a new independent build, create a keystore outside the repository. Keep your original application key if maintaining an existing compatible installation.

```bash
export ANDROID_HOME="/path/to/android-sdk"
export FR_KEYSTORE="$HOME/foodrings-private.p12"

# Run once, only if creating a new signing identity.
keytool -genkeypair -keystore "$FR_KEYSTORE" -storetype PKCS12 \
  -alias foodrings -keyalg RSA -keysize 3072 -validity 10000 \
  -dname "CN=FoodRings local build"

read -r -s -p 'Signing password: ' FR_PASS
export FR_PASS
bash build.sh
unset FR_PASS
```

The build verifies runtime assets, signs the APK, checks the signature and ZIP alignment, and writes to ignored `out/`. The environment variables must stay local.

**Installation caution:** a build signed with a different certificate cannot update an existing FoodRings AI installation. Use an emulator or separate test device for development. Export any existing diary before changing app signatures. Never uninstall an existing app just to make a test build install.

### 3. Optional original menu data for local use

For owners of the original private source archive:

```bash
python3 tools/public/prepare_assets.py \
  --from-archive /path/to/FoodRings-1.8.2-source.zip --private-menus
FOODRINGS_LOCAL_MENUS=1 bash build.sh
```

The exact original menu-bearing assets are stored in ignored `.local/menus/` and staged only into that local build. The committed catalogue remains unchanged. Keep those files and APKs that contain the original restaurant snapshots private unless the necessary distribution rights are established.

## Publish the code

See [GitHub publishing instructions](docs/GITHUB.md). Keep private artifacts out of Git.

## Tests

Fast checks run without Android, accounts, dependency downloads or internet access:

```bash
python3 tools/public/check_tree.py
bash tools/public/test.sh
```

See the relevant `tools/` README files for Java, OCR, classifier, widget, Qwen and Playwright checks. Browser tests use synthetic diaries and menu fixtures; real device data is unnecessary. A working Chromium executable is required to run them.

## Data and privacy

[Privacy](docs/PRIVACY.md) · [Security](SECURITY.md) · [Third-party notices](THIRD_PARTY_NOTICES.md)

The original app retains a seven-day diary and up to ten days of recent food suggestions, with separately retained favorites. Local AI messages expire after 24 hours. Automatically generated backups are disabled. User-created exports are unencrypted and may contain personal data.

## License

The original FoodRings application code and original documentation are offered under [MIT](LICENSE). Third-party code, icons, datasets, labels, models and dependencies retain their own licenses; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). Brand names are mentioned only to identify services or food sources. No endorsement or affiliation is implied.
