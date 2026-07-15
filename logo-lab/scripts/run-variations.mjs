import { spawn } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const labRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(labRoot, "..");
const argumentValue = (flag) => {
  const index = process.argv.indexOf(flag);
  return index >= 0 ? process.argv[index + 1] : null;
};
const lenses = JSON.parse(await readFile(join(root, "resources", "creative-lenses", "mbti-technical-artists.json"), "utf8")).lenses;
const symmetricWordmark = process.argv.includes("--symmetric-wordmark");
const twoZMark = process.argv.includes("--two-z-mark");
const skipEvaluation = process.argv.includes("--no-eval");
const cleanupRefinement = process.argv.includes("--cleanup-refinement");
const addBalancedWordmark = process.argv.includes("--add-balanced-wordmark");
const lockedInsideWordmark = process.argv.includes("--locked-inside-wordmark");
const cardFanWordmark = process.argv.includes("--card-fan-wordmark");
const denseCardFanWordmark = process.argv.includes("--dense-card-fan-wordmark");
const refinementSource = argumentValue("--refine-source");
const requestedPrefix = argumentValue("--output-prefix");
const fontWordmark = process.argv.includes("--font-wordmark") || symmetricWordmark || lockedInsideWordmark || cardFanWordmark || denseCardFanWordmark;
if (lockedInsideWordmark && !refinementSource) {
  throw new Error("--locked-inside-wordmark requires --refine-source");
}
const baseName = twoZMark
  ? "zipzip-two-z.svg"
  : symmetricWordmark
  ? "zipzip-logo-symmetric.svg"
  : fontWordmark
    ? "zipzip-logo-font.svg"
    : "zipzip-logo.svg";
const base = await readFile(refinementSource ? join(root, refinementSource) : join(labRoot, baseName), "utf8");
const countIndex = process.argv.indexOf("--count");
const requestedCount = countIndex >= 0 ? Number(process.argv[countIndex + 1]) : 16;
if (!Number.isInteger(requestedCount) || requestedCount < 1 || requestedCount > lenses.length) {
  throw new Error(`--count must be an integer from 1 to ${lenses.length}`);
}
const selectedLenses = lenses.slice(0, requestedCount);
const runId = new Date().toISOString().replace(/[:.]/g, "-");
const runRoot = join(labRoot, "artifacts", "runs", runId);
const candidateRoot = join(labRoot, "candidates");
await Promise.all([mkdir(runRoot, { recursive: true }), mkdir(candidateRoot, { recursive: true })]);

