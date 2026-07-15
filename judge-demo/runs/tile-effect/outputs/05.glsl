vec4 tileEffect(TileContext tile) {
  vec2 baseP = tile.uv;
  float localSpin = (tile.seed - 0.5) * 0.28 + tile.time * 0.05;
  vec2 p = rotate2d(localSpin) * baseP;

  vec4 morphState = mix(tile.stateA, tile.stateB, tile.morph);
  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerPulse = exp(-pointerDistance * 6.5) * 0.85;

  float drift = sin(tile.time * 0.42 + tile.seed * 12.0) * 0.012;
  float jitter = (morphState.x - 0.5) * 0.045 + drift;
  p.x += jitter * p.y;
  p.y += jitter * p.x;

  vec2 half = vec2(
    mix(0.86, 0.72, morphState.z),
    mix(0.86, 0.72, morphState.y)
  );
  float radius = mix(0.05, 0.12, morphState.w);
  float boundary = sdRoundBox(p, half, radius);

  float body = fillMask(boundary);
  float border = strokeMask(boundary, 0.028) * 0.6;

  vec3 paletteA = vec3(
    0.14 + 0.74 * tile.stateA.x,
    0.11 + 0.66 * tile.stateA.y,
    0.20 + 0.52 * tile.stateA.z
  );
  vec3 paletteB = vec3(
    0.10 + 0.66 * tile.stateB.y,
    0.18 + 0.52 * tile.stateB.z,
    0.12 + 0.68 * tile.stateB.w
  );
  vec3 base = mix(paletteA, paletteB, tile.morph);

  // Oriented, authored flip seam: one side yields and reveals next state as morph advances.
  float seamTravel = tile.wave;
  float seamPos = mix(-0.84, 0.84, tile.morph);
  float axisAngle = tile.seed * TAU * 0.5 + morphState.x * 2.1;
  vec2 seamP = rotate2d(axisAngle) * p;
  float side = smoothstep(-0.04, 0.04, seamP.x - seamPos);

  vec3 splitColor = mix(paletteA, paletteB, side);
  vec3 flipCore = mix(base, splitColor, seamTravel);
  float sideSign = mix(-1.0, 1.0, step(0.0, seamP.x - seamPos));
  float flipFace = 0.20 + 0.80 * (0.5 + 0.5 * sideSign * sin(seamTravel * PI));

  float seamWidth = mix(0.18, 0.05, seamTravel);
  float seamBand = exp(-abs(seamP.x - seamPos) / seamWidth);
  float hinge = seamBand * (0.65 + 0.35 * smoothstep(-1.0, 1.0, seamP.y * 5.0 + tile.seed * TAU));

  float centerGlow = 1.0 - smoothstep(0.0, 0.92, length(seamP));
  vec2 diag = vec2(1.0, -1.0);
  float wash = 0.5 + 0.5 * cos(dot(seamP, diag) * 4.2 + tile.time * 0.22 + tile.seed * TAU);

  float atlas = sdRoundBox(seamP * 1.18, vec2(0.48), 0.01);
  float atlasVeil = fillMask(atlas);
  float lineA = strokeMask(atlas, 0.0025);

  vec3 panelTone = mix(
    vec3(0.10, 0.18, 0.28),
    vec3(0.35, 0.54, 0.45),
    centerGlow * 0.45 + wash * 0.55
  );

  vec3 color = flipCore;
  color = color * (0.45 + 0.55 * flipFace);
  color = mix(color, color * panelTone, 0.16 * atlasVeil * (0.45 + tile.wave));
  color += vec3(1.0, 0.96, 0.78) * hinge * 0.18 * seamTravel;
  color += vec3(0.05, 0.22, 0.30) * lineA * (0.22 + tile.wave * 0.38);

  vec3 lightDir = normalize(vec3(-0.32, 0.46, 0.83));
  vec3 normal = normalize(vec3(-p * 0.42, 1.0 + seamTravel * 1.2));
  float diffuse = max(dot(normal, lightDir), 0.0);
  float spec = pow(max(dot(normalize(vec3(0.22, 0.42, 0.88)), normal), 1.0 - 0.75 * tile.morph) + 0.02, 20.0);

  color *= (0.48 + 0.52 * diffuse);
  color += vec3(0.92, 1.0, 0.86) * spec * (0.08 + seamTravel * 0.18);

  color += panelTone * atlasVeil * 0.12 * (0.5 + 0.5 * pointerPulse);
  color = mix(color, color * vec3(1.22, 1.08, 0.86), smoothstep(0.0, 0.72, pointerPulse));

  float alpha = body * mix(0.80, 0.98, 1.0 - morphState.w * 0.25);
  alpha += border * 0.18;
  alpha += seamBand * seamTravel * 0.20;
  alpha = saturate(alpha);

  return vec4(max(color * 0.78, vec3(0.0)), alpha);
}
