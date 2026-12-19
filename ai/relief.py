"""Mercator relief tile for the square atlas, longitude -18..154, y -15..157."""

import numpy as np
from PIL import Image, ImageOps

im = Image.open("terrain/SR_50M.tif").convert("L")
lat = np.degrees(np.arctan(np.sinh(np.radians(np.linspace(157, -15, 5160)))))
a = np.asarray(im)[((90 - lat) * 30).astype(int), 4860:10020]
ImageOps.autocontrast(Image.fromarray(a), cutoff=0.15).save(
    "public/relief.webp", quality=88
)
