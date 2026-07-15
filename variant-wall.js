const TARGET_START = "// ZIPZIP_TARGET_START: tileEffect";
const TARGET_END = "// ZIPZIP_TARGET_END: tileEffect";
const MAX_VARIATIONS = 16;
const PREVIEW_FRAME_INTERVAL = 1000 / 24;
const PREVIEW_MAX_PIXELS = 1_500_000;

class VariationWall {
  constructor() {
    this.wall = document.querySelector("#variation-wall");
    this.stage = document.querySelector("#variation-stage");
    this.canvas = document.querySelector("#variation-canvas");
    this.grid = document.querySelector("#variation-grid");
    this.empty = document.querySelector("#variation-empty");
    this.launcher = document.querySelector("#variation-launcher");
    this.count = document.querySelector("#variation-count");
    this.wallCount = document.querySelector("#variation-wall-count");
    this.gl = null;
    this.vertexSource = "";
    this.fragmentSource = "";
    this.variations = new Map();
    this.candidateVersions = new Map();
    this.order = [];
    this.eventSource = null;
    this.pollDebounce = 0;
    this.frameHandle = 0;
    this.lastRenderedAt = 0;
    this.startedAt = performance.now();
    this.pointer = { x: 0.52, y: 0.48 };
    this.resizeObserver = null;
    this.open = false;
  }

