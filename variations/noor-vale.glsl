vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv - 0.5;
  float m = tile.morph;

  vec2 seed = tile.gridUv - tile.pointer;
  float focus = exp(-dot(seed, seed) * 14.0);

  float slowClock = tile.time * 0.09;
  float driftA = sin(slowClock + tile.seed * 6.28318);
  float driftB = cos(slowClock * 1.7 + tile.stateB.y * 6.28318);
  float torsion = 0.55 * tile.stateA.x + 0.33 * tile.stateB.x + 0.12 * driftA;

  float c = cos(torsion);
  float s = sin(torsion);
  vec2 q = mat2(c, -s, s, c) * p;
  q.x *= mix(0.72, 1.34, m);
  q.y *= mix(1.26, 0.84, 1.0 - m);
  q += 0.03 * vec2(driftA, driftB);

  float angle = atan(q.y, q.x);
  float radius = length(q);

  float orbitA = radius - (0.34 + 0.08 * sin(angle * 6.0 + slowClock + tile.phase));
  float orbitCore = radius - (0.19 + 0.05 * cos(angle * 3.0 + tile.seed * 2.0 + slowClock * 0.7));
  float petal = abs(0.85 * angle + 1.8 * sin(radius * 8.0 + slowClock + tile.stateA.w * 6.28318));

  float veil = sin(angle * 10.0 + slowClock * 1.4 + tile.stateA.z * 6.28318) * 0.5
    + cos(angle * 6.0 - slowClock * 0.9 + tile.stateB.z * 6.28318) * 0.25;
  float runicLattice = sin(radius * 26.0 - tile.time * 0.35 + tile.stateB.w * 6.28318 + tile.seed * 12.0) * 0.15;

  float ring = 1.0 - smoothstep(0.0, 0.024, abs(orbitA + runicLattice + 0.005 * veil));
  float sigil = 1.0 - smoothstep(0.0, 0.030, abs(orbitCore + 0.028 * sin(petal + tile.wave * 3.14)));
  float lattice = 0.55 + 0.45 * sin(8.0 * angle + tile.stateA.y * 6.28318 + radius * 14.0 + 0.4 * sin(radius * 36.0 - slowClock));
  float stitch = 1.0 - smoothstep(0.32, 0.36, abs(cos(5.0 * angle + slowClock * 1.1) + radius * 3.2));
  float seam = abs(sin(angle * 7.0 + radius * 18.0 + tile.stateB.y * 6.28318));

  float skin = mix(0.62, 0.38, m) * ring + 0.46 * sigil + 0.24 * stitch + 0.18 * seam;
  float glow = 0.34 * exp(-abs(orbitA) * 9.0) + 0.21 * exp(-abs(orbitCore) * 16.0);
  float membrane = clamp(1.0 - smoothstep(0.52, 0.74, radius), 0.0, 1.0);
  float body = clamp(skin * membrane, 0.0, 1.0);

  float heightField = body + 0.22 * ring * lattice + 0.18 * sigil + 0.10 * glow + 0.24 * focus * exp(-radius * 8.0);
  vec2 grad = vec2(dFdx(heightField), dFdy(heightField));
  vec3 normal = normalize(vec3(-grad * 1.1, 1.0));

  vec3 key = normalize(vec3(-0.28 + 0.46 * sin(tile.time * 0.17 + tile.seed), 0.38 + 0.14 * cos(tile.time * 0.11 + tile.stateA.w), 1.0));
  float incidence = max(0.0, dot(normal, key));
  float rim = pow(max(0.0, 1.0 - dot(normalize(vec3(q, 1.0)), key)), 2.0);

  vec3 abyss = vec3(0.05, 0.04, 0.07);
  vec3 resin = vec3(0.58, 0.29, 0.16);
  vec3 obsidian = vec3(0.11, 0.24, 0.32);
  vec3 ash = vec3(0.36, 0.44, 0.52);

  float ritual = 0.5 + 0.5 * sin(tile.stateA.x * 6.28318 + tile.stateB.y * 6.28318 + tile.phase * 6.28318);
  vec3 base = mix(abyss, obsidian, clamp(0.4 + 0.6 * (radius * 1.1 + m * 0.5), 0.0, 1.0));
  vec3 flame = mix(resin, ash, clamp(0.45 + 0.55 * focus + 0.25 * tile.wave, 0.0, 1.0));
  vec3 color = mix(base, flame, clamp(0.45 * ring + 0.20 * sigil + 0.25 * focus, 0.0, 1.0));
  color *= 0.5 + 0.9 * incidence + 0.08 * rim;
  color += vec3(0.12, 0.10, 0.08) * glow;
  float ember = 1.0 - smoothstep(0.0, 0.03, abs(sin(11.0 * angle + 8.0 * radius + slowClock + 2.4 * ritual)));
  color += vec3(0.96, 0.72, 0.46) * (0.06 + 0.30 * ember * clamp(0.35 + 0.2 * heightField, 0.0, 1.0));
  color += vec3(0.16, 0.22, 0.34) * (0.5 + 0.5 * stitch) * clamp(1.0 - radius, 0.0, 1.0);

  float alpha = clamp(
    0.22 + 0.60 * body + 0.18 * ring + 0.15 * sigil + 0.20 * glow,
    0.0,
    1.0
  );
  alpha *= 0.8 + 0.2 * tile.wave;

  return vec4(clamp(color, vec3(0.0), vec3(1.0)), alpha);
}
