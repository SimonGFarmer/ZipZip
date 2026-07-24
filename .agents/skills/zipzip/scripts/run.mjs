import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { access, copyFile, mkdir, readFile, readdir, rename, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(scriptRoot, "..");
const projectRoot = process.cwd();
let codexCommand = "codex";

async function resolveCodexCommand() {
  if (process.platform !== "win32") return;

  const candidates = [];
  const installDir = process.env.CODEX_INSTALL_DIR;
  const localAppData = process.env.LOCALAPPDATA;
  if (installDir) candidates.push(join(installDir, "codex.exe"));
  if (localAppData) {
    candidates.push(join(localAppData, "Programs", "OpenAI", "Codex", "bin", "codex.exe"));

    const managedBin = join(localAppData, "OpenAI", "Codex", "bin");
    try {
      const entries = await readdir(managedBin, { withFileTypes: true });
      for (const entry of entries.filter((value) => value.isDirectory()).sort((a, b) => b.name.localeCompare(a.name))) {
        candidates.push(join(managedBin, entry.name, "codex.exe"));
      }
    } catch {
      // The standalone/user-local install is optional; continue to the fallback.
    }
  }

  candidates.push(resolve(projectRoot, ".zipzip", "bin", "codex.exe"));
  for (const candidate of candidates) {
    try {
      await access(candidate);
      codexCommand = candidate;
      return;
    } catch {
      // Try the next supported installation location.
    }
  }
}

const acceptedOptions = new Set([
  "--target",
  "--request",
  "--worker-request",
  "--context",
  "--context-file",
  "--count",
  "--model",
  "--reasoning",
  "--service-tier",
  "--lens",
  "--lens-file",
  "--extension"
]);

function parseArguments(values) {
  const options = new Map();
  const positionals = [];

  for (let index = 0; index < values.length; index += 1) {
    const value = values[index];
    if (!value.startsWith("-")) {
      positionals.push(value);
      continue;
    }
    if (!acceptedOptions.has(value)) throw new Error(`Unknown option: ${value}`);
    if (options.has(value)) throw new Error(`Option provided more than once: ${value}`);
    const optionValue = values[index + 1];
    if (optionValue === undefined || optionValue.startsWith("--")) {
      throw new Error(`${value} requires a value`);
    }
    options.set(value, optionValue);
    index += 1;
  }

  return { options, positionals };
}

const cli = parseArguments(process.argv.slice(2));

function option(name) {
  return cli.options.get(name) ?? null;
}

function slug(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 44) || "variations";
}

async function readJson(path, fallback = null) {
  try {
    return JSON.parse(await readFile(path, "utf8"));
  } catch {
    return fallback;
  }
}

function relativeFromProject(path) {
  const value = relative(projectRoot, path);
  return value.split(sep).join("/");
}

function portableAbsolutePath(path) {
  return resolve(path).split(sep).join("/");
}

function outputKind(extension) {
  const normalized = extension.toLowerCase();
  if ([".svg", ".png", ".jpg", ".jpeg", ".gif", ".webp", ".avif", ".bmp", ".ico"].includes(normalized)) return "image";
  if ([".html", ".htm"].includes(normalized)) return "html";
  if ([
    ".txt", ".md", ".css", ".scss", ".less", ".js", ".mjs", ".cjs", ".jsx", ".ts", ".tsx",
    ".json", ".yaml", ".yml", ".xml", ".csv", ".sql", ".py", ".rb", ".rs", ".go", ".java",
    ".c", ".h", ".cpp", ".hpp", ".cs", ".swift", ".kt", ".kts", ".sh", ".bash", ".zsh",
    ".glsl", ".frag", ".vert", ".wgsl", ".mmd", ".vue", ".svelte"
  ].includes(normalized)) return "text";
  return "file";
}

async function writeAtomic(path, contents) {
  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, contents);
  await rename(temporaryPath, path);
}

