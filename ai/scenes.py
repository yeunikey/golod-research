"""Run ByteDance DA3-Base on the archive images. Store a calibrated depth grid."""

import sys
from io import BytesIO
from pathlib import Path

import numpy as np
import onnxruntime as ort
from PIL import Image


def load_model():
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 5
    return ort.InferenceSession(
        "models/da3.onnx", opts, providers=["CPUExecutionProvider"]
    )


def reconstruct(model, pic):
    w, h = pic.size
    data = (
        np.asarray(pic.resize((504, 504), Image.Resampling.BILINEAR), np.float32) / 255
    )
    tensor = (
        ((data - [0.485, 0.456, 0.406]) / [0.229, 0.224, 0.225])
        .transpose(2, 0, 1)[None]
        .astype("float32")
    )
    depth, conf, K = model.run(["depth", "depth_conf", "intrinsics"], {"image": tensor})
    depth, conf, K = depth.squeeze(), conf.squeeze(), K.squeeze()
    assert np.all(np.isfinite(depth)) and depth.min() > 0 and K[0, 0] > 0
    # Keep the aspect ratio of the original. One sample per pixel up to 384 px.
    nx, ny = [round(n * min(1, 384 / max(w, h))) for n in (w, h)]
    z = np.array(Image.fromarray(depth).resize((nx, ny), Image.Resampling.BILINEAR))
    certainty = np.array(
        Image.fromarray(conf).resize((nx, ny), Image.Resampling.BILINEAR)
    )
    # Normalize to the median viewing distance. No real-world units are implied.
    z /= np.median(z)
    calib = np.diag([nx / 504, ny / 504, 1.0]) @ K
    header = [nx, ny, calib[0, 0], calib[1, 1], calib[0, 2], calib[1, 2]]
    return (
        np.array(header, dtype="<f4").tobytes()
        + z.astype("<f4").tobytes()
        + (certainty >= np.percentile(certainty, 2)).astype("uint8").tobytes()
    )


def prepare():
    model = load_model()
    for i, name in enumerate(
        ["photo0.png", "photo1.png", "photo2.png", "image1.png", "image2.png"]
    ):
        pic = Image.open(Path("public") / name).convert("RGB")
        Path(f"public/scene{i}.bin").write_bytes(reconstruct(model, pic))


if __name__ == "__main__":
    if "--stdin" in sys.argv:
        image = Image.open(
            BytesIO(sys.stdin.buffer.read(3 * 1024 * 1024)), formats=["JPEG"]
        )
        if (
            min(image.size) < 32
            or max(image.size) > 1600
            or max(image.size) / min(image.size) > 5
        ):
            raise ValueError("Unsupported dimensions")
        sys.stdout.buffer.write(reconstruct(load_model(), image.convert("RGB")))
    else:
        prepare()
