"""Compile projected vector paths, elevation shading and symbol locations.

Run from the repository root after fetch.py. Coordinates throughout are pixels
relative to the north-west corner of the first 512-sample Mapzen GeoTIFF.
"""

import json
import math
import warnings
from pathlib import Path

import numpy as np
import rasterio as rio
import shapefile
import shapely
from rasterio.errors import NotGeoreferencedWarning
from rasterio.features import rasterize
from scipy import ndimage as nd
from shapely.geometry import shape
from shapely.ops import clip_by_rect

warnings.filterwarnings("ignore", category=NotGeoreferencedWarning)
src = Path("terrain/sources")
out = Path("public/geo")
out.mkdir(exist_ok=True, parents=True)
W, H = 23 * 512, 16 * 512
STEP = 65536 / 360
WEST, NORTH = 33.75, 78.75


def lat(y):
    return math.degrees(math.atan(math.sinh(math.radians(y))))


def project(vertices):
    x = (vertices[:, 0] - WEST) * STEP
    y = (NORTH - np.degrees(np.arcsinh(np.tan(np.radians(vertices[:, 1]))))) * STEP
    return np.column_stack([x, y])


def features(name):
    bounds = (
        WEST - 0.4,
        lat(NORTH - H / STEP) - 0.4,
        WEST + W / STEP + 0.4,
        lat(NORTH) + 0.4,
    )
    with shapefile.Reader(str(src / (name + ".zip")), encodingErrors="replace") as data:
        for item in data.iterShapeRecords(bbox=bounds):
            g = clip_by_rect(shape(item.shape), *bounds)
            if not g.is_empty:
                yield item.record, shapely.transform(g, project)


def paths(g):
    if g.is_empty:
        return ""
    if hasattr(g, "geoms"):
        return "".join(paths(p) for p in g.geoms)
    if g.geom_type == "Polygon":
        return paths(g.exterior) + "".join(paths(p) for p in g.interiors)
    if not hasattr(g, "coords"):
        return ""
    return (
        "M"
        + " ".join(f"{x:.1f},{y:.1f}" for x, y in g.coords)
        + ("Z" if g.is_ring else "")
    )


def webp(name, rgb, quality):
    with rio.open(
        out / (name + ".webp"),
        "w",
        driver="WEBP",
        width=rgb.shape[1],
        height=rgb.shape[0],
        count=3,
        dtype="uint8",
        quality=quality,
    ) as dst:
        dst.write(rgb.transpose(2, 0, 1))


def paper():
    rng = np.random.default_rng(1925)
    grain = rng.normal(0, 1, (384, 384))
    cloud = nd.gaussian_filter(grain, 14, mode="wrap")
    values = np.clip(142 + 42 * grain + cloud * 900, 0, 255).astype("uint8")
    webp("paper", np.repeat(values[..., None], 3, axis=2), 78)


def backdrop():
    """Continue the vegetation washes to the edges of the small-scale atlas."""

    def pixels(coords):
        x, y = coords.T
        m = np.degrees(np.arcsinh(np.tan(np.radians(y))))
        return np.column_stack(((x + 18) * 15, (157 - m) * 15))

    def fills():
        bounds = (-18, lat(-15), 154, lat(157))
        with shapefile.Reader(str(src / "eco.zip"), encodingErrors="replace") as data:
            for item in data.iterShapeRecords(bbox=bounds):
                g = clip_by_rect(shape(item.shape), *bounds)
                if not g.is_empty:
                    forest = item.record.BIOME_NUM in [1, 2, 3, 4, 5, 6, 14]
                    steppe = item.record.BIOME_NUM in [7, 8, 9, 11]
                    desert = item.record.BIOME_NUM == 13
                    yield (
                        shapely.transform(g, pixels),
                        1 if forest else 2 if steppe else 3 if desert else 0,
                    )

    classes = rasterize(fills(), out_shape=(2580, 2580), dtype="uint8")
    palette = np.array(
        [[255, 255, 255], [220, 234, 219], [250, 249, 230], [255, 247, 209]],
        dtype="uint8",
    )
    wash = nd.gaussian_filter(palette[classes], (8, 8, 0))
    webp("wash", wash, 89)


