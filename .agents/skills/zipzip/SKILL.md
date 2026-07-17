---
name: zipzip
description: Generate parallel creative variations of code, interfaces, SVGs, writing, or other artifacts using task-agnostic creative lenses, then show every returned result in a gallery. Activation requires the user to explicitly mention ZipZip in the current request.
license: MIT
compatibility: Requires Codex, Node.js 18 or newer, network access, and access to a configured worker model.
---

# ZipZip

ZipZip is a fast creative fan-out. It resolves one target, assembles the best
prompt it can from repository evidence, gives each worker a different creative
perspective, and presents every returned artifact unchanged in a neutral gallery.

## Activation

Start ZipZip when the current request explicitly names `ZipZip`, `$zipzip`,
`@ZipZip`, or `/zipzip`. Route other requests for alternatives, variations,
iterations, or directions through the ordinary request workflow.

## Model and lens selectors

Worker model, reasoning, speed, and lens source are persistent project settings
under `generation` in `zipzip.config.json`.

Before handling a model selector request, run `codex debug models` and parse its
JSON output. Use models whose `visibility` is `list`. Derive model names,
supported reasoning levels, and Fast availability from each returned model's
`slug`, `display_name`, `supported_reasoning_levels`, and `service_tiers`.
Match natural model names against the live slug and display name, making the
live Codex catalog the single source of truth. If discovery is unavailable,
keep the configured selection and report that selection by itself.

When the user invokes the skill with no creative request or arguments, treat it
as the model selector. Report every available model from the live catalog, one
per line, marking the configured model and showing its reasoning and speed in
this format:

```text
[display name]
[selected display name] — selected · light · fast
```

Use `light` as the display name for stored reasoning effort `low`. Display the
other reasoning efforts by their stored names. Display `fast` when
`service_tier` is `priority`; otherwise display `standard`.

When the invocation contains only model-setting intent, update the applicable
fields and show the live model list with the new selection. Accept natural
model names plus reasoning phrases such as `light`, `high thinking`, and `extra
high`, and speed phrases such as `fast`, `priority`, `normal`, and `standard`.
Complete selector-only invocations after reporting the updated selection.

Apply combinations supported by the live catalog. If a requested reasoning
level or speed is unsupported, apply the supported model and settings, leave or
reset the unsupported setting to a valid value, and state the unsupported part
concisely after the selector list.

ZipZip has three task-agnostic lens sources: `archetypes`, `poets`, and
`coders`. When the user invokes `/zipzip lens` by itself, report:

```text
[archetypes] — selected
[poets]
[coders]
```

Mark the value stored at `generation.lens_source`. `/zipzip lens archetypes`,
`/zipzip lens poets`, and `/zipzip lens coders` update that value and report the
lens list. Complete lens-selector-only invocations after reporting the updated
selection. Choose from these three registered sources.

Interpret combined natural-language setting requests in one pass. For example,
`/zipzip use luna light fast and use the archetypes` selects Luna, sets reasoning
to `low`, service tier to `priority`, and lens source to `archetypes`. Report
both the model list and lens list. A command containing settings plus a genuine
creative request applies the settings first and then performs the run.

On creative runs, give each worker one complete lens source card, say `This is
you.`, and then state the task directly.

## Resolve intent

Treat `/zipzip` as flexible natural-language intent.

Resolve the target in this order:

1. A new artifact explicitly requested in the current invocation. The request
   itself is a sufficient source.
2. Explicit file, symbol, region, or current selection.
3. Target named in the conversation.
4. Existing ZipZip target markers.
5. Active or recently modified file and its nearest replaceable symbol.
6. A narrow reversible target inferred from the request.

Ask one question when multiple materially different targets remain. Infer
ordinary creative details. Aesthetic ambiguity is useful variation space.

## Build the worker brief

1. When an existing source target is selected, read it and enough adjacent
   repository context to state its host contract. Keep the canonical target
   unchanged. Treat a newly requested artifact as source-free.
2. Choose target granularity:
   - named symbol or marked region → each output is one complete replacement;
   - complete document or file → each output is one complete file;
   - new artifact → each output is one complete standalone file.
