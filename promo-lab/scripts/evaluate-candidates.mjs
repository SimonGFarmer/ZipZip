import { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const labRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(await readFile(join(labRoot, "zipzip.config.json"), "utf8"));
const candidateRoot = join(labRoot, config.pipeline.candidate_dir);
const approvedRoot = join(labRoot, config.pipeline.approved_dir);
const evaluationRoot = join(labRoot, config.pipeline.evaluation_dir);
const calibrate = process.argv.includes("--calibrate");

function validate(source, id) {
  const checks = [];
  try {
    const document = JSON.parse(source);
    checks.push({ id: "json-parse", passed: true });
    const slides = Array.isArray(document.slides) ? document.slides : [];
    const shape = typeof document.title === "string"
      && typeof document.concept === "string"
      && document.format === "16:9"
      && Array.isArray(document.tone)
      && slides.length >= 4
      && slides.length <= 9
      && slides.every((slide) => ["time", "beat", "visual", "onscreen", "motion", "audio"].every((key) => typeof slide[key] === "string" && slide[key].trim()));
    checks.push({ id: "storyboard-shape", passed: shape });
    if (!shape) throw new Error("Storyboard must contain 4-9 complete conceptual slides in the 16:9 schema");

    const timing = Number.isFinite(document.duration_seconds) && document.duration_seconds >= 15 && document.duration_seconds <= 60;
    checks.push({ id: "timing", passed: timing });
    if (!timing) throw new Error("Promo duration must be between 15 and 60 seconds");

    const text = JSON.stringify(document);
    const concept = /zipzip/i.test(text) && /(?:variation|possibilit|creative|iterat|parallel)/i.test(text);
    checks.push({ id: "zipzip-concept", passed: concept });
    if (!concept) throw new Error("Storyboard must clearly communicate the ZipZip creative-variation concept");
    return { id, passed: true, checks, error: null, document };
  } catch (error) {
    if (!checks.some((check) => check.id === "json-parse")) checks.push({ id: "json-parse", passed: false });
    return { id, passed: false, checks, error: error instanceof Error ? error.message : String(error), document: null };
  }
}

async function describe(path, id) {
  const fileStat = await stat(path);
  return { id, path, modifiedAt: fileStat.mtimeMs, size: fileStat.size };
}

if (calibrate) {
  const calibrationRoot = join(labRoot, "artifacts", "calibration");
  await mkdir(calibrationRoot, { recursive: true });
  const basePath = join(calibrationRoot, "base.json");
  await copyFile(join(labRoot, config.target.source), basePath);
  const base = validate(await readFile(basePath, "utf8"), "calibration-base");
  const invalid = validate('{"title":"broken"}', "calibration-invalid");
  if (!base.passed || invalid.passed) throw new Error(`Calibration failed: ${JSON.stringify({ base, invalid })}`);
  console.log("Promo evaluator calibrated: base passed, invalid probe failed");
  process.exit(0);
}

await Promise.all([mkdir(candidateRoot, { recursive: true }), mkdir(approvedRoot, { recursive: true }), mkdir(evaluationRoot, { recursive: true })]);
const names = (await readdir(candidateRoot)).filter((name) => name.endsWith(".json")).sort();
const entries = await Promise.all(names.map((name) => describe(join(candidateRoot, name), name.slice(0, -5))));
let approved = 0;
for (const entry of entries) {
  const result = validate(await readFile(entry.path, "utf8"), entry.id);
  const current = await stat(entry.path);
  if (current.mtimeMs !== entry.modifiedAt || current.size !== entry.size) {
    result.passed = false;
    result.error = "Candidate changed during evaluation";
  }
  const report = { schemaVersion: 1, candidateId: entry.id, candidateModifiedAt: entry.modifiedAt, candidateSize: entry.size, evaluatedAt: new Date().toISOString(), evaluator: config.evaluator.id, passed: result.passed, checks: result.checks, error: result.error };
  await writeFile(join(evaluationRoot, `${entry.id}-${Math.round(entry.modifiedAt)}.json`), `${JSON.stringify(report, null, 2)}\n`);
  if (result.passed) {
    await rm(join(approvedRoot, `${entry.id}.json`), { force: true });
    await rename(entry.path, join(approvedRoot, `${entry.id}.json`));
    approved += 1;
  }
}

const approvedNames = (await readdir(approvedRoot)).filter((name) => name.endsWith(".json") && name !== "index.json").sort();
const manifest = approvedNames.map((name, index) => ({ id: name.slice(0, -5), name: `Concept ${String(index + 1).padStart(2, "0")}`, url: `./variations/${name}` }));
await writeFile(join(approvedRoot, "index.json"), `${JSON.stringify({ variations: manifest }, null, 2)}\n`);
console.log(`Promo evaluation complete: ${approved} approved, ${entries.length - approved} quarantined`);
