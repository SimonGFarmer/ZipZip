import { lstat, mkdir, readlink, realpath, rm, symlink } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = await realpath(resolve(dirname(fileURLToPath(import.meta.url)), ".."));
const targetIndex = process.argv.indexOf("--target");
const targetInput = targetIndex >= 0 ? process.argv[targetIndex + 1] : join(homedir(), ".agents", "skills", "zipzip");
const target = isAbsolute(targetInput) ? targetInput : resolve(process.cwd(), targetInput);
const force = process.argv.includes("--force");

let existing = null;
try {
  existing = await lstat(target);
} catch {}

if (existing?.isSymbolicLink()) {
  const current = resolve(dirname(target), await readlink(target));
  if (await realpath(current).catch(() => current) === source) {
    console.log(`ZipZip is already installed at ${target}`);
    process.exit(0);
  }
}

if (existing && !force) {
  throw new Error(`${target} already exists; use --force only if it is safe to replace`);
}
if (existing) await rm(target, { recursive: true, force: true });
await mkdir(dirname(target), { recursive: true });
await symlink(source, target, "dir");
console.log(`Installed ZipZip: ${target} -> ${source}`);

