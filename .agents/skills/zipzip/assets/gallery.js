const gallery = document.querySelector("#gallery");

(async () => {
try {
  const embeddedManifest = document.querySelector("#zipzip-manifest")?.textContent.trim();
  const manifest = embeddedManifest && embeddedManifest !== "__ZIPZIP_MANIFEST__"
    ? JSON.parse(embeddedManifest)
    : await fetch("./manifest.json", { cache: "no-store" }).then((response) => response.json());
  document.querySelector("h1").textContent = manifest.request || "ZipZip generation";
  const generation = manifest.generation || {};
  const status = generation.status || "complete";
  const requestedCount = Math.max(
    Number(generation.requested_count) || 0,
    manifest.outputs.length
  );
  const lens = generation.lens_source || "unspecified";
  const duration = Number.isFinite(generation.duration_ms)
    ? `${(generation.duration_ms / 1000).toFixed(1)}s`
    : "";
  const reasoning = generation.reasoning_effort === "low"
    ? "light"
    : generation.reasoning_effort;
  const speed = generation.service_tier === "priority" ? "fast" : "standard";
  const progress = status === "running"
    ? `${manifest.outputs.length} of ${requestedCount} ready · generating`
    : `${manifest.outputs.length} result${manifest.outputs.length === 1 ? "" : "s"}`;
  const timing = duration ? ` · ${duration}${status === "running" ? " elapsed" : ""}` : "";
  document.querySelector("#meta").textContent = `${progress} · ${generation.model} · ${reasoning} · ${speed} · ${lens}${timing}`;

  const outputById = new Map(manifest.outputs.map((output) => [output.id, output]));
  const idWidth = Math.max(
    2,
    Number(generation.id_width) || String(requestedCount).length
  );
  for (let index = 1; index <= requestedCount; index += 1) {
    const id = String(index).padStart(idWidth, "0");
    const output = outputById.get(id);
    const article = document.createElement("article");
    article.className = output ? "ready" : status === "running" ? "pending" : "missing";
    const label = document.createElement("span");
    label.textContent = `Variation ${id}`;
    article.append(label);

    if (!output) {
      const placeholder = document.createElement("div");
      placeholder.className = "placeholder";
      placeholder.textContent = status === "running" ? "Generating…" : "No artifact returned";
      article.append(placeholder);
    } else if (output.kind === "image") {
      const image = document.createElement("img");
      image.src = output.file;
      image.alt = `Variation ${id}`;
      article.append(image);
    } else if (output.kind === "html") {
      const frame = document.createElement("iframe");
      if (output.embedded_html) frame.srcdoc = output.embedded_html;
      else frame.src = output.file;
      frame.title = `Variation ${id}`;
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

  if (status === "running") {
    const scrollKey = `zipzip-scroll-${manifest.run_id}`;
    try {
      const savedScroll = Number(sessionStorage.getItem(scrollKey));
      if (Number.isFinite(savedScroll)) requestAnimationFrame(() => window.scrollTo(0, savedScroll));
    } catch {}
    setTimeout(() => {
      try {
        sessionStorage.setItem(scrollKey, String(window.scrollY));
      } catch {}
      window.location.reload();
    }, 2000);
  }
} catch {}
})();
