# On-device Qwen for FoodRings

The APK includes a 64-bit ARM JNI library and an optional local model manager.
Normal food logging, the built-in food catalogue and text import work without
the language model. The model is separate from the APK and diary backups.

## Setup and removal

1. In Ask FoodRings, select On phone, then Qwen setup.
2. On Wi-Fi choose Download model, and confirm the transfer. Keep the app
   open. Allow 1.2 GB of free storage for the model. The download sends an
   ordinary HTTPS request to Hugging Face and its file delivery hosts. They
   see the model being requested and the network address. No prompts or
   diary contents are sent. Offline only disables the download.
3. Alternatively, copy the official GGUF to Internal storage or Downloads
   and select Choose model file. The system picker requests local storage.
   For privacy FoodRings accepts Android's local storage, Media and Downloads
   document providers. Cloud drives and third-party providers are declined.
   Import creates a private copy, so allow room in addition to the original.
4. After verification, Qwen can answer offline. Use Remove model in Qwen
   settings to remove the app's copy. A separately downloaded original
   remains in Downloads until you remove it there.

Use only [Qwen2.5-1.5B-Instruct-GGUF Q4_K_M](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF/blob/main/qwen2.5-1.5b-instruct-q4_k_m.gguf).
The manager validates 1,117,320,736 bytes and SHA-256
`6a1a2eb6d15622bf3c96857206351ba97e1af16c30d7a74ee38970e434e9407e`
before replacing a local copy. The model is Apache-2.0.
FoodRings requests no account, payment or API credentials.

## What runs locally

Qwen.java serializes work across activities. foodqwen.cpp runs one ChatML
turn with a 2,048-token context, a maximum of 192 generated tokens and
four CPU threads. Models are memory mapped. A fresh context is used for
each question. Short follow-ups may include a previous exchange provided
by the chat screen. The library does not write chats or log prompts.
Stop or exit cancels inference. The app has no background download service
for Qwen. A stopped or incomplete model transfer must start over.

Estimates can be wrong or partial, especially for restaurant portions.
Ask for the portion, meal name and macros. Check the serving, actual food
and quantities in the nutrition editor. An offline model cannot look up
a current restaurant menu or confirm values. Hardware and operating-system
memory pressure affect availability and response time.

## Rebuilding the optional library

The public source archive excludes the compiled arm64-v8a library. Restore it locally from the original private archive or build it using the instructions below. The APK can be built without this optional library. Built-in local food answers still work, but Qwen inference requires it.
To regenerate the bundled library, use Linux x86-64 with NDK r27d,
CMake 3.31.6, Ninja 1.11.1 and llama.cpp release b8100. Run from the
FoodRings project root, keeping downloaded dependencies outside it.

```sh
work=$(mktemp -d)
curl -fL https://codeload.github.com/ggml-org/llama.cpp/tar.gz/refs/tags/b8100 -o "$work/llama.tar.gz"
echo "7c4ae3434b354b26c9d531be43963c3dab793234c6baf3f1d2a82d7e32343f34  $work/llama.tar.gz" | sha256sum -c -
tar -xzf "$work/llama.tar.gz" -C "$work"
export LLAMA_SRC="$work/llama.cpp-b8100"
export ANDROID_NDK="/absolute/path/to/android-ndk-r27d"
QWEN_BUILD_DIR="$work/android" bash tools/qwen/build-android.sh
```

The build uses Android API 28, static libc++, NEON-compatible baseline
arm64, 16 KiB ELF segment alignment and no OpenMP, OpenSSL or GPU backend.
JNI symbols bind to app.foodrings.local.Qwen. Review additional open
source notices in app/src/main/assets/qwen-license.txt.

## Checks

Run `python3 -B tools/qwen/QwenChecks.py` with Java 21 to exercise the
manager using temporary Android stubs. To also test a local import,
actual JNI generation, cancellation and removal without a phone, set
the following paths to your local NDK and official model and run these
additional commands using the same source tree as above.

```sh
mkdir -p "$work/include"
cp "$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/sysroot/usr/include/jni.h" "$work/include/"
cmake -S tools/qwen -B "$work/host" -G Ninja -DCMAKE_BUILD_TYPE=Release \
  -DLLAMA_SRC="$LLAMA_SRC" -DQWEN_TEST_JNI="$work/include"
cmake --build "$work/host" --target foodqwen -j 4
QWEN_GGUF="/absolute/path/to/qwen2.5-1.5b-instruct-q4_k_m.gguf" \
  QWEN_JNI_DIR="$work/host" python3 -B tools/qwen/QwenChecks.py
```

The extra test creates a temporary model copy. Neither test accesses a
network. Android hardware timing, memory pressure and picker behaviour
require separate device checks.
