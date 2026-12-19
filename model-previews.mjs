// Re-render catalogue thumbnails from the built GLBs in a local browser.
import { chromium } from "playwright";
import sculptures from "./sculptures.json" with { type: "json" };
const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1366, height: 768 },
    reducedMotion: "reduce",
  });
  await p.goto("http://127.0.0.1:4173/");
  await p.addStyleTag({
    content: `
    .lightbox {width:540px;height:380px;border-radius:0}
    .lightbox .reset-view, .lightbox:before {display:none}
    .lightbox canvas{scale:.88;outline:none!important}
    .lightbox *:focus-visible{outline:none!important}
    `,
  });
  for (const key of Object.keys(sculptures)) {
    await p.goto("http://127.0.0.1:4173/#model" + key);
    await p.waitForSelector(
      '.catalog a.download[href="/exhibits/' + key + '.glb"]',
    );
    await p.locator(".view-toggle button").last().click();
    await p.locator(".solid canvas").press("ArrowRight");
    await p
      .locator(".lightbox")
      .screenshot({
        path: "public/exhibits/preview-" + key + ".jpg",
        quality: 91,
      });
  }
} finally {
  await browser.close();
}