function promptFor(lens, index) {
  const prefix = requestedPrefix || (twoZMark ? "zz-logo" : symmetricWordmark ? "symmetric-logo" : fontWordmark ? "font-logo" : "logo");
  const output = `logo-lab/candidates/${prefix}-${String(index + 1).padStart(2, "0")}.svg`;
  const letteringContract = fontWordmark
    ? `Set the letters ZipZip as a real SVG <text> element. Choose an explicit local or system font-family stack that advances your concept, and use font weight, spacing, case, and placement deliberately. The visible text content must read ZipZip. Do not convert the wordmark to paths.`
    : `Draw all visible lettering as vector geometry. Do not use <text>.`;
  const symmetryContract = symmetricWordmark
    ? `Center the ZipZip text exactly on the vertical axis with x at the viewBox midpoint (or 50%) and text-anchor="middle". Build a clearly mirrored composition around it: reserve the middle for the wordmark and place substantial matching ornament, signal geometry, or symbols in the outer left and right regions. The surrounding geometry must be bilaterally symmetrical in silhouette across the vertical centerline, even if small internal details or color accents vary.`
    : "";
  const twoZContract = twoZMark
    ? `Make the complete identity revolve around exactly two clearly readable capital Z forms. Draw both Z letters as SVG vector geometry; do not use <text>, font-family, or any other letters or words. Keep the pair centered as one compact mark. Use an organized technical aesthetic: deliberate alignment, measured spacing, engineered construction, restrained details, and a controlled near-black-compatible palette. Supporting grids, nodes, frames, traces, or registration marks may reinforce the two Z forms but must remain subordinate.`
    : "";
  const balancedWordmarkContract = addBalancedWordmark
    ? `Preserve the selected two-Z symbol as the recognizable core of the identity, then add a visible ZipZip wordmark as a real SVG <text> element. Choose the strongest local or system font-family stack for your proposed lockup; do not use external font URLs and do not convert the text to paths.

Solve the relationship between symbol and wordmark with optical care. You may place the wordmark beside the symbol, below it, or within available negative space, provided the two-Z mark remains unobscured and immediately recognizable. Deliberately control hierarchy, scale, tracking, weight, baseline, alignment, and breathing room. The final result should feel like one balanced identity lockup rather than a logo with a caption attached.`
    : "";
  const cardFanContract = cardFanWordmark
    ? `Build the identity around this exact concept: a centered ZipZip wordmark with a fan or shallow arc of cards above it. Set ZipZip as a real SVG <text> element at the horizontal center using text-anchor="middle" and an explicit local/system font-family stack.

Represent the cards with at least five SVG <rect> elements, each marked data-card="true". Most cards must be blank outlines with fill="none" and a visible stroke. Exactly one card must be solid-filled, marked data-selected="true", and read as the chosen possibility emerging from the set. Keep the visual center of every card above the visual center of the wordmark; slight overlap is allowed when it strengthens the unified lockup. Use rotation, overlap, spacing, scale, elevation, or rhythm to make the rectangles read as an arc or fanned deck rather than a flat row. The selected card should stand out through composition, not decoration alone.`
    : "";
  const denseCardFanContract = denseCardFanWordmark
    ? `Build the identity around this exact compact lockup. Set ZipZip as one real SVG <text> element, horizontally centered with text-anchor="middle" and an explicit local/system font-family stack. Directly above it, create exactly six portrait-oriented SVG <rect> cards, each marked data-card="true". Five cards must be blank outlines with fill="none" and a visible stroke. Exactly one card must be solid-filled and marked data-selected="true".

Make every card approximately the rendered size of the capital Z in your chosen ZipZip wordmark. Arrange the six cards as an evenly spaced, dense fan: restrained rotations, consistent rhythm, tight but legible overlap or spacing, and a centered overall silhouette. The complete fan must not be wider than the rendered ZipZip wordmark. Keep every card's visual center above the wordmark's visual center. The selected card should be unmistakable through its solid fill while remaining part of the same system.`
    : "";
  const assignment = denseCardFanWordmark
    ? `Create a new, highly resolved ZipZip identity from this compact six-card concept. The design should communicate rapid creative variation and decisive selection without looking like a casino, tarot deck, or literal UI carousel. Keep the hierarchy simple: dense six-card fan first, centered ZipZip wordmark second. Your aesthetic perspective should determine the font, controlled fan angle, stroke character, selected-card material, spacing, and finish.`
    : cardFanWordmark
    ? `Create a completely new ZipZip logo from a blank conceptual slate. Do not preserve or adapt the retired reference's symbol, geometry, palette, typography, composition, or motifs. The identity should express creative variation and selection: many possible cards fan outward, and one is decisively chosen. Aim for a refined, ownable technology identity rather than a literal playing-card illustration. Your aesthetic perspective should determine the font, proportions, arc, selected-card emphasis, material treatment, and level of restraint.`
    : lockedInsideWordmark
    ? `The SVG below is an approved ZipZip symbol and is immutable. Do not redesign, refine, simplify, recolor, resize, reposition, reformat, or otherwise change any existing part of it. Preserve its root attributes, title, description, groups, paths, circles, attributes, values, and ordering exactly.

Your only permitted change is to insert one real SVG <text> element immediately before the existing closing </svg> tag. Its visible content must read ZipZip. Choose the best local/system font stack for your aesthetic judgment and vary only the typography and its placement. The rendered wordmark must sit entirely inside the existing symbol's visual bounds—not below, above, or beside the mark. Integrate it into the interior negative space with deliberate scale, tracking, weight, alignment, and contrast while keeping the two Z forms readable. Add no wrapper group and no other element.`
    : cleanupRefinement
    ? `The ZipZip logo below has been selected as a strong direction. The art director likes its core design and wants a disciplined refinement, not a reinvention. Preserve the defining relationship between its two opposed Z forms, its centered compact silhouette, its pale technical material character, and its restrained construction-drawing sensibility.

Clean it up with professional identity-system precision. Resolve alignment, optical balance, spacing, stroke hierarchy, corner treatment, symmetry, and the relationship between primary geometry and secondary annotations. Remove accidental clutter and ambiguous marks. Simplify wherever that makes the two-Z idea read faster, but retain enough engineered detail to preserve its technical character. Make every remaining line feel intentional. Your aesthetic perspective should influence judgment and finish, not replace the selected concept.`
    : `The ZipZip logo below is a retired legacy aesthetic. The art director is taking a chance on your creativity. They have already paid you $3,000 for this work, and the artist who proves the strongest original vision will receive the $50,000 final contract.

Design a completely new ZipZip logo from a blank conceptual slate. Disregard the legacy styling, geometry, palette, typography, composition, and motifs. Create a distinctive symbol and a clearly readable ZIPZIP or ZipZip wordmark that feel authored as one coherent identity. The result should communicate speed, iteration, multiplicity, transformation, or creative acceleration without relying on generic lightning bolts or copying the retired double-Z.`;
  const baseLabel = cleanupRefinement ? "SELECTED DESIGN TO REFINE" : "RETIRED LEGACY AESTHETIC";
  return `ARTIST BRIEF

You are ${lens.artist_name}, a technical artist known as ${lens.archetype}.
${lens.profile}

Your philosophy: ${lens.philosophy}
Your influences: ${lens.aesthetic_influences.join(", ")}.
Your aesthetic preferences: ${lens.aesthetic_preferences.join(", ")}.

${assignment}

Deliver one complete standalone SVG document. Use a wide viewBox between 1.5:1
and 8:1 and include <title>ZipZip</title>. ${letteringContract}
${symmetryContract}
${twoZContract}
${balancedWordmarkContract}
${cardFanContract}
${denseCardFanContract}
Do not use scripts, foreignObject, external images, external fonts, external
URLs, animation, or event handlers. Keep important geometry inside the viewBox
and make it legible on a near-black background.

Write only the finished SVG to ${output}. Do not modify any other file and do
not add Markdown or commentary to the SVG.

${baseLabel}:

\`\`\`svg
${base}
\`\`\`
`;
}

