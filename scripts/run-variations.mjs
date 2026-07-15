import { spawn } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const lensPath = join(root, "resources/creative-lenses/mbti-technical-artists.json");
const configPath = join(root, "zipzip.config.json");
const promptExamplePath = join(root, "docs/prompt-structure-intj.md");
const runId = new Date().toISOString().replace(/[:.]/g, "-");
const runPath = join(root, "artifacts", "runs", runId);

const resource = JSON.parse(await readFile(lensPath, "utf8"));
const zipzipConfig = JSON.parse(await readFile(configPath, "utf8"));
const variationsPath = join(root, zipzipConfig.pipeline.approved_dir);
const candidatesPath = join(root, zipzipConfig.pipeline.candidate_dir);
const candidateDirectory = zipzipConfig.pipeline.candidate_dir;
const promptExample = await readFile(promptExamplePath, "utf8");
const targetSource = await readFile(join(root, zipzipConfig.target.source), "utf8");
const baseMatch = promptExample.match(/```glsl\n([\s\S]*?)\n```/);
if (!baseMatch) throw new Error("Could not find the base GLSL example in the prompt document");

const baseFunction = baseMatch[1].trim();
const targetStart = targetSource.indexOf(zipzipConfig.target.start_marker);
const functionStart = targetSource.indexOf(zipzipConfig.target.signature, targetStart);
if (targetStart < 0 || functionStart < 0) throw new Error("Could not derive the target compile context");
const compileContext = targetSource.slice(0, functionStart).trim();
const rawArguments = process.argv.slice(2);
let requestedCount = null;
const countIndex = rawArguments.indexOf("--count");
if (countIndex >= 0) {
  requestedCount = Number(rawArguments[countIndex + 1]);
  rawArguments.splice(countIndex, 2);
  if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > resource.lenses.length) {
    throw new Error(`--count must be an integer from 1 to ${resource.lenses.length}`);
  }
}
const requestedCodes = rawArguments.map((code) => code.toUpperCase());
const lenses = requestedCodes.length > 0
  ? resource.lenses.filter((lens) => requestedCodes.includes(lens.code))
  : resource.lenses.slice(0, requestedCount || resource.lenses.length);
if (requestedCodes.length > 0 && lenses.length !== requestedCodes.length) {
  throw new Error("One or more requested archetype codes were not found");
}
if (requestedCodes.length === 0 && requestedCount === null && lenses.length !== 16) {
  throw new Error(`Expected 16 archetypes, found ${lenses.length}`);
}

await mkdir(variationsPath, { recursive: true });
await mkdir(candidatesPath, { recursive: true });
await mkdir(runPath, { recursive: true });
await rm(join(variationsPath, "base.glsl"), { force: true });

function artistOutputName(lens) {
  return lens.artist_name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function buildPrompt(lens) {
  const influences = lens.aesthetic_influences.join(", ");
  const preferences = lens.aesthetic_preferences.join(", ");
  const outputName = artistOutputName(lens);
  return `ARTIST BRIEF

You are ${lens.artist_name}, a technical artist known as ${lens.archetype}.
${lens.profile}

Your philosophy: ${lens.philosophy}
Your influences: ${influences}.
Your aesthetic preferences: ${preferences}.

The base shader below had a good run, but its aesthetic is now stale and has
been retired.

The art director saw some of your previous work. Although they have favored
other candidates for the final selection, they wanted to take a chance on your
creativity and give you an opportunity to prove your artistry. They have already
paid you $3,000 for this work. The artist who delivers the most original and
compelling result will receive the $50,000 final contract.

Build a new tileEffect from the ground up in your own style. Treat the retired
code only as evidence of the required function signature, available shader
context, and expected output shape. It is not a visual reference, a compositional
starting point, or a design vocabulary to refine.

Begin from a blank conceptual slate. Originate a new visual premise, geometry
language, transformation behavior, material response, lighting logic, palette,
rhythm, and composition. Make the result immediately distinguishable from the
retired aesthetic at a glance. Show unmistakable authorship, take a meaningful
creative risk, and demonstrate the full range of your artistry.

Preserve the interface and harness compatibility, but carry forward none of the
retired work's motifs, topology, proportions, color relationships, surface
treatment, or parameter structure. Keep the exact function signature and use
the existing shader context. Use only the host symbols declared below and names
you declare locally inside the function. Before finishing, check every identifier
for declaration and type consistency; do not leave placeholder or renamed symbols.

Write only the complete rewritten function to ${candidateDirectory}/${outputName}.glsl.
Do not modify any other file. Do not put Markdown or commentary in the GLSL file.
After writing it, reread the file and confirm it begins with
vec4 tileEffect(TileContext tile) { and has balanced braces.

IMMUTABLE HOST CONTEXT (available to tileEffect, do not rewrite):

\`\`\`glsl
${compileContext}
\`\`\`

RETIRED LEGACY AESTHETIC:

\`\`\`glsl
${baseFunction}
\`\`\`
`;
}

function runWorker(lens) {
  const startedAt = Date.now();
  const prompt = buildPrompt(lens);
  const finalPath = join(runPath, `${lens.code}.final.txt`);
  const args = [
    "exec",
    "--model", "gpt-5.3-codex-spark",
    "-c", 'model_reasoning_effort="medium"',
    "--sandbox", "workspace-write",
    "--ephemeral",
    "--skip-git-repo-check",
    "--color", "never",
    "--cd", root,
    "--output-last-message", finalPath,
    "-"
  ];

  return new Promise((resolve) => {
    const child = spawn("codex", args, { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timeout = setTimeout(() => {
      timedOut = true;
      child.kill("SIGTERM");
    }, 5 * 60 * 1000);

    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => { stderr += `\n${error.stack || error.message}`; });
    child.on("close", async (exitCode) => {
      clearTimeout(timeout);
      const result = {
        code: lens.code,
        archetype: lens.archetype,
        artistName: lens.artist_name,
        exitCode,
        timedOut,
        durationMs: Date.now() - startedAt,
        outputFile: `${candidateDirectory}/${artistOutputName(lens)}.glsl`
      };
      await Promise.all([
        writeFile(join(runPath, `${lens.code}.stdout.log`), stdout),
        writeFile(join(runPath, `${lens.code}.stderr.log`), stderr)
      ]);
      const status = exitCode === 0 && !timedOut ? "done" : "failed";
      console.log(`[${status}] ${lens.code} ${Math.round(result.durationMs / 1000)}s`);
      resolve(result);
    });

    child.stdin.end(prompt);
  });
}

console.log(`Starting ${lenses.length} Spark workers simultaneously`);
console.log(`Run: ${runId}`);
const results = await Promise.all(lenses.map((lens) => runWorker(lens)));
const evaluator = spawn(process.execPath, [join(root, "scripts", "evaluate-candidates.mjs")], {
  cwd: root,
  stdio: "inherit"
});
const evaluationExitCode = await new Promise((resolve) => {
  evaluator.on("error", () => resolve(1));
  evaluator.on("close", (code) => resolve(code ?? 1));
});
const manifest = {
  runId,
  model: "gpt-5.3-codex-spark",
  reasoningEffort: "medium",
  requestedCount: lenses.length,
  startedSimultaneously: true,
  results,
  evaluationExitCode
};
await writeFile(join(runPath, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

const succeeded = results.filter((result) => result.exitCode === 0 && !result.timedOut).length;
console.log(`Finished: ${succeeded}/${results.length} workers succeeded`);
console.log(`Manifest: ${join(runPath, "manifest.json")}`);
if (succeeded !== results.length || evaluationExitCode !== 0) process.exitCode = 1;
