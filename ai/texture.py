"""Fit each Hunyuan mesh to the annotated silhouette and embed its projected UV map."""

from io import BytesIO

import cv2
import numpy as np
import trimesh
from PIL import Image, ImageDraw
from scipy.ndimage import distance_transform_edt
from scipy.spatial.transform import Rotation


def align(mesh, mask):
    """Estimate the camera direction by matching the projected silhouette."""
    w, h = mask.size
    target = cv2.resize(np.asarray(mask), (64, 64)) > 128
    vertices = np.asarray(mesh.vertices)
    best = -np.inf
    for yaw in range(0, 360, 15):
        for pitch in (0, 12, 25, 40, -12):
            rot = Rotation.from_euler("yx", [yaw, pitch], degrees=True).as_matrix()
            xy = vertices @ rot[:2].T
            size = np.maximum(np.ptp(xy, axis=0), 1e-5)
            uv = ((xy - xy.min(axis=0)) / size * 63).astype(int)
            raster = np.zeros((64, 64), dtype=np.uint8)
            raster[63 - uv[:, 1], uv[:, 0]] = 1
            shape = (
                cv2.morphologyEx(raster, cv2.MORPH_CLOSE, np.ones((4, 4), np.uint8)) > 0
            )
            ratio = abs(np.log(size[0] * h / (size[1] * w)))
            score = (target & shape).sum() / (target | shape).sum() - 0.15 * ratio
            if score > best:
                best, pose = score, rot
    mesh.vertices = vertices @ pose.T
    mesh.apply_translation(-mesh.bounds.mean(axis=0))
    return mesh


def project(mesh, photo, mask, title):
    """Extend edge colours under the silhouette, keeping background pixels off the mesh."""
    import trimesh.visual as visual

    w, h = mask.size
    inside = np.asarray(mask) > 128
    edge = distance_transform_edt(~inside, return_distances=False, return_indices=True)
    rgb = np.asarray(photo.convert("RGB"))[tuple(edge)]
    texture = Image.fromarray(rgb)
    texture.thumbnail((1024, 1024), Image.Resampling.LANCZOS)
    positions = mesh.vertices[:, :2]
    uv = (positions - positions.min(axis=0)) / np.maximum(
        np.ptp(positions, axis=0), 1e-5
    )
    uv = (uv * [w - 1, h - 1] + 0.5) / [w, h]
    material = visual.material.PBRMaterial(
        name=title,
        baseColorTexture=texture,
        metallicFactor=0,
        roughnessFactor=0.87,
        doubleSided=True,
    )
    mesh.visual = visual.TextureVisuals(uv=uv, material=material)
    return mesh


def cup(width, height):
    """Regularize the thin rim and inner wall lost in the low-resolution scans."""
    profile = [
        (0, 0),
        (0.32, 0),
        (0.34, 0.04),
        (0.34, 0.11),
        (0.48, 0.15),
        (0.62, 0.22),
        (0.77, 0.33),
        (0.87, 0.45),
        (0.94, 0.58),
        (0.98, 0.72),
        (1, 0.84),
        (1, 0.89),
        (0.98, 0.90),
        (0.95, 0.89),
        (0.94, 0.79),
        (0.91, 0.66),
        (0.85, 0.54),
        (0.75, 0.42),
        (0.62, 0.31),
        (0.43, 0.23),
        (0.25, 0.19),
        (0, 0.18),
    ]
    mesh = trimesh.creation.revolve(profile, sections=96)
    mesh.apply_transform(
        trimesh.transformations.rotation_matrix(-np.pi / 2 + 0.32, [1, 0, 0])
    )
    mesh.apply_translation(-mesh.bounds.mean(axis=0))
    mesh.apply_scale(np.array([width, height, width]) / mesh.extents)
    return mesh


def compose(photo, items, raw):
    """Keep the objects in the original image plane. Depth is illustrative."""
    scene = trimesh.Scene()
    for i, (item, data) in enumerate(zip(items, raw, strict=True)):
        mask = Image.new("L", photo.size)
        ImageDraw.Draw(mask).polygon(item["polygon"], fill=255)
        box = mask.getbbox()
        crop = mask.crop(box)
        w, h = crop.size
        if item.get("profile") == "cup":
            mesh = cup(w, h)
        else:
            mesh = trimesh.load(BytesIO(data), file_type="glb", force="mesh")
            mesh = align(mesh, crop)
            if i and len(mesh.faces) > 18000:
                mesh = mesh.simplify_quadric_decimation(face_count=18000)
            depth = np.clip(
                mesh.extents[2] * h / mesh.extents[1], min(w, h) * 0.36, max(w, h) * 0.9
            )
            mesh.apply_scale(np.array([w, h, depth]) / mesh.extents)
        project(mesh, photo.crop(box), crop, item["title"])
        mesh.apply_translation(
            [
                (box[0] + box[2]) / 2,
                -(box[1] + box[3]) / 2,
                item.get("z", box[3] * 0.45),
            ]
        )
        scene.add_geometry(mesh, geom_name=item["title"], node_name=item["title"])
        for stick in item.get("sticks", []):
            x1, y1, x2, y2, radius = stick
            z = box[3] * 0.45 + mesh.extents[2] * 0.2
            rod = trimesh.creation.cylinder(
                radius=radius, segment=[[x1, -y1, z], [x2, -y2, z]]
            )
            rod.visual = trimesh.visual.TextureVisuals(
                uv=np.tile([0.5, 0.5], (len(rod.vertices), 1)),
                material=mesh.visual.material,
            )
            scene.add_geometry(rod)
    center = scene.bounds.mean(axis=0)
    scale = 2 / max(scene.extents)
    for part in scene.geometry.values():
        part.apply_translation(-center)
        part.apply_scale(scale)
    return scene.export(file_type="glb", include_normals=True)
