import { chromium } from "playwright";
import sharp from "sharp";
import jsQR from "jsqr";
import assert from "node:assert/strict";
import places from "./places.json" with { type: "json" };
import fs from "node:fs";
async function decode(buf) {
  const { data, info } = await sharp(buf)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return jsQR(data, info.width, info.height)?.data;
}
const base = await decode("QR.png");
assert.equal(await (await fetch(base + "link")).text(), base);
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
const tests = [];
fs.mkdirSync("qa", { recursive: true });
const log = (...args) => {
  tests.push(args.join(" "));
  console.log(...args);
};
try {
  for (const width of process.argv.length > 2
    ? process.argv.slice(2).map(Number)
    : [1440, 390]) {
    const small = width === 390;
    const page = await browser.newPage({
      viewport: { width, height: small ? 844 : 900 },
      hasTouch: small,
    });
    const errors = [];
    page.setDefaultTimeout(7000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text().slice(0, 200));
    });
    page.on("response", (r) => {
      if (
        r.status() >= 400 ||
        (!r.url().startsWith(base) && !r.url().startsWith("blob:" + base))
      )
        errors.push(r.status() + " " + r.url());
    });
    const click = (s) => page.locator(s).first().click();
    const count = () => page.locator(".pin").count();
    const heat = (theme, from, to = from) =>
      page.locator(".heat.type" + theme + ":not(.gone)").evaluate(
        (canvas, pair) => {
          const rect = canvas.getBoundingClientRect();
          const [[x, y], [u, v]] = pair.map((id) => {
            const pin = document
              .querySelector('.pin[href="#point' + id + '"]')
              .getBoundingClientRect();
            return [
              ((pin.x - rect.x) * canvas.width) / rect.width,
              ((pin.y - rect.y) * canvas.height) / rect.height,
            ];
          });
          const { data } = canvas
            .getContext("2d")
            .getImageData(0, 0, canvas.width, canvas.height);
          return Array.from({ length: 33 }, (_, i) => {
            const px = Math.floor(x + ((u - x) * i) / 32);
            const py = Math.floor(y + ((v - y) * i) / 32);
            return data[4 * (py * canvas.width + px) + 3];
          });
        },
        [from, to],
      );
    const sleep = (t) => page.waitForTimeout(t);
    const shot = async (name) => {
      await sleep(700);
      await page.screenshot({ path: "qa/" + name + width + ".png" });
    };
    const close = async () => {
      await click("#sheet .close");
      await page.waitForSelector("#sheet", { state: "hidden" });
    };
    const visit = async (hash) => {
      await page.goto(base + "#" + hash);
      await page.waitForSelector("#sheet[open]");
      await sleep(60);
    };
    const zoom = () =>
      page
        .locator(".base")
        .evaluate((e) => new DOMMatrix(getComputedStyle(e).transform).a);
    const ask = async (selector) => {
      const [r] = await Promise.all([
        page.waitForResponse((r) => r.url().endsWith("/ask"), {
          timeout: 90000,
        }),
        click(selector),
      ]);
      const a = await r.json();
      assert(a.answer && !a.error && a.sources, a.error);
      await page.waitForSelector(".thinking", { state: "hidden" });
      return a;
    };
    const qr = async (hash) => {
      await click("#sheet .action");
      await page.waitForSelector("#code img");
      const url = await decode(
        Buffer.from(
          (await page.getAttribute("#code img", "src")).split(",")[1],
          "base64",
        ),
      );
      assert.equal(url, base + "#" + hash);
      await click("#code .close");
    };
    await page.goto(base);
    await page.waitForSelector(".pin b");
    await page.waitForSelector("#guide canvas[data-ready=true]");
    await page.waitForSelector("#share img");
    assert.equal(await decode(await page.locator("#share").screenshot()), base);
    await page.waitForSelector(".landscape[data-state=ready][data-mode=art]");
    assert.match(await page.textContent(".map-scale span"), /^\d+ км$/);
    await shot("map");
    assert.equal(await count(), 22);
    assert.equal(await page.locator(".flows g").count(), 0);
    assert.equal(await page.locator(".route-note").count(), 0);
    assert(!/umap/i.test(await page.innerText("body")));
    const start = await zoom();
    const waitHome = () =>
      page.waitForFunction(
        (initial) =>
          Math.abs(
            new DOMMatrix(
              getComputedStyle(document.querySelector(".base")).transform,
            ).a - initial,
          ) < 0.001,
        start,
      );
    for (let i = 0; i < 6; i++)
      await page.locator("#zoom button").nth(1).click();
    await sleep(410);
    const box = await page.locator(".base").boundingBox();
    assert(
      box.x <= 0.01 &&
        box.y <= 0.01 &&
        box.width + box.x >= width - 0.1 &&
        box.height + box.y >= page.viewportSize().height - 0.1,
    );
    await shot("min");
    await click("#zoom button");
    await sleep(350);
    assert((await zoom()) > 0);
    await page.locator("#zoom button").last().click();
    await waitHome();
    assert(Math.abs((await zoom()) - start) < 0.001);
    assert.equal(await page.locator(".map-kind, .land-link").count(), 0);
    assert.equal(await page.isVisible("#layer-panel"), false);
    await page.waitForFunction(
      (z) =>
        new DOMMatrix(
          getComputedStyle(document.querySelector(".base")).transform,
        ).a === z,
      start,
    );
    const pose = () =>
      page.locator(".base").evaluate((e) => getComputedStyle(e).transform);
    const beforeLayers = await pose();
    await click("#toggle");
    assert.equal(await page.locator("#layers label:visible").count(), 5);
    await page
      .locator("#toggle")
      .evaluate((el) =>
        Promise.all(el.getAnimations().map((anim) => anim.finished)),
      );
    assert.equal(await pose(), beforeLayers);
    assert.equal(
      await page
        .locator("#toggle")
        .evaluate((e) => getComputedStyle(e).backgroundColor),
      "rgb(35, 75, 64)",
    );
    await page.keyboard.press("Escape");
    assert.equal(await page.isVisible("#layer-panel"), false);
    await page.goto(base + "#landscape");
    await page.waitForSelector(".land-rail");
    assert.equal(await count(), 0);
    assert.equal(await page.locator(".flows g").count(), 0);
    await click('.land-rail a[href="#altai"]');
    await page.waitForSelector('.land-rail a[aria-current][href="#altai"]');
    await sleep(1350);
    assert((await zoom()) > start * 3);
    assert.equal(await page.innerText(".labels .focal"), "Алтай");
    if (!small) {
      await page.waitForFunction(
        () => +document.querySelector(".landscape").dataset.details > 0,
      );
    }
    await shot("altai");
    await click("#share");
    await page.waitForSelector("#code img");
    assert.equal(
      await decode(
        Buffer.from(
          (await page.getAttribute("#code img", "src")).split(",")[1],
          "base64",
        ),
      ),
      base + "#altai",
    );
    await click("#code .close");
    await click(".land-rail button");
    await page.waitForSelector(".pin b");
    await waitHome();
    assert(Math.abs((await zoom()) - start) < 0.001);
    await click("#toggle");
    log(
      width,
      "engraving, collapsed layers, physical atlas, Altai QR and return to events passed",
    );
    await page.locator("label").nth(2).click();
    assert.equal(await count(), 32);
    assert.equal(await page.locator(".heat:not(.gone)").count(), 5);
    await page.locator("label").nth(2).click();
    assert.equal(await page.locator(".heat.type2:not(.gone)").count(), 0);
    await page.fill(".search input", "Караганда");
    await click(".results a");
    await page.waitForSelector("#sheet[open]");
    await shot("place");
    assert((await page.innerText("#sheet")).includes("Караганда"));
    await page.waitForSelector("#sheet .portrait canvas[data-ready=true]");
    assert.equal(
      await decode(await page.locator("#share").screenshot()),
      base + "#point2",
    );
    assert((await zoom()) > start);
    assert.equal(await page.locator("#sheet.info img").count(), 0);
    assert.equal(await page.locator(".prints .paper").count(), 2);
    await click(".print[data-photo='2'] .paper");
    await page.waitForSelector('#sheet .lightbox img[src="/photo2.png"]');
    assert.equal(await page.locator('#sheet a[href^="#scene"]').count(),0);
    assert.equal(await page.innerText("#sheet h2"), "Голод в степи");
    await click("#sheet .close");
    await page.waitForSelector("#sheet.info[open]");
    assert.equal(await page.innerText("#sheet h2"), "Караганда");
    assert.equal(await page.locator(".prints .paper").count(), 2);
    await qr("point2");
    await page.reload();
    await page.waitForSelector("#sheet[open]");
    assert.match(await page.innerText("#sheet"), /1 500/);
    await close();
    await waitHome();
    assert(Math.abs((await zoom()) - start) < 0.001);
    await click('.pin[href="#point9"] b');
    await page.waitForSelector("#sheet[open]");
    if (small) await click(".record-tabs button:last-child");
    const reply = await ask("#sheet .prompts button");
    assert.equal(reply.model, "Qwen3-4B");
    assert.match(reply.answer.replaceAll(/\s/g, ""), /3436/);
    assert.doesNotMatch(reply.answer.replaceAll(/\s/g, ""), /35597/);
    await shot("direction");
    await close();
    await click('[data-y="1932"]');
    assert.equal(await count(), 6);
    assert.equal(await page.locator(".flows g").count(), 0);
    const detail = page.locator(".chapterTools a");
    assert.equal(await detail.innerText(), "Подробнее");
    assert.equal(await detail.getAttribute("href"), "#point2");
    assert(
      await detail.evaluate(
        (a) =>
          getComputedStyle(a).backgroundColor !== "rgba(0, 0, 0, 0)" &&
          parseFloat(getComputedStyle(a).borderRadius) >= 10,
      ),
    );
    await shot("year");
    await sleep(900);
    assert.equal(await page.locator(".prints .paper").count(), 2);
    assert.equal(await page.locator(".heat:not(.gone)").count(), 3);
    for (const [from, to] of [
      [6, 2],
      [2, 1],
      [1, 7],
    ]) {
      const path = await heat(0, from, to);
      assert(
        Math.min(...path) > 45,
        "Gap in the 1932 field between " + from + " and " + to,
      );
      assert(path[0] > 175 && path[32] > 175 && path[16] < path[0]);
    }
    await page.screenshot({ path: "qa/heat1932-" + width + ".png" });
    log(
      width,
      "1932 colour field continuous between Atbasar, Karaganda, Karkaraly and Lepsy",
    );
    await click('[data-y="1933"]');
    assert.equal(await count(), 3);
    await page.locator(".rail input").focus();
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("ArrowLeft");
    assert.equal(await page.locator(".rail input").inputValue(), "1931");
    assert.equal(await page.locator(".flows g").count(), 9);
    await click(".every");
    await click(".play");
    await page.waitForSelector('[data-y="1926"].active', { timeout: 15000 });
    await click(".play");
    await click(".every");
    await click('[data-y="1925"]');
    await page.waitForTimeout(1650);
    assert.match(await page.innerText(".story"), /Кызылорда/);
    assert((await zoom()) > start);
    await click('[data-y="1930"]');
    const length = () =>
      page
        .locator(".flows g path")
        .first()
        .evaluate((e) => e.getTotalLength());
    await sleep(300);
    const l0 = await length();
    assert.equal((await heat(1, 9))[0], 0);
    await sleep(3350);
    assert((await length()) > l0 + 5);
    assert((await heat(1, 9))[0] > 140);
    assert.equal((await heat(1, 17))[0], 0);
    // The final arrow now waits until the previous eight have arrived.
    await page.waitForFunction(
      () => document.querySelector("#flow17")?.style.opacity === "1",
      null,
      { timeout: 9000 },
    );
    await page.waitForSelector('.pin[href="#point17"] b');
    await sleep(850);
    assert((await heat(1, 17))[0] > 140);
    // Neighbouring feathered edges may meet, but destinations beyond the
    // smoothing radius must fall below 5% opacity or fully clear for large gaps.
    assert(Math.min(...(await heat(1, 14, 16))) < 0.05 * 255);
    assert.equal(Math.min(...(await heat(1, 15, 16))), 0);
    await click(".every");
    log(width, "chapter zoom, heat zones and gradual migration line passed");
    log(
      width,
      "zoom, 32 marks, filters, search, QR and reload, slider, autoplay, migration QA passed",
    );
    await visit("point31");
    await click(".note");
    await page.waitForSelector("#sheet .assistant");
    assert.match(await page.innerText("#sheet"), /200 человек/);
    await qr("doc0");
    await page.locator("#sheet .roles button").nth(1).click();
    const docReply = await ask("#sheet .prompts button");
    assert.match(docReply.answer, /ГАПО|39|Павлодарской области/i);
    await visit("doc1");
    await page.fill("#sheet form input", "Сколько смертей зафиксировано?");
    const docOne = await ask("#sheet form button");
    assert.match(docOne.answer, /498/);

    await visit("point30");
    assert.equal(
      await page.locator(".prints img[src='/image1.png']").count(),
      0,
    );
    await click(".print[data-photo='3'] .paper");
    await page.waitForSelector("#sheet .original");
    assert.match(await page.innerText("#sheet"), /719/);
    await qr("photo3");
    const photoReply = await ask("#sheet .prompts button");
    assert.match(photoReply.answer, /Семе|барак/i);

    await visit("scene4");
    await page.waitForSelector(".modes button:not([disabled])");
    await shot("scene");
    const canvas = page.locator("#sheet canvas");
    const before = await canvas.screenshot();
    const rect = await canvas.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      rect.x + rect.width * 0.75,
      rect.y + rect.height * 0.42,
      { steps: 6 },
    );
    await page.mouse.up();
    assert(!(await canvas.screenshot()).equals(before));
    await page.locator(".modes button").nth(1).click();
    await shot("cloud");
    await page.locator(".modes button").nth(2).click();
    await page.locator(".modes button").last().click();
    await qr("scene4");
    const [conversion] = await Promise.all([
      page.waitForResponse((res) => res.url() === base + "scene", {
        timeout: 150000,
      }),
      page.setInputFiles("input[type=file]", "public/photo0.png"),
    ]);
    assert.equal(conversion.status(), 200);
    await page.waitForSelector(".fileTools button:not([disabled])");
    assert.equal(await page.innerText("#sheet h2"), "Ваш снимок");
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      click(".fileTools button"),
    ]);
    const ply = fs.readFileSync(await download.path());
    assert(ply.subarray(0, 300).toString().includes("element vertex 54435"));
    assert(ply.length > 1200000);
    log(
      width,
      "uploaded a test photo, generated and read a coloured PLY with 54,435 vertices",
    );

    for (let i = 0; i < 4; i++) {
      await visit("scene" + i);
      await page.waitForSelector(".modes button:not([disabled])");
    }
    for (const k of [
      "time",
      "archive",
      "60",
      "65",
      "about",
      "doc1",
      "doc2",
      ...Array.from({ length: 8 }, (_, i) => "photo" + i),
    ]) {
      await visit(k);
      assert((await page.innerText("#sheet h2")).length > 0);
    }
    if (!small) {
      for (let i = 0; i < 32; i++) {
        await visit("point" + i);
        assert.equal(await page.innerText("#sheet h2"), places[i].label);
        assert.equal(await page.locator(".info .roles button").count(), 3);
        assert.equal(
          await page.locator(".info .citation, .info .source").count(),
          0,
        );
      }
    }
    await close();
    await click("#guide");
    const general = await ask("#chat .prompts button");
    assert.match(general.answer, /коллективизац/i);
    assert(general.sources.length);
    await page.fill("#chat input", "как приготовить пиццу?");
    const absent = await ask("#chat form button");
    assert.match(absent.answer, /нет уверенного/);
    assert.deepEqual(errors, []);
    log(
      width,
      "photo archive, city records, five scenes, 3D controls, QR links and Qwen passed, no HTTP or console errors",
    );
    await page.close();
  }
} finally {
  await browser.close();
  fs.writeFileSync("qa/results.txt", tests.join("\n"));
}
