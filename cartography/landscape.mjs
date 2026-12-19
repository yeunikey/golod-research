import { plates } from "./engraving.mjs";

// The regional sheet starts at tile (76,36) in the z7 GeoTIFF grid. The
// fallback world map and all event coordinates use this same Mercator origin.
const density = 65536 / 360,
  west = 33.75 + 18,
  north = 157 - 78.75;
const W = 11776,
  H = 8192;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const radians = Math.PI / 180;
const latitude = (m) => Math.atan(Math.sinh(m * radians)) / radians;

function positions(raw) {
  const data = new Int16Array(raw),
    seen = new Set(),
    items = [[], [], []];
  for (let n = 0; n < data.length; n += 5) {
    const x = data[n],
      y = data[n + 1],
      type = data[n + 2],
      elevation = data[n + 3],
      level = data[n + 4];
    if (type === 9) {
      const key = x + W * y;
      if (seen.has(key)) continue;
      seen.add(key);
    }
    const seed = (x * 193 + y * 971) % 13;
    items[level].push({
      x,
      y,
      kind:
        type !== 9 ? type : elevation > 3000 ? 10 : elevation < 1400 ? 11 : 9,
      elevation,
      seed,
    });
  }
  return items;
}

function updateScale(el, v, w, h) {
  const lat = latitude(157 - (h * 0.5 - v.y) / v.d);
  const perDegree = 111.31949 * Math.cos(lat * radians);
  const max = ((w < 700 ? 78 : 116) * perDegree) / v.d;
  const base = 10 ** Math.floor(Math.log10(max));
  const km = base * (max >= 5 * base ? 5 : max >= 2 * base ? 2 : 1);
  el.style.width = (km * v.d) / perDegree + "px";
  const label = km + " км";
  if (el.firstElementChild.textContent !== label)
    el.firstElementChild.textContent = label;
}

// Pre-ink the wavelets once. Tiling this small repeat is cheaper than
// rebuilding, clipping and stroking two viewport-sized sets of paths.
function wavelets(context) {
  const tile = document.createElement("canvas");
  tile.width = 31 * 11 * 2;
  tile.height = 6 * 19 * 2;
  const pen = tile.getContext("2d");
  pen.scale(2, 2);
  pen.strokeStyle = "#29586140";
  pen.lineWidth = 0.75;
  for (let j = 0; j < 19; j++) {
    for (let i = 0; i < 11; i++) {
      const r = Math.sin(i * 482 + j * 73);
      const a = i * 31 + 5 + r * 5,
        b = j * 6 + 3;
      pen.moveTo(a, b);
      pen.quadraticCurveTo(a + 6, b + r, a + 14 + r * 6, b);
    }
  }
  pen.stroke();
  return context.createPattern(tile, "repeat");
}