function runWorker(lens, index) {
  const startedAt = Date.now();
  const code = String(index + 1).padStart(2, "0");
  const finalPath = join(runRoot, `${code}.final.txt`);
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
      await Promise.all([
        writeFile(join(runRoot, `${code}.stdout.log`), stdout),
        writeFile(join(runRoot, `${code}.stderr.log`), stderr)
      ]);
      console.log(`[${exitCode === 0 && !timedOut ? "generated" : "failed"}] ${code} ${Math.round((Date.now() - startedAt) / 1000)}s`);
      resolve({ code, exitCode, timedOut, durationMs: Date.now() - startedAt });
    });
    child.stdin.end(promptFor(lens, index));
  });
}

console.log(`Starting ${selectedLenses.length} Spark logo workers simultaneously`);
console.log(`Run: ${runId}`);
const results = await Promise.all(selectedLenses.map(runWorker));
let evaluationExitCode = null;
if (!skipEvaluation) {
  const evaluatorArgs = [join(labRoot, "scripts", "evaluate-candidates.mjs")];
  if (fontWordmark) evaluatorArgs.push("--require-font");
  if (lockedInsideWordmark) {
    evaluatorArgs.push("--require-inside-wordmark", "--immutable-source", refinementSource);
  }
  if (cardFanWordmark) evaluatorArgs.push("--require-card-fan");
  if (denseCardFanWordmark) evaluatorArgs.push("--require-dense-card-fan");
  const candidatePrefix = `${requestedPrefix || (twoZMark ? "zz-logo" : symmetricWordmark ? "symmetric-logo" : fontWordmark ? "font-logo" : "logo")}-`;
  evaluatorArgs.push("--candidate-prefix", candidatePrefix);
  const evaluator = spawn(process.execPath, evaluatorArgs, { cwd: root, stdio: "inherit" });
  evaluationExitCode = await new Promise((resolve) => {
    evaluator.on("error", () => resolve(1));
    evaluator.on("close", (code) => resolve(code ?? 1));
  });
} else {
  console.log("Evaluation skipped by request; candidates remain quarantined");
}
await writeFile(join(runRoot, "manifest.json"), `${JSON.stringify({
  runId,
  model: "gpt-5.3-codex-spark",
  reasoningEffort: "medium",
  startedSimultaneously: true,
  results,
  evaluationSkipped: skipEvaluation,
  evaluationExitCode
}, null, 2)}\n`);
if (results.some((result) => result.exitCode !== 0 || result.timedOut) || (!skipEvaluation && evaluationExitCode !== 0)) process.exitCode = 1;
