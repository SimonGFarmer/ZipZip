# ZipZip — OpenAI Build Week Submission Draft

## Submission details

- **Category:** Developer Tools
- **Submission deadline:** July 21, 2026 at 5:00 PM Pacific
- **Public repository URL:** `<PUBLIC_REPOSITORY_URL>`
- **Static demo URL:** `<STATIC_DEMO_URL>`
- **Public YouTube URL:** `<PUBLIC_YOUTUBE_URL>`
- **`/feedback` Session ID:** `<FEEDBACK_SESSION_ID>`
- **Submitter type:** `<SUBMITTER_TYPE>`
- **Country:** `<COUNTRY>`

## Concise description

ZipZip is a generation-only Codex skill that turns one narrow,
repository-grounded mutation target into parallel creative variations and shows
every returned artifact in a blind, neutrally numbered gallery. It expands the
search space before a developer chooses a direction, without scoring, ranking,
repairing, retrying, or curating candidates.

## Problem and audience

Creative coding workflows tend to converge on the first acceptable answer.
Designers, creative developers, prototypers, and tool builders may ask for more
variations, but sequential prompting often anchors later results to the first.
ZipZip gives those users an explicit breadth pass around one reversible target
while preserving the surrounding repository contract.

## Workflow

1. Resolve one target from a named file, symbol, region, selection, marker, or
   narrow repository inference.
2. Read the exact target and enough adjacent source to describe the host contract.
3. Assemble one direct creative brief from the user's natural-language request.
4. Launch parallel Codex Spark workers with identical target, context,
   constraints, and deliverable plus distinct task-agnostic perspectives.
5. Preserve the target snapshot, exact prompts, manifest, and every returned file.
6. Present returned artifacts with neutral candidate numbers in a blind gallery.

## Demonstrated impact

The committed judge package exposes 31 real returned artifacts across five runs:
sixteen GLSL `tileEffect` replacements, four complete account-card documents,
three complete metric-story SVGs, four complete launch emails, and four
JavaScript maze-policy function replacements. The smaller runs demonstrate that
one installed skill and one collection contract work across UI, data
visualization, communication design, shaders, and ordinary source code. The
package makes no claim that a candidate was evaluated or selected.

## How Codex accelerated development

Codex was the environment for building and refining the repository: shaping the
generation-only contract, implementing the portable skill and blind gallery,
constructing compact scenario harnesses, running repository-grounded candidate
fan-out, packaging preserved runs for static review, and producing the
reproducible narration/video pipeline. The most important design decisions were
to keep mutation targets narrow, preserve all returned artifacts, separate
generation from judgment, keep specialist identities out of the presentation,
and make exact prompts and target snapshots inspectable.

## Honest GPT-5.6 and Spark usage

GPT-5.6 was used through Codex throughout this repository and the development
session that produced the Build Week package. The fast candidate-generation
fan-out uses ZipZip's separately configured `gpt-5.3-codex-spark` workers. GPT-5.6
and Codex Spark are distinct models with distinct roles; the submission does not
represent Spark as GPT-5.6.

## Installation

Requirements are Codex CLI, Node.js 18 or newer, and macOS, Linux, or Windows
through WSL. Native Windows symlink installation may require Developer Mode or
an elevated shell.

```bash
git clone <PUBLIC_REPOSITORY_URL>
cd ZipZip
npm install
npm run zipzip:install
```

The installer links the canonical repository skill into
`~/.agents/skills/zipzip`.

## Judge testing

```bash
# Verify the nonvisual base contract
node scenario-lab/procedural-maze-policy/harness.mjs

# Launch the complete static showcase
npm run judge-demo
# Open http://127.0.0.1:4174/
```

Open the primary tileEffect gallery and all four scenario galleries. Each
committed run includes its manifest, target snapshot, context, exact assembled
prompts, and every returned artifact. To exercise the installed skill in another
repository, use:

```text
/zipzip <target file or symbol> — <natural-language creative brief> --count 4
```

## Prepared static deployment

The `judge-demo/` directory is a no-build static bundle. It has not been deployed.
One exact later deployment path is Cloudflare Pages Direct Upload:

```bash
npx wrangler@latest login
npx wrangler@latest pages project create zipzip-judge-demo
npx wrangler@latest pages deploy ./judge-demo --project-name=zipzip-judge-demo --branch=main
```

Use the actual URL returned by Wrangler for `<STATIC_DEMO_URL>`.

## External actions still required

- Publish this repository publicly, or share a private repository with
  `testing@devpost.com` and `build-week-event@openai.com`.
- Deploy the prepared `judge-demo/` bundle and replace `<STATIC_DEMO_URL>`.
- Upload `promo-video/zipzip-build-week.mp4` publicly to YouTube and replace
  `<PUBLIC_YOUTUBE_URL>`.
- Run `/feedback` from the session containing the majority of the core work and
  replace `<FEEDBACK_SESSION_ID>` with that Session ID.
- Fill `<SUBMITTER_TYPE>` and `<COUNTRY>`.
