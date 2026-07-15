vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec2 gv = tile.gridUv;
  vec2 pointer = tile.pointer;

  float wave = tile.wave;
  float phase = tile.phase;
  float morph = tile.morph;
  float t = tile.time * 0.23;
  float spin = t + tile.seed * 2.71;

  vec2 focusVec = gv - pointer;
  float focus = exp(-dot(focusVec, focusVec) * 7.5);
  float dial = 0.5 + 0.5 * sin(phase * TAU);

  float cs = cos(spin + 0.28 * phase + tile.stateA.x * TAU);
  float sn = sin(spin + 0.31 * phase + tile.stateB.y * TAU);
  mat2 orbit = mat2(cs, -sn, sn, cs);

  vec2 a = orbit * (p * (0.9 + 0.18 * tile.stateA.y));
  vec2 q = a + vec2(
    0.14 * sin(3.6 * t + 1.3 * a.y + 2.0 * tile.stateB.z),
    0.14 * cos(3.1 * t + 1.1 * a.x + 2.0 * tile.stateA.z)
  );

  vec2 periodic = fract((q * 3.6) + 0.5 * morph) - 0.5;
  float grid = 1.0 - min(abs(periodic.x), abs(periodic.y));
  float axis = smoothstep(0.42, 0.50, grid);

  float angle = atan(q.x, q.y) / TAU + 0.55;
  float sector = 1.0 - smoothstep(0.44, 0.50, abs(fract(angle * (7.0 + 3.0 * tile.stateB.x) + 0.25 * spin) - 0.5));

  float r = length(q);
  float orbitCore = sin(TAU * r * 3.8 + t + tile.stateA.w * TAU) * 0.03;
  float orbitField = abs(r - (0.32 + 0.12 * tile.stateA.y + orbitCore));
  float outerRing = exp(-orbitField * 34.0);
  float innerRing = exp(-abs(r - 0.16) * 58.0) * 0.8;

  vec2 chord = vec2(
    a.x + 0.25 * sin(a.y * 5.0 + 2.4 * spin + tile.stateB.w * TAU),
    a.y + 0.25 * cos(a.x * 5.0 + 1.7 * spin + tile.stateA.w * TAU)
  );
  float chordLine = 1.0 - smoothstep(0.008, 0.022, abs(chord.y));

  float lattice = axis * mix(0.35, 1.0, wave);
  float spokes = sector * (0.18 + 0.82 * dial);
  float shells = mix(innerRing, outerRing, 0.62 + 0.38 * sin(phase * PI));

  float core = 0.55 * shells + 0.25 * chordLine + 0.20 * lattice + 0.40 * spokes;
  float body = clamp(core, 0.0, 1.0);
  float edge = clamp(1.0 - core, 0.0, 1.0);
  float edgePulse = smoothstep(0.0, 0.25, edge * edge);

  float depth = clamp(body * (0.86 + 0.14 * focus) + edgePulse * 0.06 + 0.02 * morph, 0.0, 1.0);
  vec2 grad = vec2(dFdx(depth), dFdy(depth));
  vec3 normal = normalize(vec3(-grad.x * 0.92, -grad.y * 0.92, 1.0));

  vec3 cool = vec3(0.91, 0.90, 0.88);
  vec3 voidTone = vec3(0.03, 0.03, 0.08);
  vec3 accent = vec3(0.95, 0.46, 0.16);
  vec3 altAccent = vec3(0.07, 0.86, 0.76);

  vec3 lightDir = normalize(vec3(
    -0.52 + 0.22 * sin(t + tile.stateA.x * TAU),
    0.28 + 0.22 * cos(t + tile.stateB.y * TAU),
    1.0
  ));

  float diffuse = 0.35 + 0.65 * clamp(dot(normal, lightDir), 0.0, 1.0);
  float rim = pow(clamp(1.0 - max(0.0, normal.z), 0.0, 1.0), 2.4);

  vec3 base = mix(voidTone, cool, depth);
  vec3 ink = mix(accent, altAccent, morph);

  vec3 color = base;
  color = mix(color, ink, 0.14 * axis + 0.22 * chordLine + 0.10 * focus);
  color += ink * (0.28 * body + 0.22 * sector * (0.5 + focus));
  color += cool * 0.18 * edgePulse * (0.5 + 0.5 * dial);
  color *= diffuse;
  color += accent * (0.10 + 0.30 * rim) * shells * (0.6 + 0.4 * focus);
  color += vec3(0.88, 0.84, 0.76) * 0.06 * abs(grad.x + grad.y) * focus;

  float alpha = 0.72 * body + 0.14 * shells + 0.11 * chordLine + 0.10 * axis + 0.06 * focus;
  alpha = clamp(alpha, 0.0, 1.0);

  return vec4(clamp(color, 0.0, 1.0), alpha);
}