  async initialize() {
    this.gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance"
    });
    if (!this.gl) throw new Error("Variation wall could not create a WebGL2 context");

    [this.vertexSource, this.fragmentSource] = await Promise.all([
      this.fetchText("./shaders/hero.vert.glsl"),
      this.fetchText("./shaders/hero.frag.glsl")
    ]);

    this.launcher.addEventListener("click", () => this.setOpen(true));
    document.querySelector("#close-variation-wall").addEventListener("click", () => this.setOpen(false));
    window.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && this.open) this.setOpen(false);
    });
    window.addEventListener("pointermove", (event) => {
      this.pointer.x = event.clientX / Math.max(window.innerWidth, 1);
      this.pointer.y = 1 - event.clientY / Math.max(window.innerHeight, 1);
    }, { passive: true });

    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.stage);
    this.resize();
    await this.poll();
    this.bindSourceEvents();
    const query = new URLSearchParams(window.location.search);
    const selectedVariation = query.get("variation");
    if (selectedVariation) {
      if (!this.promote(selectedVariation)) {
        window.addEventListener("zipzip:harness-ready", () => this.promote(selectedVariation), { once: true });
      }
    }
    else if (query.has("variations")) this.setOpen(true);
  }

  bindSourceEvents() {
    this.eventSource = new EventSource("/api/events");
    this.eventSource.addEventListener("change", (event) => {
      try {
        const { scope } = JSON.parse(event.data);
        if (scope === "candidates" || scope === "variations") this.schedulePoll();
      } catch (error) {
        console.warn("Ignored malformed ZipZip change event", error);
      }
    });
  }

  schedulePoll() {
    clearTimeout(this.pollDebounce);
    this.pollDebounce = window.setTimeout(() => void this.poll(), 120);
  }

  async fetchText(path) {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`${path}${separator}t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
    return response.text();
  }

  setOpen(open) {
    this.open = open;
    this.wall.classList.toggle("is-open", open);
    this.wall.setAttribute("aria-hidden", String(!open));
    window.dispatchEvent(new CustomEvent("zipzip:wall-visibility", { detail: { open } }));
    if (open) {
      this.launcher.classList.remove("has-new");
      this.resize();
      if (!this.frameHandle) {
        this.startedAt = performance.now();
        this.lastRenderedAt = 0;
        this.frameHandle = requestAnimationFrame((time) => this.render(time));
      }
    } else if (this.frameHandle) {
      cancelAnimationFrame(this.frameHandle);
      this.frameHandle = 0;
    }
  }

  async poll() {
    try {
      await this.evaluateCandidates();
      const response = await fetch(`/api/variations?t=${Date.now()}`, { cache: "no-store" });
      if (!response.ok) throw new Error(`Variation scan failed (${response.status})`);
      const { variations } = await response.json();
      const visible = variations.slice(0, MAX_VARIATIONS);
      const incomingIds = new Set(visible.map((entry) => entry.id));

      for (const [id, variation] of this.variations) {
        if (!incomingIds.has(id)) {
          if (variation.program) this.gl.deleteProgram(variation.program);
          variation.element.remove();
          this.variations.delete(id);
        }
      }

      let discovered = false;
      for (const entry of visible) {
        const existing = this.variations.get(entry.id);
        if (!existing) {
          this.createVariation(entry);
          discovered = true;
        }
        const current = this.variations.get(entry.id);
        if (current.modifiedAt !== entry.modifiedAt || current.size !== entry.size) {
          current.modifiedAt = entry.modifiedAt;
          current.size = entry.size;
          await this.loadVariation(current, entry.url);
        }
      }

      this.reorder(visible);
      this.updateCount();
      if (discovered && !this.open) {
        this.launcher.classList.remove("has-new");
        void this.launcher.offsetWidth;
        this.launcher.classList.add("has-new");
      }
    } catch (error) {
      console.error(error);
    }
  }

  async evaluateCandidates() {
    const response = await fetch(`/api/candidates?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Candidate scan failed (${response.status})`);
    const { candidates } = await response.json();
    const incomingIds = new Set(candidates.map((candidate) => candidate.id));
    for (const id of this.candidateVersions.keys()) {
      if (!incomingIds.has(id)) this.candidateVersions.delete(id);
    }

    for (const candidate of candidates) {
      const version = `${candidate.modifiedAt}:${candidate.size}`;
      if (this.candidateVersions.get(candidate.id) === version) continue;
      this.candidateVersions.set(candidate.id, version);
      try {
        const functionSource = (await this.fetchText(candidate.url)).trim();
        this.validateFunction(functionSource);
        const program = this.createProgram(this.vertexSource, this.buildFragment(functionSource));
        this.smokeTestProgram(program);
        this.gl.deleteProgram(program);
        await this.submitEvaluation(candidate, {
          passed: true,
          checks: [
            { id: "mutation-contract", passed: true },
            { id: "webgl2-compile-link", passed: true },
            { id: "webgl2-smoke-draw", passed: true }
          ]
        });
      } catch (error) {
        await this.submitEvaluation(candidate, {
          passed: false,
          checks: [],
          error: error instanceof Error ? error.message : String(error)
        }).catch((reportError) => console.error("Could not record failed evaluation", reportError));
        console.warn(`Candidate ${candidate.id} did not pass evaluation`, error);
      }
    }
  }

  async submitEvaluation(candidate, result) {
    const response = await fetch("/api/candidates/evaluate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        id: candidate.id,
        modifiedAt: candidate.modifiedAt,
        evaluator: "webgl2-tile-effect-v1",
        ...result
      })
    });
    if (!response.ok) throw new Error(`Candidate evaluation record failed (${response.status})`);
  }

  smokeTestProgram(program) {
    const gl = this.gl;
    const uniforms = this.findUniforms(program);
    gl.viewport(0, 0, 64, 64);
    gl.useProgram(program);
    gl.uniform2f(uniforms.resolution, 64, 64);
    gl.uniform2f(uniforms.viewportOrigin, 0, 0);
    gl.uniform2f(uniforms.pointer, 0.52, 0.48);
    gl.uniform1f(uniforms.time, 2.0);
    gl.uniform1f(uniforms.tileSize, 32);
    gl.uniform1f(uniforms.speed, 0.11);
    gl.uniform1f(uniforms.direction, 32 * Math.PI / 180);
    gl.uniform1f(uniforms.waveWidth, 0.13);
    gl.uniform1f(uniforms.intensity, 1.0);
    gl.uniform1i(uniforms.debug, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.finish();
    const error = gl.getError();
    if (error !== gl.NO_ERROR) throw new Error(`WebGL2 smoke draw failed with error 0x${error.toString(16)}`);
  }

  createVariation(entry) {
    const element = document.createElement("button");
    element.type = "button";
    element.className = "variation-card is-hidden";
    element.dataset.state = "loading";
    element.title = `Use ${entry.name} on the full-page hero`;
    element.addEventListener("click", () => this.promote(entry.id));

    const label = document.createElement("span");
    label.className = "variation-card-label";
    const light = document.createElement("i");
    const name = document.createElement("span");
    name.textContent = entry.name;
    label.append(light, name);

    const error = document.createElement("span");
    error.className = "variation-card-error";
    element.append(label, error);
    this.grid.append(element);

    this.variations.set(entry.id, {
      ...entry,
      modifiedAt: -1,
      size: -1,
      program: null,
      uniforms: null,
      functionSource: "",
      element,
      error
    });
  }

  async loadVariation(variation, url) {
    variation.element.dataset.state = "loading";
    variation.error.textContent = "";
    try {
      const functionSource = (await this.fetchText(url)).trim();
      this.validateFunction(functionSource);
      const source = this.buildFragment(functionSource);
      const program = this.createProgram(this.vertexSource, source);
      const previous = variation.program;
      variation.program = program;
      variation.uniforms = this.findUniforms(program);
      variation.functionSource = functionSource;
      variation.element.dataset.state = "ready";
      variation.element.classList.remove("is-hidden");
      if (previous) this.gl.deleteProgram(previous);
    } catch (error) {
      if (variation.program) this.gl.deleteProgram(variation.program);
      variation.program = null;
      variation.uniforms = null;
      variation.functionSource = "";
      variation.element.dataset.state = "error";
      variation.element.classList.add("is-hidden");
      variation.error.textContent = error instanceof Error ? error.message : String(error);
    }
  }

  promote(id) {
    const variation = this.variations.get(id);
    const harness = window.__ZIPZIP_TILE_HARNESS__;
    if (!variation?.program || !variation.functionSource || !harness?.program) return false;
    try {
      harness.activateVariation(variation.functionSource, variation.name);
      this.setOpen(false);
      return true;
    } catch (error) {
      variation.element.dataset.state = "error";
      variation.error.textContent = error instanceof Error ? error.message : String(error);
      return false;
    }
  }

  validateFunction(source) {
    if (!source.startsWith("vec4 tileEffect(TileContext tile)")) {
      throw new Error("Expected vec4 tileEffect(TileContext tile)");
    }
    if (/#version|\buniform\b|\bvoid\s+main\s*\(|ZIPZIP_TARGET/.test(source)) {
      throw new Error("Function contains declarations outside the mutation contract");
    }
    let depth = 0;
    for (const character of source) {
      if (character === "{") depth += 1;
      if (character === "}") depth -= 1;
      if (depth < 0) break;
    }
    if (depth !== 0) throw new Error("Function has unbalanced braces");
  }

  buildFragment(functionSource) {
    const start = this.fragmentSource.indexOf(TARGET_START);
    const end = this.fragmentSource.indexOf(TARGET_END);
    if (start < 0 || end < 0 || end <= start) throw new Error("Shader mutation markers not found");
    const functionStart = this.fragmentSource.indexOf("vec4 tileEffect", start);
    if (functionStart < 0 || functionStart > end) throw new Error("Shader target function not found");

    let functionEnd = functionStart;
    let depth = 0;
    let opened = false;
    for (; functionEnd < end; functionEnd += 1) {
      const character = this.fragmentSource[functionEnd];
      if (character === "{") {
        depth += 1;
        opened = true;
      } else if (character === "}") {
        depth -= 1;
        if (opened && depth === 0) {
          functionEnd += 1;
          break;
        }
      }
    }

    let source = `${this.fragmentSource.slice(0, functionStart)}${functionSource}${this.fragmentSource.slice(functionEnd)}`;
    source = source.replace(
      "uniform vec2 u_resolution;",
      "uniform vec2 u_resolution;\nuniform vec2 u_viewportOrigin;"
    );
    source = source.replace(
      "vec2 pixel = gl_FragCoord.xy;",
      "vec2 pixel = gl_FragCoord.xy - u_viewportOrigin;"
    );
    return source;
  }

  compileShader(type, source, label) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const log = this.gl.getShaderInfoLog(shader) || `${label} shader failed`;
      this.gl.deleteShader(shader);
      throw new Error(log.trim());
    }
    return shader;
  }

  createProgram(vertexSource, fragmentSource) {
    const vertex = this.compileShader(this.gl.VERTEX_SHADER, vertexSource, "Vertex");
    let fragment;
    try {
      fragment = this.compileShader(this.gl.FRAGMENT_SHADER, fragmentSource, "Fragment");
    } catch (error) {
      this.gl.deleteShader(vertex);
      throw error;
    }
    const program = this.gl.createProgram();
    this.gl.attachShader(program, vertex);
    this.gl.attachShader(program, fragment);
    this.gl.linkProgram(program);
    this.gl.deleteShader(vertex);
    this.gl.deleteShader(fragment);
    if (!this.gl.getProgramParameter(program, this.gl.LINK_STATUS)) {
      const log = this.gl.getProgramInfoLog(program) || "Program link failed";
      this.gl.deleteProgram(program);
      throw new Error(log.trim());
    }
    return program;
  }

  findUniforms(program) {
    const uniform = (name) => this.gl.getUniformLocation(program, name);
    return {
      resolution: uniform("u_resolution"),
      viewportOrigin: uniform("u_viewportOrigin"),
      pointer: uniform("u_pointer"),
      time: uniform("u_time"),
      tileSize: uniform("u_tileSize"),
      speed: uniform("u_speed"),
      direction: uniform("u_direction"),
      waveWidth: uniform("u_waveWidth"),
      intensity: uniform("u_intensity"),
      debug: uniform("u_debug")
    };
  }

  reorder(entries) {
    this.order = entries
      .map((entry) => entry.id)
      .filter((id) => this.variations.get(id)?.program);
    for (const entry of entries) {
      const variation = this.variations.get(entry.id);
      if (variation) this.grid.append(variation.element);
    }
  }

  updateCount() {
    const ready = [...this.variations.values()].filter((variation) => variation.program).length;
    this.count.textContent = String(ready);
    this.wallCount.textContent = `${ready} ready`;
    this.launcher.classList.toggle("has-variations", ready > 0);
    this.empty.classList.toggle("is-hidden", ready > 0);
  }

  resize() {
    const clientWidth = Math.max(1, this.stage.clientWidth);
    const clientHeight = Math.max(1, this.stage.clientHeight);
    const pixelScale = Math.min(1, Math.sqrt(PREVIEW_MAX_PIXELS / (clientWidth * clientHeight)));
    const width = Math.max(1, Math.round(clientWidth * pixelScale));
    const height = Math.max(1, Math.round(clientHeight * pixelScale));
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
  }

  render(now) {
    if (!this.open) {
      this.frameHandle = 0;
      return;
    }

    if (now - this.lastRenderedAt < PREVIEW_FRAME_INTERVAL) {
      this.frameHandle = requestAnimationFrame((time) => this.render(time));
      return;
    }
    this.lastRenderedAt = now;

    const gl = this.gl;
    const columns = window.innerWidth <= 760 ? 2 : 4;
    const rows = Math.ceil(MAX_VARIATIONS / columns);
    const cellWidth = this.canvas.width / columns;
    const cellHeight = this.canvas.height / rows;
    const elapsed = 1.7 + (now - this.startedAt) / 1000;

    gl.enable(gl.SCISSOR_TEST);
    gl.clearColor(0.019, 0.035, 0.043, 1);
    gl.scissor(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);

    this.order.slice(0, MAX_VARIATIONS).forEach((id, index) => {
      const variation = this.variations.get(id);
      if (!variation.program) return;
      const column = index % columns;
      const rowFromTop = Math.floor(index / columns);
      const x = Math.round(column * cellWidth);
      const y = Math.round(this.canvas.height - (rowFromTop + 1) * cellHeight);
      const width = Math.ceil(cellWidth);
      const height = Math.ceil(cellHeight);

      gl.viewport(x, y, width, height);
      gl.scissor(x, y, width, height);
      gl.useProgram(variation.program);
      const uniforms = variation.uniforms;
      gl.uniform2f(uniforms.resolution, width, height);
      gl.uniform2f(uniforms.viewportOrigin, x, y);
      gl.uniform2f(uniforms.pointer, this.pointer.x, this.pointer.y);
      gl.uniform1f(uniforms.time, elapsed);
      gl.uniform1f(uniforms.tileSize, 48);
      gl.uniform1f(uniforms.speed, 0.11);
      gl.uniform1f(uniforms.direction, 32 * Math.PI / 180);
      gl.uniform1f(uniforms.waveWidth, 0.13);
      gl.uniform1f(uniforms.intensity, 1.0);
      gl.uniform1i(uniforms.debug, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });

    gl.disable(gl.SCISSOR_TEST);
    this.frameHandle = requestAnimationFrame((time) => this.render(time));
  }

  destroy() {
    cancelAnimationFrame(this.frameHandle);
    clearTimeout(this.pollDebounce);
    this.eventSource?.close();
    this.resizeObserver?.disconnect();
    for (const variation of this.variations.values()) {
      if (variation.program) this.gl?.deleteProgram(variation.program);
    }
  }
}

const wall = new VariationWall();
window.__ZIPZIP_VARIATION_WALL__ = wall;
wall.initialize().catch((error) => {
  console.error(error);
  document.querySelector("#variation-watch-status").textContent = error.message;
});
