import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const labRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(labRoot, "..");
const lenses = JSON.parse(await readFile(join(root, "resources", "creative-lenses", "mbti-technical-artists.json"), "utf8")).lenses;
const base = await readFile(join(labRoot, "base.json"), "utf8");
const runId = new Date().toISOString().replace(/[:.]/g, "-");
const runRoot = join(labRoot, "artifacts", "runs", runId);
await Promise.all([mkdir(runRoot, { recursive: true }), mkdir(join(labRoot, "candidates"), { recursive: true })]);

function promptFor(lens, index) {
  const code = String(index + 1).padStart(2, "0");
  return `ARTIST BRIEF

You are ${lens.artist_name}, a technical artist known as ${lens.archetype}.
${lens.profile}
Your philosophy: ${lens.philosophy}
Your influences: ${lens.aesthetic_influences.join(", ")}.
Your aesthetic preferences: ${lens.aesthetic_preferences.join(", ")}.

Propose a distinctive concept for a short ZipZip promotional video. Deliver a
conceptual storyboard, guide, sketch, or production suggestion—not a finished
script and not an exhaustive feature tour. The film should quickly make ZipZip
understandable and desirable: one creative target becomes many intentional
possibilities, with viable results ready to inspect and choose.

Aim for 20-45 seconds and 4-8 visual beats. Find a strong hook, a coherent visual
language, purposeful pacing, concise on-screen copy, motion behavior, and a
simple audio idea. It may use screen capture, graphic design, live action,
metaphor, typography, UI choreography, or a hybrid. Optimize for something a
small hackathon team could plausibly produce.

Write valid JSON only to promo-lab/candidates/concept-${code}.json. Follow the
exact field structure of the example. Use format "16:9" and complete every
slide field: time, beat, visual, onscreen, motion, audio. Do not modify any
other file and do not include Markdown fences.

BASE EXAMPLE:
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

console.log("Starting 16 Spark promo-concept workers simultaneously");
console.log(`Run: ${runId}`);
const results = await Promise.all(lenses.map(runWorker));
const evaluator = spawn(process.execPath, [join(labRoot, "scripts", "evaluate-candidates.mjs")], { cwd: root, stdio: "inherit" });
const evaluationExitCode = await new Promise((resolve) => { evaluator.on("error", () => resolve(1)); evaluator.on("close", (code) => resolve(code ?? 1)); });
await writeFile(join(runRoot, "manifest.json"), `${JSON.stringify({ runId, model: "gpt-5.3-codex-spark", reasoningEffort: "medium", startedSimultaneously: true, results, evaluationExitCode }, null, 2)}\n`);
if (results.some((result) => result.exitCode !== 0 || result.timedOut) || evaluationExitCode !== 0) process.exitCode = 1;
