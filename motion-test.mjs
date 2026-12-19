import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1470, height: 836 },
    reducedMotion: "no-preference",
  });
  const url = new URL(
    "#year1933",
    process.env.TEST_ORIGIN || "http://127.0.0.1:4173/",
  );
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(url.href);
  await p.waitForSelector(".dateline b i");
  await p.evaluate(async () => {
    const sample = document.createElement("div");
    sample.id = "test-glyphs";
    sample.style.cssText = "position:fixed;top:0;left:0";
    sample.textContent = "ӘәҒғҚқҢңӨөҰұҮүҺһІі";
    document.body.append(sample);
    await document.fonts.load(
      "600 18px " + getComputedStyle(sample).fontFamily,
      sample.textContent,
    );
    await document.fonts.ready;
  });
  const client = await p.context().newCDPSession(p);
  await client.send("DOM.enable");
  await client.send("CSS.enable");
  const { root } = await client.send("DOM.getDocument");
  for (const selector of [
    "#test-glyphs",
    ".chapter h3",
    ".rail button.active",
    ".pin.prominent span",
  ]) {
    const { nodeId } = await client.send("DOM.querySelector", {
      nodeId: root.nodeId,
      selector,
    });
    const { fonts } = await client.send("CSS.getPlatformFontsForNode", {
      nodeId,
    });
    console.log(
      selector,
      fonts.map((f) => [f.familyName, f.glyphCount]),
    );
    const family =
      selector === "#test-glyphs" ? /Manrope|Noto Sans/i : /Manrope/i;
    assert(
      fonts.length > 0 &&
        fonts.every((f) => f.isCustomFont && family.test(f.familyName)),
    );
  }
  await p.evaluate(() => document.getElementById("test-glyphs").remove());
  await p.waitForTimeout(2000);
  assert.equal(await p.innerText(".dateline b"), "1933");
  assert(
    await p.evaluate(() => {
      const r = document.querySelector(".chapter").getBoundingClientRect();
      return Array.from(document.querySelectorAll(".paper"), (el) =>
        el.getBoundingClientRect(),
      ).every(
        (a) =>
          !a.width ||
          a.right <= r.left ||
          a.left >= r.right ||
          a.top >= r.bottom ||
          a.bottom <= r.top,
      );
    }),
    "Photos overlap chapter after loading fonts",
  );
  await p.evaluate(() => {
    window.started = [];
    document.addEventListener("animationstart", (e) =>
      window.started.push(e.animationName),
    );
  });
  await p.click('.rail button[data-y="1930"]');
  await p.waitForFunction(
    () => document.querySelector(".dateline b")?.textContent === "1930",
  );
  await p.waitForTimeout(1250);
  const started = await p.evaluate(() => window.started);
  console.log("Animations", Array.from(new Set(started)));
  assert.equal(started.filter((n) => n === "numeral").length, 4);
  assert(started.includes("chapter-in"));
  const checkThumb = async () =>
    assert(
      await p.evaluate(() => {
        const track = document.querySelector(".year-track");
        const center =
          track.getBoundingClientRect().left +
          parseFloat(getComputedStyle(track, "::after").left);
        const year = document
          .querySelector(".rail .active")
          .getBoundingClientRect();
        return Math.abs(center - year.left - year.width / 2) < 1;
      }),
      "Slider is not aligned with year",
    );
  await checkThumb();
  await p.waitForFunction(
    () =>
      Array.from(document.querySelectorAll('g[id^="flow"] circle')).some(
        (c) => +c.getAttribute("r") > 6,
      ),
    null,
    { timeout: 8000 },
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.evaluate(() => (window.started = []));
  await p.click('.rail button[data-y="1926"]');
  await p.waitForFunction(
    () => document.querySelector(".dateline b")?.textContent === "1926",
  );
  await p.waitForTimeout(500);
  assert.deepEqual(await p.evaluate(() => window.started), []);
  await checkThumb();
  assert.deepEqual(errors, []);
  console.log(
    "Manrope, photo layout, year changes, routes, slider and reduced motion OK",
  );
} finally {
  await browser.close();
}
