vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;
  float m = tile.morph;
  vec4 state = mix(stateA, stateB, m);

  float focus = exp(-length(tile.gridUv - tile.pointer) * 8.0);
  float clock = tile.time * 0.27 + tile.seed * TAU + tile.phase * TAU;
  float shearX = 0.14 * sin(clock * 0.9);
  float shearY = -0.10 * cos(clock * 0.7);
  mat2 shear = mat2(1.0, shearY, shearX, 1.0);
  mat2 turn = rotate2d(sin(clock * 0.15 + stateB.x * 1.3 + state.y * 0.5) * 0.34);
  vec2 q = turn * (shear * p);

  vec2 plateScale = vec2(
    mix(0.72, 1.22, state.z),
    mix(0.72, 1.18, 1.0 - state.z)
  );
  q *= plateScale;

  float baseHalfX = mix(0.58, 0.84, state.w);
  float baseHalfY = mix(0.50, 0.78, state.x);
  vec2 plateHalf = vec2(baseHalfX, baseHalfY);
  vec2 plateAbs = abs(q) - plateHalf;
  float plateSdf = min(max(plateAbs.x, plateAbs.y), 0.0) + length(max(plateAbs, vec2(0.0)));

  float borderWidth = mix(0.018, 0.036, tile.wave + state.x * 0.22);
  float plateFrame = abs(plateSdf) - borderWidth;
  float edge = strokeMask(plateFrame, borderWidth * 0.9);

  float outerBody = fillMask(plateSdf);
  float innerBody = fillMask(
    min(max((abs(q) - plateHalf * vec2(0.72, 0.76)).x, (abs(q) - plateHalf * vec2(0.72, 0.76)).y))
  );
  float core = outerBody - (innerBody * 0.82);

  float ringMajor = abs(length(q) - mix(0.21, 0.46, state.y));
  float ringMajorLine = strokeMask(ringMajor, mix(0.010, 0.024, state.z));

  float ringMinor = abs(length(q) - mix(0.08, 0.23, state.w));
  float ringMinorLine = strokeMask(ringMinor, mix(0.006, 0.018, state.x));

  float latticeScale = mix(4.0, 12.0, stateB.y);
  vec2 latticeA = rotate2d(clock * 0.45 + stateA.w * 0.8) * q * latticeScale;
  vec2 latticeCellA = abs(fract(latticeA) - 0.5);
  float gridA = max(
    strokeMask(latticeCellA.x, mix(0.004, 0.012, state.z)),
    strokeMask(latticeCellA.y, mix(0.004, 0.012, state.z))
  );

  vec2 latticeB = rotate2d(clock * -0.67 + stateB.x * 1.7) * q * (latticeScale * 0.72);
  vec2 latticeCellB = abs(fract(latticeB + vec2(state.x * 0.37, state.y * 0.53)) - 0.5);
  float gridB = max(
    strokeMask(latticeCellB.x, mix(0.003, 0.010, state.y)),
    strokeMask(latticeCellB.y, mix(0.003, 0.010, state.y))
  );

  float diagonalA = strokeMask(abs(q.x + q.y - mix(-0.22, 0.22, state.x)), mix(0.008, 0.015, tile.wave));
  float diagonalB = strokeMask(abs(q.x - q.y - mix(-0.12, 0.12, state.z)), mix(0.008, 0.015, tile.wave));

  float details = max(max(ringMajorLine, ringMinorLine), max(diagonalA, diagonalB));
  float fabric = max(gridA, gridB) * outerBody;

  float depth = 1.0 - smoothstep(-0.09, 0.12, plateSdf);
  vec2 grad = vec2(dFdx(depth), dFdy(depth)) * u_tileSize * 0.7;
  vec3 normal = normalize(vec3(-grad, 1.0));

  vec3 light = normalize(vec3(
    -0.34 + 0.25 * cos(clock * 0.4 + state.y * TAU),
    0.48 + 0.16 * sin(clock * 0.31 + state.z * TAU),
    0.86
  ));
  vec3 view = vec3(0.0, 0.0, 1.0);
  float diffuse = 0.24 + 0.76 * clamp(dot(normal, light), 0.0, 1.0);
  float spec = pow(clamp(dot(normalize(normal + view), light), 0.0, 1.0), 56.0);

  vec3 plateTone = mix(vec3(0.058, 0.062, 0.067), vec3(0.25, 0.30, 0.34), state.x);
  vec3 copperInk = mix(vec3(0.78, 0.53, 0.30), vec3(0.96, 0.89, 0.73), state.y);
  vec3 rimTone = mix(vec3(0.15, 0.15, 0.17), vec3(0.43, 0.44, 0.47), m);

  vec3 color = plateTone * (0.42 + 0.6 * depth) * diffuse;
  color += rimTone * edge * (0.38 + 0.36 * tile.wave);
  color += copperInk * ringMajorLine * (0.60 + 0.25 * stateA.z);
  color += vec3(0.93, 0.86, 0.72) * ringMinorLine * 0.24;
  color += copperInk * fabric * (0.22 + 0.18 * focus);
  color += rimTone * details * (0.34 + 0.22 * stateB.w);
  color += vec3(1.0, 1.0, 0.95) * spec * (0.20 + 0.22 * stateA.w) * outerBody;
  color += vec3(0.78, 0.58, 0.31) * focus * 0.07;

  float alpha = outerBody * (0.57 + 0.33 * tile.wave);
  alpha += edge * 0.32;
  alpha += max(details, fabric) * 0.13;
  alpha += focus * 0.03;
  alpha = clamp(alpha, 0.0, 1.0);

  return vec4(clamp(color, 0.0, 1.0), alpha);
}
