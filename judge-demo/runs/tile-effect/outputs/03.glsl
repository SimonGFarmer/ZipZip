vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;

  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);
  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerGlow = exp(-pointerDistance * 6.0);

  float flipAngle = morph * PI;
  float faceForward = 0.5 + 0.5 * cos(flipAngle);
  float compress = abs(cos(flipAngle));
  float sweep = sin(flipAngle);

  float turnAxis = mix(0.0, TAU, fract(stateA.x * 3.17 + stateB.y * 5.11 + tile.seed * 1.57));
  float localSpin = mix(-0.7, 0.9, stateA.z);
  mat2 axisTo = rotate2d(turnAxis);
  mat2 axisFrom = rotate2d(-turnAxis);

  vec2 local = axisTo * rotate2d(localSpin + 0.42 * sin(tile.time * 0.25 + stateA.w * TAU)) * p;
  local.x *= mix(0.12, 1.0, compress);
  local.x += sweep * (1.0 - compress) * (0.42 + 0.16 * sin(tile.seed * TAU));
  local.y += (1.0 - compress) * 0.16 * cos(turnAxis + wave * TAU);
  local.y += mix(-0.08, 0.08, stateA.y) * sweep * sweep;
  p = axisFrom * local;

  float borderSdf = sdRoundBox(p, vec2(0.94, 0.94), 0.06 + 0.08 * (0.5 + 0.5 * sin(stateA.y * TAU)));
  float body = fillMask(borderSdf);

  float innerSdf = sdRoundBox(p, vec2(0.68 + 0.10 * stateA.x, 0.68 + 0.10 * stateB.y), 0.02 + 0.03 * stateB.z);
  float inner = fillMask(innerSdf);
  float frame = max(0.0, body - inner);
  float outline = strokeMask(borderSdf, 0.018 + 0.008 * wave);

  vec2 motifSpace = rotate2d(turnAxis + localSpin * 1.7) * p;
  float barH = fillMask(sdRoundBox(motifSpace + vec2(0.0, 0.34 * sin(wave * PI + stateB.z * TAU)), vec2(0.62, 0.05), 0.015));
  float barV = fillMask(sdRoundBox(motifSpace + vec2(0.34 * cos(tile.seed * TAU), 0.0), vec2(0.05, 0.62), 0.015));
  float crest = fillMask(sdDiamond(motifSpace, 0.24 + 0.10 * stateA.w));
  float motif = max(max(barH, barV), crest * 0.78) * inner;

  vec2 grad = vec2(dFdx(borderSdf), dFdy(borderSdf));
  vec3 normal = normalize(vec3(-grad * (u_tileSize * 0.9), 1.0));
  vec3 lightDirection = normalize(vec3(-0.42, 0.58 + 0.14 * cos(tile.time * 0.17), 1.0));
  float diffuse = 0.28 + 0.72 * max(dot(normal, lightDirection), 0.0);
  float spec = pow(max(dot(normalize(vec3(0.0, 0.0, 1.0) + lightDirection), normal), 0.0), mix(36.0, 90.0, stateA.w));

  vec3 front = mix(vec3(0.14, 0.14, 0.16), vec3(0.95, 0.74, 0.28), stateA.y);
  front = mix(front, vec3(0.18, 0.63, 0.84), stateA.z);
  front = mix(front, vec3(0.93, 0.22, 0.33), stateB.x);

  vec3 back = mix(vec3(0.07, 0.10, 0.18), vec3(0.16, 0.74, 0.72), stateB.z);
  back = mix(back, vec3(0.86, 0.28, 0.90), stateB.w);

  vec3 baseColor = mix(back, front, faceForward);
  vec3 accentColor = mix(vec3(0.97, 0.91, 0.79), vec3(0.05, 0.09, 0.15), stateB.y);
  vec3 tileColor = mix(baseColor, accentColor, motif * 0.50);

  tileColor *= mix(vec3(0.9, 1.0, 1.1), vec3(0.6, 0.65, 0.95), wave);
  tileColor += vec3(0.98, 0.97, 0.94) * outline * 0.16;
  tileColor += vec3(0.96, 0.86, 0.33) * frame * (0.10 + 0.90 * (1.0 - compress));

  float flipRim = exp(-abs(local.y) * 9.0) * (1.0 - compress) * wave;
  vec3 flipInk = vec3(1.0, 0.94, 0.82) * (0.45 + 0.55 * pointerGlow);
  tileColor += flipInk * flipRim * 0.28;

  tileColor = tileColor * diffuse;
  tileColor += accentColor * spec * 0.45 * inner * faceForward;
  tileColor += vec3(0.12, 0.30, 0.36) * wave * (1.0 - compress);

  tileColor *= 1.0 + 0.18 * pointerGlow + 0.15 * (1.0 - compress) * wave;
  tileColor = max(tileColor, vec3(0.0));

  float alpha = saturate(body);
  return vec4(tileColor, alpha);
}
