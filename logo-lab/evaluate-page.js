const output = document.querySelector("#evaluation-result");

function check(id, passed, detail = null) {
  return { id, passed, detail };
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const timeout = setTimeout(() => reject(new Error("SVG image load timed out")), 4000);
    image.onload = () => {
      clearTimeout(timeout);
      resolve(image);
    };
    image.onerror = () => {
      clearTimeout(timeout);
      reject(new Error("Browser could not decode SVG"));
    };
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(source)}`;
  });
}

function structuralSignature(node, omitTextElements = false) {
  if (node.nodeType === Node.TEXT_NODE) {
    return node.textContent.trim() ? ["#text", node.textContent] : null;
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return null;
  if (omitTextElements && node.localName === "text") return null;
  const attributes = [...node.attributes]
    .map((attribute) => [attribute.name, attribute.value])
    .sort(([left], [right]) => left.localeCompare(right));
  const children = [...node.childNodes]
    .map((child) => structuralSignature(child, omitTextElements))
    .filter(Boolean);
  return [node.localName, attributes, children];
}

function measureInsideWordmark(source) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:-10000px;visibility:hidden";
  host.innerHTML = source;
  document.body.append(host);
  try {
    const svg = host.querySelector("svg");
    const wordmark = [...svg.querySelectorAll("text")].find((element) => /zipzip/i.test(element.textContent || ""));
    const vectors = [...svg.querySelectorAll("path, rect, circle, ellipse, polygon, polyline, line")];
    const wordmarkBox = wordmark?.getBBox();
    const boxes = vectors.map((element) => element.getBBox());
    const markBox = boxes.reduce((combined, box) => ({
      x: Math.min(combined.x, box.x),
      y: Math.min(combined.y, box.y),
      right: Math.max(combined.right, box.x + box.width),
      bottom: Math.max(combined.bottom, box.y + box.height)
    }), { x: Infinity, y: Infinity, right: -Infinity, bottom: -Infinity });
    const tolerance = 1;
    const inside = Boolean(wordmarkBox)
      && wordmarkBox.width > 0
      && wordmarkBox.height > 0
      && wordmarkBox.x >= markBox.x - tolerance
      && wordmarkBox.y >= markBox.y - tolerance
      && wordmarkBox.x + wordmarkBox.width <= markBox.right + tolerance
      && wordmarkBox.y + wordmarkBox.height <= markBox.bottom + tolerance;
    return {
      inside,
      detail: wordmarkBox
        ? `wordmark ${wordmarkBox.x.toFixed(1)},${wordmarkBox.y.toFixed(1)} ${wordmarkBox.width.toFixed(1)}x${wordmarkBox.height.toFixed(1)} within mark ${markBox.x.toFixed(1)},${markBox.y.toFixed(1)} ${markBox.right - markBox.x}x${markBox.bottom - markBox.y}`
        : "Wordmark has no measurable bounds"
    };
  } finally {
    host.remove();
  }
}

function measureCardFan(source) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:-10000px;visibility:hidden";
  host.innerHTML = source;
  document.body.append(host);
  try {
    const svg = host.querySelector("svg");
    const wordmark = [...svg.querySelectorAll("text")].find((element) => /zipzip/i.test(element.textContent || ""));
    const cards = [...svg.querySelectorAll('rect[data-card="true"]')];
    const selected = cards.filter((card) => card.getAttribute("data-selected") === "true");
    const outlineCards = cards.filter((card) => {
      const style = getComputedStyle(card);
      return style.fill === "none" && style.stroke !== "none";
    });
    const solidCards = cards.filter((card) => getComputedStyle(card).fill !== "none");
    const wordmarkBox = wordmark?.getBoundingClientRect();
    const cardBoxes = cards.map((card) => card.getBoundingClientRect());
    const cardsAbove = Boolean(wordmarkBox) && cardBoxes.every((box) => (
      box.top + box.height * 0.5 < wordmarkBox.top + wordmarkBox.height * 0.5
    ));
    const passed = cards.length >= 5
      && outlineCards.length >= 4
      && solidCards.length === 1
      && selected.length === 1
      && selected[0] === solidCards[0]
      && cardsAbove;
    return {
      passed,
      detail: `${cards.length} cards, ${outlineCards.length} outline, ${solidCards.length} solid, ${selected.length} selected, above=${cardsAbove}`
    };
  } finally {
    host.remove();
  }
}

function measureDenseCardFan(source) {
  const host = document.createElement("div");
  host.style.cssText = "position:fixed;left:-10000px;top:-10000px;visibility:hidden";
  host.innerHTML = source;
  document.body.append(host);
  try {
    const svg = host.querySelector("svg");
    const wordmark = [...svg.querySelectorAll("text")].find((element) => /zipzip/i.test(element.textContent || ""));
    const cards = [...svg.querySelectorAll('rect[data-card="true"]')];
    const selected = cards.filter((card) => card.getAttribute("data-selected") === "true");
    const outlineCards = cards.filter((card) => {
      const style = getComputedStyle(card);
      return style.fill === "none" && style.stroke !== "none";
    });
    const solidCards = cards.filter((card) => getComputedStyle(card).fill !== "none");
    if (!wordmark || cards.length !== 6) {
      return { passed: false, detail: `${cards.length} cards; centered wordmark=${Boolean(wordmark)}` };
    }

    const wordmarkBox = wordmark.getBoundingClientRect();
    const zGlyph = wordmark.cloneNode(false);
    zGlyph.textContent = "Z";
    svg.append(zGlyph);
    const zBox = zGlyph.getBoundingClientRect();
    zGlyph.remove();

    const screenBoxes = cards.map((card) => card.getBoundingClientRect());
    const localBoxes = cards.map((card) => card.getBBox());
    const fanLeft = Math.min(...screenBoxes.map((box) => box.left));
    const fanRight = Math.max(...screenBoxes.map((box) => box.right));
    const fanWidth = fanRight - fanLeft;
    const fanCenter = (fanLeft + fanRight) * 0.5;
    const wordmarkCenter = wordmarkBox.left + wordmarkBox.width * 0.5;
    const centers = screenBoxes.map((box) => box.left + box.width * 0.5).sort((left, right) => left - right);
    const gaps = centers.slice(1).map((center, index) => center - centers[index]);
    const averageCardWidth = localBoxes.reduce((total, box) => total + box.width, 0) / localBoxes.length;
    const portrait = localBoxes.every((box) => box.height >= box.width * 1.2);
    const zSized = localBoxes.every((box) => box.width >= zBox.width * 0.45
      && box.width <= zBox.width * 1.45
      && box.height >= zBox.height * 0.5
      && box.height <= zBox.height * 1.5);
    const evenlySpaced = Math.min(...gaps) > 0
      && Math.max(...gaps) / Math.min(...gaps) <= 1.8;
    const dense = Math.max(...gaps) <= averageCardWidth * 1.2;
    const contained = fanWidth <= wordmarkBox.width * 1.03;
    const centered = Math.abs(fanCenter - wordmarkCenter) <= wordmarkBox.width * 0.08;
    const above = screenBoxes.every((box) => box.top + box.height * 0.5 < wordmarkBox.top + wordmarkBox.height * 0.5);
    const passed = outlineCards.length === 5
      && solidCards.length === 1
      && selected.length === 1
      && selected[0] === solidCards[0]
      && portrait
      && zSized
      && evenlySpaced
      && dense
      && contained
      && centered
      && above;
    return {
      passed,
      detail: `6 cards, outline=${outlineCards.length}, solid=${solidCards.length}, portrait=${portrait}, Z-sized=${zSized}, even=${evenlySpaced}, dense=${dense}, fan/word=${(fanWidth / wordmarkBox.width).toFixed(2)}, centered=${centered}, above=${above}`
    };
  } finally {
    host.remove();
  }
}

async function evaluate(entry) {
  const checks = [];
  try {
    const response = await fetch(entry.url, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load candidate (${response.status})`);
    const source = await response.text();

    const standalone = /^\s*(?:<\?xml[\s\S]*?\?>\s*)?<svg\b/i.test(source)
      && !/<(?:script|foreignObject|iframe|object|embed|image)\b/i.test(source)
      && !/\son[a-z]+\s*=/i.test(source)
      && !/(?:href|src)\s*=\s*["'](?!#)/i.test(source);
    checks.push(check("document-contract", standalone));
    if (!standalone) throw new Error("Candidate is not a safe standalone SVG document");

    const documentNode = new DOMParser().parseFromString(source, "image/svg+xml");
    const parseError = documentNode.querySelector("parsererror");
    const svg = documentNode.documentElement;
    const parsed = !parseError && svg?.localName === "svg";
    checks.push(check("xml-parse", parsed, parseError?.textContent || null));
    if (!parsed) throw new Error(parseError?.textContent || "SVG XML parsing failed");

    if (entry.immutableUrl) {
      const immutableResponse = await fetch(entry.immutableUrl, { cache: "no-store" });
      if (!immutableResponse.ok) throw new Error(`Could not load immutable base (${immutableResponse.status})`);
      const immutableDocument = new DOMParser().parseFromString(await immutableResponse.text(), "image/svg+xml");
      const markUnchanged = JSON.stringify(structuralSignature(svg, true))
        === JSON.stringify(structuralSignature(immutableDocument.documentElement));
      checks.push(check("immutable-mark", markUnchanged));
      if (!markUnchanged) throw new Error("Candidate changed the immutable base logo or added non-text geometry");
    }

    const viewBox = (svg.getAttribute("viewBox") || "").trim().split(/[ ,]+/).map(Number);
    const title = svg.querySelector("title")?.textContent || "";
    const hasVectorContent = Boolean(svg.querySelector("path, rect, circle, ellipse, polygon, polyline, line"));
    const textElements = [...svg.querySelectorAll("text")];
    const declaresFontFamily = /font-family\s*(?::|=)/i.test(source);
    const wordmark = textElements.find((element) => /zipzip/i.test(element.textContent || ""));
    const hasFontWordmark = declaresFontFamily && Boolean(wordmark);
    const wordmarkX = wordmark?.getAttribute("x") || "";
    const centeredWordmark = Boolean(wordmark)
      && wordmark?.getAttribute("text-anchor") === "middle"
      && (wordmarkX.trim() === "50%"
        || Math.abs(Number(wordmarkX) - (viewBox[0] + viewBox[2] * 0.5)) <= viewBox[2] * 0.05);
    const letteringPassed = entry.requireFont ? hasFontWordmark : textElements.length === 0;
    const invariantPassed = viewBox.length === 4
      && viewBox.every(Number.isFinite)
      && viewBox[2] > 0
      && viewBox[3] > 0
      && viewBox[2] / viewBox[3] >= 1.5
      && viewBox[2] / viewBox[3] <= 8
      && /zipzip/i.test(title)
      && letteringPassed
      && (!(entry.requireSymmetry || entry.requireCardFan || entry.requireDenseCardFan) || centeredWordmark)
      && hasVectorContent;
    checks.push(check("logo-invariants", invariantPassed));
    if (!invariantPassed) {
      throw new Error(entry.requireFont
        ? `Logo must have a wide positive viewBox, vector geometry, and a ZipZip text element with an explicit font-family${entry.requireSymmetry ? " centered with text-anchor middle" : ""}`
        : "Logo must have a wide positive viewBox, a ZipZip title, vector geometry, and no font-dependent text");
    }

    if (entry.requireInsideWordmark) {
      const measurement = measureInsideWordmark(source);
      checks.push(check("inside-wordmark", measurement.inside, measurement.detail));
      if (!measurement.inside) throw new Error("ZipZip wordmark is not entirely inside the original logo bounds");
    }
    if (entry.requireCardFan) {
      const cardFan = measureCardFan(source);
      checks.push(check("card-fan-concept", cardFan.passed, cardFan.detail));
      if (!cardFan.passed) throw new Error("Logo must contain a centered ZipZip wordmark below at least five card rectangles, with outline cards and exactly one solid selected card");
    }
    if (entry.requireDenseCardFan) {
      const denseCardFan = measureDenseCardFan(source);
      checks.push(check("dense-card-fan-concept", denseCardFan.passed, denseCardFan.detail));
      if (!denseCardFan.passed) throw new Error("Logo must contain an even, dense fan of exactly six portrait Z-sized cards, with one solid selection, centered above and no wider than ZipZip");
    }

    const image = await loadImage(source);
    const canvas = document.createElement("canvas");
    canvas.width = 640;
    canvas.height = 240;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    const scale = Math.min(canvas.width / image.width, canvas.height / image.height);
    const width = image.width * scale;
    const height = image.height * scale;
    context.drawImage(image, (canvas.width - width) / 2, (canvas.height - height) / 2, width, height);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let visiblePixels = 0;
    for (let index = 3; index < pixels.length; index += 4) {
      if (pixels[index] > 12) visiblePixels += 1;
    }
    const rendered = visiblePixels >= 750;
    checks.push(check("browser-render", rendered, `${visiblePixels} visible pixels`));
    if (!rendered) throw new Error("SVG rendered blank or nearly blank");

    if (entry.requireSymmetry) {
      const outerWidth = Math.floor(canvas.width * 0.30);
      let comparedPixels = 0;
      let mismatchedPixels = 0;
      for (let y = 0; y < canvas.height; y += 1) {
        for (let x = 0; x < outerWidth; x += 1) {
          const leftAlpha = pixels[(y * canvas.width + x) * 4 + 3];
          const rightAlpha = pixels[(y * canvas.width + (canvas.width - 1 - x)) * 4 + 3];
          if (Math.max(leftAlpha, rightAlpha) > 20) {
            comparedPixels += 1;
            if (Math.abs(leftAlpha - rightAlpha) > 48) mismatchedPixels += 1;
          }
        }
      }
      const symmetry = comparedPixels > 0 ? 1 - mismatchedPixels / comparedPixels : 0;
      const symmetric = comparedPixels >= 500 && symmetry >= 0.78;
      checks.push(check("layout-symmetry", symmetric, `${symmetry.toFixed(3)} alpha symmetry across ${comparedPixels} outer pixels`));
      if (!symmetric) throw new Error("Outer logo geometry is not sufficiently mirrored around the centered wordmark");
    }

    return { id: entry.id, passed: true, checks, error: null };
  } catch (error) {
    return { id: entry.id, passed: false, checks, error: error instanceof Error ? error.message : String(error) };
  }
}

try {
  const entries = JSON.parse(new URLSearchParams(location.search).get("files") || "[]");
  const results = await Promise.all(entries.map(evaluate));
  output.textContent = JSON.stringify(results);
  document.body.dataset.complete = "true";
} catch (error) {
  output.textContent = JSON.stringify([{ id: "evaluator", passed: false, checks: [], error: error.message }]);
  document.body.dataset.complete = "true";
}
