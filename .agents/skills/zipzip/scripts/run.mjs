import { spawn } from "node:child_process";
import { access, copyFile, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import { basename, dirname, extname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const scriptRoot = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(scriptRoot, "..");
const projectRoot = process.cwd();

function option(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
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

const config = await readJson(join(projectRoot, "zipzip.config.json"), {});
const generation = config?.generation || {};
const targetSpec = option("--target");
const request = option("--request") || process.argv.slice(2).filter((value, index, values) => {
  const previous = values[index - 1];
  return !value.startsWith("--") && !["--target", "--context", "--context-file", "--count", "--model", "--reasoning", "--service-tier", "--specialists", "--extension"].includes(previous);
}).join(" ").trim();

if (!request) throw new Error("ZipZip requires --request <creative brief>");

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
    ? "No additional context was supplied. Preserve the apparent host contract visible in the target source."
    : "No source target was supplied. Create the requested artifact as a complete standalone file.");

const specialistPathInput = option("--specialists") || generation.specialists;
const selectedLensSource = generation.lens_source || "archetypes";
const lensResourcePaths = {
  archetypes: join(skillRoot, "resources", "lenses", "archetypes.json"),
  poets: join(skillRoot, "resources", "lenses", "poets.json"),
  coders: join(skillRoot, "resources", "lenses", "coders.json")
};
if (!specialistPathInput && !lensResourcePaths[selectedLensSource]) {
  throw new Error(`Unknown lens source: ${selectedLensSource}`);
}
const specialistPath = specialistPathInput
  ? (isAbsolute(specialistPathInput) ? specialistPathInput : resolve(projectRoot, specialistPathInput))
  : lensResourcePaths[selectedLensSource];
const specialistResource = await readJson(specialistPath);
const specialists = Array.isArray(specialistResource?.specialists)
  ? specialistResource.specialists.map((specialist) => ({
    ...specialist,
    id: specialist.id || specialist.code,
    prompt: specialist.prompt || specialist.prompt_fragment || ""
  }))
  : specialistResource?.lenses?.map((lens) => ({
    id: lens.code,
    prompt: lens.prompt_fragment || "",
    card: lens
  }));
if (!Array.isArray(specialists) || specialists.length === 0) throw new Error(`No specialists found in ${specialistPath}`);

const requestedCount = Number(option("--count") || generation.count || 16);
if (!Number.isInteger(requestedCount) || requestedCount < 1) throw new Error("--count must be a positive integer");
const count = Math.min(requestedCount, specialists.length);
const model = option("--model") || generation.model || "gpt-5.3-codex-spark";
const reasoning = option("--reasoning") || generation.reasoning_effort || "medium";
const serviceTierOption = option("--service-tier");
const serviceTier = serviceTierOption === "standard" || serviceTierOption === "normal"
  ? null
  : (serviceTierOption || generation.service_tier);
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
  : `- Source: New artifact; no existing source file
- Granularity: one complete standalone artifact`;
const sharedContract = targetPath
  ? "Preserve the target's apparent host-facing contract and use only context that is actually provided."
  : "Use only the request and context that are actually provided; do not assume an unmentioned source file or host contract.";

const basePrompt = `## Task

${request}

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

function formatLensCard(specialist) {
  if (!specialist.card) return specialist.prompt.trim();
  const sections = lensFields.flatMap(([key, label]) => {
    const value = specialist.card[key];
    if (value === undefined || value === null || value === "") return [];
    const body = Array.isArray(value)
      ? value.map((item) => `- ${item}`).join("\n")
      : String(value).trim();
    return [`### ${label}\n\n${body}`];
  });
  return sections.join("\n\n");
}

function promptFor(specialist, index) {
  const id = String(index + 1).padStart(2, "0");
  const outputPath = join(outputsRoot, `${id}${outputExtension}`);
  const relativeOutput = relativeFromProject(outputPath);
  const targetSourceSection = targetPath ? `
## Exact target source

\`\`\`${sourceExtension.slice(1) || "text"}
${targetSource}
\`\`\`
` : "";
  return `# Lens source card

${formatLensCard(specialist)}

This is you.

${basePrompt}${targetSourceSection}
## Deliverable

${sharedContract} Write only the finished artifact to ${relativeOutput}. Do not modify any other file. Do not describe your process. Do not add Markdown fences or commentary. The artifact must be ${targetPath ? (targetSymbol ? `one complete replacement for ${targetSymbol}` : "one complete replacement for the full target") : "one complete standalone artifact"}. After writing it successfully, stop immediately.
`;
}

