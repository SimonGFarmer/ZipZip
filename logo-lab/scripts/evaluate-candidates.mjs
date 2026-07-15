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
const requireFont = process.argv.includes("--require-font");
const requireSymmetry = process.argv.includes("--require-symmetry");
const requireInsideWordmark = process.argv.includes("--require-inside-wordmark");
const requireCardFan = process.argv.includes("--require-card-fan");
const requireDenseCardFan = process.argv.includes("--require-dense-card-fan");
const immutableSourceIndex = process.argv.indexOf("--immutable-source");
const immutableSource = immutableSourceIndex >= 0 ? process.argv[immutableSourceIndex + 1] : null;
const symmetricBase = process.argv.includes("--symmetric-base");
const twoZBase = process.argv.includes("--two-z-base");
const calibrationSourceIndex = process.argv.indexOf("--calibration-source");
const calibrationSourceOverride = calibrationSourceIndex >= 0 ? process.argv[calibrationSourceIndex + 1] : null;
const prefixIndex = process.argv.indexOf("--candidate-prefix");
const candidatePrefix = prefixIndex >= 0 ? process.argv[prefixIndex + 1] : "";
const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

async function serverReady() {
  try {
    return (await fetch(`${baseUrl}/health`)).ok;
  } catch {
    return false;
  }
}

async function findBrowser() {
  const options = [
    process.env.ZIPZIP_BROWSER,
    "/snap/bin/chromium",
    "/usr/bin/chromium",
    "/usr/bin/google-chrome",
    "/mnt/c/Program Files/Google/Chrome/Application/chrome.exe"
  ].filter(Boolean);
  for (const option of options) {
    if (await access(option).then(() => true, () => false)) return option;
  }
  throw new Error("No Chromium-family browser found; set ZIPZIP_BROWSER");
}

async function runBrowser(entries) {
  const browser = await findBrowser();
  const files = entries.map((entry) => ({
    id: entry.id,
    requireFont,
    requireSymmetry,
    requireInsideWordmark,
    requireCardFan,
    requireDenseCardFan,
    immutableUrl: immutableSource
      ? `/${immutableSource.replaceAll("\\", "/")}`
      : null,
    url: `/${relative(root, entry.path).replaceAll("\\", "/")}?v=${entry.modifiedAt}`
  }));
  const url = `${baseUrl}/logo-lab/evaluate.html?files=${encodeURIComponent(JSON.stringify(files))}`;
  const args = [
    "--headless=new",
    "--no-sandbox",
    "--disable-gpu",
    "--disable-extensions",
    "--no-first-run",
    "--virtual-time-budget=8000",
    "--dump-dom",
    url
  ];
  const { stdout } = await execFileAsync(browser, args, { maxBuffer: 8 * 1024 * 1024, timeout: 30_000 });
  const match = stdout.match(/<script id="evaluation-result" type="application\/json">([\s\S]*?)<\/script>/);
  if (!match) throw new Error("Browser evaluator did not return a result payload");
  return JSON.parse(match[1].replaceAll("&amp;", "&").replaceAll("&lt;", "<").replaceAll("&gt;", ">"));
}

async function describe(path, id) {
  const fileStat = await stat(path);
  return { id, path, modifiedAt: fileStat.mtimeMs, size: fileStat.size };
}