async function readCodexModelCatalog() {
  return new Promise((resolveCatalog) => {
    const child = spawn(codexCommand, ["debug", "models"], {
      cwd: projectRoot,
      stdio: ["ignore", "pipe", "ignore"]
    });
    let output = "";
    let overflowed = false;

    child.stdout.setEncoding("utf8");
    child.stdout.on("data", (chunk) => {
      output += chunk;
      if (output.length > 2_000_000) {
        overflowed = true;
        child.kill("SIGTERM");
      }
    });
    child.once("error", () => resolveCatalog([]));
    child.once("close", (code) => {
      if (code !== 0 || overflowed) return resolveCatalog([]);
      try {
        const catalog = JSON.parse(output);
        resolveCatalog(Array.isArray(catalog.models)
          ? catalog.models.filter((model) => model.visibility === "list")
          : []);
      } catch {
        resolveCatalog([]);
      }
    });
  });
}

function normalizeModelName(value) {
  return String(value).toLowerCase().replace(/^gpt[- ]?/, "").replace(/[^a-z0-9]+/g, " ").trim();
}

function resolveCatalogModel(selection, catalog) {
  const requested = normalizeModelName(selection);
  const exactSlug = catalog.find((model) => normalizeModelName(model.slug) === requested);
  if (exactSlug) return exactSlug;
  return catalog.find((model) => [model.slug, model.display_name].some((name) => {
    const available = normalizeModelName(name);
    return available === requested || available.endsWith(` ${requested}`);
  }));
}

function completedGenerationStatus(status, outputCount) {
  return status === "complete" && outputCount === 0 ? "failed" : status;
}

function singularWorkerRequest(value) {
  const count = "(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|many|several)";
  const outputKinds = "(?:variations?|alternatives?|iterations?|directions?|versions?)";
  const fanOut = new RegExp(`\\b(?:make|create|generate|produce)\\s+(?:(?:another|about|up to)\\s+)?(?:${count}\\s+)?(?:(?:new|more|fresh)\\s+)?${outputKinds}\\s+(?:of|for|on)\\s+`, "i");
  const countedOutputs = new RegExp(`\\b${count}\\s+${outputKinds}\\b`, "ig");
  return String(value)
    .replace(/^\s*(?:[/@$])?zipzip\b[\s:,-]*/i, "")
    .replace(/\s*(?:--\s*)?(?:use|using)\s+(?:the\s+)?(?:archetypes|poets|coders)(?:\s+lens)?\s*$/i, "")
    .replace(fanOut, "Create one distinct version of ")
    .replace(countedOutputs, "one distinct version")
    .trim();
}

const config = await readJson(join(projectRoot, "zipzip.config.json"), {});
const generation = config?.generation || {};
const targetSpec = option("--target");
const request = option("--request") || cli.positionals.join(" ").trim();

if (!request) throw new Error("ZipZip requires --request <creative brief>");
const workerRequest = (option("--worker-request") || singularWorkerRequest(request)).trim();
if (!workerRequest) throw new Error("ZipZip requires a single-artifact worker request");

let targetPath = null;
let targetSource = "";
let targetSymbol = "";
if (targetSpec) {
  const hashIndex = targetSpec.indexOf("#");
  const targetInput = hashIndex >= 0 ? targetSpec.slice(0, hashIndex) : targetSpec;
  targetSymbol = hashIndex >= 0 ? targetSpec.slice(hashIndex + 1).trim() : "";
  targetPath = isAbsolute(targetInput) ? targetInput : resolve(projectRoot, targetInput);
  await access(targetPath);
  targetSource = await readFile(targetPath, "utf8");
}

const contextFile = option("--context-file");
const context = option("--context")
  || (contextFile ? await readFile(isAbsolute(contextFile) ? contextFile : resolve(projectRoot, contextFile), "utf8") : "")
  || (targetPath
    ? "Use the target source as the complete host context and preserve its apparent contract."
    : "Create the requested artifact as a complete standalone file from the request and supplied context.");

