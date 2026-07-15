vec4 tileEffect(TileContext tile) {
  vec2 localUv = tile.uv;
  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;
  vec4 blendState = mix(stateA, stateB, morph);

  float style = floor(blendState.x * 5.0);
  float flipSide = (fract(tile.seed * 3.0) < 0.5) ? -1.0 : 1.0;

  float pointerPulse = exp(-length(tile.gridUv - tile.pointer) * 7.0);
  float drift = sin(tile.time * 0.82 + tile.seed * TAU) * 0.01;
  float orient = (stateA.z - 0.5) * 1.12 + tile.seed * 0.44;
  vec2 p = rotate2d(orient) * (localUv + vec2(0.0, drift));

  // Always render a dense, solid tile base.
  float base = fillMask(sdRoundBox(p, vec2(0.985), 0.030));
  vec3 baseWarm = mix(
    vec3(0.86, 0.50, 0.28),
    vec3(0.98, 0.84, 0.60),
    blendState.x
  );
  vec3 baseCool = mix(
    vec3(0.22, 0.28, 0.38),
    vec3(0.56, 0.76, 0.70),
    blendState.y
  );
  vec3 fillColor = mix(baseWarm, baseCool, 0.30 + 0.70 * blendState.z);

  // Flip geometry: two card faces warp around a seam as morph progresses.
  float aAlive = 1.0 - morph;
  float bAlive = morph;
  float collapse = wave * 0.78;
  float seamOffset = (blendState.w - 0.5) * 0.16;
  float axisShiftA = flipSide * collapse * aAlive * 0.68;
  float axisShiftB = -flipSide * collapse * bAlive * 0.68;
  float xScaleA = 1.0 - collapse * aAlive;
  float xScaleB = 1.0 - collapse * bAlive;

  vec2 faceAPos = vec2((p.x - seamOffset) * xScaleA + seamOffset + axisShiftA, p.y);
  vec2 faceBPos = vec2((p.x - seamOffset) * xScaleB + seamOffset + axisShiftB, p.y);
  float seamMask = strokeMask(p.x - seamOffset, mix(0.008, 0.032, wave));

  float faceAMask = fillMask(sdRoundBox(faceAPos, vec2(0.98), 0.03));
  float faceBMask = fillMask(sdRoundBox(faceBPos, vec2(0.98), 0.03));
  float faceAAlpha = max(aAlive * faceAMask, 1e-5);
  float faceBAlpha = max(bAlive * faceBMask, 1e-5);

  // Distinct ornamental motifs per tile mode.
  float motifA;
  float motifB;
  if (style < 1.0) {
    motifA = 0.55 + 0.45 * fillMask(sdCircle(faceAPos, 0.36 + 0.12 * stateA.x));
    motifB = 0.55 + 0.45 * fillMask(sdCircle(faceBPos, 0.36 + 0.12 * stateB.x));
  } else if (style < 2.0) {
    motifA = 0.50 + 0.50 * (1.0 - abs(sdDiamond(faceAPos, 0.62)));
    motifB = 0.50 + 0.50 * (1.0 - abs(sdDiamond(faceBPos, 0.62)));
  } else if (style < 3.0) {
    float dA = fillMask(sdRoundBox(rotate2d(0.42) * faceAPos, vec2(0.56, 0.26), 0.09));
    float dB = fillMask(sdRoundBox(rotate2d(-0.42) * faceBPos, vec2(0.56, 0.26), 0.09));
    motifA = mix(0.45, 1.0, dA);
    motifB = mix(0.45, 1.0, dB);
  } else if (style < 4.0) {
    float fA = fillMask(sdCircle(rotate2d(0.22) * faceAPos, 0.44));
    float fB = fillMask(sdCircle(rotate2d(-0.22) * faceBPos, 0.44));
    motifA = 0.62 + 0.38 * fA;
    motifB = 0.62 + 0.38 * fB;
  } else {
    float gA = fillMask(sdDiamond(rotate2d(-0.12) * faceAPos, 0.48));
    float gB = fillMask(sdDiamond(rotate2d(0.12) * faceBPos, 0.48));
    motifA = mix(0.58, 0.98, gA);
    motifB = mix(0.58, 0.98, gB);
  }

  vec3 stateColorA = mix(
    vec3(0.72, 0.42, 0.20),
    vec3(0.94, 0.73, 0.45),
    stateA.y
  );
  vec3 stateColorB = mix(
    vec3(0.24, 0.36, 0.46),
    vec3(0.78, 0.55, 0.36),
    stateB.y
  );

  float aFacing = abs(cos(morph * PI));
  float bFacing = abs(cos((1.0 - morph) * PI));
  vec3 aColor = stateColorA * (0.55 + 0.45 * motifA) * (0.52 + 0.48 * aFacing);
  vec3 bColor = stateColorB * (0.55 + 0.45 * motifB) * (0.52 + 0.48 * bFacing);

  float totalFaceAlpha = faceAAlpha + faceBAlpha;
  vec3 faceColor = (aColor * faceAAlpha + bColor * faceBAlpha) / totalFaceAlpha;
  vec3 baseMaterial = fillColor * (0.82 + 0.18 * pointerPulse);
  vec3 color = mix(baseMaterial, faceColor, 0.88 + 0.12 * wave);

  // Authorial flip cue: warm seam ribbon and mirrored shadow response.
  color += vec3(1.0, 0.90, 0.74) * seamMask * (0.24 + 0.76 * wave);
  color += vec3(0.06, 0.08, 0.10) * (1.0 - abs(1.0 - 2.0 * morph)) * wave;
  color *= 0.96 + 0.04 * pointerPulse;

  float alpha = saturate(base * 0.98 + 0.02 + 0.02 * wave);
  return vec4(max(color, vec3(0.0)), alpha);
}
