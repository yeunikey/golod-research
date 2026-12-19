const radians = Math.PI / 180;
const latitude = (m) => Math.atan(Math.sinh(m * radians)) / radians;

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

export function createLandscape(root) {
  const canvas = root.querySelector(".landscape");
  const scaleBar = root.querySelector(".map-scale");
  const c = canvas.getContext("2d");
  let worker,
    renderer,
    current,
    cache,
    settleTimer = 0,
    update = 0;
  let ready = false,
    busy = false,
    again = false,
    destroyed = false;
  // Keep the last complete sheet on screen while preparing its replacement.
  // At most one drawing request can run, so old views never build up in a queue.
  function request() {
    if (destroyed || !ready || !current || update) return;
    if (busy) {
      again = true;
      return;
    }
    update = requestAnimationFrame(() => {
      update = 0;
      if (worker) {
        busy = true;
        worker.postMessage(current);
      } else show(renderer.render(current));
    });
  }
  function show({ bitmap, cache: sheet, details }) {
    busy = false;
    if (destroyed) {
      bitmap.close?.();
      return;
    }
    if (canvas.width !== bitmap.width) canvas.width = bitmap.width;
    if (canvas.height !== bitmap.height) canvas.height = bitmap.height;
    c.globalCompositeOperation = "copy";
    c.drawImage(bitmap, 0, 0);
    bitmap.close?.();
    cache = sheet;
    canvas.style.width = sheet.width + "px";
    canvas.style.height = sheet.height + "px";
    canvas.dataset.mode = sheet.art ? "art" : "terrain";
    canvas.dataset.state = "ready";
    canvas.dataset.details = details;
    position();
    if (again) {
      again = false;
      request();
    }
  }
  async function fallback() {
    worker?.terminate();
    worker = null;
    busy = ready = false;
    try {
      const { drawing } = await import("./drawing.mjs");
      renderer = await drawing(request);
      if (destroyed) {
        renderer.destroy();
        return;
      }
      canvas.dataset.renderer = "local";
      ready = true;
      request();
    } catch {
      canvas.dataset.state = "fallback";
    }
  }
  try {
    if (typeof OffscreenCanvas === "undefined" || typeof Worker === "undefined")
      fallback();
    else {
      worker = new Worker(new URL("./terrain.worker.mjs", import.meta.url));
      worker.onerror = (e) => {
        e.preventDefault();
        fallback();
      };
      worker.onmessage = ({ data }) => {
        if (data.failed) {
          fallback();
          return;
        }
        if (data.ready) {
          canvas.dataset.renderer = "worker";
          ready = true;
          request();
        } else if (data.refresh) request();
        else show(data);
      };
    }
  } catch {
    fallback();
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
      current = {
        v,
        w,
        h,
        art,
        ratio: Math.min(devicePixelRatio || 1, 2, 3200 / Math.max(w, h)),
      };
      updateScale(scaleBar, v, w, h);
      clearTimeout(settleTimer);
      if (cache && Math.abs(v.d / cache.d - 1) > 0.003)
        settleTimer = setTimeout(request, 130);
      if (cache) position();
      else request();
    },
    destroy() {
      destroyed = true;
      cancelAnimationFrame(update);
      worker?.terminate();
      renderer?.destroy();
      clearTimeout(settleTimer);
    },
  };
}