const lensNameInput = option("--lens");
const lensFileOption = option("--lens-file");
if (lensNameInput && lensFileOption) {
  throw new Error("Choose either --lens or --lens-file for a run");
}
const lensFileInput = lensFileOption || (!lensNameInput ? generation.lens_file : null);
const selectedLensSource = lensFileInput ? "custom" : (lensNameInput || generation.lens_source || "archetypes");
const lensResourcePaths = {
  archetypes: join(skillRoot, "resources", "lenses", "archetypes.json"),
  poets: join(skillRoot, "resources", "lenses", "poets.json"),
  coders: join(skillRoot, "resources", "lenses", "coders.json")
};
if (!lensFileInput && !lensResourcePaths[selectedLensSource]) {
  throw new Error(`Unknown lens source: ${selectedLensSource}`);
}
const lensPath = lensFileInput
  ? (isAbsolute(lensFileInput) ? lensFileInput : resolve(projectRoot, lensFileInput))
  : lensResourcePaths[selectedLensSource];
const lensResource = await readJson(lensPath);
if (!Array.isArray(lensResource?.lenses) || lensResource.lenses.length === 0) {
  throw new Error(`No lenses found in ${lensPath}`);
}
const lenses = lensResource.lenses.map((lens, index) => {
  if (!lens || typeof lens !== "object" || Array.isArray(lens)) {
    throw new Error(`Lens ${index + 1} in ${lensPath} must be an object`);
  }
  if (typeof lens.code !== "string" || !lens.code.trim()) {
    throw new Error(`Lens ${index + 1} in ${lensPath} requires a non-empty code`);
  }
  return { id: lens.code, card: lens };
});

const requestedCount = Number(option("--count") || generation.count || 16);
if (!Number.isInteger(requestedCount) || requestedCount < 1) throw new Error("--count must be a positive integer");
const count = requestedCount;
const idWidth = Math.max(2, String(count).length);
const requestedModel = option("--model") || generation.model || "gpt-5.6-luna";
await resolveCodexCommand();
const modelCatalog = await readCodexModelCatalog();
const catalogModel = resolveCatalogModel(requestedModel, modelCatalog);
if (modelCatalog.length > 0 && !catalogModel) {
  throw new Error(`Model is not available in the current Codex catalog: ${requestedModel}`);
}
const model = catalogModel?.slug || requestedModel;
const reasoningAliases = { light: "low", "extra high": "xhigh" };
const reasoningInput = option("--reasoning") || generation.reasoning_effort || "low";
const reasoning = reasoningAliases[String(reasoningInput).toLowerCase()] || reasoningInput;
const serviceTierOption = option("--service-tier");
const configuredServiceTier = Object.hasOwn(generation, "service_tier")
  ? generation.service_tier
  : "priority";
const serviceTier = serviceTierOption === "standard" || serviceTierOption === "normal"
  ? null
  : (serviceTierOption || configuredServiceTier);
if (catalogModel) {
  const supportedReasoning = catalogModel.supported_reasoning_levels?.map((level) => level.effort) || [];
  if (supportedReasoning.length > 0 && !supportedReasoning.includes(reasoning)) {
    throw new Error(`${catalogModel.display_name} does not support reasoning level: ${reasoning}`);
  }
  const supportedServiceTiers = catalogModel.service_tiers?.map((tier) => tier.id) || [];
  if (serviceTier && !supportedServiceTiers.includes(serviceTier)) {
    throw new Error(`${catalogModel.display_name} does not support service tier: ${serviceTier}`);
  }
}
const outputRootInput = generation.output_root || ".zipzip";
const outputRoot = isAbsolute(outputRootInput) ? outputRootInput : resolve(projectRoot, outputRootInput);
const runStartedAt = Date.now();

const requestedExtension = option("--extension");
if (!targetPath && !requestedExtension) {
  throw new Error("Targetless ZipZip runs require --extension <ext>");
}
const sourceExtension = targetPath ? (extname(targetPath) || ".txt") : null;
const outputExtension = requestedExtension
  ? (requestedExtension.startsWith(".") ? requestedExtension : `.${requestedExtension}`)
  : sourceExtension;
