"""Check only FoodRings' two on-device model assets. No network access."""
import sys
import zipfile
from pathlib import Path

import numpy as np
from ai_edge_litert.interpreter import Interpreter
from PIL import Image, ImageOps

ASSETS = Path(__file__).resolve().parents[2] / "app/src/main/assets/offline"
MODELS = (
    ("produce", "labels_without_background.txt", 224, 1000),
    ("dishes", "probability-labels-en.txt", 192, 2024),
)


def evaluate(image):
    for model, labels_key, side, labels_count in MODELS:
        path = ASSETS / (model + ".tflite")
        labels_data = (ASSETS / (model + ".txt")).read_bytes()
        with zipfile.ZipFile(path) as z:
            assert z.read(labels_key) == labels_data
        labels = labels_data.decode().splitlines()
        assert len(labels) == labels_count and all(labels)
        engine = Interpreter(model_path=str(path), num_threads=2)
        engine.allocate_tensors()
        x, = engine.get_input_details()
        y, = engine.get_output_details()
        assert tuple(x["shape"]) == (1, side, side, 3)
        assert tuple(y["shape"]) == (1, labels_count)
        assert x["dtype"] == y["dtype"] == np.uint8
        assert y["quantization"] == (1 / 256, 0)
        crop = min(image.size)
        l, t = ((s - crop) // 2 for s in image.size)
        frame = image.transform(
            (side, side), Image.Transform.EXTENT, (l, t, l + crop, t + crop),
            Image.Resampling.BILINEAR
        )
        engine.set_tensor(x["index"], np.asarray(frame)[None])
        engine.invoke()
        result = engine.get_tensor(y["index"])[0]
        assert result.max() > 0
        top = [(labels[i], int(result[i])) for i in np.argsort(result)[-3:][::-1]]
        print(model, "OK", top if len(sys.argv) > 1 else "")


if __name__ == "__main__":
    if len(sys.argv) == 1:
        evaluate(Image.new("RGB", (384, 512), color=(32, 68, 92)))
    else:
        for p in sys.argv[1:]:
            print(Path(p).name)
            with Image.open(p) as photo:
                evaluate(ImageOps.exif_transpose(photo).convert("RGB"))
