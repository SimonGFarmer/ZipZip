const SHADER_PATHS = {
  vertex: "./shaders/hero.vert.glsl",
  fragment: "./shaders/hero.frag.glsl"
};

const DEBUG_LABELS = ["Beauty", "Tile IDs", "Traversal", "Opacity"];

class ShaderCompileError extends Error {
  constructor(stage, log, source) {
    super(`${stage} shader failed to compile`);
    this.name = "ShaderCompileError";
    this.stage = stage;
    this.log = log;
    this.source = source;
  }

  format() {
    const numberedSource = this.source
      .split("\n")
      .map((line, index) => `${String(index + 1).padStart(4, " ")} │ ${line}`)
      .join("\n");

    return `${this.stage.toUpperCase()} SHADER\n${this.log.trim()}\n\n${numberedSource}`;
  }
}

class TileShaderHarness {
  constructor(canvas) {
    this.canvas = canvas;
    this.gl = null;
    this.program = null;
    this.vertexSource = "";
    this.fragmentSource = "";
    this.baseFragmentSource = "";
    this.activeVariation = null;
    this.uniforms = {};
    this.vao = null;
    this.frameHandle = 0;
    this.eventSource = null;
    this.covered = false;
    this.resizeObserver = null;
    this.lastFrameAt = performance.now();
    this.elapsed = 1.7;
    this.playing = true;
    this.debugMode = 0;
    this.pointer = { x: 0.52, y: 0.48 };
    this.pointerTarget = { x: 0.52, y: 0.48 };
    this.dpr = 1;
    this.motionScale = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0.18 : 1;
    this.contextLost = false;
    this.settings = {
      tileSize: 58,
      speed: 0.11,
      direction: 32,
      waveWidth: 0.13,
      intensity: 1
    };
    this.fps = { frames: 0, sampledAt: performance.now(), value: 0 };

    this.elements = {
      runtimePill: document.querySelector("#runtime-pill"),
      runtimeLabel: document.querySelector("#runtime-label"),
      fpsLabel: document.querySelector("#fps-label"),
      pauseLabel: document.querySelector("#pause-label"),
      pauseButton: document.querySelector("#pause-button"),
      debugLabel: document.querySelector("#debug-label"),
      autoReload: document.querySelector("#auto-reload"),
      error: document.querySelector("#shader-error"),
      errorLog: document.querySelector("#shader-error-log"),
      fatal: document.querySelector("#fatal-message"),
      fatalLog: document.querySelector("#fatal-log")
    };
  }

