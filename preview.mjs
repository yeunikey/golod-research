// One-day preview. Only the exported site and bounded application requests
// are served. The local Nest server and the model process are not exposed.
import express from "express";
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import QR from "qrcode";

const dir = resolve(".preview");
mkdirSync(dir, { recursive: true });
const end = Date.now() + 24 * 3600 * 1000;
const app = express();
app.disable("x-powered-by");
app.use((_req, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.set("Referrer-Policy", "no-referrer");
  res.set("X-Content-Type-Options", "nosniff");
  res.set("X-Frame-Options", "DENY");
  next();
});
app.use(express.static(resolve("out"), { dotfiles: "deny" }));
let url,
  tunnel,
  awake,
  stopping = false;
const limits = new Map();
setInterval(() => limits.clear(), 60000).unref();
function limit(req, res, next) {
  const origin = req.get("origin");
  if (origin && origin !== url) return res.sendStatus(403);
  const key = req.path + ":" + (req.get("cf-connecting-ip") || req.ip);
  const n = (limits.get(key) || 0) + 1;
  if (n > (req.path === "/ask" ? 18 : 3)) return res.sendStatus(429);
  limits.set(key, n);
  next();
}
async function forward(req, res) {
  const photo = req.path === "/scene";
  if (
    photo
      ? !Buffer.isBuffer(req.body)
      : typeof req.body?.q !== "string" ||
        (req.body.previous != null && typeof req.body.previous !== "string")
  )
    return res.sendStatus(400);
  try {
    const response = await fetch(
      "http://127.0.0.1:4173" + (photo ? "/scene" : "/ask"),
      {
        method: "POST",
        redirect: "error",
        signal: AbortSignal.timeout(75000),
        headers: {
          "Content-Type": photo
            ? "application/octet-stream"
            : "application/json",
        },
        body: photo ? req.body : JSON.stringify(req.body),
      },
    );
    if (!response.ok) return res.sendStatus(response.status);
    res
      .set("Cache-Control", "no-store")
      .type(photo ? "application/octet-stream" : "application/json")
      .send(Buffer.from(await response.arrayBuffer()));
  } catch {
    res.sendStatus(503);
  }
}
app.post(
  "/ask",
  limit,
  express.json({ limit: "8kb", inflate: false }),
  forward,
);
app.post(
  "/scene",
  limit,
  express.raw({
    type: "application/octet-stream",
    limit: "3mb",
    inflate: false,
  }),
  forward,
);
app.use((_req, res) => res.sendStatus(404));
app.use((err, _req, res, _next) =>
  res.sendStatus(err.status === 413 ? 413 : 400),
);

const server = app.listen(4174, "127.0.0.1", () => {
  if (process.platform === "win32") {
    // This request lasts only while the helper is alive. The display can sleep.
    const script = `Add-Type -Name Awake -Namespace Atlas -MemberDefinition '[System.Runtime.InteropServices.DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint flags);'
if ([Atlas.Awake]::SetThreadExecutionState(2147483649) -eq 0) { throw 'Sleep request failed' }
Write-Output "Sleep request active"
[Console]::In.ReadToEnd() | Out-Null`;
    awake = spawn(
      "powershell.exe",
      ["-NoProfile", "-NonInteractive", "-Command", script],
      { windowsHide: true, stdio: ["pipe", "inherit", "inherit"] },
    );
    awake.on("error", (e) => console.error(e.message));
  }
  startTunnel();
});
function status() {
  const info = {
    url,
    expires: new Date(end).toISOString(),
    pid: process.pid,
    connector: tunnel?.pid,
    stopped: stopping,
  };
  writeFileSync(resolve(dir, "status.json"), JSON.stringify(info, null, 2));
}
function startTunnel() {
  if (stopping || Date.now() >= end) return;
  const binary = resolve(dir, "cloudflared.exe");
  tunnel = spawn(
    existsSync(binary) ? binary : "cloudflared",
    [
      "tunnel",
      "--no-autoupdate",
      "--protocol",
      "http2",
      "--url",
      "http://127.0.0.1:4174",
    ],
    { windowsHide: true, stdio: ["ignore", "pipe", "pipe"] },
  );
  status();
  const line = (data) => {
    const text = data.toString();
    console.log(text.trim());
    const link = text.match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com\b/i)?.[0];
    if (link && link !== url) {
      url = link;
      status();
      QR.toFile(resolve(dir, "QR.png"), url + "/", { width: 800 });
      QR.toFile(resolve(dir, "QR-watch.png"), url + "/#watch", { width: 800 });
    }
  };
  tunnel.stderr.on("data", line);
  tunnel.stdout.on("data", line);
  tunnel.on("error", (e) => console.error(e.message));
  tunnel.on("close", () => {
    if (!stopping) setTimeout(startTunnel, 15000).unref();
  });
}
function stop() {
  if (stopping) return;
  stopping = true;
  tunnel?.kill();
  awake?.stdin.end();
  server.close();
  server.closeAllConnections();
  status();
  setTimeout(() => process.exit(), 2000).unref();
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
setTimeout(stop, Math.max(0, end - Date.now())).unref();
setInterval(() => {
  if (Date.now() >= end || existsSync(resolve(dir, "stop-" + process.pid)))
    stop();
}, 5000).unref();
