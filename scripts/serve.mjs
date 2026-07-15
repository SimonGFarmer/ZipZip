import { createReadStream, watch } from "node:fs";
import { mkdir, readdir, rename, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = normalize(join(dirname(fileURLToPath(import.meta.url)), ".."));
const host = process.env.HOST || "127.0.0.1";
const port = Number(process.env.PORT || 4173);
const variationsRoot = join(root, "variations");
const candidatesRoot = join(root, "candidates");
const evaluationsRoot = join(root, "artifacts", "evaluations");
const shaderRoot = join(root, "shaders");
const eventClients = new Set();
const changeTimers = new Map();
const scopeSignatures = new Map();
let scanningForChanges = false;

const mimeTypes = new Map([
  [".css", "text/css; charset=utf-8"],
  [".glsl", "text/plain; charset=utf-8"],
  [".html", "text/html; charset=utf-8"],
  [".js", "text/javascript; charset=utf-8"],
  [".json", "application/json; charset=utf-8"],
  [".md", "text/plain; charset=utf-8"],
  [".mjs", "text/javascript; charset=utf-8"],
  [".mp4", "video/mp4"],
  [".svg", "image/svg+xml"],
  [".txt", "text/plain; charset=utf-8"],
  [".vtt", "text/vtt; charset=utf-8"],
  [".wav", "audio/wav"]
]);

async function listGlslFiles(directory, publicDirectory) {
  try {
    const entries = await readdir(directory, { withFileTypes: true });
    const files = await Promise.all(entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(".glsl"))
      .map(async (entry) => {
        const fileStat = await stat(join(directory, entry.name));
        return {
          id: entry.name.slice(0, -5),
          name: entry.name.slice(0, -5).replace(/[-_]+/g, " "),
          url: `/${publicDirectory}/${encodeURIComponent(entry.name)}`,
          modifiedAt: fileStat.mtimeMs,
          size: fileStat.size
        };
      }));
    return files.sort((a, b) => a.id.localeCompare(b.id));
  } catch (error) {
    if (error?.code === "ENOENT") return [];
    throw error;
  }
}

async function readJsonBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 16_384) throw new Error("Request body too large");
  }
  return JSON.parse(body || "{}");
}

function broadcastChange(scope) {
  const payload = `event: change\ndata: ${JSON.stringify({ scope, at: Date.now() })}\n\n`;
  for (const client of eventClients) client.write(payload);
}

function scheduleChange(scope) {
  clearTimeout(changeTimers.get(scope));
  changeTimers.set(scope, setTimeout(() => {
    changeTimers.delete(scope);
    broadcastChange(scope);
  }, 90));
}

async function getScopeSignature(scope) {
  if (scope === "shader") {
    const fileStat = await stat(join(shaderRoot, "hero.frag.glsl"));
    return `${fileStat.mtimeMs}:${fileStat.size}`;
  }

  const directory = scope === "candidates" ? candidatesRoot : variationsRoot;
  const files = await listGlslFiles(directory, scope);
  return files.map((file) => `${file.id}:${file.modifiedAt}:${file.size}`).join("|");
}

async function scanForChanges() {
  if (scanningForChanges) return;
  scanningForChanges = true;
  try {
    for (const scope of ["shader", "candidates", "variations"]) {
      const signature = await getScopeSignature(scope);
      const previous = scopeSignatures.get(scope);
      scopeSignatures.set(scope, signature);
      if (previous !== undefined && previous !== signature) scheduleChange(scope);
    }
  } catch (error) {
    console.warn(`Could not reconcile watched files: ${error.message}`);
  } finally {
    scanningForChanges = false;
  }
}

await Promise.all([
  mkdir(candidatesRoot, { recursive: true }),
  mkdir(variationsRoot, { recursive: true })
]);

await scanForChanges();

for (const [directory, scope] of [
  [shaderRoot, "shader"],
  [candidatesRoot, "candidates"],
  [variationsRoot, "variations"]
]) {
  try {
    watch(directory, { persistent: true }, () => scheduleChange(scope));
  } catch (error) {
    console.warn(`Could not watch ${directory}: ${error.message}`);
  }
}

setInterval(() => {
  for (const client of eventClients) client.write(": heartbeat\n\n");
}, 20_000).unref();