  async initialize() {
    this.gl = this.canvas.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: false,
      powerPreference: "high-performance"
    });

    if (!this.gl) {
      throw new Error("WebGL2 context creation failed. Check browser GPU/WebGL settings.");
    }

    this.canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      this.contextLost = true;
      cancelAnimationFrame(this.frameHandle);
      this.setRuntimeState("context-lost");
    });

    this.canvas.addEventListener("webglcontextrestored", () => {
      try {
        this.program = null;
        this.installProgram(this.vertexSource, this.fragmentSource);
        this.vao = this.gl.createVertexArray();
        this.gl.bindVertexArray(this.vao);
        this.contextLost = false;
        this.lastFrameAt = performance.now();
        this.resize();
        this.setRuntimeState(this.playing ? "live" : "paused");
        this.frameHandle = requestAnimationFrame((time) => this.render(time));
      } catch (error) {
        this.showError(error);
        this.setRuntimeState("error");
      }
    });

    this.vertexSource = await this.fetchShader(SHADER_PATHS.vertex);
    this.fragmentSource = await this.fetchShader(SHADER_PATHS.fragment);
    this.baseFragmentSource = this.fragmentSource;
    this.installProgram(this.vertexSource, this.fragmentSource);
    this.vao = this.gl.createVertexArray();
    this.gl.bindVertexArray(this.vao);

    this.bindControls();
    this.bindPointer();
    this.bindKeyboard();
    this.bindSourceEvents();
    this.resizeObserver = new ResizeObserver(() => this.resize());
    this.resizeObserver.observe(this.canvas);
    this.resize();
    this.setRuntimeState("live");

    this.frameHandle = requestAnimationFrame((time) => this.render(time));
  }

  bindSourceEvents() {
    this.covered = Boolean(document.querySelector("#variation-wall")?.classList.contains("is-open"));
    this.eventSource = new EventSource("/api/events");
    this.eventSource.addEventListener("change", (event) => {
      try {
        const { scope } = JSON.parse(event.data);
        if (scope === "shader" && this.elements.autoReload.checked) {
          void this.refreshFragment(false);
        }
      } catch (error) {
        console.warn("Ignored malformed ZipZip change event", error);
      }
    });

    window.addEventListener("zipzip:wall-visibility", (event) => {
      this.covered = Boolean(event.detail?.open);
      this.lastFrameAt = performance.now();
    });
  }

  async fetchShader(path) {
    const separator = path.includes("?") ? "&" : "?";
    const response = await fetch(`${path}${separator}t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`Could not load ${path} (${response.status})`);
    return response.text();
  }

  compileShader(type, source, stage) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);

    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      const log = this.gl.getShaderInfoLog(shader) || "Unknown compiler error";
      this.gl.deleteShader(shader);
      throw new ShaderCompileError(stage, log, source);
    }

    return shader;
  }

  createProgram(vertexSource, fragmentSource) {
    const vertex = this.compileShader(this.gl.VERTEX_SHADER, vertexSource, "vertex");
    let fragment;

    try {
      fragment = this.compileShader(this.gl.FRAGMENT_SHADER, fragmentSource, "fragment");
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
      const log = this.gl.getProgramInfoLog(program) || "Unknown linker error";
      this.gl.deleteProgram(program);
      throw new Error(`PROGRAM LINK FAILED\n${log}`);
    }

    return program;
  }

  installProgram(vertexSource, fragmentSource) {
    const nextProgram = this.createProgram(vertexSource, fragmentSource);
    const previousProgram = this.program;
    this.program = nextProgram;
    this.gl.useProgram(this.program);
    this.uniforms = this.findUniforms(this.program);
    if (previousProgram) this.gl.deleteProgram(previousProgram);
  }

  findUniforms(program) {
    return {
      resolution: this.gl.getUniformLocation(program, "u_resolution"),
      pointer: this.gl.getUniformLocation(program, "u_pointer"),
      time: this.gl.getUniformLocation(program, "u_time"),
      tileSize: this.gl.getUniformLocation(program, "u_tileSize"),
      speed: this.gl.getUniformLocation(program, "u_speed"),
      direction: this.gl.getUniformLocation(program, "u_direction"),
      waveWidth: this.gl.getUniformLocation(program, "u_waveWidth"),
      intensity: this.gl.getUniformLocation(program, "u_intensity"),
      debug: this.gl.getUniformLocation(program, "u_debug")
    };
  }

  async refreshFragment(force = false) {
    try {
      const nextSource = await this.fetchShader(SHADER_PATHS.fragment);
      if (!force && nextSource === this.baseFragmentSource) return;

      this.setRuntimeState("compiling");
      this.installProgram(this.vertexSource, nextSource);
      this.baseFragmentSource = nextSource;
      this.fragmentSource = nextSource;
      this.activeVariation = null;
      this.hideError();
      this.setRuntimeState(this.playing ? "live" : "paused");
    } catch (error) {
      this.showError(error);
      this.setRuntimeState("error");
    }
  }

  buildVariationFragment(functionSource) {
    const startMarker = "// ZIPZIP_TARGET_START: tileEffect";
    const endMarker = "// ZIPZIP_TARGET_END: tileEffect";
    const start = this.baseFragmentSource.indexOf(startMarker);
    const end = this.baseFragmentSource.indexOf(endMarker);
    const functionStart = this.baseFragmentSource.indexOf("vec4 tileEffect", start);
    if (start < 0 || end < 0 || functionStart < 0 || functionStart > end) {
      throw new Error("Could not locate the tileEffect mutation seam");
    }

    let functionEnd = functionStart;
    let depth = 0;
    let opened = false;
    for (; functionEnd < end; functionEnd += 1) {
      const character = this.baseFragmentSource[functionEnd];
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

    return `${this.baseFragmentSource.slice(0, functionStart)}${functionSource}${this.baseFragmentSource.slice(functionEnd)}`;
  }

  activateVariation(functionSource, label) {
    const source = this.buildVariationFragment(functionSource);
    this.setRuntimeState("compiling");
    this.installProgram(this.vertexSource, source);
    this.fragmentSource = source;
    this.activeVariation = { label, functionSource };
    this.elements.autoReload.checked = false;
    this.hideError();
    this.elements.runtimePill.dataset.state = "live";
    this.elements.runtimeLabel.textContent = `VARIATION · ${label.toUpperCase()}`;
  }

  bindControls() {
    this.bindRange("tile-size", "tileSize", "tile-size-value", (value) => `${Math.round(value)} px`);
    this.bindRange("speed", "speed", "speed-value", (value) => value.toFixed(3).replace(/0$/, ""));
    this.bindRange("direction", "direction", "direction-value", (value) => `${Math.round(value)}°`);
    this.bindRange("wave-width", "waveWidth", "wave-width-value", (value) => value.toFixed(3).replace(/0$/, ""));
    this.bindRange("intensity", "intensity", "intensity-value", (value) => value.toFixed(2));

    this.elements.pauseButton.addEventListener("click", () => this.togglePause());
    document.querySelector("#reload-button").addEventListener("click", () => this.refreshFragment(true));
    document.querySelector("#debug-button").addEventListener("click", () => this.cycleDebug());
    document.querySelector("#dismiss-error").addEventListener("click", () => this.hideError());
  }

  bindRange(inputId, key, outputId, formatter) {
    const input = document.querySelector(`#${inputId}`);
    const output = document.querySelector(`#${outputId}`);
    const update = () => {
      const value = Number(input.value);
      this.settings[key] = value;
      output.value = formatter(value);
      output.textContent = formatter(value);
    };
    input.addEventListener("input", update);
    update();
  }

  bindPointer() {
    window.addEventListener("pointermove", (event) => {
      this.pointerTarget.x = event.clientX / Math.max(window.innerWidth, 1);
      this.pointerTarget.y = 1 - event.clientY / Math.max(window.innerHeight, 1);
    }, { passive: true });

    document.addEventListener("mouseleave", () => {
      this.pointerTarget.x = 0.52;
      this.pointerTarget.y = 0.48;
    });
  }

  bindKeyboard() {
    window.addEventListener("keydown", (event) => {
      const interactive = event.target instanceof HTMLInputElement
        || event.target instanceof HTMLTextAreaElement
        || event.target instanceof HTMLButtonElement;
      if (interactive) return;

      if (event.code === "Space") {
        event.preventDefault();
        this.togglePause();
      } else if (event.key.toLowerCase() === "r") {
        this.refreshFragment(true);
      } else if (event.key.toLowerCase() === "d") {
        this.cycleDebug();
      }
    });
  }

  togglePause() {
    this.playing = !this.playing;
    this.elements.pauseLabel.textContent = this.playing ? "Pause" : "Resume";
    this.elements.pauseButton.querySelector(".button-icon").textContent = this.playing ? "Ⅱ" : "▶";
    this.setRuntimeState(this.playing ? "live" : "paused");
  }

  cycleDebug() {
    this.debugMode = (this.debugMode + 1) % DEBUG_LABELS.length;
    this.elements.debugLabel.textContent = DEBUG_LABELS[this.debugMode];
  }

  setRuntimeState(state) {
    const labels = {
      live: "SHADER LIVE",
      paused: "PAUSED",
      compiling: "COMPILING",
      error: "COMPILE ERROR",
      "context-lost": "CONTEXT LOST"
    };
    this.elements.runtimePill.dataset.state = state;
    this.elements.runtimeLabel.textContent = labels[state] || state.toUpperCase();
  }

  showError(error) {
    const formatted = error instanceof ShaderCompileError
      ? error.format()
      : error instanceof Error
        ? `${error.name.toUpperCase()}\n${error.message}`
        : String(error);
    this.elements.errorLog.textContent = formatted;
    this.elements.error.classList.add("is-visible");
    this.elements.error.setAttribute("aria-hidden", "false");
  }

  hideError() {
    this.elements.error.classList.remove("is-visible");
    this.elements.error.setAttribute("aria-hidden", "true");
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const width = Math.max(1, Math.round(this.canvas.clientWidth * dpr));
    const height = Math.max(1, Math.round(this.canvas.clientHeight * dpr));
    this.dpr = dpr;

    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }

    this.gl.viewport(0, 0, width, height);
  }

  updateFps(now) {
    this.fps.frames += 1;
    const interval = now - this.fps.sampledAt;
    if (interval >= 600) {
      this.fps.value = Math.round((this.fps.frames * 1000) / interval);
      this.fps.frames = 0;
      this.fps.sampledAt = now;
      this.elements.fpsLabel.textContent = `${this.fps.value} FPS`;
    }
  }

  render(now) {
    if (this.contextLost) return;

    if (document.hidden || this.covered) {
      this.lastFrameAt = now;
      this.frameHandle = requestAnimationFrame((time) => this.render(time));
      return;
    }

    const delta = Math.min((now - this.lastFrameAt) / 1000, 0.05);
    this.lastFrameAt = now;
    if (this.playing && !document.hidden) this.elapsed += delta * this.motionScale;

    this.pointer.x += (this.pointerTarget.x - this.pointer.x) * 0.075;
    this.pointer.y += (this.pointerTarget.y - this.pointer.y) * 0.075;

    this.gl.useProgram(this.program);
    this.gl.bindVertexArray(this.vao);
    this.gl.uniform2f(this.uniforms.resolution, this.canvas.width, this.canvas.height);
    this.gl.uniform2f(this.uniforms.pointer, this.pointer.x, this.pointer.y);
    this.gl.uniform1f(this.uniforms.time, this.elapsed);
    this.gl.uniform1f(this.uniforms.tileSize, this.settings.tileSize * this.dpr);
    this.gl.uniform1f(this.uniforms.speed, this.settings.speed);
    this.gl.uniform1f(this.uniforms.direction, this.settings.direction * Math.PI / 180);
    this.gl.uniform1f(this.uniforms.waveWidth, this.settings.waveWidth);
    this.gl.uniform1f(this.uniforms.intensity, this.settings.intensity);
    this.gl.uniform1i(this.uniforms.debug, this.debugMode);
    this.gl.drawArrays(this.gl.TRIANGLES, 0, 3);

    this.updateFps(now);
    this.frameHandle = requestAnimationFrame((time) => this.render(time));
  }

  destroy() {
    cancelAnimationFrame(this.frameHandle);
    this.eventSource?.close();
    this.resizeObserver?.disconnect();
    if (this.program) this.gl?.deleteProgram(this.program);
    if (this.vao) this.gl?.deleteVertexArray(this.vao);
  }
}