3. Translate the parent fan-out request into one single-artifact assignment for
   every worker. Preserve its creative requirements while expressing the
   deliverable as one distinct finished version. For example, the parent request
   `Make 16 variations of assets/zipzip-logo.svg` becomes the worker assignment
   `Create one distinct version of assets/zipzip-logo.svg`.
4. Assemble each worker prompt in this order:
   - the complete source card for one lens;
   - the sentence `This is you.`;
   - the single-artifact assignment, stated simply and directly;
   - the target, context, exact source when present, and deliverable.
5. Preserve the user's wording and specificity. Add the concrete target,
   context, and output details needed to perform the task. Let the complete lens
   card speak for itself.
6. Keep every worker prompt focused exclusively on its assigned creative task.
7. Pass the original invocation through `--request` for run metadata and the
   singular assignment through `--worker-request` for every child. Run the
   bundled generator from the repository root:

```bash
node .agents/skills/zipzip/scripts/run.mjs \
  --target 'path/to/file.ext#optionalSymbol' \
  --request 'the original ZipZip request' \
  --worker-request 'create one distinct finished version of the target' \
  --context 'concise host context when useful'
```

For a source-free new artifact, provide its output extension:

```bash
node .agents/skills/zipzip/scripts/run.mjs \
  --request 'create 16 polished SVG quote cards' \
  --worker-request 'create one polished SVG quote card' \
  --extension svg \
  --context 'concise artifact context when useful'
```

## Defaults and overrides

- Default count: 16.
- The requested count is authoritative. For counts within the lens resource,
  select the first requested cards in resource order. For larger counts, cycle
  through the cards again in the same order until every worker has a card.
- Default worker model: `gpt-5.6-luna`.
- Default reasoning effort: `low` (`light`).
- Default service tier: `priority` (`fast`).
- The runner reads the current Codex model catalog and validates the selected
  model, reasoning level, and service tier before launching workers.
- Optional CLI overrides: `--count`, `--model`, `--reasoning`,
  `--service-tier`, `--lens`, `--lens-file`, `--worker-request`.
- Optional repository defaults live under `generation` in `zipzip.config.json`.
- `--lens` selects a bundled source: `archetypes`, `poets`, or `coders`.
- `--lens-file` selects a custom resource that follows the bundled `lenses`
  schema. A persistent custom resource path uses `generation.lens_file`.

The bundled lens libraries under `resources/lenses/` are task agnostic. Each
worker receives one complete lens source card followed by the same
single-artifact assignment, source, context, constraints, and deliverable.

## Collection contract

- Workers write their assigned file under `.zipzip/runs/<run>/outputs/`.
- Run all workers simultaneously.
- For each worker, stop waiting when the process exits or its assigned artifact
  is non-empty and unchanged for the runner's stability window. Terminate a
  lingering process as soon as its stable artifact exists.
- Create the gallery before launching workers and publish each returned artifact
  as soon as that worker exits or is terminated under the stable-artifact rule.
- Treat returned artifacts as opaque files and collect them unchanged.
- Collect at most one artifact per worker and preserve it exactly as returned.
- Discard worker stdout and stderr after the process lifecycle completes.
- Include every non-empty returned artifact in the gallery and final count.

Each run retains the target snapshot when one exists, exact assembled prompts,
returned files, and manifest until the user deletes the local run.

## Presentation

The bundled gallery identifies artifacts with neutral variation numbers. Lens
metadata stays in the saved prompts and manifest under `lens_id` and
`lens_resource`.

Each run embeds its current manifest and passive text/HTML preview data in
`index.html`, uses a classic local script, and can be opened directly from disk
without a local HTTP server. While generation is active, the static page
refreshes itself to reveal stabilized artifacts and show placeholders for work
still in progress. The final gallery stops refreshing. Relative image and SVG
artifacts remain beside the page.

The gallery passively previews common artifacts:

- SVG and images as images;
- HTML in sandboxed frames;
- source and text as escaped text;
- unknown formats as file links.

Keep progress updates focused on resolving the target, launching workers,
collecting artifacts, and building the gallery. The final response consists of
the number of returned artifacts and a clickable Markdown link to the gallery's
`index.html`, using its absolute local filesystem path as the link target.