def geography():
    lines = {
        "border": "",
        "kaz": "",
        "rivers": "",
        "streams": "",
        "sea": "",
        "lakes": "",
    }
    # Natural Earth splits the leased cosmodrome out as a separate admin
    # feature. Its perimeter does not belong on this historical sheet.
    parts = []
    for record, g in features("admin_0_countries"):
        if record.ADM0_A3 in {"KAZ", "KAB"}:
            parts.append(g)
        else:
            lines["border"] += paths(g.simplify(0.5))
    kaz = shapely.union_all(parts)
    lines["kaz"] = paths(kaz)
    waters = []
    for dataset in ["ocean", "lakes", "lakes_historic"]:
        for f, g in features(dataset):
            if dataset == "lakes_historic" and f.name != "Aral Sea":
                continue
            if dataset == "lakes" and (
                "Aral Sea" in f.name
                or f.name in {"Barsakelmes Lake", "Sarygamysh Köli", "Aydar Ko‘l"}
                or (f.year > 1933 and f.name != "Lake Zaysan")
            ):
                continue
            waters.append(g)
            lines["sea" if dataset == "ocean" else "lakes"] += paths(g.simplify(0.32))
    for f, g in features("rivers_lake_centerlines"):
        if "Canal" in f.featurecla:
            continue
        lines[
            "rivers"
            if f.scalerank <= 5
            or f.name in ["Syr Darya", "Ile", "Ertis", "Esil", "Irtysh"]
            else "streams"
        ] += paths(g.simplify(0.32))
    # Category IDs: 1 steppe, 2 semi-desert, 3 desert, 4 forest, 5 forest
    # steppe, 6 high mountain, 7 riparian woodland, 8 water.
    regions = []
    for f, g in features("eco"):
        name = f.ECO_NAME.lower()
        if "riparian" in name:
            k = 7
        elif "forest steppe" in name:
            k = 5
        elif f.BIOME_NUM in [4, 5, 6]:
            k = 4
        elif f.BIOME_NUM in [10, 11]:
            k = 6
        elif "semi-desert" in name:
            k = 2
        elif f.BIOME_NUM == 13:
            k = 3
        else:
            k = 1
        regions.append((g, k))
    classes = rasterize(
        regions + [(g, 8) for g in waters], out_shape=(H, W), dtype="uint8"
    )
    focus = rasterize([(kaz, 1)], out_shape=(H, W), dtype="uint8")
    (out / "lines.json").write_text(json.dumps(lines, separators=(",", ":")))
    return classes, focus


def hypsometry():
    heights = np.empty((H, W), np.int16)
    for y in range(16):
        for x in range(23):
            with rio.open(src / f"z7-{x + 76}-{y + 36}.tif") as tile:
                heights[y * 512 : y * 512 + 512, x * 512 : x * 512 + 512] = tile.read(1)
    return heights


