const gallery = document.querySelector("#gallery");

class TileEffectPreview {
  static async create(manifest) {
    const response = await fetch(manifest.target.snapshot, { cache: "no-store" });
    const fragmentSource = await response.text();
    return new TileEffectPreview(fragmentSource);
  }

  constructor(fragmentSource) {
    this.fragmentSource = fragmentSource;
    this.surface = document.createElement("canvas");
    this.surface.width = 640;
    this.surface.height = 260;
    this.gl = this.surface.getContext("webgl2", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: "high-performance"
    });
    this.entries = [];
    this.startedAt = performance.now();
    this.lastFrame = 0;
    this.pointer = { x: 0.52, y: 0.48 };
    window.addEventListener("pointermove", (event) => {
      this.pointer.x = event.clientX / Math.max(window.innerWidth, 1);
      this.pointer.y = 1 - event.clientY / Math.max(window.innerHeight, 1);
    }, { passive: true });
  }

  buildFragment(functionSource) {
    const startMarker = "// ZIPZIP_TARGET_START: tileEffect";
    const endMarker = "// ZIPZIP_TARGET_END: tileEffect";
    const start = this.fragmentSource.indexOf(startMarker);
    const end = this.fragmentSource.indexOf(endMarker, start);
    const functionStart = this.fragmentSource.indexOf("vec4 tileEffect", start);
    if (start < 0 || end < 0 || functionStart < 0 || functionStart > end) throw new Error("Tile target not found");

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
    return `${this.fragmentSource.slice(0, functionStart)}${functionSource}${this.fragmentSource.slice(functionEnd)}`;
  }

  compile(type, source) {
    const shader = this.gl.createShader(type);
    this.gl.shaderSource(shader, source);
    this.gl.compileShader(shader);
    if (!this.gl.getShaderParameter(shader, this.gl.COMPILE_STATUS)) {
      this.gl.deleteShader(shader);
      throw new Error("Shader did not compile");
    }
    return shader;
  }

  createProgram(fragmentSource) {
    const vertexSource = `#version 300 es
precision highp float;
void main() {
  vec2 position = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(position * 2.0 - 1.0, 0.0, 1.0);
}`;
    const vertex = this.compile(this.gl.VERTEX_SHADER, vertexSource);
    let fragment;
    try {
      fragment = this.compile(this.gl.FRAGMENT_SHADER, fragmentSource);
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
      this.gl.deleteProgram(program);
      throw new Error("Shader did not link");
    }
    return program;
  }

  uniforms(program) {
    const location = (name) => this.gl.getUniformLocation(program, name);
    return {
      resolution: location("u_resolution"),
      pointer: location("u_pointer"),
      time: location("u_time"),
      tileSize: location("u_tileSize"),
      speed: location("u_speed"),
      direction: location("u_direction"),
      waveWidth: location("u_waveWidth"),
      intensity: location("u_intensity"),
      debug: location("u_debug")
    };
  }

  async add(output, canvas) {
    try {
      const response = await fetch(output.file, { cache: "no-store" });
      const functionSource = await response.text();
      const program = this.createProgram(this.buildFragment(functionSource.trim()));
      this.entries.push({
        canvas,
        context: canvas.getContext("2d"),
        program,
        uniforms: this.uniforms(program)
      });
    } catch {}
  }

  start() {
    if (!this.gl || this.entries.length === 0) return;
    requestAnimationFrame((time) => this.render(time));
  }

  render(now) {
    if (now - this.lastFrame < 1000 / 18) {
      requestAnimationFrame((time) => this.render(time));
      return;
    }
    this.lastFrame = now;
    const gl = this.gl;
    const elapsed = 1.7 + (now - this.startedAt) / 1000;
    gl.viewport(0, 0, this.surface.width, this.surface.height);

    for (const entry of this.entries) {
      gl.clearColor(0.0028, 0.0062, 0.0074, 1);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(entry.program);
      gl.uniform2f(entry.uniforms.resolution, this.surface.width, this.surface.height);
      gl.uniform2f(entry.uniforms.pointer, this.pointer.x, this.pointer.y);
      gl.uniform1f(entry.uniforms.time, elapsed);
      gl.uniform1f(entry.uniforms.tileSize, 48);
      gl.uniform1f(entry.uniforms.speed, 0.11);
      gl.uniform1f(entry.uniforms.direction, 32 * Math.PI / 180);
      gl.uniform1f(entry.uniforms.waveWidth, 0.13);
      gl.uniform1f(entry.uniforms.intensity, 1.0);
      gl.uniform1i(entry.uniforms.debug, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      entry.context.drawImage(this.surface, 0, 0, entry.canvas.width, entry.canvas.height);
    }
    requestAnimationFrame((time) => this.render(time));
  }
}

try {
  const response = await fetch("./manifest.json", { cache: "no-store" });
  const manifest = await response.json();
  document.querySelector("h1").textContent = manifest.request || "Results";
  document.querySelector("#meta").textContent = `${manifest.outputs.length} results · ${manifest.generation.model}`;

  const tileEffectRun = manifest.target.symbol === "tileEffect"
    && /\.glsl$/i.test(manifest.target.snapshot || "");
  const tilePreview = tileEffectRun ? await TileEffectPreview.create(manifest) : null;
  const previewLoads = [];

  for (const output of manifest.outputs) {
    const article = document.createElement("article");
    const label = document.createElement("span");
    label.textContent = `Candidate ${output.id}`;
    article.append(label);

    if (tilePreview) {
      const canvas = document.createElement("canvas");
      canvas.className = "shader-preview";
      canvas.width = 640;
      canvas.height = 260;
      article.append(canvas);
      previewLoads.push(tilePreview.add(output, canvas));
    } else if (output.kind === "image") {
      const image = document.createElement("img");
      image.src = output.file;
      image.alt = `Candidate ${output.id}`;
      article.append(image);
    } else if (output.kind === "html") {
      const frame = document.createElement("iframe");
      frame.src = output.file;
      frame.title = `Candidate ${output.id}`;
      frame.setAttribute("sandbox", "");
      article.append(frame);
    } else if (output.kind === "text") {
      const source = document.createElement("pre");
      fetch(output.file, { cache: "no-store" })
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

  await Promise.all(previewLoads);
  tilePreview?.start();
} catch {}