const runId = `${new Date().toISOString().replace(/[:.]/g, "-")}-${slug(request)}`;
const runRoot = join(outputRoot, "runs", runId);
const targetRoot = join(runRoot, "target");
const promptRoot = join(runRoot, "prompts");
const outputsRoot = join(runRoot, "outputs");

await mkdir(join(runRoot, "assets"), { recursive: true });
await Promise.all([
  mkdir(targetRoot, { recursive: true }),
  mkdir(promptRoot, { recursive: true }),
  mkdir(outputsRoot, { recursive: true })
]);
await writeFile(join(outputRoot, ".gitignore"), "*\n");
if (targetPath) await writeFile(join(targetRoot, `source${sourceExtension}`), targetSource);
await writeFile(join(targetRoot, "context.md"), `${context.trim()}\n`);

const targetSummary = targetPath
  ? `- Source: ${relativeFromProject(targetPath)}
- Granularity: ${targetSymbol ? `one complete replacement for the symbol or region named ${targetSymbol}` : "one complete replacement for the full target file"}`
  : `- Source: New standalone artifact
- Granularity: one complete standalone artifact`;
const sharedContract = targetPath
  ? "Preserve the target's apparent host-facing contract and base decisions on the supplied source, request, and context."
  : "Create a standalone artifact directly from the supplied request and context.";

const basePrompt = `## Assignment

${workerRequest}

## Target

${targetSummary}
- Output extension: ${outputExtension}

## Host context

${context.trim()}
`;
await writeFile(join(promptRoot, "base.md"), `${basePrompt}\n`);

const lensFields = [
  ["poet_name", "Poet"],
  ["person_name", "Professional"],
  ["artist_name", "Artist"],
  ["gender", "Gender"],
  ["archetype", "Archetype"],
  ["professional_identity", "Professional identity"],
  ["niche", "Niche"],
  ["lifespan", "Historical period"],
  ["background", "Background"],
  ["profile", "Profile"],
  ["origin_story", "Origin"],
  ["journey", "Journey"],
  ["reputation", "Reputation"],
  ["poetic_character", "Creative character"],
  ["philosophy", "Philosophy"],
  ["working_style", "Working style"],
  ["aesthetic_influences", "Influences"],
  ["aesthetic_preferences", "Preferences"],
  ["principles", "Principles"]
];

function formatLensCard(lens) {
  const sections = lensFields.flatMap(([key, label]) => {
    const value = lens.card[key];
    if (value === undefined || value === null || value === "") return [];
    const body = Array.isArray(value)
      ? value.map((item) => `- ${item}`).join("\n")
      : String(value).trim();
    return [`### ${label}\n\n${body}`];
  });
  return sections.join("\n\n");
}

function promptFor(lens, index) {
  const id = String(index + 1).padStart(idWidth, "0");
  const outputPath = join(outputsRoot, `${id}${outputExtension}`);
  const relativeOutput = relativeFromProject(outputPath);
  const targetSourceSection = targetPath ? `
## Exact target source

\`\`\`${sourceExtension.slice(1) || "text"}
${targetSource}
\`\`\`
` : "";
  return `# Lens source card

${formatLensCard(lens)}

This is you.

${basePrompt}${targetSourceSection}
## Deliverable

${sharedContract} Write the finished artifact to ${relativeOutput} while keeping every other project file unchanged. The file contents are the artifact itself in its requested format. The artifact must be ${targetPath ? (targetSymbol ? `one complete replacement for ${targetSymbol}` : "one complete replacement for the full target") : "one complete standalone artifact"}. Stop after writing it successfully.
`;
}

