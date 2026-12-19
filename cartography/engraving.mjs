// Small engraved vignettes for physical features. All coordinates refer to a
// local 120 x 80 plate. The seed and the map location are independent of zoom.
function engrave(c, kind, seed) {
  const rand = () =>
    (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296;
  const vary = (n) => (rand() - 0.5) * n;
  const ink = "#694221",
    light = "#fff0cc",
    green = "#4b5722";
  c.lineCap = "round";
  c.lineJoin = "round";
  const path = (points, color, width = 1, fill) => {
    c.beginPath();
    for (const [x, y] of points) c.lineTo(x, y);
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (color) {
      c.lineWidth = width;
      c.strokeStyle = color;
      c.stroke();
    }
  };
  const stroke = (p, color, width = 1) => {
    c.lineWidth = width;
    c.strokeStyle = color;
    c.stroke(new Path2D(p));
  };
  function ridge(x, y, w, h, snow) {
    c.save();
    c.translate(x, y);
    c.scale(w / 100, h / 60);
    const spine = 45 + vary(19);
    // Broken skyline, then two opposing sets of hachures running from the
    // crest to the foot. Fine lines end at different heights on each face.
    const skyline = [
      [0, 58],
      [9, 53],
      [17, 45 + vary(5)],
      [22, 36 + vary(8)],
      [27, 33 + vary(6)],
      [30, 26 + vary(6)],
      [spine - 8, 19 + vary(8)],
      [spine - 5, 10],
      [spine, 5],
      [spine + 4, 7],
      [spine + 11, 17 + vary(6)],
      [spine + 15, 18 + vary(7)],
      [spine + 25, 34 + vary(7)],
      [spine + 29, 35],
      [81, 47],
      [92, 53],
      [100, 59],
    ];
    const divide = [
      [spine, 5],
      [spine - 1, 13],
      [spine + 4, 19],
      [spine + 3, 26],
      [spine + 10, 32],
      [spine + 12, 42],
      [spine + 21, 53],
      [spine + 25, 58],
    ];
    const wash = c.createLinearGradient(0, 6, 0, 61);
    wash.addColorStop(0, snow ? "#fff8e3" : "#f6e4bc");
    wash.addColorStop(0.64, "#edd8ae");
    wash.addColorStop(1, "#ceb38800");
    path(skyline, null, 0, wash);
    const shade = c.createLinearGradient(0, 6, 0, 61);
    shade.addColorStop(0, "#947150");
    shade.addColorStop(0.74, "#ad855d");
    shade.addColorStop(1, "#b4916200");
    path([...skyline.slice(8), ...divide.slice().reverse()], null, 0, shade);
    for (let i = 0; i < 26; i++) {
      const t = (i + 0.3) / 26;
      const a = spine + t * 21,
        b = 9 + 43 * t;
      const drop = (54 - b) * (0.55 + 0.45 * rand());
      path(
        [
          [a, b],
          [a + drop * 0.32 + vary(2), b + drop * 0.24],
          [a + drop * 0.47, b + drop * 0.54],
          [a + drop * 0.87 + vary(3), b + drop * 0.84],
          [a + drop * 1.17, b + drop + vary(4)],
        ],
        "#53371ecc",
        0.5 + rand() * 0.56,
      );
    }
    for (let i = 0; i < 14; i++) {
      const x = spine + vary(3) + i * 0.92,
        y = 10 + i * 2.98 + vary(2);
      const d = (55 - y) * (0.38 + 0.56 * rand());
      path(
        [
          [x, y],
          [x - d * 0.31, y + d * 0.28],
          [x - d * 0.45 + vary(4), y + d * 0.59],
          [x - d * 0.92, y + d + vary(4)],
        ],
        "#835835b0",
        0.5 + rand() * 0.44,
      );
    }
    if (snow) {
      path(
        [
          ...skyline.slice(5, 13),
          [spine + 18, 26],
          [spine + 12, 20],
          [spine + 10, 23],
          [spine + 4, 14],
          [spine + 3, 20],
          [spine - 1, 16],
          [spine - 11, 30],
          [spine - 8, 23],
          [30, 26],
        ],
        null,
        0,
        "#fff8dd",
      );
    }
    path(skyline, ink, 1.42);
    path(divide, "#684229bb", 0.89);
    for (let i = 0; i < 18; i++) {
      const x = 8 + rand() * 82,
        y = 53 + rand() * 10;
      path(
        [
          [x, y],
          [x + rand() * 9, y + vary(1.5)],
        ],
        "#7c512a84",
        0.8,
      );
    }
    c.restore();
  }
  if (kind === 11) {
    // A lower, rounded profile for the uplands.
    for (const [x, y, width] of [
      [1, 39, 64],
      [40, 40, 78],
      [20, 52, 71],
    ]) {
      const crest = x + width * (0.44 + vary(0.26)),
        height = 11 + rand() * 10;
      const arc = (t) => {
        const dx = (t - crest) / (t < crest ? crest - x : x + width - crest);
        return y - (height * (1 + Math.cos(dx * Math.PI))) / 2;
      };
      const rim = Array.from({ length: 23 }, (_, i) => {
        const a = x + (i * width) / 22;
        return [a, arc(a) + vary(1.6)];
      });
      path(rim, ink, 1.65, "#f4dcaf");
      for (let j = crest; j < x + width - 6; j += 3) {
        const start = arc(j) + 1;
        path(
          [
            [j, start],
            [j + 2, start + (y - start) * 0.6],
            [j + 7, y + vary(3)],
          ],
          "#835735",
          1,
        );
      }
    }
  } else if (kind === 9 || kind === 10) {
    const snow = kind === 10;
    const top = (snow ? 63 : 51) + vary(14);
    if (rand() < 0.8) ridge(1, 25 + vary(12), 61, top * 0.58, false);
    const side = top * (0.74 + vary(0.34));
    ridge(50, 61 - side, 68, side, snow);
    ridge(9 + vary(13), 69 - top, 88 + vary(14), top, snow);
    if (rand() < 0.65) ridge(63, 42, 49, 25 + vary(8), false);
  } else if (kind === 3) {
    for (let i = 0; i < 45; i++) {
      const x = 58 + vary(97),
        y = 38 + vary(53);
      path(
        [
          [x, y],
          [x + 1.1, y - 0.6],
        ],
        "#a46728a3",
        1.22,
      );
    }
    for (const [x, y, size] of [
      [4, 22, 0.63],
      [25, 4, 1],
      [64, 35, 0.57],
    ]) {
      c.save();
      c.translate(x + vary(6), y + vary(6));
      c.scale(size, size);
      const p = "M1 40 Q17 39 39 18 Q49 14 75 35 Q51 28 43 35 Q33 43 1 40";
      c.fillStyle = "#f9db97";
      c.fill(new Path2D(p));
      c.fillStyle = "#b3742d85";
      c.fill(new Path2D("M39 18 Q49 14 75 35 Q45 24 31 40 Q43 28 39 18"));
      stroke("M1 40 Q17 39 39 18 Q49 14 75 35", "#92511e", 2);
      stroke("M14 45 Q34 44 54 34 M49 42 Q55 39 63 40", "#945e23", 1.2);
      stroke("M26 34 L37 24", light, 2);
      c.restore();
    }
  } else if (kind === 4 || kind === 7) {
    for (const [x, y, s] of [
      [38, 4, 1],
      [72, 15, 0.82],
      [9, 29, 0.72],
      [48, 24, 0.98],
    ]) {
      c.save();
      c.translate(x + vary(8), y + vary(8));
      c.scale(s, s);
      path(
        [
          [15, 0],
          [9, 15],
          [12, 14],
          [6, 25],
          [10, 24],
          [1, 39],
          [11, 37],
          [4, 45],
          [28, 44],
          [23, 37],
          [30, 39],
          [21, 23],
          [25, 26],
          [18, 13],
          [21, 15],
          [15, 0],
        ],
        green,
        1.7,
        "#a0a369",
      );
      path(
        [
          [15, 2],
          [16, 50],
        ],
        green,
        2.1,
      );
      for (let n = 0; n < 6; n++)
        path(
          [
            [16, 13 + n * 5],
            [20 + n * 1.1, 19 + n * 5],
          ],
          green,
          1.75,
        );
      path(
        [
          [2, 50],
          [27, 50],
        ],
        green,
        1.1,
      );
      c.restore();
    }
  } else {
    const pen = kind === 2 ? "#926827" : green;
    for (const [x, y, size] of [
      [2, 26, 0.72],
      [34, 3, 1],
      [69, 29, 0.75],
      [23, 45, 0.56],
    ]) {
      c.save();
      c.translate(x + vary(13), y + vary(10));
      c.scale(size, size);
      for (let k = -2; k <= 2; k++) {
        const dx = 21 + k * 4,
          dy = 30 + vary(2);
        stroke(
          "M" +
            dx +
            " " +
            dy +
            " q" +
            (k * 2 - 1) +
            " -12 " +
            (k * 6 + vary(4)) +
            " " +
            (-26 + Math.abs(k) * 7 + vary(7)),
          pen,
          3.1,
        );
      }
      stroke("M2 31 Q17 28 39 32 M16 36 l17 -1", pen, 1.4);
      c.restore();
    }
  }
}

export function plates() {
  const cache = new Map();
  return (type, seed, pixels) => {
    const width = pixels < 21 ? 24 : pixels < 43 ? 48 : pixels < 86 ? 96 : 180;
    const key = width * 256 + type * 20 + seed;
    if (!cache.has(key)) {
      const a =
        typeof OffscreenCanvas === "function"
          ? new OffscreenCanvas(width, (width * 2) / 3)
          : document.createElement("canvas");
      a.width = width;
      a.height = (width * 2) / 3;
      const c = a.getContext("2d");
      c.scale(width / 120, width / 120);
      engrave(c, type, seed * 178021 + type * 757);
      cache.set(key, a);
    }
    return cache.get(key);
  };
}
