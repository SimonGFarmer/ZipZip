import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(root, "..");
const chromium = "/snap/bin/chromium";
const ffmpegBinary = "/home/simon/.local/lib/python3.12/site-packages/imageio_ffmpeg/binaries/ffmpeg-linux-x86_64-v7.0.2";
const ffprobeBinary = "/home/simon/.local/mdl-wsl-unity/bin/ffprobe";
const width = 1920;
const height = 1080;
const captureFps = 10;
const outputFps = 30;

function wavDuration(buffer) {
  return buffer.readUInt32LE(40) / buffer.readUInt32LE(28);
}

function freePort() {
  return new Promise((resolvePort, reject) => {
    const server = createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const port = server.address().port;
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
    await new Promise((resolveWait) => setTimeout(resolveWait, 120));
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

async function hashFile(path) {
  return createHash("sha256").update(await readFile(path)).digest("hex");
}

async function capture() {
  const narration = join(root, "narration.wav");
  const captions = join(root, "captions.vtt");
  const output = join(root, "zipzip-build-week.mp4");
  const audioDuration = wavDuration(await readFile(narration));
  if (audioDuration < 100 || audioDuration > 120) throw new Error(`Narration duration ${audioDuration.toFixed(3)} is outside 100–120 seconds`);
  const duration = Math.max(112, Math.ceil(audioDuration * 10) / 10);
  const frameCount = Math.ceil(duration * captureFps);
  const serverPort = await freePort();
  const debugPort = await freePort();
  const profile = `/tmp/zipzip-promo-chromium-${process.pid}`;
  const appServer = spawn(process.execPath, [join(repositoryRoot, "scripts", "serve.mjs")], {
    cwd: repositoryRoot,
    env: { ...process.env, HOST: "127.0.0.1", PORT: String(serverPort) },
    stdio: "ignore"
  });
  const browser = spawn(chromium, [
    "--headless=new", "--no-sandbox", "--disable-dev-shm-usage", "--hide-scrollbars",
    "--enable-webgl", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist",
    `--window-size=${width},${height}`, `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`, "about:blank"
  ], { stdio: "ignore" });

  let client;
  try {
    await waitFor(`http://127.0.0.1:${serverPort}/health`);
    await waitFor(`http://127.0.0.1:${debugPort}/json/list`);
    const targets = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
    const page = targets.find((target) => target.type === "page");
    if (!page) throw new Error("Chromium did not expose a page target");
    client = cdpClient(page.webSocketDebuggerUrl);
    await client.ready;
    await client.send("Page.enable");
    await client.send("Runtime.enable");
    await client.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height });
    await client.send("Page.navigate", { url: `http://127.0.0.1:${serverPort}/promo-video/timeline.html` });
    await waitFor(`http://127.0.0.1:${serverPort}/promo-video/timeline.html`);
    await client.send("Runtime.evaluate", {
      expression: "window.timelineReady.then(() => document.fonts.ready).then(() => true)",
      awaitPromise: true,
      returnByValue: true
    });

    const ffmpeg = spawn(ffmpegBinary, [
      "-y", "-f", "image2pipe", "-framerate", String(captureFps), "-vcodec", "png", "-i", "pipe:0",
      "-i", narration, "-i", captions,
      "-filter_complex", `[0:v]fps=${outputFps},format=yuv420p[v];[1:a]apad=pad_dur=1[a]`,
      "-map", "[v]", "-map", "[a]", "-map", "2:0", "-t", duration.toFixed(3),
      "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(outputFps),
      "-c:a", "aac", "-b:a", "192k", "-c:s", "mov_text", "-metadata:s:s:0", "language=eng",
      "-movflags", "+faststart", output
    ], { stdio: ["pipe", "inherit", "inherit"] });

    for (let frame = 0; frame < frameCount; frame += 1) {
      const time = frame / captureFps;
      await client.send("Runtime.evaluate", {
        expression: `window.renderAt(${time}); new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`,
        awaitPromise: true,
        returnByValue: true
      });
      const screenshot = await client.send("Page.captureScreenshot", { format: "png", fromSurface: true, captureBeyondViewport: false });
      if (!ffmpeg.stdin.write(Buffer.from(screenshot.data, "base64"))) await once(ffmpeg.stdin, "drain");
      if (frame % 100 === 0 || frame === frameCount - 1) console.log(`Captured ${frame + 1}/${frameCount} timeline frames`);
    }
    ffmpeg.stdin.end();
    const [ffmpegCode] = await once(ffmpeg, "close");
    if (ffmpegCode !== 0) throw new Error(`FFmpeg exited with code ${ffmpegCode}`);

    const probe = await new Promise((resolveProbe, reject) => {
      const child = spawn(ffprobeBinary, ["-v", "error", "-show_entries", "format=duration:stream=index,codec_name,codec_type,width,height,pix_fmt,r_frame_rate,sample_rate,channels", "-of", "json", output]);
      let stdout = "";
      child.stdout.on("data", (chunk) => { stdout += chunk; });
      child.on("error", reject);
      child.on("close", (code) => code === 0 ? resolveProbe(JSON.parse(stdout)) : reject(new Error(`FFprobe exited with code ${code}`)));
    });
    const runNames = ["tile-effect", "interface-card", "metric-story", "launch-email", "maze-policy"];
    const sources = await Promise.all(runNames.map(async (name) => {
      const path = join(repositoryRoot, "judge-demo", "runs", name, "manifest.json");
      const manifest = JSON.parse(await readFile(path, "utf8"));
      return { name, run_id: manifest.run_id, target: manifest.target.source, returned_artifacts: manifest.outputs.length, manifest: `../judge-demo/runs/${name}/manifest.json` };
    }));
    const manifest = {
      schema_version: 1,
      created_at: new Date().toISOString(),
      title: "ZipZip OpenAI Build Week promo",
      narration: { model: "gemini-3.1-flash-tts-preview", api: "Gemini Interactions v1beta", voice: "Kore", duration_seconds: audioDuration, transcript: "./transcript.txt", prompt: "./tts-prompt.txt", sha256: await hashFile(narration) },
      captions: { file: "./captions.vtt", format: "WebVTT source / mov_text selectable track", sha256: await hashFile(captions) },
      render: { timeline: "./timeline.html", capture: "headless Chromium via CDP", capture_fps: captureFps, output_fps: outputFps, width, height, ffmpeg: ffmpegBinary, codecs: probe.streams, duration_seconds: Number(probe.format.duration) },
      sources,
      output: { file: "./zipzip-build-week.mp4", sha256: await hashFile(output) },
      reproduce: ["node promo-video/generate-narration.mjs", "node promo-video/build-captions.mjs", "node promo-video/render-video.mjs"]
    };
    await writeFile(join(root, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`Rendered ${output}`);
  } finally {
    client?.close();
    browser.kill("SIGTERM");
    appServer.kill("SIGTERM");
    await rm(profile, { recursive: true, force: true });
  }
}

await capture();
