#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
T="${BUILD_TOOLS:-${ANDROID_HOME:-}/build-tools/35.0.0}"
SDK="${ANDROID_JAR:-${ANDROID_HOME:-}/platforms/android-35/android.jar}"
: "${FR_KEYSTORE:?Specify a private signing keystore in FR_KEYSTORE}"
: "${FR_PASS:?Set FR_PASS to its password}"
test -e "$SDK"
menu_args=()
if [[ "${FOODRINGS_LOCAL_MENUS:-0}" == 1 ]]; then menu_args+=(--private-menus); fi
python3 tools/public/prepare_assets.py --verify "${menu_args[@]}"
s=app/src/main
o=$(mktemp -d)
trap 'rm -rf "$o"' EXIT
mkdir -p "$o"/{res,classes,dex,gen}
assets="$s/assets"
if [[ "${FOODRINGS_LOCAL_MENUS:-0}" == 1 ]]; then
  mkdir -p "$o/assets"
  cp -a "$s/assets/." "$o/assets/"
  cp .local/menus/{foods.js,moremenus.js,scan-labels.tsv} "$o/assets/"
  assets="$o/assets"
fi
"$T/aapt2" compile --dir "$s/res" -o "$o/res"
"$T/aapt2" link --custom-package app.foodrings.local -o "$o/base.apk" -I "$SDK" --min-sdk-version 28 --target-sdk-version 35 --manifest "$s/AndroidManifest.xml" --java "$o/gen" -0 tflite -A "$assets" --auto-add-overlay "$o"/res/*.flat
mapfile -t deps < <(find app/libs -name '*.jar' | sort)
mapfile -t src < <(find "$o/gen" "$s/java" -name '*.java')
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$SDK" -cp "$(IFS=:;echo "${deps[*]}"):$T/core-lambda-stubs.jar" -proc:none -d "$o/classes" "${src[@]}"
(cd "$o/classes"; zip -qr ../code.jar .)
java -Xmx1700m -cp "$T/lib/d8.jar" com.android.tools.r8.D8 --release --min-api 28 --lib "$SDK" --output "$o/dex" "$o/code.jar" "${deps[@]}"
(cd "$o/dex"; zip -q ../base.apk *.dex)
if test -d "$s/jniLibs"; then cp -r "$s/jniLibs" "$o/lib"; (cd "$o"; zip -qr base.apk lib); fi
"$T/zipalign" -f -P 16 4 "$o/base.apk" "$o/aligned.apk"
mkdir -p out
OUT=out/FoodRings-1.8.2.apk
"$T/apksigner" sign --ks "$FR_KEYSTORE" --ks-pass env:FR_PASS --key-pass env:FR_PASS --out "$OUT" "$o/aligned.apk"
"$T/apksigner" verify --verbose --print-certs "$OUT"
"$T/zipalign" -c -P 16 4 "$OUT"
sha256sum "$OUT"
