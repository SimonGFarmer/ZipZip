const gallery = document.querySelector("#gallery");

(async () => {
try {
  const embeddedManifest = document.querySelector("#zipzip-manifest")?.textContent.trim();
  const manifest = embeddedManifest && embeddedManifest !== "__ZIPZIP_MANIFEST__"
    ? JSON.parse(embeddedManifest)
    : await fetch("./manifest.json", { cache: "no-store" }).then((response) => response.json());
  document.querySelector("h1").textContent = manifest.request || "ZipZip generation";
  const lens = manifest.generation.lens_source || "unspecified";
  const duration = Number.isFinite(manifest.generation.duration_ms)
    ? ` · ${(manifest.generation.duration_ms / 1000).toFixed(1)}s`
    : "";
  const reasoning = manifest.generation.reasoning_effort === "low"
    ? "light"
    : manifest.generation.reasoning_effort;
  const speed = manifest.generation.service_tier === "priority" ? "fast" : "standard";
  document.querySelector("#meta").textContent = `${manifest.outputs.length} results · ${manifest.generation.model} · ${reasoning} · ${speed} · ${lens}${duration}`;

  for (const output of manifest.outputs) {
    const article = document.createElement("article");
    const label = document.createElement("span");
    label.textContent = `Variation ${output.id}`;
    article.append(label);

    if (output.kind === "image") {
      const image = document.createElement("img");
      image.src = output.file;
      image.alt = `Variation ${output.id}`;
      article.append(image);
    } else if (output.kind === "html") {
      const frame = document.createElement("iframe");
      if (output.embedded_html) frame.srcdoc = output.embedded_html;
      else frame.src = output.file;
      frame.title = `Variation ${output.id}`;
      frame.setAttribute("sandbox", "allow-scripts");
      article.append(frame);
    } else if (output.kind === "text") {
      const source = document.createElement("pre");
      if (output.embedded_text) source.textContent = output.embedded_text;
      else fetch(output.file, { cache: "no-store" })
          .then((result) => result.text())
          .then((text) => { source.textContent = text; })
          .catch(() => {});
      article.append(source);
    } else {
      const link = document.createElement("a");
      link.href = output.file;
      link.textContent = "Open artifact";
      article.append(link);
    }
    gallery.append(article);
  }

} catch {}
})();
