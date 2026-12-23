# Offline recognition

The built app uses two quantized models and the LiteRT Java interpreter. The public source archive omits their binaries. It
requires no setup, account, or model download on the device. The Android
implementation targets a 64-bit ARM phone. It first checks a small set of
high-confidence produce and generic food labels using EfficientNet-Lite0.
For other meals it uses AIY Food V1. Single-dish photos with the dish in the
centre of the frame work best. On a mixed plate, the top label might be one
side dish, a visually similar food, or something unrelated. User confirmation
is needed. No nutritional values come from either classifier.

The local workflow is independent of either online API. Turning off online
meal recognition before selecting a photo keeps the recognition on the phone.
The outer Android activity handles user preferences and camera permissions.

## Files

Prepare the following versioned components locally using the root setup instructions. File names of model
and runtime assets have been shortened. See the offline assets directory for
the attribution and licence, and verify.sha256 for exact checksums.

- [Google AIY Food V1](https://www.kaggle.com/models/google/aiy/tfLite/vision-classifier-food-v1/1).
  The tensor input is a 192 by 192 RGB unsigned byte array. AIY has a separate
  TensorFlow Hub desktop variant with different input preprocessing. Read
  tensor properties from the TFLite model when testing. The app reads the
  English labels extracted from the embedded probability-labels-en.txt.
- [MediaPipe EfficientNet-Lite0](https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite).
  The input is a 224 by 224 RGB unsigned byte array. Labels are a copy of
  labels_without_background.txt in the model archive.
- [LiteRT 1.4.1](https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/litert/1.4.1/litert-1.4.1.aar)
  and [LiteRT API 1.4.1](https://dl.google.com/dl/android/maven2/com/google/ai/edge/litert/litert-api/1.4.1/litert-api-1.4.1.aar).
  Both AARs supply classes.jar. The native library is the LiteRT AAR's arm64-v8a
  libtensorflowlite_jni.so. Its load segments have a 16 KB alignment.

## Check the model files

Run the following from the repository root on a development machine with
Python 3.12, numpy, Pillow and ai-edge-litert. It checks label identity,
tensor types and dimensions, loads both models, and runs an inference.
An optional local photo path prints each model's three strongest raw matches.
The scores are uncalibrated. No photo is sent anywhere by the test.

```sh
sha256sum -c tools/offline/verify.sha256
python3 tools/offline/smoke.py
python3 tools/offline/smoke.py path/to/dish.jpg
```

The test verifies model assets on the host. The actual Java call, camera
pipeline and native loading still need a physical Android check.