export function createLandscape(root) {
  const canvas = root.querySelector(".landscape");
  const scaleBar = root.querySelector(".map-scale");
  const c = canvas.getContext("2d");
  const image = new Image(),
    plate = plates(),
    water = wavelets(c),
    tiles = new Map();
  let lines,
    sites,
    current,
    cache,
    destroyed = false,
    update = 0,
    detailTimer = 0,
    settleTimer = 0;
  const request = () => {
    if (destroyed || update) return;
    update = requestAnimationFrame(() => {
      update = 0;
      if (current) repaint();
    });
  };
  image.src = "/geo/overview.webp";
  Promise.all([
    image.decode(),
    fetch("/geo/lines.json").then((r) => r.json()),
    fetch("/geo/symbols.bin").then((r) => r.arrayBuffer()),
  ])
    .then(([, paths, binary]) => {
      if (destroyed) return;
      lines = Object.fromEntries(
        Object.entries(paths).map(([name, path]) => [name, new Path2D(path)]),
      );
      sites = positions(binary);
      request();
    })
    .catch(() => {
      canvas.dataset.state = "fallback";
    });

  function detail(x, y) {
    const id = x + "-" + y;
    let tile = tiles.get(id);
    if (!tile) {
      tile = new Image();
      tile.onload = () => {
        if (destroyed) return;
        clearTimeout(detailTimer);
        detailTimer = setTimeout(request, 90);
      };
      tile.src = "/geo/" + id + ".webp";
      if (tiles.size >= 34) tiles.delete(tiles.keys().next().value);
    }
    tiles.delete(id);
    tiles.set(id, tile);
    return tile;
  }
  function drawSymbols(s, bounds, d, ratio) {
    const [x0, y0, x1, y1] = bounds;
    for (const mountains of [false, true]) {
      sites.forEach((band, tier) => {
        const opacity =
          tier === 0
            ? 1
            : clamp(
                (d - (tier === 1 ? 27 : 61)) / (tier === 1 ? 16 : 30),
                0,
                1,
              );
        if (!opacity) return;
        for (const { x, y, kind, elevation, seed } of band) {
          if (
            kind >= 9 !== mountains ||
            x < x0 - 440 ||
            y < y0 - 440 ||
            x > x1 + 440 ||
            y > y1 + 440
          )
            continue;
          const dune = kind === 3,
            forest = kind === 4 || kind === 7;
          const factor = mountains
            ? clamp(0.64 + elevation / 6700, 0.67, 1.16)
            : 0.83 + seed * 0.028;
          const unit = mountains ? 53 : dune ? 26 : forest ? 18 : 15;
          const size =
            (unit *
              factor *
              clamp((d / (18 * 2 ** tier)) ** 0.65, 0.59, 1.85)) /
            s;
          c.globalAlpha =
            opacity *
            clamp((d - 3) / 10, 0.34, 1) *
            (kind === 11
              ? 0.56
              : mountains
                ? 0.72
                : forest
                  ? 0.45
                  : dune
                    ? 0.69
                    : 0.57);
          c.drawImage(
            plate(kind, seed, size * s * ratio),
            x - size / 2,
            y - size * (mountains ? 0.23 : 0.32),
            size,
            (size * 2) / 3,
          );
        }
      });
    }
    c.globalAlpha = 1;
  }
  function repaint() {
    if (!lines || destroyed || !current) return;
    const { v, w, h, art } = current;
    const ratio = Math.min(
      window.devicePixelRatio || 1,
      2,
      3200 / Math.max(w, h),
    );
    const marginX = Math.min(245, w * 0.19),
      marginY = Math.min(182, h * 0.21);
    const s = v.d / density;
    const dx = v.x + v.d * west + marginX,
      dy = v.y + v.d * north + marginY;
    const width = w + marginX * 2,
      height = h + marginY * 2;
    const bounds = [-dx / s, -dy / s, (width - dx) / s, (height - dy) / s];
    cache = {
      x: v.x + marginX,
      y: v.y + marginY,
      d: v.d,
      w,
      h,
      width,
      height,
      art,
      ratio,
    };
    canvas.width = Math.ceil(width * ratio);
    canvas.height = Math.ceil(height * ratio);
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";
    c.setTransform(s * ratio, 0, 0, s * ratio, dx * ratio, dy * ratio);
    c.drawImage(image, 0, 0, W, H);
    const left = Math.max(0, Math.floor(bounds[0] / 1024));
    const top = Math.max(0, Math.floor(bounds[1] / 1024));
    const right = Math.min(12, Math.ceil(bounds[2] / 1024));
    const bottom = Math.min(8, Math.ceil(bounds[3] / 1024));
    if (v.d * ratio >= 43 && (right - left) * (bottom - top) <= 34) {
      for (let x = left; x < right; x++) {
        for (let y = top; y < bottom; y++) {
          const tile = detail(x, y);
          if (tile.complete && tile.naturalWidth)
            c.drawImage(tile, x * 1024, y * 1024);
        }
      }
    }
    const line = (path, color, width) => {
      c.strokeStyle = color;
      c.lineWidth = width / s;
      c.stroke(path);
    };
    c.lineCap = "round";
    c.lineJoin = "round";
    if (art) drawSymbols(s, bounds, v.d, ratio);
    line(lines.border, "#80593785", 0.94);
    line(lines.kaz, "#56341748", 5.3);
    line(lines.kaz, "#ffebbb", 3.1);
    line(lines.kaz, "#4f3727", 1.8);
    // Graticule at 5 degree intervals, computed before any screen rounding.
    const grid = new Path2D();
    for (let lon = 35; lon < 99; lon += 5) {
      const x = (lon - 33.75) * density;
      grid.moveTo(x, 0);
      grid.lineTo(x, H);
    }
    for (let lat = 35; lat < 62; lat += 5) {
      const y =
        (78.75 - Math.asinh(Math.tan(lat * radians)) / radians) * density;
      grid.moveTo(0, y);
      grid.lineTo(W, y);
    }
    c.setLineDash([2 / s, 5 / s]);
    line(grid, "#6c462331", 0.7);
    c.setLineDash([]);
    const riverWidth = clamp(v.d * 0.024, 0.8, 2.5);
    line(lines.streams, "#427a847f", riverWidth * 0.68);
    line(lines.rivers, "#f8f0c693", riverWidth + 1.1);
    line(lines.rivers, "#337883d9", riverWidth);
    for (const path of [lines.sea, lines.lakes]) {
      c.fillStyle = "#8db9b9";
      c.fill(path, "evenodd");
      c.save();
      c.clip(path, "evenodd");
      line(path, "#d4e0c67d", 17);
      line(path, "#e0ebcf75", 6);
      if (art) {
        water.setTransform(new DOMMatrix().scale(0.5 / s));
        c.fillStyle = water;
        c.fillRect(0, 0, W, H);
      }
      c.restore();
      line(path, "#35626b", 0.84);
    }
    // Feather the regional sheet into the existing world base.
    c.globalCompositeOperation = "destination-in";
    for (const g of [
      c.createLinearGradient(0, 0, W, 0),
      c.createLinearGradient(0, 0, 0, H),
    ]) {
      g.addColorStop(0, "transparent");
      g.addColorStop(0.135, "black");
      g.addColorStop(0.865, "black");
      g.addColorStop(1, "transparent");
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    c.globalCompositeOperation = "source-over";
    canvas.dataset.mode = art ? "art" : "terrain";
    canvas.dataset.state = "ready";
    position();
  }
  function position() {
    const { v, w, h, art } = current;
    const scale = v.d / cache.d,
      x = v.x - cache.x * scale,
      y = v.y - cache.y * scale;
    canvas.style.transform =
      "translate3d(" + x + "px," + y + "px,0) scale(" + scale + ")";
    if (
      scale < 0.82 ||
      scale > 1.38 ||
      x > 0 ||
      y > 0 ||
      x + scale * cache.width < w ||
      y + scale * cache.height < h ||
      w !== cache.w ||
      h !== cache.h ||
      art !== cache.art
    )
      request();
  }
  return {
    move(v, w, h, art) {
      current = { v, w, h, art };
      updateScale(scaleBar, v, w, h);
      clearTimeout(settleTimer);
      if (cache && Math.abs(v.d / cache.d - 1) > 0.003)
        settleTimer = setTimeout(request, 130);
      if (cache) position();
      else if (lines) request();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(update);
      clearTimeout(detailTimer);
      clearTimeout(settleTimer);
      tiles.clear();
    },
  };
}
