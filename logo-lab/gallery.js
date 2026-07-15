const gallery = document.querySelector("#gallery");
const batch = new URLSearchParams(window.location.search).get("batch");

try {
  const response = await fetch("./variations/index.json", { cache: "no-store" });
  if (!response.ok) throw new Error("No approved variations yet");
  const { variations } = await response.json();
  const visible = batch
    ? variations.filter((variation) => variation.id.startsWith(`${batch}-logo-`))
    : variations;
  if (batch) {
    const batchTitles = {
      refine06: "Two Z Logo 06 refinements",
      refine07type: "Refine 06 07 wordmark studies",
      refine07inside: "Refine 06 07 inside wordmarks",
      cardfan: "ZipZip card-fan logo studies",
      densefan: "ZipZip dense six-card fan studies"
    };
    document.querySelector("h1").textContent = batchTitles[batch]
      || `${batch[0].toUpperCase()}${batch.slice(1)} variations`;
  }
  for (const variation of visible) {
    const article = document.createElement("article");
    const label = document.createElement("span");
    const image = document.createElement("img");
    label.textContent = variation.name.replace(/\.svg$/i, "");
    image.src = variation.url;
    image.alt = `${variation.name}, an approved ZipZip logo variation`;
    article.append(label, image);
    gallery.append(article);
  }
  if (visible.length === 0) gallery.textContent = "No approved variations yet.";
} catch (error) {
  gallery.textContent = error.message;
}