function runWorker(specialist, index) {
  const id = String(index + 1).padStart(2, "0");
  const prompt = promptFor(specialist, index);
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
    const child = spawn("codex", args, { cwd: projectRoot, stdio: ["pipe", "ignore", "ignore"] });
    let lastSignature = null;
    let stableSince = 0;
    let polling = false;
    let stopping = false;
    let forceKill = null;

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

    const timeout = setTimeout(stopChild, 5 * 60 * 1000);
    const finish = () => {
      clearTimeout(timeout);
      clearInterval(artifactPoll);
      if (forceKill) clearTimeout(forceKill);
      resolveWorker();
    };
    child.once("error", finish);
    child.once("close", finish);
    child.stdin.on("error", () => {});
    child.stdin.end(prompt);
  }));
}

const selectedSpecialists = specialists.slice(0, count);
console.log(`Starting ${count} ZipZip workers simultaneously`);
try {
  await Promise.all(selectedSpecialists.map(runWorker));
} finally {
  // Workers are contracted to write only their assigned output, but restore the
  // exact input snapshot defensively so a misbehaving worker cannot change the
  // next run's target or the canonical project asset.
  if (targetPath) await writeFile(targetPath, targetSource);
}

const returnedNames = (await readdir(outputsRoot)).filter((name) => name.endsWith(outputExtension)).sort();
const outputs = await Promise.all(returnedNames.map(async (name) => {
  const id = name.slice(0, -outputExtension.length);
  const specialist = selectedSpecialists[Number(id) - 1];
  const kind = outputKind(outputExtension);
  const output = {
    id,
    file: `./outputs/${name}`,
    kind,
    specialist_id: specialist?.id || null
  };
  if (kind === "text") output.embedded_text = await readFile(join(outputsRoot, name), "utf8");
  if (kind === "html") output.embedded_html = await readFile(join(outputsRoot, name), "utf8");
  return output;
}));

await Promise.all([
  copyFile(join(skillRoot, "assets", "gallery.css"), join(runRoot, "gallery.css")),
  copyFile(join(skillRoot, "assets", "gallery.js"), join(runRoot, "gallery.js")),
  copyFile(join(skillRoot, "assets", "zipzip-logo.svg"), join(runRoot, "assets", "zipzip-logo.svg"))
]);

const manifest = {
  schema_version: 1,
  run_id: runId,
  created_at: new Date().toISOString(),
  request,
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
    requested_count: count,
    model,
    reasoning_effort: reasoning,
    service_tier: serviceTier || "standard",
    lens_source: selectedLensSource,
    specialist_resource: specialistResource.resource_id || basename(specialistPath),
    completion_policy: "stable-artifact-or-process-exit",
    duration_ms: Date.now() - runStartedAt
  },
  outputs
};
const manifestJson = JSON.stringify(manifest, null, 2);
const galleryTemplate = await readFile(join(skillRoot, "assets", "gallery.html"), "utf8");
const galleryHtml = galleryTemplate.replace("__ZIPZIP_MANIFEST__", manifestJson.replace(/</g, "\\u003c"));
await Promise.all([
  writeFile(join(runRoot, "index.html"), galleryHtml),
  writeFile(join(runRoot, "manifest.json"), `${manifestJson}\n`)
]);
await writeFile(join(outputRoot, "latest.json"), `${JSON.stringify({ run_id: runId, path: `./runs/${runId}/` }, null, 2)}\n`);
console.log(`ZipZip collected ${outputs.length} result${outputs.length === 1 ? "" : "s"}`);
console.log(`Gallery: ${join(runRoot, "index.html")}`);
console.log(`Run: ${relativeFromProject(runRoot)}`);
