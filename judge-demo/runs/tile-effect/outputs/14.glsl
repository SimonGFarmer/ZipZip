vec4 tileEffect(TileContext tile) {
  vec2 uv = tile.uv;
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;
  vec4 mixed = mix(stateA, stateB, tile.morph);

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerGlow = exp(-pointerDistance * 7.0);

  float drift = sin(tile.time * 0.32 + tile.seed * TAU) * 0.011;
  uv += vec2(drift, -drift * 0.72);
  uv = rotate2d(drift * 2.0) * uv;

  float tileRadius = mix(0.032, 0.068, mixed.y);
  float tileSdf = sdRoundBox(uv, vec2(0.993), tileRadius);
  float tileMask = fillMask(tileSdf);
  float tileRim = strokeMask(tileSdf, mix(0.024, 0.008, mixed.w));

  float flipAxis = mix(-0.98, 1.02, mixed.x * 0.5 + mixed.y * 0.5) + tile.seed * 0.52 - 0.26;
  vec2 local = rotate2d(flipAxis + pointerGlow * 0.20) * uv;
  local = rotate2d((tile.morph - 0.5) * tile.wave * 1.40) * local;

  float seamCenter = (tile.morph - 0.5) * 2.20;
  float seamSdf = local.x - seamCenter;
  float seamHalf = mix(0.070, 0.016, tile.wave);
  float seamSplit = smoothstep(-seamHalf, seamHalf, -seamSdf);
  float splitMask = mix(tile.morph, seamSplit, tile.wave);

  float flipAngle = tile.wave * 1.25;
  float sideSign = splitMask * 2.0 - 1.0;
  float hinge = exp(-abs(seamSdf) * 2.4);
  float tilt = sin(flipAngle) * (1.0 + 0.35 * hinge) * sideSign;
  float rise = local.y * 0.32 * tile.wave;
  vec3 normal = normalize(vec3(tilt, rise, max(0.08, cos(flipAngle))));
  normal.xy += vec2(local.y, -local.x) * 0.12 * mixed.z * tile.wave;

  vec3 materialA = mix(vec3(0.18, 0.32, 0.42), vec3(0.84, 0.90, 1.00), stateA.w);
  vec3 materialB = mix(vec3(0.24, 0.20, 0.16), vec3(1.00, 0.95, 0.68), stateB.w);
  materialA = mix(materialA, vec3(0.07, 0.08, 0.10), 0.55 * stateA.z);
  materialB = mix(materialB, vec3(0.40, 0.42, 0.38), 0.40 * stateB.x);
  vec3 material = mix(materialA, materialB, splitMask);

  vec2 emblem = rotate2d((tile.seed + tile.time * 0.22) * TAU) * local;
  float circle = sdCircle(emblem, mix(0.23, 0.41, mixed.y));
  float diamond = sdDiamond(emblem * vec2(1.05, 0.88), mix(0.18, 0.54, mixed.w));
  float line = softMin(circle, diamond, 0.12);
  float etch = strokeMask(line, mix(0.018, 0.010, mixed.z));
  float fillEtch = fillMask(-line) * (0.10 + 0.40 * tile.wave);

  vec3 accent = vec3(0.75, 0.95, 1.00) * etch * (0.25 + 0.75 * mixed.z)
    + vec3(0.18, 0.16, 0.12) * fillEtch;

  vec3 lightDir = normalize(vec3(
    -0.34 + 0.18 * sin(tile.time * 0.18),
    0.62 + 0.10 * cos(tile.time * 0.14 + tile.seed * TAU),
    0.80
  ));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfDir = normalize(lightDir + viewDir);

  float diffuse = max(dot(normal, lightDir), 0.0);
  float specular = pow(max(dot(normal, halfDir), 0.0), mix(28.0, 84.0, mixed.w));

  float seamLight = strokeMask(seamSdf, mix(0.05, 0.015, tile.wave));
  float flipSheen = pow(saturate(sideSign * 0.5 + 0.5), 3.0);

  vec3 color = material * (0.62 + 0.38 * diffuse);
  color += vec3(0.95, 1.00, 0.98) * specular * (0.12 + 0.32 * tile.wave + tile.morph * 0.25);
  color += vec3(0.10, 0.16, 0.20) * tileRim;
  color += accent * (0.38 + 0.62 * mixed.x);
  color += vec3(0.62, 0.86, 1.00) * seamLight * (0.45 + 0.45 * tile.wave);
  color += vec3(0.30, 0.38, 0.46) * flipSheen * tile.wave * 0.45;
  color += vec3(0.40, 0.60, 0.82) * pointerGlow * 0.24;

  float surface = exp(-abs(tileSdf) * 12.0);
  color *= (0.86 + surface * 0.16);

  float alpha = saturate(tileMask * (0.86 + tile.wave * 0.10) + seamLight * 0.08 + tileRim * 0.06);
  return vec4(max(color, vec3(0.0)), alpha);
}