function bindInterface() {
  const panel = document.querySelector("#lab-panel");
  const panelToggle = document.querySelector("#toggle-panel");
  const drawer = document.querySelector("#contract-drawer");
  const openButtons = [document.querySelector("#focus-target"), document.querySelector("#target-card")];
  const closeButtons = [document.querySelector("#drawer-scrim"), document.querySelector("#close-drawer")];

  panelToggle.addEventListener("click", () => {
    const collapsed = panel.classList.toggle("is-collapsed");
    panelToggle.querySelector("span").textContent = collapsed ? "+" : "−";
    panelToggle.setAttribute("aria-label", collapsed ? "Expand controls" : "Collapse controls");
  });

  const setDrawer = (open) => {
    drawer.classList.toggle("is-open", open);
    drawer.setAttribute("aria-hidden", String(!open));
    if (open) document.querySelector("#close-drawer").focus();
  };

  openButtons.forEach((button) => button.addEventListener("click", () => setDrawer(true)));
  closeButtons.forEach((button) => button.addEventListener("click", () => setDrawer(false)));
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && drawer.classList.contains("is-open")) setDrawer(false);
  });
}

async function main() {
  bindInterface();
  const harness = new TileShaderHarness(document.querySelector("#shader-canvas"));
  window.__ZIPZIP_TILE_HARNESS__ = harness;

  try {
    await harness.initialize();
    window.dispatchEvent(new CustomEvent("zipzip:harness-ready"));
  } catch (error) {
    const fatal = document.querySelector("#fatal-message");
    const log = document.querySelector("#fatal-log");
    fatal.classList.add("is-visible");
    fatal.setAttribute("aria-hidden", "false");
    log.textContent = error instanceof ShaderCompileError
      ? error.format()
      : error instanceof Error
        ? `${error.name}: ${error.message}`
        : String(error);
    console.error(error);
  }
}

main();
