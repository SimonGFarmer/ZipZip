import { execFile, spawn } from "node:child_process";
import { access, copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative } from "node:path";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

const execFileAsync = promisify(execFile);
const labRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
const root = join(labRoot, "..");
const config = JSON.parse(await readFile(join(labRoot, "zipzip.config.json"), "utf8"));
const candidateRoot = join(labRoot, config.pipeline.candidate_dir);
const approvedRoot = join(labRoot, config.pipeline.approved_dir);
const evaluationRoot = join(labRoot, config.pipeline.evaluation_dir);
const baseUrl = process.env.ZIPZIP_HARNESS_URL || "http://127.0.0.1:4173";
const calibrate = process.argv.includes("--calibrate");
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function serverReady() {
  try { return (await fetch(`${baseUrl}/health`)).ok; } catch { return false; }
}

async function findBrowser() {
  const options = [process.env.ZIPZIP_BROWSER, "/snap/bin/chromium", "/usr/bin/chromium", "/usr/bin/google-chrome", "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe"].filter(Boolean);
  for (const option of options) if (await access(option).then(() => true, () => false)) return option;
  throw new Error("No Chromium-family browser found; set ZIPZIP_BROWSER");
}

async function describe(path, id) {
  const fileStat = await stat(path);
  return { id, path, modifiedAt: fileStat.mtimeMs, size: fileStat.size };
}

async function runBrowser(entries) {
  const browser = await findBrowser();
  const files = entries.map((entry) => ({ id: entry.id, url: `/${relative(root, entry.path).replaceAll("\\", "/")}?v=${entry.modifiedAt}` }));
  const url = `${baseUrl}/flow-lab/evaluate.html?files=${encodeURIComponent(JSON.stringify(files))}`;
  const { stdout } = await execFileAsync(browser, ["--headless=new", "--no-sandbox", "--disable-gpu", "--disable-extensions", "--no-first-run", "--virtual-time-budget=10000", "--dump-dom", url], { maxBuffer: 8 * 1024 * 1024, timeout: 35_000 });
  const match = stdout.match(/<script id="evaluation-result" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Mermaid evaluator did not return a result payload");
  return JSON.parse(match[1].replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">"));
}

let server = null;
try {
  if (!(await serverReady())) {
    server = spawn(process.execPath, [join(root, "scripts", "serve.mjs")], { cwd: root, stdio: "ignore" });
    const deadline = Date.now() + 10_000;
    while (!(await serverReady())) {
      if (Date.now() > deadline) throw new Error("Could not start Mermaid evaluator server");
      await sleep(150);
    }
  }

  if (calibrate) {
    const calibrationRoot = join(labRoot, "artifacts", "calibration");
    await mkdir(calibrationRoot, { recursive: true });
    const basePath = join(calibrationRoot, "base.mmd");
    const invalidPath = join(calibrationRoot, "invalid.mmd");
    await copyFile(join(labRoot, config.target.source), basePath);
    await writeFile(invalidPath, "this is not a mermaid diagram\n");
    const entries = await Promise.all([describe(basePath, "calibration-base"), describe(invalidPath, "calibration-invalid")]);
    const results = await runBrowser(entries);
    if (!results.find((result) => result.id === "calibration-base")?.passed || results.find((result) => result.id === "calibration-invalid")?.passed) {
      throw new Error(`Calibration failed: ${JSON.stringify(results)}`);
    }
    console.log("Mermaid evaluator calibrated: base passed, invalid probe failed");
    process.exit(0);
  }

  await Promise.all([mkdir(candidateRoot, { recursive: true }), mkdir(approvedRoot, { recursive: true }), mkdir(evaluationRoot, { recursive: true })]);
  const names = (await readdir(candidateRoot)).filter((name) => name.endsWith(".mmd")).sort();
  const entries = await Promise.all(names.map((name) => describe(join(candidateRoot, name), name.slice(0, -4))));
  if (entries.length === 0) {
    console.log("Mermaid evaluation: no candidates");
    process.exit(0);
  }

  const results = await runBrowser(entries);
  let approved = 0;
  for (const entry of entries) {
    const result = results.find((candidate) => candidate.id === entry.id) || { id: entry.id, passed: false, checks: [], error: "Browser returned no result" };
    const current = await stat(entry.path);
    if (current.mtimeMs !== entry.modifiedAt || current.size !== entry.size) {
      result.passed = false;
      result.error = "Candidate changed during evaluation";
    }
    const report = { schemaVersion: 1, candidateId: entry.id, candidateModifiedAt: entry.modifiedAt, candidateSize: entry.size, evaluatedAt: new Date().toISOString(), evaluator: config.evaluator.id, passed: result.passed, checks: result.checks, error: result.error };
    await writeFile(join(evaluationRoot, `${entry.id}-${Math.round(entry.modifiedAt)}.json`), `${JSON.stringify(report, null, 2)}\n`);
    if (result.passed) {
      await rm(join(approvedRoot, `${entry.id}.mmd`), { force: true });
      await rename(entry.path, join(approvedRoot, `${entry.id}.mmd`));
      approved += 1;
    }
  }

  const approvedNames = (await readdir(approvedRoot)).filter((name) => name.endsWith(".mmd")).sort();
  const manifest = approvedNames.map((name, index) => ({ id: name.slice(0, -4), name: `Flow ${String(index + 1).padStart(2, "0")}`, url: `./variations/${name}` }));
  await writeFile(join(approvedRoot, "index.json"), `${JSON.stringify({ variations: manifest }, null, 2)}\n`);
  console.log(`Mermaid evaluation complete: ${approved} approved, ${entries.length - approved} quarantined`);
} finally {
  server?.kill("SIGTERM");
}
