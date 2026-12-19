import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({ reducedMotion: "reduce" });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto("http://127.0.0.1:4173/");
  await p.waitForSelector(".pin b");
  for (const [width, height] of [
    [1440, 900],
    [390, 844],
    [1280, 720],
    [1024, 768],
    [360, 640],
    [844, 390],
  ]) {
    await p.setViewportSize({ width, height });
    await p.waitForTimeout(100);
    const checks = await p.evaluate(async () => {
      const issues = [];
      for (const hash of [
        ...Array.from({ length: 9 }, (_, i) => "year" + (1925 + i)),
        "point2",
        "point28",
        "point9",
        "point30",
        "point31",
        "year1932",
      ]) {
        const change = new Promise((resolve) =>
          window.addEventListener("hashchange", resolve, { once: true }),
        );
        location.hash = hash;
        await change;
        await new Promise((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(resolve)),
        );
        const prints = [...document.querySelectorAll(".paper")];
        if (
          prints.length !==
          (["year1925", "year1926", "year1928"].includes(hash) ? 1 : 2)
        )
          issues.push(hash + " count " + prints.length);
        const obstacles = [
          ...document.querySelectorAll(
            ".pin.chosen b, .pin.prominent b, .story, #sheet.info, nav, footer, aside, #zoom, #share, #toggle, #guide",
          ),
        ].filter((el) => el.checkVisibility({ visibilityProperty: true }));
        for (const print of prints) {
          const { left, top, bottom, right } = print.getBoundingClientRect();
          if (left < 0 || top < 0 || bottom > innerHeight || right > innerWidth)
            issues.push(hash + " outside");
          for (const el of obstacles) {
            const b = el.getBoundingClientRect();
            if (
              Math.min(right, b.right) - Math.max(left, b.left) > 3 &&
              Math.min(bottom, b.bottom) - Math.max(top, b.top) > 3
            )
              issues.push(
                hash + " covers " + (el.id || el.className || el.tagName),
              );
          }
          obstacles.push(print);
        }
      }
      return issues;
    });
    console.log(width, height, checks);
    errors.push(...checks);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