function runWorker(lens, index) {
  const id = String(index + 1).padStart(idWidth, "0");
  const prompt = promptFor(lens, index);
  const outputPath = join(outputsRoot, `${id}${outputExtension}`);
  const args = [
    "exec",
    "--model", model,
    "-c", `model_reasoning_effort=${JSON.stringify(reasoning)}`,
    ...(serviceTier ? ["-c", `service_tier=${JSON.stringify(serviceTier)}`] : []),
    "--sandbox", "workspace-write",
    "--ephemeral",
    "--skip-git-repo-check",
    "--color", "never",
    "--cd", projectRoot,
    "-"
  ];
  return writeFile(join(promptRoot, `${id}.md`), prompt).then(() => new Promise((resolveWorker) => {
    const child = spawn(codexCommand, args, { cwd: projectRoot, stdio: ["pipe", "ignore", "pipe"] });
    let lastSignature = null;
    let stableSince = 0;
    let polling = false;
    let stopping = false;
    let finished = false;
    let forceKill = null;
    let timedOut = false;
    let stderrTail = "";

    child.stderr.setEncoding("utf8");
    child.stderr.on("data", (chunk) => {
      stderrTail = `${stderrTail}${chunk}`;
      if (stderrTail.length > 16_384) stderrTail = stderrTail.slice(-16_384);
    });

    const stopChild = () => {
      if (stopping) return;
      stopping = true;
      child.kill("SIGTERM");
      forceKill = setTimeout(() => child.kill("SIGKILL"), 750);
      forceKill.unref();
    };

    const artifactPoll = setInterval(async () => {
      if (polling || stopping) return;
      polling = true;
      try {
        const file = await stat(outputPath);
        const signature = `${file.size}:${file.mtimeMs}`;
        const now = Date.now();
        if (file.size <= 0 || signature !== lastSignature) {
          lastSignature = signature;
          stableSince = now;
        } else if (now - stableSince >= 350) {
          stopChild();
        }
      } catch {
        lastSignature = null;
        stableSince = 0;
      } finally {
        polling = false;
      }
    }, 50);

    const timeout = setTimeout(() => {
      timedOut = true;
      stopChild();
    }, 5 * 60 * 1000);
    const finish = (details = {}) => {
      if (finished) return;
      finished = true;
      clearTimeout(timeout);
      clearInterval(artifactPoll);
      if (forceKill) clearTimeout(forceKill);
      workerDiagnostics.set(id, {
        ...details,
        timed_out: timedOut,
        stderr: stderrTail.trim()
      });
      settledWorkerIds.add(id);
      queueGalleryUpdate("running").then(resolveWorker, resolveWorker);
    };
    child.once("error", (error) => finish({
      error: `${error.code ? `${error.code}: ` : ""}${error.message}`
    }));
    child.once("close", (exitCode, signal) => finish({
      exit_code: exitCode,
      signal
    }));
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
  }));
}

const selectedLenses = Array.from(
  { length: count },
  (_, index) => lenses[index % lenses.length]
);
const settledWorkerIds = new Set();
const workerDiagnostics = new Map();
const galleryTemplate = await readFile(join(skillRoot, "assets", "gallery.html"), "utf8");
let galleryUpdateQueue = Promise.resolve([]);

async function collectOutputs() {
  const returnedNames = (await readdir(outputsRoot))
    .filter((name) => name.endsWith(outputExtension))
    .filter((name) => settledWorkerIds.has(name.slice(0, -outputExtension.length)))
    .sort();
  return Promise.all(returnedNames.map(async (name) => {
    const id = name.slice(0, -outputExtension.length);
    const lens = selectedLenses[Number(id) - 1];
    const kind = outputKind(outputExtension);
    const prompt = await readFile(join(promptRoot, `${id}.md`), "utf8");
    const output = {
      id,
      file: `./outputs/${name}`,
      kind,
      lens_id: lens?.id || null,
      prompt_file: `./prompts/${id}.md`,
      prompt_sha256: createHash("sha256").update(prompt).digest("hex"),
      embedded_prompt: prompt
    };
    if (kind === "text") output.embedded_text = await readFile(join(outputsRoot, name), "utf8");
    if (kind === "html") output.embedded_html = await readFile(join(outputsRoot, name), "utf8");
    return output;
  }));
}

