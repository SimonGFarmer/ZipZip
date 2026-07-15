import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const labRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(labRoot, "..");
const lenses = JSON.parse(await readFile(join(root, "resources", "creative-lenses", "mbti-technical-artists.json"), "utf8")).lenses;
const base = await readFile(join(labRoot, "base.mmd"), "utf8");
const runId = new Date().toISOString().replace(/[:.]/g, "-");
const runRoot = join(labRoot, "artifacts", "runs", runId);
const candidateRoot = join(labRoot, "candidates");
await Promise.all([mkdir(runRoot, { recursive: true }), mkdir(candidateRoot, { recursive: true })]);

function promptFor(lens, index) {
  const code = String(index + 1).padStart(2, "0");
  return `ARTIST BRIEF

You are ${lens.artist_name}, a technical artist known as ${lens.archetype}.
${lens.profile}
Your philosophy: ${lens.philosophy}
Your influences: ${lens.aesthetic_influences.join(", ")}.
Your aesthetic preferences: ${lens.aesthetic_preferences.join(", ")}.

Create a new Mermaid flowchart that illustrates the ZipZip concept with a
strong, distinctive aesthetic. This is conceptual communication, not process
documentation: it does not need every implementation step. Convey the feeling
of one creative target rapidly becoming many possibilities, with viable ideas
emerging as usable results. You may reduce this to the fewest beats needed for
a memorable visual metaphor.

Use Mermaid aesthetics deliberately: direction, topology, shapes, whitespace,
subgraphs, classDef styling, link styling, restrained labels, and an intentional
palette. Favor a compact diagram with roughly 3-7 nodes. Include the word
ZipZip somewhere in the visible diagram and at least one relationship. Make it
legible on a near-black page.

Write one complete Mermaid flowchart to flow-lab/candidates/flow-${code}.mmd.
Write only Mermaid source: no Markdown fence or commentary. Do not use click,
links, external URLs, scripts, HTML elements, or modify any other file.

BASE EXAMPLE TO REINTERPRET:

${base}
`;
}

function runWorker(lens, index) {
  const startedAt = Date.now();
  const code = String(index + 1).padStart(2, "0");
  return new Promise((resolve) => {
    const child = spawn("codex", ["exec", "--model", "gpt-5.3-codex-spark", "-c", 'model_reasoning_effort="medium"', "--sandbox", "workspace-write", "--ephemeral", "--skip-git-repo-check", "--color", "never", "--cd", root, "--output-last-message", join(runRoot, `${code}.final.txt`), "-"], { cwd: root, stdio: ["pipe", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    let timedOut = false;
    const timeout = setTimeout(() => { timedOut = true; child.kill("SIGTERM"); }, 5 * 60 * 1000);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", (error) => { stderr += `\n${error.stack || error.message}`; });
    child.on("close", async (exitCode) => {
      clearTimeout(timeout);
      await Promise.all([writeFile(join(runRoot, `${code}.stdout.log`), stdout), writeFile(join(runRoot, `${code}.stderr.log`), stderr)]);
      console.log(`[${exitCode === 0 && !timedOut ? "generated" : "failed"}] ${code} ${Math.round((Date.now() - startedAt) / 1000)}s`);
      resolve({ code, exitCode, timedOut, durationMs: Date.now() - startedAt });
    });
    child.stdin.end(promptFor(lens, index));
  });
}

console.log("Starting 16 Spark Mermaid workers simultaneously");
console.log(`Run: ${runId}`);
const results = await Promise.all(lenses.map(runWorker));
const evaluator = spawn(process.execPath, [join(labRoot, "scripts", "evaluate-candidates.mjs")], { cwd: root, stdio: "inherit" });
const evaluationExitCode = await new Promise((resolve) => { evaluator.on("error", () => resolve(1)); evaluator.on("close", (code) => resolve(code ?? 1)); });
await writeFile(join(runRoot, "manifest.json"), `${JSON.stringify({ runId, model: "gpt-5.3-codex-spark", reasoningEffort: "medium", startedSimultaneously: true, results, evaluationExitCode }, null, 2)}\n`);
if (results.some((result) => result.exitCode !== 0 || result.timedOut) || evaluationExitCode !== 0) process.exitCode = 1;
