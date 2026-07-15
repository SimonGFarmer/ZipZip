const gallery = document.querySelector("#gallery");

try {
  const response = await fetch("./variations/index.json", { cache: "no-store" });
  if (!response.ok) throw new Error("No approved promo concepts yet");
  const { variations } = await response.json();
  document.querySelector("#count").textContent = `${variations.length} approved`;
  for (const variation of variations) {
    const concept = await fetch(variation.url, { cache: "no-store" }).then((result) => result.json());
    const article = document.createElement("article");
    article.innerHTML = `<span class="number">${variation.name}</span><h2></h2><p class="concept"></p><div class="meta"></div>`;
    article.querySelector("h2").textContent = concept.title;
    article.querySelector(".concept").textContent = concept.concept;
    article.querySelector(".meta").textContent = `${concept.duration_seconds}s · ${concept.tone.join(" · ")}`;
    for (const beat of concept.slides) {
      const slide = document.createElement("section");
      slide.className = "slide";
      slide.innerHTML = "<time></time><strong></strong><p class=visual></p><p class=copy></p>";
      slide.querySelector("time").textContent = beat.time;
      slide.querySelector("strong").textContent = beat.beat;
      slide.querySelector(".visual").textContent = beat.visual;
      slide.querySelector(".copy").textContent = `“${beat.onscreen}” · ${beat.motion}`;
      article.append(slide);
    }
    gallery.append(article);
  }
} catch (error) {
  gallery.textContent = error.message;
}