async function publishGallery(status) {
  const outputs = await collectOutputs();
  const outputIds = new Set(outputs.map((output) => output.id));
  const failures = [...settledWorkerIds]
    .filter((id) => !outputIds.has(id))
    .sort()
    .map((id) => {
      const diagnostic = workerDiagnostics.get(id) || {};
      return {
        id,
        exit_code: diagnostic.exit_code ?? null,
        signal: diagnostic.signal ?? null,
        timed_out: diagnostic.timed_out || false,
        error: diagnostic.error || null,
        stderr: diagnostic.stderr || null
      };
    });
  const generationStatus = completedGenerationStatus(status, outputs.length);
  const updatedAt = new Date();
  const manifest = {
    schema_version: 2,
    run_id: runId,
    created_at: new Date(runStartedAt).toISOString(),
    updated_at: updatedAt.toISOString(),
    request,
    worker_request: workerRequest,
    target: targetPath ? {
      source: relativeFromProject(targetPath),
      symbol: targetSymbol || null,
      snapshot: `./target/source${sourceExtension}`
    } : {
      source: null,
      symbol: null,
      snapshot: null
    },
    generation: {
      status: generationStatus,
      requested_count: count,
      id_width: idWidth,
      settled_count: settledWorkerIds.size,
      failed_count: failures.length,
      model,
      reasoning_effort: reasoning,
      service_tier: serviceTier || "standard",
      lens_source: selectedLensSource,
      lens_resource: lensResource.resource_id || basename(lensPath),
      completion_policy: "stable-artifact-or-process-exit",
      presentation_policy: "progressive-static-gallery",
      duration_ms: updatedAt.getTime() - runStartedAt
    },
    failures,
    outputs
  };
  const manifestJson = JSON.stringify(manifest, null, 2);
  const galleryHtml = galleryTemplate.replace("__ZIPZIP_MANIFEST__", manifestJson.replace(/</g, "\\u003c"));
  await Promise.all([
    writeAtomic(join(runRoot, "index.html"), galleryHtml),
    writeAtomic(join(runRoot, "manifest.json"), `${manifestJson}\n`)
  ]);
  return outputs;
}

function queueGalleryUpdate(status) {
  galleryUpdateQueue = galleryUpdateQueue
    .catch(() => [])
    .then(() => publishGallery(status));
  return galleryUpdateQueue;
}

await Promise.all([
  copyFile(join(skillRoot, "assets", "gallery.css"), join(runRoot, "gallery.css")),
  copyFile(join(skillRoot, "assets", "gallery.js"), join(runRoot, "gallery.js")),
  copyFile(join(skillRoot, "assets", "zipzip-logo.svg"), join(runRoot, "assets", "zipzip-logo.svg"))
]);
await queueGalleryUpdate("running");
await writeAtomic(
  join(outputRoot, "latest.json"),
  `${JSON.stringify({ run_id: runId, path: `./runs/${runId}/` }, null, 2)}\n`
);
const galleryPath = portableAbsolutePath(join(runRoot, "index.html"));
console.log(`Gallery ready: ${galleryPath}`);
console.log(`Starting ${count} ZipZip workers simultaneously`);
try {
  await Promise.all(selectedLenses.map(runWorker));
} finally {
  // Workers are contracted to their assigned output; restore the
  // exact input snapshot defensively so a misbehaving worker cannot change the
  // next run's target or the canonical project asset.
  if (targetPath) await writeFile(targetPath, targetSource);
}

const outputs = await queueGalleryUpdate("complete");
console.log(`ZipZip collected ${outputs.length} result${outputs.length === 1 ? "" : "s"}`);
if (outputs.length === 0) {
  const manifest = await readJson(join(runRoot, "manifest.json"), {});
  console.error(`ZipZip failed: none of ${count} workers returned an artifact.`);
  for (const failure of manifest.failures || []) {
    const detail = failure.error
      || failure.stderr?.split(/\r?\n/).filter(Boolean).slice(-1)[0]
      || (failure.timed_out ? "worker timed out" : `worker exited ${failure.exit_code ?? "without an artifact"}`);
    console.error(`Worker ${failure.id}: ${detail}`);
  }
  console.error(`Gallery failed: ${galleryPath}`);
  process.exitCode = 1;
} else {
  console.log(`Gallery complete: ${galleryPath}`);
}
console.log(`Run: ${relativeFromProject(runRoot)}`);
