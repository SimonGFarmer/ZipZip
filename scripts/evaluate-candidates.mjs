import { spawn } from "node:child_process";
import { access, readFile, readdir, stat } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const config = JSON.parse(await readFile(join(root, "zipzip.config.json"), "utf8"));
const candidateRoot = join(root, config.pipeline.candidate_dir);
const evaluationRoot = join(root, config.pipeline.evaluation_dir);
const url = process.env.ZIPZIP_HARNESS_URL || "http://127.0.0.1:4173";
const timeoutMs = Number(process.env.ZIPZIP_EVALUATION_TIMEOUT_MS || 60_000);

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function currentCandidates() {
  const entries = await readdir(candidateRoot, { withFileTypes: true }).catch(() => []);
  return Promise.all(entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(".glsl"))
    .map(async (entry) => {
      const id = entry.name.slice(0, -5);
      const fileStat = await stat(join(candidateRoot, entry.name));
      return {
        id,
        report: join(evaluationRoot, `${id}-${Math.round(fileStat.mtimeMs)}.json`)
      };
    }));
}

async function allReportsExist(candidates) {
  const checks = await Promise.all(candidates.map((candidate) => access(candidate.report).then(() => true, () => false)));
  return checks.every(Boolean);
}

async function serverIsReady() {
  try {
    const response = await fetch(`${url}/health`);
    return response.ok;
  } catch {
    return false;
  }
}

async function findBrowser() {
  const candidates = [
    process.env.ZIPZIP_BROWSER,
    "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe",
    "/mnt/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser"
  ].filter(Boolean);
  for (const candidate of candidates) {
    if (await access(candidate).then(() => true, () => false)) return candidate;
  }
  throw new Error("No Chrome or Edge executable found; set ZIPZIP_BROWSER");
}

const candidates = await currentCandidates();
if (candidates.length === 0) {
  console.log("Evaluation: no candidates to evaluate");
  process.exit(0);
}

let server = null;
let browser = null;
try {
  if (!(await serverIsReady())) {
    server = spawn(process.execPath, [join(root, "scripts", "serve.mjs")], {
      cwd: root,
      stdio: "ignore"
    });
    const serverDeadline = Date.now() + 10_000;
    while (!(await serverIsReady())) {
      if (Date.now() >= serverDeadline) throw new Error("ZipZip evaluator could not start its harness server");
      await sleep(150);
    }
  }

  if (!(await allReportsExist(candidates))) {
    const executable = await findBrowser();
    const windowsBrowser = executable.toLowerCase().endsWith(".exe");
    const profile = windowsBrowser
      ? `C:\\Windows\\Temp\\zipzip-evaluator-${process.pid}-${Date.now()}`
      : `/tmp/zipzip-evaluator-${process.pid}-${Date.now()}`;
    browser = spawn(executable, [
      "--headless=new",
      "--no-first-run",
      "--no-default-browser-check",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      `--user-data-dir=${profile}`,
      `${url}/?zipzip-evaluate`
    ], { stdio: "ignore" });

    const deadline = Date.now() + timeoutMs;
    while (!(await allReportsExist(candidates))) {
      if (Date.now() >= deadline) throw new Error(`Evaluation timed out after ${timeoutMs}ms`);
      await sleep(200);
    }
  }

  const reports = await Promise.all(candidates.map(async (candidate) =>
    JSON.parse(await readFile(candidate.report, "utf8"))));
  const approved = reports.filter((report) => report.passed).length;
  const quarantined = reports.length - approved;
  console.log(`Evaluation complete: ${approved} approved, ${quarantined} quarantined`);
} finally {
  browser?.kill("SIGTERM");
  server?.kill("SIGTERM");
}
