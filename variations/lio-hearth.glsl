vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 sA = tile.stateA;
  vec4 sB = tile.stateB;
  float m = tile.morph;

  vec4 blend = mix(sA, sB, m);

  float focus = exp(-length(tile.gridUv - tile.pointer) * 7.2);
  float tide = sin(tile.time * 0.18 + tile.seed * TAU);
  float drift = sin(tile.time * 0.11 + blend.z * TAU) * 0.03;

  float stretch = mix(0.92, 1.08, blend.y) + focus * 0.015;
  float shear = (blend.x - 0.5) * 0.42 + 0.15 * (blend.w - 0.5);
  float spin = 0.9 * (blend.y - 0.5) + 0.3 * tide + drift;

  mat2 basis = rotate2d(spin);
  vec2 q = basis * (p * stretch);
  q += vec2(shear * q.y, -shear * q.x);

  float panelRadius = mix(0.48, 0.74, blend.z);
  float panelRound = mix(1.8, 2.9, blend.y);
  float xAbs = abs(q.x);
  float yAbs = abs(q.y);
  float panelField = pow(pow(xAbs, panelRound) + pow(yAbs, panelRound), 1.0 / panelRound);
  float panel = panelField - panelRadius;

  float rimTide = tile.wave * 0.06 * sin(q.x * 6.2 + q.y * 2.7 + tile.time * 0.3);
  panel += mix(-0.02, 0.01, focus) + rimTide * 0.18;

  float body = fillMask(panel);

  vec2 weaveUv = q * mix(4.2, 9.2, blend.x);
  weaveUv.x += 0.18 * sin(weaveUv.y * 1.7 + tile.time * 0.6 + blend.z * TAU);
  weaveUv.y += 0.18 * cos(weaveUv.x * 1.2 - tile.time * 0.5 + blend.w * TAU);

  vec2 gridCell = fract(weaveUv) - 0.5;
  float warp = abs(gridCell.x);
  float weft = abs(gridCell.y);
  float warpLine = 1.0 - smoothstep(0.032, 0.088, warp);
  float weftLine = 1.0 - smoothstep(0.032, 0.088, weft);
  float weaveField = max(warpLine, weftLine);

  float weaveDrift = 0.45 + 0.55 *
    sin(
      weaveUv.x * 1.9
      + weaveUv.y * 2.3
      + tile.time * 0.4
      + blend.w * TAU
      + focus * TAU
    );
  weaveField *= smoothstep(0.0, 1.0, weaveDrift * weaveDrift);

  float stitches = strokeMask(panel, mix(0.025, 0.054, panelRound / 4.0));
  float seams = strokeMask(panel + 0.048, 0.008) * body;
  float thread = max(stitches, seams);
  float weave = weaveField * body * (0.56 + 0.44 * tile.wave);

  float edge = 1.0 - smoothstep(0.0, 0.22, panel);
  float depth = 1.0 - smoothstep(-0.20, 0.22, panel);
  float height = 0.24 * body + 0.38 * edge + 0.56 * weave + 0.20 * tile.wave;
  vec2 d = vec2(dFdx(height), dFdy(height)) * u_tileSize * 0.45;
  vec3 normal = normalize(vec3(-d.x, -d.y, 1.0));

  vec3 lightDir = normalize(vec3(
    -0.34 + 0.18 * sin(tile.time * 0.22 + blend.w * TAU),
    0.66 + 0.14 * cos(tile.time * 0.19 + blend.z * TAU),
    0.82
  ));
  vec3 viewDir = vec3(0.0, 0.0, 1.0);
  vec3 halfDir = normalize(lightDir + viewDir);

  float rim = saturate(0.4 + 0.6 * dot(viewDir, normal));
  float diffuse = 0.28 + 0.72 * saturate(dot(normal, lightDir));
  float spec = pow(saturate(dot(normal, halfDir)), 36.0);
  float velvet = exp(-pow(1.0 - edge, 2.0) * 7.2);

  vec3 base = mix(
    vec3(0.44, 0.38, 0.31),
    vec3(0.56, 0.48, 0.33),
    edge
  );
  vec3 yarn = vec3(0.72, 0.52, 0.36);
  vec3 shadowTint = vec3(0.23, 0.20, 0.17);

  vec3 color = mix(base, shadowTint, depth * 0.4);
  color = mix(color, yarn, weave * 0.58);
  color = mix(color, vec3(0.62, 0.58, 0.53), tile.wave * 0.18);

  color *= (0.76 + 0.20 * diffuse + 0.24 * depth);
  color += vec3(0.16, 0.12, 0.09) * thread * (0.18 + focus * 0.32);
  color += vec3(0.74, 0.66, 0.54) * weave * 0.36 * edge;
  color += spec * vec3(0.95, 0.90, 0.76) * (0.14 + focus * 0.36);
  color += velvet * vec3(0.28, 0.23, 0.18);

  float glow = exp(-abs(panel * 0.84)) * panelRound * (0.20 + 0.80 * focus);
  color += vec3(0.58, 0.53, 0.43) * glow * (0.18 + 0.4 * tile.wave) * rim;

  float alpha = body * (0.42 + 0.46 * m);
  alpha += thread * 0.11;
  alpha += stitches * 0.09;
  alpha += focus * 0.05;
  alpha += exp(-abs(panel) * 7.5) * tile.wave * 0.08;

  alpha = saturate(alpha);
  return vec4(clamp(color, vec3(0.0), vec3(1.0)), alpha);
}
