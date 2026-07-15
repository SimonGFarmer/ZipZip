vec4 tileEffect(TileContext tile) {
  vec2 p = (tile.uv - 0.5) * 2.0;
  float m = tile.morph;

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float gravity = exp(-pointerDistance * 8.0);
  float seedClock = tile.seed * TAU;

  float spin = seedClock * 0.3
    + 0.22 * sin(tile.time * 0.19 + tile.stateA.w * TAU)
    + 0.14 * (0.5 - m);
  float c = cos(spin);
  float s = sin(spin);
  mat2 baseRot = mat2(c, -s, s, c);
  vec2 q = baseRot * (p + 0.10 * gravity * (tile.pointer - 0.5));

  float wave = 0.5 + 0.5 * sin(tile.time * 0.4 + tile.phase * TAU + seedClock);
  float scale = mix(1.15, 2.45, wave * tile.wave);
  vec2 u = q * scale;

  vec2 a = vec2(1.0, 1.0);
  float tess = 0.0;
  for (int i = 0; i < 4; i++) {
    float f = (float(i) + 1.0);
    float ph = seedClock + tile.time * (0.13 + 0.09 * f) + tile.phase * f;
    float aoff = 0.45 + 0.12 * sin(ph);
    float k = 6.0 + 2.4 * f;
    vec2 w = abs(fract((u * k) - 0.5) - 0.5);
    float lane = min(w.x, w.y) * 1.8 - aoff;
    float r = 0.16 + 0.03 * sin(ph + 3.0 * w.x * w.y);
    tess += exp(-abs(lane) * (18.0 - 2.8 * f)) * (0.38 / f);

    float a1 = 0.75 + 0.18 * (tile.stateA.x * 2.0 - 1.0);
    a = mat2(cos(a1), -sin(a1), sin(a1), cos(a1)) * (a * (1.0 - 0.18 * f) + 0.32 * r * sign(u));
    u = abs(u) - 0.22 + 0.06 * sin(ph + u.x * 3.0 - u.y * 2.0);
    u = a + 0.3 * vec2(cos(ph), sin(ph)) * (0.5 + 0.5 * sin(u.x * 4.0 + u.y * 5.0));
  }

  float r = length(q);
  float theta = atan(q.y, q.x);
  float coil = 0.43 + 0.11 * sin(5.5 * theta + 2.2 * sin(q.x * 6.0 + tile.time * 0.7 + seedClock));
  float shell = exp(-abs(r - coil) * 24.0);
  float voidPulse = 1.0 - smoothstep(0.04, 0.22, abs(r - mix(0.58, 0.31, tile.stateB.z)));

  float lattice = clamp(0.4 + 0.6 * (tess * 0.7 + shell * 0.8), 0.0, 1.0);
  float seam = abs(sin(7.0 * q.x + 7.0 * q.y + 3.6 * tile.time + seedClock));
  float interference = 0.38 * exp(-pow(seam - 0.5, 2.0) * 18.0) * (0.25 + 0.75 * voidPulse);

  float body = clamp(lattice + interference, 0.0, 1.0);
  float edge = clamp(abs(tess - 0.62) * 1.95 + 0.30 * shell, 0.0, 1.0);
  edge = 1.0 - smoothstep(0.06, 0.0, edge);
  float inner = body * (0.5 + 0.5 * sin(tile.time * 0.9 + theta * 3.2 + seedClock + tile.wave * TAU));

  float height = body * 0.72 + edge * 0.22 + inner * 0.16;
  vec2 grad = vec2(dFdx(height), dFdy(height));
  vec3 normal = normalize(vec3(-grad * 1.6, 1.0));

  vec3 light = normalize(vec3(
    0.36 * sin(tile.time * 0.11 + seedClock) + 0.22,
    0.64 + 0.22 * cos(tile.time * 0.15 + tile.stateA.x * TAU),
    0.92
  ));
  float diff = 0.18 + 0.82 * clamp(dot(normal, light), 0.0, 1.0);
  vec3 view = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(light + view);
  float spec = pow(max(dot(normal, halfVec), 0.0), 28.0) * body;

  vec3 abyss = mix(vec3(0.03, 0.02, 0.07), vec3(0.06, 0.11, 0.16), tile.stateA.y);
  vec3 plasma = mix(vec3(0.86, 0.48, 0.22), vec3(0.26, 0.78, 0.95), 0.5 + 0.5 * sin(seedClock));
  vec3 glass = mix(vec3(0.73, 0.35, 0.76), vec3(0.26, 0.98, 0.91), 0.5 + 0.5 * cos(tile.stateB.y * TAU + tile.wave * TAU));

  vec3 base = mix(abyss, glass, body);
  vec3 tint = mix(plasma, vec3(0.97, 0.98, 0.62), m);
  vec3 accent = mix(vec3(0.07, 0.10, 0.16), tint, 0.35 + 0.35 * seam * (0.5 + 0.5 * sin(tile.time + seedClock)));

  vec3 color = base;
  color = mix(color, tint, 0.22 * edge);
  color = mix(color, vec3(0.0), 0.14 * (1.0 - body));
  color = mix(color, accent, 0.30 * inner);
  color *= (0.55 + 0.45 * diff);
  color += 0.18 * spec * vec3(0.96, 0.98, 0.98);
  color += 0.06 * body * (0.2 + gravity);

  float alpha = 0.22 + 0.78 * body + 0.18 * edge + 0.08 * gravity;
  alpha *= 0.95 + 0.05 * m + 0.04 * sin(tile.time + tile.phase * TAU);
  return vec4(clamp(color, 0.0, 1.0), clamp(alpha, 0.0, 1.0));
}
