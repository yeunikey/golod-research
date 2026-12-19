import { chromium } from "playwright";
import fs from "node:fs";
import assert from "node:assert/strict";
import sculptures from "./sculptures.json" with { type: "json" };
import photos from "./photos.json" with { type: "json" };
const base = process.env.ATLAS_TEST_URL || "http://localhost:4173/";
const upload = process.argv.includes("--upload");
fs.mkdirSync("qa", { recursive: true });
function valid(bytes) {
  assert.equal(bytes.toString("ascii", 0, 4), "glTF");
  assert.equal(bytes.readUInt32LE(8), bytes.length);
  const doc = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  assert.ok(
    doc.images?.length && doc.images.every((i) => i.bufferView != null),
  );
  for (const mesh of doc.meshes) {
    const part = mesh.primitives[0];
    const pos = doc.accessors[part.attributes.POSITION];
    assert.equal(pos.count, doc.accessors[part.attributes.TEXCOORD_0].count);
    assert.ok(
      doc.materials[part.material].pbrMetallicRoughness.baseColorTexture,
    );
    assert.ok(pos.min.every((v, i) => pos.max[i] > v));
  }
  assert.ok(doc.accessors[doc.meshes[0].primitives[0].indices].count > 3000);
}
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  for (const [width, height] of [
    [1376, 860],
    [390, 844],
  ]) {
    const p = await browser.newPage({ viewport: { width, height } });
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("response", (r) => {
      if (r.status() >= 400) errors.push(r.status() + " " + r.url());
    });
    await p.goto(base + "#archive");
    await p.waitForSelector(".gallery");
    for (let i = 8; i < photos.length; i++)
      assert.equal(
        await p.locator('#sheet a[href="#photo' + i + '"]').count(),
        1,
      );
    for (const id of Object.keys(sculptures)) {
      const bytes = await (
        await p.request.get(base + "exhibits/" + id + ".glb")
      ).body();
      valid(bytes);
      await p.goto(base + "#photo" + id);
      await p.locator(".view-toggle button:nth-child(2):enabled").waitFor();
      assert.equal(await p.locator(".solid").count(), 0);
      assert.equal(
        await p.locator(".lightbox img").getAttribute("src"),
        photos[id][1],
      );
      await p.locator(".reset-view").click();
      await p.locator(".subject-location").waitFor();
      await p.locator(".view-toggle button").last().click();
      await p.waitForSelector(".solid");
      await p.waitForTimeout(820);
      const before = await p.locator(".solid").screenshot();
      const rect = await p.locator(".solid canvas").boundingBox();

      await p.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
      await p.mouse.down();
      await p.mouse.move(
        rect.x + rect.width * 0.8,
        rect.y + rect.height * 0.55,
        { steps: 4 },
      );
      await p.mouse.up();
      await p.waitForTimeout(350);
      assert(!before.equals(await p.locator(".solid").screenshot()));
      await p.locator(".finish").click();
      await p.locator(".reset-view").click();
      if (id === "4")
        await p.screenshot({ path: "qa/model-" + width + ".jpg" });
      assert(
        await p
          .locator("#sheet")
          .evaluate((e) => e.scrollWidth <= e.clientWidth + 1),
      );
      await p.locator(".view-toggle button").first().click();
      assert.equal(await p.locator(".solid").count(), 0);
    }
    await p.goto(base + "#point29");
    await p.waitForSelector(".sculpture-link");
    await p.locator(".sculpture-link").click();
    await p.waitForSelector(".solid");
    await p.locator("#sheet .close").click();
    await p.waitForSelector('[data-place="29"]');
    await p.locator("#sheet .close").click();
    await p.locator("#guide").click();
    await p.waitForSelector("#chat .prompts button");
    await p.waitForTimeout(500);
    await p.screenshot({ path: "qa/guide-" + width + ".jpg" });
    if (upload && width > 900) {
      await p.goto(base + "#model4");
      await p.setInputFiles(".laboratory input", "public/exhibits/tazy.png");
      const svg = p.locator(".trace svg");
      await svg.waitFor();
      await p.waitForFunction(
        () => document.querySelector(".trace svg")?.viewBox.baseVal.width > 1,
      );
      await p.waitForTimeout(450);
      const points = sculptures[9].polygon;
      for (let i = 0; i < points.length; i += 2) {
        const { x, y } = await svg.evaluate(
          (s, pt) => {
            const { x, y } = new DOMPoint(...pt).matrixTransform(
              s.getScreenCTM(),
            );
            return { x, y };
          },
          points.slice(i, i + 2),
        );
        await p.mouse.click(x, y);
      }
      assert.equal(await svg.locator("circle").count(), points.length / 2);
      await p.screenshot({ path: "qa/mask.jpg" });
      const [response] = await Promise.all([
        p.waitForResponse((r) => r.url().endsWith("/sculpt"), {
          timeout: 160000,
        }),
        p.locator(".laboratory button").first().click(),
      ]);
      assert.equal(response.status(), 200);
      valid(await response.body());
      await p.waitForSelector(".solid");
      await p.waitForTimeout(850);
      await p.screenshot({ path: "qa/custom.jpg" });
    }
    assert.deepEqual(errors, []);
    console.log(
      width,
      "Archive, GLBs, photo first, drag, material, reset, navigation, guide OK",
    );
    await p.close();
  }
} finally {
  await browser.close();
}
