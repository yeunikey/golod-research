import { chromium } from "playwright";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";

mkdirSync("qa", { recursive: true });
const base = process.env.TEST_ORIGIN || "http://127.0.0.1:4173";
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const errors = [];
const playing = (p, year) =>
  p.waitForFunction(
    (year) => {
      const audio = document.querySelector("audio");
      return (
        audio &&
        +audio.dataset.year === year &&
        !audio.paused &&
        audio.currentTime > 0.15 &&
        audio.readyState >= 2
      );
    },
    year,
    { timeout: 15000 },
  );

try {
  const p = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p.on("pageerror", (e) => errors.push(e.message));
  const responses = new Map();
  p.on("response", async (response) => {
    if (!response.url().endsWith("/ask") || !response.ok()) return;
    const take = await response.json();
    if (take.year && take.model === "Qwen3-4B" && take.audio)
      responses.set(take.year, take.text);
  });
  await p.goto(base + "/");
  await p.waitForSelector("#guide canvas[data-ready=true]");
  const first = p.waitForResponse((r) => r.url().endsWith("/ask") && r.ok(), {
    timeout: 20000,
  });
  await p.hover(".play");
  await (await first).finished();
  await p.waitForTimeout(150);
  await p.click(".play");
  await playing(p, 1925);
  const sample = () =>
    p.locator("audio").evaluate((a) => ({
      paused: a.paused,
      time: a.currentTime,
      muted: a.muted,
      rate: a.playbackRate,
      source: a.dataset.source,
      text: a.dataset.text,
    }));
  await p.waitForSelector('#guide canvas[data-mouth]:not([data-mouth="0"])');
  await p.waitForSelector(".captions .reading");
  await p.click(".voice");
  await p.waitForSelector('#guide canvas[data-mouth="0"]');
  assert.equal((await sample()).muted, true);
  await p.click(".voice");
  await p.click(".play");
  const pause = await sample();
  assert(pause.paused && !pause.muted);
  await p.waitForTimeout(350);
  assert.equal((await sample()).time, pause.time);
  await p.click(".play");
  await playing(p, 1925);
  assert((await sample()).time >= pause.time - 0.15);
  await p.click(".speed");
  await p.click(".speed");
  await playing(p, 1925);
  assert.equal((await sample()).rate, 2);
  const live = [];
  for (let year = 1925; year <= 1933; year++) {
    await playing(p, year);
    const take = await sample();
    assert.equal(await p.innerText(".dateline b"), String(year));
    assert(take.text?.length > 50);
    assert.equal(
      await p
        .locator(".captions div")
        .allTextContents()
        .then((lines) => lines.join(" ").replaceAll("\u00a0", " ")),
      take.text,
    );
    await p.waitForSelector(".captions .reading");
    const placement = await p.evaluate(() => {
      const text = document
        .querySelector("#guide .speech")
        .getBoundingClientRect();
      const face = document
        .querySelector("#guide canvas")
        .getBoundingClientRect();
      const rail = document.querySelector("footer").getBoundingClientRect();
      return (
        text.top >= face.bottom - 8 &&
        text.left > rail.right &&
        text.bottom <= innerHeight &&
        text.right <= innerWidth
      );
    });
    assert(
      placement,
      "Captions must sit below the guide and clear of the year slider",
    );
    const rendered = await p
      .locator(".captions span")
      .evaluateAll((words) => words.map((w) => +w.style.opacity));
    assert(rendered.some((t) => t > 0) && rendered.some((t) => t === 0));
    if (take.source === "qwen") {
      assert.equal(take.text, responses.get(year));
      live.push(year);
    }
    await p.waitForSelector('#guide canvas[data-mouth]:not([data-mouth="0"])', {
      timeout: 3000,
    });
    if (year === 1930) {
      await p.waitForTimeout(1650);
      await p.screenshot({ path: "qa/voice-migration.png" });
    }
    console.log(year, take.source);
  }
  await p.waitForSelector("main.playing", { state: "detached" });
  assert((await sample()).paused);
  assert(live.length >= 6, "Too many fallback chapters");
  const phone = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
  });
  phone.on("pageerror", (e) => errors.push(e.message));
  await phone.route("**/ask", (route) => route.fulfill({ status: 503 }));
  await phone.addInitScript(() => {
    const play = HTMLMediaElement.prototype.play;
    let unlocked = false;
    document.addEventListener(
      "pointerdown",
      () => {
        unlocked = true;
      },
      { once: true },
    );
    HTMLMediaElement.prototype.play = function () {
      if (!unlocked)
        return Promise.reject(
          new DOMException("Gesture required", "NotAllowedError"),
        );
      return play.call(this);
    };
  });
  await phone.goto(base + "/#watch");
  await phone.waitForSelector(".voice.blocked");
  await phone.screenshot({ path: "qa/voice-unlock.png" });
  await phone.tap(".voice.blocked");
  await playing(phone, 1925);
  assert.equal(await phone.getAttribute("audio", "data-source"), "recording");
  await phone.waitForTimeout(2450);
  await phone.waitForSelector("#guide .captions .reading");
  assert.equal(
    (await phone.locator(".captions div").allTextContents()).join(" "),
    await phone.getAttribute("audio", "data-text"),
  );
  await phone.screenshot({ path: "qa/voice-written.png" });
  await phone.tap('[data-y="1933"]');
  await phone.waitForFunction(() => document.querySelector("audio").paused);
  await phone.tap(".voice");
  await playing(phone, 1933);
  await phone.tap("#guide .speech");
  await phone.waitForFunction(() => document.querySelector("audio").paused);
  await phone.waitForSelector("#chat:not([hidden])");
  assert.deepEqual(errors, []);
  console.log(
    "Voice, mouth animation, playback controls, QR unlock and offline takes verified.",
  );
} finally {
  await browser.close();
}