// fs.watch is unreliable for some WSL-mounted and synchronized folders.
// Reconcile on the server so browsers never need to poll.
setInterval(() => void scanForChanges(), 500).unref();

const server = createServer(async (request, response) => {
  if (request.url === "/health") {
    response.writeHead(200, { "content-type": "application/json" });
    response.end(JSON.stringify({ ok: true }));
    return;
  }

  const apiPath = (request.url || "").split("?")[0];

  if (request.method === "GET" && apiPath === "/api/events") {
    response.writeHead(200, {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-store, no-transform",
      connection: "keep-alive",
      "x-accel-buffering": "no"
    });
    response.write("event: ready\ndata: {}\n\n");
    eventClients.add(response);
    request.on("close", () => eventClients.delete(response));
    return;
  }

  if (request.method === "GET" && (apiPath === "/api/variations" || apiPath === "/api/candidates")) {
    try {
      const isCandidates = apiPath === "/api/candidates";
      const key = isCandidates ? "candidates" : "variations";
      const files = await listGlslFiles(
        isCandidates ? candidatesRoot : variationsRoot,
        isCandidates ? "candidates" : "variations"
      );
      response.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store, max-age=0"
      });
      response.end(JSON.stringify({ [key]: files }));
    } catch (error) {
      response.writeHead(500, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: "Could not scan shader files" }));
    }
    return;
  }

  if (request.method === "POST" && apiPath === "/api/candidates/evaluate") {
    try {
      const { id, modifiedAt, passed, evaluator, checks, error: evaluationError } = await readJsonBody(request);
      if (typeof id !== "string" || !/^[a-z0-9-]+$/i.test(id)) throw new Error("Invalid candidate id");
      if (typeof passed !== "boolean") throw new Error("Evaluation must report passed as a boolean");
      if (typeof evaluator !== "string" || evaluator.length > 120) throw new Error("Invalid evaluator id");
      const source = join(candidatesRoot, `${id}.glsl`);
      const sourceStat = await stat(source);
      if (Math.abs(sourceStat.mtimeMs - Number(modifiedAt)) > 0.01) {
        response.writeHead(409, { "content-type": "application/json; charset=utf-8" });
        response.end(JSON.stringify({ error: "Candidate changed during evaluation" }));
        return;
      }

      const report = {
        schemaVersion: 1,
        candidateId: id,
        candidateModifiedAt: sourceStat.mtimeMs,
        candidateSize: sourceStat.size,
        evaluatedAt: new Date().toISOString(),
        evaluator,
        passed,
        checks: Array.isArray(checks) ? checks : [],
        error: typeof evaluationError === "string" ? evaluationError.slice(0, 12_000) : null
      };
      await mkdir(evaluationsRoot, { recursive: true });
      await writeFile(
        join(evaluationsRoot, `${id}-${Math.round(sourceStat.mtimeMs)}.json`),
        `${JSON.stringify(report, null, 2)}\n`
      );

      if (passed) {
        await mkdir(variationsRoot, { recursive: true });
        await rename(source, join(variationsRoot, `${id}.glsl`));
      }
      response.writeHead(200, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ recorded: true, approved: passed, id }));
    } catch (error) {
      response.writeHead(400, { "content-type": "application/json; charset=utf-8" });
      response.end(JSON.stringify({ error: error instanceof Error ? error.message : "Evaluation failed" }));
    }
    return;
  }

  try {
    const requestPath = decodeURIComponent((request.url || "/").split("?")[0]);
    const relativePath = requestPath === "/"
      ? "index.html"
      : requestPath.endsWith("/")
        ? `${requestPath.replace(/^\/+/, "")}index.html`
        : requestPath.replace(/^\/+/, "");
    const filePath = normalize(join(root, relativePath));

    if (!filePath.startsWith(root)) {
      response.writeHead(403);
      response.end("Forbidden");
      return;
    }

    const fileStat = await stat(filePath);
    if (!fileStat.isFile()) throw new Error("Not a file");

    response.writeHead(200, {
      "content-type": mimeTypes.get(extname(filePath)) || "application/octet-stream",
      "cache-control": "no-store, max-age=0",
      "x-content-type-options": "nosniff"
    });
    createReadStream(filePath).pipe(response);
  } catch {
    response.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
    response.end("Not found");
  }
});

server.listen(port, host, () => {
  console.log(`ZipZip Tile Harness running at http://${host}:${port}`);
});