let server = null;
try {
  if (!(await serverReady())) {
    server = spawn(process.execPath, [join(root, "scripts", "serve.mjs")], { cwd: root, stdio: "ignore" });
    const deadline = Date.now() + 10_000;
    while (!(await serverReady())) {
      if (Date.now() > deadline) throw new Error("Could not start SVG evaluator server");
      await sleep(150);
    }
  }

  if (calibrate) {
    const calibrationRoot = join(labRoot, "artifacts", "calibration");
    await mkdir(calibrationRoot, { recursive: true });
    const basePath = join(calibrationRoot, "base.svg");
    const invalidPath = join(calibrationRoot, "invalid.svg");
    const calibrationSource = twoZBase
      ? "zipzip-two-z.svg"
      : requireSymmetry || symmetricBase
      ? "zipzip-logo-symmetric.svg"
      : requireFont
        ? "zipzip-logo-font.svg"
        : config.target.source;
    if (requireDenseCardFan) {
      await writeFile(basePath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 360"><title>ZipZip</title><g stroke="#eff4ef" stroke-width="4"><rect data-card="true" x="299" y="92" width="52" height="84" fill="none" transform="rotate(-10 325 134)"/><rect data-card="true" x="349" y="78" width="52" height="84" fill="none" transform="rotate(-6 375 120)"/><rect data-card="true" x="399" y="70" width="52" height="84" fill="none" transform="rotate(-2 425 112)"/><rect data-card="true" data-selected="true" x="449" y="70" width="52" height="84" fill="#eff4ef" transform="rotate(2 475 112)"/><rect data-card="true" x="499" y="78" width="52" height="84" fill="none" transform="rotate(6 525 120)"/><rect data-card="true" x="549" y="92" width="52" height="84" fill="none" transform="rotate(10 575 134)"/></g><text x="450" y="305" text-anchor="middle" font-family="Arial, sans-serif" font-size="120" fill="#eff4ef">ZipZip</text></svg>`);
    } else if (requireCardFan) {
      await writeFile(basePath, `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 360"><title>ZipZip</title><g stroke="#eff4ef" stroke-width="4"><rect data-card="true" x="250" y="90" width="80" height="100" fill="none"/><rect data-card="true" x="330" y="55" width="80" height="100" fill="none"/><rect data-card="true" data-selected="true" x="410" y="35" width="80" height="100" fill="#eff4ef"/><rect data-card="true" x="490" y="55" width="80" height="100" fill="none"/><rect data-card="true" x="570" y="90" width="80" height="100" fill="none"/></g><text x="450" y="290" text-anchor="middle" font-family="Arial, sans-serif" font-size="72" fill="#eff4ef">ZipZip</text></svg>`);
    } else {
      await copyFile(calibrationSourceOverride ? join(root, calibrationSourceOverride) : join(labRoot, calibrationSource), basePath);
    }
    if (requireInsideWordmark) {
      if (!immutableSource) throw new Error("--require-inside-wordmark requires --immutable-source");
      const source = await readFile(basePath, "utf8");
      await writeFile(basePath, source.replace(/<\/svg>\s*$/, '  <text x="450" y="104" text-anchor="middle" font-family="Arial, sans-serif" font-size="32" fill="#eff4ef">ZipZip</text>\n</svg>\n'));
    }
    await writeFile(invalidPath, '<svg xmlns="http://www.w3.org/2000/svg"><title>ZipZip</title><path d="M 0 0">');
    const entries = await Promise.all([
      describe(basePath, "calibration-base"),
      describe(invalidPath, "calibration-invalid")
    ]);
    const results = await runBrowser(entries);
    const base = results.find((result) => result.id === "calibration-base");
    const invalid = results.find((result) => result.id === "calibration-invalid");
    if (!base?.passed || invalid?.passed) throw new Error(`Calibration failed: ${JSON.stringify(results)}`);
    const calibrationLabel = requireDenseCardFan ? "dense-card-fan fixture" : requireCardFan ? "card-fan fixture" : requireInsideWordmark ? "locked-wordmark fixture" : "base";
    console.log(`SVG evaluator calibrated: ${calibrationLabel} passed, invalid probe failed`);
    process.exit(0);
  }

  await Promise.all([mkdir(candidateRoot, { recursive: true }), mkdir(approvedRoot, { recursive: true }), mkdir(evaluationRoot, { recursive: true })]);
  const names = (await readdir(candidateRoot))
    .filter((name) => name.endsWith(".svg") && (!candidatePrefix || name.startsWith(candidatePrefix)))
    .sort();
  const entries = await Promise.all(names.map((name) => describe(join(candidateRoot, name), name.slice(0, -4))));
  if (entries.length === 0) {
    console.log("SVG evaluation: no candidates");
    process.exit(0);
  }

  const results = await runBrowser(entries);
  let approved = 0;
  for (const entry of entries) {
    const result = results.find((candidate) => candidate.id === entry.id) || {
      id: entry.id,
      passed: false,
      checks: [],
      error: "Browser returned no result for candidate"
    };
    const current = await stat(entry.path);
    if (current.mtimeMs !== entry.modifiedAt || current.size !== entry.size) {
      result.passed = false;
      result.error = "Candidate changed during evaluation";
    }
    const report = {
      schemaVersion: 1,
      candidateId: entry.id,
      candidateModifiedAt: entry.modifiedAt,
      candidateSize: entry.size,
      evaluatedAt: new Date().toISOString(),
      evaluator: config.evaluator.id,
      passed: result.passed,
      checks: result.checks,
      error: result.error
    };
    await writeFile(join(evaluationRoot, `${entry.id}-${Math.round(entry.modifiedAt)}.json`), `${JSON.stringify(report, null, 2)}\n`);
    if (result.passed) {
      await rm(join(approvedRoot, `${entry.id}.svg`), { force: true });
      await rename(entry.path, join(approvedRoot, `${entry.id}.svg`));
      approved += 1;
    }
  }

  const approvedNames = (await readdir(approvedRoot)).filter((name) => name.endsWith(".svg")).sort();
  const manifest = approvedNames.map((name, index) => ({
    id: name.slice(0, -4),
    name: name.startsWith("font-logo-")
      ? `Font Logo ${name.slice("font-logo-".length)}`
      : name.startsWith("symmetric-logo-")
        ? `Symmetric Logo ${name.slice("symmetric-logo-".length)}`
        : name.startsWith("zz-logo-")
          ? `Two Z Logo ${name.slice("zz-logo-".length)}`
          : name.startsWith("densefan-logo-")
            ? `Dense Fan ${name.slice("densefan-logo-".length)}`
          : name.startsWith("cardfan-logo-")
            ? `Card Fan ${name.slice("cardfan-logo-".length)}`
          : name.startsWith("refine07inside-logo-")
            ? `Refine 06 07 Inside ${name.slice("refine07inside-logo-".length)}`
          : name.startsWith("refine07type-logo-")
            ? `Refine 06 07 Wordmark ${name.slice("refine07type-logo-".length)}`
          : name.startsWith("refine06-logo-")
            ? `Refine 06 ${name.slice("refine06-logo-".length)}`
      : `Logo ${name.slice("logo-".length) || String(index + 1).padStart(2, "0")}`,
    url: `./variations/${name}`
  }));
  await writeFile(join(approvedRoot, "index.json"), `${JSON.stringify({ variations: manifest }, null, 2)}\n`);
  console.log(`SVG evaluation complete: ${approved} approved, ${entries.length - approved} quarantined`);
} finally {
  server?.kill("SIGTERM");
}
