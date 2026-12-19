// Arrange the prints for the end of each camera move. They stay on the
// screen as editorial material, separate from the geolocated pins.
const intersects = ([x, y, r, b], [u, v, s, t]) =>
  x < s && y < t && r > u && b > v;
const pad = ([x, y, r, b], n) => [x - n, y - n, r + n, b + n];
const box = (el) => {
  const { left, top, right, bottom } = el.getBoundingClientRect();
  return [left, top, right, bottom];
};

export function arrangePrints(
  root,
  { w, h, story, point, year, sites, scale },
) {
  const prints = [...root.querySelectorAll(".print")];
  if (!prints.length) return [];
  const mobile = w <= 950;
  const widePhone = mobile && h <= 600 && w >= 580;
  const landscape = widePhone && !!story;
  const sideSheet = point >= 0 && (!mobile || widePhone);
  const sheet = root.querySelector("#sheet.info");
  const side = root.querySelector("aside");
  const left = landscape
    ? story[2] + 12
    : mobile
      ? 12
      : side?.offsetWidth
        ? side.offsetWidth + 41
        : 23;
  const right =
    w -
    (sideSheet
      ? (sheet?.offsetWidth || w * 0.58) + (mobile ? 12 : 40)
      : mobile
        ? 12
        : 23);
  const top = mobile
    ? point >= 0 || landscape || root.classList.contains("playing")
      ? 63
      : 111
    : 83;
  const bottom = landscape
    ? h - 95
    : mobile
      ? (sideSheet
          ? h
          : point >= 0
            ? h - (sheet?.offsetHeight || h * 0.61)
            : (story?.[1] ?? h - 90)) - 14
      : h - 117;
  const width = right - left,
    height = bottom - top;
  const compact =
    mobile ||
    width < 495 ||
    height < 380 ||
    (story && (width < 830 || (height < 550 && width < 960)));
  const tiny = height < 145;
  const target = sites.find((p) => p.primary);
  const corridors = [];
  for (const [i, a] of sites.entries()) {
    for (const b of sites.slice(i + 1)) {
      if (a.theme !== b.theme || Math.hypot(a.x - b.x, a.y - b.y) > 9.5 * scale)
        continue;
      const x = (a.x + b.x) / 2,
        y = (a.y + b.y) / 2 + 0.5 * scale;
      corridors.push([x - scale, y - scale, x + scale, y + scale]);
    }
  }
  const obstacles = [];
  if (story && !mobile) obstacles.push(pad(story, 20));
  for (const el of root.querySelectorAll(
    "#zoom, #guide .portrait, #guide .speech, #guide .guide-cta, #toggle, #share, footer",
  )) {
    if (el.offsetWidth && getComputedStyle(el).visibility !== "hidden")
      obstacles.push(pad(box(el), 9));
  }
  let nameBox;
  if (target) {
    const { x, y } = target;
    const radius = mobile ? Math.min(75, w * 0.19) : 107;
    nameBox = [x - radius, y - (point >= 0 ? 56 : 37), x + radius, y + 55];
  }
  const reserved = [];
  for (const [i, el] of prints.entries()) {
    const id = +el.dataset.photo;
    const portrait = id === 2 || id === 7;
    const facingRight =
      (i === 0) ===
      (point >= 0 ? point % 2 === 0 : ![1926, 1930, 1932].includes(year));
    const factor = compact ? 0.29 : 0.31;
    const size = Math.min(
      compact ? 114 : year === 1930 && point < 0 ? 169 : point >= 0 ? 206 : 186,
      Math.max(68, Math.min(width * factor, height * (compact ? 0.38 : 0.32))),
    );
    const pw = Math.round(size * (portrait ? 0.77 : 1));
    const ph = Math.round(
      tiny
        ? Math.max(44, Math.min(78, height))
        : size * (portrait ? 0.93 : 0.68) + (compact ? 27 : 49),
    );
    const maxX = right - pw,
      maxY = Math.max(top, bottom - ph);
    const nearPanel = story && !mobile;
    const aimX = nearPanel
      ? facingRight
        ? story[2] - pw * 0.45
        : story[0] - pw * 0.55
      : facingRight
        ? maxX - width * 0.035
        : left + width * 0.035;
    const aimY = nearPanel
      ? i || year === 1930
        ? story[3] + 36
        : story[1] - ph - 32
      : i
        ? maxY - height * 0.05
        : top + height * 0.04;
    const candidates = [];
    // Include the edges of the text panel in addition to regular layout slots.
    const xs = [aimX],
      ys = [aimY];
    if (landscape && nameBox) {
      // Narrow gaps between a label and the guide can fall between grid slots.
      xs.push(nameBox[0] - pw - 6, nameBox[2] + 6);
      ys.push(nameBox[1] - ph - 6, nameBox[3] + 6);
    }
    if (story && !mobile) {
      xs.push(
        story[0] - pw - 25,
        story[2] + 25,
        story[0] + 10,
        story[2] - pw - 10,
      );
      ys.push(story[1] - ph - 23, story[3] + 23);
    }
    for (let step = 0; step <= 10; step++) {
      xs.push(left + ((maxX - left) * step) / 10);
      ys.push(top + ((maxY - top) * step) / 10);
    }
    for (const x of xs)
      for (const y of ys) {
        if (x < left || x > maxX || y < top || y > maxY) continue;
        const rect = [x, y, x + pw, y + ph];
        let score = Math.hypot(x - aimX, y - aimY);
        if (nameBox && intersects(rect, nameBox)) score += 3800;
        for (const other of obstacles)
          if (intersects(rect, other)) score += 60000;
        for (const other of reserved) {
          if (intersects(rect, other)) score += 30000;
          const distanceX = Math.abs(x + pw / 2 - (other[0] + other[2]) / 2);
          score += Math.max(0, pw * 1.12 - distanceX) * 1.8;
        }
        for (const area of corridors) if (intersects(rect, area)) score += 265;
        for (const pin of sites) {
          const dx = Math.max(0, x - pin.x, pin.x - x - pw);
          const dy = Math.max(0, y - pin.y, pin.y - y - ph);
          score += Math.max(0, (mobile ? 28 : 62) - Math.hypot(dx, dy)) * 4;
          if (
            intersects(rect, [pin.x - 13, pin.y - 14, pin.x + 13, pin.y + 14])
          )
            score += pin.primary ? 50000 : 1050;
        }
        candidates.push({ x, y, score, rect });
      }
    const best = candidates.reduce((a, b) => (a.score <= b.score ? a : b));
    el.classList.toggle("compact", compact);
    el.classList.toggle("tiny", tiny);
    el.style.setProperty("--tilt", facingRight ? "3deg" : "-3.5deg");
    el.style.setProperty("--slide", facingRight ? "22px" : "-22px");
    el.style.width = pw + "px";
    el.style.height = ph + "px";
    el.style.left = Math.round(best.x) + "px";
    el.style.top = Math.round(best.y) + "px";
    reserved.push(pad(best.rect, 13));
  }
  return reserved;
}
