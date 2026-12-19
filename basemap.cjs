// Fixed north-up Mercator tile. The browser transforms this and the relief together.
const world = require("world-atlas/countries-50m.json");
const { feature } = require("topojson-client");
const hydro = require("./hydro.json");
const fs = require("node:fs");
const merc = (b) =>
  (Math.log(Math.tan(Math.PI / 4 + (b * Math.PI) / 360)) * 180) / Math.PI;
const xy = ([a, b]) => [
  (30 * (a + 18)).toFixed(1),
  (30 * (157 - merc(b))).toFixed(1),
];
const path = (r, closed = true) =>
  "M" + r.map(xy).join("L") + (closed ? "Z" : "");
const countries = feature(world, world.objects.countries).features;
let svg =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 5160 5160" width="5160" height="5160"><defs><linearGradient id="kaz" x2=".34" y2=".95"><stop stop-color="#fff6db"/><stop offset=".5" stop-color="#f8ebc9"/><stop offset="1" stop-color="#ecd1aa"/></linearGradient></defs><rect width="5160" height="5160" fill="#c4dadb"/>';
let outline = "";
for (const f of countries) {
  const polys =
    f.geometry.type === "MultiPolygon"
      ? f.geometry.coordinates
      : [f.geometry.coordinates];
  const d = polys
    .filter((poly) =>
      poly[0].some(([a, b]) => a >= -20 && a < 156 && b >= -18 && b < 85),
    )
    .flat()
    .map((r) =>
      path(
        r.map(([lon, lat]) => [
          lon < -150 && r.some(([a]) => a > 170) ? lon + 360 : lon,
          lat,
        ]),
      ),
    )
    .join("");
  if (!d) continue;
  if (f.id === "398") {
    outline = d;
    continue;
  }
  svg +=
    '<path fill="#ebeadf" fill-rule="evenodd" stroke="#b2a995" stroke-width="1.35" d="' +
    d +
    '"/>';
}
svg +=
  '<path fill="url(#kaz)" stroke="#98704b" stroke-width="2.3" d="' +
  outline +
  '"/>';
hydro.forEach((rings, i) => {
  svg +=
    '<path d="' +
    rings.map((r) => path(r, !i)).join("") +
    '" fill="' +
    (i ? "none" : "#a2c9d0") +
    '" stroke="#8cb6c0" stroke-width="' +
    (i ? 1.35 : 0.85) +
    '"/>';
});
for (let n = -15; n < 155; n += 5) {
  svg +=
    '<path d="M' +
    30 * (n + 18) +
    " 0V5160 M0 " +
    xy([0, Math.min(85, n)])[1] +
    'H5160" stroke="#8d7148" stroke-dasharray="3 6" opacity=".15"/>';
}
fs.writeFileSync("public/atlas.svg", svg + "</svg>");
