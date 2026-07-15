import mermaid from "/node_modules/mermaid/dist/mermaid.esm.min.mjs";

const gallery = document.querySelector("#gallery");
mermaid.initialize({ startOnLoad: false, securityLevel: "strict", theme: "dark", flowchart: { htmlLabels: false, useMaxWidth: true } });

try {
  const response = await fetch("./variations/index.json", { cache: "no-store" });
  if (!response.ok) throw new Error("No approved Mermaid concepts yet");
  const { variations } = await response.json();
  document.querySelector("#count").textContent = `${variations.length} approved`;
  const slots = variations.map((variation) => {
    const article = document.createElement("article");
    const label = document.createElement("span");
    const diagram = document.createElement("div");
    label.textContent = variation.name;
    diagram.className = "diagram";
    article.append(label, diagram);
    gallery.append(article);
    return diagram;
  });
  for (let index = 0; index < variations.length; index += 1) {
    const variation = variations[index];
    const source = await fetch(variation.url, { cache: "no-store" }).then((result) => result.text());
    const rendered = await mermaid.render(`flow-gallery-${index}`, source);
    slots[index].innerHTML = rendered.svg;
  }
} catch (error) {
  gallery.textContent = error.message;
}
