"""Produce real GLB meshes from the archive or one local photograph."""

import contextlib
import io
import json
import sys
from pathlib import Path

import torch
from PIL import Image, ImageDraw
from texture import compose, project, align

ROOT = Path(__file__).resolve().parents[1]
MODELS = ROOT / "models"
sys.path.insert(0, str(MODELS / "Hunyuan3D-2"))
from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline


def load():
    torch.set_num_threads(4)
    folder = MODELS / "hunyuan3d-dit-v2-mini-turbo"
    pipe = Hunyuan3DDiTFlowMatchingPipeline.from_single_file(
        str(folder / "model.fp16.safetensors"),
        str(folder / "config.yaml"),
        device="cpu",
        dtype=torch.float16,
        use_safetensors=True,
    )
    # The upstream CPU offload hook expects this Diffusers-style registry.
    pipe.components = {
        name: getattr(pipe, name) for name in ("conditioner", "model", "vae")
    }
    pipe.enable_model_cpu_offload()
    pipe.device = torch.device("cuda")
    return pipe


def isolate(im, points):
    im = im.convert("RGBA")
    mask = Image.new("L", im.size)
    ImageDraw.Draw(mask).polygon(points, fill=255)
    im.putalpha(mask)
    return im


@torch.inference_mode()
def generate(pipe, im, seed=123, resolution=192):
    obj = pipe(
        image=im,
        num_inference_steps=5,
        octree_resolution=resolution,
        num_chunks=4000,
        generator=torch.Generator(device="cuda").manual_seed(seed),
        enable_pbar=False,
    )[0]
    if obj is None:
        raise ValueError("No surface found")
    obj = max(obj.split(only_watertight=False), key=lambda x: x.area)
    if len(obj.faces) > 45000:
        obj = obj.simplify_quadric_decimation(face_count=45000)
    obj.fix_normals()
    print(len(obj.faces), obj.extents, obj.volume, flush=True)
    pipe.vae.cpu()
    torch.cuda.empty_cache()
    return obj.export(file_type="glb", include_normals=True)


def segment(im):
    """Separate a single foreground subject. The uploaded file stays in memory."""
    import numpy as np
    import onnxruntime as ort

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 4
    session = ort.InferenceSession(
        str(MODELS / "isnet-general-use.onnx"), opts, providers=["CPUExecutionProvider"]
    )
    rgb = im.convert("RGB")
    tensor = np.asarray(rgb.resize((1024, 1024)), np.float32) / 255 - 0.5
    mask = session.run(
        None, {session.get_inputs()[0].name: tensor.transpose(2, 0, 1)[None]}
    )[0].squeeze()
    if not np.isfinite(mask).all() or np.ptp(mask) < 1e-5:
        raise ValueError("Empty mask")
    mask = (mask - mask.min()) / np.ptp(mask)
    if (mask > 0.5).mean() < 0.004:
        raise ValueError("No foreground")
    mask[mask < 0.35] = 0
    rgb.putalpha(Image.fromarray((mask * 255).astype("uint8")).resize(rgb.size))
    return rgb


def upload():
    # Redirect library progress messages away from the binary output.
    with contextlib.redirect_stdout(sys.stderr):
        with Image.open(
            io.BytesIO(sys.stdin.buffer.read(3 * 1024 * 1024)), formats=["JPEG"]
        ) as im:
            w, h = im.size
            if min(w, h) < 32 or max(w, h) > 1440 or max(w, h) > 5 * min(w, h):
                raise ValueError("Invalid photograph dimensions")
            subject = segment(im)
        import trimesh

        subject = subject.crop(subject.getbbox())
        raw = generate(load(), subject, resolution=144)
        obj = trimesh.load(io.BytesIO(raw), file_type="glb", force="mesh")
        mask = subject.getchannel("A")
        project(align(obj, mask), subject, mask, "Фото")
        data = obj.export(file_type="glb", include_normals=True)
    sys.stdout.buffer.write(data)


def archive(ids):
    records = json.loads((ROOT / "sculptures.json").read_text("utf-8-sig"))
    photos = json.loads((ROOT / "photos.json").read_text("utf-8-sig"))
    pipe = None
    for key in ids or records:
        record = records[key]
        photo = photos[int(key)]
        print(photo[0], flush=True)
        items = [record, *record.get("parts", [])]
        with Image.open(ROOT / "public" / photo[1].lstrip("/")) as im:
            raw = []
            for item in items:
                if item.get("profile") == "cup":
                    raw.append(None)
                    continue
                subject = isolate(im, item["polygon"])
                if item.get("crop", True):
                    subject = subject.crop(subject.getbbox())
                if pipe is None:
                    pipe = load()
                raw.append(
                    generate(
                        pipe,
                        subject,
                        item.get("seed", 123),
                        item.get("resolution", 192),
                    )
                )
            data = compose(im, items, raw)
        path = ROOT / "public" / "exhibits" / f"{key}.glb"
        temp = path.with_suffix(".tmp")
        temp.write_bytes(data)
        temp.replace(path)


if __name__ == "__main__":
    if sys.argv[1:] == ["--stdin"]:
        upload()
    else:
        archive(sys.argv[1:])
