vec4 tileEffect(TileContext tile) {
  vec4 a = tile.stateA;
  vec4 b = tile.stateB;
  vec2 uv = tile.uv * 2.0 - 1.0;
  float m = tile.morph;

  float time = tile.time;
  float orbit = time * 0.27 + a.w * 6.28318 + b.z * 2.0944;
  float spin = sin(time * 0.14 + b.x * 6.28318) * 0.34 + m * 0.28;

  float c = cos(orbit + spin);
  float s = sin(orbit + spin);
  vec2 p = mat2(c, -s, s, c) * uv;

  float angle = atan(p.y, p.x);
  float radius = length(p);

  vec2 focusVec = tile.gridUv - tile.pointer;
  float focus = exp(-dot(focusVec, focusVec) * 8.5);

  float laneOneR = 0.22 + 0.06 * (a.x - 0.5) + 0.018 * sin(angle * 3.0 + orbit + a.y * 6.28318);
  float laneOneW = 0.026 + 0.004 * a.z;
  float laneOne = abs(radius - laneOneR) - laneOneW;

  float laneTwoR = 0.44 + 0.05 * (b.y - 0.5) + 0.015 * cos(angle * 4.0 - orbit * 0.7);
  float laneTwoW = 0.02 + 0.006 * b.z;
  float laneTwo = abs(radius - laneTwoR) - laneTwoW;

  float plazaPulse = 0.065 + 0.02 * m + 0.015 * sin(angle * 6.0 + time * 0.42 + b.w * 6.28318);
  float plaza = radius - plazaPulse;
  float plazaWall = abs(abs(plaza) - 0.04) - 0.011 + 0.004 * tile.wave;

  float procession = 1.0;
  for (int i = 0; i < 8; i++) {
    float id = float(i) / 8.0;
    float segment = id * 6.28318 + orbit * 1.3 + a.w * 2.0;
    float station = 0.31 + 0.10 * b.x + 0.028 * sin(segment * 1.7 + time * 0.18);
    float bead = length(p - station * vec2(cos(segment), sin(segment))) - (0.035 + 0.008 * (1.0 - m));
    procession = min(procession, bead);
  }

  float civic = min(min(laneOne, laneTwo), min(plazaWall, procession));
  float avenue = abs(sin(5.0 * angle + orbit * 1.2 + 3.0 * m + 2.0 * focus) - 0.15 * focus);
  float avenueField = abs(radius * avenue - 0.28) - 0.06;

  float baseForm = min(civic, avenueField);

  float fill = 1.0 - smoothstep(-0.012, 0.028, baseForm);
  float ridge = 1.0 - smoothstep(0.0, 0.018, abs(baseForm));
  float center = exp(-radius * 16.0) * (0.45 + 0.35 * focus);

  float microSeed = fract(sin(dot(floor((p + 1.0) * 7.5), vec2(17.0, 43.0))) * 43758.5453);
  float grain = (microSeed - 0.5) * 0.08 * (0.5 + 0.5 * tile.wave);

  vec2 n2 = vec2(dFdx(baseForm), dFdy(baseForm));
  vec3 normal = normalize(vec3(-n2 * 2.2, 1.0));

  vec3 lightDir = normalize(vec3(
    0.36 + 0.24 * sin(time * 0.18 + b.w * 6.28318),
    0.44 + 0.20 * cos(time * 0.22 + a.w * 6.28318),
    1.0
  ));
  float lambert = clamp(dot(normal, lightDir), 0.0, 1.0);
  float gloss = pow(clamp(dot(normalize(vec3(0.0, 0.0, 1.0) + normal * 0.35), lightDir), 0.0, 1.0), 34.0);

  vec3 earth = mix(vec3(0.18, 0.09, 0.04), vec3(0.42, 0.31, 0.18), a.z);
  vec3 clay = mix(vec3(0.10, 0.24, 0.28), vec3(0.22, 0.48, 0.66), b.z);
  vec3 brass = mix(vec3(0.68, 0.46, 0.18), vec3(0.91, 0.81, 0.56), m);
  vec3 city = mix(earth, clay, smoothstep(0.0, 1.0, 0.5 + 0.5 * sin(angle * 2.5 + time * 0.15)));

  vec3 color = mix(city, brass, fill * 0.22 + ridge * 0.18);
  color += lambert * vec3(0.35, 0.28, 0.18) * (0.35 + 0.7 * fill);
  color += (1.0 - abs(baseForm)) * vec3(0.06, 0.02, 0.01) * ridge * (0.5 + 0.5 * focus);
  color += vec3(1.0, 0.88, 0.62) * gloss * 0.18 * (0.4 + 0.6 * m);
  color += vec3(0.18, 0.10, 0.05) * center * 0.35;
  color += vec3(1.0, 0.72, 0.30) * exp(-abs(baseForm) * 16.0) * focus * 0.16;
  color += grain * vec3(1.0, 0.86, 0.66);

  color *= 1.1;
  color += 0.02;
  color = clamp(color, vec3(0.0), vec3(1.0));

  float alpha = fill * 0.76 + ridge * 0.24 + center * 0.1 + 0.02 * focus;
  alpha *= 0.78 + 0.22 * tile.wave + 0.12 * m;
  alpha = clamp(alpha, 0.0, 1.0);

  return vec4(color, alpha);
}
