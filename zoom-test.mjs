import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [width, height, hash] of [
    [1440, 900, "point20"],
    [1280, 720, "year1929"],
    [390, 844, "point20"],
  ]) {
    const mobile = width < 600;
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: mobile,
    });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto("http://127.0.0.1:4173/#" + hash);
    await p.waitForSelector(".landscape[data-state=ready]");
    await p.waitForSelector(".portrait canvas[data-ready=true]");
    await p.waitForTimeout(2000);
    const scale = () =>
      p
        .locator(".base")
        .evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const initial = await scale();
    const tracked = await p.evaluateHandle(() => {
      const nodes = [...document.querySelectorAll(".print")];
      let changes = 0,
        hidden = 0;
      const tracker = new MutationObserver((m) => (changes += m.length));
      for (const node of nodes) tracker.observe(node, { attributes: true });
      let animation;
      function tick() {
        if (
          nodes.some(
            (n) =>
              !n.isConnected ||
              !n.checkVisibility({
                opacityProperty: true,
                visibilityProperty: true,
              }),
          )
        )
          hidden++;
        animation = requestAnimationFrame(tick);
      }
      tick();
      return () => {
        tracker.disconnect();
        cancelAnimationFrame(animation);
        return { photos: nodes.length, changes, hidden };
      };
    });
    // The left contact may start on the Turgai label. The map should still zoom.
    if (mobile) {
      const cdp = await p.context().newCDPSession(p);
      const pinch = (type, distance) =>
        cdp.send("Input.dispatchTouchEvent", {
          type,
          touchPoints: distance
            ? [-1, 1].map((sign, id) => ({
                x: 195 + sign * distance,
                y: 238,
                id,
              }))
            : [],
        });
      await pinch("touchStart", 28);
      for (let d = 30; d <= 52; d += 2) await pinch("touchMove", d);
      await p.waitForTimeout(100);
      assert((await scale()) > initial * 1.5);
      for (let d = 50; d >= 28; d -= 2) await pinch("touchMove", d);
      await pinch("touchEnd");
      assert.equal(new URL(p.url()).hash, "#" + hash);
    } else {
      await p.mouse.move(width * 0.28, height * 0.4);
      for (let step = 0; step < 100; step++) {
        await p.mouse.wheel(0, Math.floor(step / 10) % 2 ? 42 : -42);
        if (step === 9) {
          await p.waitForTimeout(260);
          assert((await scale()) > initial * 1.8);
        }
      }
    }
    await p.waitForTimeout(610);
    const result = await tracked.evaluate((done) => done());
    console.log(width, hash, result);
    assert(Math.abs((await scale()) - initial) < 0.01);
    assert.deepEqual(result, { photos: 2, changes: 0, hidden: 0 });
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
