// All geography uses the same flat 172° × 172° Mercator window as basemap.cjs.
import chapters from "./chapters.json";
import places from "./places.json";
import { colors, createHeatmap } from "./heatmap.mjs";
import { arrangePrints } from "./print-layout.mjs";
import { createLandscape } from "./cartography/landscape.mjs";
export { colors };
export const layers = [
  "Голод и смертность",
  "Миграция",
  "Восстания",
  "Политика и Алаш",
  "Архивные свидетельства",
];
const clamp = (v, min, max) => Math.max(min, Math.min(max, v));
const world = ([lon, lat]) => [
  lon + 18,
  157 -
    (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI,
];
const origin = world([67, 48]);
// Each link opens a landscape extent. Spans are in degrees of longitude.
export const landscapes = [
  ["landscape", "Казахстан", 67, 48.2, 46],
  ["altai", "Алтай", 85.7, 49.5, 11],
  ["tian-shan", "Тянь-Шань", 78.5, 42.35, 12],
  ["saryarka", "Сарыарка", 71.23, 48.93, 18],
  ["kyzylkum", "Кызылкум", 64.2, 42.5, 13],
  ["aral", "Арал", 59.65, 45.2, 13],
  ["balkhash", "Балхаш", 75.95, 46.1, 12],
].map(([key, name, lon, lat, span]) => ({
  key,
  name,
  pos: world([lon, lat]),
  span,
}));
const points = places.map((p) => world(p.pos));
// Local reports have different units and coverage. Never infer deaths by
// subtracting population counts or add an undated record to a single year.
const figures = {
  0: "30 000 умерших",
  1: "Жителей 50 400 → 15 900",
  2: "≈ 1 500 умерших",
  3: "Население −48%",
  4: "Население −45%",
  5: "Убыль до 50%",
  6: "111 учтённых смертей",
  7: "До 1 000 хозяйств у границы",
};
// Group regional entries with their neighbours. This order is for the tour,
// not a chronology of departures. All routes fit the 11-second 1930 chapter.
export const routeOrder = [9, 13, 10, 11, 12, 16, 14, 15, 17];
const flowDuration = 960;
const flowDelay = (id) => 1000 + routeOrder.indexOf(id) * 1020;
const labels = [
  [63, 56.3, "РОССИЯ"],
  [66, 46.6, "ҚАЗАҚСТАН"],
  [50.3, 42.2, "Каспийское море", "water", 12, -16],
  [86, 42, "КИТАЙ"],
  [65, 42, "УЗБЕКИСТАН"],
  [76.5, 41, "КЫРГЫЗСТАН"],
  [61.4, 38.3, "ТУРКМЕНИСТАН"],
  [59.65, 45.2, "Арал", "water", 16, -16],
  [76, 46.64, "оз. Балхаш", "water", 22, 4],
  [51.555, 48.277, "Урал", "water", 29, -82],
  [76.591, 52.787, "Иртыш", "water", 29, 55],
  [63.698, 45.751, "Сырдарья", "water", 31, 9],
  [67.948, 54.194, "Ишим", "water", 42, -41],
  [63.744, 53.838, "Тобол", "water", 49, -84],
  [76.174, 44.821, "Или", "water", 36, 31],
  [62.17, 40.541, "Амударья", "water", 39, 67],
  [77.27, 42.44, "Иссык-Куль", "water", 52, -4],
  [81.71, 46.12, "Алаколь", "water", 76, 33],
  [84.15, 47.95, "Зайсан", "water", 39, 23],
  [85.74, 48.75, "Маркаколь", "water", 72, -15],
  [81, 46.58, "Сасыкколь", "water", 96, 3],
  [81.774, 50.26, "Иртыш", "water", 58, 9],
  [86.303, 49.64, "Катунь", "water", 82, -9],
  [68.92, 50.45, "Тенгиз", "water", 53, -13],
  [73.28, 53.23, "Селетытениз", "water", 89, 4],
  [64.84, 52.72, "Кушмурун", "water", 91, -53],
  [68.7, 53.3, "Казахская степь", "region", 15, -4],
  [84.95, 49.52, "Алтай", "region", 13, -21],
  [78.5, 41.68, "Тянь-Шань", "region", 16, -11],
  [55.55, 43.52, "Устюрт", "region", 16, -12],
  [64.2, 42.5, "Кызылкум", "dunes", 19, -12],
  [70.2, 45.52, "Бетпак-Дала", "dunes", 25, -6],
  [71.23, 48.93, "Сарыарка", "region", 28, -12],
  [82.65, 47.38, "Тарбагатай", "region", 32, 5],
  [80.19, 45.1, "Жетысуский Алатау", "region", 58, -12],
  [59.45, 38.92, "Каракумы", "dunes", 22, -14],
  [72.12, 40.6, "Ферганская долина", "region", 54, -3],
  [57.62, 46.39, "Туранская низменность", "region", 66, -22],
  [58.84, 54.35, "Южный Урал", "region", 23, -57],
  [68.61, 43.82, "Каратау", "region", 47, 32],
  [48.24, 46.19, "Дельта Волги", "region", 53, -8],
  [86.07, 44.9, "Джунгарская котловина", "region", 71, -9],
  [83.68, 44, "Боро-Хоро", "region", 81, -3],
].map(([x, y, t, kind = "", min = 0, angle = 0], i) => ({
  pos: world([x, y]),
  t,
  i,
  kind,
  min,
  angle,
}));
export function visible(id, active, year) {
  const p = places[id],
    [start, end = start] = p.date.split("–").map(Number);
  return active.includes(p.k) && (!year || (start <= year && year <= end));
}
const fmt = (n) => n.toLocaleString("ru-RU");
const reduced = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
function border(v, w, h) {
  const min = Math.max(w, h) / 172;
  const d = clamp(v.d, min, Math.max(155, min * 6));
  return { d, x: clamp(v.x, w - d * 172, 0), y: clamp(v.y, h - d * 172, 0) };
}

export function mountMap(root, onRoute) {
  const surface = root.querySelector(".surface"),
    base = root.querySelector(".base"),
    paths = root.querySelector(".flows"),
    pins = root.querySelector(".pins"),
    texts = root.querySelector(".labels");
  let w = root.clientWidth,
    h = root.clientHeight,
    v,
    opts,
    frame = 0,
    activePins = [],
    flows = [],
    selected = -1,
    previous = null;
  const heatmap = createHeatmap(root.querySelector(".zones"));
  const landscape = createLandscape(root);
  let flowFrame = 0,
    flowStart = 0,
    pauseStart = null,
    featured = -1,
    flowRunning = false;
  const flowTime = () =>
    ((pauseStart ?? performance.now()) - flowStart) * opts.speed;
  function featureRoute(id) {
    if (featured === id) return;
    featured = id;
    onRoute(id);
  }
  const pointer = new Map();
  const coordinates = ([a, b]) => [v.x + a * v.d, v.y + b * v.d];
  function home(migration) {
    const top = w < 951 ? 102 : 74,
      bottom = w < 951 ? 144 : 119;
    const d = Math.min(
      w / (migration ? 61 : 47),
      Math.max(h * 0.51, h - top - bottom) / (migration ? 30 : 25),
    );
    const [x, y] = world([migration ? 62 : 67, migration ? 47.2 : 48.3]);
    return border(
      { d, x: w / 2 - x * d, y: (h + top - bottom) / 2 - y * d },
      w,
      h,
    );
  }
  function stage(year) {
    if (opts.land) {
      const {
        pos: [a, b],
        span,
      } = opts.land;
      const d = Math.min(w / span, (h - 145) / (span * 0.54), 155);
      return border({ x: w / 2 - a * d, y: h * 0.48 - b * d, d }, w, h);
    }
    if (!year) return home(opts.active.includes(1));
    if (year === 1930) {
      const [a, b] = world([62, 47.2]);
      if (w <= 950) {
        const wide = w >= 580 && h <= 600;
        const left = wide
          ? (root.querySelector(".story")?.offsetWidth || 300) + 18
          : 0;
        const right = wide ? w - 130 : w;
        const top = wide ? 52 : 117;
        const bottom = wide ? h - 170 : h - 350;
        // Fit the visible area above the guide while still filling the whole
        // screen with the Mercator sheet, including on tall portrait phones.
        const centerY = (top + bottom) / 2;
        const minScale = (h - centerY) / (172 - b);
        const d = Math.max(
          Math.max(w, h) / 172,
          Math.min(
            (right - left - 32) / 51,
            Math.max(minScale, wide ? (right + left) / (2 * a) : w / 61),
          ),
        );
        return border(
          { d, x: (right + left) / 2 - a * d, y: centerY - b * d },
          w,
          h,
        );
      }
      if (opts.playing && opts.active.includes(1)) {
        // Keep the western end below the chapter and the eastern end
        // clear of the guide. The arc to Ukraine crests above its endpoint.
        const right =
          w - (root.querySelector("#guide .portrait")?.offsetWidth || 200) - 70;
        const d = Math.min((right - 94) / 51, (h - 200) / 25);
        return border(
          {
            d,
            x: (94 + right) / 2 - world([61.5, 48])[0] * d,
            y: h * 0.49 - origin[1] * d,
          },
          w,
          h,
        );
      }
      const left = 24 + (root.querySelector(".story")?.offsetWidth || 320) + 26;
      const d = Math.min((w - left - 25) / 61, (h - 188) / 29);
      return border(
        { d, x: (w + left - 25) / 2 - a * d, y: h * 0.465 - b * d },
        w,
        h,
      );
    }
    const { id, span } = chapters[year - 1925];
    const [a, b] = points[id];
    const small = w <= 950;
    const d = Math.min(w / span, Math.max(310, h - 130) / (span * 0.51));
    const [dx, dy] = [
      [0.67, 0.56],
      [0.38, 0.46],
      [0.64, 0.5],
      [0.69, 0.59],
      [0.6, 0.38],
      [0.5, 0.5],
      [0.66, 0.45],
      [0.37, 0.49],
      [0.66, 0.53],
    ][year - 1925];
    // Keep the south-eastern sites inside the frame and to the left of
    // the narrator, including the small camera drift during playback.
    if (!small && (year === 1929 || year === 1931)) {
      const east = points[year === 1929 ? 28 : 17][0];
      const south = points[year === 1929 ? 19 : 17][1];
      const caption = root.querySelector(".story")?.offsetWidth || 320;
      const anchor = Math.max(w * 0.48, 24 + caption + 61);
      const right = w - (root.querySelector("#guide")?.offsetWidth || 0) - 70;
      const top = h * 0.34;
      const zoom = Math.min(d, (h - top - 130) / (south - b));
      const fit = Math.max(
        zoom * 0.68,
        Math.min(zoom, (right - anchor) / (east - a)),
      );
      return border({ x: anchor - a * fit, y: top - b * fit, d: fit }, w, h);
    }
    const x = small ? w * (0.5 + (dx - 0.5) * 0.55) : w * dx;
    const y = small ? h * (0.36 + (dy - 0.5) * 0.4) : h * dy;
    return border({ x: x - a * d, y: y - b * d, d }, w, h);
  }
  let printBoxes = [],
    printPose,
    fixedStory,
    lastStory,
    guideBox,
    qrBox,
    inputFrame = 0,
    pendingView;
  function storyBounds(pose) {
    const panel = root.querySelector(".story");
    if (!panel || !opts.year) return;
    if (fixedStory) return fixedStory;
    if (w <= 950) {
      const { left, top, right, bottom } = panel.getBoundingClientRect();
      return [left, top, right, bottom];
    }
    const chapter = chapters[opts.year - 1925];
    const [a, b] = points[chapter.id];
    const x = pose.x + a * pose.d,
      y = pose.y + b * pose.d;
    const minLeft = 24;
    const pw = panel.offsetWidth,
      ph = panel.offsetHeight;
    const right = opts.year === 1926 || opts.year === 1932;
    const pad =
      opts.year === 1932
        ? Math.min(215, (w - minLeft) * 0.205)
        : Math.min(108, (w - minLeft) * 0.12);
    let left =
      opts.year === 1930
        ? minLeft
        : clamp(right ? x + pad : x - pw - pad, minLeft, w - pw - 74);
    // On short screens, place the chapter beside the QR instead of trying
    // to squeeze it between the code and the guide's head.
    if (
      qrBox &&
      guideBox &&
      left + pw > qrBox.left - 8 &&
      left + pw > guideBox.left - 8 &&
      guideBox.top - qrBox.bottom < ph + 20
    )
      left = Math.max(minLeft, qrBox.left - pw - 14);
    const low = qrBox && left + pw > qrBox.left - 8 ? qrBox.bottom + 12 : 86;
    const high =
      guideBox && left + pw > guideBox.left - 8
        ? guideBox.top - ph - 8
        : h - ph - 114;
    const top =
      opts.year === 1930 ? 86 : clamp(y - ph * 0.66, low, Math.max(low, high));
    return [left, top, left + pw, top + ph];
  }
  function layoutPhotos(pose) {
    printPose = pose;
    qrBox = root.querySelector("#share")?.getBoundingClientRect();
    guideBox = root.querySelector("#guide")?.getBoundingClientRect();
    const story = storyBounds(pose);
    if (story && w <= 950) {
      root.style.setProperty("--story-top", h - story[1] + "px");
      guideBox = root.querySelector("#guide")?.getBoundingClientRect();
    }
    const primary =
      selected >= 0
        ? selected
        : opts.year && opts.year !== 1930
          ? chapters[opts.year - 1925].id
          : -1;
    printBoxes = arrangePrints(root, {
      w,
      h,
      story,
      scale: pose.d,
      point: selected,
      year: opts.year,
      sites: activePins.map(({ id }) => ({
        x: pose.x + points[id][0] * pose.d,
        y: pose.y + points[id][1] * pose.d,
        theme: places[id].k,
        primary: id === primary,
      })),
    });
  }
  function cancelInput() {
    cancelAnimationFrame(inputFrame);
    pendingView = null;
    inputFrame = 0;
  }
  function lockOverlays() {
    if (!fixedStory && opts.year && selected < 0)
      fixedStory = lastStory || storyBounds(v);
  }
  // Input devices can send several deltas between paints. Accumulate them
  // around the pointer and move only the geographical layers once per frame.
  function gestureView(target, ease = false) {
    cancelAnimationFrame(frame);
    lockOverlays();
    pendingView = border(target, w, h);
    if (inputFrame) return;
    let last = performance.now() - 8;
    function step(now) {
      const diff = Math.abs(pendingView.d / v.d - 1);
      if (ease && diff > 0.0006 && !reduced()) {
        const t = 1 - Math.exp(-Math.max(1, now - last) / 36);
        last = now;
        v = {
          x: v.x + (pendingView.x - v.x) * t,
          y: v.y + (pendingView.y - v.y) * t,
          d: v.d + (pendingView.d - v.d) * t,
        };
        inputFrame = requestAnimationFrame(step);
      } else {
        inputFrame = 0;
        v = pendingView;
        pendingView = null;
      }
      paint();
    }
    inputFrame = requestAnimationFrame(step);
  }
  function setCamera(target, ms = 520, drift = false, manual = false) {
    cancelInput();
    cancelAnimationFrame(frame);
    const end = border(target, w, h);
    if (manual) lockOverlays();
    else {
      fixedStory = lastStory = null;
      layoutPhotos(end);
    }
    if (!v || reduced() || !ms) {
      v = end;
      paint();
      return;
    }
    const start = v,
      t0 = performance.now();
    const sceneYear = opts.year;
    const duration =
      drift && sceneYear
        ? (sceneYear === 1930 ? 10800 : 8800) / opts.speed
        : ms;
    const tick = (now) => {
      const t = clamp((now - t0) / ms, 0, 1),
        f = t * t * (3 - 2 * t);
      v = {
        x: start.x + (end.x - start.x) * f,
        y: start.y + (end.y - start.y) * f,
        d: start.d + (end.d - start.d) * f,
      };
      if (t === 1 && duration > ms) {
        // Keep the reading panel and its sound control still during the slow
        // zoom. Photo placement already uses this same final camera pose.
        if (w > 950 && !fixedStory) fixedStory = storyBounds(end);
        const u = clamp((now - t0 - ms) / (duration - ms), 0, 1),
          r = 0.5 - 0.5 * Math.cos(Math.PI * u);
        const direction = sceneYear === 1930 ? 0 : sceneYear % 2 ? 1 : -1;
        const scale =
          sceneYear === 1930 && w <= 950
            ? 1
            : 1 + (direction === 1 ? 0.065 : -0.035) * r;
        v = border(
          {
            d: end.d * scale,
            x: w / 2 + (end.x - w / 2) * scale + direction * r * w * 0.018,
            y: h / 2 + (end.y - h / 2) * scale - r * h * 0.018,
          },
          w,
          h,
        );
      }
      paint();
      if (now - t0 < duration) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
  }
  function moveZoom(f, x = w / 2, y = h / 2, time = 250) {
    const from = pendingView || v;
    const scale = clamp(from.d * f, Math.max(w, h) / 172, 155) / from.d;
    const to = {
      x: x + (from.x - x) * scale,
      y: y + (from.y - y) * scale,
      d: from.d * scale,
    };
    if (!time) gestureView(to, true);
    else setCamera(to, time, false, true);
  }
  function paint() {
    base.style.transform =
      "translate3d(" + v.x + "px," + v.y + "px,0) scale(" + v.d / 30 + ")";
    heatmap.move(v);
    landscape.move(v, w, h, true);
    const blocked = [...printBoxes];
    for (const rect of [guideBox, qrBox]) {
      if (rect?.width)
        blocked.push([rect.left, rect.top, rect.right, rect.bottom]);
    }
    const fits = ([l, t, r, b]) =>
      l > 3 &&
      r < w - 3 &&
      t > 0 &&
      b < h &&
      blocked.every(([a, c, d, e]) => r < a || l > d || b < c || t > e);
    const mobile = w <= 950;
    const primary =
      opts.year && opts.year !== 1930 ? chapters[opts.year - 1925].id : -1;
    const panel = root.querySelector(".story");
    if (panel && opts.year) {
      lastStory = storyBounds(v);
      const [left, top, right, bottom] = lastStory;
      if (w > 950)
        panel.style.transform = "translate3d(" + left + "px," + top + "px,0)";
      blocked.push([left - 2, top - 2, right + 2, bottom + 2]);
    }
    const taken = [];
    const byPriority = [...activePins].sort((a, b) => rank(b.id) - rank(a.id));
    function rank(id) {
      if (id === selected) return 100;
      if (id === primary) return 50;
      if (id === 2 || id === 6 || id === 0) return 35;
      if (opts.year === 1930 && places[id].k === 1) return 30;
      if ([30, 31, 2, 28, 29].includes(id)) return 20;
      return places[id].k === 1 ? 10 : 0;
    }
    for (const pin of byPriority) {
      const [a, b] = coordinates(points[pin.id]);
      let x = a,
        y = b;
      // Displace near-coincident marks only far enough to keep both selectable.
      for (
        let n = 0;
        n < 12 &&
        taken.some(
          ([px, py]) => Math.hypot(x - px, y - py) < (mobile ? 14 : 18),
        );
        n++
      ) {
        x = a + Math.sin(2.4 * n) * Math.sqrt(n + 1) * 10;
        y = b + Math.cos(2.4 * n) * Math.sqrt(n + 1) * 10;
      }
      taken.push([x, y]);
      blocked.push([x - 9, y - 9, x + 9, y + 9]);
      pin.x = x;
      pin.y = y;
      pin.el.style.transform = "translate3d(" + x + "px," + y + "px,0)";
      const stem = pin.el.firstElementChild;
      stem.style.width = Math.hypot(a - x, b - y) + "px";
      stem.style.transform = "rotate(" + Math.atan2(b - y, a - x) + "rad)";
    }
    for (const { el, id, x, y } of byPriority) {
      const label = el.lastElementChild;
      const important = id === primary && id !== selected;
      const metric = label.querySelector("em");
      const hasMetric =
        metric && id !== selected && (!mobile || important || v.d > 16);
      const plainWidth =
        label.dataset.width *
          (important ? (mobile ? 1.1 : 1.38) : mobile ? 0.79 : 1) +
        (id === selected ? 20 : 0);
      let width = hasMetric
        ? Math.max(plainWidth, +metric.dataset.width)
        : plainWidth;
      let height = important ? 24 : id === selected ? 28 : mobile ? 14 : 18;
      if (hasMetric) height += 23;
      const offset = height / 2 + 11;
      const candidates = [
        [x, y + offset],
        [x, y - offset],
        [x + width / 2 + 13, y],
        [x - width / 2 - 13, y],
      ];
      if (byPriority.length <= 9) {
        candidates.push(
          [x + width / 2 + 10, y - 15],
          [x - width / 2 - 10, y - 15],
          [x, y + 34],
          [x, y - 34],
        );
      }
      const free = ([u, k]) =>
        fits([u - width / 2, k - height / 2, u + width / 2, k + height / 2]);
      let choice = important
        ? (candidates.find(free) ?? [x, y + offset])
        : id === selected
          ? [x, y - 32]
          : candidates.find(free);
      if (metric) {
        metric.hidden = !hasMetric || !choice;
        if (hasMetric && !choice) {
          width = plainWidth;
          height -= 23;
          choice = [
            [x, y + 20],
            [x, y - 20],
          ].find(free);
        }
      }
      label.hidden = !choice && id !== selected;
      if (choice) {
        const [u, k] = choice;
        blocked.push([
          u - width / 2 - 4,
          k - height / 2 - 2,
          u + width / 2 + 4,
          k + height / 2 + 2,
        ]);
        label.style.left = u - x + "px";
        label.style.top = k - y + "px";
      }
    }
    blocked.push([
      w - (mobile ? 52 : 70),
      mobile ? 120 : h / 2 - 100,
      w,
      mobile ? 238 : h / 2 + 65,
    ]);

    for (const { pos, i, t, el, min, angle } of captions) {
      const focal = !!opts.land && t.includes(opts.land.name);
      el.classList.toggle("focal", focal);
      const [x, y] = coordinates(pos);
      const radius = t.length * (focal ? 7 : mobile && !opts.land ? 4.1 : 5.55),
        theta = (angle * Math.PI) / 180;
      const r = radius * Math.cos(theta) + 5,
        b = radius * Math.abs(Math.sin(theta)) + 9;
      const rect = [x - r, y - b, x + r, y + b];
      el.hidden =
        (flows.length > 0 && (i === 1 || i === 3 || i === 4 || i === 5)) ||
        (v.d < min &&
          !(
            opts.land &&
            (t.includes(opts.land.name) || (v.d > 7 && min <= 22))
          )) ||
        !fits(rect);
      if (!el.hidden) blocked.push(rect);
      el.style.left = x + "px";
      el.style.top = y + "px";
    }
    paintFlows();
  }
  function paintFlows() {
    const [x, y] = coordinates(origin);
    const elapsed = flowTime();
    for (const { id, g, grad, arrow, ripple, pin, lines } of flows) {
      const [a, b] = coordinates(points[id]);
      const dx = a - x,
        dy = b - y;
      const bend = id === 16 ? -0.43 : id === 14 ? 0.7 : dx < 0 ? 1 : -1;
      const cx = (a + x) / 2 + dy * 0.22 * bend,
        cy = (y + b) / 2 - dx * 0.22 * bend;
      const angle = Math.atan2(b - cy, a - cx);
      const endX = a - 12 * Math.cos(angle),
        endY = b - 12 * Math.sin(angle);
      const t = flowRunning
        ? clamp((elapsed - flowDelay(id)) / flowDuration, 0, 1)
        : 1;
      const active = flowRunning && featured === id;
      const age = elapsed - flowDelay(id);
      const settled = clamp((age - flowDuration) / 350, 0, 1);
      const finish = clamp(
        (elapsed - flowDelay(routeOrder.at(-1)) - flowDuration) / 440,
        0,
        1,
      );
      g.style.opacity =
        Math.min(1, t * 6) *
        (flowRunning ? 1 - 0.32 * settled * (1 - finish) : 1) *
        (selected >= 0 && id !== selected
          ? 0.33
          : opts.year === 1931
            ? 0.68
            : 1);
      const f = t * t * (3 - 2 * t);
      const u = x + (cx - x) * f,
        l = y + (cy - y) * f;
      const px = u + (cx + (endX - cx) * f - u) * f,
        py = l + (cy + (endY - cy) * f - l) * f;
      const heading = Math.atan2(py - l, px - u);
      const path = "M" + x + " " + y + " Q" + u + " " + l + " " + px + " " + py;
      for (const line of lines) line.setAttribute("d", path);
      Object.entries({ x1: x, y1: y, x2: a, y2: b }).forEach(([k, val]) =>
        grad.setAttribute(k, val),
      );
      arrow.setAttribute(
        "transform",
        "translate(" +
          px +
          " " +
          py +
          ") rotate(" +
          (heading * 180) / Math.PI +
          ")",
      );
      const progress = flowRunning
        ? clamp((elapsed - flowDelay(id) - flowDuration * 0.76) / 615, 0, 1)
        : 1;
      if (progress > 0 && progress < 1) {
        ripple.setAttribute("cx", a);
        ripple.setAttribute("cy", b);
        ripple.setAttribute("r", 6 + 25 * (1 - (1 - progress) ** 2));
        ripple.style.opacity = (1 - progress) * 0.95;
      } else ripple.style.opacity = 0;
      pin.classList.toggle("arriving", active);
      pin.style.opacity = flowRunning ? clamp((t - 0.7) / 0.3, 0, 1) : "";
      pin.style.visibility = t > 0.7 ? "" : "hidden";
    }
  }
  const captions = labels.map((s) => {
    const el = document.createElement("span");
    el.textContent = s.t;
    el.className = s.i === 1 ? "country" : s.kind;
    el.style.setProperty("--angle", s.angle + "deg");
    texts.append(el);
    return { ...s, el };
  });
  const measure = document.createElement("canvas").getContext("2d");
  const fontFamily = getComputedStyle(root).fontFamily;
  function measurePin(el, id) {
    const label = el.lastElementChild;
    measure.font =
      (places[id].k === 1 ? "600 12px " : "700 15px ") + fontFamily;
    label.dataset.width =
      measure.measureText(label.firstChild.textContent).width + 6;
    const metric = label.querySelector("em");
    if (metric) {
      measure.font = "700 12px " + fontFamily;
      metric.dataset.width = measure.measureText(metric.textContent).width + 20;
    }
  }
  // Recompute label bounds once after loading the local Cyrillic face.
  let disposed = false;
  document.fonts.ready.then(() => {
    if (disposed || !v) return;
    for (const { el, id } of activePins) measurePin(el, id);
    // Font loading often finishes mid-flight. Keep the destination as the
    // placement reference so the moving story cannot land on a photograph.
    layoutPhotos(printPose || v);
    paint();
  });
  function rebuild() {
    const next = places
      .map((p, id) => id)
      .filter((id) => visible(id, opts.active, opts.year) || id === selected);
    const prior = new Map(activePins.map((p) => [p.id, p]));
    activePins = next.map((id) => {
      if (prior.has(id)) {
        const pin = prior.get(id);
        prior.delete(id);
        return pin;
      }
      const p = places[id],
        el = document.createElement("a");
      el.href = "#point" + id;
      el.draggable = false;
      el.className = "pin type" + p.k;
      const location = p.modernCountry
        ? p.label + " · сегодня " + p.modernCountry
        : p.label;
      el.title = location + " · " + p.date;
      el.setAttribute("aria-label", location + " · " + layers[p.k]);
      el.style.setProperty("--c", colors[p.k]);
      el.style.setProperty("--arrival", ((id * 7) % 11) * 23 + "ms");
      const name =
        p.label + (p.k === 1 && w >= 700 ? " · " + fmt(p.count) : "");
      el.innerHTML = "<i></i><b></b><span>" + name + "</span>";
      if (figures[id]) {
        const metric = document.createElement("em");
        metric.textContent = figures[id];
        metric.className = [0, 2, 6].includes(id) ? "deaths" : "population";
        el.lastElementChild.append(metric);
        el.title = p.summary;
        el.setAttribute("aria-label", location + " · " + p.summary);
      }
      measurePin(el, id);
      pins.append(el);
      return { el, id };
    });
    for (const pin of prior.values()) pin.el.remove();
    const groups = layers.map(() => []);
    for (const { id, el } of activePins) {
      const important =
        opts.year && opts.year !== 1930 && id === chapters[opts.year - 1925].id;
      el.classList.toggle("prominent", !!important);
      el.classList.toggle("chosen", id === selected);
      const [x, y] = points[id];
      const theme = places[id].k;
      const delay =
        theme === 1 && opts.year === 1930 && selected < 0
          ? flowDelay(id) + flowDuration * 0.64
          : 0;
      groups[theme].push({ id, x, y, delay });
    }
    heatmap.update(groups, opts.speed, reduced());
    // The overview keeps clickable destination pins. Only the historical
    // chapter runs the tour. A detail view can show its own direction.
    const migrations = next.filter(
      (id) => places[id].k === 1 && (opts.year || id === selected),
    );
    if (!opts.year) {
      for (const { id, el } of activePins) {
        if (places[id].k !== 1) continue;
        el.style.visibility = el.style.opacity = "";
        el.classList.remove("arriving");
      }
    }
    if (flows.map((f) => f.id).join(",") !== migrations.join(",")) {
      paths.innerHTML = migrations
        .map((id) => {
          const width = 2.5 + Math.sqrt(places[id].count) / 28;
          return (
            '<defs><linearGradient id="line' +
            id +
            '" gradientUnits="userSpaceOnUse"><stop stop-color="#30586a" stop-opacity=".8"/><stop offset=".52" stop-color="#12627b"/><stop offset="1" stop-color="#096965"/></linearGradient></defs><g id="flow' +
            id +
            '" fill="none" stroke-linecap="round"><path stroke="#fff8df" stroke-opacity=".78" stroke-width="' +
            (width + 2.5) +
            '"/><path stroke="url(#line' +
            id +
            ')" stroke-width="' +
            width +
            '"/><path class="current" stroke="white" stroke-width="' +
            width * 0.44 +
            '" style="animation-delay:-' +
            (id % 5) * 0.4 +
            's"/><circle fill="#409e94" fill-opacity=".6" r="0"/><polygon points="4,0 -9,-6 -7,0 -9,6" fill="#104f58" stroke="#fff6df" stroke-linejoin="round"/></g>'
          );
        })
        .join("");
      flows = migrations.map((id) => ({
        id,
        pin: activePins.find((p) => p.id === id).el,
        g: paths.querySelector("#flow" + id),
        lines: paths.querySelectorAll("#flow" + id + " path"),
        grad: paths.querySelector("#line" + id),
        ripple: paths.querySelector("#flow" + id + " circle"),
        arrow: paths.querySelector("#flow" + id + " polygon"),
      }));
    }
  }
  function focus(id) {
    const [a, b] = points[id],
      mobile = w <= 950 && !(w >= 580 && h <= 600);
    const d = Math.max(v.d, home(false).d * (mobile ? 2.7 : 1.72));
    const sheet = root.querySelector("#sheet.info");
    const x = mobile
      ? w * 0.5
      : (w - (sheet?.offsetWidth || w * 0.58) - (w > 950 ? 18 : 0)) / 2;
    const y = mobile
      ? Math.max(130, (h - (sheet?.offsetHeight || h * 0.61) + 60) / 2)
      : h * 0.48;
    setCamera({ x: x - d * a, y: y - d * b, d }, 620);
  }
  function drawTour() {
    const elapsed = flowTime();
    const end = flowDelay(routeOrder.at(-1)) + flowDuration + 440;
    flowRunning = elapsed < end;
    const id = routeOrder.findLast((id) => elapsed >= flowDelay(id) - 110);
    featureRoute(flowRunning ? (id ?? -1) : -1);
    heatmap.revealDestinations(elapsed);
    paintFlows();
    if (flowRunning) flowFrame = requestAnimationFrame(drawTour);
  }
  function replay() {
    cancelAnimationFrame(flowFrame);
    pauseStart = null;
    flowStart = performance.now();
    flowRunning = !!(
      flows.length &&
      opts.year === 1930 &&
      selected < 0 &&
      !reduced()
    );
    if (flowRunning) drawTour();
    else {
      featureRoute(-1);
      paintFlows();
    }
  }
  function update(next) {
    const old = selected,
      prev = opts;
    if (flowRunning && prev.speed !== next.speed) {
      flowStart = (pauseStart ?? performance.now()) - flowTime() / next.speed;
    }
    opts = next;
    selected = next.point;
    rebuild();
    if (!v) setCamera(home(opts.active.includes(1)), 0);
    if (
      prev?.year !== opts.year ||
      old !== selected ||
      !flows.length ||
      prev?.active.includes(1) !== opts.active.includes(1)
    ) {
      replay();
    } else if (opts.year === 1930 && prev.playing !== opts.playing) {
      if (!opts.playing && flowRunning) {
        pauseStart = performance.now();
        cancelAnimationFrame(flowFrame);
      } else if (opts.playing && pauseStart !== null) {
        flowStart += performance.now() - pauseStart;
        pauseStart = null;
        drawTour();
      } else if (opts.playing) replay();
    }
    if (selected >= 0 && old !== selected) {
      if (old < 0) previous = v;
      focus(selected);
    } else if (prev?.year !== opts.year || prev?.land !== opts.land) {
      previous = null;
      setCamera(
        stage(opts.year),
        opts.land ? 1120 : opts.year ? 1450 / opts.speed : 650,
        opts.playing,
      );
    } else if (old >= 0 && selected < 0 && previous) {
      setCamera(previous);
      previous = null;
    } else if (prev?.playing && !opts.playing) {
      cancelAnimationFrame(frame);
      layoutPhotos(v);
      paint();
    } else if (
      !prev ||
      prev.active.includes(1) !== opts.active.includes(1) ||
      prev.playing !== opts.playing ||
      prev.speed !== opts.speed
    )
      setCamera(stage(opts.year), 560, opts.playing);
    else {
      layoutPhotos(v);
      paint();
    }
  }
  const resize = new ResizeObserver(() => {
    if (!opts || (w === root.clientWidth && h === root.clientHeight)) return;
    w = root.clientWidth;
    h = root.clientHeight;
    // A phone positions the chapter using the bottom sheet's CSS. Discard
    // the last desktop camera translation before measuring its new bounds.
    if (w <= 950)
      root.querySelector(".story")?.style.removeProperty("transform");
    setCamera(stage(opts.year), 0);
    if (selected >= 0) {
      previous = v;
      focus(selected);
    }
  });
  resize.observe(root);
  surface.onwheel = (e) => {
    e.preventDefault();
    moveZoom(
      Math.exp(-clamp(e.deltaY, -150, 150) * 0.002),
      e.clientX,
      e.clientY,
      0,
    );
  };
  surface.ondblclick = (e) => {
    if (!e.target.closest(".pin")) moveZoom(1.7, e.clientX, e.clientY);
  };
  let down,
    dragged = false;
  surface.onclick = (e) => {
    if (dragged && e.detail) {
      e.preventDefault();
      return;
    }
    if (!e.target.closest(".pin") && selected >= 0)
      root.querySelector("#sheet .close")?.click();
  };
  surface.onpointerdown = (e) => {
    if (e.button !== 0) return;
    if (!pointer.size) cancelInput();
    down = [e.clientX, e.clientY];
    dragged = pointer.size > 0;
    cancelAnimationFrame(frame);
    // A finger can land on a label. Keep taps on its link while letting
    // both contacts participate in the same map gesture.
    (e.target.closest(".pin") || surface).setPointerCapture(e.pointerId);
    pointer.set(e.pointerId, [e.clientX, e.clientY]);
  };
  function gesture() {
    const [a, b] = [...pointer.values()];
    return b
      ? [
          (a[0] + b[0]) / 2,
          (a[1] + b[1]) / 2,
          Math.max(1, Math.hypot(a[0] - b[0], a[1] - b[1])),
        ]
      : [...a, 1];
  }
  surface.onpointermove = (e) => {
    if (!pointer.has(e.pointerId)) return;
    if (
      pointer.size > 1 ||
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5
    )
      dragged = true;
    const [x, y, len] = gesture();
    pointer.set(e.pointerId, [e.clientX, e.clientY]);
    const [a, b, dist] = gesture();
    const from = pendingView || v;
    const f = clamp((from.d * dist) / len, Math.max(w, h) / 172, 155) / from.d;
    gestureView({
      d: from.d * f,
      x: a + (from.x - x) * f,
      y: b + (from.y - y) * f,
    });
  };
  surface.onpointerup =
    surface.onpointercancel =
    surface.onlostpointercapture =
      (e) => pointer.delete(e.pointerId);
  return {
    update,
    replay,
    zoom: (dir) =>
      dir ? moveZoom(1.55 ** dir) : setCamera(home(opts.active.includes(1))),
    destroy() {
      disposed = true;
      cancelInput();
      resize.disconnect();
      cancelAnimationFrame(frame);
      cancelAnimationFrame(flowFrame);
      heatmap.destroy();
      landscape.destroy();
      pins.replaceChildren();
      texts.replaceChildren();
      paths.replaceChildren();
    },
  };
}
