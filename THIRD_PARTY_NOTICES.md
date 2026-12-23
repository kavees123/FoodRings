# Third-party components and data

The root MIT license applies to original FoodRings code and documentation. It does not replace the following licenses. The referenced notices and origin information must remain with derived distributions when required.

## Food datasets included in the public source

| Dataset | Source / reuse information |
| --- | --- |
| USDA FoodData Central, FNDDS 2021–2023, release 2024-10-31 | U.S. Department of Agriculture, Agricultural Research Service. [FoodData Central](https://fdc.nal.usda.gov/). USDA makes the data available for public use and requests source acknowledgement. |
| Canadian Nutrient File, Health Canada, 2015 | Adapted from Health Canada. [User guide and conditions of use](https://www.canada.ca/en/health-canada/services/food-nutrition/healthy-eating/nutrient-data/canadian-nutrient-file-compilation-canadian-food-composition-data-users-guide.html). [Open Government Licence – Canada](https://open.canada.ca/en/open-government-licence-canada). The adaptation is unofficial and does not imply endorsement. |
| McCance and Widdowson's Composition of Foods Integrated Dataset (CoFID), 2021 | Public Health England, © Crown copyright 2021. Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). [Dataset](https://www.gov.uk/government/publications/composition-of-foods-integrated-dataset-cofid). |

The generic data are selected and reformatted in `foods.js` and `world.js`. FoodRings adds approximate servings, recipes and search aliases. The data retain their separate reuse conditions. See [nutrition builder](tools/nutrition/README.md) and [world builder](tools/world/README.md).

## Included icons, labels and source notices

- **Lucide**: ISC and MIT terms for applicable portions. [License file](app/src/main/assets/lucide-license.txt).
- **Google AIY Food V1 and MediaPipe EfficientNet-Lite0 model labels**: source attribution and Apache-2.0 notice are in [offline NOTICE](app/src/main/assets/offline/NOTICE.txt) and [offline LICENSE](app/src/main/assets/offline/LICENSE.txt).
- **Widget preview**: original design with fictional demonstration values. It does not represent a personal diary.

## Runtime artifacts installed locally

The public repository deliberately excludes JARs, native shared libraries, TFLite weights, OCR trained data and the optional Qwen GGUF. The exact component versions, links and SHA-256 values used by the preparation helper are listed in [assets.json](tools/public/assets.json).

| Component | Upstream license information |
| --- | --- |
| LiteRT 1.4.1 / LiteRT API 1.4.1 | [Google LiteRT](https://github.com/google-ai-edge/LiteRT), Apache-2.0 and bundled third-party notices |
| AIY Food V1 v1 | [Google AIY model](https://www.kaggle.com/models/google/aiy/tfLite/vision-classifier-food-v1/1); source release labels/notice retained |
| EfficientNet-Lite0 INT8 v1 | [MediaPipe model](https://storage.googleapis.com/mediapipe-models/image_classifier/efficientnet_lite0/int8/1/efficientnet_lite0.tflite); source release labels/notice retained |
| Tesseract4Android 4.9.0, Tesseract, English tessdata_fast | [Tesseract4Android](https://github.com/adaptech-cz/Tesseract4Android), [Tesseract OCR](https://github.com/tesseract-ocr/tesseract), [tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast), Apache-2.0 and associated native library terms |
| Leptonica, IJG JPEG, libpng | [OCR notice and individual licenses](app/src/main/assets/ocr/NOTICE.txt), Leptonica, IJG and libpng terms |
| ZXing Core 3.5.3 | [ZXing](https://github.com/zxing/zxing), Apache-2.0 and [notice](app/src/main/assets/ocr/zxing-NOTICE.txt) |
| llama.cpp b8100 and its native dependencies | [llama.cpp](https://github.com/ggml-org/llama.cpp), MIT and other included notices in [qwen-license.txt](app/src/main/assets/qwen-license.txt) |
| Qwen2.5-1.5B-Instruct-GGUF Q4_K_M | [Qwen official model](https://huggingface.co/Qwen/Qwen2.5-1.5B-Instruct-GGUF), Apache-2.0 according to the model's published metadata |

See [Apache-2.0](app/src/main/assets/apache-2.txt). Upstream terms can vary by artifact/version. Review current permissions and provenance before distributing an APK containing prepared dependencies.

## Online data and third-party services

- Open Food Facts contributors: [ODbL](https://opendatacommons.org/licenses/odbl/1-0/). The app requests product data at runtime. Signed-in sessions or API credentials are not distributed.
- Photon by komoot / OpenStreetMap contributors: [OpenStreetMap attribution and ODbL](https://www.openstreetmap.org/copyright). Restaurant/place results are requested at runtime.
- The online image recognizers and browser-based AI providers are external services. No availability, free-use quota, accuracy or right to redistribute their content is guaranteed.

The commercial restaurant-menu snapshots from the earlier personal release are absent. No permission to redistribute those tables is implied. The source references remain in the optional menu documentation, and fixture tests use fictional menus.
