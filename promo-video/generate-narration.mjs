import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const model = "gemini-3.1-flash-tts-preview";
const voice = "Kore";
const retryStatuses = new Set([429, 500, 502, 503, 504]);
const prompt = await readFile(join(root, "tts-prompt.txt"), "utf8");

function sleep(ms) { return new Promise((resolve) => setTimeout(resolve, ms)); }

function wavFromPcm(pcm, sampleRate = 24000, channels = 1, bitsPerSample = 16) {
  const header = Buffer.alloc(44);
  const byteRate = sampleRate * channels * bitsPerSample / 8;
  const blockAlign = channels * bitsPerSample / 8;
  header.write("RIFF", 0); header.writeUInt32LE(36 + pcm.length, 4); header.write("WAVE", 8);
  header.write("fmt ", 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20);
  header.writeUInt16LE(channels, 22); header.writeUInt32LE(sampleRate, 24); header.writeUInt32LE(byteRate, 28);
  header.writeUInt16LE(blockAlign, 32); header.writeUInt16LE(bitsPerSample, 34);
  header.write("data", 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

function findAudio(value) {
  if (!value || typeof value !== "object") return null;
  if (value.type === "audio" && typeof value.data === "string") return value;
  if (value.output_audio && typeof value.output_audio.data === "string") return value.output_audio;
  for (const child of Array.isArray(value) ? value : Object.values(value)) {
    const found = findAudio(child);
    if (found) return found;
  }
  return null;
}

const keyResponse = await fetch("http://127.0.0.1:3001/key", { signal: AbortSignal.timeout(10000) });
if (!keyResponse.ok) throw new Error(`Gemini key router returned HTTP ${keyResponse.status}`);
const key = (await keyResponse.json())?.key;
if (typeof key !== "string" || !key) throw new Error("Gemini key router did not return a temporary key");

const requestBody = {
  model,
  input: prompt,
  response_format: { type: "audio" },
  generation_config: { speech_config: [{ voice }] }
};

let response;
for (let attempt = 1; attempt <= 5; attempt += 1) {
  response = await fetch("https://generativelanguage.googleapis.com/v1beta/interactions", {
    method: "POST",
    headers: {
      "x-goog-api-key": key,
      "content-type": "application/json",
      "Api-Revision": "2026-05-20"
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(300000)
  });
  if (response.ok) break;
  if (!retryStatuses.has(response.status) || attempt === 5) {
    throw new Error(`Gemini Interactions TTS failed with HTTP ${response.status}`);
  }
  const retryAfter = Number(response.headers.get("retry-after"));
  const delay = Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 2000 * (2 ** (attempt - 1));
  console.warn(`Gemini TTS transient HTTP ${response.status}; retrying attempt ${attempt + 1} after ${delay}ms`);
  await sleep(delay);
}

const result = await response.json();
const audio = findAudio(result);
if (!audio) throw new Error("Gemini Interactions completed without an audio block");
const pcm = Buffer.from(audio.data, "base64");
if (pcm.length === 0) throw new Error("Gemini Interactions returned an empty audio block");
const sampleRate = Number(audio.sample_rate || audio.sampleRate || 24000);
const channels = Number(audio.channels || 1);
await writeFile(join(root, "narration.wav"), wavFromPcm(pcm, sampleRate, channels));
console.log(`Generated narration.wav with ${model}, ${voice}, ${sampleRate} Hz mono PCM`);
