vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv * 2.0 - 1.0;
  float m = tile.morph;
  vec4 a = tile.stateA;
  vec4 b = tile.stateB;

  float n = tile.seed * TAU;
  float t = tile.time;
  float phase = tile.phase * TAU;
  float focus = exp(-length(tile.gridUv - tile.pointer) * 8.0);

  vec2 q = p + 0.16 * vec2(
    sin(t * 0.6 + p.y * 3.2 + b.x * TAU),
    cos(t * 0.7 + p.x * 3.8 + a.x * TAU)
  );

  float spin = mix((a.w - 0.5) * 1.1, (b.w - 0.5) * 1.1, m)
    + (a.y - b.y) * 0.9
    + (focus - 0.45) * 0.9;
  float c = cos(spin);
  float s = sin(spin);
  q = mat2(c, -s, s, c) * q;

  q *= vec2(1.0 + 0.12 * tile.wave, 1.0 - 0.12 * tile.wave);

  float fold = smoothstep(-0.35, 0.35, sin(n + t * 0.5 + phase + m * 6.2831));
  q.x = mix(q.x, -q.x, fold);
  q.y += (mix(0.15, -0.15, 0.5 + 0.5 * sin(t * 0.3 + a.z * TAU)) - 0.5) * pow(abs(q.x), 1.2);

  float a0 = atan(q.y, q.x);
  float radius = length(q);
  float sector = fract(a0 / TAU * (5.0 + 2.0 * a.z) + n * 0.23 + t * 0.04);
  float saw = abs(sector - 0.5) * 2.0;

  float tooth = sin(a0 * 7.0 + t * 1.2 + saw * 4.0 + b.y * TAU);
  float ringR = mix(0.28, 0.42, m) + 0.05 * tile.wave + 0.03 * focus + 0.04 * tooth;
  float ring = abs(radius - ringR - 0.02 * tooth) - (0.032 + 0.012 * b.z);

  float seam = abs(q.x * 0.9 + 0.08 * sin(q.y * 9.0 + t * 0.8 + b.w * TAU));
  seam = abs(seam) - (0.12 + 0.06 * m);
  float pin = abs(q.y - 0.34 * cos(a0 * 3.0 + n + t * 0.5 + m * PI));
  pin = pin - (0.025 + 0.02 * a.x);

  float inversion = 0.5 + 0.5 * sin(t * 0.3 + a.z * TAU + phase);
  float stroke = max(
    1.0 - smoothstep(0.0, 0.022, abs(ring)),
    0.5 * (1.0 - smoothstep(0.0, 0.022, abs(seam)))
  );
  float core = 1.0 - smoothstep(0.0, 0.08, abs(radius));
  float cavity = 1.0 - smoothstep(0.0, 0.035, abs(pin));

  float body = max(stroke, 0.35 * core);
  body = mix(body, 1.0 - body, step(0.5, inversion) * (0.6 + 0.4 * focus));
  body = clamp(body * (0.75 + 0.5 * cavity) - 0.05 * ring, 0.0, 1.0);
  body *= 1.0 - smoothstep(0.95, 1.0, max(abs(p.x), abs(p.y)));

  float glow = exp(-abs(radius - ringR) * 20.0) * (0.25 + 0.75 * focus);
  float cut = exp(-abs(seam) * 22.0) * (0.3 + 0.7 * b.y);

  vec2 grad = vec2(dFdx(body), dFdy(body));
  vec3 normal = normalize(vec3(-grad, 0.85 + 0.25 * tile.wave));

  vec3 light = normalize(vec3(
    0.5 + 0.5 * sin(t * 0.37 + b.z * TAU),
    0.7 + 0.3 * cos(t * 0.29 + a.y * TAU),
    1.0
  ));
  float diffuse = 0.15 + 0.85 * saturate(dot(normal, light));
  float rim = pow(1.0 - saturate(dot(normal, vec3(0.0, 0.0, 1.0))), 2.0);
  float spec = pow(
    saturate(dot(reflect(-light, normal), vec3(0.0, 0.0, 1.0))),
    28.0
  );

  vec3 paper = vec3(0.10, 0.08, 0.04);
  vec3 cobalt = vec3(0.20, 0.32, 0.66);
  vec3 mint = vec3(0.18, 0.75, 0.72);
  vec3 ink = vec3(0.95, 0.22, 0.50);
  vec3 accent = mix(vec3(1.0, 0.55, 0.16), vec3(0.90, 0.80, 0.95), 0.5 + 0.5 * sin(phase + q.x * 8.0 + t * 0.2));

  vec3 base = mix(paper, mix(cobalt, mint, 0.5 + 0.5 * sin(a.z * TAU + q.y * 6.0)), saturate(a.z + a.w));
  vec3 color = base * diffuse;
  color = mix(color, accent, smoothstep(0.0, 1.0, stroke));
  color += vec3(0.20, 0.10, 0.35) * glow * (0.4 + m);
  color += vec3(0.90, 0.85, 1.0) * cut * 0.45;
  color += accent * spec * 0.55 * diffuse;
  color += 0.12 * accent * body * rim;
  color += ink * glow * 0.08 * a.x;

  float alpha = clamp(body * (0.45 + 0.4 * focus) + glow * 0.85 + cut * 0.65, 0.0, 1.0);

  return vec4(clamp(color, vec3(0.0), vec3(1.0)), saturate(alpha));
}
