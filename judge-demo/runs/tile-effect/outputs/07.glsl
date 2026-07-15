vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;

  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;

  float t = saturate(tile.morph);
  float wave = saturate(tile.wave);
  float time = tile.time;

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerInfluence = exp(-pointerDistance * 8.0);
  float drift = sin(time * 0.34 + tile.seed * TAU);

  // Flip timing: front face dominates at t=0, back at t=1, with an edge-on moment
  // at the midpoint. The collapse comes from the cosine envelope.
  float flipAngle = t * PI;
  float flipCos = cos(flipAngle);
  float flipSin = sin(flipAngle);
  float frontWeight = 0.5 + 0.5 * flipCos;
  float backWeight = 1.0 - frontWeight;
  float squeeze = clamp(abs(flipCos), 0.12, 1.0);
  float foldDepth = 1.0 - squeeze;

  // Signed side determines flip direction for visual diversity.
  float hingeSign = tile.seed < 0.5 ? -1.0 : 1.0;

  // State-driven orientations keep the motion authored, not random noise-like.
  float rotA = (stateA.z - 0.5) * 0.48 + 0.14 * sin(time * 0.19 + stateA.x * TAU) + 0.05 * drift;
  float rotB = (stateB.z - 0.5) * 0.48 - 0.14 * sin(time * 0.19 + stateB.x * TAU) + 0.05 * drift;
  mat2 R_A = rotate2d(rotA);
  mat2 R_B = rotate2d(rotB);

  // Front and back UVs undergo a perspective squeeze and signed lateral offset,
  // which creates the unmistakable flip/parallax impression.
  vec2 frontUV = R_A * p;
  vec2 backUV = R_B * p;

  float hingeOffset = hingeSign * flipSin * (0.36 * foldDepth + 0.12 * wave);
  frontUV.x = frontUV.x * squeeze + hingeOffset;
  backUV.x = backUV.x * squeeze - hingeOffset;
  frontUV.y *= mix(1.12, 0.82, foldDepth);
  backUV.y *= mix(1.12, 0.82, foldDepth);

  float padA = mix(0.10, 0.30, stateA.w);
  float padB = mix(0.10, 0.30, stateB.w);
  vec2 halfA = mix(vec2(0.88), vec2(1.0 - 0.02), vec2(stateA.x, stateA.y));
  vec2 halfB = mix(vec2(0.88), vec2(1.0 - 0.02), vec2(stateB.x, stateB.y));
  float radiusA = 0.02 + 0.06 * stateA.z;
  float radiusB = 0.02 + 0.06 * stateB.z;

  float roundA = sdRoundBox(frontUV, halfA - 0.04 * padA, radiusA + 0.01);
  float roundB = sdRoundBox(backUV, halfB - 0.04 * padB, radiusB + 0.01);

  // Two shape families to avoid repeating outline-like silhouettes.
  float diamondA = sdDiamond(frontUV, 0.72 + 0.10 * stateA.y);
  float diamondB = sdDiamond(backUV, 0.72 + 0.10 * stateB.y);
  float topologyA = mix(roundA, diamondA, stateA.z);
  float topologyB = mix(roundB, diamondB, stateB.z);

  float bodyA = fillMask(topologyA);
  float bodyB = fillMask(topologyB);
  float rimA = strokeMask(topologyA, mix(0.010, 0.024, stateA.x));
  float rimB = strokeMask(topologyB, mix(0.010, 0.024, stateB.x));

  // Surface response, built only from local derivatives.
  vec2 gA = vec2(dFdx(topologyA), dFdy(topologyA));
  vec2 gB = vec2(dFdx(topologyB), dFdy(topologyB));
  vec3 nA = normalize(vec3(-gA * 1.2, 1.0));
  vec3 nB = normalize(vec3(-gB * 1.2, 1.0));

  vec3 light = normalize(vec3(-0.55 + 0.20 * sin(time * 0.20), 0.55, 0.78));
  float diffuseA = 0.30 + 0.70 * max(dot(nA, light), 0.0);
  float diffuseB = 0.30 + 0.70 * max(dot(nB, light), 0.0);
  vec3 halfVector = normalize(light + vec3(0.0, 0.0, 1.0));
  float specA = pow(max(dot(nA, halfVector), 0.0), 54.0 + 24.0 * wave);
  float specB = pow(max(dot(nB, halfVector), 0.0), 54.0 + 24.0 * wave);

  vec3 panelA = mix(vec3(0.06, 0.20, 0.28), vec3(0.35, 0.93, 0.95), stateA.xyz);
  vec3 panelB = mix(vec3(0.22, 0.14, 0.04), vec3(0.96, 0.42, 0.16), stateB.xyz);

  vec3 flipFoil = vec3(0.86, 0.96, 1.00);

  // Traveling seam/ridge where the state transition becomes readable.
  float seam = strokeMask(p.x + hingeSign * flipSin * 0.28, mix(0.006, 0.022, 0.3 + stateA.z * 0.7));
  float seamGlow = seam * wave * (0.35 + 0.65 * foldDepth);

  vec3 color = vec3(0.0);
  float alpha = 0.0;

  float faceAMask = bodyA * frontWeight;
  float faceBMask = bodyB * backWeight;

  color += panelA * diffuseA * (0.72 + pointerInfluence * 0.20) * faceAMask;
  color += panelB * diffuseB * (0.72 + (1.0 - pointerInfluence) * 0.15) * faceBMask;
  color += rimA * (0.32 + 0.20 * wave) * frontWeight * mix(vec3(0.95, 1.00, 0.96), vec3(1.00, 0.92, 0.80), stateA.zyx);
  color += rimB * (0.32 + 0.20 * wave) * backWeight * mix(vec3(1.00, 0.94, 0.84), vec3(0.88, 0.95, 1.00), stateB.zxy);
  color += flipFoil * specA * 0.30 * wave * frontWeight;
  color += flipFoil * specB * 0.30 * wave * backWeight;
  color += vec3(0.18, 0.26, 0.35) * seamGlow * (1.0 + tile.wave * 1.6);

  // Keep fully painted tiles by reinforcing interior alpha.
  alpha = saturate(faceAMask + faceBMask);
  alpha += (rimA * frontWeight + rimB * backWeight) * 0.22;
  alpha = saturate(alpha);

  // Add subtle hospitality tint sweep driven by morph and wave so the change reads as movement,
  // not a pixel-crossover.
  float choreo = 0.5 + 0.5 * sin(time * 0.33 + tile.seed * TAU);
  vec3 welcomeWash = mix(vec3(0.12, 0.26, 0.30), vec3(0.98, 0.84, 0.62), vec3(frontWeight, backWeight, 0.5));
  color = mix(color, color + welcomeWash * 0.28 * wave * (0.2 + 0.8 * choreo), 0.22 * smoothstep(0.0, 1.0, foldDepth));

  // Straight alpha, linear rgb, guaranteed finite and non-negative.
  return vec4(max(color, vec3(0.0)), saturate(alpha));
}
