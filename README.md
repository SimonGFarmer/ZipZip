# ZipZip

![ZipZip logo](assets/zipzip-logo.svg)

ZipZip is a repository-local Codex skill that turns one creative request into a
gallery of parallel alternatives. Every worker receives the same target and
brief through a different task-agnostic creative lens, making it fast and fun
to explore directions before committing to one.

Every returned artifact appears unchanged in a neutral gallery.

## Requirements

- Codex with access to a configured worker model
- Node.js 18 or newer
- Network access during generation

The runtime uses built-in Node.js and browser APIs, so it is ready directly
after the repository is opened in Codex.

## Use it in Codex

Open this repository as a Codex project. Codex discovers the skill at
`.agents/skills/zipzip/SKILL.md`. Explicitly select or mention ZipZip from the
skills interface, then state the creative request naturally:

```text
$zipzip Make 16 variations of the official logo.
$zipzip Use the poets lens to create a 5:3 SVG containing only the text of a proverb.
```

Depending on the Codex surface, an explicit skill mention may appear as
`$zipzip` or `@ZipZip`. `/zipzip` also works as natural prompt framing for the
skill.

The requested variation count is used directly. Counts up to the size of the
selected lens library take cards in resource order; larger counts reuse the
cards in the same order until every variation has a lens.

To use ZipZip in another project, copy `.agents/skills/zipzip/` into that
project. Copy `zipzip.config.json` too if you want these model, count, and lens
defaults.

## How it works

1. ZipZip resolves an existing target or a requested new artifact.
2. It combines the request, necessary project context, and one creative lens per
   worker.
3. It launches the workers concurrently.
4. It creates a neutral local gallery immediately and progressively reveals
   each artifact as its worker finishes.

Built-in lens libraries cover fictional technical artists, historical poetic
sensibilities, and fictional engineering perspectives. They influence taste and
judgment while preserving the task and its constraints.

Use `--lens archetypes`, `--lens poets`, or `--lens coders` when invoking the
bundled runner directly. Custom task-agnostic lens resources can be supplied
with `--lens-file path/to/lenses.json` or persisted as `generation.lens_file` in
`zipzip.config.json`.

ZipZip defaults to GPT-5.6 Luna with light reasoning and Fast service. Project
settings live in `zipzip.config.json`; selectable models and their capabilities
are read directly from the current Codex model catalog.

## How I collaborated with Codex

Codex was crucial to my creative process at every step. From my first
brain-dump prompt, it acted as a partner in shaping ZipZip into a tool that
could further enhance creative productivity.

The different models available in Codex also demonstrated that exploration
does not always require the maximum reasoning budget. Lighter, faster models
have substantial creative ability and are particularly well suited to
generating many directions quickly.

One key decision was choosing between GPT-5.3 Codex Spark and GPT-5.6 Luna with
light reasoning. I was surprised by how capable GPT-5.6 Luna remained across a
wide variety of tasks while still being fast enough for ZipZip's parallel
exploration workflow.

Codex accelerated my iteration on the implementation, logo, presentation, and
wording while keeping the process collaborative and leaving the final product
and design decisions with me.

## Generated files

Runs are written to `.zipzip/runs/` with the source snapshot, prompts, returned
artifacts, manifest, and gallery. The static gallery refreshes while generation
is active, then becomes a self-contained final result that opens directly from
disk. `.zipzip/` is ignored by Git and can be deleted whenever its local history
is no longer useful. Because prompts and snapshots may contain repository
content, select targets whose contents are safe to send to the chosen model and
keep secrets outside the target context.

## Repository structure

```text
.agents/skills/zipzip/   Complete Codex skill and runtime
assets/zipzip-logo.svg   Official logo and example target
zipzip.config.json       Optional project defaults
```

ZipZip is released under the [MIT License](LICENSE).
