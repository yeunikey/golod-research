"""Cache geospatial source files for the printed atlas. No browser requests."""

import shutil
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.request import urlopen

CACHE = Path("terrain/sources")
CACHE.mkdir(parents=True, exist_ok=True)


def retrieve(item):
    name, url = item
    dest = CACHE / name
    if dest.exists():
        return
    for attempt in range(4):
        try:
            with (
                urlopen(url, timeout=120) as response,
                dest.with_suffix(".part").open("wb") as out,
            ):
                shutil.copyfileobj(response, out)
                if out.tell() != int(
                    response.headers.get("content-length", out.tell())
                ):
                    raise ValueError("incomplete file")
            dest.with_suffix(".part").replace(dest)
            return
        except Exception:
            if attempt == 3:
                raise
            time.sleep(2**attempt)


if __name__ == "__main__":
    requests = [
        ("eco.zip", "https://storage.googleapis.com/teow2016/Ecoregions2017.zip")
    ]
    for name in [
        "admin_0_countries",
        "rivers_lake_centerlines",
        "lakes",
        "lakes_historic",
        "geography_regions_polys",
        "ocean",
    ]:
        kind = "cultural" if name.startswith("admin") else "physical"
        requests.append(
            (
                name + ".zip",
                f"https://naturalearth.s3.amazonaws.com/10m_{kind}/ne_10m_{name}.zip",
            )
        )
    for x in range(76, 99):
        for y in range(36, 52):
            requests.append(
                (
                    f"z7-{x}-{y}.tif",
                    f"https://s3.amazonaws.com/elevation-tiles-prod/geotiff/7/{x}/{y}.tif",
                )
            )
    with ThreadPoolExecutor(8) as pool:
        for i, _ in enumerate(pool.map(retrieve, requests)):
            if i % 40 == 0:
                print(i + 1, "of", len(requests), flush=True)
