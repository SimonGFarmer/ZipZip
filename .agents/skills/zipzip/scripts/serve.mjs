import { createReadStream } from "node:fs";
import { readFile, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { extname, isAbsolute, join, resolve, sep } from "node:path";

function option(name, fallback = null) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : fallback;
}

const rootInput = option("--root", ".zipzip");
const root = resolve(process.cwd(), rootInput);
const stateInput = option("--state", join(root, "server.json"));
const statePath = isAbsolute(stateInput) ? stateInput : resolve(process.cwd(), stateInput);
const port = Number(option("--port", "0"));

const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".ico": "image/x-icon",
  ".pdf": "application/pdf",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/plain; charset=utf-8"
};

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", "http://127.0.0.1");
    if (url.pathname === "/health") {
      response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" });
      response.end(JSON.stringify({ ok: true, root }));
      return;
    }
    const decoded = decodeURIComponent(url.pathname);
    let path = resolve(root, `.${decoded}`);
    if (path !== root && !path.startsWith(`${root}${sep}`)) {
      response.writeHead(403).end();
      return;
    }
    const fileStat = await stat(path);
    if (fileStat.isDirectory()) path = join(path, "index.html");
    await stat(path);
    response.writeHead(200, {
      "content-type": contentTypes[extname(path).toLowerCase()] || "application/octet-stream",
      "cache-control": "no-store"
    });
    createReadStream(path).pipe(response);
  } catch {
    response.writeHead(404).end();
  }
});

server.listen(port, "127.0.0.1", async () => {
  const address = server.address();
  const actualPort = typeof address === "object" && address ? address.port : port;
  await writeFile(statePath, `${JSON.stringify({
    pid: process.pid,
    port: actualPort,
    root,
    started_at: new Date().toISOString()
  }, null, 2)}\n`);
});

process.on("SIGTERM", () => server.close(() => process.exit(0)));
process.on("SIGINT", () => server.close(() => process.exit(0)));

