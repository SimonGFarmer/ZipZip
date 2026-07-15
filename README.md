# ZipZip

![ZipZip logo](assets/zipzip-logo.svg)

ZipZip is a repository-local Codex skill that turns one creative request into a
gallery of parallel alternatives. Every worker receives the same target and
brief through a different task-agnostic creative lens, making it fast and fun
to explore directions before committing to one.

ZipZip is generation-only. It does not rank, evaluate, repair, retry, or hide a
returned result.

## Requirements

- Codex with access to a configured worker model
- Node.js 18 or newer
- Network access during generation

There are no package dependencies, build steps, databases, or hosted services.

## Use it in Codex

Open this repository as a Codex project. Codex discovers the skill at
`.agents/skills/zipzip/SKILL.md`. Select or mention ZipZip from the skills
interface, then state the creative request naturally:

```text
$zipzip Make 16 variations of the official logo.
$zipzip Use the poets lens to create a 5:3 SVG containing only the text of a proverb.
$zipzip Create four alternatives for the selected interface component.
```

Depending on the Codex surface, an explicit skill mention may appear as
`$zipzip` or `@ZipZip`. `/zipzip` can still be used as natural prompt framing,
but ZipZip is a skill rather than an installed CLI or registered slash command.

To use ZipZip in another project, copy `.agents/skills/zipzip/` into that
project. Copy `zipzip.config.json` too if you want these model, count, and lens
defaults.

## How it works

1. ZipZip resolves an existing target or a requested new artifact.
2. It combines the request, necessary project context, and one creative lens per
   worker.
3. It launches the workers concurrently.
4. It collects every returned artifact in a neutral local gallery.

Built-in lens libraries cover fictional technical artists, historical poetic
sensibilities, and fictional engineering specialists. They influence taste and
judgment without changing the task.

Project defaults live in `zipzip.config.json`; supported model aliases and
capabilities live in `.agents/skills/zipzip/resources/models.json`.

## Generated files

Runs are written to `.zipzip/runs/` with the source snapshot, prompts, returned
artifacts, manifest, and gallery. `.zipzip/` is ignored by Git and can be
deleted whenever its local history is no longer useful. Because prompts and
snapshots may contain repository content, do not target secrets or files you
are unwilling to send to the selected model.

## Repository structure

```text
.agents/skills/zipzip/   Complete Codex skill and runtime
assets/zipzip-logo.svg   Official logo and example target
zipzip.config.json       Optional project defaults
```

ZipZip is released under the [MIT License](LICENSE).
