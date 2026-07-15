import mermaid from "/node_modules/mermaid/dist/mermaid.esm.min.mjs";

const output = document.querySelector("#evaluation-result");
mermaid.initialize({
  startOnLoad: false,
  securityLevel: "strict",
  theme: "dark",
  flowchart: { htmlLabels: false, useMaxWidth: true }
});

const check = (id, passed, detail = null) => ({ id, passed, detail });

async function evaluate(entry, index) {
  const checks = [];
  try {
    const response = await fetch(entry.url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load candidate (${response.status})`);
    const source = (await response.text()).trim();
    const safe = source.length <= 30_000
      && /^(?:%%\{[\s\S]*?\}%%\s*)?(?:flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b/i.test(source)
      && !/\bclick\s+|javascript:|https?:\/\/|<script|<iframe|<foreignObject/i.test(source);
    checks.push(check("document-contract", safe));
    if (!safe) throw new Error("Candidate must be one safe flowchart with no links or executable content");

    await mermaid.parse(source);
    checks.push(check("mermaid-parse", true));

    const concept = /zipzip/i.test(source) && /(?:-->|---|==>)/.test(source);
    checks.push(check("concept-invariants", concept));
    if (!concept) throw new Error("Diagram must name ZipZip and express at least one relationship");

    const rendered = await mermaid.render(`zipzip-flow-${index}`, source);
    const container = document.createElement("div");
    container.innerHTML = rendered.svg;
    const svg = container.querySelector("svg");
    const visible = Boolean(svg && svg.querySelectorAll("g.node, g.cluster, path.flowchart-link").length >= 2);
    checks.push(check("browser-render", visible));
    if (!visible) throw new Error("Mermaid produced no visible flow diagram");
    return { id: entry.id, passed: true, checks, error: null };
  } catch (error) {
    return { id: entry.id, passed: false, checks, error: error instanceof Error ? error.message : String(error) };
  }
}

try {
  const entries = JSON.parse(new URLSearchParams(location.search).get("files") || "[]");
  const results = [];
  for (let index = 0; index < entries.length; index += 1) {
    results.push(await evaluate(entries[index], index));
  }
  output.textContent = JSON.stringify(results);
  document.body.dataset.complete = "true";
} catch (error) {
  output.textContent = JSON.stringify([{ id: "evaluator", passed: false, checks: [], error: error.message }]);
  document.body.dataset.complete = "true";
}
