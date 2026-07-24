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
    : status === "failed"
      ? `Generation failed · ${manifest.outputs.length} results`
      : `${manifest.outputs.length} result${manifest.outputs.length === 1 ? "" : "s"}`;
  const timing = duration ? ` · ${duration}${status === "running" ? " elapsed" : ""}` : "";
  document.querySelector("#meta").textContent = `${progress} · ${generation.model} · ${reasoning} · ${speed} · ${lens}${timing}`;

  const outputById = new Map(manifest.outputs.map((output) => [output.id, output]));
  const failureById = new Map((manifest.failures || []).map((failure) => [failure.id, failure]));
  const backdrop = document.querySelector("#overlay-backdrop");
  const promptOverlay = document.querySelector("#prompt-overlay");
  const promptTitle = document.querySelector("#prompt-title");
  const provenance = document.querySelector("#provenance");
  const originalRequest = document.querySelector("#original-request");
  const dispatchedPrompt = document.querySelector("#dispatched-prompt");
  const copyStatus = document.querySelector("#copy-status");
  const expandedKey = `zipzip-expanded-${manifest.run_id}`;
  const promptKey = `zipzip-prompt-${manifest.run_id}`;
  let expandedArticle = null;
  let expandedTrigger = null;
  let promptTrigger = null;
  let activeOutput = null;

  function setBackdrop(visible) {
    backdrop.hidden = !visible;
    document.body.classList.toggle("overlay-open", visible);
  }

  function closeExpanded(options = {}) {
    if (!expandedArticle) {
      if (!options.keepStored) {
        try { sessionStorage.removeItem(expandedKey); } catch {}
      }
      return;
    }
    expandedArticle.classList.remove("expanded");
    expandedArticle.removeAttribute("role");
    expandedArticle.removeAttribute("aria-modal");
    expandedArticle.querySelectorAll(".expand-button").forEach((button) => {
      button.textContent = "Expand";
      button.setAttribute("aria-expanded", "false");
    });
    gallery.querySelectorAll("article[aria-hidden='true']").forEach((article) => article.removeAttribute("aria-hidden"));
    const returnFocus = expandedTrigger;
    expandedArticle = null;
    expandedTrigger = null;
    if (!options.keepStored) {
      try { sessionStorage.removeItem(expandedKey); } catch {}
    }
    if (promptOverlay.hidden) setBackdrop(false);
    if (options.restoreFocus !== false) returnFocus?.focus();
  }

  function openExpanded(article, trigger, options = {}) {
    closePrompt({ restoreFocus: false });
    if (expandedArticle === article) {
      closeExpanded();
      return;
    }
    closeExpanded({ restoreFocus: false });
    expandedArticle = article;
    expandedTrigger = trigger;
    article.classList.add("expanded");
    article.setAttribute("role", "dialog");
    article.setAttribute("aria-modal", "true");
    gallery.querySelectorAll("article").forEach((candidate) => {
      if (candidate !== article) candidate.setAttribute("aria-hidden", "true");
    });
    trigger.textContent = "Close";
    trigger.setAttribute("aria-expanded", "true");
    setBackdrop(true);
    try { sessionStorage.setItem(expandedKey, article.dataset.outputId); } catch {}
    if (options.focus !== false) trigger.focus();
  }

  function provenanceEntries(output) {
    const target = manifest.target || {};
    return [
      ["Run", manifest.run_id],
      ["Variation", output.id],
      ["Lens", output.lens_id || "Unspecified"],
      ["Lens resource", generation.lens_resource || generation.lens_source || "Unspecified"],
      ["Model", generation.model || "Unspecified"],
      ["Reasoning", reasoning || "Unspecified"],
      ["Speed", speed],
      ["Created", manifest.created_at || "Unspecified"],
      ["Target", target.source || "New standalone artifact"],
      ["Target symbol", target.symbol || "Full target"],
      ["Prompt file", output.prompt_file || "Not recorded"],
      ["Prompt SHA-256", output.prompt_sha256 || "Not recorded"]
    ];
  }

  function renderProvenance(output) {
    provenance.replaceChildren();
    provenanceEntries(output).forEach(([term, value]) => {
      const dt = document.createElement("dt");
      const dd = document.createElement("dd");
      dt.textContent = term;
      dd.textContent = value;
      provenance.append(dt, dd);
    });
  }

  function closePrompt(options = {}) {
    if (promptOverlay.hidden) {
      if (!options.keepStored) {
        try { sessionStorage.removeItem(promptKey); } catch {}
      }
      return;
    }
    promptOverlay.hidden = true;
    const returnFocus = promptTrigger;
    promptTrigger = null;
    activeOutput = null;
    copyStatus.textContent = "";
    if (!options.keepStored) {
      try { sessionStorage.removeItem(promptKey); } catch {}
    }
    if (!expandedArticle) setBackdrop(false);
    if (options.restoreFocus !== false) returnFocus?.focus();
  }

  function openPrompt(output, trigger, options = {}) {
    closeExpanded({ restoreFocus: false });
    activeOutput = output;
    promptTrigger = trigger;
    promptTitle.textContent = `Variation ${output.id} prompt`;
    originalRequest.textContent = manifest.request || "";
    dispatchedPrompt.textContent = output.embedded_prompt || "Prompt unavailable in this gallery.";
    renderProvenance(output);
    copyStatus.textContent = "";
    promptOverlay.hidden = false;
    setBackdrop(true);
    try { sessionStorage.setItem(promptKey, output.id); } catch {}
    if (options.focus !== false) document.querySelector("#copy-prompt").focus();
  }

  async function copyText(text, successMessage) {
    let copied = false;
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        copied = true;
      } catch {}
    }
    if (!copied) {
      const field = document.createElement("textarea");
      field.value = text;
      field.setAttribute("readonly", "");
      field.className = "copy-fallback";
      document.body.append(field);
      field.select();
      try { copied = document.execCommand("copy"); } catch {}
      field.remove();
    }
    copyStatus.textContent = copied ? successMessage : "Copy was blocked. Select the text below and copy it manually.";
  }

  function formatProvenance(output) {
    return [
      "# ZipZip provenance",
      ...provenanceEntries(output).map(([term, value]) => `${term}: ${value}`),
      "",
      "# Original ZipZip request",
      manifest.request || "",
      "",
      "# Exact dispatched worker prompt",
      output.embedded_prompt || ""
    ].join("\n");
  }

  document.querySelector("#close-prompt").addEventListener("click", () => closePrompt());
  document.querySelector("#copy-prompt").addEventListener("click", () => {
    if (activeOutput) copyText(activeOutput.embedded_prompt || "", "Full prompt copied.");
  });
  document.querySelector("#copy-provenance").addEventListener("click", () => {
    if (activeOutput) copyText(formatProvenance(activeOutput), "Prompt and provenance copied.");
  });
  backdrop.addEventListener("click", () => {
    if (!promptOverlay.hidden) closePrompt();
    else closeExpanded();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      if (!promptOverlay.hidden) closePrompt();
      else closeExpanded();
      return;
    }
    if (event.key !== "Tab") return;
    const activeOverlay = !promptOverlay.hidden ? promptOverlay : expandedArticle;
    if (!activeOverlay) return;
    const focusable = Array.from(activeOverlay.querySelectorAll("button:not([disabled]), a[href], iframe, [tabindex]:not([tabindex='-1'])"));
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  });

  const idWidth = Math.max(
    2,
    Number(generation.id_width) || String(requestedCount).length
  );
  for (let index = 1; index <= requestedCount; index += 1) {
    const id = String(index).padStart(idWidth, "0");
    const output = outputById.get(id);
    const article = document.createElement("article");
    article.className = output ? "ready" : status === "running" ? "pending" : "missing";
    article.dataset.outputId = id;
    const header = document.createElement("div");
    header.className = "card-header";
    const label = document.createElement("span");
    label.textContent = `Variation ${id}`;
    label.id = `variation-${id}`;
    header.append(label);
    article.setAttribute("aria-labelledby", label.id);

    if (output) {
      const actions = document.createElement("div");
      actions.className = "card-actions";
      const expand = document.createElement("button");
      expand.type = "button";
      expand.className = "expand-button";
      expand.textContent = "Expand";
      expand.setAttribute("aria-expanded", "false");
      expand.addEventListener("click", () => openExpanded(article, expand));
      const prompt = document.createElement("button");
      prompt.type = "button";
      prompt.textContent = "Prompt";
      prompt.addEventListener("click", () => openPrompt(output, prompt));
      const open = document.createElement("a");
      open.href = output.file;
      open.textContent = "Open";
      actions.append(expand, prompt, open);
      header.append(actions);
    }
    article.append(header);
    const preview = document.createElement("div");
    preview.className = "preview";

    if (!output) {
      const placeholder = document.createElement("div");
      placeholder.className = "placeholder";
      const failure = failureById.get(id);
      const stderrLine = failure?.stderr?.split(/\r?\n/).filter(Boolean).slice(-1)[0];
      const detail = failure?.error
        || stderrLine
        || (failure?.timed_out ? "Worker timed out" : "No artifact returned");
      placeholder.textContent = status === "running"
        ? "Generating…"
        : status === "failed"
          ? `Failed: ${detail.slice(0, 240)}`
          : "No artifact returned";
      preview.append(placeholder);
    } else if (output.kind === "image") {
      const image = document.createElement("img");
      image.src = output.file;
      image.alt = `Variation ${id}`;
      preview.append(image);
    } else if (output.kind === "html") {
      const frame = document.createElement("iframe");
      if (output.embedded_html) frame.srcdoc = output.embedded_html;
      else frame.src = output.file;
      frame.title = `Variation ${id}`;
      frame.setAttribute("sandbox", "allow-scripts");
      preview.append(frame);
    } else if (output.kind === "text") {
      const source = document.createElement("pre");
      if (output.embedded_text) source.textContent = output.embedded_text;
      else fetch(output.file, { cache: "no-store" })
          .then((result) => result.text())
          .then((text) => { source.textContent = text; })
          .catch(() => {});
      preview.append(source);
    } else {
      const link = document.createElement("a");
      link.href = output.file;
      link.textContent = "Open artifact";
      preview.append(link);
    }
    article.append(preview);
    gallery.append(article);
  }

  try {
    const restoredPromptId = sessionStorage.getItem(promptKey);
    const restoredExpandedId = sessionStorage.getItem(expandedKey);
    if (restoredPromptId && outputById.has(restoredPromptId)) {
      const restoredArticle = gallery.querySelector(`[data-output-id="${restoredPromptId}"]`);
      openPrompt(outputById.get(restoredPromptId), restoredArticle?.querySelector(".card-actions button:nth-child(2)"), { focus: false });
    } else if (restoredExpandedId && outputById.has(restoredExpandedId)) {
      const restoredArticle = gallery.querySelector(`[data-output-id="${restoredExpandedId}"]`);
      const restoredTrigger = restoredArticle?.querySelector(".expand-button");
      if (restoredArticle && restoredTrigger) openExpanded(restoredArticle, restoredTrigger, { focus: false });
    }
  } catch {}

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
