---
name: zipzip
description: Generate parallel creative variations of one selected or inferred target, augmented by task-agnostic specialist perspectives, and show every returned artifact in a blind gallery.
---

# ZipZip

ZipZip is a fast creative fan-out. It resolves one target, assembles the best
prompt it can from repository evidence, gives each worker a different specialist
perspective, and collects whatever files return. It does not evaluate, approve,
rank, repair, retry, or diagnose candidates.

## Model and lens selectors

Worker model, reasoning, speed, and lens source are persistent project settings
under `generation` in `zipzip.config.json`. Model capabilities and aliases live
in `resources/models.json`. Read both files before handling a selector request.

When the user invokes the skill with no creative request or arguments, treat it
as the model selector. Report only the available models, marking the configured
model and showing its reasoning and speed:

```text
[5.6 sol]
[5.6 terra]
[5.6 luna] — selected · light · fast
[5.3 codex spark]
```

Use `light` as the display name for stored reasoning effort `low`. Display the
other reasoning efforts by their stored names. Display `fast` when
`service_tier` is `priority`; otherwise display `standard`.

When the invocation contains only model-setting intent, update the applicable
fields and show the model list with the new selection. Accept natural aliases
from `resources/models.json`, reasoning phrases such as `light`, `high
thinking`, and `extra high`, and speed phrases such as `fast`, `priority`,
`normal`, and `standard`. Do not start a generation run for selector-only
invocations.

Only apply supported combinations. GPT-5.6 Sol, Terra, and Luna support Fast.
GPT-5.3 Codex Spark does not. If a requested reasoning level or speed is not
supported by the selected model, apply the supported model and settings, leave
or reset the unsupported setting to a valid value, and state the unsupported
part concisely after the selector list.

ZipZip has three task-agnostic lens sources: `archetypes`, `poets`, and
`coders`. When the
user invokes `/zipzip lens` with no other lens choice, report only:

```text
[archetypes] — selected
[poets]
[coders]
```

Mark the value stored at `generation.lens_source`. `/zipzip lens archetypes`,
`/zipzip lens poets`, and `/zipzip lens coders` update that value and report the
lens list. Do not start generation for a lens-selector-only invocation. Do not
invent sources.

Interpret combined natural-language setting requests in one pass. For example,
`/zipzip use 5.3 spark fast high thinking and use the archetypes` selects Spark,
sets reasoning to `high`, selects `archetypes`, and uses standard speed because
Spark does not support Fast. Report both the model list and lens list, followed
by the concise Fast incompatibility note. A command containing settings plus a
genuine creative request applies the settings first and then performs the run.

On creative runs, use the selected lens source as the available
literary/aesthetic lens pool while preserving the target, task, constraints,
blind presentation, and collection contract.

## Resolve intent

Treat `/zipzip` as natural-language intent, not a rigid command grammar.

Resolve the target in this order:

1. Explicit file, symbol, region, or current selection.
2. Target named in the conversation.
3. Existing ZipZip target markers.
4. Active or recently modified file and its nearest replaceable symbol.
5. A narrow reversible target inferred from the request.

Ask one question only when multiple materially different targets remain. Infer
ordinary creative details. Aesthetic ambiguity is useful variation space.

## Prepare the run

1. Read the exact target and enough adjacent repository context to explain its
   host contract. Do not edit the target.
2. Choose target granularity:
   - named symbol or marked region → each output is one complete replacement;
   - complete document or file → each output is one complete file.
3. Express the user's request as a direct positive creative brief.
4. Run the bundled generator from the repository root:

```bash
node .agents/skills/zipzip/scripts/run.mjs \
  --target 'path/to/file.ext#optionalSymbol' \
  --request 'the user request' \
  --context 'concise host context when useful'
```

The installed global skill may instead be invoked through its absolute
`~/.agents/skills/zipzip/scripts/run.mjs` path.

## Defaults and overrides

- Default count: 16, capped by the available specialist resource.
- Default worker model: `gpt-5.6-luna`.
- Default reasoning effort: `low` (`light`).
- Default service tier: `priority` (`fast`).
- Optional CLI overrides: `--count`, `--model`, `--reasoning`,
  `--service-tier`, `--specialists`.
- Optional repository defaults live under `generation` in `zipzip.config.json`.

The bundled `resources/specialists.json` is task agnostic. Each worker receives
the same target, context, constraints, and deliverable plus one specialist
perspective. Never describe the multi-candidate experiment inside a worker
prompt.

## Collection contract

- Workers write only their assigned file under `.zipzip/runs/<run>/outputs/`.
- Run all workers simultaneously.
- For each worker, stop waiting when the process exits or its assigned artifact
  is non-empty and unchanged for the runner's stability window. Terminate a
  lingering process after its stable artifact exists, without reading it.
- Collect files only after every worker has exited or been terminated under the
  stable-artifact rule.
- Do not parse, compile, render-test, inspect, score, label, or filter outputs.
- Do not retry or repair missing or malformed results.
- Do not retain worker stdout or stderr.
- Silently omit missing outputs from the gallery and final count.

Each run retains the target snapshot, exact assembled prompts, returned files,
and manifest indefinitely. Prior runs are never removed automatically.

## Presentation

The bundled gallery is blind: it displays neutral candidate numbers and never
reveals specialist identities. Specialist metadata remains available in the
saved prompts and manifest.

Each run embeds its manifest and passive text/HTML preview data in `index.html`,
uses a classic local script, and can be opened directly from disk without a
local HTTP server. Relative image and SVG artifacts remain beside the page.

The gallery passively previews common artifacts:

- SVG and images as images;
- HTML in sandboxed frames;
- `tileEffect` GLSL replacements through the saved fragment harness using one
  shared WebGL2 preview context;
- source and text as escaped text;
- unknown formats as file links.

Return only the number of artifacts that exist and the exact gallery URL. Do
not report failures, missing-worker counts, approval language, or quality claims.
