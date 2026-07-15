# ZipZip promo video

This package deterministically renders the 112-second OpenAI Build Week promo
from real committed ZipZip run artifacts.

## Reproduce

From the repository root:

```bash
npm run promo:narration
npm run promo:captions
npm run promo:render
```

`generate-narration.mjs` obtains a temporary key in memory from
`http://127.0.0.1:3001/key`, calls the official Gemini Interactions `v1beta`
endpoint with only `gemini-3.1-flash-tts-preview` and the Kore voice, and writes
24 kHz mono PCM as `narration.wav`. It retries only transient
429/500/502/503/504 responses with sequential exponential backoff. The key is
never logged or persisted.

If the existing key router is stopped, start it without changing that project:

```bash
docker compose -f /home/simon/projects/mentat/compose.yml up -d gemini-api
```

`build-captions.mjs` derives transcript-exact WebVTT cues from the final WAV
duration. `render-video.mjs` serves the repository locally, drives one headless
Chromium page through CDP, calls `window.renderAt(seconds)` for deterministic
timeline state, and streams PNG frames into the installed `imageio_ffmpeg`
binary. FFmpeg encodes H.264 video, AAC audio, and a selectable `mov_text`
caption track at 1920×1080, 30 fps, `yuv420p`, with `+faststart`.

The renderer uses the committed galleries under `../judge-demo/runs/`; it does
not depend on `.zipzip` server state. `manifest.json` records source run IDs,
models, media properties, paths, and SHA-256 hashes without credentials.
