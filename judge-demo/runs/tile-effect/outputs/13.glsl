vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 stateA = tile.stateA;
  vec4 stateB = tile.stateB;

  float morph = saturate(tile.morph);
  float wave = saturate(tile.wave);

  float axis = mix(stateA.x, stateB.x, morph) * TAU + tile.seed * 1.25 + tile.pointer.x * 0.35;
  mat2 axisRotate = rotate2d(axis);
  vec2 aligned = axisRotate * p;

  float flipAngle = mix(-0.86 * PI, 1.02 * PI, morph);
  float flipSin = sin(flipAngle);
  float flipCos = cos(flipAngle);

  // Card-physics fold in the panel local frame.
  vec2 fold = vec2(aligned.x, aligned.y * flipCos);
  float depth = aligned.y * flipSin;

  float radius = mix(0.050, 0.082, 0.45 + 0.55 * stateA.y);
  float halfSide = mix(0.89, 0.99, 0.55 + 0.45 * stateA.z);
  float shellSdf = sdRoundBox(fold, vec2(halfSide), radius);

  float shell = fillMask(shellSdf);
  float shellRim = strokeMask(shellSdf, mix(0.018, 0.032, wave));

  float inset = mix(0.09, 0.14, stateA.w * 0.6 + stateB.w * 0.4);
  float innerSdf = sdRoundBox(fold, vec2(halfSide - inset), radius * 0.36);
  float inner = fillMask(innerSdf);
  float frame = saturate(shell - inner);

  float seam = strokeMask(aligned.y, mix(0.006, 0.020, 0.2 + wave));

  float pinSpan = mix(0.36, 0.44, 0.5 + 0.5 * stateA.z);
  float pinA = fillMask(sdCircle(fold - vec2(-pinSpan, 0.0), mix(0.036, 0.050, stateB.y)));
  float pinB = fillMask(sdCircle(fold - vec2( pinSpan, 0.0), mix(0.033, 0.047, stateA.y)));
  float pinC = fillMask(sdCircle(fold - vec2(0.0, pinSpan), mix(0.030, 0.044, stateB.x)));
  float pinD = fillMask(sdCircle(fold - vec2(0.0, -pinSpan), mix(0.030, 0.044, stateA.x)));
  float pins = max(max(pinA, pinB), max(pinC, pinD));

  vec3 before = clamp(
    vec3(0.11, 0.08, 0.07)
      + 0.56 * vec3(stateA.x, stateA.y, stateA.z)
      + 0.14 * vec3(stateA.z * stateA.w, stateA.x * stateA.y, stateA.w * stateA.x),
    0.0,
    1.0
  );
  vec3 after = clamp(
    vec3(0.07, 0.09, 0.10)
      + 0.56 * vec3(stateB.z, stateB.w, stateB.x)
      + 0.14 * vec3(stateB.x * stateB.z, stateB.y * stateB.w, stateB.z * stateB.w),
    0.0,
    1.0
  );

  vec3 stateBlend = mix(before, after, morph);
  float frontFacing = saturate(0.5 + 0.5 * flipCos);
  vec3 facingColor = mix(after, before, frontFacing);

  vec2 sdfGradient = vec2(dFdx(shellSdf), dFdy(shellSdf));
  vec3 geomNormal = normalize(vec3(-sdfGradient * u_tileSize * 0.72, 1.0));
  geomNormal = normalize(vec3(
    geomNormal.x,
    geomNormal.y * abs(flipCos),
    geomNormal.z * (0.48 + 0.52 * abs(flipCos))
  ));

  vec3 lightDir = normalize(vec3(
    -0.40 + 0.20 * sin(tile.time * 0.31 + tile.seed * TAU),
    0.58 + 0.12 * cos(tile.time * 0.23),
    0.82
  ));
  vec3 backDir = -lightDir;

  float litFront = max(dot(geomNormal, lightDir), 0.0);
  float litBack = max(dot(-geomNormal, lightDir), 0.0);
  float diffuse = mix(litBack, litFront, frontFacing);

  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(lightDir + viewDir);
  float specular = pow(max(dot(geomNormal, halfVec), 0.0), 48.0 - 20.0 * frontFacing);

  float flipEdge = exp(-pow(depth * 4.4, 2.0));
  float foldBias = saturate(1.0 - abs(flipSin));
  float foldRidge = smoothstep(0.0, 1.0, 1.0 - abs(aligned.y * 2.0));

  vec3 color = mix(facingColor, stateBlend, wave * 0.75);
  color *= (0.66 + 1.12 * diffuse + 0.20 * foldBias);
  color += vec3(0.88, 0.97, 1.00) * specular * (0.10 + 0.30 * wave);
  color += vec3(0.18, 0.20, 0.22) * frame * (0.28 + 0.22 * stateA.y);
  color += vec3(0.86, 0.76, 0.60) * seam * (0.35 + 0.50 * wave);
  color += vec3(0.08, 0.06, 0.05) * (pins * 0.52);
  color += vec3(0.62, 0.78, 0.90) * flipRidge;
  color += vec3(0.20, 0.34, 0.46) * flipEdge * 0.08;

  float pointerFalloff = exp(-length(tile.gridUv - tile.pointer) * 5.8);
  color += vec3(0.72, 0.98, 1.00) * pointerFalloff * 0.08 * shell;

  color = max(color, vec3(0.0));

  float alpha = shell;
  alpha += frame * 0.24;
  alpha += seam * 0.20;
  alpha += pins * 0.10;
  alpha *= mix(0.88, 1.0, foldBias);
  alpha += flipRidge * 0.06;
  alpha = saturate(alpha);

  return vec4(color, alpha);
}
