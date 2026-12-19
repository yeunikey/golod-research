// Rasterize in the map's projected coordinates. Panning and zooming move the
// finished rasters, so the shape between two places stays geographically fixed.
const resolution = 14;
const padding = 9;
// The pins use deeper inks than the translucent fields beneath them.
export const colors = ["#923f35", "#285f75", "#945c20", "#675578", "#315e4d"];
const ramps = [
  [0xfff0cf, 0xf2ce9b, 0xe6a77f, 0xd57663, 0xa64146],
  [0xd4f5f0, 0xa2e2dd, 0x74bdc8, 0x5399b4, 0x42668c],
  [0xfff6ce, 0xf5df9b, 0xeabe65, 0xd5974b, 0xb46a37],
  [0xcde7f1, 0xb5d6ea, 0xb1bbe1, 0x9886bf, 0x775b98],
  [0xd9f5d5, 0xa8dfc6, 0x81bfa3, 0x529988, 0x356f65],
];
const opacity = [0, 74, 124, 153, 193];
const unit = (n) => Math.max(0, Math.min(n, 1));
const smooth = (n) => n * n * (3 - 2 * n);
const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

// Only soften the gap to a nearby neighbour of the same theme. Skip shortcuts
// across a third place and taper the contribution to zero over long gaps.
function kernels(sites) {
  const shapes = [];
  for (const a of sites) {
    // The pin sits on the upper shoulder of a broader, slightly tilted field.
    // Orient its lower edge consistently in map space, even during zoom.
    shapes.push({
      ...a,
      site: true,
      slope: 0.26 * Math.sin(a.x * 0.83 + a.y),
      lean: 0.37 * Math.cos(a.y * 0.77 - a.x),
      weight: 1,
    });
    for (const b of sites) {
      if (a.id >= b.id) continue;
      const d = distance(a, b);
      if (d < 2 || d >= 9.5) continue;
      if (sites.some((c) => distance(a, c) < d && distance(b, c) < d)) continue;
      shapes.push({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2 + 0.55,
        cos: (b.x - a.x) / d,
        sin: (b.y - a.y) / d,
        rx: d * 0.39,
        ry: 1.47,
        weight: 0.52 * smooth(unit((9.5 - d) / 2.15)),
        delay: Math.max(a.delay, b.delay),
      });
    }
  }
  return shapes;
}

