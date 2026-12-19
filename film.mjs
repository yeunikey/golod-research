import { chromium } from "playwright";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, writeFileSync } from "node:fs";
mkdirSync("qa", { recursive: true });
execFileSync(".venv/Scripts/python.exe", ["ai/voice.py"], {
  windowsHide: true,
});
const fps = +(process.env.FILM_FPS || 24);
const executable = execFileSync(".venv/Scripts/python.exe", [
  "-c",
  "import imageio_ffmpeg as f;print(f.get_ffmpeg_exe())",
])
  .toString()
  .trim();
const b = await chromium.launch({
  channel: "chrome",
  args: [
    "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling",
  ],
});
const name = fps < 10 ? "qa/story-check.mp4" : "Asharshylyk.mp4";
const encoder = spawn(
  executable,
  [
    "-hide_banner",
    "-loglevel",
    "error",
    "-f",
    "image2pipe",
    "-framerate",
    String(fps),
    "-vcodec",
    "mjpeg",
    "-i",
    "-",
    "-i",
    "qa/narration.wav",
    "-map",
    "0:v",
    "-map",
    "1:a",
    "-c:a",
    "aac",
    "-b:a",
    "128k",
    "-metadata:s:a:0",
    "language=rus",
    "-c:v",
    "libx264",
    "-crf",
    "21",
    "-pix_fmt",
    "yuv420p",
    "-preset",
    "fast",
    "-movflags",
    "+faststart",
    "-y",
    name,
  ],
  { windowsHide: true, stdio: ["pipe", "ignore", "inherit"] },
);
const done = once(encoder, "exit");
try {
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  p.on("pageerror", (err) => console.log(err));
  const t0 = new Date("2026-12-19T12:00:00Z");
  await p.addInitScript(() => {
    window.__ATLAS_FILM__ = true;
  });
  await p.clock.install({ time: t0 });
  await p.goto("http://localhost:4173/");
  await p.waitForSelector(".pin b");
  await p.waitForSelector(".landscape[data-state=ready]");
  await p.waitForSelector('#guide canvas[data-ready="true"]');
  await p.evaluate(() => document.fonts.ready.then(() => true));
  await p.evaluate(() =>
    Promise.all(Array.from(document.images).map((img) => img.decode())),
  );
  await p.clock.pauseAt(new Date(t0.getTime() + 20000));
  await p.addStyleTag({
    content: `
 nav,aside,#share,#toggle,#zoom,.chapterTools,.speed,.play,.every,.elapsed,.voice {display:none!important}
 main.playing #guide{bottom:16px;right:16px;--guide-width:207px;--speech-width:330px}
 .chapter{padding-bottom:19px}
 .chapter p{font-size:16px}
 .story{width:360px}
 main.playing footer{width:662px;max-width:none;left:576px;bottom:19px;height:62px}.rail button{font-size:16px}
 main:after{content:'Ашаршылық   /   1925 — 1933';position:absolute;top:19px;left:24px;color:#203748;font:800 24px var(--font);text-shadow:0 0 9px white}
 main:before{content:'Зоны событий и направления условны  ·  Современные границы';position:absolute;z-index:5;top:22px;right:26px;font:600 13px var(--font);color:#2d3e40;text-shadow:0 0 6px white}
 .story{top:0}
 #guide .speech{font-size:17px}
 .film-legend{position:absolute;z-index:5;bottom:22px;left:17px;width:205px;padding:9px;border-radius:10px;background:#fffef3;font-size:12px;line-height:1.5;display:grid;grid-template-columns:1fr 1fr;gap:4px}
 .film-legend i{display:inline-block;width:9px;height:9px;border-radius:50%;margin-right:4px}

 `,
  });
  await p.evaluate(() => {
    const box = document.createElement("div");
    box.className = "film-legend";
    box.innerHTML = ["Голод", "Миграция", "Выступления", "Политика", "Архивы"]
      .map(
        (name, i) =>
          '<span><i style="background:' +
          ["#a63d2d", "#007997", "#c07717", "#665191", "#23644c"][i] +
          '"></i>' +
          name +
          "</span>",
      )
      .join("");
    document.querySelector("main").append(box);
    document.querySelector(".play").click();
  });
  await p.waitForSelector(".story", { state: "attached" });
  const cdp = await p.context().newCDPSession(p);
  let ms = 0;
  for (let frame = 0; frame < 83 * fps; frame++) {
    const next = Math.floor((frame * 1000) / fps);
    if (next > ms) await p.clock.runFor(next - ms);
    ms = next;
    const year = await p.evaluate((time) => {
      // The exported film has a fixed masthead and legend in addition to
      // the timeline. Keep secondary labels clear of those areas.
      for (const label of document.querySelectorAll(
        ".labels span:not([hidden]),.pin:not(.prominent) span:not([hidden])",
      )) {
        const box = label.getBoundingClientRect();
        label.style.visibility =
          box.top < 54 || box.bottom > innerHeight - 96 ? "hidden" : "";
      }
      for (const a of document.getAnimations()) {
        if (a.filmStart === undefined) {
          a.pause();
          a.filmStart = time;
        }
        a.currentTime = time - a.filmStart;
      }
      return document.querySelector(".dateline b")?.textContent;
    }, ms);
    const shot = Buffer.from(
      (
        await cdp.send("Page.captureScreenshot", {
          format: "jpeg",
          quality: 94,
          optimizeForSpeed: true,
        })
      ).data,
      "base64",
    );
    if (frame % (fps * 3) === 0) console.log(frame / fps, year);
    if (
      frame % fps === 0 &&
      [3, 12, 21, 30, 39, 47, 52, 60, 69, 78].includes(frame / fps)
    )
      writeFileSync("qa/film-" + frame / fps + ".jpg", shot);
    if (!encoder.stdin.write(shot)) await once(encoder.stdin, "drain");
  }
} finally {
  encoder.stdin.end();
  await b.close();
  console.log("encoder", await done);
}
