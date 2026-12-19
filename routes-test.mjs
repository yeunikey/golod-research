import { chromium } from "playwright";
import assert from "node:assert/strict";
import fs from "node:fs";
const places = JSON.parse(fs.readFileSync("places.json", "utf8"));
const totals = places.filter((p) => p.k === 1).reduce((s, p) => s + p.count, 0);
assert.equal(totals + 13511, 35597);
const base = process.env.TEST_ORIGIN || "http://127.0.0.1:4173";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await b.newPage({ viewport: { width: 1366, height: 768 } });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.addInitScript(() => {
    window.__ATLAS_FILM__ = true;
  });
  const start = new Date(2026, 0, 1);
  await p.clock.install({ time: start });
  await p.goto(base);
  await p.waitForSelector(".landscape[data-state=ready]");
  await p.clock.pauseAt(new Date(+start + 20000));
  const click = (selector) =>
    p
      .locator(selector)
      .first()
      .evaluate((el) => el.click());
  assert.equal(await p.locator(".flows g, .route-note").count(), 0);
  await click('[data-y="1929"]');
  await p.waitForSelector(".chapter", { state: "attached" });
  await click(".play");
  await p.waitForSelector("main.playing");
  await p.clock.runFor(8950);
  assert.equal(await p.locator(".flows g").count(), 0);
  await p.clock.runFor(50);
  await p.waitForSelector(".chapter .route-note", { state: "attached" });
  const lengths = () =>
    p
      .locator(".flows g path:first-child")
      .evaluateAll((nodes) => nodes.map((n) => n.getTotalLength()));
  const ids = new Set();
  await p.clock.runFor(700);
  assert((await lengths()).every((l) => l < 0.01));
  assert(
    await p
      .locator(".flows g")
      .evaluateAll((nodes) =>
        nodes.every((node) => node.style.opacity === "0"),
      ),
  );
  await p.clock.runFor(600);
  for (let i = 0; i < 9; i++) {
    const current = await p.locator(".pin.arriving").getAttribute("href");
    const id = Number(current.slice(6));
    assert(!ids.has(id));
    ids.add(id);
    const label = await p.innerText(".route-title");
    assert(label.includes(places[id].label));
    if (places[id].modernCountry)
      assert(label.includes(places[id].modernCountry));
    const before = await lengths();
    assert.equal(before.filter((n) => n > 1).length, i + 1);
    await p.clock.runFor(200);
    const after = await lengths();
    assert.equal(after.filter((v, j) => v > before[j] + 1).length, 1);
    if (i === 3) {
      await click(".play");
      await p.waitForSelector("main.playing", { state: "detached" });
      await p.clock.runFor(1700);
      assert.equal(
        await p.locator(".pin.arriving").getAttribute("href"),
        current,
      );
      await click(".play");
      await p.waitForSelector("main.playing");
    }
    if (i < 8) await p.clock.runFor(820);
  }
  await p.clock.runFor(720);
  assert.equal((await lengths()).filter((n) => n > 1).length, 9);
  console.log(
    "Nine consecutive strokes with matching captions and pause passed.",
  );
  await click(".play");
  await p.waitForSelector(".replay-routes", { state: "attached" });
  await click(".replay-routes");
  await p.clock.runFor(1300);
  assert.equal((await lengths()).filter((n) => n > 1).length, 1);
  await click(".speed");
  await p.clock.runFor(840);
  assert.equal((await lengths()).filter((n) => n > 1).length, 2);
  await click(".route-note a");
  await p.waitForSelector(".route-index");
  assert.equal(await p.locator(".route-index > div").count(), 7);
  assert.equal(await p.locator(".route-index a").count(), 9);
  assert(
    (await p.innerText(".destinations"))
      .replaceAll(/\s/g, "")
      .includes("13511"),
  );
  await click('.route-index a[href="#point15"]');
  await p.waitForSelector(".pointData");
  assert.match(await p.innerText(".pointData"), /Россия/);
  assert.deepEqual(errors, []);
  console.log(
    "Replay, speed, seven countries, totals and region detail passed.",
  );
} finally {
  await b.close();
}