function raster(theme, sites) {
  const canvas = document.createElement("canvas");
  const left = Math.floor(Math.min(...sites.map((s) => s.x)) - padding);
  const top = Math.floor(Math.min(...sites.map((s) => s.y)) - padding);
  const w = (canvas.width =
    Math.ceil(Math.max(...sites.map((s) => s.x)) + padding - left) *
    resolution);
  const h = (canvas.height =
    Math.ceil(Math.max(...sites.map((s) => s.y)) + padding - top) * resolution);
  canvas.className = "heat type" + theme;
  canvas.style.zIndex = ramps.length - theme;
  canvas.style.left = left * resolution + "px";
  canvas.style.top = top * resolution + "px";
  const context = canvas.getContext("2d");
  const image = context.createImageData(w, h);
  const field = new Float32Array(w * h);
  const peak = new Float32Array(w * h);
  const delay = new Float32Array(w * h);
  // A small, continuous displacement breaks up circular edges. The displacement
  // is relative to each centre, leaving the peak directly under its pin.
  const warp = (x) => 0.32 * Math.sin(1.47 * x) + 0.13 * Math.sin(3.12 * x);
  const dx = Float32Array.from({ length: h }, (_, j) =>
    warp(top + (j + 0.5) / resolution),
  );
  const dy = Float32Array.from({ length: w }, (_, i) =>
    warp(left + (i + 0.5) / resolution),
  );
  for (const s of kernels(sites)) {
    const cx = s.x - left,
      cy = s.y - top;
    const margin = s.site ? padding : 3.25 * Math.max(s.rx, s.ry) + 1;
    const maxX = Math.min(w, Math.ceil((cx + margin) * resolution));
    const maxY = Math.min(h, Math.ceil((cy + margin) * resolution));
    const ox = warp(s.y),
      oy = warp(s.x);
    const minX = Math.max(0, Math.floor((cx - margin) * resolution));
    for (
      let j = Math.max(0, Math.floor((cy - margin) * resolution));
      j < maxY;
      j++
    ) {
      const y = (j + 0.5) / resolution - cy;
      for (let i = minX; i < maxX; i++) {
        const x = (i + 0.5) / resolution - cx;
        const edge = smooth(unit((x * x + y * y) / 8));
        const u = x + (dx[j] - ox) * edge,
          v = y + (dy[i] - oy) * edge;
        let a,
          b,
          sweep = 0;
        if (s.site) {
          // A narrow northern rim opens into a fan below the marker. Bend
          // its two flanks upwards, rather than spreading a circular halo.
          const south = v - s.slope * u;
          const skirt = smooth(unit((south + 0.25) / 2.1));
          const span = 1.46 + skirt * 0.68 + s.lean * Math.tanh(u) * 0.44;
          a = (u - s.lean * south) / span;
          const curve = 0.37 * (1 - Math.exp(-a * a * 1.5));
          b = (south + curve) / (south < -curve ? 0.77 : 1.75);
          const across = (u - s.lean * 1.7) / 2.66;
          const rim = (south - 1.46 + 0.79 * across * across) / 0.94;
          sweep = 0.61 * Math.exp(-0.5 * (across ** 4 + rim * rim));
        } else {
          a = (u * s.cos + v * s.sin) / s.rx;
          b = (v * s.cos - u * s.sin) / s.ry;
        }
        const core = Math.exp(-0.5 * (a * a + b * b)) * s.weight;
        const value = core + sweep * (1 - core);
        const k = j * w + i;
        // Bounded union prevents dark seams and overexposed clusters.
        const increment = value * (1 - field[k]);
        field[k] += increment;
        peak[k] = Math.max(peak[k], value);
        if (s.delay && increment)
          delay[k] += ((s.delay - delay[k]) * increment) / field[k];
      }
    }
  }
  const alpha = new Uint8Array(w * h);
  const ramp = ramps[theme];
  for (let k = 0; k < field.length; k++) {
    const density = 0.74 * field[k] + 0.26 * peak[k];
    const strength = unit((density - 0.012) / 0.988);
    if (!strength) continue;
    const value = strength * 4;
    const band = Math.min(3, Math.floor(value));
    const f = value - band;
    const mix = (a, b) => a + f * (b - a);
    for (let c = 0; c < 3; c++) {
      const shift = (2 - c) * 8;
      image.data[k * 4 + c] = mix(
        (ramp[band] >> shift) & 255,
        (ramp[band + 1] >> shift) & 255,
      );
    }
    alpha[k] = Math.round(mix(opacity[band], opacity[band + 1]));
    delay[k] += (1 - strength) * 410;
  }
  const begin = Math.min(...sites.map((s) => s.delay));
  const end = 950 + Math.max(...sites.map((s) => s.delay));
  let frame = 0;
  const draw = (age) => {
    if (age < begin) {
      if (age < 100) context.clearRect(0, 0, w, h);
      return;
    }
    for (let k = 0; k < alpha.length; k++) {
      if (alpha[k])
        image.data[4 * k + 3] = alpha[k] * smooth(unit((age - delay[k]) / 530));
    }
    context.putImageData(image, 0, 0);
  };
  return {
    canvas,
    draw,
    start(speed, instant) {
      // Timed destination fields use the same clock as their arrows.
      if (begin && !instant) return;
      const start = performance.now();
      const tick = () => {
        const age = instant ? end : (performance.now() - start) * speed;
        draw(age);
        if (age < end) frame = requestAnimationFrame(tick);
      };
      tick();
    },
    stop() {
      cancelAnimationFrame(frame);
    },
  };
}

export function createHeatmap(root) {
  const plane = document.createElement("div");
  plane.className = "heat-plane";
  root.append(plane);
  const layers = new Map();
  return {
    update(groups, speed, instant) {
      for (let theme = 0; theme < ramps.length; theme++) {
        const sites = groups[theme];
        const key = sites.map((s) => s.id + ":" + s.delay).join(",");
        const old = layers.get(theme);
        if (old?.key === key) continue;
        if (old) {
          old.stop();
          layers.delete(theme);
          if (instant) old.canvas.remove();
          else {
            old.canvas.classList.add("gone");
            setTimeout(() => old.canvas.remove(), 650);
          }
        }
        if (!sites.length) continue;
        const field = raster(theme, sites);
        field.key = key;
        layers.set(theme, field);
        plane.append(field.canvas);
        field.start(speed, instant);
      }
    },
    revealDestinations(elapsed) {
      layers.get(1)?.draw(elapsed);
    },
    move({ x, y, d }) {
      plane.style.transform =
        "translate3d(" + x + "px," + y + "px,0) scale(" + d / resolution + ")";
    },
    destroy() {
      for (const field of layers.values()) field.stop();
      plane.remove();
    },
  };
}
