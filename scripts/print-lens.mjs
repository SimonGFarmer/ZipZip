import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const resourcePath = join(
  root,
  "resources",
  "creative-lenses",
  "mbti-technical-artists.json"
);

const requestedCode = (process.argv[2] || "").trim().toUpperCase();
const resource = JSON.parse(await readFile(resourcePath, "utf8"));
const availableCodes = resource.lenses.map((lens) => lens.code);

if (!requestedCode) {
  console.error(`Usage: npm run lens -- <${availableCodes.join("|")}>`);
  process.exitCode = 1;
} else {
  const lens = resource.lenses.find((candidate) => candidate.code === requestedCode);

  if (!lens) {
    console.error(`Unknown lens "${requestedCode}". Available: ${availableCodes.join(", ")}`);
    process.exitCode = 1;
  } else {
    console.log([
      resource.prompt_integration.prefix,
      "",
      `${lens.code} — ${lens.archetype} — ${lens.artist_name}`,
      lens.prompt_fragment
    ].join("\n"));
  }
}
