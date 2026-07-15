vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);

  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;

  float pointerInfluence = exp(-length(tile.gridUv - tile.pointer) * 7.2);

  float axisAngle = mix(stateA.x, stateA.y + stateB.z, 0.5) * TAU;
  vec2 hingeAxis = normalize(vec2(cos(axisAngle), sin(axisAngle)));
  vec2 hingePerp = vec2(-hingeAxis.y, hingeAxis.x);

  float along = dot(p, hingeAxis);
  float across = dot(p, hingePerp);

  float flipAngle = morph * PI;
  float flipCos = cos(flipAngle);
  float flipSin = sin(flipAngle);

  float hingeScale = mix(0.10, 1.0, abs(flipCos));
  vec2 foldedUv = along * hingeAxis + (across * hingeScale) * hingePerp;

  // Keep a small bulge through the hinge so the flip feels three-dimensional.
  foldedUv += hingeAxis * flipSin * 0.014 * (1.0 - abs(across));

  vec2 halfSize = mix(
    vec2(0.82, 0.82),
    vec2(0.94, 0.90),
    vec2(stateA.x * 0.22 + 0.07, stateB.y * 0.22 + 0.07)
  );
  float cornerRadius = mix(0.03, 0.10, 0.5 + 0.5 * (0.6 * stateA.z + 0.4 * stateB.w));

  float sdf = sdRoundBox(foldedUv, halfSize, cornerRadius);
  float panel = fillMask(sdf);
  float inner = fillMask(sdRoundBox(foldedUv, halfSize * 0.72, cornerRadius * 0.58));
  float frame = saturate(panel - inner);
  float rim = strokeMask(sdf, mix(0.028, 0.010, wave));

  float hingeLine = strokeMask(across, mix(0.032, 0.012, abs(flipCos)));
  float ribbonCenter = mix(-0.62, 0.62, morph);
  float flipRibbon = 1.0 - smoothstep(0.0, 0.024, abs(across - ribbonCenter));
  flipRibbon *= wave;

  vec2 sdfGrad = vec2(dFdx(sdf), dFdy(sdf));
  vec3 geometryNormal = normalize(vec3(-sdfGrad * u_tileSize * 0.62, 1.0));
  vec3 flipNormal = normalize(vec3(-hingePerp * flipSin, flipCos));
  float normalBlend = mix(0.82, 0.28, wave);
  vec3 normal = normalize(mix(geometryNormal, flipNormal, normalBlend));

  vec3 light = normalize(vec3(-0.14, 0.74, 0.95));
  vec3 view = vec3(0.0, 0.0, 1.0);
  float diffuse = max(dot(normal, light), 0.0);
  vec3 halfVec = normalize(light + view);
  float specular = pow(max(dot(normal, halfVec), 0.0), 34.0 + 54.0 * morph);

  float lumA = 0.16 + 0.62 * stateA.x;
  float lumB = 0.16 + 0.62 * stateB.x;
  vec3 baseA = mix(vec3(0.08, 0.08, 0.10), vec3(0.39, 0.40, 0.44), lumA);
  vec3 baseB = mix(vec3(0.09, 0.08, 0.10), vec3(0.36, 0.38, 0.43), lumB);

  float faceForward = 0.5 + 0.5 * flipCos;
  vec3 surface = mix(baseB, baseA, faceForward);

  float micro = (sin((along * 31.0) + tile.time * 0.22 + stateA.z * TAU) * 0.5 +
                cos((across * 31.0) + tile.time * 0.17 + stateB.w * TAU) * 0.5) * 0.02;
  micro = micro * 0.5 + 0.5;

  vec3 accent = vec3(0.14, 0.86, 0.90);
  surface = mix(surface, surface * 1.22, inner * 0.18);
  surface += (micro - 0.5) * 0.022 * inner;

  vec3 color = surface;
  color = color * (0.72 + 0.28 * diffuse);
  color += vec3(0.72, 0.92, 1.0) * specular * (0.08 + 0.2 * wave) * panel;
  color += accent * (0.22 + 0.52 * pointerInfluence) * (rim * (0.55 + 0.45 * wave) + hingeLine * 0.40);
  color += accent * 0.38 * flipRibbon * (1.0 - faceForward * 0.3);

  float edgeShade = smoothstep(0.0, 0.22, frame);
  color += mix(vec3(-0.04, -0.04, -0.02), vec3(0.02, 0.02, 0.02), edgeShade) * frame;

  float transitionBias = pow(1.0 - abs(morph - 0.5) * 2.0, 2.0);
  color = mix(color, accent * 0.62, transitionBias * wave * 0.28);

  float alpha = panel * 0.96;
  alpha += rim * 0.14;
  alpha += hingeLine * 0.08 * wave;
  alpha = saturate(alpha * (0.92 + 0.08 * faceForward));

  color *= panel;
  color += accent * 0.02 * inner * pointerInfluence;
  color = max(color, vec3(0.0));

  return vec4(color, alpha);
}
