vec4 tileEffect(TileContext tile) {
  vec2 p = (tile.uv - 0.5) * 2.0;
  float m = tile.morph;

  float pointer = exp(-dot(tile.gridUv - tile.pointer, tile.gridUv - tile.pointer) * 12.0);
  float weather = 0.45 + 0.35 * sin(tile.time * 0.17 + tile.seed * 6.28318) + 0.2 * tile.wave;
  float spin = (tile.stateA.x - 0.5) * 1.05 + (tile.stateB.y - 0.5) * 0.7 + weather * 0.2 + pointer * 0.4;
  float c = cos(spin);
  float s = sin(spin);
  vec2 q = mat2(c, -s, s, c) * p * (1.0 + 0.06 * tile.stateA.y);

  float anis = 1.0 + 0.14 * sin(tile.stateB.z * 6.28318 + tile.phase);
  q.x *= anis;

  float a = atan(q.y, q.x);
  float rad = length(q);
  float tear = 0.06 * sin(a * 9.0 + tile.time * 0.26 + tile.seed * 4.2) * sin(a * 4.0 - tile.time * 0.11 + tile.stateA.w * 6.28318);
  float shell = 0.42 + 0.065 * (tile.stateA.z - 0.5) + tear + 0.018 * m;
  float pocket = rad - shell;

  vec2 mark = q + 0.11 * vec2(
    sin(a * 7.0 + tile.stateB.x * 6.28318 + tile.time * 0.18),
    cos(a * 5.0 + tile.stateA.w * 6.28318 - tile.time * 0.13)
  );
  float scar = length(mark) - (0.28 + 0.05 * (tile.stateB.y - 0.5));

  vec2 gn = floor((p + vec2(0.5)) * 14.0) + tile.seed * 23.3;
  float grain = fract(sin(dot(gn, vec2(12.9898, 78.233))) * 43758.5453);
  float paper = smoothstep(0.0, 1.0, grain);

  float shape = min(pocket, scar);
  float field = -shape + 0.012 * (paper - 0.5) + 0.016 * (m - 0.5) * cos(a * 6.0 + tile.wave * 4.0);

  float body = 1.0 - smoothstep(-0.017, 0.016, shape);
  float edge = smoothstep(0.0, 0.022, abs(shape));
  float fracture = smoothstep(0.28, 0.0, abs(shape - 0.03));
  float worn = body * (1.0 - 0.35 * fracture) + edge * 0.5;

  float inkNoise = sin((q.x + q.y * 2.1) * 42.0 + tile.seed * 5.3 + tile.time * 0.35);
  float inkFlow = pow(max(0.0, 0.5 + 0.5 * inkNoise), 3.0) * (0.5 + 0.5 * m);
  float emboss = exp(-abs(field) * 28.0) * (0.38 + 0.24 * pointer);

  float h = (worn * 0.55 + emboss * 0.45) - 0.045 * inkFlow;
  vec2 n2 = vec2(dFdx(h), dFdy(h));
  vec3 n = normalize(vec3(-n2 * 0.8, 1.0));

  vec3 sun = normalize(vec3(
    -0.25 + 0.22 * sin(tile.time * 0.18 + tile.phase * 6.28318),
    0.35 + 0.12 * cos(tile.seed * 4.0 + tile.time * 0.11),
    0.90
  ));
  float lum = clamp(dot(n, sun), 0.0, 1.0);
  float sheen = pow(max(0.0, dot(normalize(vec3(0.0, 0.0, 1.0) + n * 0.35), sun)), 26.0) * body;

  vec3 fiber = mix(vec3(0.89, 0.82, 0.69), vec3(0.58, 0.45, 0.31), tile.stateA.z);
  vec3 oxidation = mix(vec3(0.22, 0.16, 0.10), vec3(0.19, 0.29, 0.24), tile.stateB.z);
  vec3 bruise = mix(vec3(0.10, 0.08, 0.06), vec3(0.45, 0.55, 0.38), tile.stateB.y);

  vec3 base = mix(fiber, oxidation, 0.28 + 0.33 * sin(tile.time * 0.09 + tile.stateB.w * 6.28318));
  vec3 tint = mix(bruise, vec3(0.95, 0.86, 0.61), m);
  vec3 color = base;
  color = mix(color, tint, 0.25 * pointer + 0.18 * wear);
  color *= (0.55 + 0.85 * lum + 0.12 * edge);
  color += vec3(0.08, 0.05, 0.02) * emboss * 0.8;
  color += vec3(0.45, 0.31, 0.13) * inkFlow * edge * (0.55 + pointer);
  color += vec3(1.0) * sheen * 0.22 * (0.7 + weather * 0.3);
  color = clamp(color, vec3(0.0), vec3(1.0));

  float alpha = clamp(worn * (0.62 + 0.30 * pointer) + edge * 0.25 + emboss * 0.14, 0.0, 1.0);
  alpha *= (0.55 + 0.45 * weather);

  return vec4(color, alpha);
}
