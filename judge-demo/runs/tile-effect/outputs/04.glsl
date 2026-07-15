vec4 tileEffect(TileContext tile) {
  vec2 p = tile.uv;
  vec4 state = mix(tile.stateA, tile.stateB, tile.morph);

  float pointerDistance = length(tile.gridUv - tile.pointer);
  float pointerPulse = exp(-pointerDistance * 6.0);

  float spin = (tile.stateA.x - 0.5) * 1.25 + (tile.seed - 0.5) * 0.55;
  vec2 q = rotate2d(spin) * p;
  q += 0.01 * vec2(
    sin(tile.time * 0.21 + tile.seed * TAU),
    cos(tile.time * 0.17 + tile.seed * 7.7)
  ) * (0.2 + 0.8 * tile.wave);

  float splitAngle = mix(-0.78, 0.78, tile.stateA.y);
  vec2 split = rotate2d(splitAngle) * q;
  float seamSdf = split.x;

  float swing = tile.morph * PI;
  float frontFacing = max(cos(swing), 0.0);
  float backFacing = max(-cos(swing), 0.0);
  float facing = max(frontFacing + backFacing, 1e-6);
  float faceBlend = frontFacing / facing;

  float fold = 1.0 - abs(cos(swing));
  float hinge = 0.32 * fold * tile.wave;

  vec2 folded = q;
  float side = sign(seamSdf + 1e-4);
  float hingeOpen = mix(1.0, 0.12, fold);
  folded.x = folded.x * hingeOpen + side * (fold * 0.28);
  folded.y += (fold) * 0.22 * cos(split.y * 9.0 + tile.time * 0.42 + tile.seed * TAU);

  float rA = mix(0.05, 0.12, state.x);
  float rB = mix(0.12, 0.04, state.y);
  vec2 sA = mix(vec2(0.77, 0.83), vec2(0.90, 0.87), state.xy);
  vec2 sB = mix(vec2(0.82, 0.76), vec2(0.90, 0.92), state.zw);

  float geomA = sdRoundBox(folded, sA, rA);
  float geomB = sdRoundBox(rotate2d((state.z - state.w) * 0.7) * q, sB, rB);
  float geom = mix(geomA, geomB, tile.morph);

  float tileMask = fillMask(geom);
  float border = strokeMask(geom, mix(0.008, 0.028, tile.wave));
  float seam = strokeMask(seamSdf, mix(0.011, 0.038, tile.wave));

  vec2 heightGrad = vec2(dFdx(geom), dFdy(geom)) * u_tileSize * 0.85;
  vec3 normal = normalize(vec3(-heightGrad.x, -heightGrad.y, 1.0));
  vec3 light = normalize(vec3(-0.34, 0.65, 0.84));
  float diffuse = 0.48 + 0.52 * max(dot(normal, light), 0.0);
  vec3 halfVector = normalize(light + vec3(0.0, 0.0, 1.0));
  float spec = pow(max(dot(normal, halfVector), 0.0), mix(28.0, 72.0, state.z));

  vec3 colorA = vec3(
    0.10 + 0.76 * tile.stateA.x,
    0.14 + 0.70 * tile.stateA.y,
    0.32 + 0.53 * tile.stateA.z
  );
  vec3 colorB = vec3(
    0.16 + 0.68 * tile.stateB.w,
    0.18 + 0.62 * tile.stateB.y,
    0.28 + 0.58 * tile.stateB.z
  );
  vec3 edgeA = mix(vec3(0.96, 0.34, 0.60), vec3(0.26, 0.95, 0.95), tile.stateA.w);
  vec3 edgeB = mix(vec3(0.95, 0.86, 0.29), vec3(0.37, 0.28, 0.97), tile.stateB.w);

  vec3 bodyColor = mix(colorA, colorB, tile.morph);
  vec3 faceColor = mix(edgeA, edgeB, faceBlend);
  vec3 color = mix(bodyColor, faceColor, 0.35 + 0.45 * fold);
  color = mix(color, vec3(0.98, 0.98, 1.0), seam * 0.35);

  float edgeFade = 1.0 - smoothstep(-0.55, -0.20, geom);
  color += border * vec3(0.95, 0.83, 0.72) * (0.20 + 0.30 * tile.wave);
  color += seam * vec3(1.0, 0.52, 0.95) * (0.18 + 0.52 * tile.wave);
  color += vec3(0.06, 0.16, 0.25) * hinge * 0.55;
  color += vec3(1.0, 0.95, 0.86) * spec * 0.15;
  color *= 1.0 + (tile.wave * 0.4) * faceBlend;
  color *= diffuse * (0.78 + 0.22 * state.w);
  color = mix(color, vec3(0.05, 0.03, 0.08), 1.0 - saturate(border + tileMask));

  float alpha = tileMask * mix(0.95, 1.0, 0.5 + 0.5 * tile.wave);
  alpha += seam * 0.15;
  alpha += border * 0.24;
  alpha += tile.wave * 0.06;
  alpha = saturate(alpha);

  color += pointerPulse * vec3(0.95, 0.90, 1.0) * (0.10 + 0.40 * tile.wave);

  return vec4(max(color, vec3(0.0)), alpha);
}
