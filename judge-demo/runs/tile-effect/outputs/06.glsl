vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerGlow = exp(-pointerDistance * 6.2);

  float flipAmount = tile.morph;
  float waveAmount = saturate(tile.wave);

  vec3 paperA = mix(
    vec3(0.94, 0.89, 0.78),
    vec3(0.54, 0.41, 0.27),
    tile.stateA.x
  );
  paperA = mix(paperA, vec3(0.30, 0.24, 0.18), tile.stateA.z * 0.4);

  vec3 paperB = mix(
    vec3(0.83, 0.74, 0.60),
    vec3(0.55, 0.50, 0.33),
    tile.stateB.y
  );
  paperB = mix(paperB, vec3(0.22, 0.24, 0.28), tile.stateB.z * 0.28);

  vec3 inkA = mix(vec3(0.05, 0.03, 0.02), vec3(0.22, 0.16, 0.11), tile.stateA.y);
  vec3 inkB = mix(vec3(0.03, 0.05, 0.06), vec3(0.15, 0.09, 0.05), tile.stateB.x);

  float patina = hash21(tile.id * 31.17 + tile.seed) * 0.05;
  vec3 faceA = clamp(paperA - patina, 0.0, 1.0);
  vec3 faceB = clamp(paperB - (1.0 - patina) * 0.02, 0.0, 1.0);

  float panelAngle = tile.stateA.w * TAU;
  float panelRadius = mix(0.06, 0.15, tile.stateB.w);
  vec2 axisBasis = vec2(cos(panelAngle), sin(panelAngle));
  vec2 tangent = vec2(-axisBasis.y, axisBasis.x);

  float alongAxis = dot(p, axisBasis);
  float acrossAxis = dot(p, tangent);

  float flipAngle = flipAmount * PI;
  float cosFlip = cos(flipAngle);
  float sinFlip = sin(flipAngle);

  // Hinge-oriented panel flip.
  float projectedAlong = alongAxis * cosFlip;
  float perspective = alongAxis * sinFlip;

  float sdfShape = sdRoundBox(vec2(projectedAlong, acrossAxis), vec2(0.86), panelRadius);
  float body = fillMask(sdfShape);

  // The folding seam is visibly signed and most legible near wave peak.
  float seam = strokeMask(alongAxis, mix(0.028, 0.008, flipAmount));
  seam *= mix(0.55, 0.98, tile.stateA.z) * (0.30 + 0.70 * waveAmount);

  // Lighting normal for the rotating sheet.
  vec3 axis3 = vec3(axisBasis, 0.0);
  vec3 crossed = cross(axis3, vec3(0.0, 0.0, 1.0));
  vec3 normal = normalize(vec3(0.0, 0.0, 1.0) * cosFlip + crossed * sinFlip);
  float wrinkle = (0.03 + 0.07 * tile.wave) * sin(acrossAxis * 10.0 + tile.seed * TAU + tile.time * 0.8);
  normal.xy += normalize(axis3.xy) * wrinkle;

  vec3 light = normalize(vec3(
    -0.35 + 0.18 * sin(tile.seed * TAU + tile.time * 0.19),
    0.45 + 0.12 * cos(tile.seed * PI + tile.time * 0.11),
    1.05
  ));

  float faceTurn = smoothstep(0.12, -0.12, cosFlip);
  vec3 front = mix(inkA, faceA, 0.18 + 0.5 * tile.stateA.y);
  vec3 back = mix(inkB, faceB, 0.18 + 0.5 * tile.stateB.y);
  vec3 side = mix(front, back, faceTurn);

  float diffuse = 0.24 + 0.76 * max(dot(normal, light), 0.0);
  vec3 view = vec3(0.0, 0.0, 1.0);
  vec3 halfVec = normalize(light + view);
  float spec = pow(max(dot(normal, halfVec), 0.0), mix(20.0, 64.0, tile.stateB.y));

  float edge = 1.0 - smoothstep(-0.08, 0.08, sdfShape);
  float foldShade = 1.0 - abs(perspective) * 1.2;
  foldShade = smoothstep(-0.8, 1.2, foldShade);

  float transitionInk = mix(0.0, 0.16, waveAmount) * (0.4 + tile.stateA.x);
  vec3 edgeInk = mix(vec3(0.02, 0.01, 0.00), vec3(0.10, 0.07, 0.05), tile.stateB.z);

  vec3 color = side * diffuse;
  color = mix(color, edgeInk, edge * (0.32 + 0.28 * tile.stateA.z));
  color += seam * vec3(0.72, 0.55, 0.34) * (0.20 + 0.60 * tile.wave);
  color += vec3(1.0, 0.96, 0.88) * (spec * body * (0.10 + 0.20 * (1.0 - tile.wave)));

  float grain = hash21(p * 11.0 + tile.seed * 17.0 + tile.phase);
  color += (grain - 0.5) * 0.06 * (0.35 + 0.65 * (1.0 - tile.wave));

  color = color * (0.86 + 0.14 * foldShade);
  color += inkA * transitionInk * seam;
  color += inkB * edge * (0.09 + 0.06 * waveAmount);
  color += vec3(0.70, 0.86, 0.93) * seam * seam * 0.06;

  // Soft pointer warmth keeps the state interactive without overpowering form.
  color += pointerGlow * vec3(0.08, 0.12, 0.10) * (0.15 + 0.40 * waveAmount);

  float orientation = smoothstep(0.08, 0.92, abs(cosFlip));
  color = mix(color, color * 0.78, orientation * 0.12 * flipAmount);
  color = clamp(color, 0.0, 1.5);

  float alpha = body;
  alpha *= mix(0.94, 1.0, waveAmount);
  alpha += seam * 0.14;
  alpha += strokeMask(sdfShape, 0.014) * 0.14;
  alpha = saturate(alpha);

  return vec4(color, alpha);
}
