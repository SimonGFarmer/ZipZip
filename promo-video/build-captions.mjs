import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const transcript = (await readFile(join(root, "transcript.txt"), "utf8")).trim();
const wav = await readFile(join(root, "narration.wav"));
const sampleRate = wav.readUInt32LE(24);
const byteRate = wav.readUInt32LE(28);
const dataBytes = wav.readUInt32LE(40);
const duration = dataBytes / byteRate;

const protectedTranscript = transcript.replace(/(\d)\.(\d)/g, "$1<DECIMAL>$2");
const sentences = protectedTranscript.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+|[^.!?]+$/g)
  ?.map((text) => text.trim().replaceAll("<DECIMAL>", ".")) || [];
const cues = [];
for (const sentence of sentences) {
  const words = sentence.split(/\s+/);
  let current = [];
  for (const word of words) {
    if (current.length && `${current.join(" ")} ${word}`.length > 74) {
      cues.push(current.join(" "));
      current = [];
    }
    current.push(word);
  }
  if (current.length) cues.push(current.join(" "));
}
const weights = cues.map((cue) => cue.split(/\s+/).length + (/[.!?]$/.test(cue) ? 2.2 : 0));
const totalWeight = weights.reduce((sum, weight) => sum + weight, 0);

function stamp(seconds) {
  const value = Math.max(0, seconds);
  const hours = Math.floor(value / 3600);
  const minutes = Math.floor((value % 3600) / 60);
  const wholeSeconds = Math.floor(value % 60);
  const milliseconds = Math.round((value - Math.floor(value)) * 1000);
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(wholeSeconds).padStart(2, "0")}.${String(milliseconds).padStart(3, "0")}`;
}

let cursor = 0;
const lines = ["WEBVTT", ""];
for (let index = 0; index < cues.length; index += 1) {
  const next = index === cues.length - 1 ? duration : cursor + duration * weights[index] / totalWeight;
  lines.push(String(index + 1), `${stamp(cursor)} --> ${stamp(next)}`, cues[index], "");
  cursor = next;
}
await writeFile(join(root, "captions.vtt"), `${lines.join("\n")}\n`);
console.log(`Built ${cues.length} transcript-exact caption cues across ${duration.toFixed(3)} seconds`);
