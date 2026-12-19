import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
import sharp from "sharp";
const dir = new URL("../public/geo/", import.meta.url);
const read = (name) => fs.readFileSync(new URL(name, dir));
for (let x = 0; x < 12; x++) {
  for (let y = 0; y < 8; y++) {
    const { width, height } = await sharp(
      read(x + "-" + y + ".webp"),
    ).metadata();
    assert.equal(width, x === 11 ? 512 : 1024);
    assert.equal(height, 1024);
  }
}
const symbols = read("symbols.bin");
assert.equal(symbols.length % 10, 0);
for (let i = 0; i < symbols.length; i += 10) {
  assert(symbols.readUInt16LE(i) < 11776);
  assert(symbols.readUInt16LE(i + 2) < 8192);
  assert([1, 2, 3, 4, 5, 7, 9].includes(symbols.readUInt16LE(i + 4)));
  assert(symbols.readUInt16LE(i + 8) <= 2);
}
// Test the actual compiled paths with the browser's even-odd fill rule.

const b = await chromium.launch({ channel: "chrome" });
try {
  const p = await b.newPage();
  const marks = await p.evaluate(
    ({ lakes, sea, kaz }) => {
      const c = document.createElement("canvas").getContext("2d");
      const paths = [lakes, sea, kaz].map((d) => new Path2D(d));
      const sample = (lon, lat) => {
        const x = ((lon - 33.75) * 65536) / 360,
          y =
            ((78.75 -
              (Math.asinh(Math.tan((lat * Math.PI) / 180)) * 180) / Math.PI) *
              65536) /
            360;
        return paths.map((d) => c.isPointInPath(d, x, y, "evenodd"));
      };
      return {
        aral: sample(59.65, 45.2),
        balkhash: sample(76, 46.64),
        caspian: sample(50.3, 42.2),
        baykonur: sample(63.34, 45.95),
        aydar: sample(67.43, 40.78),
        east: sample(84.15, 47.95),
        sary: sample(57.37, 41.94),
        karaganda: sample(73.1, 49.8),
        south: sample(71.57, 39.7),
      };
    },
    JSON.parse(read("lines.json")),
  );

  assert(marks.aral[0] && marks.balkhash[0] && marks.east[0]);
  assert(marks.caspian[1] || marks.caspian[0]);
  assert(marks.baykonur[2] && marks.karaganda[2] && !marks.south[2]);
  assert(!marks.sary[0] && !marks.aydar[0] && !marks.karaganda[0]);
} finally {
  await b.close();
}
console.log(
  "96 terrain tiles, " +
    symbols.length / 10 +
    " symbols and 9 control locations passed.",
);
