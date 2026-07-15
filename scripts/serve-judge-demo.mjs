import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(repositoryRoot, "judge-demo");
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4174);
const mime = new Map([
  [".css", "text/css; charset=utf-8"], [".glsl", "text/plain; charset=utf-8"],
  [".html", "text/html; charset=utf-8"], [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"], [".md", "text/plain; charset=utf-8"],
  [".svg", "image/svg+xml"], [".txt", "text/plain; charset=utf-8"]
]);

const server = createServer(async (request, response) => {
  try {
    const url = new URL(request.url || "/", `http://${host}`);
    const decoded = decodeURIComponent(url.pathname);
    let file = resolve(root, `.${decoded}`);
    if (file !== root && !file.startsWith(`${root}${sep}`)) throw new Error("Forbidden");
    const info = await stat(file);
    if (info.isDirectory()) file = join(file, "index.html");
    await stat(file);
    response.writeHead(200, {
      "content-type": mime.get(extname(file).toLowerCase()) || "application/octet-stream",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    });
    createReadStream(file).pipe(response);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(port, host, () => console.log(`ZipZip judge demo running at http://${host}:${port}/`));
