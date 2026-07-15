# ZipZip

![ZipZip logo](assets/zipzip-logo.svg)

ZipZip is a portable Codex skill for fast creative fan-out. It resolves one
target, builds a repository-grounded prompt, augments that prompt with sixteen
task-agnostic specialist perspectives, launches the workers simultaneously, and
shows every returned artifact in a blind gallery.

There is no evaluator, ranking, approval, quarantine, retry, repair, or failure
reporting in the default workflow.

## Why it exists

Creative coding often converges on the first acceptable result. ZipZip inserts a
deliberate breadth pass before selection: one narrow mutation target becomes
many independently authored directions, while the host contract remains visible
in every worker prompt. Returned artifacts are numbered neutrally and are not
scored, ranked, repaired, or curated.

## Requirements and supported platforms

- Codex CLI with an authenticated model configuration.
- Node.js 18 or newer.
- macOS, Linux, or Windows through WSL.
- Native Windows can run the Node scripts, but creating the installation symlink
  may require Developer Mode or an elevated shell.

The gallery needs a modern browser. WebGL2 is required only for live `tileEffect`
shader previews; HTML, SVG, image, source, and text galleries do not require it.

## Skill layout

The canonical skill bundle lives at [`.agents/skills/zipzip/`](.agents/skills/zipzip/):

```text
.agents/skills/zipzip/
├── SKILL.md
├── agents/openai.yaml
├── scripts/
├── resources/specialists.json
└── assets/
```

Install the repository copy for use across projects:

```bash
npm install
npm run zipzip:install
```

This creates `~/.agents/skills/zipzip` as a symlink to the canonical folder.

From a clean checkout:

```bash
git clone <PUBLIC_REPOSITORY_URL>
cd ZipZip
npm install
npm run zipzip:install
```

## Run directly

Codex normally invokes the runner through the skill. It can also be exercised
directly from a repository root:

```bash
node .agents/skills/zipzip/scripts/run.mjs \
  --target 'path/to/file.ext#optionalSymbol' \
  --request 'make sixteen distinct variations'
```

Optional flags include `--context`, `--context-file`, `--count`, `--model`,
`--reasoning`, `--specialists`, and `--extension`.

Runs are retained under `.zipzip/runs/<timestamp>-<slug>/` with the target
snapshot, exact prompts, returned outputs, manifest, and gallery. The runner
starts a small local server and prints the exact gallery URL.

The gallery passively detects `tileEffect` GLSL runs and renders returned
functions through the saved fragment-shader harness using one shared WebGL2
context. This is presentation only: candidates are not approved, rejected,
filtered, repaired, or retried.

## Natural-language examples

Codex treats `/zipzip` as intent rather than a rigid command grammar. These are
the exact scenario requests in this repository:

```text
/zipzip scenario-lab/interface-card/index.html — Create fresh, distinctive visual and interaction directions for this complete responsive account card while retaining every piece of content, the semantic accessibility contract, and clear hover, focus, active, and disabled states. Return complete self-contained HTML documents. --count 4

/zipzip scenario-lab/metric-story/metric-story.svg — Reinterpret the composition, visual hierarchy, and data-story direction of this complete SVG panel using only inline vectors and typography. Preserve every label, the July 8–14 period, and the exact values 128 builds, 96.8% successful, 2m 14s median build, and 42 deployments. Return complete SVG documents. --count 4

/zipzip scenario-lab/launch-email/index.html — Create distinctive visual and editorial treatments for this complete self-contained launch email. Preserve all factual copy, the July 18 date, existing-project and pricing assurances, and the Explore Relay 2.0 call-to-action with its exact URL. Use no remote assets, external fonts, trademarks, or copyrighted imagery. Return complete HTML documents. --count 4

/zipzip scenario-lab/procedural-maze-policy/policy.js#chooseMove — Explore meaningfully different procedural maze movement strategies. Preserve the pure chooseMove(position, grid, history) signature, return exactly an integer { dx, dy } orthogonal step or { dx: 0, dy: 0 } when sealed, stay on open cells, and never mutate inputs. Return one complete function replacement. --count 4
```

## Scenario lab and sample data

- `scenario-lab/interface-card/`: one complete responsive product/account card.
- `scenario-lab/metric-story/`: inline SVG sample data for July 8–14: 128
  builds, 96.8% successful, 2m 14s median build, and 42 deployments.
- `scenario-lab/launch-email/`: a factual July 18 Relay 2.0 announcement with a
  fixed call-to-action.
- `scenario-lab/procedural-maze-policy/`: zero/open and one/blocked grid fixtures
  around a pure `chooseMove(position, grid, history)` function.

Each scenario README identifies the mutation target, stable contract, artifact
type, exact request, and base-fixture launch path.

## Judge demo

The static showcase includes a real 16-candidate `tileEffect` run and all
returned artifacts from the four smaller scenario runs. Its run bundles contain
the target snapshot, context, exact base and worker prompts, manifest, gallery,
and outputs; it has no runtime dependency on ignored `.zipzip` files.

```bash
npm run judge-demo
# http://127.0.0.1:4174/
```

No build step is required. For later Cloudflare Pages Direct Upload, authenticate,
create the project once, and deploy the prepared directory:

```bash
npx wrangler@latest login
npx wrangler@latest pages project create zipzip-judge-demo
npx wrangler@latest pages deploy ./judge-demo --project-name=zipzip-judge-demo --branch=main
```

Record the URL printed by Wrangler rather than predicting it. This repository
does not claim the demo has been deployed.

## Promotional video

The deterministic timeline embeds the committed real galleries and captured run
output. Narration uses only `gemini-3.1-flash-tts-preview` through the official
Gemini Interactions API with the Kore voice. The renderer drives headless
Chromium and pipes frames into the installed `imageio_ffmpeg` FFmpeg binary.

```bash
npm run promo:narration
npm run promo:captions
npm run promo:render
```

The final MP4, transcript, prompt, captions, narration, render scripts, and
manifest live under `promo-video/`.

## Judge test checklist

1. Run `npm install` and `npm run zipzip:install` from a clean checkout.
2. Run `node scenario-lab/procedural-maze-policy/harness.mjs`.
3. Run `npm run judge-demo` and open `http://127.0.0.1:4174/`.
4. Open each gallery and inspect its manifest, target snapshot, prompts, and all
   neutrally numbered returned artifacts.
5. In another small repository, issue one of the natural-language `/zipzip`
   requests above with an appropriate local target.

## Codex and model roles

This repository and its core workflow were built and refined through Codex using
GPT-5.6. GPT-5.6 was also used to create the Build Week scenarios, static judge
package, documentation, and reproducible promo-video pipeline in this development
session. ZipZip's parallel candidate workers use the configured
`gpt-5.6-luna` model with low reasoning and the `priority` (Fast) service tier.
The historical Build Week manifests remain unchanged and record the model used
for those earlier runs.

See [`SUBMISSION.md`](SUBMISSION.md) for the Developer Tools submission draft and
the explicit public handoff placeholders.

## Legacy experiments

The root shader harness, `logo-lab/`, `flow-lab/`, and `promo-lab/` preserve the
earlier evaluator-based experiments. Their npm commands remain available for
comparison, but they are not part of the default ZipZip skill lifecycle.