def symbols(z, kind):
    # One sample per 8x8 cells. Select prominent peaks rather than placing
    # mountains on all high ground, including perfectly flat plateaux.
    data = z.reshape(H // 8, 8, W // 8, 8)
    hi = data.max(axis=(1, 3))
    lo = data.min(axis=(1, 3))
    height = nd.uniform_filter(hi.astype("f"), size=9)
    prominence = hi - height
    dry = nd.distance_transform_edt(kind[4::8, 4::8] != 8)
    rng = np.random.default_rng(1932)
    stamps = []
    for tier, step in enumerate((38, 18, 9)):
        eligible = (
            (hi > 600)
            & (prominence > np.array([180, 115, 83])[tier])
            & (dry >= step * 0.16)
        )
        score = np.where(eligible, prominence + 0.10 * hi, -1)
        peaks = (score > 0) & (
            nd.maximum_filter(score, size=(step + 3, step + 9)) == score
        )
        for j, i in zip(*np.where(peaks)):
            y, x = np.unravel_index(
                np.argmax(z[j * 8 : j * 8 + 8, i * 8 : i * 8 + 8]), (8, 8)
            )
            stamps.append([int(i * 8 + x), int(j * 8 + y), 9, int(hi[j, i]), tier])
    # Scatter clustered strokes only on suitable terrain. The common seed
    # keeps every level stable when the camera moves.
    for tier, side in enumerate([14, 8, 5]):
        for y in range(1, len(hi) - side, side):
            for x in range(1, hi.shape[1] - side, side):
                i, j = x + rng.integers(side), y + rng.integers(side)
                k = int(kind[j * 8 + 4, i * 8 + 4])
                if (
                    k not in [1, 2, 3, 4, 5, 7]
                    or dry[j, i] < side * 0.42
                    or hi[j, i] - lo[j, i] > 190
                ):
                    continue
                if rng.random() > [0, 0.46, 0.29, 0.45, 0.42, 0.36, 0, 0.53][k]:
                    continue
                stamps.append([int(i * 8 + 4), int(j * 8 + 4), k, int(hi[j, i]), tier])
    # Compact binary table of positions and local terrain type.
    np.asarray(stamps, dtype="<i2").tofile(out / "symbols.bin")
    print("symbols", len(stamps), flush=True)


def paint(heights, kind, focus):
    # Warm mineral inks, with the surrounding countries printed paler.
    palette = np.array(
        [
            [232, 213, 176],
            [218, 211, 160],
            [234, 207, 153],
            [243, 201, 129],
            [165, 180, 137],
            [194, 199, 149],
            [224, 206, 180],
            [172, 193, 150],
            [134, 176, 178],
        ],
        np.float32,
    )
    overview = np.empty((H // 4, W // 4, 3), "uint8")
    # Bound the amount of working memory on the rendering machine.
    for row in range(8):
        start, end = 1024 * row, 1024 * (row + 1)
        lo = max(0, start - 160)
        span = slice(lo, end + 160)
        cut = slice(start - lo, end - lo)
        z = np.maximum(heights[span].astype("f"), -36)
        cat = kind[span]
        base = palette[cat]
        # Smooth only the tint at ecotones. Preserve rivers and coasts.
        for size in [29, 33, 43]:
            nd.uniform_filter(base, size=(size, size, 1), output=base)
        inside = focus[span].astype("f")
        nd.uniform_filter(inside, size=81, output=inside)
        alpine = np.clip((z - 850) / 2600, 0, 1)
        relief = np.zeros_like(z)
        for sigma, weight in [(1.1, 0.42), (4, 0.34), (12, 0.24)]:
            level = nd.gaussian_filter(z, sigma)
            sy, sx = np.gradient(level)
            relief += np.tanh((sx + sy) * 0.021) * weight
        steep = nd.uniform_filter(np.abs(relief), size=9)
        # Fine engraved elevation lines, restricted to steep land.
        distance = np.abs((level + 125) % 250 - 125)
        contour = np.exp(-np.square(distance / 15)) * np.minimum(steep * 3, 1)
        grain = np.random.default_rng(1919 + row).normal(0, 2.4, z.shape).astype("f")
        light = relief * 55 - contour * 14 + grain
        for c in range(3):
            channel = base[:, :, c]
            channel += (np.array([231, 213, 178], dtype="f")[c] - channel) * (
                0.57 * (1 - inside)
            )
            channel += (np.array([242, 234, 212], dtype="f")[c] - channel) * alpine
            channel += light
            channel[cat == 8] = palette[8, c] + grain[cat == 8] * 0.5
        rgb = np.clip(base[cut], 0, 255).astype("uint8")
        overview[row * 256 : row * 256 + 256] = rgb.reshape(256, 4, W // 4, 4, 3).mean(
            axis=(1, 3)
        )
        for col, x in enumerate(range(0, W, 1024)):
            webp(f"{col}-{row}", rgb[:, x : x + 1024], 85)
        print("terrain band", row + 1, flush=True)
    webp("overview", overview, 91)


if __name__ == "__main__":
    paper()
    backdrop()
    cover, inside = geography()
    z = hypsometry()
    symbols(z, cover)
    paint(z, cover, inside)
