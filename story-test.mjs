import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
fs.mkdirSync("qa", { recursive: true });
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const base = "http://127.0.0.1:4173/";
const errors = [];
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  p.on("pageerror", (e) => errors.push(e.message));
  const start = new Date(2026, 0, 1);
  await p.clock.install({ time: start });
  await p.goto(base);
  await p.waitForSelector(".pin b");
  await p.waitForSelector("#guide canvas[data-ready=true]");
  await p.waitForSelector(".landscape[data-state=ready]");
  await p.clock.pauseAt(new Date(start.getTime() + 15000));
  await p.goto(base + "#watch");
  await p.waitForSelector(".story", { state: "attached" });
  const poses = [];
  for (let y = 1925; y <= 1933; y++) {
    await p.clock.runFor(2200);
    assert.equal(await p.innerText(".dateline b"), String(y));
    assert(await p.isVisible("#guide canvas"));
    assert(await p.isVisible("#share img"));
    const m = await p
      .locator(".base")
      .evaluate((el) => getComputedStyle(el).transform);
    poses.push(m);
    assert.notEqual(m, poses.at(-2));
    if (y === 1930) await p.clock.runFor(2000);
    if ([1925, 1930, 1932].includes(y))
      await p.screenshot({ path: "qa/watch-" + y + ".png" });
    await p.clock.runFor(6800);
  }
  assert.equal(await p.locator("main.playing").count(), 0);
  assert.equal(await p.innerText(".dateline b"), "1933");
  assert(!errors.length);
  await p.clock.resume();
  await p.goto(base + "#time");
  const download = p.waitForEvent("download");
  await p.locator("a[download]").click();
  assert.equal(
    fs.statSync(await (await download).path()).size,
    fs.statSync("public/Asharshylyk.mp4").size,
  );
  console.log(
    "All 9 chapters changed camera and advanced automatically. MP4 download verified.",
  );
} finally {
  await b.close();
}
