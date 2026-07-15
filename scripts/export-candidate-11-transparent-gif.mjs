import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:net";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const runRoot = join(root, ".zipzip", "runs", "2026-07-15T04-36-00-820Z-create-one-complete-standalone-animated-svg-");
const source = join(runRoot, "outputs", "11.svg");
const exportRoot = join(root, "exports");
const transparentSvg = join(exportRoot, "zipzip-candidate-11-transparent.svg");
const output = join(exportRoot, "zipzip-candidate-11-transparent.gif");
const chromium = "/snap/bin/chromium";
const ffmpeg = "/home/simon/.local/lib/python3.12/site-packages/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v7.0.2";
const width = 800;
const height = 600;
const fps = 15;
const finalTime = 5.7;

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolvePort(port));
    });
  });
}

async function waitFor(url, timeout = 15000) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(url);
      if (response.ok) return response;
    } catch {}
    await new Promise((resolveWait) => setTimeout(resolveWait, 80));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function cdpClient(url) {
  const socket = new WebSocket(url);
  let nextId = 1;
  const pending = new Map();
  const ready = new Promise((resolveReady, reject) => {
    socket.addEventListener("open", resolveReady, { once: true });
    socket.addEventListener("error", reject, { once: true });
  });
  socket.addEventListener("message", (event) => {
    const message = JSON.parse(String(event.data));
    if (!message.id || !pending.has(message.id)) return;
    const { resolve: resolveCall, reject, timer } = pending.get(message.id);
    clearTimeout(timer);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message));
    else resolveCall(message.result);
  });
  return {
    ready,
    close: () => socket.close(),
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolveCall, reject) => {
        const timer = setTimeout(() => {
          pending.delete(id);
          reject(new Error(`CDP timeout: ${method}`));
        }, 30000);
        pending.set(id, { resolve: resolveCall, reject, timer });
        socket.send(JSON.stringify({ id, method, params }));
      });
    }
  };
}

await mkdir(exportRoot, { recursive: true });
const sourceSvg = await readFile(source, "utf8");
const withoutBackground = sourceSvg.replace(
  /\s*<!-- Solid Theme Background -->\s*<rect width="800" height="600" fill="#050E09"\s*\/>\s*/,
  "\n"
);
if (withoutBackground === sourceSvg) throw new Error("Could not find the solid logo background rectangle");
await writeFile(transparentSvg, withoutBackground);

const debugPort = await freePort();
const profile = `/tmp/zipzip-candidate-11-gif-${process.pid}`;
const browser = spawn(chromium, [
  "--headless=new",
  "--no-sandbox",
  "--disable-dev-shm-usage",
  "--hide-scrollbars",
  "--allow-file-access-from-files",
  `--window-size=${width},${height}`,
  `--remote-debugging-port=${debugPort}`,
  `--user-data-dir=${profile}`,
  "about:blank"
], { stdio: "ignore" });

let client;
try {
  await waitFor(`http://127.0.0.1:${debugPort}/json/list`);
  const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("Chromium did not expose a page target");
  client = cdpClient(page.webSocketDebuggerUrl);
  await client.ready;
  await client.send("Page.enable");
  await client.send("Runtime.enable");
  await client.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
    screenWidth: width,
    screenHeight: height
  });
  await client.send("Emulation.setDefaultBackgroundColorOverride", { color: { r: 0, g: 0, b: 0, a: 0 } });
  await client.send("Page.navigate", { url: pathToFileURL(transparentSvg).href });
  await client.send("Runtime.evaluate", {
    expression: "new Promise(resolve => { if (document.readyState === 'complete') resolve(true); else addEventListener('load', () => resolve(true), { once: true }); })",
    awaitPromise: true,
    returnByValue: true
  });

  const encoder = spawn(ffmpeg, [
    "-y",
    "-f", "image2pipe",
    "-framerate", String(fps),
    "-vcodec", "png",
    "-i", "pipe:0",
    "-filter_complex", "[0:v]split[a][b];[a]palettegen=reserve_transparent=1:transparency_color=000000[p];[b][p]paletteuse=alpha_threshold=1:dither=sierra2_4a",
    "-loop", "-1",
    output
  ], { stdio: ["pipe", "ignore", "inherit"] });

  const frameCount = Math.round(finalTime * fps) + 1;
  for (let frame = 0; frame < frameCount; frame += 1) {
    const timeMs = Math.min(frame / fps, finalTime) * 1000;
    await client.send("Runtime.evaluate", {
      expression: `document.getAnimations().forEach(animation => { animation.pause(); animation.currentTime = ${timeMs}; }); new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`,
      awaitPromise: true,
      returnByValue: true
    });
    const screenshot = await client.send("Page.captureScreenshot", {
      format: "png",
      fromSurface: true,
      captureBeyondViewport: false
    });
    if (!encoder.stdin.write(Buffer.from(screenshot.data, "base64"))) await once(encoder.stdin, "drain");
  }
  encoder.stdin.end();
  const [code] = await once(encoder, "close");
  if (code !== 0) throw new Error(`FFmpeg exited with code ${code}`);
  console.log(output);
} finally {
  client?.close();
  browser.kill("SIGTERM");
  await rm(profile, { recursive: true, force: true });
}
