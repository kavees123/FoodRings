#!/usr/bin/env bash
set -eu
cd "$(dirname "$0")"
: "${ANDROID_NDK:?Set ANDROID_NDK to the absolute path to NDK r27d}"
: "${LLAMA_SRC:?Set LLAMA_SRC to the absolute path to llama.cpp b8100}"
out="${QWEN_BUILD_DIR:-$(mktemp -d)}"
cmake -S "$PWD" -B "$out" -G Ninja -DCMAKE_TOOLCHAIN_FILE="$ANDROID_NDK/build/cmake/android.toolchain.cmake" \
  -DLLAMA_SRC="$LLAMA_SRC" -DANDROID_ABI=arm64-v8a -DANDROID_PLATFORM=android-28 \
  -DANDROID_STL=c++_static -DANDROID_SUPPORT_FLEXIBLE_PAGE_SIZES=ON -DCMAKE_BUILD_TYPE=Release
cmake --build "$out" --target foodqwen -j "${JOBS:-4}"
"$ANDROID_NDK/toolchains/llvm/prebuilt/linux-x86_64/bin/llvm-strip" --strip-unneeded "$out/libfoodqwen.so" -o ../../app/src/main/jniLibs/arm64-v8a/libfoodqwen.so
